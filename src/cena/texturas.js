// Texturas procedurais em canvas (sem arquivos de imagem), com mapa de cor, normal e ORM
// (R = oclusao, G = rugosidade). Todas repetem sem emenda (ruido periodico e desenho com "wrap").
// Escala fisica: cada tipo tem um tamanho em metros (tamM) e a textura ja sai com repeat = 1/tamM,
// entao a geometria so precisa ter UV em metros. Cache por tipo: gera uma vez e reaproveita (tambem entre cenas).
//
// Carregamento sem travar: texturaPBR devolve na hora uma versao pequena (1/8 da resolucao, alguns ms) e pede a
// completa a um worker (texturasWorker.js; sem worker, na thread principal, um tipo por vez entre quadros). Quando
// chega, a imagem e trocada no mesmo objeto Texture (o material nao muda, nada de recompilar shader).
// Por perfil (configurarTexturas): fator de resolucao, anisotropia, mipmap e, em `mapasSimples`, sem ORM/normal nos
// tipos em que quase nao muda (a oclusao vai para a cor e a rugosidade vira um numero).
import * as THREE from 'three';
import { gerarDadosTextura, tamanhoTextura, TIPOS_TEXTURA as TIPOS } from './texturasGerar.js';

export const TIPOS_TEXTURA = TIPOS;

// Perfil "mapasSimples": o que cada tipo mantem. O que nao esta aqui mantem tudo.
const SIMPLES = {
  bloco: { normal: true, orm: false },
  blocoFurado: { normal: true, orm: false },
  blocoEstriado: { normal: true, orm: false },
  chapisco: { normal: true, orm: false },
  reboco: { normal: true, orm: false },
  concreto: { normal: false, orm: false },
  contrapiso: { normal: false, orm: false },
  madeira: { normal: false, orm: false },
  granito: { normal: false, orm: false },
  tecido: { normal: false, orm: false },
};
// Ordem da fila: o que aparece primeiro na tela primeiro.
const PRIORIDADE = ['bloco', 'contrapiso', 'concreto', 'chapisco', 'azulejo', 'porcelanato', 'madeira', 'granito', 'reboco', 'tecido'];
const FATOR_PREVIA = 0.125;

let opcoes = { fator: 1, anisotropia: 4, mipmap: 'trilinear', simples: false };
/** Opcoes do perfil (qualidade.js). So vale para texturas ainda nao criadas: chamar antes do 1o criarMateriais. */
export function configurarTexturas({ fator = 1, anisotropia = 4, mipmap = 'trilinear', simples = false } = {}) {
  opcoes = { fator: Math.max(0.25, Math.min(1, fator)), anisotropia, mipmap, simples };
}
/** Compatibilidade: so o fator de resolucao. */
export function definirResolucaoTexturas(fator = 1) {
  configurarTexturas({ ...opcoes, fator });
}

const cache = new Map();
const estat = { pedidas: 0, prontas: 0, inicio: null, fim: null, porTipo: {}, previaMs: 0, worker: false };
const ouvintes = new Set();
const avisar = () => {
  for (const fn of ouvintes) {
    try {
      fn(progressoTexturas());
    } catch {
      /* ouvinte com erro nao para a fila */
    }
  }
};
/** { pedidas, prontas, ms, porTipo, worker }: progresso da geracao em segundo plano. */
export function progressoTexturas() {
  const agora = typeof performance !== 'undefined' ? performance.now() : 0;
  return { ...estat, ms: estat.inicio == null ? 0 : (estat.fim ?? agora) - estat.inicio, completas: estat.pedidas > 0 && estat.prontas >= estat.pedidas };
}
/** Chama fn(progresso) a cada textura pronta. Devolve a funcao que desliga. */
export function aoProgressoTexturas(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

function canvasDe(w, h, rgba) {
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
  t.anisotropy = opcoes.anisotropia;
  // Bilinear entre niveis de mip: metade das leituras do trilinear (video integrado antigo sente).
  t.minFilter = opcoes.mipmap === 'bilinear' ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
  t.repeat.set(1 / tamM[0], 1 / tamM[1]);
  t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** Troca a imagem (outro tamanho): libera a textura da GPU e sobe de novo no proximo quadro. */
function trocarImagem(t, c) {
  if (!t) return;
  t.dispose();
  t.image = c;
  t.needsUpdate = true;
}

function aplicar(res, dados) {
  const { w, h } = dados;
  trocarImagem(res.map, canvasDe(w, h, dados.cor));
  if (dados.normal) trocarImagem(res.normalMap, canvasDe(w, h, dados.normal));
  if (dados.orm) trocarImagem(res.ormMap, canvasDe(w, h, dados.orm));
  res.tamanho = [w, h];
  res.completa = true;
}

// ---------- fila de geracao (worker ou thread principal) ----------
const fila = [];
let workers = null;
let semWorker = false;
const ocupados = new Set();

function criarWorkers() {
  if (workers || semWorker) return workers;
  try {
    if (typeof Worker === 'undefined') throw new Error('sem Worker');
    const n = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 2));
    workers = Array.from({ length: n }, () => {
      const w = new Worker(new URL('./texturasWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => terminou(w, e.data);
      w.onerror = (e) => {
        // Worker nao abriu (navegador antigo, CSP): o resto vai na thread principal.
        e.preventDefault?.();
        falhouWorker(w);
      };
      return w;
    });
    estat.worker = true;
  } catch {
    semWorker = true;
    workers = null;
  }
  return workers;
}

function falhouWorker(w) {
  const pedido = w.pedido;
  workers = workers?.filter((x) => x !== w) ?? null;
  ocupados.delete(w);
  w.terminate?.();
  if (!workers?.length) {
    workers = null;
    semWorker = true;
    estat.worker = false;
  }
  if (pedido) fila.unshift(pedido);
  bombear();
}

function terminou(w, dados) {
  ocupados.delete(w);
  const pedido = w.pedido;
  w.pedido = null;
  if (dados?.erro || !pedido) {
    if (pedido) fila.unshift(pedido);
    falhouWorker(w);
    return;
  }
  concluir(pedido, dados);
  bombear();
}

// Troca da previa pela completa: com o jogador andando/olhando (segurar = true) a troca espera e entra toda de uma
// vez quando ele para. Varias texturas mudando de nitidez uma a uma, no meio do movimento, parecia "piscar".
let segurar = false;
const trocasPendentes = [];
/** true: guarda as texturas completas que chegarem; false: aplica as guardadas (todas no mesmo quadro). */
export function segurarTrocasDeTextura(v) {
  segurar = !!v;
  if (segurar || !trocasPendentes.length) return;
  for (const [res, dados] of trocasPendentes.splice(0)) aplicar(res, dados);
}

function concluir(pedido, dados) {
  if (segurar) trocasPendentes.push([pedido.res, dados]);
  else aplicar(pedido.res, dados);
  estat.prontas++;
  estat.porTipo[pedido.tipo] = { ms: Math.round(performance.now() - pedido.t0), w: dados.w, h: dados.h };
  if (estat.prontas >= estat.pedidas) estat.fim = performance.now();
  avisar();
}

function ordenarFila() {
  const p = (t) => {
    const i = PRIORIDADE.indexOf(t);
    return i < 0 ? 99 : i;
  };
  fila.sort((a, b) => p(a.tipo) - p(b.tipo));
}

let agendado = false;
function bombear() {
  ordenarFila();
  const ws = criarWorkers();
  if (ws) {
    for (const w of ws) {
      if (ocupados.has(w) || !fila.length) continue;
      const pedido = fila.shift();
      pedido.t0 = performance.now();
      w.pedido = pedido;
      ocupados.add(w);
      w.postMessage({ tipo: pedido.tipo, opcoes: pedido.opcoes });
    }
    return;
  }
  // Thread principal: um tipo por vez, cedendo entre um e outro (o jogo desenha e responde no meio).
  if (agendado || !fila.length) return;
  agendado = true;
  const proximo = () => {
    agendado = false;
    const pedido = fila.shift();
    if (!pedido) return;
    pedido.t0 = performance.now();
    concluir(pedido, gerarDadosTextura(pedido.tipo, pedido.opcoes));
    bombear();
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(proximo, { timeout: 120 });
  else setTimeout(proximo, 16);
}

/** Mapas que o tipo usa no perfil atual. */
function mapasDo(tipo) {
  if (!opcoes.simples) return { normal: true, orm: true };
  return SIMPLES[tipo] ?? { normal: true, orm: true };
}

/**
 * Texturas PBR do tipo: { map, normalMap, ormMap, tamM, rugosidade }. ormMap serve de aoMap (R) e roughnessMap
 * (G); normalMap/ormMap podem ser null no perfil com mapasSimples (rugosidade = media). Devolve na hora a previa
 * pequena; a completa chega sozinha (progressoTexturas). Fora do navegador (testes em node) devolve null.
 */
export function texturaPBR(tipo) {
  if (typeof document === 'undefined') return null;
  if (cache.has(tipo)) return cache.get(tipo);
  const mapas = mapasDo(tipo);
  const t0 = performance.now();
  if (estat.inicio == null) estat.inicio = t0;
  const previa = gerarDadosTextura(tipo, { fator: FATOR_PREVIA, ...mapas });
  estat.previaMs += performance.now() - t0;
  const { w, h } = previa;
  const res = {
    map: textura(canvasDe(w, h, previa.cor), true, previa.tamM),
    normalMap: previa.normal ? textura(canvasDe(w, h, previa.normal), false, previa.tamM) : null,
    ormMap: previa.orm ? textura(canvasDe(w, h, previa.orm), false, previa.tamM) : null,
    tamM: previa.tamM,
    rugosidade: previa.rugosidade,
    tamanho: tamanhoTextura(tipo, opcoes.fator),
    completa: false,
  };
  cache.set(tipo, res);
  estat.pedidas++;
  fila.push({ tipo, res, opcoes: { fator: opcoes.fator, ...mapas } });
  bombear();
  return res;
}

/** Promessa resolvida quando todas as texturas pedidas ate agora estiverem na resolucao completa. */
export function texturasProntas() {
  return new Promise((ok) => {
    if (progressoTexturas().completas || estat.pedidas === 0) return ok(progressoTexturas());
    const desligar = aoProgressoTexturas((p) => {
      if (p.completas) {
        desligar();
        ok(p);
      }
    });
  });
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
