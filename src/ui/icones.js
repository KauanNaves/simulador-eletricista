// Icones dos produtos do modo Livre: SVG inline (string), sem arquivos, sem rede, sem filtros (blur pesa no PC
// fraco). Estilo ilustrado: vista frontal levemente em 3/4, sombreado por gradiente, paleta das pecas do jogo,
// fundo transparente, sem marca. Modulo puro (sem DOM, sem three.js): iconeDe(itemId) → string '<svg …>'.
// Cada chamada usa ids de gradiente proprios (o mesmo item pode estar na barra e no menu; um id repetido dentro
// de um painel escondido apagaria o gradiente do outro).
import { CORES_FIO } from '../jogo/fios.js';
import { CONJUNTOS, conjuntoDe, partesDoModulo } from '../jogo/conjuntos.js';

const FONTE = 'system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,sans-serif';
let seq = 0;

// ---------- cores ----------
const hexRgb = (hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
const rgbHex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** t > 0 clareia (mistura com branco), t < 0 escurece (mistura com preto). */
export function tom(hx, t) {
  const alvo = t > 0 ? 255 : 0;
  return rgbHex(hexRgb(hx).map((v) => v + (alvo - v) * Math.abs(t)));
}

const PALETA = {
  branco: [[0, '#fbfaf6'], [1, '#d9d5ca']],
  lado: [[0, '#c4bfb3'], [1, '#9c978b']],
  topo: [[0, '#f1eee6'], [1, '#dcd8ce']],
  escuro: [[0, '#55585f'], [0.5, '#2b2d32'], [1, '#18191c']],
  metal: [[0, '#eef0f3'], [0.45, '#a9aeb6'], [1, '#6a6f77']],
  amarelo: [[0, '#ffdc55'], [1, '#e0a800']],
  amareloLado: [[0, '#c99600'], [1, '#9c7400']],
  amareloFundo: [[0, '#7a5900'], [1, '#b88a06']],
  concreto: [[0, '#a3a099'], [1, '#77746d']],
};

// ---------- montagem do svg ----------
function novoSvg(prefixo) {
  const p = prefixo ?? `ic${(++seq).toString(36)}`;
  const defs = [];
  const feitos = new Set();
  const stops = (lista) => lista.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');
  return {
    /** Gradiente linear (objectBoundingBox). dir: [x1,y1,x2,y2]. */
    lin(nome, lista, dir = [0, 0, 0, 1]) {
      const id = `${p}-${nome}`;
      if (!feitos.has(id)) {
        feitos.add(id);
        defs.push(`<linearGradient id="${id}" x1="${dir[0]}" y1="${dir[1]}" x2="${dir[2]}" y2="${dir[3]}">${stops(lista)}</linearGradient>`);
      }
      return `url(#${id})`;
    },
    rad(nome, lista, [cx, cy, r, fx, fy] = [0.5, 0.5, 0.5]) {
      const id = `${p}-${nome}`;
      if (!feitos.has(id)) {
        feitos.add(id);
        defs.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx != null ? ` fx="${fx}" fy="${fy}"` : ''}>${stops(lista)}</radialGradient>`);
      }
      return `url(#${id})`;
    },
    fim(corpo) {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${corpo}</svg>`;
    },
  };
}

const texto = (x, y, t, { tam = 8, cor = '#1f1f22', peso = 750, ancora = 'middle', contorno = null } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONTE}" font-size="${tam}" font-weight="${peso}" fill="${cor}" text-anchor="${ancora}"${contorno ? ` stroke="${contorno}" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round"` : ''}>${t}</text>`;

/** Sombra de contato no chao (gradiente radial, sem filtro). */
const sombra = (s, cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${s.rad('sombra', [[0, '#000', 0.45], [1, '#000', 0]])}"/>`;

/** Bloco em 3/4: lado direito e topo recuados (dx, -dy), frente arredondada por cima. */
function bloco(s, x, y, w, h, { d = 5, r = 1.6, frente, lado, topo }) {
  const dy = d * 0.6;
  return `<path d="M${x + w - r} ${y}L${x + w - r + d} ${y - dy}V${y + h - dy - r}L${x + w - r} ${y + h - r}Z" fill="${lado}"/>`
    + `<path d="M${x + r} ${y + 0.4}L${x + r + d} ${y - dy}H${x + w - r + d}L${x + w - r} ${y + 0.4}Z" fill="${topo}"/>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${frente}"/>`;
}

// ---------- quadro e protecao (modulos DIN) ----------
/**
 * Modulo de trilho DIN em 3/4. n = 1 ou 2 polos (largura), linhas de texto no corpo.
 * tipo: 'disjuntor' | 'dr' | 'ddr' | 'dps' | null (generico).
 */
function moduloDin(s, { n = 1, linha1 = '', linha2 = '', tipo = 'disjuntor' }) {
  const w = n === 1 ? 19 : 33;
  const h = 48;
  const d = 5;
  const x = Math.round((64 - w - d) / 2);
  const y = 10;
  const f = (k) => s.lin(k, PALETA[k], k === 'lado' ? [0, 0, 1, 0] : k === 'branco' ? [0, 0, 1, 1] : [0, 0, 0, 1]);
  let c = sombra(s, 32, 59.5, 22, 3) + bloco(s, x, y, w, h, { d, frente: f('branco'), lado: f('lado'), topo: f('topo') });
  // faixa central elevada
  c += `<rect x="${x + 1.6}" y="${y + 11}" width="${w - 3.2}" height="${h - 22}" rx="1.2" fill="${s.lin('faixa', [[0, '#ffffff'], [1, '#e4e0d6']])}" stroke="#b9b4a8" stroke-width="0.5"/>`;
  // bornes (cima e baixo), um por polo
  for (let p = 0; p < n; p++) {
    const cx = x + (w / n) * (p + 0.5);
    for (const by of [y + 5.2, y + h - 5.2]) {
      c += `<rect x="${cx - 4.2}" y="${by - 2.8}" width="8.4" height="5.6" rx="1" fill="#3a3c41"/>`
        + `<circle cx="${cx}" cy="${by}" r="2.1" fill="${s.rad('parafuso', [[0, '#f4f5f7'], [0.7, '#a5aab2'], [1, '#6d727a']], [0.4, 0.35, 0.65])}"/>`
        + `<path d="M${cx - 1.4} ${by + 0.9}L${cx + 1.4} ${by - 0.9}" stroke="#55585e" stroke-width="0.6"/>`;
    }
  }
  if (n === 2) c += `<path d="M${x + w / 2} ${y + 0.6}V${y + h - 0.6}" stroke="#bdb8ac" stroke-width="0.6"/>`;
  if (tipo === 'dps') {
    // cartucho removivel + janela de estado (verde = ok)
    c += `<rect x="${x + 2.6}" y="${y + 12.2}" width="${w - 5.2}" height="${h - 24.4}" rx="1" fill="none" stroke="#a49f93" stroke-width="0.6" stroke-dasharray="1.6 1"/>`
      + `<rect x="${x + w / 2 - 4}" y="${y + 15}" width="8" height="5" rx="1" fill="${s.lin('janela', [[0, '#7bf59a'], [1, '#1f9a49']])}" stroke="#2b2d32" stroke-width="0.6"/>`;
  } else {
    // alavanca (ligada: para cima)
    const lw = n === 1 ? w * 0.56 : w * 0.72;
    const lx = x + (w - lw) / 2;
    c += `<rect x="${lx}" y="${y + 13.5}" width="${lw}" height="12" rx="1.3" fill="#1b1c1f"/>`
      + `<rect x="${lx + 0.8}" y="${y + 14}" width="${lw - 1.6}" height="6.8" rx="1.1" fill="${s.lin('escuro', PALETA.escuro)}"/>`
      + `<rect x="${lx + 1.4}" y="${y + 14.5}" width="${lw - 2.8}" height="1.4" rx="0.7" fill="#fff" opacity="0.28"/>`;
    if (tipo === 'dr' || tipo === 'ddr') {
      // botao de teste (T)
      c += `<circle cx="${x + w - 4.6}" cy="${y + 29.3}" r="2.7" fill="${s.rad('teste', [[0, '#7aa7e8'], [1, '#2c5fa8']], [0.4, 0.35, 0.7])}" stroke="#1d3f73" stroke-width="0.5"/>`
        + texto(x + w - 4.6, y + 30.7, 'T', { tam: 3.8, cor: '#fff', peso: 800 });
    }
  }
  if (linha1) c += texto(x + w / 2 - (tipo === 'dr' || tipo === 'ddr' ? 2.4 : 0), y + (linha2 ? 34.2 : 35.5), linha1, { tam: n === 1 ? 7.8 : 9.4, peso: 800 });
  if (linha2) c += texto(x + w / 2, y + 40.6, linha2, { tam: 4.8, cor: '#4a4a4f', peso: 700 });
  return c;
}

export function iconeDisjuntor(polos, curva, correnteA, prefixo) {
  const s = novoSvg(prefixo);
  return s.fim(moduloDin(s, { n: polos === 2 ? 2 : 1, linha1: `${curva}${correnteA}`, linha2: `${polos}P`, tipo: 'disjuntor' }));
}
const iconeDR = (a, p) => {
  const s = novoSvg(p);
  return s.fim(moduloDin(s, { n: 2, linha1: `${a}A`, linha2: 'DR 30mA', tipo: 'dr' }));
};
const iconeDDR = (a, p) => {
  const s = novoSvg(p);
  return s.fim(moduloDin(s, { n: 2, linha1: `C${a}`, linha2: 'DDR 30mA', tipo: 'ddr' }));
};
const iconeDPS = (p) => {
  const s = novoSvg(p);
  return s.fim(moduloDin(s, { n: 1, linha1: 'DPS', linha2: '20kA', tipo: 'dps' }));
};

function iconeQuadro(modulos, prefixo) {
  const s = novoSvg(prefixo);
  const grande = modulos > 12;
  const [x, y, w, h] = grande ? [5, 13, 50, 41] : [13, 8, 34, 48];
  const d = 5;
  let c = sombra(s, 32, 59.5, 26, 3) + bloco(s, x, y, w, h, { d, r: 2.5, frente: s.lin('branco', PALETA.branco, [0, 0, 1, 1]), lado: s.lin('lado', PALETA.lado, [0, 0, 1, 0]), topo: s.lin('topo', PALETA.topo) });
  // espelho interno e a(s) janela(s) dos disjuntores
  c += `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 10}" rx="1.5" fill="${s.lin('espelho', [[0, '#f3f1ea'], [1, '#dedad0']])}" stroke="#bfbab0" stroke-width="0.5"/>`;
  const linhas = grande ? 2 : 1;
  const jw = w - 10;
  const unid = 6;
  const uw = jw / unid;
  const alt = 11;
  for (let l = 0; l < linhas; l++) {
    const jy = grande ? y + 6 + l * 14.5 : y + 13;
    const jx = x + 5;
    c += `<rect x="${jx - 0.6}" y="${jy - 0.6}" width="${jw + 1.2}" height="${alt + 1.2}" rx="0.8" fill="#2d2f34"/>`;
    for (let u = 0; u < unid; u++) {
      const ux = jx + u * uw;
      const usado = u < (l === 0 ? 4 : 2);
      c += `<rect x="${ux + 0.25}" y="${jy}" width="${uw - 0.5}" height="${alt}" rx="0.4" fill="${usado ? s.lin('modulo', [[0, '#ffffff'], [1, '#d7d3c9']]) : '#c9c5bb'}"/>`;
      if (usado) c += `<rect x="${ux + uw * 0.25}" y="${jy + 2}" width="${uw * 0.5}" height="${alt * 0.36}" rx="0.4" fill="${s.lin('escuro', PALETA.escuro)}"/>`;
    }
  }
  // etiqueta com a capacidade
  const ex = x + w / 2;
  const ey = y + h - 6.5;
  c += `<rect x="${ex - 7}" y="${ey - 0.2}" width="14" height="6" rx="1" fill="#1f1f22"/>` + texto(ex, ey + 4.6, String(modulos), { tam: 5.6, cor: '#f2b705', peso: 800 });
  return s.fim(c);
}

// ---------- pontos (espelhos 4x2) ----------
function espelho(s) {
  const x = 19;
  const y = 6;
  const w = 26;
  const h = 51;
  return sombra(s, 33, 59.5, 17, 2.6)
    + bloco(s, x, y, w, h, { d: 3, r: 3, frente: s.lin('branco', PALETA.branco, [0, 0, 1, 1]), lado: s.lin('lado', PALETA.lado, [0, 0, 1, 0]), topo: s.lin('topo', PALETA.topo) })
    + `<rect x="${x + 1.4}" y="${y + 1.4}" width="${w - 2.8}" height="${h - 2.8}" rx="2.2" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="0.7"/>`
    + `<rect x="${x + 2.5}" y="${y + 6}" width="${w - 5}" height="${h - 12}" rx="1.4" fill="none" stroke="#c7c2b6" stroke-width="0.5"/>`;
}

/** Tomada NBR 14136 (3 pinos: fase e neutro nas pontas, terra no meio, deslocado). */
function iconeTomada(correnteA, prefixo) {
  const s = novoSvg(prefixo);
  const vinte = correnteA >= 20;
  const cx = 32;
  const cy = 30;
  let c = espelho(s);
  c += `<circle cx="${cx}" cy="${cy}" r="10.2" fill="${s.rad('rebaixo', [[0, '#e9e6de'], [0.78, '#cfcabe'], [1, '#a8a397']], [0.5, 0.62, 0.6])}"/>`
    + `<path d="M${cx - 9.6} ${cy - 2.6}A10.2 10.2 0 0 1 ${cx + 9.6} ${cy - 2.6}" fill="none" stroke="#8f8a7e" stroke-width="0.9" opacity="0.7"/>`
    + `<path d="M${cx - 8.6} ${cy + 5.4}A10.2 10.2 0 0 0 ${cx + 8.6} ${cy + 5.4}" fill="none" stroke="#fff" stroke-width="0.8" opacity="0.8"/>`;
  const r = vinte ? 2.15 : 1.55;
  for (const [hx, hy] of [[cx - 5.2, cy + 1.6], [cx + 5.2, cy + 1.6], [cx, cy - 3.6]]) {
    c += `<circle cx="${hx}" cy="${hy}" r="${r}" fill="#141416"/><path d="M${hx - r * 0.7} ${hy + r * 0.55}A${r} ${r} 0 0 0 ${hx + r * 0.7} ${hy + r * 0.55}" fill="none" stroke="#fff" stroke-width="0.4" opacity="0.6"/>`;
  }
  if (vinte) c += `<rect x="${cx - 7}" y="44.2" width="14" height="6.4" rx="1.2" fill="#c62a22"/>` + texto(cx, 49.3, '20A', { tam: 5.4, cor: '#fff', peso: 800 });
  return s.fim(c);
}

function iconeInterruptor(paralelo, prefixo, intermediario = false) {
  const s = novoSvg(prefixo);
  let c = espelho(s);
  // tecla basculante (metade de cima apertada: mais clara)
  c += `<rect x="24" y="16" width="16" height="31" rx="2" fill="#bdb8ac"/>`
    + `<rect x="24.5" y="16.4" width="15" height="15" rx="1.6" fill="${s.lin('tecla1', [[0, '#ffffff'], [1, '#ece9e1']])}"/>`
    + `<rect x="24.5" y="31.4" width="15" height="15.2" rx="1.6" fill="${s.lin('tecla2', [[0, '#e1ddd3'], [1, '#c8c3b7']])}"/>`
    + `<path d="M24.6 31.4H39.4" stroke="#a9a498" stroke-width="0.6"/>`;
  if (intermediario) {
    // travessas cruzadas (X): marca do intermediario
    c += '<g fill="none" stroke="#5b5e64" stroke-width="1.5" stroke-linecap="round"><path d="M27 24l10 13M37 24 27 37"/></g>';
  } else if (paralelo) {
    // setas (vai e volta): marca do paralelo
    c += '<g fill="none" stroke="#5b5e64" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
      + '<path d="M29 37V24M26.2 26.8 29 24l2.8 2.8"/><path d="M35 24v13M32.2 34.2 35 37l2.8-2.8"/></g>';
  } else {
    c += '<rect x="30" y="21" width="4" height="1.6" rx="0.8" fill="#9b968a"/>';
  }
  return s.fim(c);
}

/** Lampada (bulbo) com brilho; cx, topo = y da rosca. */
function bulbo(s, cx, topo, raio = 10.5) {
  const cy = topo + raio + 2.5;
  return `<circle cx="${cx}" cy="${cy}" r="${raio * 2.15}" fill="${s.rad('halo', [[0, '#ffd34d', 0.55], [0.45, '#ffd34d', 0.18], [1, '#ffd34d', 0]])}"/>`
    + `<path d="M${cx - 4.2} ${topo}H${cx + 4.2}L${cx + 5.5} ${topo + 4.5}A${raio} ${raio} 0 1 1 ${cx - 5.5} ${topo + 4.5}Z" fill="${s.rad('vidro', [[0, '#fffdf2'], [0.55, '#ffeeb0'], [1, '#f3c24f']], [0.5, 0.55, 0.6])}"/>`
    + `<ellipse cx="${cx - raio * 0.42}" cy="${cy - raio * 0.3}" rx="${raio * 0.22}" ry="${raio * 0.36}" fill="#fff" opacity="0.75"/>`
    + `<path d="M${cx - 2} ${cy + 1}l1-3 1 2.5 1-2.5 1 3" fill="none" stroke="#c98a12" stroke-width="0.7" opacity="0.8"/>`;
}
function bocal(s, cx, y, alt = 11) {
  return `<rect x="${cx - 5}" y="${y}" width="10" height="${alt}" rx="1.6" fill="${s.lin('bocal', [[0, '#4a4540'], [0.4, '#2a2622'], [1, '#121110']], [0, 0, 1, 0])}"/>`
    + `<path d="M${cx - 5} ${y + alt * 0.35}h10M${cx - 5} ${y + alt * 0.6}h10" stroke="#5c564f" stroke-width="0.6"/>`;
}

function iconeLuzTeto(prefixo, rotulo = null, plafon = false) {
  const s = novoSvg(prefixo);
  let c = `<rect x="4" y="3" width="56" height="7" fill="${s.lin('concreto', PALETA.concreto)}"/><path d="M4 10H60" stroke="#55534d" stroke-width="0.8"/>`;
  if (plafon) c += `<path d="M12 10h40q-2 12-20 12T12 10Z" fill="${s.lin('plafon', [[0, '#ffffff'], [1, '#ffe9a8']])}" stroke="#d9c27a" stroke-width="0.7"/>`;
  else c += '<path d="M31 10v4M33 10v4" stroke="#1f1f22" stroke-width="1"/>' + bulbo(s, 32, 25.5) + bocal(s, 32, 13.5, 12.5);
  // Rodada 16: potencia escolhida (LED/incandescente) na etiqueta.
  if (rotulo) c += `<rect x="16" y="46" width="32" height="11" rx="2" fill="${/LED/.test(rotulo) ? '#1f6fb5' : '#9c5a17'}"/>` + texto(32, 54, rotulo, { tam: rotulo.length > 7 ? 5.6 : 6.5, cor: '#fff', peso: 800 });
  return s.fim(c);
}

function iconeArandela(prefixo) {
  const s = novoSvg(prefixo);
  let c = `<rect x="3" y="3" width="8" height="58" fill="${s.lin('concreto', PALETA.concreto, [0, 0, 1, 0])}"/><path d="M11 3V61" stroke="#55534d" stroke-width="0.8"/>`;
  // halo para cima (luz rebatida na parede)
  c += `<ellipse cx="33" cy="22" rx="24" ry="20" fill="${s.rad('halo', [[0, '#ffd34d', 0.5], [0.5, '#ffd34d', 0.16], [1, '#ffd34d', 0]])}"/>`;
  c += `<rect x="11" y="30" width="6" height="16" rx="1.6" fill="${s.lin('branco', PALETA.branco, [0, 0, 1, 0])}"/>`
    + `<path d="M17 38H27" stroke="${s.lin('metal', PALETA.metal)}" stroke-width="3" stroke-linecap="round"/>`;
  // cupula de vidro fosco aberta para cima
  c += `<path d="M18 26Q20 46 33 46Q46 46 48 26Z" fill="${s.lin('cupula', [[0, '#fff6d2'], [0.6, '#ffe08a'], [1, '#e8b445']])}"/>`
    + `<ellipse cx="33" cy="26" rx="15" ry="3.6" fill="${s.rad('boca', [[0, '#fffef6'], [1, '#ffe59a']])}" stroke="#e1b04a" stroke-width="0.6"/>`
    + `<path d="M22 31Q24 42 31 43.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.6"/>`;
  return s.fim(c);
}

function iconeChuveiro(prefixo, rotulo = null) {
  const s = novoSvg(prefixo);
  let c = `<rect x="3" y="3" width="7" height="30" fill="${s.lin('concreto', PALETA.concreto, [0, 0, 1, 0])}"/>`;
  c += `<path d="M10 9H30V16" fill="none" stroke="${s.lin('cano', [[0, '#ffffff'], [1, '#bdb8ac']])}" stroke-width="4.5" stroke-linejoin="round"/>`;
  // corpo (cilindro visto um pouco de baixo) e o crivo
  c += `<path d="M16 18A16 4.6 0 0 1 48 18V30H16Z" fill="${s.lin('corpo', [[0, '#c9c4b8'], [0.35, '#ffffff'], [0.7, '#ebe8e0'], [1, '#aaa598']], [0, 0, 1, 0])}"/>`
    + `<ellipse cx="32" cy="30" rx="16" ry="5.4" fill="${s.lin('crivo', [[0, '#e9e6de'], [1, '#bab5a9']])}" stroke="#a29d91" stroke-width="0.5"/>`;
  for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) if (Math.abs(i) + Math.abs(j) * 2 < 5) c += `<circle cx="${32 + i * 3.6}" cy="${30 + j * 2.2}" r="0.55" fill="#55585e"/>`;
  // agua
  c += '<g stroke="#7cc4f0" stroke-width="1.2" stroke-linecap="round" opacity="0.85">';
  for (const [x1, x2] of [[22, 19], [27, 25.5], [32, 32], [37, 38.5], [42, 45]]) c += `<path d="M${x1} 37L${x2} 49" stroke-dasharray="3 3.4"/>`;
  c += '</g>' + sombra(s, 32, 59, 18, 2.4);
  if (rotulo) c += `<rect x="40" y="3" width="21" height="10" rx="2" fill="${rotulo.startsWith('127') ? '#1f6fb5' : '#b5361f'}"/>` + texto(50.5, 10.4, rotulo, { tam: 5.6, cor: '#fff', peso: 800 });
  return s.fim(c);
}

// ---------- caixas de luz (PVC amarelo) ----------
function caixaRetangular(s, x, y, w, h, orelhas) {
  const d = 6;
  const dy = d * 0.6;
  let c = sombra(s, 33, 59.5, w * 0.62, 2.8)
    + bloco(s, x, y, w, h, { d, r: 1.4, frente: s.lin('amarelo', PALETA.amarelo, [0, 0, 1, 1]), lado: s.lin('amareloLado', PALETA.amareloLado, [0, 0, 1, 0]), topo: s.lin('amarelo', PALETA.amarelo, [0, 0, 1, 1]) });
  // furos de entrada (pre-marcados) no lado
  for (const k of [0.3, 0.7]) c += `<ellipse cx="${x + w + d * 0.45}" cy="${y + h * k - dy * 0.5}" rx="1.4" ry="2.6" fill="#8a6600" stroke="#ffd34d" stroke-width="0.4"/>`;
  // interior (fundo mais escuro) e a borda
  c += `<rect x="${x + 2.6}" y="${y + 2.6}" width="${w - 5.2}" height="${h - 5.2}" rx="0.8" fill="${s.lin('amareloFundo', PALETA.amareloFundo)}"/>`
    + `<path d="M${x + 2.6} ${y + 2.6}H${x + w - 2.6}" stroke="#5c4300" stroke-width="1.4"/>`;
  for (const [ox, oy] of orelhas) {
    c += `<rect x="${ox - 3.4}" y="${oy - 2.2}" width="6.8" height="4.4" rx="1" fill="${s.lin('amarelo', PALETA.amarelo, [0, 0, 1, 1])}" stroke="#b88a06" stroke-width="0.4"/>`
      + `<circle cx="${ox}" cy="${oy}" r="1.1" fill="#3d2d00"/>`;
  }
  // furo no fundo
  c += `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) * 0.12}" fill="none" stroke="#5c4300" stroke-width="0.6" opacity="0.7"/>`;
  return c;
}
function iconeCaixa(tipo, prefixo) {
  const s = novoSvg(prefixo);
  if (tipo === '20x20') return s.fim(caixaRetangular(s, 6, 8, 48, 48, [[12, 13], [48, 13], [12, 51], [48, 51]]) + texto(30, 35, '20×20', { tam: 9, cor: '#ffe9a0', peso: 800 }));
  if (tipo === '4x4') return s.fim(caixaRetangular(s, 11, 12, 38, 42, [[30, 17.5], [30, 48.5]]));
  if (tipo === 'octogonal') {
    const oct = (cx, cy, r, ky = 0.86) => Array.from({ length: 8 }, (_, i) => {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a) * ky).toFixed(2)}`;
    }).join(' ');
    let c = sombra(s, 32, 58.5, 25, 3);
    c += `<polygon points="${oct(32, 36, 25)}" fill="${s.lin('amareloLado', PALETA.amareloLado, [0, 0, 1, 0])}"/>`
      + `<polygon points="${oct(32, 31, 25)}" fill="${s.lin('amarelo', PALETA.amarelo, [0, 0, 1, 1])}"/>`
      + `<polygon points="${oct(32, 31, 19.5)}" fill="${s.lin('amareloFundo', PALETA.amareloFundo)}"/>`
      + `<circle cx="32" cy="31" r="5.5" fill="none" stroke="#5c4300" stroke-width="0.8"/><circle cx="32" cy="31" r="2.6" fill="#5c4300" opacity="0.7"/>`;
    for (const ox of [16, 48]) c += `<rect x="${ox - 3}" y="28.5" width="6" height="5" rx="1" fill="${s.lin('amarelo', PALETA.amarelo, [0, 0, 1, 1])}" stroke="#b88a06" stroke-width="0.4"/><circle cx="${ox}" cy="31" r="1.1" fill="#3d2d00"/>`;
    for (const k of [-1, 1]) c += `<ellipse cx="${32 + k * 11}" cy="40.6" rx="2.6" ry="1.3" fill="#8a6600"/>`;
    return s.fim(c);
  }
  return s.fim(caixaRetangular(s, 20, 9, 22, 46, [[31, 14.5], [31, 49.5]]));
}

// ---------- infra: conduite corrugado ----------
function iconeConduite(diametroMm, rotulo, prefixo) {
  const s = novoSvg(prefixo);
  const W = diametroMm >= 32 ? 12.5 : 9.5;
  const trajeto = 'M8 45C18 52 26 30 36 26S52 18 57 13';
  let c = sombra(s, 32, 58, 24, 2.5)
    + `<path d="${trajeto}" fill="none" stroke="#8f6a00" stroke-width="${W + 1.6}"/>`
    + `<path d="${trajeto}" fill="none" stroke="#f0c419" stroke-width="${W}"/>`
    + `<path d="${trajeto}" fill="none" stroke="#b88a06" stroke-width="${W - 0.6}" stroke-dasharray="1.3 1.5" opacity="0.85"/>`
    + `<path d="${trajeto}" fill="none" stroke="#fff3b0" stroke-width="${W * 0.22}" stroke-dasharray="1.3 1.5" opacity="0.8" transform="translate(${-W * 0.12} ${-W * 0.24})"/>`;
  // boca do tubo (ponta de baixo)
  c += `<ellipse cx="8" cy="45" rx="${W * 0.26}" ry="${W * 0.53}" transform="rotate(30 8 45)" fill="#4d3900" stroke="#f0c419" stroke-width="0.9"/>`;
  if (rotulo) c += texto(56, 58, rotulo, { tam: 10, cor: '#ecebe6', peso: 800, ancora: 'end', contorno: '#15171b' });
  return s.fim(c);
}

// ---------- fios: rolo parametrizado por cor e bitola ----------
const ESPESSURA = { 1.5: 1.35, 2.5: 1.75, 4: 2.2, 6: 2.7, 10: 3.5, 16: 4.3 };
const espessuraFio = (mm2) => ESPESSURA[mm2] ?? Math.max(1, 1.1 * Math.sqrt(Number(mm2) || 2.5));

/** Rolo de fio: cor (nome do CORES_FIO ou hex) e bitola em mm² (null = generico, sem numero). */
export function iconeFio(cor, secaoMm2, prefixo) {
  const s = novoSvg(prefixo);
  const def = CORES_FIO.find((k) => k.cor === cor);
  const base = def?.hex ?? (/^#[0-9a-f]{6}$/i.test(cor ?? '') ? cor : '#8b8e93');
  const listra = def?.listra ?? null;
  const t = espessuraFio(secaoMm2 ?? 2.5);
  const claro = tom(base, base === '#1f1f22' ? 0.18 : 0.08);
  const cx = 31;
  const cy = 22;
  const rx = 25;
  const k = 0.48; // achatamento da elipse
  const H = 15;
  const ri = 9.5;
  let c = sombra(s, 32, cy + rx * k + H + 3, 26, 3);
  // lateral (cilindro)
  c += `<path d="M${cx - rx} ${cy}V${cy + H}A${rx} ${rx * k} 0 0 0 ${cx + rx} ${cy + H}V${cy}Z" fill="${s.lin('lateral', [[0, tom(base, -0.55)], [0.35, base], [0.55, tom(base, 0.22)], [1, tom(base, -0.6)]], [0, 0, 1, 0])}"/>`;
  const voltasLado = Math.max(2, Math.floor(H / t));
  for (let i = 1; i <= voltasLado; i++) {
    const yy = cy + i * (H / voltasLado);
    const arco = `M${cx - rx} ${yy - t * 0.5}A${rx} ${rx * k} 0 0 0 ${cx + rx} ${yy - t * 0.5}`;
    if (listra) c += `<path d="${arco}" fill="none" stroke="${listra}" stroke-width="${t * 0.55}" stroke-dasharray="${t * 1.6} ${t * 2.2}" opacity="0.95"/>`;
    c += `<path d="${arco}" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="0.45"/>`;
  }
  // tampo (espiras concentricas)
  c += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx * k}" fill="${s.lin('tampo', [[0, tom(claro, 0.16)], [1, tom(base, -0.3)]], [0, 0, 1, 1])}"/>`;
  for (let r = rx - t / 2; r > ri + t * 0.4; r -= t) {
    if (listra) c += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * k}" fill="none" stroke="${listra}" stroke-width="${t * 0.5}" stroke-dasharray="${t * 1.8} ${t * 2.4}"/>`;
    c += `<ellipse cx="${cx}" cy="${cy}" rx="${r + t / 2}" ry="${(r + t / 2) * k}" fill="none" stroke="#000" stroke-opacity="0.32" stroke-width="0.45"/>`
      + `<path d="M${cx - r * 0.85} ${cy - r * k * 0.5}A${r} ${r * k} 0 0 1 ${cx + r * 0.3} ${cy - r * k * 0.97}" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="${Math.max(0.4, t * 0.28)}"/>`;
  }
  // furo do miolo
  c += `<ellipse cx="${cx}" cy="${cy}" rx="${ri}" ry="${ri * k}" fill="#0f1012"/><path d="M${cx - ri} ${cy}A${ri} ${ri * k} 0 0 0 ${cx + ri} ${cy}" fill="none" stroke="${tom(base, -0.25)}" stroke-width="1.2"/>`;
  // ponta solta, com o cobre desencapado
  const px = cx + rx - 1;
  const py = cy + H * 0.55;
  c += `<path d="M${px} ${py}C${px + 6} ${py + 3} ${px + 5} ${py + 12} ${px - 3} ${py + 15}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="${t + 0.8}" stroke-linecap="round"/>`
    + `<path d="M${px} ${py}C${px + 6} ${py + 3} ${px + 5} ${py + 12} ${px - 3} ${py + 15}" fill="none" stroke="${claro}" stroke-width="${t}" stroke-linecap="round"/>`;
  if (listra) c += `<path d="M${px} ${py}C${px + 6} ${py + 3} ${px + 5} ${py + 12} ${px - 3} ${py + 15}" fill="none" stroke="${listra}" stroke-width="${t * 0.5}" stroke-dasharray="${t * 1.6} ${t * 2}"/>`;
  c += `<path d="M${px - 3} ${py + 15}L${px - 7.5} ${py + 16.6}" stroke="#d08a4a" stroke-width="${t * 0.62}" stroke-linecap="round"/>`;
  // etiqueta com a bitola
  if (secaoMm2 != null) {
    const n = String(secaoMm2).replace('.', ',');
    const ey = cy + rx * k + 1.5;
    c += `<rect x="${cx - 11}" y="${ey}" width="22" height="9.4" rx="1.2" fill="#f8f6ee" stroke="#000" stroke-opacity="0.3" stroke-width="0.4"/>`
      + `<text x="${cx}" y="${ey + 7.4}" font-family="${FONTE}" font-size="7.4" font-weight="800" fill="#1f1f22" text-anchor="middle">${n}<tspan font-size="4.2" font-weight="700" dx="0.6">mm²</tspan></text>`;
  }
  return s.fim(c);
}

// ---------- ferramentas ----------
function iconeMao(prefixo) {
  const s = novoSvg(prefixo);
  const couro = s.lin('couro', [[0, '#f0d6a2'], [0.6, '#d7aa66'], [1, '#a9773d']], [0, 0, 1, 1]);
  const partes = [
    '<rect x="20" y="29" width="23" height="25" rx="7"/>',
    '<rect x="20.4" y="13" width="5.8" height="24" rx="2.9"/>',
    '<rect x="26.6" y="9.5" width="5.8" height="27" rx="2.9"/>',
    '<rect x="32.8" y="11.5" width="5.8" height="25" rx="2.9"/>',
    '<rect x="38.6" y="17" width="5" height="21" rx="2.5"/>',
    '<rect x="11" y="31" width="6.2" height="17" rx="3.1" transform="rotate(-38 14 40)"/>',
  ].join('');
  let c = sombra(s, 32, 60, 15, 2.2);
  c += `<g fill="#6e4f27" stroke="#6e4f27" stroke-width="1.6">${partes}</g><g fill="${couro}">${partes}</g>`;
  c += '<g fill="none" stroke="#8f6633" stroke-width="0.6" stroke-linecap="round"><path d="M26.4 27v7M32.6 26v8M38.6 28v6"/><path d="M24 44q6 3 13 0" opacity="0.6"/></g>';
  c += '<g fill="#fff" opacity="0.35"><rect x="21.6" y="15" width="1.4" height="10" rx="0.7"/><rect x="27.8" y="11.5" width="1.4" height="11" rx="0.7"/><rect x="34" y="13.5" width="1.4" height="10" rx="0.7"/></g>';
  c += `<rect x="20" y="50" width="23" height="9" rx="2" fill="${s.lin('punho', [[0, '#f2b705'], [1, '#b98500']])}"/><path d="M20 53h23M20 56h23" stroke="#8f6a00" stroke-width="0.5"/>`;
  return s.fim(c);
}

/** Rodada 35: mao levando choque. condicao: 'descalco' (pe), 'molhado' (gota) ou 'bota'. */
function iconeEncostar(condicao, prefixo) {
  const s = novoSvg(prefixo);
  const pele = s.lin('pele', [[0, '#f3c9a4'], [0.6, '#d99f70'], [1, '#a86c41']], [0, 0, 1, 1]);
  const partes = '<rect x="9" y="25" width="19" height="21" rx="6.5"/><rect x="9.4" y="13" width="4.8" height="20" rx="2.4"/><rect x="14.6" y="10" width="4.8" height="22" rx="2.4"/><rect x="19.8" y="12" width="4.8" height="21" rx="2.4"/><rect x="24.6" y="17" width="4.2" height="17" rx="2.1"/>';
  const raio = '<path d="M47 4L34 22H42L37 37L53 17H44.5L50 4Z"';
  const selo = {
    descalco: `<path d="M38 57C36 50 38 44 43 43.5S51 47 51.5 52S49 59.5 44.5 60S39 60 38 57Z" fill="${pele}" stroke="#7d4b28" stroke-width="0.8"/><g fill="${pele}" stroke="#7d4b28" stroke-width="0.7"><circle cx="38.6" cy="43.6" r="2.6"/><circle cx="43.4" cy="40.6" r="2"/><circle cx="47.4" cy="40.8" r="1.8"/><circle cx="50.8" cy="42.6" r="1.6"/><circle cx="53" cy="45.4" r="1.4"/></g>`,
    molhado: `<path d="M45 38C50 46 53 49 53 53A8 8 0 0 1 37 53C37 49 40 46 45 38Z" fill="${s.lin('agua', [[0, '#bfe6ff'], [0.5, '#4aa8e8'], [1, '#1b5f9c']])}" stroke="#14476f" stroke-width="0.8"/><path d="M41 52A4.4 4.4 0 0 0 44 56.6" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.8"/>`,
    bota: `<path d="M38 40H48V50C52 51 57 52 57 56V58H38Z" fill="${s.lin('couro', [[0, '#8a5a2b'], [1, '#4b2f14']])}" stroke="#2b1a0a" stroke-width="0.8"/><rect x="37.4" y="57" width="20.4" height="3.6" rx="1.4" fill="#1b1c1f"/><path d="M44 44H48M44 47H48" stroke="#e3c08a" stroke-width="1"/>`,
  }[condicao];
  return s.fim(sombra(s, 32, 61, 20, 2)
    + `<g fill="#7d4b28" stroke="#7d4b28" stroke-width="1.6">${partes}</g><g fill="${pele}">${partes}</g>`
    + `${raio} fill="${s.lin('raio', [[0, '#fff3a8'], [0.5, '#ffd21f'], [1, '#f0a500']])}" stroke="#8f6a00" stroke-width="1" stroke-linejoin="round"/>` + selo);
}

function iconeDesencapador(prefixo) {
  const s = novoSvg(prefixo);
  const metal = s.lin('metal', PALETA.metal, [0, 0, 1, 0]);
  const cabo = s.lin('cabo', [[0, '#ff6b5e'], [0.5, '#d8302a'], [1, '#8f1a14']], [0, 0, 1, 0]);
  let c = sombra(s, 32, 60, 18, 2.2);
  // cabos
  c += `<path d="M30 30L17 57" stroke="#5a5f66" stroke-width="6.4" stroke-linecap="round"/><path d="M34 30L47 57" stroke="#5a5f66" stroke-width="6.4" stroke-linecap="round"/>`
    + `<path d="M27.5 36L17 57" stroke="${cabo}" stroke-width="5.6" stroke-linecap="round"/><path d="M36.5 36L47 57" stroke="${cabo}" stroke-width="5.6" stroke-linecap="round"/>`
    + '<path d="M26 40.5L19 54.5M38 40.5L45 54.5" stroke="#fff" stroke-width="0.9" stroke-linecap="round" opacity="0.35"/>';
  // mordente com os furos calibrados
  c += `<path d="M25 6H39L38 24Q32 30 26 24Z" fill="${metal}" stroke="#4d5157" stroke-width="0.6"/>`
    + '<path d="M32 6V25" stroke="#2b2d32" stroke-width="0.8"/>';
  for (const [y, r] of [[10, 0.9], [14, 1.2], [18.4, 1.55]]) c += `<circle cx="32" cy="${y}" r="${r}" fill="#1b1c1f"/>`;
  c += `<circle cx="32" cy="27.5" r="3.6" fill="${s.rad('pino', [[0, '#f4f5f7'], [1, '#6d727a']], [0.4, 0.35, 0.7])}" stroke="#4d5157" stroke-width="0.5"/><path d="M30 27.5h4" stroke="#4d5157" stroke-width="0.7"/>`;
  return s.fim(c);
}

function iconeChaveFenda(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 60, 20, 2.2) + '<g transform="rotate(40 32 32)">';
  c += `<path d="M30.6 10H33.4L34.6 3.5H29.4Z" fill="${s.lin('ponta', [[0, '#d8dbe0'], [1, '#6d727a']], [0, 0, 1, 0])}"/>`
    + `<rect x="30.6" y="9" width="2.8" height="28" fill="${s.lin('haste', PALETA.metal, [0, 0, 1, 0])}"/>`
    + `<rect x="27" y="35" width="10" height="26" rx="4.5" fill="${s.lin('cabo', [[0, '#ffe066'], [0.45, '#f2b705'], [1, '#a87d00']], [0, 0, 1, 0])}"/>`
    + `<rect x="27" y="35" width="10" height="5" rx="2" fill="${s.lin('borracha', PALETA.escuro, [0, 0, 1, 0])}"/>`
    + '<path d="M30 42v16M32 42v16M34 42v16" stroke="#8f6a00" stroke-width="0.6" opacity="0.8"/>'
    + '<rect x="28.2" y="42" width="1.2" height="16" rx="0.6" fill="#fff" opacity="0.4"/>';
  return s.fim(`${c}</g>`);
}

function iconeEtiqueta(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 33, 52, 20, 2.4);
  c += '<path d="M21.5 32C14 30 9 22 7 14" fill="none" stroke="#c62a22" stroke-width="1.2" stroke-linecap="round"/>';
  c += `<path d="M14 33.5L23 22H51.5A2.5 2.5 0 0 1 54 24.5V44.5A2.5 2.5 0 0 1 51.5 47H23Z" fill="#b6ab83" transform="translate(1.2 1.4)"/>`
    + `<path d="M14 33.5L23 22H51.5A2.5 2.5 0 0 1 54 24.5V44.5A2.5 2.5 0 0 1 51.5 47H23Z" fill="${s.lin('papel', [[0, '#fffbe8'], [1, '#e9dcab']], [0, 0, 1, 1])}"/>`
    + `<circle cx="22.5" cy="34.5" r="2.6" fill="${s.rad('ilhos', [[0, '#f4f5f7'], [1, '#7b8088']])}"/><circle cx="22.5" cy="34.5" r="1.3" fill="#15171b"/>`
    + texto(39.5, 39.5, 'C1', { tam: 13, peso: 850 });
  return s.fim(c);
}

function iconeMarreta(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 60, 22, 2.4);
  // talhadeira (atras)
  c += '<g transform="rotate(34 40 34)">'
    + `<path d="M38 52L40 59L42 52Z" fill="${s.lin('gume', [[0, '#e4e6ea'], [1, '#7b8088']], [0, 0, 1, 0])}"/>`
    + `<rect x="38" y="12" width="4" height="41" fill="${s.lin('barra', PALETA.metal, [0, 0, 1, 0])}"/>`
    + '<ellipse cx="40" cy="12" rx="3" ry="1.6" fill="#8d929a"/></g>';
  // marreta
  c += '<g transform="rotate(-32 30 34)">'
    + `<rect x="27.6" y="20" width="5.2" height="40" rx="2.2" fill="${s.lin('madeira', [[0, '#e3a868'], [0.5, '#c98d4e'], [1, '#8a5a2b']], [0, 0, 1, 0])}"/>`
    + `<rect x="27.6" y="46" width="5.2" height="14" rx="2.2" fill="${s.lin('grip', PALETA.escuro, [0, 0, 1, 0])}"/>`
    + `<rect x="16" y="8" width="28.4" height="14" rx="2" fill="${s.lin('cabeca', [[0, '#9aa0a8'], [0.45, '#5c6168'], [1, '#2f3237']])}"/>`
    + '<rect x="14.4" y="9" width="3" height="12" rx="1" fill="#b9bec5"/><rect x="43" y="9" width="3" height="12" rx="1" fill="#82878f"/>'
    + '<rect x="18" y="9.6" width="24" height="1.6" rx="0.8" fill="#fff" opacity="0.3"/></g>';
  return s.fim(c);
}

function iconeRemover(prefixo) {
  const s = novoSvg(prefixo);
  return s.fim(sombra(s, 32, 58, 18, 2.4)
    + `<circle cx="32" cy="30" r="22" fill="${s.rad('disco', [[0, '#ff7a6e'], [0.7, '#d8302a'], [1, '#9e1d17']], [0.42, 0.38, 0.7])}"/>`
    + '<circle cx="32" cy="30" r="21.3" fill="none" stroke="#fff" stroke-opacity="0.25" stroke-width="0.8"/>'
    + '<path d="M23 21L41 39M41 21L23 39" stroke="#7a1410" stroke-width="7" stroke-linecap="round" transform="translate(0 1)" opacity="0.5"/>'
    + '<path d="M23 21L41 39M41 21L23 39" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'
    + '<ellipse cx="27" cy="16" rx="10" ry="4.5" fill="#fff" opacity="0.18"/>');
}

function iconeLanterna(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 28, 60, 16, 2.2) + '<g transform="translate(-3 3) rotate(38 32 34) translate(0 4)">';
  c += `<path d="M22 10H42L54 -10H10Z" fill="${s.lin('facho', [[0, '#fff3b8', 0], [0.6, '#fff3b8', 0.35], [1, '#fff3b8', 0.75]])}"/>`
    + `<path d="M21 10H43L39.5 22H24.5Z" fill="${s.lin('cabeca', PALETA.escuro, [0, 0, 1, 0])}"/>`
    + `<ellipse cx="32" cy="10" rx="11" ry="2.6" fill="${s.rad('lente', [[0, '#ffffff'], [1, '#ffe07a']])}" stroke="#2b2d32" stroke-width="0.6"/>`
    + `<rect x="24.5" y="21" width="15" height="4" fill="${s.lin('anel', [[0, '#ffe066'], [1, '#c99600']], [0, 0, 1, 0])}"/>`
    + `<rect x="25.5" y="25" width="13" height="32" rx="2.4" fill="${s.lin('corpo', PALETA.escuro, [0, 0, 1, 0])}"/>`
    + '<rect x="30" y="30" width="4" height="6" rx="1.4" fill="#d8302a"/>'
    + '<path d="M27 40h10M27 43h10M27 46h10" stroke="#5a5d63" stroke-width="0.7"/>'
    + '<rect x="27" y="26" width="1.3" height="28" rx="0.6" fill="#fff" opacity="0.18"/>';
  return s.fim(`${c}</g>`);
}

function iconeCaixaFerramentas(prefixo) {
  const s = novoSvg(prefixo);
  return s.fim(sombra(s, 32, 59, 24, 2.6)
    + '<path d="M24 22V16a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6" fill="none" stroke="#2b2d32" stroke-width="3"/>'
    + bloco(s, 8, 22, 44, 34, { d: 5, r: 2.4, frente: s.lin('caixa', [[0, '#ff6b5e'], [1, '#a8231c']], [0, 0, 1, 1]), lado: '#7a1410', topo: '#e0483f' })
    + '<path d="M8 32H52" stroke="#6e120d" stroke-width="1.2"/><rect x="28" y="29" width="8" height="6" rx="1" fill="#c9ccd2" stroke="#55585e" stroke-width="0.5"/>');
}

// ---------- emendas (rodada 12) ----------
/** Conector de alavanca generico (sem marca): corpo translucido, uma alavanca laranja por via, furos dos fios em cima. */
function iconeConector(vias, prefixo) {
  const s = novoSvg(prefixo);
  const pv = vias >= 5 ? 8.4 : 10.5; // largura de cada via
  const w = Math.round(vias * pv + 4);
  const x = Math.round((64 - w - 5) / 2);
  const y = 18;
  const h = 30;
  let c = sombra(s, 32, 56, w / 2 + 6, 2.6);
  c += bloco(s, x, y, w, h, { d: 5, r: 2.2, frente: s.lin('corpo', [[0, '#eef3f5', 0.92], [1, '#b9c6cc', 0.85]], [0, 0, 1, 1]), lado: '#8fa0a8', topo: '#dfe8ec' });
  for (let k = 0; k < vias; k++) {
    const cx = x + 2 + pv * (k + 0.5);
    // cobre visto pelo corpo translucido + furo do fio
    c += `<rect x="${cx - 1.4}" y="${y + 5}" width="2.8" height="9" rx="1" fill="#d07a3e" opacity="0.75"/>`
      + `<ellipse cx="${cx + 1.6}" cy="${y - 1.2}" rx="2.2" ry="1.1" fill="#24272b"/>`;
    // alavanca laranja (fechada, deitada na frente)
    c += `<rect x="${cx - pv / 2 + 1.1}" y="${y + 15}" width="${pv - 2.2}" height="13" rx="1.6" fill="${s.lin('alavanca', [[0, '#ffb04d'], [1, '#d9660b']])}" stroke="#9c4605" stroke-width="0.5"/>`
      + `<rect x="${cx - pv / 2 + 2}" y="${y + 16}" width="${pv - 4}" height="1.4" rx="0.7" fill="#fff" opacity="0.35"/>`;
  }
  c += texto(x + w / 2, y + 12.5, `${vias}`, { tam: 7, cor: '#3b4247', peso: 800, contorno: '#eef3f5' });
  return s.fim(c);
}

/** Fita isolante: rolo preto com a ponta solta e uma emenda torcida de cobre. */
function iconeFita(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 30, 57, 22, 2.6);
  c += `<ellipse cx="27" cy="34" rx="20" ry="19" fill="${s.rad('rolo', [[0, '#55585f'], [0.7, '#23252a'], [1, '#121316']], [0.4, 0.35, 0.7])}"/>`
    + '<ellipse cx="27" cy="34" rx="9" ry="8.5" fill="#d8c9a3" stroke="#8d7b52" stroke-width="1"/><ellipse cx="27" cy="34" rx="6" ry="5.6" fill="#f2efe6" opacity="0.25"/>'
    + '<path d="M44 42Q50 50 58 50L58 56Q48 56 41 47Z" fill="#1b1c1f"/>'
    + '<path d="M12 22A20 19 0 0 1 30 15" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round"/>';
  // emenda torcida (cobre em espiral) saindo do rolo
  c += '<path d="M40 12L54 26" stroke="#7a3d14" stroke-width="5" stroke-linecap="round"/>'
    + `<path d="M40 12L54 26" stroke="${s.lin('cobre', [[0, '#f3b07a'], [1, '#b8612a']], [0, 0, 1, 1])}" stroke-width="3.6" stroke-linecap="round"/>`
    + '<path d="M42 16l3-3M45 19l3-3M48 22l3-3M51 25l2-2" stroke="#7a3d14" stroke-width="0.9" stroke-linecap="round"/>';
  return s.fim(c);
}

// Rodada 15 (medicao): multimetro com visor e seletor, caneta detectora com LED, testador de tomada com 3 LEDs.
function iconeMultimetro(prefixo) {
  const s = novoSvg(prefixo);
  const capa = s.lin('capa', [[0, '#ffd23f'], [1, '#d99a00']], [0, 0, 1, 1]);
  let c = sombra(s, 32, 60, 17, 2.2);
  // pontas de prova (vermelha e preta) saindo por baixo
  c += '<path d="M24 52Q16 58 8 50" stroke="#c62828" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M40 52Q48 58 56 50" stroke="#1d1d1f" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  c += `<rect x="16" y="5" width="32" height="50" rx="6" fill="${capa}" stroke="#8a6200" stroke-width="0.8"/>`
    + `<rect x="19.5" y="8.5" width="25" height="43" rx="3.6" fill="${s.lin('corpo', [[0, '#3b3e44'], [1, '#1c1d20']])}"/>`
    + `<rect x="22" y="11" width="20" height="10" rx="1.4" fill="${s.lin('lcd', [[0, '#c9e2b3'], [1, '#93b97a']])}" stroke="#0f1a0a" stroke-width="0.5"/>`
    + '<path d="M25 18.5h2.4v-5h-2.4M29 13.5v5M31 13.5h2.4v2.5h-2.4v2.5h2.4M36 13.5h2.4v5h-2.4v-5" stroke="#1d2b14" stroke-width="0.9" fill="none"/>';
  // seletor rotativo
  c += `<circle cx="32" cy="34" r="8" fill="${s.rad('dial', [[0, '#6e727a'], [1, '#26282c']], [0.4, 0.35, 0.7])}" stroke="#0f1012" stroke-width="0.6"/>`
    + '<path d="M32 34L37.5 28.5" stroke="#f2f2ee" stroke-width="2" stroke-linecap="round"/>'
    + '<g fill="#f2f2ee"><circle cx="24" cy="27" r="0.9"/><circle cx="40" cy="27" r="0.9"/><circle cx="22.5" cy="36" r="0.9"/><circle cx="41.5" cy="36" r="0.9"/></g>';
  c += '<circle cx="25" cy="47" r="2.2" fill="#c62828" stroke="#3a0d0d" stroke-width="0.5"/><circle cx="39" cy="47" r="2.2" fill="#141416" stroke="#000" stroke-width="0.5"/>';
  return s.fim(c);
}

function iconeDetector(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 60, 14, 2) + '<g transform="rotate(35 32 32)">';
  c += `<rect x="27" y="14" width="10" height="44" rx="5" fill="${s.lin('corpo', [[0, '#fff36b'], [0.5, '#f2d000'], [1, '#a88f00']], [0, 0, 1, 0])}" stroke="#7a6800" stroke-width="0.6"/>`
    + `<path d="M28 15Q32 2 36 15Z" fill="${s.lin('ponta', [[0, '#ff7d70'], [1, '#b0241b']], [0, 0, 1, 0])}"/>`
    + `<rect x="28.6" y="20" width="6.8" height="6" rx="1.6" fill="${s.rad('led', [[0, '#fff2f0'], [0.4, '#ff3b30'], [1, '#8f0d06']])}"/>`
    + '<rect x="27" y="44" width="10" height="3" fill="#2b2d32"/><rect x="30.2" y="54" width="3.6" height="5" rx="1" fill="#2b2d32"/>';
  c += '</g><g fill="none" stroke="#ff3b30" stroke-width="1.4" stroke-linecap="round"><path d="M10 14q-3 4 0 8"/><path d="M6 11q-5 7 0 14"/></g>';
  return s.fim(c);
}

function iconeTestador(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 60, 16, 2.2);
  // plugue (2 pinos + terra) em cima, corpo com 3 LEDs
  c += '<rect x="24.5" y="3" width="3" height="10" rx="1.2" fill="#b9bdc4"/><rect x="36.5" y="3" width="3" height="10" rx="1.2" fill="#b9bdc4"/><rect x="30.5" y="6" width="3" height="8" rx="1.2" fill="#b9bdc4"/>';
  c += `<rect x="14" y="12" width="36" height="44" rx="9" fill="${s.lin('corpo', [[0, '#fbfaf6'], [1, '#c9c4b8']], [0, 0, 1, 1])}" stroke="#8d887c" stroke-width="0.8"/>`;
  const led = (cx, cor, nome) => `<circle cx="${cx}" cy="30" r="4" fill="${s.rad(nome, [[0, '#fffbe8'], [0.45, cor], [1, tom(cor, -0.5)]])}" stroke="#55585f" stroke-width="0.5"/>`;
  c += led(22, '#ffb300', 'l1') + led(32, '#ffb300', 'l2') + led(42, '#e53935', 'l3');
  c += '<g fill="#77746d"><rect x="18" y="40" width="28" height="1.6" rx="0.8"/><rect x="18" y="44.5" width="22" height="1.6" rx="0.8"/><rect x="18" y="49" width="25" height="1.6" rx="0.8"/></g>';
  return s.fim(c);
}

// Rodada 16: barramento avulso (isolador azul/verde com a barra de latao e os parafusos) e pente de fase.
function iconeBarramento(tipo, furos, prefixo) {
  const s = novoSvg(prefixo);
  const cor = tipo === 'terra' ? ['#4fbf5a', '#21802c', '#17611f'] : ['#4a8fe0', '#1f5fb0', '#174887'];
  const w = furos >= 12 ? 54 : 44;
  const x = Math.round((64 - w - 4) / 2);
  let c = sombra(s, 32, 50, w / 2 + 5, 2.4);
  c += bloco(s, x, 30, w, 14, { d: 4, r: 2, frente: s.lin('iso', [[0, cor[0]], [1, cor[1]]]), lado: cor[2], topo: tom(cor[0], 0.25) });
  c += `<rect x="${x + 2}" y="21" width="${w - 4}" height="9" rx="1" fill="${s.lin('latao', [[0, '#f3d27a'], [1, '#b8892b']])}" stroke="#8a6517" stroke-width="0.6"/>`;
  const passo = (w - 6) / furos;
  for (let k = 0; k < furos; k++) {
    const cx = x + 3 + passo * (k + 0.5);
    c += `<circle cx="${cx.toFixed(1)}" cy="25.5" r="${Math.min(1.7, passo * 0.36).toFixed(2)}" fill="#6b4d10"/><path d="M${(cx - 0.9).toFixed(1)} 25.5h1.8" stroke="#f6e3a8" stroke-width="0.5"/>`;
  }
  c += texto(32, 41.5, tipo === 'terra' ? `⏚ ${furos}` : `N ${furos}`, { tam: 7.5, cor: '#fff', peso: 800 });
  return s.fim(c);
}
function iconePente(fases, prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 50, 27, 2.4);
  // Barra isolada (cinza) com os dentes de cobre que entram nos bornes de entrada.
  c += bloco(s, 6, 20, 50, 9, { d: 4, r: 2, frente: s.lin('iso', [[0, '#d7d9dc'], [1, '#9ea3a8']]), lado: '#7d8287', topo: '#eceef0' });
  for (let k = 0; k < 6; k++) {
    const x = 9 + k * 8;
    const cobre = fases === 2 && k % 2 ? ['#f0a35f', '#a24c16'] : ['#f3b07a', '#b8612a'];
    c += `<rect x="${x}" y="29" width="4" height="15" rx="0.8" fill="${s.lin(`dente${cobre[0].slice(1)}`, [[0, cobre[0]], [1, cobre[1]]])}"/>`;
  }
  c += texto(31, 27, fases === 2 ? '2F' : '1F', { tam: 7, cor: '#2a2d31', peso: 800 });
  if (fases === 2) c += '<path d="M8 17H54" stroke="#c0392b" stroke-width="1.4" stroke-dasharray="3 2"/>';
  return s.fim(c);
}

// Rodada 19: organizar o quadro. Canaleta (calha cinza com rasgos e tampa) e tampa cega (1 modulo DIN liso).
function iconeCanaleta(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 52, 26, 2.4);
  c += bloco(s, 8, 14, 46, 32, { d: 5, r: 2, frente: s.lin('cal', [[0, '#c9ccd0'], [1, '#8f949a']]), lado: '#74797f', topo: '#e4e6e9' });
  for (let k = 0; k < 6; k++) c += `<rect x="${11 + k * 7}" y="18" width="3.2" height="24" rx="0.8" fill="#5f646a"/>`;
  c += '<path d="M14 30H50" stroke="#c0392b" stroke-width="2.2"/><path d="M14 34H50" stroke="#2f6fd1" stroke-width="2.2"/>';
  return s.fim(c);
}
function iconeTampaCega(prefixo) {
  const s = novoSvg(prefixo);
  let c = sombra(s, 32, 54, 14, 2.2);
  c += '<rect x="6" y="28" width="52" height="8" rx="1.5" fill="#9aa0a6"/>';
  c += bloco(s, 22, 10, 20, 44, { d: 4, r: 2.5, frente: s.lin('cega', [[0, '#f4f3ef'], [1, '#d6d4cd']]), lado: '#b5b3ac', topo: '#fbfaf7' });
  c += texto(32, 36, '—', { tam: 12, cor: '#8a877f', peso: 800 });
  return s.fim(c);
}

// Rodada 32: derivar no quadro. Bornes com (ou sem) ponte no trilho, repartidor e o trilho a mais.
function trilhoDesenhado(s, x, w, y = 27) {
  return `<rect x="${x}" y="${y}" width="${w}" height="11" rx="1.2" fill="${s.lin('trilho', PALETA.metal)}" stroke="#5e646b" stroke-width="0.5"/>`
    + `<path d="M${x + 1} ${y + 2.4}H${x + w - 1}M${x + 1} ${y + 8.6}H${x + w - 1}" stroke="#777c84" stroke-width="0.7"/>`;
}
function iconeBornes(cor, pecas, ponte, prefixo) {
  const s = novoSvg(prefixo);
  const c0 = cor === 'azul' ? ['#5b9be6', '#1f5fb0', '#174887'] : ['#eceae4', '#bfbbb0', '#8d897e'];
  const passo = pecas > 3 ? 8.6 : 11.5;
  const w = passo * pecas, x0 = (64 - w - 6) / 2;
  let c = sombra(s, 32, 57, w / 2 + 9, 2.4) + trilhoDesenhado(s, 3, 58);
  for (let k = 0; k < pecas; k++) {
    const x = x0 + k * passo;
    c += `<rect x="${x.toFixed(1)}" y="10" width="${(passo - 0.8).toFixed(1)}" height="45" rx="1.6" fill="${s.lin('borne', [[0, c0[0]], [1, c0[1]]], [0, 0, 1, 1])}" stroke="${c0[2]}" stroke-width="0.6"/>`;
    for (const y of [16, 49]) c += `<circle cx="${(x + passo / 2 - 0.4).toFixed(1)}" cy="${y}" r="${Math.min(3, passo * 0.3).toFixed(1)}" fill="${s.rad('parafuso', [[0, '#f4f5f7'], [0.7, '#a5aab2'], [1, '#6d727a']], [0.4, 0.35, 0.65])}" stroke="#4a4d53" stroke-width="0.5"/>`;
  }
  c += `<rect x="${(x0 + w).toFixed(1)}" y="14" width="5" height="37" rx="1" fill="#f3f2ee" stroke="#a9a498" stroke-width="0.5"/>`;
  if (ponte) {
    c += `<rect x="${(x0 + 2).toFixed(1)}" y="29.5" width="${(w - 4.8).toFixed(1)}" height="6" rx="1.4" fill="${s.lin('latao', [[0, '#f3d27a'], [1, '#b8892b']])}" stroke="#8a6517" stroke-width="0.7"/>`;
    for (let k = 0; k < pecas; k++) c += `<circle cx="${(x0 + (k + 0.5) * passo - 0.4).toFixed(1)}" cy="32.5" r="1.5" fill="#6b4d10"/>`;
  }
  return s.fim(c);
}
function iconeRepartidor(prefixo) {
  const s = novoSvg(prefixo);
  const aco = s.rad('parafuso', [[0, '#f4f5f7'], [0.7, '#a5aab2'], [1, '#6d727a']], [0.4, 0.35, 0.65]);
  let c = sombra(s, 32, 57, 22, 2.4) + trilhoDesenhado(s, 3, 58);
  c += bloco(s, 13, 10, 34, 45, { d: 4, r: 2, frente: s.lin('corpo', PALETA.escuro), lado: '#141517', topo: '#5a5d63' });
  c += `<rect x="16" y="28.5" width="28" height="6" rx="1" fill="${s.lin('latao', [[0, '#f3d27a'], [1, '#b8892b']])}"/>`;
  c += `<circle cx="30" cy="18.5" r="4.4" fill="${aco}" stroke="#4a4d53" stroke-width="0.6"/>`;
  for (const [x, y] of [[19, 19], [41, 19], [18, 45], [26, 45], [34, 45], [42, 45]]) c += `<circle cx="${x}" cy="${y}" r="2.7" fill="${aco}" stroke="#4a4d53" stroke-width="0.5"/>`;
  return s.fim(c + texto(30, 40.3, '1 → 6', { tam: 6.5, cor: '#f3d27a', peso: 800 }));
}
function iconeTrilho(curto, prefixo) {
  const s = novoSvg(prefixo);
  const w = curto ? 32 : 58, x = (64 - w) / 2;
  let c = sombra(s, 32, 45, w / 2 + 3, 2.4);
  c += `<rect x="${x}" y="20" width="${w}" height="21" rx="1.6" fill="${s.lin('metal', PALETA.metal)}" stroke="#5e646b" stroke-width="0.7"/>`;
  c += `<path d="M${x + 1} 24.5H${x + w - 1}M${x + 1} 36.5H${x + w - 1}" stroke="#6f757d" stroke-width="1"/>`;
  for (let k = 0; k < (curto ? 3 : 6); k++) c += `<rect x="${(x + 3.2 + k * 9.2).toFixed(1)}" y="28.6" width="6" height="3.8" rx="1.9" fill="#3b3f45"/>`;
  return s.fim(c + texto(32, 16, curto ? 'curto' : 'DIN', { tam: 8, cor: '#ecebe6', peso: 800, contorno: '#15171b' }));
}

function iconeDesconhecido(prefixo) {
  const s = novoSvg(prefixo);
  return s.fim(bloco(s, 12, 14, 38, 40, { d: 5, r: 4, frente: s.lin('f', [[0, '#5a5d63'], [1, '#33353a']], [0, 0, 1, 1]), lado: '#25272b', topo: '#6b6e74' })
    + texto(31, 42, '?', { tam: 24, cor: '#ecebe6', peso: 800 }));
}

// Rodada 27: conjunto de teclas e tomadas desenhado pelas pecas dele (src/jogo/conjuntos.js), 4x2 ou 4x4.
function iconeConjunto(tipo, prefixo) {
  const s = novoSvg(prefixo);
  const largo = conjuntoDe(tipo)?.caixa === '4x4';
  const cy = 31.5, k = 6.1; // centro da placa e px por cm
  let c = largo
    ? sombra(s, 32, 59.5, 27, 2.6) + bloco(s, 6, 6, 51, 51, { d: 3, r: 3, frente: s.lin('branco', PALETA.branco, [0, 0, 1, 1]), lado: s.lin('lado', PALETA.lado, [0, 0, 1, 0]), topo: s.lin('topo', PALETA.topo) })
    : espelho(s);
  const cx = largo ? 31.5 : 32;
  const traco = (d) => `<path d="${d}" fill="none" stroke="#5b5e64" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const q of partesDoModulo({ tipo })) {
    const x = cx + q.x * k * (largo ? 1.75 : 1), y = cy - q.y * k;
    if (q.tomada) {
      const vinte = q.correnteA >= 20;
      c += `<circle cx="${x}" cy="${y}" r="6.3" fill="${vinte ? '#e7b9b4' : '#d9d5cb'}" stroke="${vinte ? '#b3261e' : '#aaa598'}" stroke-width="0.6"/>`
        + [[-3.1, 1], [3.1, 1], [0, -2.3]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${vinte ? 1.4 : 1}" fill="#141416"/>`).join('');
      continue;
    }
    c += `<rect x="${x - 8}" y="${y - 5.9}" width="16" height="11.8" rx="1.6" fill="#f3f1ea" stroke="#a9a498" stroke-width="0.7"/>`;
    if (q.tipo === 'simples') c += traco(`M${x - 2.6} ${y - 3.4}h5.2`);
    else if (q.tipo === 'paralelo') c += traco(`M${x - 2.4} ${y + 3.6}V${y - 3.6}m-1.9 1.9l1.9-1.9 1.9 1.9M${x + 2.4} ${y - 3.6}v7.2m-1.9-1.9l1.9 1.9 1.9-1.9`);
    else if (q.tipo === 'intermediario') c += traco(`M${x - 3.6} ${y - 3.4}l7.2 6.8M${x + 3.6} ${y - 3.4}l-7.2 6.8`);
    else if (q.tipo === 'bipolar') c += traco(`M${x - 2.4} ${y - 3.4}v6.8M${x + 2.4} ${y - 3.4}v6.8`);
    else c += traco(`M${x - 4.4} ${y - 3.4}v6.8M${x + 4.4} ${y - 3.4}v6.8M${x} ${y + 3.4}V${y - 3.4}m-1.7 1.7l1.7-1.7 1.7 1.7`);
  }
  return s.fim(c);
}

// Rodada 16: modulos combinados num espelho 4x2.
function iconeCombinado(tipo, prefixo) {
  const s = novoSvg(prefixo);
  let c = espelho(s);
  if (tipo === 'pulsador') c += '<circle cx="32" cy="31" r="7" fill="#e6e3da" stroke="#a9a498" stroke-width="0.8"/><circle cx="32" cy="31" r="4.2" fill="#f7f6f1"/><path d="M29.5 31h5M32 28.5v5" stroke="#c7a12a" stroke-width="1"/>';
  else if (tipo === 'campainha') c += '<path d="M24 40h16l-2-3V29a6 6 0 0 0-12 0v8Z" fill="#f2c94c" stroke="#a37c12" stroke-width="0.9"/><circle cx="32" cy="42.5" r="2" fill="#a37c12"/><path d="M20 26q-2 4 0 8M44 26q2 4 0 8" fill="none" stroke="#5b5e64" stroke-width="1.2" stroke-linecap="round"/>';
  else c += '<rect x="25" y="14" width="14" height="35" rx="1.6" fill="#f6f5f0" stroke="#d2cdc1" stroke-width="0.6"/>' + texto(32, 35, 'cego', { tam: 5.5, cor: '#9b968a', peso: 700 });
  return s.fim(c);
}

// ---------- tabela id → icone ----------
const PONTOS = {
  'tomada-10': (p) => iconeTomada(10, p),
  'tomada-20': (p) => iconeTomada(20, p),
  'interruptor-simples': (p) => iconeInterruptor(false, p),
  'interruptor-paralelo': (p) => iconeInterruptor(true, p),
  'interruptor-intermediario': (p) => iconeInterruptor(true, p, true),
  ...Object.fromEntries(['tomada-dupla', 'interruptor-tomada', 'interruptor-duplo', ...CONJUNTOS.map((c) => c.id)].map((id) => [id, (p) => iconeConjunto(id, p)])),
  'espelho-cego': (p) => iconeCombinado('cego', p),
  'botao-campainha': (p) => iconeCombinado('pulsador', p),
  campainha: (p) => iconeCombinado('campainha', p),
  'luz-teto': (p) => iconeLuzTeto(p, 'LED 9W'),
  'luz-teto-led-12': (p) => iconeLuzTeto(p, 'LED 12W'),
  'luz-teto-led-15': (p) => iconeLuzTeto(p, 'LED 15W'),
  'luz-teto-inc-60-127': (p) => iconeLuzTeto(p, '60W 127V'),
  'luz-teto-inc-60-220': (p) => iconeLuzTeto(p, '60W 220V'),
  'plafon-led-18': (p) => iconeLuzTeto(p, 'LED 18W', true),
  // Rodada 17: incandescente de uma tensao so e chuveiro 127/220 (a tensao na etiqueta).
  'luz-teto-inc-127': (p) => iconeLuzTeto(p, '100W 127V'),
  'luz-teto-inc-220': (p) => iconeLuzTeto(p, '100W 220V'),
  arandela: iconeArandela,
  chuveiro: (p) => iconeChuveiro(p, '220 V'),
  'chuveiro-127': (p) => iconeChuveiro(p, '127 V'),
  'caixa-4x2': (p) => iconeCaixa('4x2', p),
  'caixa-4x4': (p) => iconeCaixa('4x4', p),
  'caixa-octogonal': (p) => iconeCaixa('octogonal', p),
  'caixa-20x20': (p) => iconeCaixa('20x20', p),
};
const FERRAMENTAS = {
  mao: iconeMao,
  desencapador: iconeDesencapador,
  chave: iconeChaveFenda,
  etiqueta: iconeEtiqueta,
  marreta: iconeMarreta,
  remover: iconeRemover,
  lanterna: iconeLanterna,
  multimetro: iconeMultimetro,
  detector: iconeDetector,
  testador: iconeTestador,
  'encostar-descalco': (p) => iconeEncostar('descalco', p),
  'encostar-molhado': (p) => iconeEncostar('molhado', p),
  'encostar-bota': (p) => iconeEncostar('bota', p),
};
const CATEGORIA_DO_PREFIXO = { quadro: 'quadro', barramento: 'quadro', pente: 'quadro', canaleta: 'quadro', cega: 'quadro', bornes: 'quadro', repartidor: 'quadro', trilho: 'quadro', dj: 'quadro', dr: 'quadro', idr: 'quadro', dps: 'quadro', ponto: 'pontos', eletroduto: 'infra', fio: 'fios', ferr: 'ferramentas', emenda: 'emendas' };
const POLEGADAS = { 20: '1/2"', 25: '3/4"', 32: '1"', 40: '1¼"' };

/** Generico por categoria do catalogo ('quadro' | 'pontos' | 'infra' | 'fios' | 'ferramentas'). */
export function iconeGenerico(categoria, prefixo) {
  if (categoria === 'quadro') {
    const s = novoSvg(prefixo);
    return s.fim(moduloDin(s, { n: 1, tipo: 'disjuntor' }));
  }
  if (categoria === 'pontos') {
    const s = novoSvg(prefixo);
    return s.fim(espelho(s));
  }
  if (categoria === 'infra') return iconeConduite(25, '', prefixo);
  if (categoria === 'fios') return iconeFio('cinza', null, prefixo);
  if (categoria === 'ferramentas') return iconeCaixaFerramentas(prefixo);
  if (categoria === 'emendas') return iconeConector(1, prefixo);
  return iconeDesconhecido(prefixo);
}

/** Categoria do catalogo pelo id ('dj:1:C:10' → 'quadro'); null se o prefixo nao for conhecido. */
export const categoriaDoId = (itemId) => CATEGORIA_DO_PREFIXO[String(itemId ?? '').split(':')[0]] ?? null;

/**
 * Icone de um item do catalogo do Livre pelo id ('quadro:12', 'dj:2:C:40', 'dr:40', 'idr:20', 'dps',
 * 'ponto:tomada-20', 'eletroduto:32', 'fio:2.5:azul-claro', 'ferr:mao'). Sempre devolve um SVG: itens sem
 * desenho proprio recebem o generico da categoria. opcoes.prefixo fixa os ids internos (testes, folha).
 */
export function iconeDe(itemId, { prefixo } = {}) {
  const partes = String(itemId ?? '').split(':');
  const [tipo, a, b, cc] = partes;
  let svg = null;
  if (tipo === 'quadro' && Number(a) > 0) svg = iconeQuadro(Number(a), prefixo);
  else if (tipo === 'dj' && (a === '1' || a === '2') && b && Number(cc) > 0) svg = iconeDisjuntor(Number(a), b, Number(cc), prefixo);
  else if (tipo === 'dr' && Number(a) > 0) svg = iconeDR(Number(a), prefixo);
  else if (tipo === 'idr' && Number(a) > 0) svg = iconeDDR(Number(a), prefixo);
  else if (tipo === 'dps') svg = iconeDPS(prefixo);
  else if (tipo === 'barramento' && (a === 'neutro' || a === 'terra') && Number(b) > 0) svg = iconeBarramento(a, Number(b), prefixo);
  else if (tipo === 'pente' && (a === '1' || a === '2')) svg = iconePente(Number(a), prefixo);
  else if (tipo === 'canaleta') svg = iconeCanaleta(prefixo);
  else if (tipo === 'cega') svg = iconeTampaCega(prefixo);
  else if (tipo === 'bornes' && Number(b) > 0) svg = iconeBornes(a === 'azul' ? 'azul' : 'cinza', Number(b), a !== 'passagem', prefixo);
  else if (tipo === 'repartidor') svg = iconeRepartidor(prefixo);
  else if (tipo === 'trilho') svg = iconeTrilho(a === 'curto', prefixo);
  else if (tipo === 'ponto' && PONTOS[a]) svg = PONTOS[a](prefixo);
  else if (tipo === 'eletroduto' && Number(a) > 0) svg = iconeConduite(Number(a), POLEGADAS[a] ?? `Ø${a}`, prefixo);
  else if (tipo === 'fio' && Number(a) > 0) svg = iconeFio(partes.slice(2).join(':') || 'cinza', Number(a), prefixo);
  else if (tipo === 'ferr' && FERRAMENTAS[a]) svg = FERRAMENTAS[a](prefixo);
  else if (tipo === 'emenda' && a === 'conector' && Number(b) > 0) svg = iconeConector(Number(b), prefixo);
  else if (tipo === 'emenda' && a === 'fita') svg = iconeFita(prefixo);
  return svg ?? iconeGenerico(categoriaDoId(itemId), prefixo);
}

/** Ids com desenho proprio fora do catalogo (ex.: a lanterna, que e tecla L). Para a folha de contato. */
export const ICONES_EXTRAS = Object.freeze(['ferr:lanterna']);

/** Pecas de desenho para outros modulos de icones (src/ui/iconesAparelhos.js). */
export { novoSvg, sombra, bloco, PALETA };
