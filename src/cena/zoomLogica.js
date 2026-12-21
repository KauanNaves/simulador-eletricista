// Rodada 20: matematica do zoom do close (puro, sem three.js: testavel). O close (close.js) usa isto para a pinca
// centrada nos dedos, a roda no cursor, os limites de zoom, o foco animado no item, o "Ver tudo", a inercia do pan
// e a seta na borda. Numeros em regras.json -> livre.zoom.
//
// Convencoes: dist = distancia (m) da camera ao plano do alvo, ao longo da normal; pan (m) nos eixos lado (x, para
// a direita da tela) e cima (y, para cima da tela); ponto da tela relativo ao centro do canvas (px CSS, y para baixo).

const RAD = Math.PI / 180;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/** Metros por px CSS no plano do alvo a `dist` da camera (fov vertical em graus, altura do canvas em px). */
export function metrosPorPx(dist, fovGraus, alturaPx) {
  return (2 * dist * Math.tan((fovGraus * RAD) / 2)) / Math.max(1, alturaPx);
}

/** Tamanho na tela (px CSS) de um objeto de `tamanhoM` a `distM` da camera. */
export function pxDoTamanho(tamanhoM, distM, fovGraus, alturaPx) {
  return tamanhoM / metrosPorPx(Math.max(1e-6, distM), fovGraus, alturaPx);
}

/** Distancia (m) em que um objeto de `tamanhoM` ocupa `px` px CSS. */
export function distParaPx(tamanhoM, px, fovGraus, alturaPx) {
  return (tamanhoM * Math.max(1, alturaPx)) / (2 * Math.tan((fovGraus * RAD) / 2) * Math.max(1, px));
}

/** Ponto do plano (m, eixos lado/cima) que esta sob o ponto da tela (sx, sy relativos ao centro, px). */
export function pontoNoPlano({ panX, panY, dist, sx, sy, fovGraus, alturaPx }) {
  const m = metrosPorPx(dist, fovGraus, alturaPx);
  return { x: panX + sx * m, y: panY - sy * m };
}

/**
 * Zoom ancorado: muda a distancia de `dist` para `novaDist` e devolve o pan novo que mantem o ponto do plano
 * que estava sob (sx, sy) no mesmo lugar da tela (pinca: o meio dos dedos; roda: o cursor). Sem limites de pan.
 */
export function zoomAncorado({ panX, panY, dist, novaDist, sx, sy, fovGraus, alturaPx }) {
  const k = (2 * Math.tan((fovGraus * RAD) / 2)) / Math.max(1, alturaPx);
  const d = (dist - novaDist) * k;
  return { panX: panX + sx * d, panY: panY - sy * d };
}

/**
 * Limites do zoom (m, da camera ao plano do alvo).
 * d0: distancia do enquadramento. superficieM: quanto a peca sob o centro da tela fica a frente do plano do alvo
 * (negativo: atras dele) (o zoom para antes dela: nao atravessa o disjuntor, o fundo do quadro nem a parede). furoM / pxNoMaximo:
 * no zoom maximo, um furo de barra de furoM ocupa pxNoMaximo px. margemM: folga minima ate a superficie.
 * maxFrac: o mais longe e d0 * maxFrac (o enquadramento nao se perde). livreM: o mais longe sem atravessar parede atras.
 */
export function limitesZoom({ d0, superficieM = 0, furoM, pxNoMaximo, fovGraus, alturaPx, margemM = 0.02, maxFrac = 1.5, livreM = Infinity }) {
  const perto = Math.max(margemM, distParaPx(furoM, pxNoMaximo, fovGraus, alturaPx));
  // A peca pode ficar atras do plano do alvo (o fundo do quadro, mais fundo que a boca): superficie negativa vale.
  const min = Math.min(d0, superficieM + perto); // pode ficar atras do plano (camera dentro da caixa do quadro)
  const max = Math.max(min + 0.01, Math.min(d0 * maxFrac, livreM));
  return { min, max };
}

/** "Ver tudo": volta ao enquadramento geral (distancia do enquadramento, sem pan nem orbita). */
export const verTudo = (d0) => ({ dist: d0, panX: 0, panY: 0, yaw: 0, pitch: 0 });

/**
 * Distancia para enquadrar um raio (m) em volta do item: o raio ocupa `frac` da menor metade da tela.
 * aspecto = largura / altura do canvas.
 */
export function distFoco(raioM, fovGraus, aspecto = 1, frac = 0.5) {
  const v = Math.tan((fovGraus * RAD) / 2);
  const menor = Math.min(v, v * aspecto);
  return raioM / (menor * frac);
}

/**
 * Precisa enquadrar o item tocado? Sim se a camera esta bem mais longe que a distancia do foco ou se o ponto esta
 * fora do miolo da tela (miolo = fracao central). Ja enquadrado: nao mexe (cliques seguidos nao fazem a camera dancar).
 */
export function precisaFocar({ dist, distAlvo, sx, sy, larg, alt, folga = 1.2, miolo = 0.6 }) {
  if (dist > distAlvo * folga) return true;
  return Math.abs(sx) > (larg * miolo) / 2 || Math.abs(sy) > (alt * miolo) / 2;
}

const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Ponto da animacao do foco (t de 0 a 1, com aceleracao suave). de/para: { dist, panX, panY }. */
export function interpolarFoco(de, para, t) {
  if (t >= 1) return { dist: para.dist, panX: para.panX, panY: para.panY };
  const k = suave(limitar(t, 0, 1));
  return { dist: de.dist + (para.dist - de.dist) * k, panX: de.panX + (para.panX - de.panX) * k, panY: de.panY + (para.panY - de.panY) * k };
}

/**
 * Inercia do pan: velocidade (m/s) cai com o atrito (1/s). Devolve { dx, dy, vx, vy, parado }.
 * Abaixo de `minimo` m/s para (sem tremer no fim).
 */
export function passoInercia(vx, vy, dt, atrito = 7, minimo = 0.002) {
  const f = Math.exp(-atrito * Math.max(0, dt));
  const nvx = vx * f, nvy = vy * f;
  const parado = Math.hypot(nvx, nvy) < minimo;
  // deslocamento exato da integral de v * e^(-a t) no passo
  const g = atrito > 0 ? (1 - f) / atrito : dt;
  return { dx: vx * g, dy: vy * g, vx: parado ? 0 : nvx, vy: parado ? 0 : nvy, parado };
}

/**
 * Seta na borda: se (x, y) (px do cliente) esta fora da area visivel (com margem), devolve onde desenhar a seta
 * (presa na borda, na direcao do ponto a partir do centro) e o angulo (graus, 0 = para a direita, 90 = para baixo).
 * Dentro da tela: null.
 */
export function setaNaBorda({ x, y, larg, alt, margem = 28, esq = 0, topo = 0 }) {
  const x1 = esq + margem, y1 = topo + margem, x2 = esq + larg - margem, y2 = topo + alt - margem;
  if (x >= x1 && x <= x2 && y >= y1 && y <= y2) return null;
  const cx = esq + larg / 2, cy = topo + alt / 2;
  const dx = x - cx, dy = y - cy;
  const sx = dx ? (dx > 0 ? (x2 - cx) / dx : (x1 - cx) / dx) : Infinity;
  const sy = dy ? (dy > 0 ? (y2 - cy) / dy : (y1 - cy) / dy) : Infinity;
  const s = Math.min(sx, sy, 1);
  return { x: cx + dx * s, y: cy + dy * s, anguloGraus: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Funcao do fio pela cor/funcao da ponta: 'neutro' | 'terra' | 'fase'. */
function funcaoDaPonta(p) {
  if (p?.funcao === 'neutro' || p?.cor === 'azul-claro') return 'neutro';
  if (p?.funcao === 'terra' || p?.cor === 'verde-amarelo' || p?.cor === 'verde') return 'terra';
  return 'fase';
}
function funcaoDoBorne(b) {
  const r = String(b.rotulo ?? '');
  if (/^N\d*$/.test(r)) return 'neutro';
  if (r.startsWith('⏚') || r === 'PE' || r === 'T') return 'terra';
  return 'fase';
}

/**
 * Borne de destino mais provavel da ponta na mao: o mais perto (px) entre os que ainda cabem fio e combinam com a
 * cor (azul-claro -> N, verde-amarelo -> terra, o resto -> entrada/saida); sem nenhum que combine, o mais perto livre.
 * cands: os alvos do close (naTela). ponta: { x, y, cor, funcao }. Devolve o candidato ou null.
 */
export function bornePrevisto(cands, ponta) {
  const f = funcaoDaPonta(ponta);
  let melhor = null;
  let nota = Infinity;
  for (const c of cands) {
    if (c.tipo !== 'borne' || c.cheio) continue;
    const d = Math.hypot(c.x - ponta.x, c.y - ponta.y) + (funcaoDoBorne(c) === f ? 0 : 1e5) + (c.ocupado ? 400 : 0);
    if (d < nota) {
      nota = d;
      melhor = c;
    }
  }
  return melhor;
}
