// Sons do jogo sintetizados na hora (Web Audio), sem nenhum arquivo: funciona offline e pesa nada.
// O AudioContext so nasce depois de um gesto do usuario (clique, toque ou tecla): antes disso tocar() nao faz nada.
// Mudo salvo em localStorage (tudo em try/catch: aba anonima ou storage bloqueado segue sem salvar).
//
// Uso:  import { som } from './som.js';
//       som.tocar('encaixe')                    // um tiro
//       const h = som.loop('rasgar'); h.parar() // som continuo (rasgar parede enquanto segura)
//       som.mudo = true / som.alternarMudo() / som.aoMudar(fn)
// Nomes: encaixe, catraca, disjuntorLiga, disjuntorDesarma, lampada, faisca, rasgar (tiro ou loop), passo,
//        interruptor, chumbar (rasgo terminou + caixa assentada), cliqueCatraca, tranco, decapar, estalo,
//        bip (continuidade do multimetro), bipDetector (detector de tensao), portaAbre e portaFecha (rodada 22).

const CHAVE_MUDO = 'simulador-eletricista:mudo';
const VOLUME = 0.55;

function lerMudo() {
  try {
    return localStorage.getItem(CHAVE_MUDO) === '1';
  } catch {
    return false;
  }
}
function salvarMudo(v) {
  try {
    localStorage.setItem(CHAVE_MUDO, v ? '1' : '0');
  } catch {
    /* sem storage: so nesta sessao */
  }
}

let ctx = null;
let mestre = null;
let ruido = null; // 2 s de ruido branco (reaproveitado)
let mudo = lerMudo();
const ouvintes = new Set();
const loops = new Set();

function criarContexto() {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: 'interactive' });
  } catch {
    return null;
  }
  mestre = ctx.createGain();
  mestre.gain.value = mudo ? 0 : VOLUME;
  // Compressor leve: varios sons juntos nao estouram.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  mestre.connect(comp).connect(ctx.destination);
  const n = ctx.sampleRate * 2;
  ruido = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Liga o audio (chamar dentro de um gesto). Os ouvintes de gesto abaixo ja fazem isso sozinhos. */
function iniciar() {
  const c = criarContexto();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
  return !!c;
}
if (typeof window !== 'undefined') {
  const gesto = () => iniciar();
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, gesto, { capture: true, passive: true });
}

const pronto = () => ctx && ctx.state === 'running' && !mudo;
const agora = () => ctx.currentTime;
const varia = (v, p = 0.08) => v * (1 + (Math.random() * 2 - 1) * p);

// ---------- blocos de sintese ----------
function env(g, t, ataque, pico, decai, fim = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(pico, t + ataque);
  g.gain.exponentialRampToValueAtTime(fim, t + ataque + decai);
}
/** Rajada de ruido filtrado. */
function rajada(t, { dur = 0.03, freq = 3000, q = 1.2, tipo = 'bandpass', ganho = 0.6, ataque = 0.002, destino = mestre } = {}) {
  const s = ctx.createBufferSource();
  s.buffer = ruido;
  const f = ctx.createBiquadFilter();
  f.type = tipo;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, ataque, ganho, dur);
  s.connect(f).connect(g).connect(destino);
  s.start(t, Math.random() * 1.5);
  s.stop(t + ataque + dur + 0.05);
}
/** Tom com queda de frequencia (thump, ping). */
function tom(t, { f0 = 200, f1 = f0, dur = 0.08, forma = 'sine', ganho = 0.5, ataque = 0.003, destino = mestre } = {}) {
  const o = ctx.createOscillator();
  o.type = forma;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  env(g, t, ataque, ganho, dur);
  o.connect(g).connect(destino);
  o.start(t);
  o.stop(t + ataque + dur + 0.05);
}

// ---------- receitas ----------
const SONS = {
  // Rodada 16: cigarra da campainha (zumbido de 2 tons por ~1 s).
  campainha(t) {
    for (let i = 0; i < 6; i++) {
      tom(t + i * 0.17, { f0: 880, f1: 860, dur: 0.08, ganho: 0.22 });
      tom(t + i * 0.17 + 0.085, { f0: 660, f1: 650, dur: 0.08, ganho: 0.22 });
    }
  },
  // Clique plastico de encaixe (modulo no suporte, aparelho no trilho, espelho).
  encaixe(t) {
    rajada(t, { dur: 0.018, freq: varia(3400), q: 2.5, ganho: 0.7 });
    tom(t, { f0: varia(1900), f1: 1200, dur: 0.035, ganho: 0.18 });
    rajada(t + 0.028, { dur: 0.012, freq: varia(4600), q: 3, ganho: 0.35 });
  },
  // Catraca do parafuso apertando: cliques cada vez mais juntos e o "tranco" final.
  catraca(t, { cliques = 7 } = {}) {
    let dt = 0.055;
    for (let i = 0; i < cliques; i++) {
      rajada(t, { dur: 0.01, freq: varia(5200, 0.12), q: 4, ganho: 0.35 + i * 0.03 });
      tom(t, { f0: varia(2600), dur: 0.012, ganho: 0.06 });
      t += dt;
      dt *= 0.9;
    }
    tom(t, { f0: 180, f1: 90, dur: 0.05, ganho: 0.25 });
    rajada(t, { dur: 0.02, freq: 1800, q: 1, ganho: 0.35 });
  },
  // Disjuntor ligando: estalo seco e firme (mola + contato).
  disjuntorLiga(t) {
    rajada(t, { dur: 0.012, freq: 2600, q: 1.5, ganho: 0.9 });
    tom(t, { f0: 160, f1: 60, dur: 0.09, ganho: 0.55 });
    rajada(t + 0.012, { dur: 0.04, freq: 900, q: 0.8, ganho: 0.25 });
  },
  // Disjuntor desarmando: estalo mais alto e metalico (a mola solta de uma vez).
  disjuntorDesarma(t) {
    rajada(t, { dur: 0.03, freq: 3000, q: 0.7, ganho: 1.0 });
    tom(t, { f0: 220, f1: 50, dur: 0.12, ganho: 0.7 });
    tom(t + 0.005, { f0: 2350, f1: 2200, dur: 0.18, ganho: 0.07, forma: 'triangle' });
    rajada(t + 0.04, { dur: 0.06, freq: 700, q: 0.7, ganho: 0.25 });
  },
  // Lampada acendendo: "tink" do filamento e zumbido curto de 120 Hz (rede de 60 Hz) que some.
  lampada(t) {
    tom(t, { f0: 3200, f1: 3000, dur: 0.06, ganho: 0.05, forma: 'triangle' });
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 120;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(mestre);
    o.start(t);
    o.stop(t + 0.6);
  },
  // Faisca/curto: chiado crepitando (rajadas curtas aleatorias) e um "bzzt" grave.
  faisca(t, { dur = 0.45 } = {}) {
    let x = 0;
    while (x < dur) {
      rajada(t + x, { dur: 0.004 + Math.random() * 0.02, freq: 2500 + Math.random() * 4500, q: 0.9, ganho: 0.3 + Math.random() * 0.6 });
      x += 0.008 + Math.random() * 0.035;
    }
    tom(t, { f0: 120, dur: Math.min(0.25, dur), ganho: 0.18, forma: 'square' });
    rajada(t, { dur: 0.08, freq: 6000, q: 0.5, tipo: 'highpass', ganho: 0.4 });
  },
  // Rasgar a parede (talhadeira/serra no bloco): tiro curto. Para continuo use som.loop('rasgar').
  rasgar(t, { dur = 0.35 } = {}) {
    let x = 0;
    while (x < dur) {
      rajada(t + x, { dur: 0.03 + Math.random() * 0.05, freq: 700 + Math.random() * 1600, q: 0.8, ganho: 0.25 + Math.random() * 0.3 });
      x += 0.03 + Math.random() * 0.04;
    }
  },
  // Caixa assentada: batida surda da argamassa + clique da caixa.
  chumbar(t) {
    rajada(t, { dur: 0.09, freq: 260, q: 0.7, tipo: 'lowpass', ganho: 0.8 });
    tom(t, { f0: 110, f1: 55, dur: 0.12, ganho: 0.4 });
    SONS.encaixe(t + 0.07);
  },
  // Passo no contrapiso.
  passo(t) {
    rajada(t, { dur: 0.05, freq: varia(240, 0.2), q: 0.6, tipo: 'lowpass', ganho: 0.35 });
    rajada(t + 0.01, { dur: 0.03, freq: varia(2600, 0.3), q: 0.8, ganho: 0.05 });
  },
  // Um clique da catraca (enquanto segura a chave no parafuso).
  cliqueCatraca(t) {
    rajada(t, { dur: 0.01, freq: varia(5200, 0.12), q: 4, ganho: 0.4 });
    tom(t, { f0: varia(2600), dur: 0.012, ganho: 0.06 });
  },
  // Parafuso chegou no fim: tranco seco.
  tranco(t) {
    tom(t, { f0: 180, f1: 90, dur: 0.05, ganho: 0.3 });
    rajada(t, { dur: 0.02, freq: 1800, q: 1, ganho: 0.4 });
  },
  // Desencapador: aperto do alicate e a isolacao saindo (chiado curto).
  decapar(t) {
    rajada(t, { dur: 0.015, freq: varia(3800), q: 3, ganho: 0.45 });
    rajada(t + 0.02, { dur: 0.09, freq: varia(1600), q: 0.7, ganho: 0.3, ataque: 0.01 });
    tom(t + 0.1, { f0: 900, f1: 500, dur: 0.03, ganho: 0.08 });
  },
  // Espelho/tampa encaixando: estalo plastico forte.
  estalo(t) {
    rajada(t, { dur: 0.02, freq: varia(2800), q: 1.6, ganho: 0.9 });
    tom(t, { f0: varia(1200), f1: 500, dur: 0.05, ganho: 0.3 });
    rajada(t + 0.03, { dur: 0.015, freq: varia(4200), q: 2.5, ganho: 0.4 });
  },
  // Rodada 15 (medicao): bip continuo do multimetro (continuidade) e bip curto e agudo do detector de tensao.
  bip(t, { dur = 0.32 } = {}) {
    tom(t, { f0: 2700, dur, forma: 'square', ganho: 0.12, ataque: 0.004 });
  },
  bipDetector(t) {
    tom(t, { f0: 3600, dur: 0.07, forma: 'square', ganho: 0.1, ataque: 0.002 });
    tom(t + 0.1, { f0: 3600, dur: 0.07, forma: 'square', ganho: 0.1, ataque: 0.002 });
  },
  // Rodada 22: porta de madeira abrindo (rangido curto da dobradica) e fechando (batida grave + trinco).
  portaAbre(t) {
    tom(t, { f0: 420, f1: 610, dur: 0.22, forma: 'sawtooth', ganho: 0.035, ataque: 0.03 });
    rajada(t, { dur: 0.25, freq: 900, q: 0.8, ganho: 0.08, ataque: 0.05 });
    rajada(t + 0.02, { dur: 0.015, freq: 3000, q: 2, ganho: 0.25 });
  },
  portaFecha(t) {
    rajada(t + 0.3, { dur: 0.06, freq: 260, q: 0.9, tipo: 'lowpass', ganho: 0.9 });
    tom(t + 0.3, { f0: 120, f1: 60, dur: 0.12, ganho: 0.45 });
    rajada(t + 0.34, { dur: 0.012, freq: 3600, q: 3, ganho: 0.4 });
  },
  // Interruptor: clique duplo (tecla + contato).
  interruptor(t) {
    rajada(t, { dur: 0.01, freq: 4200, q: 3, ganho: 0.6 });
    tom(t, { f0: 1500, f1: 900, dur: 0.02, ganho: 0.15 });
    rajada(t + 0.014, { dur: 0.008, freq: 2600, q: 2, ganho: 0.35 });
  },
};

// Loops: so 'rasgar' por enquanto (ruido com filtro e ganho tremendo, como a talhadeira batendo).
const LOOPS = {
  rasgar() {
    const s = ctx.createBufferSource();
    s.buffer = ruido;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 13;
    const lg = ctx.createGain();
    lg.gain.value = 0.14;
    lfo.connect(lg).connect(g.gain);
    const base = ctx.createConstantSource ? ctx.createConstantSource() : null;
    if (base) {
      base.offset.value = 0.2;
      base.connect(g.gain);
      base.start();
    }
    // Frequencia do filtro passeando (o rasgo nao e um chiado parado).
    const t = agora();
    for (let i = 0; i < 40; i++) f.frequency.setValueAtTime(700 + Math.random() * 1500, t + i * 0.07);
    s.connect(f).connect(g).connect(mestre);
    s.start();
    lfo.start();
    return () => {
      const t1 = agora();
      g.gain.cancelScheduledValues(t1);
      try {
        s.stop(t1 + 0.05);
        lfo.stop(t1 + 0.05);
        base?.stop(t1 + 0.05);
      } catch {
        /* ja parado */
      }
    };
  },
};

export const som = {
  /** Toca um som pelo nome (ver SONS). Sem gesto ainda ou mudo: nada. */
  tocar(nome, opcoes) {
    if (!pronto() || !SONS[nome]) return false;
    try {
      SONS[nome](agora() + 0.005, opcoes);
      return true;
    } catch {
      return false;
    }
  },
  /** Som continuo; devolve { parar() } (parar duas vezes nao tem problema). */
  loop(nome) {
    let pararFn = null;
    if (pronto() && LOOPS[nome]) {
      try {
        pararFn = LOOPS[nome]();
      } catch {
        pararFn = null;
      }
    }
    const h = {
      parar() {
        pararFn?.();
        pararFn = null;
        loops.delete(h);
      },
    };
    if (pararFn) loops.add(h);
    return h;
  },
  iniciar,
  get ativo() {
    return !!ctx && ctx.state === 'running';
  },
  get mudo() {
    return mudo;
  },
  set mudo(v) {
    mudo = !!v;
    salvarMudo(mudo);
    if (mestre) mestre.gain.setTargetAtTime(mudo ? 0 : VOLUME, ctx.currentTime, 0.02);
    if (mudo) for (const h of [...loops]) h.parar();
    for (const fn of ouvintes) fn(mudo);
  },
  alternarMudo() {
    this.mudo = !mudo;
    return mudo;
  },
  /** fn(mudo) a cada troca. */
  aoMudar(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
  },
  nomes: Object.keys(SONS),
};
