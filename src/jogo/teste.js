// Etapa 9: ligar e testar. Estado do quadro (geral e disjuntores), interruptores e o que mostrar no 3D
// a partir do resultado do motor. Funcoes puras (sem three.js, sem DOM).
// O motor recebe a instalacao com o que esta INSTALADO no quadro (instalacaoMontada) e as falhas da
// montagem (verificarMontagem, etapas 7 e 8) entram no mesmo resultado.
import { testarInstalacao } from '../../motor/index.js';
import { sincronizarComprimentos, rotaCircuito } from './circuitos.js';
import { distribuirCircuitos, fiosPuxados } from './fios.js';
import { distanciasAoQuadro } from './tracado.js';
import { instalacaoMontada, verificarMontagem } from './montagem.js';
import { avisosNormaComodos } from './normaComodos.js';

export const GERAL = 'geral';

export function criarTeste() {
  return { geral: 'desligado', disjuntores: {}, testados: {}, interruptores: {}, tentativas: {} };
}

export const testeDe = (estado) => estado.teste ?? criarTeste();

/** Instalacao pronta para o motor: comprimentos do grafo e circuitos de cada eletroduto atualizados. */
export function prepararInstalacao(estado, fase) {
  return distribuirCircuitos(sincronizarComprimentos(estado, fase), fase).instalacao;
}

/**
 * Motor (com os disjuntores e DR instalados) + falhas da montagem. Itens 'boa_pratica' da montagem viram avisos.
 * Modo livre (casa sem pedido): os minimos da NBR 5410 por comodo entram como avisos (normaComodos.js).
 */
export function resultadoDoTeste(estado, fase, regras) {
  const r = testarInstalacao(instalacaoMontada(estado, fase), fase, regras);
  const m = verificarMontagem(estado, fase, regras);
  const falhas = [...r.falhas, ...m.filter((f) => f.tipo !== 'boa_pratica')];
  const avisos = [...r.avisos, ...m.filter((f) => f.tipo === 'boa_pratica'), ...avisosNormaComodos(estado.instalacao, fase, regras)];
  return { ...r, aprovado: falhas.length === 0, falhas, avisos };
}

const circuitosComDesarme = (resultado) => new Set(resultado.falhas.filter((f) => f.tipo === 'desarme').map((f) => f.circuitoId));

// Com o geral ligado, disjuntor ligado de circuito com desarme cai; e marca os testados.
function aplicarFisica(teste, resultado) {
  if (teste.geral !== 'ligado') return teste;
  const desarme = circuitosComDesarme(resultado);
  const disjuntores = { ...teste.disjuntores };
  const testados = { ...teste.testados };
  const tentativas = { ...teste.tentativas };
  for (const [id, s] of Object.entries(disjuntores)) {
    if (s === 'ligado' && desarme.has(id)) {
      disjuntores[id] = 'desarmado';
      tentativas[id] = (tentativas[id] || 0) + 1;
    }
    if (s !== 'desligado') testados[id] = true;
  }
  return { ...teste, disjuntores, testados, tentativas };
}

/** Clique no geral ou num disjuntor: liga/desliga. Desarmado volta a tentar ligar. */
export function alternarDisjuntor(estado, id, resultado) {
  const t = testeDe(estado);
  let novo;
  if (id === GERAL) novo = { ...t, geral: t.geral === 'ligado' ? 'desligado' : 'ligado' };
  else {
    if (!estado.instalacao.circuitos.some((c) => c.id === id)) return estado;
    const s = t.disjuntores[id] ?? 'desligado';
    novo = { ...t, disjuntores: { ...t.disjuntores, [id]: s === 'ligado' ? 'desligado' : 'ligado' } };
  }
  return { ...estado, teste: aplicarFisica(novo, resultado) };
}

/** Interruptor: liga/desliga (comeca ligado). */
export function alternarInterruptor(estado, pontoId) {
  const t = testeDe(estado);
  const ligado = t.interruptores[pontoId] !== false;
  return { ...estado, teste: { ...t, interruptores: { ...t.interruptores, [pontoId]: !ligado } } };
}

export const energizado = (teste, circuitoId) => teste.geral === 'ligado' && teste.disjuntores[circuitoId] === 'ligado';

export function pendenciasTeste(estado) {
  const t = testeDe(estado);
  const r = [];
  if (t.geral !== 'ligado' && !Object.keys(t.testados).length) r.push({ id: GERAL, texto: 'Ligar o disjuntor geral' });
  for (const c of estado.instalacao.circuitos) {
    if (!t.testados[c.id]) r.push({ id: c.id, texto: `Ligar o disjuntor de ${c.nome || c.id} (com o geral ligado)` });
  }
  return r;
}

/** Circuitos ligados a uma falha (para saber quando mostrar e onde). */
export function circuitosDaFalha(falha, instalacao) {
  if (falha.circuitoId) return [falha.circuitoId];
  if (falha.pontoId) {
    const p = instalacao.pontos.find((k) => k.id === falha.pontoId);
    return p?.circuitoId ? [p.circuitoId] : [];
  }
  if (falha.eletrodutoId) return instalacao.eletrodutos.find((e) => e.id === falha.eletrodutoId)?.circuitos ?? [];
  return [];
}

const GRAVIDADE = { choque: 4, aquecimento: 3, alerta: 2, ok: 1 };

/**
 * O que a cena desenha no teste: {
 *   estados: { geral, [cid]: 'ligado'|'desligado'|'desarmado' }, tentativas,
 *   aquecidos: [eletrodutoId], faiscas: [pontoId],
 *   marcadores: [{ pontoId | eletrodutoId, tipo: 'choque'|'aquecimento'|'alerta'|'ok', tipos: [todos, do mais grave] }],
 *   luzesAcesas: [pontoId], interruptores: { pontoId: bool },
 *   chuveiros: { pontoId: { energizado, agua, aquecendo, choque } }
 * }
 * Chuveiro: energizado sem desarme e com o circuito fechado (fase, neutro e ponto ligado) sai agua;
 * `aquecendo` e `choque` sao as falhas do circuito/ponto dele (a cena mostra brasa e faisca no chuveiro).
 * So aparece o que esta energizado (geral e disjuntor do circuito ligados).
 */
export function efeitosDoTeste(estado, fase, resultado) {
  const t = testeDe(estado);
  const inst = prepararInstalacao(estado, fase);
  const dist = distanciasAoQuadro(estado, fase);
  const lig = (cid) => energizado(t, cid);
  const marcas = new Map();
  // Um marcador por alvo com o tipo mais grave; `tipos` guarda todos (a cena mostra os menores ao lado).
  const marcar = (chave, alvo, tipo) => {
    const ant = marcas.get(chave);
    let tipos = [...new Set([...(ant?.tipos ?? []), tipo])];
    if (tipos.some((t) => t !== 'ok')) tipos = tipos.filter((t) => t !== 'ok');
    tipos.sort((a, b) => GRAVIDADE[b] - GRAVIDADE[a]);
    marcas.set(chave, { ...alvo, tipo: tipos[0], tipos });
  };
  const aquecidos = new Set();
  const faiscas = new Set();
  const comFalha = new Set();
  const pontosDe = (cid) => inst.pontos.filter((p) => p.circuitoId === cid);
  for (const f of resultado.falhas) {
    const cids = circuitosDaFalha(f, inst);
    cids.forEach((c) => comFalha.add(c));
    if (!cids.some(lig) || f.tipo === 'desarme') continue;
    if (f.tipo === 'aquecimento') {
      for (const c of cids) rotaCircuito(estado, fase, c, dist).eletrodutos.forEach((e) => aquecidos.add(e));
      for (const c of cids) pontosDe(c).forEach((p) => marcar(p.id, { pontoId: p.id }, 'aquecimento'));
    } else if (f.tipo === 'choque') {
      const alvos = f.pontoId ? [inst.pontos.find((p) => p.id === f.pontoId)] : cids.flatMap(pontosDe).filter((p) => p.tipo !== 'interruptor');
      for (const p of alvos.filter(Boolean)) {
        faiscas.add(p.id);
        marcar(p.id, { pontoId: p.id }, 'choque');
      }
    } else if (f.eletrodutoId) marcar(f.eletrodutoId, { eletrodutoId: f.eletrodutoId }, 'alerta');
    else if (f.pontoId) marcar(f.pontoId, { pontoId: f.pontoId }, 'alerta');
    else for (const c of cids) pontosDe(c).forEach((p) => marcar(p.id, { pontoId: p.id }, 'alerta'));
  }
  // Circuito ligado e sem falha nenhuma: pontos com marcador verde e a luz acende.
  const luzesAcesas = [];
  for (const c of inst.circuitos) {
    if (!lig(c.id) || comFalha.has(c.id) || !fiosPuxados(estado, fase, c.id, dist)) continue;
    for (const p of pontosDe(c.id)) {
      if (p.tipo !== 'luz') marcar(p.id, { pontoId: p.id }, 'ok');
      if (p.tipo === 'luz') {
        const cmd = inst.pontos.filter((k) => k.tipo === 'interruptor' && k.comandaId === p.id);
        if (!cmd.length || cmd.some((k) => t.interruptores[k.id] !== false)) luzesAcesas.push(p.id);
      }
    }
  }
  // Sem fase/neutro (ou ponto solto) o circuito nao fecha: o chuveiro nao liga.
  const NAO_FECHA = new Set(['condutores_basicos', 'ponto_ligado', 'montagem_modulo', 'montagem_solto']);
  const chuveiros = {};
  for (const p of inst.pontos.filter((k) => k.tipo === 'chuveiro')) {
    const energ = !!p.circuitoId && lig(p.circuitoId) && fiosPuxados(estado, fase, p.circuitoId, dist);
    const doPonto = resultado.falhas.filter((f) => f.pontoId === p.id || (f.circuitoId && f.circuitoId === p.circuitoId));
    const tem = (tipo) => doPonto.some((f) => f.tipo === tipo);
    const agua = energ && !tem('desarme') && !doPonto.some((f) => NAO_FECHA.has(f.regra));
    chuveiros[p.id] = { energizado: energ, agua, aquecendo: agua && tem('aquecimento'), choque: agua && tem('choque') };
  }
  const estados = { [GERAL]: t.geral };
  for (const c of inst.circuitos) estados[c.id] = t.disjuntores[c.id] ?? 'desligado';
  return {
    estados,
    tentativas: { ...t.tentativas },
    aquecidos: [...aquecidos],
    faiscas: [...faiscas],
    marcadores: [...marcas.values()],
    luzesAcesas,
    interruptores: Object.fromEntries(inst.pontos.filter((p) => p.tipo === 'interruptor').map((p) => [p.id, t.interruptores[p.id] !== false])),
    chuveiros,
  };
}
