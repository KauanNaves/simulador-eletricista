// Ponto de entrada: confere se o aparelho roda o simulador antes de carregar o jogo.
// Sem WebGL o three.js não funciona. Em tela de toque o jogo carrega direto (controles de toque).
import './ui/estilo.css';
import { iniciarPwa } from './pwa.js';

iniciarPwa(); // service worker e pedido de instalacao (opcionais: sem suporte, nada muda)

function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function aviso(titulo, texto, botao) {
  const alvo = document.querySelector('#tela-inicial');
  const caixa = document.createElement('div');
  caixa.className = 'aviso-entrada';
  const h = document.createElement('h1');
  h.textContent = titulo;
  const p = document.createElement('p');
  p.textContent = texto;
  caixa.append(h, p);
  if (botao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = botao.rotulo;
    b.addEventListener('click', () => {
      caixa.remove();
      botao.acao();
    });
    caixa.append(b);
  }
  alvo.append(caixa);
}

const carregarJogo = () => import('./main.js');

if (!temWebGL()) {
  aviso(
    'Simulador de Eletricista',
    'Este navegador não conseguiu ligar o 3D (WebGL). Abra o jogo num computador com Chrome, Edge ou Firefox atualizado e a aceleração de hardware ativada.',
  );
} else {
  carregarJogo();
}
