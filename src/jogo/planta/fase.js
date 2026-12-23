// Projeto de planta -> fase (formato de fases/banheiro.json, estendido). Puro.
// O construtor 3D (src/cena/construir.js), a colisao e a planta baixa do jogo leem so a fase.
import { analisarProjeto } from './analise.js';
import { uniaoMenos, areaRet } from './geometria.js';
import { QUADRO, BALCAO, MEIA_PAREDE } from './catalogo.js';

export const VERSAO_FASE_CASA = 2;
const arred = (v) => Math.round(v * 10) / 10;
const ret = (r) => ({ x: arred(r.x1), z: arred(r.z1), larguraCm: arred(r.x2 - r.x1), profundidadeCm: arred(r.z2 - r.z1) });

/** Faces dos solidos que dao para fora: 'fachada' (chapisco iluminado pelo dia); as de dentro, rebocadas. */
function acabamentos(s, analise) {
  const fora = (x, z) => analise.regiaoEm(x, z) === 'exterior';
  const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
  const a = {};
  a['+x'] = fora(s.x2 + 1, mz) ? 'fachada' : 'reboco';
  a['-x'] = fora(s.x1 - 1, mz) ? 'fachada' : 'reboco';
  a['+z'] = fora(mx, s.z2 + 1) ? 'fachada' : 'reboco';
  a['-z'] = fora(mx, s.z1 - 1) ? 'fachada' : 'reboco';
  return a;
}

/**
 * Converte o projeto numa fase. Devolve { fase, analise, pendencias } (a fase sai mesmo com pendencias,
 * mas o editor so deixa construir sem nenhuma).
 */
export function projetoParaFase(projeto, analise = analisarProjeto(projeto)) {
  const pe = analise.peDireitoCm;
  const comodosValidos = analise.comodos.filter((c) => c.id);
  const comodos = comodosValidos.map((c) => {
    const bb = c.regiao.bbox;
    return {
      id: c.id, nome: c.nome, tipo: c.tipo, areaMolhada: c.areaMolhada,
      larguraCm: arred(bb.x2 - bb.x1), profundidadeCm: arred(bb.z2 - bb.z1),
      areaM2: c.regiao.areaM2, perimetroCm: c.regiao.perimetroCm,
      retangulos: c.regiao.interior.map(ret),
    };
  });
  // Uma area por retangulo do interior; `bordas` diz quais lados sao parede ('baixa': balcao ou meia-parede; 'solto': pilar ou ilha; o
  // resto e emenda interna do mesmo comodo ou linha virtual).
  const areas = [];
  for (const c of comodosValidos) {
    for (const r of c.regiao.interior) {
      const vizinho = (x, z) => c.regiao.interior.some((q) => q !== r && x > q.x1 - 0.01 && x < q.x2 + 0.01 && z > q.z1 - 0.01 && z < q.z2 + 0.01);
      const solidoEm = (x, z) => analise.solidos.find((s) => x > s.x1 - 0.01 && x < s.x2 + 0.01 && z > s.z1 - 0.01 && z < s.z2 + 0.01);
      const borda = (x, z) => {
        if (vizinho(x, z)) return 'emenda';
        const s = solidoEm(x, z);
        return !s ? 'aberto' : s.pilar || s.ilha ? 'solto' : s.balcao ? 'baixa' : 'parede';
      };
      // Um lado pode ser parte parede e parte emenda (pilar ou ilha no meio do comodo): vale o que ocupa mais.
      const lado = (ponto) => {
        const n = { emenda: 0, parede: 0, baixa: 0, solto: 0, aberto: 0 };
        for (const t of [0.5, 0.1, 0.3, 0.7, 0.9]) n[borda(...ponto(t))] += t === 0.5 ? 1.5 : 1;
        return Object.keys(n).reduce((m, k) => (n[k] > n[m] ? k : m));
      };
      const emX = (t) => r.x1 + (r.x2 - r.x1) * t, emZ = (t) => r.z1 + (r.z2 - r.z1) * t;
      areas.push({
        comodo: c.id, ...ret(r),
        bordas: { x1: lado((t) => [r.x1 - 1, emZ(t)]), x2: lado((t) => [r.x2 + 1, emZ(t)]), z1: lado((t) => [emX(t), r.z1 - 1]), z2: lado((t) => [emX(t), r.z2 + 1]) },
      });
    }
  }

  const solidosParede = analise.solidos;
  const paredes = solidosParede.map((s) => ({
    id: s.id, x1: s.x1, z1: s.z1, x2: s.x2, z2: s.z2,
    ...(s.tipo === 'parede' ? { paredeId: s.paredeId, eixo: s.eixo, espessuraCm: s.espessura } : { canto: true }),
    ...(s.balcao ? { balcao: true, alturaCm: s.alturaCm } : {}),
    ...(s.semTampo ? { semTampo: true } : {}),
    ...(s.ilha ? { ilha: true } : {}),
    ...(s.pilar ? { pilar: true } : {}),
    acabamentos: acabamentos(s, analise),
  }));

  // Tampo de granito em cima de cada trecho de balcao: beiral nas duas faces (e na ponta solta).
  const T = BALCAO.tampo;
  const temSolido = (x, z) => analise.solidos.some((o) => x > o.x1 - 0.01 && x < o.x2 + 0.01 && z > o.z1 - 0.01 && z < o.z2 + 0.01);
  const tampos = analise.solidos.filter((s) => s.balcao && !s.semTampo).map((s) => {
    const mx = (s.x1 + s.x2) / 2, mz = (s.z1 + s.z2) / 2;
    // faces compridas: sempre beiral; pontas: so se ficam soltas (encostada em parede ou canto, nao)
    const beiral = (ponta, livre) => (s.tipo !== 'parede' || !ponta || livre ? T.beiralCm : 0);
    const bx1 = beiral(s.eixo === 'x', !temSolido(s.x1 - 1, mz)), bx2 = beiral(s.eixo === 'x', !temSolido(s.x2 + 1, mz));
    const bz1 = beiral(s.eixo === 'z', !temSolido(mx, s.z1 - 1)), bz2 = beiral(s.eixo === 'z', !temSolido(mx, s.z2 + 1));
    return {
      id: `tampo-${s.id}`, x1: arred(s.x1 - bx1), z1: arred(s.z1 - bz1), x2: arred(s.x2 + bx2), z2: arred(s.z2 + bz2),
      y1: s.alturaCm, y2: s.alturaCm + T.espessuraCm,
    };
  });
  // Meia-parede: so o arremate de argamassa em cima (sem beiral).
  const arremates = analise.solidos.filter((s) => s.semTampo).map((s) => ({
    id: `arremate-${s.id}`, x1: arred(s.x1), z1: arred(s.z1), x2: arred(s.x2), z2: arred(s.z2), y1: s.alturaCm, y2: s.alturaCm + MEIA_PAREDE.arremateCm,
  }));
  // Divisoes sem parede (linha virtual): marcadas no contrapiso por uma junta.
  const divisoes = analise.segmentos.filter((s) => s.virtual).map((s) => ({ eixo: s.eixo, x1: s.x1, z1: s.z1, x2: s.x2, z2: s.z2 }));

  const nomeComodo = (rid) => analise.comodos.find((c) => c.regiaoId === rid)?.id ?? 'exterior';
  const aberturas = analise.aberturas.filter((a) => a.valida && a.tipo !== 'quadro').map((a) => ({
    id: a.id, tipo: a.tipo, modelo: a.modelo, paredeId: a.solidoId, eixo: a.eixo, linha: a.linha, espessuraCm: a.espessura,
    inicio: arred(a.inicio), fim: arred(a.fim), larguraCm: a.larguraCm, alturaCm: a.alturaCm, peitorilCm: a.peitorilCm,
    y1: a.peitorilCm, y2: a.peitorilCm + a.alturaCm,
    ...(a.tipo === 'porta' ? { dobradica: a.dobradica ?? 'esquerda', lado: a.lado ?? a.ladoDentro, externa: a.externa } : {}),
    comodos: [nomeComodo(a.lados[1]), nomeComodo(a.lados[-1])],
  }));
  // Compatibilidade com a fase do banheiro (fase.porta com xInicio/xFim).
  const porta = aberturas.filter((a) => a.tipo === 'porta').map((a) => {
    const s = a.lado;
    return {
      id: a.id, comodo: a.comodos[s === 1 ? 0 : 1], paredeId: a.paredeId, alturaCm: a.alturaCm, dobradica: a.dobradica, lado: a.lado,
      ...(a.eixo === 'x' ? { xInicio: a.inicio, xFim: a.fim } : { zInicio: a.inicio, zFim: a.fim }),
    };
  });

  let quadro = null;
  const q = analise.quadros[0];
  if (q) {
    const s = q.ladoFace;
    const face = q.linha + s * (q.espessura / 2);
    quadro = {
      id: q.id, comodo: q.comodoFace, paredeId: q.solidoId, yCentroCm: QUADRO.yCentroCm,
      larguraCm: QUADRO.larguraCm, alturaCm: QUADRO.alturaCm, profundidadeCm: QUADRO.profundidadeCm,
      ...(q.eixo === 'x' ? { x: q.centro, z: face, voltadoPara: s > 0 ? '+z' : '-z' } : { x: face, z: q.centro, voltadoPara: s > 0 ? '+x' : '-x' }),
    };
  }

  const box = comodosValidos.filter((c) => c.box).map((c) => ({ comodo: c.id, ...c.box, alturaRevestimentoCm: 210 }));

  // Piso: contrapiso por comodo + soleira sob cada porta; laje unica sobre comodos e paredes.
  const pisos = [];
  for (const c of comodosValidos) for (const r of c.regiao.interior) pisos.push({ comodo: c.id, x1: r.x1, z1: r.z1, x2: r.x2, z2: r.z2 });
  for (const a of aberturas) {
    if (a.tipo !== 'porta' && a.tipo !== 'vao') continue;
    const e = a.espessuraCm / 2;
    pisos.push(a.eixo === 'x' ? { comodo: null, soleira: true, x1: a.inicio, z1: a.linha - e, x2: a.fim, z2: a.linha + e } : { comodo: null, soleira: true, x1: a.linha - e, z1: a.inicio, x2: a.linha + e, z2: a.fim });
  }
  const pegada = [...analise.regioes.flatMap((r) => r.celulas), ...analise.solidos];
  const lajes = uniaoMenos(pegada, []);

  // Lampada de obra no meio do maior retangulo de cada comodo (nao em cima do box).
  const lampadas = comodosValidos.map((c) => {
    const maior = c.regiao.vazio.reduce((m, r) => (areaRet(r) > areaRet(m) ? r : m));
    return { comodo: c.id, x: arred((maior.x1 + maior.x2) / 2), z: arred((maior.z1 + maior.z2) / 2), areaM2: c.regiao.areaM2 };
  });

  const fase = {
    id: `casa-${projeto.id}`,
    nome: projeto.nome || 'Casa',
    tipo: 'casa',
    versaoFormato: VERSAO_FASE_CASA,
    descricao: `Casa construída no editor de planta: ${comodos.map((c) => c.nome).join(', ')}.`,
    tensaoV: 220,
    sistema: 'monofasico',
    peDireitoCm: pe,
    eixos: 'Piso no plano x/z (cm), y para cima, como no editor de planta.',
    comodos,
    box,
    pedido: [], // sem pedido do cliente: modo livre (src/jogo/normaComodos.js)
    porta,
    entrada: analise.entrada,
    geometria: {
      unidade: 'cm',
      espessuraParedeCm: 15,
      areas,
      paredes,
      aberturas,
      quadro,
      soleiraBox: { larguraCm: 5, alturaCm: 3 },
      pisos,
      lajes,
      lampadas,
      tampos,
      arremates,
      divisoes,
      moveis: analise.moveis.map(({ id, tipo, comodo, x, z, girarGraus, params, pegada: pg, alturaCm, colide }) => ({ id, tipo, comodo, x, z, girarGraus, params, pegada: pg, alturaCm, colide })),
      cotas: analise.cotas.map(({ de, ate, texto, comodo }) => ({ de, ate, texto, comodo })),
    },
    projetoId: projeto.id,
  };
  return { fase, analise, pendencias: analise.pendencias };
}
