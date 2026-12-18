// Texturas procedurais em canvas (sem arquivos de imagem), com mapa de cor, normal e ORM
// (R = oclusao, G = rugosidade). Todas repetem sem emenda (ruido periodico e desenho com "wrap").
// Escala fisica: cada tipo tem um tamanho em metros (tamM) e a textura ja sai com repeat = 1/tamM,
// entao a geometria so precisa ter UV em metros. Cache por tipo: gera uma vez e reaproveita.
import * as THREE from 'three';

// Gerador pseudoaleatorio com semente, para a textura sair igual toda vez.
function aleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const suave = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Ruido de valor periodico w x h com cx x cy celulas (repete na borda). Saida em 0..1. */
function ruido(w, h, cx, cy, rnd) {
  const g = new Float32Array(cx * cy);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = (y / h) * cy;
    const y0 = Math.floor(gy);
    const fy = suave(gy - y0);
    const r0 = (y0 % cy) * cx;
    const r1 = ((y0 + 1) % cy) * cx;
    for (let x = 0; x < w; x++) {
      const gx = (x / w) * cx;
      const x0 = Math.floor(gx);
      const fx = suave(gx - x0);
      const c0 = x0 % cx;
      const c1 = (x0 + 1) % cx;
      out[y * w + x] = lerp(lerp(g[r0 + c0], g[r0 + c1], fx), lerp(g[r1 + c0], g[r1 + c1], fx), fy);
    }
  }
  return out;
}

/** Soma de oitavas (fBm) periodica, 0..1 aproximado. */
function fbm(w, h, cx, cy, oitavas, rnd) {
  const out = new Float32Array(w * h);
  let amp = 1;
  let soma = 0;
  for (let o = 0; o < oitavas; o++) {
    const r = ruido(w, h, cx << o, cy << o, rnd);
    for (let i = 0; i < out.length; i++) out[i] += r[i] * amp;
    soma += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= soma;
  return out;
}

/** Desenha um disco suave (com wrap) somando `f(t)` (t = 0 no centro, 1 na borda) em `alvo`. */
function disco(alvo, w, h, cx, cy, r, f) {
  const r2 = r * r;
  const x0 = Math.floor(cx - r);
  const y0 = Math.floor(cy - r);
  for (let y = y0; y <= cy + r; y++) {
    const dy = y - cy;
    const yy = ((y % h) + h) % h;
    for (let x = x0; x <= cx + r; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const xx = ((x % w) + w) % w;
      f(yy * w + xx, Math.sqrt(d2) / r, dx, dy);
    }
  }
}

/** Normal (espaco tangente, verde para cima) a partir da altura, com wrap. */
function normalDeAltura(alt, w, h, forca) {
  const img = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ya = ((y - 1 + h) % h) * w;
    const yb = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const xa = (x - 1 + w) % w;
      const xb = (x + 1) % w;
      // Linha da imagem cresce para baixo; v cresce para cima.
      const nx = -(alt[y * w + xb] - alt[y * w + xa]) * forca;
      const ny = (alt[yb + x] - alt[ya + x]) * forca;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      img[i] = (nx / l) * 127.5 + 127.5;
      img[i + 1] = (ny / l) * 127.5 + 127.5;
      img[i + 2] = (1 / l) * 127.5 + 127.5;
      img[i + 3] = 255;
    }
  }
  return img;
}

function paraCanvas(w, h, rgba) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return c;
}

function textura(c, cor, tamM) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.repeat.set(1 / tamM[0], 1 / tamM[1]);
  t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

// ---------- geradores: cada um preenche cor (r,g,b 0..1, sRGB), alt (0..1), rug e ao ----------

function campos(w, h) {
  const n = w * h;
  return { r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n), alt: new Float32Array(n), rug: new Float32Array(n).fill(0.9), ao: new Float32Array(n).fill(1) };
}

function pintarBase(c, base, var1, intens) {
  for (let i = 0; i < c.r.length; i++) {
    const k = 1 + (var1[i] - 0.5) * intens;
    c.r[i] = base[0] * k;
    c.g[i] = base[1] * k;
    c.b[i] = base[2] * k;
  }
}

// Grao fino de areia (altura e cor).
function grao(c, w, h, rnd, ampAlt, ampCor) {
  const fino = ruido(w, h, w >> 2, h >> 2, rnd);
  for (let i = 0; i < c.r.length; i++) {
    const n = fino[i] - 0.5 + (rnd() - 0.5) * 0.8;
    c.alt[i] += n * ampAlt;
    const k = 1 + n * ampCor;
    c.r[i] *= k;
    c.g[i] *= k;
    c.b[i] *= k;
  }
}

const GERADORES = {
  // Reboco/emboco desempenado: cinza areia, manchas de umidade e arcos da desempenadeira.
  reboco: { tam: [512, 512], tamM: [1, 1], forca: 1.3, gerar(w, h, rnd, c) {
    pintarBase(c, [0.62, 0.615, 0.6], fbm(w, h, 3, 3, 4, rnd), 0.16);
    const umid = fbm(w, h, 2, 2, 3, rnd);
    for (let i = 0; i < c.r.length; i++) {
      const u = clamp01((umid[i] - 0.55) * 4) * 0.12;
      c.r[i] *= 1 - u;
      c.g[i] *= 1 - u * 0.95;
      c.b[i] *= 1 - u * 0.85;
    }
    // Arcos da desempenadeira: faixas curvas levemente mais lisas e altas.
    for (let k = 0; k < 110; k++) {
      const cx = rnd() * w, cy = rnd() * h, r = 30 + rnd() * 80;
      const a0 = rnd() * Math.PI * 2, vao = 1.2 + rnd() * 2.2, bw = 3 + rnd() * 6, amp = 0.04 + rnd() * 0.08;
      disco(c.alt, w, h, cx, cy, r + bw, (i, t, dx, dy) => {
        const d = t * (r + bw);
        const e = Math.abs(d - r) / bw;
        if (e >= 1) return;
        let ang = Math.atan2(dy, dx) - a0;
        ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (ang > vao) return;
        const p = (1 - e * e) * Math.sin((ang / vao) * Math.PI) * amp;
        c.alt[i] += p;
        c.rug[i] -= p * 1.2;
        c.r[i] *= 1 + p * 0.3;
        c.g[i] *= 1 + p * 0.3;
        c.b[i] *= 1 + p * 0.3;
      });
    }
    grao(c, w, h, rnd, 0.12, 0.1);
  } },

  // Chapisco: argamassa grossa jogada na parede (pelotas escuras e asperas).
  chapisco: { tam: [512, 512], tamM: [0.5, 0.5], forca: 2.2, gerar(w, h, rnd, c) {
    const n = fbm(w, h, 96, 96, 2, rnd);
    const n2 = fbm(w, h, 6, 6, 3, rnd);
    for (let i = 0; i < c.r.length; i++) {
      const p = suave(clamp01((n[i] - 0.4) / 0.25));
      const k = (0.8 + p * 0.2) * (0.92 + n2[i] * 0.16);
      c.r[i] = 0.5 * k;
      c.g[i] = 0.49 * k;
      c.b[i] = 0.47 * k;
      c.alt[i] = p;
      c.ao[i] = 0.6 + 0.4 * p;
    }
    grao(c, w, h, rnd, 0.3, 0.2);
    c.rug.fill(0.97);
  } },

  // Bloco ceramico aparente da obra (antes do reboco): face 29 x 19 cm com estrias horizontais (bloco de
  // vedacao de furos horizontais), junta de argamassa de 1 cm recuada, cor laranja-avermelhada variando por
  // bloco, quinas lascadas e borra de argamassa. 1,20 x 0,80 m = 4 blocos x 4 fiadas em amarracao, 8 px/cm.
  bloco: { tam: [960, 640], tamM: [1.2, 0.8], forca: 2.6, gerar: (w, h, rnd, c) => gerarBloco(w, h, rnd, c, false) },

  // Variante com os furos aparentes (tijolo assentado com os furos para fora): catalogo e variacoes.
  blocoFurado: { tam: [960, 640], tamM: [1.2, 0.8], forca: 2.4, gerar: (w, h, rnd, c) => gerarBloco(w, h, rnd, c, true) },

  // Bloco ceramico de face lisa com estrias (antigo; fica para o catalogo e variacoes).
  blocoEstriado: { tam: [384, 512], tamM: [0.6, 0.8], forca: 2, gerar(w, h, rnd, c) {
    const pxm = w / 0.6;
    const fiada = 0.2 * pxm, comp = 0.3 * pxm, junta = 0.011 * pxm;
    const tons = Array.from({ length: 16 }, () => { const k = 1 + (rnd() - 0.5) * 0.14; return [0.64 * k, 0.43 * k * (1 + (rnd() - 0.5) * 0.06), 0.33 * k]; });
    const borda = fbm(w, h, 24, 32, 3, rnd);
    const mancha = fbm(w, h, 4, 6, 3, rnd);
    const arg = fbm(w, h, 48, 64, 2, rnd);
    for (let y = 0; y < h; y++) {
      const fi = Math.floor(y / fiada);
      const yy = y - fi * fiada;
      const off = fi % 2 ? comp / 2 : 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const xs = (x + off) % w;
        const bi = Math.floor(xs / comp);
        const bx = xs - bi * comp;
        // Distancia ate a junta (com rebarba irregular da argamassa).
        const dj = Math.min(yy, bx) - junta + (borda[i] - 0.5) * 4;
        if (dj < 0) {
          const a = arg[i];
          c.r[i] = 0.56 * (0.9 + a * 0.2);
          c.g[i] = 0.54 * (0.9 + a * 0.2);
          c.b[i] = 0.5 * (0.9 + a * 0.2);
          c.alt[i] = 0.15 + a * 0.35 + Math.max(-1, dj / 3) * 0.1;
          c.rug[i] = 0.97;
          c.ao[i] = 0.6 + a * 0.2;
        } else {
          const t = tons[(fi * 2 + bi) % 16];
          const m = 0.84 + mancha[i] * 0.3;
          // Ranhuras horizontais da face do bloco e quina levemente gasta.
          const ranh = 0.5 + 0.5 * Math.cos((yy / fiada) * Math.PI * 2 * 8);
          const quina = clamp01(dj / 3);
          c.r[i] = t[0] * m * (0.96 + ranh * 0.04);
          c.g[i] = t[1] * m * (0.96 + ranh * 0.04);
          c.b[i] = t[2] * m;
          c.alt[i] = 0.55 + quina * 0.35 + ranh * 0.05;
          c.rug[i] = 0.82;
          c.ao[i] = 0.85 + quina * 0.15;
        }
      }
    }
    grao(c, w, h, rnd, 0.15, 0.08);
  } },

  // Laje de concreto: chapa de compensado 1,22 x 2,44 m deixa junta, veio de madeira e bolhas.
  concreto: { tam: [1024, 512], tamM: [2.44, 1.22], forca: 1.2, gerar(w, h, rnd, c) {
    pintarBase(c, [0.66, 0.65, 0.62], fbm(w, h, 4, 2, 4, rnd), 0.14);
    const veio = fbm(w, h, 6, 96, 2, rnd);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const v = (veio[i] - 0.5) * 0.06;
        c.r[i] *= 1 + v;
        c.g[i] *= 1 + v;
        c.b[i] *= 1 + v;
        c.alt[i] = 0.5 + v * 2;
        // Junta entre chapas: rebarba fina e mancha de nata.
        const dj = Math.min(x, w - 1 - x, y, h - 1 - y);
        if (dj < 6) {
          const k = 1 - dj / 6;
          c.alt[i] += k * 0.5;
          c.r[i] *= 1 - k * 0.12;
          c.g[i] *= 1 - k * 0.12;
          c.b[i] *= 1 - k * 0.1;
          c.ao[i] = 1 - k * 0.15;
        }
      }
    }
    for (let k = 0; k < 420; k++) {
      disco(c.alt, w, h, rnd() * w, rnd() * h, 0.8 + rnd() * rnd() * 3, (i, t) => {
        c.alt[i] -= (1 - t) * 0.6;
        c.r[i] *= 0.7 + t * 0.3;
        c.g[i] *= 0.7 + t * 0.3;
        c.b[i] *= 0.7 + t * 0.3;
        c.ao[i] = Math.min(c.ao[i], 0.5 + t * 0.5);
      });
    }
    grao(c, w, h, rnd, 0.12, 0.06);
    c.rug.fill(0.86);
  } },

  // Contrapiso sarrafeado: risco reto da regua numa direcao, areia e manchas de agua.
  contrapiso: { tam: [512, 512], tamM: [1, 1], forca: 1.6, gerar(w, h, rnd, c) {
    pintarBase(c, [0.52, 0.5, 0.47], fbm(w, h, 3, 3, 4, rnd), 0.18);
    const risco = fbm(w, h, 2, 140, 2, rnd);
    const umid = fbm(w, h, 2, 2, 3, rnd);
    for (let i = 0; i < c.r.length; i++) {
      const s = (risco[i] - 0.5) * 2;
      c.alt[i] = 0.5 + s * 0.35;
      const u = 1 - clamp01((umid[i] - 0.5) * 3) * 0.12 + s * 0.04;
      c.r[i] *= u;
      c.g[i] *= u;
      c.b[i] *= u;
      c.rug[i] = 0.9 + s * 0.04;
    }
    grao(c, w, h, rnd, 0.2, 0.14);
  } },

  // Azulejo 60 x 30 cm (assentado deitado) com rejunte de ~4 mm. 1,20 x 0,60 m = 2 x 2 pecas.
  azulejo: { tam: [512, 256], tamM: [1.2, 0.6], forca: 1.5, gerar(w, h, rnd, c) {
    pecas(c, w, h, rnd, { nx: 2, ny: 2, base: [0.87, 0.86, 0.83], rejunte: [0.6, 0.59, 0.56], varPeca: 0.03, rugPeca: 0.16, veio: 0.04 });
  } },

  // Porcelanato 60 x 60 cm acetinado (piso do box). 1,20 m = 2 x 2 pecas.
  porcelanato: { tam: [512, 512], tamM: [1.2, 1.2], forca: 1.5, gerar(w, h, rnd, c) {
    pecas(c, w, h, rnd, { nx: 2, ny: 2, base: [0.58, 0.57, 0.55], rejunte: [0.42, 0.41, 0.39], varPeca: 0.05, rugPeca: 0.42, veio: 0.12 });
  } },

  // Madeira (porta, batente, cama): veio vertical ondulado.
  madeira: { tam: [256, 512], tamM: [0.4, 0.8], forca: 0.3, gerar(w, h, rnd, c) {
    const torce = fbm(w, h, 2, 4, 4, rnd);
    const fibra = ruido(w, h, 128, 8, rnd);
    const tom = fbm(w, h, 3, 2, 3, rnd);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        // Aneis largos e irregulares (torcao forte de baixa frequencia) e fibra fina.
        const u = (x / w) * 5 + torce[i] * 4;
        const anel = Math.pow(Math.abs(Math.sin(u * Math.PI)), 6);
        const f = fibra[i];
        const k = (0.86 + tom[i] * 0.16) * (1 - anel * 0.14) + (f - 0.5) * 0.1;
        c.r[i] = 0.54 * k;
        c.g[i] = 0.38 * k;
        c.b[i] = 0.25 * k;
        c.alt[i] = f * 0.4 - anel * 0.2;
        c.rug[i] = 0.5 + anel * 0.1;
      }
    }
  } },

  // Granito cinza (cinza andorinha): graos pretos, brancos e cinza.
  granito: { tam: [512, 512], tamM: [0.5, 0.5], forca: 0.3, gerar(w, h, rnd, c) {
    pintarBase(c, [0.56, 0.55, 0.53], fbm(w, h, 6, 6, 3, rnd), 0.2);
    const cores = [[0.12, 0.12, 0.13], [0.86, 0.85, 0.82], [0.35, 0.34, 0.33], [0.7, 0.66, 0.6]];
    for (let k = 0; k < 9000; k++) {
      const cor = cores[(rnd() * rnd() * 4.2) | 0] ?? cores[0];
      disco(c.alt, w, h, rnd() * w, rnd() * h, 0.8 + rnd() * 2.6, (i) => {
        c.r[i] = cor[0];
        c.g[i] = cor[1];
        c.b[i] = cor[2];
      });
    }
    grao(c, w, h, rnd, 0.1, 0.06);
    c.rug.fill(0.22);
  } },

  // Tecido (sofa, cama): trama neutra; a cor vem do material.
  tecido: { tam: [256, 256], tamM: [0.12, 0.12], forca: 1.5, gerar(w, h, rnd, c) {
    const n = ruido(w, h, 32, 32, rnd);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const a = Math.sin((x / w) * Math.PI * 2 * 48);
        const b = Math.sin((y / h) * Math.PI * 2 * 48);
        const t = (a * (b > 0 ? 1 : -1) + 1) / 2;
        const k = 0.86 + t * 0.12 + (n[i] - 0.5) * 0.1;
        c.r[i] = c.g[i] = c.b[i] = k;
        c.alt[i] = t;
        c.rug[i] = 0.95;
        c.ao[i] = 0.85 + t * 0.15;
      }
    }
  } },
};

/**
 * Bloco furado: cada bloco tem a casca (borda) de 1 cm, septos de 0,8 cm e 3 x 2 furos de cantos
 * arredondados. Dentro do furo a cor ja sai escura (a luz direta nao sabe da oclusao: so o aoMap nao basta)
 * e o fundo de baixo do furo, que recebe a luz de cima, um pouco mais claro.
 */
function gerarBloco(w, h, rnd, c, furado) {
  const pxcm = w / 120;
  const comp = 30 * pxcm, fiada = 20 * pxcm, junta = 1.0 * pxcm;
  const casca = 1.8 * pxcm, septo = 1.3 * pxcm, raioFuro = 0.7 * pxcm;
  const estrias = 9; // sulcos horizontais na face do bloco
  const lascas = Array.from({ length: 64 }, () => (rnd() < 0.3 ? { canto: (rnd() * 4) | 0, r: (0.8 + rnd() * 1.6) * pxcm } : null));
  const colunas = 3, linhas = 2;
  const bw = comp - junta, bh = fiada - junta;
  const fw = (bw - 2 * casca - (colunas - 1) * septo) / colunas;
  const fh = (bh - 2 * casca - (linhas - 1) * septo) / linhas;
  const nBlocos = (w / comp) * (h / fiada) * 2;
  // Tom de cada bloco: laranja-avermelhado, uns mais queimados (escuros/vermelhos), uns mais claros.
  const tons = Array.from({ length: nBlocos }, () => {
    // Variacao contida: bloco muito diferente denuncia a repeticao da textura (1,2 x 0,8 m) de longe.
    const k = 0.92 + rnd() * 0.16;
    const ver = (rnd() - 0.5) * 0.1; // mais vermelho ou mais laranja
    const queimado = rnd() < 0.12 ? 0.9 : 1;
    return [0.75 * k * queimado, (0.42 - ver * 0.6) * k * queimado * queimado, (0.27 - ver * 0.3) * k * queimado];
  });
  // Borra de argamassa em alguns blocos (perto da junta de baixo ou de um lado).
  const borras = Array.from({ length: nBlocos }, () => (rnd() < 0.35 ? { lado: rnd() < 0.6 ? 'baixo' : 'lado', forca: 0.4 + rnd() * 0.5 } : null));
  const borda = fbm(w, h, 48, 32, 3, rnd);
  const mancha = fbm(w, h, 8, 6, 3, rnd);
  const fino = fbm(w, h, 120, 80, 2, rnd);
  const arg = fbm(w, h, 96, 64, 2, rnd);
  const borraN = fbm(w, h, 24, 16, 3, rnd);
  const sdRet = (px, py, x0, y0, rw, rh, r) => {
    // distancia com sinal ao retangulo arredondado (negativa dentro)
    const qx = Math.abs(px - (x0 + rw / 2)) - rw / 2 + r;
    const qy = Math.abs(py - (y0 + rh / 2)) - rh / 2 + r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
  };
  for (let y = 0; y < h; y++) {
    const fi = Math.floor(y / fiada);
    const yy = y - fi * fiada;
    const off = fi % 2 ? comp / 2 : 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xs = (x + off) % w;
      const bi = Math.floor(xs / comp);
      const bx = xs - bi * comp;
      const idBloco = (fi * (w / comp) + bi) % nBlocos;
      // Junta (com rebarba irregular): em cima e a esquerda de cada bloco.
      const ruidoBorda = (borda[i] - 0.5) * 2.2 * pxcm * 0.6;
      const dj = Math.min(yy, bx) - junta + ruidoBorda;
      if (dj < 0) {
        const a = arg[i];
        const k = 0.86 + a * 0.24;
        c.r[i] = 0.57 * k;
        c.g[i] = 0.555 * k;
        c.b[i] = 0.52 * k;
        // Junta recuada ~6 mm: mais funda no meio, sobe suave ate a borda do bloco.
        c.alt[i] = 0.2 + a * 0.12 + suave(clamp01(1 + dj / (0.45 * pxcm))) * 0.1;
        c.rug[i] = 0.98;
        c.ao[i] = 0.55 + a * 0.2;
        continue;
      }
      const u = bx - junta, v = yy - junta; // dentro do bloco (px), v para baixo
      const t = tons[idBloco];
      const m = (0.88 + mancha[i] * 0.24) * (0.95 + fino[i] * 0.1);
      let r = t[0] * m, g = t[1] * m, b = t[2] * m;
      // Quina lascada (alguns blocos): um pedaco do canto mais fundo e mais claro (ceramica crua).
      const la = lascas[idBloco % 64];
      if (la) {
        const cxq = la.canto & 1 ? bw : 0, cyq = la.canto & 2 ? bh : 0;
        const dl = Math.hypot(u - cxq, v - cyq) - la.r * (0.7 + borda[i] * 0.6);
        if (dl < 0) {
          c.r[i] = t[0] * 1.08 * m;
          c.g[i] = t[1] * 1.1 * m;
          c.b[i] = t[2] * 1.12 * m;
          c.alt[i] = 0.45 + Math.max(-1, dl / pxcm) * 0.1;
          c.rug[i] = 0.95;
          c.ao[i] = 0.75;
          continue;
        }
      }
      if (!furado) {
        // Face com estrias: sulco arredondado a cada 19/9 cm; face levemente abaulada.
        const fase = (v / bh) * estrias;
        const sulco = Math.pow(Math.abs(Math.sin(fase * Math.PI)), 0.35);
        const abaulado = 1 - Math.pow((v / bh - 0.5) * 2, 4) * 0.25;
        const quina = clamp01(dj / (0.35 * pxcm));
        const kS = 0.9 + sulco * 0.1;
        c.r[i] = r * kS;
        c.g[i] = g * kS;
        c.b[i] = b * kS;
        // Aresta arredondada: sai da altura da junta e sobe ate a face em ~6 mm (sem degrau de 1 px).
        const ar = suave(clamp01(dj / (0.6 * pxcm)));
        c.alt[i] = lerp(0.42, 0.62 + sulco * 0.1 + abaulado * 0.12 + 0.1 + (fino[i] - 0.5) * 0.05, ar);
        c.rug[i] = 0.82 + (1 - sulco) * 0.08;
        c.ao[i] = (0.84 + sulco * 0.16) * (0.85 + 0.15 * quina);
        const bo = borras[idBloco];
        if (bo) {
          const dist = bo.lado === 'baixo' ? bh - v : u;
          const lim = (0.4 + borraN[i] * 3.2) * pxcm * bo.forca;
          if (dist < lim && borraN[i] > 0.42) {
            const k = clamp01((lim - dist) / (0.6 * pxcm)) * clamp01((borraN[i] - 0.42) * 6);
            c.r[i] = lerp(c.r[i], 0.6, k * 0.85);
            c.g[i] = lerp(c.g[i], 0.585, k * 0.85);
            c.b[i] = lerp(c.b[i], 0.55, k * 0.85);
            c.alt[i] += k * 0.08;
            c.rug[i] = lerp(c.rug[i], 0.98, k);
          }
        }
        continue;
      }
      // Furo mais perto.
      let d = 1e9, furoY0 = 0;
      for (let cy = 0; cy < linhas; cy++) {
        const y0 = casca + cy * (fh + septo);
        for (let cx = 0; cx < colunas; cx++) {
          const x0 = casca + cx * (fw + septo);
          const dd = sdRet(u, v, x0, y0, fw, fh, raioFuro);
          if (dd < d) {
            d = dd;
            furoY0 = y0;
          }
        }
      }
      const quinaBloco = clamp01(dj / (0.35 * pxcm)); // aresta do bloco levemente gasta
      if (d < 0) {
        // Dentro do furo: parede do furo (cai rapido) e fundo escuro.
        const prof = clamp01(-d / (0.9 * pxcm));
        // Fundo de baixo do furo (perto da borda de baixo) recebe luz de cima.
        const doFundo = clamp01(1 - (furoY0 + fh - v) / (0.9 * pxcm));
        const escuro = 0.3 + (1 - prof) * 0.45 + doFundo * (1 - prof * 0.5) * 0.25;
        r *= escuro;
        g *= escuro * 0.95;
        b *= escuro * 0.92;
        c.alt[i] = 0.62 * (1 - prof);
        c.rug[i] = 0.95;
        c.ao[i] = 0.25 + (1 - prof) * 0.55;
      } else {
        // Face do bloco: borda arredondada em volta do furo e na aresta.
        const bisel = clamp01(d / (0.45 * pxcm));
        c.alt[i] = 0.7 + bisel * 0.22 * quinaBloco + quinaBloco * 0.08 + (fino[i] - 0.5) * 0.06;
        c.rug[i] = 0.8 + (1 - bisel) * 0.08;
        c.ao[i] = 0.82 + 0.18 * bisel * quinaBloco;
        // Borra de argamassa escorrida perto da junta.
        const bo = borras[idBloco];
        if (bo) {
          const dist = bo.lado === 'baixo' ? bh - v : u;
          const lim = (0.4 + borraN[i] * 3.2) * pxcm * bo.forca;
          if (dist < lim && borraN[i] > 0.42) {
            const k = clamp01((lim - dist) / (0.6 * pxcm)) * clamp01((borraN[i] - 0.42) * 6);
            r = lerp(r, 0.6, k * 0.85);
            g = lerp(g, 0.585, k * 0.85);
            b = lerp(b, 0.55, k * 0.85);
            c.alt[i] += k * 0.08;
            c.rug[i] = lerp(c.rug[i], 0.98, k);
          }
        }
      }
      c.r[i] = r;
      c.g[i] = g;
      c.b[i] = b;
    }
  }
  grao(c, w, h, rnd, 0.1, 0.07);
}

/** Pecas ceramicas com rejunte, bisel na borda e leve variacao de tom e veio. */
function pecas(c, w, h, rnd, o) {
  const pw = w / o.nx, ph = h / o.ny;
  const rj = Math.max(1.6, w / 300);
  const tons = Array.from({ length: o.nx * o.ny }, () => 1 + (rnd() - 0.5) * 2 * o.varPeca);
  const veio = fbm(w, h, 4, 4, 5, rnd);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const px = Math.floor(x / pw), py = Math.floor(y / ph);
      const dx = Math.min(x - px * pw, (px + 1) * pw - 1 - x);
      const dy = Math.min(y - py * ph, (py + 1) * ph - 1 - y);
      const d = Math.min(dx, dy) - rj / 2;
      if (d < 0) {
        c.r[i] = o.rejunte[0];
        c.g[i] = o.rejunte[1];
        c.b[i] = o.rejunte[2];
        c.alt[i] = 0;
        c.rug[i] = 0.9;
        c.ao[i] = 0.7;
      } else {
        const k = tons[py * o.nx + px] * (1 + (veio[i] - 0.5) * o.veio);
        c.r[i] = o.base[0] * k;
        c.g[i] = o.base[1] * k;
        c.b[i] = o.base[2] * k;
        c.alt[i] = 0.4 + 0.6 * clamp01(d / 2.5);
        c.rug[i] = o.rugPeca;
      }
    }
  }
}

const cache = new Map();

// Qualidade baixa (celular): as texturas grandes (bloco) saem com menos pixels. Definir antes de criar os materiais.
let fatorResolucao = 1;
export function definirResolucaoTexturas(fator = 1) {
  fatorResolucao = Math.max(0.25, Math.min(1, fator));
}

/**
 * Texturas PBR do tipo: { map, normalMap, ormMap, tamM }. ormMap serve de aoMap (R) e roughnessMap (G).
 * Fora do navegador (testes em node) devolve null e os materiais ficam so com cor.
 */
export function texturaPBR(tipo) {
  if (typeof document === 'undefined') return null;
  if (cache.has(tipo)) return cache.get(tipo);
  const d = GERADORES[tipo];
  let [w, h] = d.tam;
  if (fatorResolucao < 1 && w * h > 512 * 512) {
    // Mantem o numero de blocos inteiro na textura (geradores usam w/h para a escala).
    const proporcao = h / w;
    w = Math.round((w * fatorResolucao) / 24) * 24;
    h = Math.round(w * proporcao);
  }
  const rnd = aleatorio([...tipo].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
  const c = campos(w, h);
  d.gerar(w, h, rnd, c);
  const n = w * h;
  const cor = new Uint8ClampedArray(n * 4);
  const orm = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    cor[i * 4] = c.r[i] * 255;
    cor[i * 4 + 1] = c.g[i] * 255;
    cor[i * 4 + 2] = c.b[i] * 255;
    cor[i * 4 + 3] = 255;
    orm[i * 4] = clamp01(c.ao[i]) * 255;
    orm[i * 4 + 1] = clamp01(c.rug[i]) * 255;
    orm[i * 4 + 3] = 255;
  }
  const res = {
    map: textura(paraCanvas(w, h, cor), true, d.tamM),
    normalMap: textura(paraCanvas(w, h, normalDeAltura(c.alt, w, h, d.forca)), false, d.tamM),
    ormMap: textura(paraCanvas(w, h, orm), false, d.tamM),
    tamM: d.tamM,
  };
  cache.set(tipo, res);
  return res;
}

/** Textura pequena desenhada com a API 2D do canvas (rotulos, sombras de contato). */
export function texturaCanvas(w, h, desenhar, cor = true) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  desenhar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TIPOS_TEXTURA = Object.keys(GERADORES);
