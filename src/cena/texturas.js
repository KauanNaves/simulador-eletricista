// Texturas procedurais em canvas (sem arquivos de imagem): reboco, concreto, contrapiso.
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

function canvas(tam) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  return c;
}

// Pinta manchas grandes e suaves que se repetem sem emenda (desenha nas 9 copias do ladrilho).
function manchas(ctx, tam, rnd, qtd, rMin, rMax, cor, alfaMax) {
  for (let i = 0; i < qtd; i++) {
    const x = rnd() * tam;
    const y = rnd() * tam;
    const r = rMin + rnd() * (rMax - rMin);
    const a = rnd() * alfaMax;
    for (const dx of [-tam, 0, tam]) {
      for (const dy of [-tam, 0, tam]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, `rgba(${cor},${a})`);
        g.addColorStop(1, `rgba(${cor},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
}

// Ruido fino pixel a pixel (granulado).
function granulado(ctx, tam, rnd, forca) {
  const img = ctx.getImageData(0, 0, tam, tam);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * forca;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// Pontinhos (poros do concreto, graos de areia do reboco).
function pontos(ctx, tam, rnd, qtd, cor, rMax) {
  ctx.fillStyle = cor;
  for (let i = 0; i < qtd; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * tam, rnd() * tam, 0.4 + rnd() * rMax, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paraTextura(c, cor = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const DEFINICOES = {
  // Reboco desempenado: cinza areia, aspero, com manchas de umidade.
  reboco: { semente: 11, base: '#9b9a96', escuro: '62,62,60', claro: '222,222,218', grao: 32, poros: 3200 },
  // Area do box: reboco com impermeabilizante cimenticio (mais escuro, levemente azulado).
  impermeabilizado: { semente: 23, base: '#7d8588', escuro: '45,52,56', claro: '196,206,210', grao: 14, poros: 500 },
  // Laje de concreto aparente: mais claro, poros e marcas de forma.
  concreto: { semente: 37, base: '#b5b3ac', escuro: '80,78,72', claro: '235,233,226', grao: 18, poros: 2400, forma: true },
  // Contrapiso: argamassa sarrafeada, mais escura.
  contrapiso: { semente: 53, base: '#8a877f', escuro: '55,53,49', claro: '190,186,176', grao: 24, poros: 2000 },
};

const cache = new Map();

/** Devolve { map, bumpMap } para o tipo pedido. Um ladrilho cobre 1 m (ver uvPorMetro em construir.js). */
export function texturaProcedural(tipo, tam = 512) {
  if (cache.has(tipo)) return cache.get(tipo);
  const d = DEFINICOES[tipo];
  const rnd = aleatorio(d.semente);
  const c = canvas(tam);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = d.base;
  ctx.fillRect(0, 0, tam, tam);
  manchas(ctx, tam, rnd, 18, tam * 0.08, tam * 0.3, d.escuro, 0.09);
  manchas(ctx, tam, rnd, 14, tam * 0.06, tam * 0.22, d.claro, 0.08);
  if (d.forma) {
    // Juntas das tabuas da forma, a cada quarto do ladrilho.
    ctx.strokeStyle = `rgba(${d.escuro},0.22)`;
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 4; i++) {
      const y = (i * tam) / 4 - 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(tam, y);
      ctx.stroke();
    }
  }
  pontos(ctx, tam, rnd, d.poros, `rgba(${d.escuro},0.3)`, 0.9);
  pontos(ctx, tam, rnd, d.poros / 2, `rgba(${d.claro},0.22)`, 0.8);
  granulado(ctx, tam, rnd, d.grao);

  // Mapa de relevo: o proprio canvas em tons de cinza ja serve.
  const relevo = canvas(tam);
  const rctx = relevo.getContext('2d');
  rctx.filter = 'grayscale(1) contrast(1.6)';
  rctx.drawImage(c, 0, 0);

  const res = { map: paraTextura(c), bumpMap: paraTextura(relevo, false) };
  cache.set(tipo, res);
  return res;
}
