// Rotas do eletroduto direto pela parede, sem subir na laje (puro, cm). Vale quando os dois pontos estao na mesma face
// de parede (reto na vertical, reto na horizontal ou um "L") ou de costas um para o outro na mesma parede, e nada
// atrapalha no meio: porta, janela, passagem, quadro, pilar, outra parede encostada. Regras: obraCivil.tracado
// (VALIDACAO.md, itens 227 a 230).
import regras from '../../regras/regras.json';
import { superficieEm } from './obra.js';
import { vaosDaFase } from '../cena/planta.js';

const T = regras.obraCivil.tracado;
const TOL = T.toleranciaMesmaAlturaCm;
const PASSO_CM = 10; // menor que o pilar e a parede mais finos
const RENTE_CM = 3; // folga ate a borda de porta e janela
const VIZINHO_MIN_CM = 8; // menos que isso nao da para curvar entre o quadro e o ponto
const COSTAS_MAX_CM = 20; // espessura de parede entre duas caixas de costas

const eixoPlano = (n) => (n.x !== 0 ? 'x' : 'z');
const eixoLado = (n) => (n.x !== 0 ? 'z' : 'x');
export const mesmaFace = (a, b) => a.normal.x === b.normal.x && a.normal.z === b.normal.z && Math.abs(a[eixoPlano(a.normal)] - b[eixoPlano(a.normal)]) < 0.6;
const ponto = (p, s, y) => ({ x: p.x, y, z: p.z, normal: { ...p.normal }, [eixoLado(p.normal)]: s });

/** Obstaculos da face onde esta `p`: retangulos { s1, s2, y1, y2 } (s = ao longo da parede). */
function obstaculosDaFace(fase, p) {
  const plano = eixoPlano(p.normal);
  const lista = [];
  for (const v of vaosDaFase(fase)) {
    const w = fase.geometria.paredes.find((q) => q.id === v.paredeId);
    if (!w || ![w[`${plano}1`], w[`${plano}2`]].some((f) => Math.abs(f - p[plano]) < 0.6)) continue;
    const corre = (w.eixo ?? (w.x2 - w.x1 >= w.z2 - w.z1 ? 'x' : 'z')) === eixoLado(p.normal);
    if (corre) lista.push({ s1: v.inicio - RENTE_CM, s2: v.fim + RENTE_CM, y1: v.y1 - RENTE_CM, y2: v.y2 + RENTE_CM });
  }
  const q = fase.geometria.quadro;
  if (q) {
    const sinal = q.voltadoPara?.[0] === '-' ? -1 : 1;
    if (q.voltadoPara?.[1] === plano && p.normal[plano] === sinal && Math.abs(q[plano] - p[plano]) < 0.6) {
      const s = q[eixoLado(p.normal)];
      // a borda nao conta: o eletroduto sai dela
      lista.push({ s1: s - q.larguraCm / 2 + 0.5, s2: s + q.larguraCm / 2 - 0.5, y1: q.yCentroCm - q.alturaCm / 2 + 0.5, y2: q.yCentroCm + q.alturaCm / 2 - 0.5 });
    }
  }
  return lista;
}

/** O trecho a -> b (na mesma face) e parede inteira, sem obstaculo? */
function trechoLivre(fase, a, b, obstaculos) {
  const lado = eixoLado(a.normal), plano = eixoPlano(a.normal);
  const [s1, s2] = [a[lado], b[lado]].sort((p, q) => p - q);
  const [y1, y2] = [a.y, b.y].sort((p, q) => p - q);
  if (s2 - s1 > T.horizontalMaxParedeCm) return false;
  if (obstaculos.some((o) => s1 < o.s2 && s2 > o.s1 && y1 < o.y2 && y2 > o.y1)) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(s2 - s1, y2 - y1) / PASSO_CM));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = superficieEm(fase, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    if (!s || s.tipo !== 'parede' || s.pilar || s.normal.x !== a.normal.x || s.normal.z !== a.normal.z || Math.abs(s.plano.valor - a[plano]) > 0.6) return false;
  }
  return true;
}

/**
 * Saidas do quadro `q` ate `o` na mesma face: por cima ou por baixo dele, sempre na vertical. `q` e o no do quadro (em
 * cima da caixa); a saida por baixo comeca em `base`. Cada rota: { pontos (depois de q, ate o), base }.
 */
function rotasDoQuadro(q, o, fase) {
  const lado = eixoLado(q.normal);
  const sq = q[lado], so = o[lado];
  const alinhado = Math.abs(sq - so) <= TOL;
  const rotas = [];
  for (const dir of [1, -1]) {
    const base = dir > 0 ? null : ponto(q, sq, q.y - fase.geometria.quadro.alturaCm);
    const y0 = base ? base.y : q.y;
    const falta = (o.y - y0) * dir;
    if (alinhado) {
      if (falta > 0) rotas.push({ base, pontos: [o] });
      continue;
    }
    if (falta >= VIZINHO_MIN_CM) rotas.push({ base, pontos: [ponto(q, sq, o.y), o] });
    const y = falta >= 2 * T.saidaQuadroCm ? y0 + dir * T.saidaQuadroCm : (dir > 0 ? Math.max(y0, o.y) : Math.min(y0, o.y)) + dir * T.saidaQuadroCm;
    if (y >= VIZINHO_MIN_CM && y <= fase.peDireitoCm - VIZINHO_MIN_CM) rotas.push({ base, pontos: [ponto(q, sq, y), ponto(q, so, y), o] });
  }
  return rotas;
}

/** Rotas livres de `a` ate `b` na mesma face: listas de pontos depois de `a`. quadroA/quadroB: a ponta e o quadro. */
function rotasNaFace(a, b, fase, quadroA, quadroB) {
  if (quadroA && quadroB) return [];
  const obst = obstaculosDaFace(fase, a);
  const livre = (pts) => pts.every((p, i) => i === 0 || trechoLivre(fase, pts[i - 1], p, obst));
  if (quadroA || quadroB) {
    const [q, o] = quadroA ? [a, b] : [b, a];
    return rotasDoQuadro(q, o, fase)
      .filter((r) => livre([r.base ?? q, ...r.pontos]))
      .map((r) => (quadroA ? [...(r.base ? [r.base] : []), ...r.pontos] : [...r.pontos.slice(0, -1).reverse(), ...(r.base ? [r.base] : []), q]));
  }
  const lado = eixoLado(a.normal);
  const reto = Math.abs(a[lado] - b[lado]) <= TOL || Math.abs(a.y - b.y) <= TOL;
  const ops = reto ? [[b]] : [[ponto(a, a[lado], b.y), b], [ponto(a, b[lado], a.y), b]];
  return ops.filter((r) => livre([a, ...r]));
}

/**
 * Rotas pela parede de `a` ate `b` (posicoes de parede com normal), ou []. Mesma face ou de costas (atravessa a parede
 * bem atras da caixa). quadroA/quadroB: essa ponta e o quadro (so sai na vertical, por cima ou por baixo).
 */
export function rotasPelaParede(a, b, fase, { quadroA = false, quadroB = false } = {}) {
  if (mesmaFace(a, b)) return rotasNaFace(a, b, fase, quadroA, quadroB);
  const plano = eixoPlano(a.normal), lado = eixoLado(a.normal);
  if (a.normal[plano] !== -b.normal[plano] || !b.normal[plano]) return [];
  const fundo = (a[plano] - b[plano]) * a.normal[plano];
  if (fundo <= 0 || fundo > COSTAS_MAX_CM) return [];
  const naFaceDe = (p, f) => ({ ...p, [plano]: f[plano], normal: { ...f.normal } });
  const bA = naFaceDe(b, a), aB = naFaceDe(a, b);
  if (!quadroA && !quadroB && Math.abs(a[lado] - b[lado]) <= TOL && Math.abs(a.y - b.y) <= TOL) return rotasNaFace(a, bA, fase).length ? [[b]] : [];
  return [
    ...(quadroB ? [] : rotasNaFace(a, bA, fase, quadroA, false).map((r) => [...r, b])),
    ...(quadroA ? [] : rotasNaFace(aB, b, fase, false, quadroB).map((r) => [aB, ...r])),
  ];
}

/** Clique quase alinhado com o ultimo ponto na mesma face: fica no prumo ou no nivel dele. */
export function alinharNaParede(ultimo, alvo) {
  if (!mesmaFace(ultimo, alvo)) return alvo;
  const lado = eixoLado(alvo.normal);
  const ds = Math.abs(alvo[lado] - ultimo[lado]), dy = Math.abs(alvo.y - ultimo.y);
  if (ds <= TOL && dy > TOL) return { ...alvo, [lado]: ultimo[lado] };
  return dy <= TOL && ds > TOL ? { ...alvo, y: ultimo.y } : alvo;
}
