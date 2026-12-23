// Analise do projeto de planta (puro): paredes resolvidas, comodos, aberturas validadas, box, cotas,
// pendencias e mobilia automatica. A interface redesenha a partir disto; a fase 3D sai daqui (fase.js).
import { segmentar, nosDosSegmentos, solidosDaPlanta, regioesDaPlanta, uniaoMenos, areaRet, perimetro, contorno, cantosConvexos, contido, intersecta, pontasSoltas, eixoDe, ordenar } from './geometria.js';
import { TIPOS_COMODO, TIPOS_BLOCO, medidasAbertura, nomeAbertura, nomeBaixa, PE_DIREITO, BOX_MIN, BOX_MAX } from './catalogo.js';
import { retanguloBloco } from './projeto.js';
import { mobiliar } from './mobilia.js';

export const AREA_MINIMA_COMODO_M2 = 0.5; // regiao menor que isso (vao entre paredes, shaft) nao e comodo

const bbox = (rets) => ({
  x1: Math.min(...rets.map((r) => r.x1)), z1: Math.min(...rets.map((r) => r.z1)),
  x2: Math.max(...rets.map((r) => r.x2)), z2: Math.max(...rets.map((r) => r.z2)),
});
const arred = (v, casas = 2) => Math.round(v * 10 ** casas) / 10 ** casas;

/** Box no canto convexo do comodo mais perto da dica (posicao salva). Devolve o retangulo ou null. */
export function encaixarBox(interior, dica) {
  if (!dica || !interior.length) return null;
  const w = dica.larguraCm, d = dica.profundidadeCm;
  const cx = dica.x + w / 2, cz = dica.z + d / 2;
  const cantos = cantosConvexos(interior).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
  for (const c of cantos) {
    const x = c.sx > 0 ? c.x : c.x - w;
    const z = c.sz > 0 ? c.z : c.z - d;
    const r = { x1: x, z1: z, x2: x + w, z2: z + d };
    if (contido(r, interior)) return { x, z, larguraCm: w, profundidadeCm: d };
  }
  return null;
}

/**
 * Pilares e ilhas como solidos: cada um cortado pelo que ja existe ali (parede inteira e, para a ilha, tambem
 * parede baixa e pilar), para nada se sobrepor no 3D.
 */
function solidosDosBlocos(blocos, paredes) {
  const lista = [];
  for (const b of [...blocos].sort((p, q) => (p.tipo === q.tipo ? 0 : p.tipo === 'pilar' ? -1 : 1))) {
    const r = retanguloBloco(b);
    const corta = [...paredes, ...lista].filter((s) => (b.tipo === 'ilha' || !s.balcao) && intersecta(s, r));
    uniaoMenos([r], corta).forEach((q, i) => lista.push({
      id: i ? `${b.id}.${i + 1}` : b.id, tipo: 'bloco', blocoId: b.id, ...q,
      ...(b.tipo === 'pilar' ? { pilar: true } : { balcao: true, ilha: true, alturaCm: b.alturaCm }),
    }));
  }
  return lista;
}

/** Lados da parede: normal +z (parede em x) ou +x (parede em z). */
const normalDoEixo = (eixo) => (eixo === 'x' ? { x: 0, z: 1 } : { x: 1, z: 0 });

export function analisarProjeto(projeto) {
  const paredes = (projeto.paredes || []).map(ordenar);
  const diagonais = paredes.filter((p) => !eixoDe(p));
  const segmentos = segmentar(paredes);
  const nos = nosDosSegmentos(segmentos);
  const blocos = projeto.blocos || [];
  const solidosParede = solidosDaPlanta(segmentos, nos);
  const solidos = [...solidosParede, ...solidosDosBlocos(blocos, solidosParede)];
  const { regioes: brutas, regiaoEm } = regioesDaPlanta(segmentos);

  // ---------- regioes com interior (ate a face das paredes) ----------
  const regioes = [];
  for (const r of brutas) {
    const bb = bbox(r.celulas);
    const interior = uniaoMenos(r.celulas, solidos.filter((s) => intersecta(s, bb)));
    // Area, perimetro (minimos da norma) e cotas sao os do comodo: pilar e ilha nao descontam.
    const vazio = blocos.length ? uniaoMenos(r.celulas, solidosParede.filter((s) => intersecta(s, bb))) : interior;
    const areaM2 = vazio.reduce((s, q) => s + areaRet(q), 0) / 1e4;
    if (areaM2 < AREA_MINIMA_COMODO_M2 || !interior.length) continue;
    const maior = interior.reduce((m, q) => (areaRet(q) > areaRet(m) ? q : m), interior[0]);
    regioes.push({
      id: r.id, celulas: r.celulas, interior, vazio, areaM2: arred(areaM2), perimetroCm: arred(perimetro(vazio), 1),
      bbox: bbox(interior), centro: { x: (maior.x1 + maior.x2) / 2, z: (maior.z1 + maior.z2) / 2 },
    });
  }
  const regiaoPorId = new Map(regioes.map((r) => [r.id, r]));
  // Regioes pequenas demais (vao entre paredes) mantem o id: nao viram comodo nem 'exterior'.
  const regiaoUtil = regiaoEm;

  const pendencias = [];
  const pend = (id, mensagem, alvo = { tipo: 'geral' }) => pendencias.push({ id, mensagem, alvo });

  // ---------- etiquetas -> comodos ----------
  const etiquetasPor = new Map();
  for (const et of projeto.comodos || []) {
    const rid = regiaoUtil(et.x, et.z);
    if (rid === 'exterior') {
      pend(`etiqueta-fora-${et.id}`, `Etiqueta de ${TIPOS_COMODO[et.tipo]?.nome ?? et.tipo} fora de um cômodo: apague ou mova.`, { tipo: 'etiqueta', id: et.id, x: et.x, z: et.z });
      continue;
    }
    if (!etiquetasPor.has(rid)) etiquetasPor.set(rid, []);
    etiquetasPor.get(rid).push(et);
  }
  const ordenadas = [...regioes].sort((a, b) => a.centro.z - b.centro.z || a.centro.x - b.centro.x);
  const contagem = {};
  for (const r of ordenadas) {
    const et = etiquetasPor.get(r.id)?.[0];
    if (et && TIPOS_COMODO[et.tipo]) contagem[et.tipo] = (contagem[et.tipo] ?? 0) + 1;
  }
  const numero = {};
  const comodos = [];
  for (const r of ordenadas) {
    const ets = etiquetasPor.get(r.id) ?? [];
    const et = ets[0];
    if (!et || !TIPOS_COMODO[et.tipo]) {
      pend(`sem-tipo-${r.id}`, 'Cômodo sem tipo: toque nele com a ferramenta Cômodo e escolha o tipo.', { tipo: 'regiao', regiaoId: r.id, x: r.centro.x, z: r.centro.z });
      comodos.push({ id: null, regiaoId: r.id, tipo: null, nome: 'Sem tipo', areaMolhada: false, regiao: r, etiqueta: null });
      continue;
    }
    if (ets.length > 1) pend(`dois-tipos-${r.id}`, `Dois tipos no mesmo cômodo (${ets.map((e) => TIPOS_COMODO[e.tipo]?.nome).join(' e ')}): apague um.`, { tipo: 'regiao', regiaoId: r.id, x: r.centro.x, z: r.centro.z });
    const t = TIPOS_COMODO[et.tipo];
    const n = (numero[et.tipo] = (numero[et.tipo] ?? 0) + 1);
    const varios = contagem[et.tipo] > 1;
    comodos.push({
      id: varios ? `${et.tipo}-${n}` : et.tipo, regiaoId: r.id, tipo: et.tipo, nome: varios ? `${t.nome} ${n}` : t.nome,
      areaMolhada: t.molhada, regiao: r, etiqueta: et,
    });
  }
  const comodoDaRegiao = new Map(comodos.map((c) => [c.regiaoId, c]));

  // ---------- aberturas ----------
  const paredePorId = new Map(paredes.map((p) => [p.id, p]));
  const aberturas = [];
  for (const ab of projeto.aberturas || []) {
    const p = paredePorId.get(ab.paredeId);
    const med = medidasAbertura(ab);
    const base = { ...ab, ...med, valida: false, erro: null, nome: nomeAbertura(ab) };
    if (!p || !eixoDe(p)) {
      aberturas.push({ ...base, erro: 'parede apagada' });
      continue;
    }
    const eixo = eixoDe(p);
    const linha = eixo === 'x' ? p.z1 : p.x1;
    const inicio = ab.centro - med.larguraCm / 2, fim = ab.centro + med.larguraCm / 2;
    const n = normalDoEixo(eixo);
    const ponto = (lado, dist) => (eixo === 'x' ? { x: ab.centro, z: linha + lado * dist } : { x: linha + lado * dist, z: ab.centro });
    const lados = { 1: regiaoUtil(ponto(1, 1).x, ponto(1, 1).z), [-1]: regiaoUtil(ponto(-1, 1).x, ponto(-1, 1).z) };
    const info = { ...base, eixo, linha, inicio, fim, normal: n, espessura: p.virtual ? 0 : p.espessuraCm ?? 15, lados };
    if (p.virtual) {
      aberturas.push({ ...info, erro: 'a divisão não tem parede' });
      continue;
    }
    if (p.balcao) {
      aberturas.push({ ...info, erro: `${nomeBaixa(p).nome} não leva porta, janela nem quadro` });
      continue;
    }
    const trecho = solidos.find((s) => s.tipo === 'parede' && s.paredeId === p.id && inicio >= s.de - 0.01 && fim <= s.ate + 0.01);
    if (!trecho) {
      aberturas.push({ ...info, erro: 'sai da parede ou passa por um encontro de paredes' });
      continue;
    }
    const sobre = aberturas.find((o) => o.valida && o.paredeId === p.id && o.inicio < fim - 0.01 && inicio < o.fim - 0.01);
    if (sobre) {
      aberturas.push({ ...info, erro: `sobrepõe ${sobre.nome.toLowerCase()}` });
      continue;
    }
    aberturas.push({ ...info, valida: true, solidoId: trecho.id, espessura: trecho.espessura });
  }
  for (const a of aberturas) {
    if (!a.valida) pend(`abertura-${a.id}`, `${a.nome}: ${a.erro}.`, { tipo: 'abertura', id: a.id });
  }

  // ---------- fora, acesso e portas para fora ----------
  // Divisao (linha virtual) e balcao (aberto por cima) ligam os dois lados: nao pedem porta.
  const ligacoes = []; // [a, b, tipo]
  for (const s of segmentos) {
    if (!s.virtual && !s.balcao) continue;
    const m = (s.a + s.b) / 2;
    const p1 = s.eixo === 'x' ? [m, s.linha - 1] : [s.linha - 1, m];
    const p2 = s.eixo === 'x' ? [m, s.linha + 1] : [s.linha + 1, m];
    ligacoes.push([regiaoUtil(...p1), regiaoUtil(...p2), s.virtual ? 'virtual' : 'balcao']);
  }
  const portas = aberturas.filter((a) => a.valida && a.tipo === 'porta');
  for (const p of portas) ligacoes.push([p.lados[1], p.lados[-1], 'porta']);
  // Passagem sem porta: aberta como a divisao (numa parede externa, deixa o comodo aberto para fora).
  for (const v of aberturas) if (v.valida && v.tipo === 'vao') ligacoes.push([v.lados[1], v.lados[-1], 'vao']);
  const alcance = (inicio, tipos) => {
    const vis = new Set(inicio);
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const [a, b, t] of ligacoes) {
        if (!tipos.includes(t)) continue;
        if (vis.has(a) && !vis.has(b)) (vis.add(b), (mudou = true));
        if (vis.has(b) && !vis.has(a)) (vis.add(a), (mudou = true));
      }
    }
    return vis;
  };
  const fora = alcance(['exterior'], ['virtual', 'balcao', 'vao']);
  const acessivel = alcance([...fora], ['virtual', 'balcao', 'vao', 'porta']);
  for (const p of portas) {
    const fa = fora.has(p.lados[1]), fb = fora.has(p.lados[-1]);
    p.externa = fa !== fb;
    p.ladoFora = p.externa ? (fa ? 1 : -1) : null;
    if (p.externa) p.ladoDentro = -p.ladoFora;
    else {
      const ra = regiaoPorId.get(p.lados[1]), rb = regiaoPorId.get(p.lados[-1]);
      p.ladoDentro = (ra?.areaM2 ?? 1e9) <= (rb?.areaM2 ?? 1e9) ? 1 : -1;
    }
    p.abreParaDentro = (p.lado ?? p.ladoDentro) === p.ladoDentro;
    p.comodos = [comodoDaRegiao.get(p.lados[1])?.id ?? 'exterior', comodoDaRegiao.get(p.lados[-1])?.id ?? 'exterior'];
  }
  for (const c of comodos) {
    if (fora.has(c.regiaoId) && c.tipo && c.tipo !== 'varanda') {
      pend(`aberto-${c.regiaoId}`, `${c.nome} está aberto para fora por divisão, passagem, meia-parede ou balcão (só varanda pode).`, { tipo: 'regiao', regiaoId: c.regiaoId, x: c.regiao.centro.x, z: c.regiao.centro.z });
    } else if (!acessivel.has(c.regiaoId)) {
      pend(`sem-acesso-${c.regiaoId}`, `${c.nome}: sem porta, não dá para entrar.`, { tipo: 'regiao', regiaoId: c.regiaoId, x: c.regiao.centro.x, z: c.regiao.centro.z });
    }
  }

  // ---------- contorno ----------
  if (!paredes.length) pend('sem-paredes', 'Desenhe as paredes da casa.');
  else if (!regioes.length) pend('contorno', 'Feche o contorno externo: as paredes precisam formar cômodos fechados.');
  for (const p of diagonais) pend(`diagonal-${p.id}`, 'Parede inclinada: só vale parede reta (horizontal ou vertical).', { tipo: 'parede', id: p.id });
  for (const pt of pontasSoltas(nos)) {
    const lados = [[2, 2], [-2, 2], [2, -2], [-2, -2]].map(([dx, dz]) => regiaoUtil(pt.x + dx, pt.z + dz));
    if (lados.includes('exterior') && paredes.length) pend(`ponta-${pt.x},${pt.z}`, 'Parede com ponta solta do lado de fora: feche o contorno ou apague a parede.', { tipo: 'ponto', x: pt.x, z: pt.z });
  }
  if (regioes.length && !portas.some((p) => p.externa)) pend('sem-porta-fora', 'Falta uma porta para fora (porta numa parede externa).');

  // ---------- quadro ----------
  const quadros = aberturas.filter((a) => a.valida && a.tipo === 'quadro');
  if (!quadros.length && regioes.length) pend('sem-quadro', 'Falta o quadro de distribuição: ferramenta Quadro, toque numa parede.');
  if (quadros.length > 1) for (const q of quadros.slice(1)) pend(`quadros-${q.id}`, 'Só um quadro de distribuição por casa: apague este.', { tipo: 'abertura', id: q.id });
  for (const q of quadros) {
    q.ladoFace = q.lado ?? 1;
    q.comodoFace = comodoDaRegiao.get(q.lados[q.ladoFace])?.id ?? null;
    if (fora.has(q.lados[q.ladoFace])) pend(`quadro-fora-${q.id}`, 'O quadro está virado para fora: vire para dentro de um cômodo.', { tipo: 'abertura', id: q.id });
  }

  // ---------- pilares e ilhas ----------
  for (const b of blocos) {
    const nome = TIPOS_BLOCO[b.tipo]?.nome ?? 'Bloco';
    const r = retanguloBloco(b);
    const alvo = { tipo: 'bloco', id: b.id, x: b.x, z: b.z };
    const pontos = [[b.x, b.z], ...(b.tipo === 'pilar' ? [[r.x1, r.z1], [r.x2, r.z1], [r.x1, r.z2], [r.x2, r.z2]] : [])];
    if (pontos.every(([x, z]) => regiaoUtil(x, z) === 'exterior')) {
      pend(`bloco-fora-${b.id}`, `${nome} fora da casa: arraste para dentro ou apague.`, alvo);
      continue;
    }
    const tampa = aberturas.find((a) => {
      if (!a.valida || (a.tipo === 'janela' && b.tipo !== 'pilar')) return false;
      const e = a.espessura / 2 + (a.tipo === 'janela' ? 1 : a.tipo === 'quadro' ? 50 : 40);
      const z = a.eixo === 'x' ? { x1: a.inicio, z1: a.linha - e, x2: a.fim, z2: a.linha + e } : { x1: a.linha - e, z1: a.inicio, x2: a.linha + e, z2: a.fim };
      if (a.tipo === 'quadro') {
        // so a frente do quadro
        if (a.eixo === 'x') z[(a.lado ?? 1) > 0 ? 'z1' : 'z2'] = a.linha;
        else z[(a.lado ?? 1) > 0 ? 'x1' : 'x2'] = a.linha;
      }
      return intersecta(z, r);
    });
    if (tampa) pend(`bloco-tampa-${b.id}`, `${nome} na frente de ${tampa.nome.toLowerCase()}: afaste.`, alvo);
  }

  // ---------- box ----------
  for (const c of comodos) {
    if (c.tipo !== 'banheiro') continue;
    const dica = c.etiqueta.box;
    if (!dica) {
      pend(`box-${c.regiaoId}`, `${c.nome} sem box: ferramenta Box, toque num canto do banheiro.`, { tipo: 'regiao', regiaoId: c.regiaoId, x: c.regiao.centro.x, z: c.regiao.centro.z });
      continue;
    }
    const tamOk = Math.min(dica.larguraCm, dica.profundidadeCm) >= BOX_MIN.larguraCm && Math.max(dica.larguraCm, dica.profundidadeCm) <= BOX_MAX.profundidadeCm;
    c.box = tamOk ? encaixarBox(c.regiao.interior, dica) : null;
    if (!c.box) pend(`box-${c.regiaoId}`, `O box não cabe num canto do ${c.nome.toLowerCase()}.`, { tipo: 'regiao', regiaoId: c.regiaoId, x: c.regiao.centro.x, z: c.regiao.centro.z });
  }

  const pe = projeto.peDireitoCm ?? PE_DIREITO.padrao;
  if (pe < PE_DIREITO.min || pe > PE_DIREITO.max) pend('pe-direito', `Pé-direito de ${pe} cm: use de ${PE_DIREITO.min} a ${PE_DIREITO.max} cm.`);

  // ---------- cotas: medidas internas de cada comodo (a maior parede em x e a maior em z) ----------
  const cotas = [];
  for (const c of comodos) {
    const trechos = contorno(c.regiao.vazio, solidosParede).filter((t) => t.parede && t.ate - t.de >= 30);
    for (const eixo of ['x', 'z']) {
      const t = trechos.filter((q) => q.eixo === eixo).sort((a, b) => b.ate - b.de - (a.ate - a.de) || (b.normal.x + b.normal.z) - (a.normal.x + a.normal.z))[0];
      if (!t) continue;
      const len = t.ate - t.de;
      const off = 22;
      const de = t.eixo === 'x' ? { x: t.de, z: t.linha + t.normal.z * off } : { x: t.linha + t.normal.x * off, z: t.de };
      const ate = t.eixo === 'x' ? { x: t.ate, z: de.z } : { x: de.x, z: t.ate };
      cotas.push({ de, ate, texto: `${arred(len, 1)}`.replace('.', ','), comprimentoCm: arred(len, 1), comodo: c.id, regiaoId: c.regiaoId });
    }
  }

  // ---------- entrada (o jogador nasce fora, de frente para a porta) ----------
  let entrada = null;
  const externas = portas.filter((p) => p.externa);
  const preferida = externas.find((p) => p.comodos.some((id) => id && id.startsWith('sala'))) ?? externas[0];
  if (preferida) {
    const s = preferida.ladoFora;
    const dist = preferida.espessura / 2 + 360; // longe o bastante para ver a fachada
    const x = preferida.eixo === 'x' ? preferida.centro : preferida.linha + s * dist;
    const z = preferida.eixo === 'x' ? preferida.linha + s * dist : preferida.centro;
    // yaw 0 olha para -z; 90 olha para -x
    const yawGraus = preferida.eixo === 'x' ? (s > 0 ? 0 : 180) : s > 0 ? 90 : -90;
    entrada = { x, z, yawGraus, portaId: preferida.id };
  }

  const analise = {
    paredes, segmentos, nos, solidos, solidosParede, blocos, regioes, regiaoEm: regiaoUtil, comodos, aberturas, portas, quadros, fora, acessivel,
    pendencias, cotas, entrada, peDireitoCm: pe,
    areaTotalM2: arred(comodos.reduce((s, c) => s + c.regiao.areaM2, 0)),
  };
  analise.moveis = projeto.mobiliar === false ? [] : mobiliar(analise);
  return analise;
}
