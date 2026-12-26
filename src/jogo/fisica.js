// O tempo da fisica no modo Livre (rodada 23): avanca temperaturas, bimetais e partidas de motor. PURO e deterministico
// (o tempo entra como dt; nada de relogio). Contrato: docs/FISICA.md. Matematica em termica.js, rede em livre.js/rede.js.
//
// Entre dois eventos as correntes sao constantes e a curva de cada temperatura tem formula exata, entao o passo vai
// direto ate a hora do proximo evento (desarme, isolacao, borne, cobre fundido, fim de partida), resolve a rede de novo e
// continua. Por isso dt = 1 x 10 s ou 100 x 0,1 s dao o mesmo resultado, e o I²t rapido nao escapa entre dois tiques.
import { resolverLivre, energizar, aparelhoDaTomada, ehLivre, PADRAO_LIVRE, LUGAR_PADRAO } from './livre.js';
import { ondeDoBorne, QUADRO } from './montagem.js';
import { planoTermico, passo, cruza, acima, passoBorne, cruzaBorne, fioDoBorne, limitesDe, chaveRegistro, criarTermica } from './termica.js';

const FASE_PADRAO = { tensaoV: 220 };
const MAX_EVENTOS = 60;
const comTermica = (estado, termica, extra = {}) => ({ ...estado, livre: { ...estado.livre, energia: { ...estado.livre.energia, ...extra, termica } } });

/** Motores partindo agora: [{ pontoId, id, s, falta }]. */
function partidas(estado, r, regras) {
  const lista = [];
  for (const c of r.rede.cargas) {
    if (!(c.fatorPartida > 1) || !(r.cargas[c.id].correnteA > 0)) continue;
    const pontoId = c.id.replace(/^carga:/, '');
    const ap = aparelhoDaTomada(estado, pontoId, regras);
    const k = estado.livre.energia.termica?.partidas?.[pontoId];
    const s = k?.id === ap.id ? k.s : 0;
    lista.push({ pontoId, id: ap.id, s, falta: Math.max(0, (Number(ap.partida.segundos) || 0) - s) });
  }
  return lista;
}

/**
 * Avanca dtSegundos de JOGO (1 s = regras.livre.fisica.fatorTempo segundos reais; durante a partida de um motor o tempo
 * corre 1:1). Devolve { estado, eventos }: eventos novos (e os que energizar deixou em energia.pendentes).
 * Nada mudou (tudo frio, desligado ou ja na temperatura final): devolve o MESMO estado, e o laco pode parar.
 */
export function avancarFisica(estado, dtSegundos, regras, fase = FASE_PADRAO) {
  if (!ehLivre(estado)) return { estado, eventos: [] };
  const F = regras.livre.fisica;
  const eventos = [];
  const recolher = () => {
    const { pendentes, ...energia } = estado.livre.energia;
    if (!pendentes?.length) return;
    eventos.push(...pendentes);
    estado = { ...estado, livre: { ...estado.livre, energia } };
  };
  estado = energizar(estado, fase, regras);
  recolher();
  let resta = Math.max(0, Number(dtSegundos) || 0);
  for (let volta = 0; volta < MAX_EVENTOS && resta > 1e-9; volta++) {
    const r = resolverLivre(estado, fase, regras);
    const plano = planoTermico(r, regras);
    const t = { ...criarTermica(), ...(estado.livre.energia.termica ?? {}) };
    const registro = t.registro ?? {};
    const motores = partidas(estado, r, regras);
    const fator = motores.length ? 1 : F.fatorTempo;
    let dt = Math.min(resta * fator, ...motores.map((k) => k.falta));

    // Temperatura (ou aquecimento) atual, destino e constante de tempo de tudo que esta quente ou esquentando.
    const itens = [];
    for (const [g, frio, tau0] of [['fios', F.ambienteC, null], ['bornes', F.ambienteC, F.borne.tauS], ['protecoes', 0, F.disjuntor.tauS]]) {
      for (const id of new Set([...Object.keys(plano[g]), ...Object.keys(t[g])])) {
        const k = plano[g][id] ?? { alvo: frio, tau: tau0 ?? tauFrio(r, id, F) };
        // Rodada 28: o borne acompanha a temperatura do fio agora (o fio demora mais que o borne para esquentar).
        const fio = g === 'bornes' ? fioDoBorne(id, plano, t.fios, F.ambienteC, (f) => tauFrio(r, f, F)) : null;
        itens.push({ g, id, x: t[g][id] ?? frio, frio, ...k, fio });
      }
    }
    // A hora do proximo evento.
    const ocorre = [];
    for (const k of itens) {
      if (k.g === 'protecoes') {
        if (k.alvo > 1) ocorre.push({ em: cruza(k.x, k.alvo, k.tau, 1), tipo: 'desarme', k });
        continue;
      }
      for (const [tipo, limite] of limitesDe(k.g, F)) if (!registro[chaveRegistro(tipo, k.id)]) ocorre.push({ em: k.g === 'bornes' ? cruzaBorne(k.x, k, limite) : cruza(k.x, k.alvo, k.tau, limite), tipo, k, limite });
      if (k.g !== 'fios') continue;
      // PVC acima da temperatura de sobrecarga: nao derrete na hora, mas estraga depois de um tempo acumulado.
      k.quente = acima(k.x, k.alvo, k.tau, F.fio.sobrecargaC);
      k.dose = t.isolacao?.[k.id] ?? 0;
      const fim = k.quente[0] + (1 - k.dose) * F.fio.sobrecargaS;
      if (fim <= k.quente[1] && !registro[chaveRegistro('fio-isolacao', k.id)]) ocorre.push({ em: Math.max(0, fim), tipo: 'fio-isolacao', k, limite: F.fio.sobrecargaC });
    }
    dt = Math.min(dt, ...ocorre.map((o) => o.em));

    // Anda ate la.
    let mudou = false;
    const novo = { ...t, fios: { ...t.fios }, bornes: { ...t.bornes }, protecoes: { ...t.protecoes } };
    const isolacao = { ...(t.isolacao ?? {}) };
    for (const k of itens) {
      let x = k.g === 'bornes' ? passoBorne(k.x, k, dt) : passo(k.x, k.alvo, k.tau, dt);
      // O borne so para quando o fio dele tambem parou (senao ainda sobe ou desce junto).
      const fioParado = !k.fio || Math.abs(passo(k.fio.x0, k.fio.alvo, k.fio.tau, dt) - k.fio.alvo) < 0.05;
      if (fioParado && Math.abs(x - k.alvo) < (k.g === 'protecoes' ? 0.001 : 0.05)) x = k.alvo;
      if (x === k.frio && k.alvo === k.frio) delete novo[k.g][k.id];
      else novo[k.g][k.id] = x;
      if (novo[k.g][k.id] !== t[k.g][k.id]) mudou = true;
      if (k.quente) {
        const s = Math.min(dt, k.quente[1]) - k.quente[0];
        if (s > 0 && k.dose < 1) {
          isolacao[k.id] = Math.min(1, k.dose + s / F.fio.sobrecargaS);
          mudou = true;
        }
      }
    }
    if (Object.keys(isolacao).length) novo.isolacao = isolacao;
    if (motores.length) {
      mudou = true;
      novo.partidas = { ...(t.partidas ?? {}) };
      for (const k of motores) novo.partidas[k.pontoId] = { id: k.id, s: k.s + dt, ok: k.falta - dt <= 1e-9 };
    }
    resta -= dt / fator;

    // O que aconteceu nessa hora.
    const agora = ocorre.filter((o) => o.em <= dt + 1e-9);
    if (!agora.length) {
      if (!mudou) break; // regime permanente: nao precisa de mais nada
      estado = comTermica(estado, novo);
      estado = energizar(estado, fase, regras);
      recolher();
      continue;
    }
    const en = estado.livre.energia;
    const extra = {};
    const reg = { ...registro };
    for (const { tipo, k, limite } of agora) {
      if (tipo === 'desarme') {
        novo.protecoes[k.id] = 1;
        const seu = r.protecoes[k.id].curto; // rodada 28: so o curto que passa por ele (nao o de outro circuito)
        const motivo = seu ? 'curto' : 'sobrecarga';
        const entre = seu ? seu.entre : null;
        const dados = { motivo, entre, correnteA: r.protecoes[k.id].correnteA, residualMa: null };
        const lugares = [k.id === PADRAO_LIVRE ? LUGAR_PADRAO : QUADRO];
        if (k.id === PADRAO_LIVRE) extra.padrao = 'desarmado';
        else extra.componentes = { ...(extra.componentes ?? en.componentes), [k.id]: 'desarmado' };
        extra.motivos = { ...(extra.motivos ?? en.motivos), [k.id]: dados };
        extra.eventos = (extra.eventos ?? en.eventos ?? 0) + 1;
        extra.ultimo = { protecaoId: k.id, motivo, entre, lugares };
        eventos.push({ tipo, alvo: k.id, causa: motivo, dados: { ...dados, magnetico: false, partida: false, lugares } });
        continue;
      }
      const chave = chaveRegistro(tipo, k.id);
      if (reg[chave]) continue;
      reg[chave] = true;
      // Borne: mau contato se o calor vem dele; se o fio e que chega quente demais, a culpa e da sobrecarga no fio.
      const doFio = k.fio ? k.fio.alvo - k.frio : 0;
      const causa = k.g === 'bornes' ? (doFio > k.alvo - k.frio - doFio ? 'sobrecarga' : 'mau-contato') : noCurto(r, k.id) ? 'curto' : 'sobrecarga';
      const correnteA = k.g === 'fios' ? r.condutores[k.id]?.correnteA ?? 0 : Math.max(0, ...r.ligacoes.filter((l) => l.borne === k.id).map((l) => r.condutores[String(l.fio).split('@')[0]]?.correnteA ?? 0));
      eventos.push({ tipo, alvo: k.id, causa, dados: { tempC: Math.max(limite, novo[k.g][k.id] ?? limite), correnteA, ...(k.g === 'bornes' ? { onde: ondeDoBorne(k.id) } : {}) } });
      // Contrato: borne do disjuntor queimado estraga o disjuntor.
      const dj = k.g === 'bornes' ? /^dj:([^:]+):/.exec(k.id)?.[1] : null;
      if (dj) eventos.push({ tipo: 'protecao-danificada', alvo: dj, causa: 'borne-queimado', dados: { borne: k.id } });
    }
    if (agora.some((o) => o.tipo !== 'desarme')) novo.registro = reg;
    estado = energizar(comTermica(estado, novo, extra), fase, regras);
    recolher();
  }
  return { estado, eventos };
}

/** O fio faz parte de um curto que continua (nenhuma protecao caiu pelo magnetico)? */
const noCurto = (r, id) => r.curtoSemProtecao && (r.curtos[r.curtos.length - 1].condutores.includes(id) || Object.values(r.protecoes).some((p) => p.curto?.condutores.includes(id)));

/** Constante de tempo de um fio esfriando (sem corrente). */
function tauFrio(r, id, F) {
  const c = r.rede.condutores.find((k) => k.id === id);
  if (!c?.izA) return F.borne.tauS;
  return (F.fio.massaIsolacao * (F.fio.servicoC - F.fio.referenciaC) * (F.fio.kAdiabatico * c.secaoMm2) ** 2) / ((F.fio.curtoC - F.fio.servicoC) * c.izA ** 2);
}
