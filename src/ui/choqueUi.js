// Efeito do choque na tela (rodada 35): tremida, borda clara, a mao travada e o apagao com o porque. So DOM: recebe o
// resultado de src/jogo/choque.js. Com "menos movimento" no sistema, nada treme nem pisca.
import { h } from './dom.js';

const TRAVA_MS = { preso: 1800, apaga: 1500 }; // tempo com a mao presa antes de soltar (ou de apagar)
const TREME_MS = { formiga: 250, dr: 450, ...TRAVA_MS };
const VIBRA = { formiga: 60, dr: 220, preso: [300, 60, 300, 60, 300, 60, 300], apaga: [500, 60, 500, 60, 400] };
const AVISO_MS = { formiga: 4500, dr: 6500, preso: 6500 };

/** raiz: #hud; palco: #cena (treme). aoMudar(): a mao travou, soltou ou o apagao abriu/fechou. */
export function criarChoqueUi(raiz, { palco, som, avisar, aoMudar = () => {} }) {
  const borda = h('div', { class: 'choque-borda', 'aria-hidden': 'true', hidden: true });
  const titulo = h('h2', { id: 'choque-titulo' });
  const detalhe = h('p');
  const porque = h('p');
  const evitar = h('p', { class: 'choque-evitar' });
  const botao = h('button', { type: 'button', class: 'botao', onclick: () => levantar() }, 'Levantar');
  const apagao = h('div', { class: 'choque-apagao', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'choque-titulo', hidden: true },
    h('div', { class: 'choque-texto' }, titulo, detalhe, porque, evitar, botao));
  raiz.append(borda, apagao);
  let travado = false;
  const tempos = new Set();
  const depois = (ms, fn) => {
    const t = setTimeout(() => (tempos.delete(t), fn()), ms);
    tempos.add(t);
  };

  function tremer(nivel) {
    borda.dataset.nivel = nivel;
    borda.hidden = false;
    palco.dataset.choque = nivel;
    depois(TREME_MS[nivel], () => {
      borda.hidden = true;
      delete palco.dataset.choque;
    });
  }
  function levar(r) {
    if (travado || !apagao.hidden) return false;
    const { nivel, texto } = r;
    if (nivel === 'isolado' || nivel === 'nada') {
      avisar(texto.detalhe, 3600);
      return true;
    }
    tremer(nivel);
    som?.tocar('faisca', { dur: TREME_MS[nivel] / 1000, volume: 0.6 });
    try {
      navigator.vibrate?.(VIBRA[nivel]);
    } catch {
      /* sem vibracao */
    }
    const mensagem = () => avisar(`${texto.titulo} ${texto.detalhe}`, AVISO_MS[nivel]);
    if (!TRAVA_MS[nivel]) {
      mensagem();
      return true;
    }
    travado = true;
    aoMudar();
    depois(TRAVA_MS[nivel], () => {
      travado = false;
      if (nivel === 'apaga') {
        titulo.textContent = texto.titulo;
        detalhe.textContent = texto.detalhe;
        porque.textContent = texto.porque;
        evitar.textContent = texto.evitar;
        apagao.hidden = false;
        botao.focus({ preventScroll: true });
      } else mensagem();
      aoMudar();
    });
    return true;
  }
  function levantar() {
    if (apagao.hidden) return false;
    apagao.hidden = true;
    aoMudar(true);
    return true;
  }
  return {
    levar,
    levantar,
    /** A mao presa ou o apagao na tela: nada de andar nem usar ferramenta. */
    get ocupado() {
      return travado || !apagao.hidden;
    },
    get apagado() {
      return !apagao.hidden;
    },
    texto: () => (apagao.hidden ? '' : apagao.textContent),
    destruir() {
      tempos.forEach(clearTimeout);
      delete palco.dataset.choque;
    },
  };
}
