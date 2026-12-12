// Liga estado do jogo, cena 3D e HUD.
import './ui/estilo.css';
import fase from '../fases/banheiro.json';
import { criarJogo, avancarEtapa, alternarVista } from './jogo/estado.js';
import { criarCena } from './cena/index.js';
import { criarHud } from './ui/hud.js';
import { criarTelaInicial } from './ui/telaInicial.js';
import { criarContadorFps } from './ui/fps.js';

// Modo dev: `npm run dev` ou ?dev=1 na URL (contador de FPS e funcoes de debug em window.sim).
const DEV = import.meta.env.DEV || new URLSearchParams(location.search).has('dev');

const jogo = criarJogo(fase);
const cena = criarCena({
  container: document.querySelector('#cena'),
  camadaRotulos: document.querySelector('#rotulos'),
  fase,
});

const hud = criarHud(document.querySelector('#hud'), fase, {
  aoComecarMarcar() {
    hud.abrirPedido(false);
    jogo.aplicar(avancarEtapa);
    cena.controles.travar();
  },
  aoFecharPedido() {
    hud.abrirPedido(false);
    cena.controles.travar();
  },
});

let iniciado = false;

function sincronizar(estado) {
  if (estado.vista !== cena.vista) cena.definirVista(estado.vista);
  cena.controles.ativo = estado.vista === 'primeira-pessoa' && !hud.pedidoAberto;
  hud.render(estado);
}
jogo.assinar(sincronizar);

cena.controles.pointer.addEventListener('lock', () => hud.definirTravado(true));
cena.controles.pointer.addEventListener('unlock', () => hud.definirTravado(false));

// Clique no canvas trava o mouse (so em primeira pessoa e sem painel aberto).
cena.renderer.domElement.addEventListener('click', () => {
  if (!iniciado || hud.pedidoAberto || jogo.estado.vista !== 'primeira-pessoa') return;
  cena.controles.travar();
});

document.addEventListener('keydown', (e) => {
  if (!iniciado || e.repeat) return;
  if (e.code === 'KeyM') {
    if (hud.pedidoAberto) return;
    jogo.aplicar(alternarVista);
    if (jogo.estado.vista === 'primeira-pessoa') cena.controles.travar();
  } else if (e.code === 'KeyP') {
    const abrir = !hud.pedidoAberto;
    if (abrir) cena.controles.soltar();
    hud.abrirPedido(abrir);
    sincronizar(jogo.estado);
    if (!abrir && jogo.estado.vista === 'primeira-pessoa') cena.controles.travar();
  }
});

criarTelaInicial(document.querySelector('#tela-inicial'), fase, () => {
  iniciado = true;
  document.querySelector('#hud').hidden = false;
  hud.abrirPedido(true); // etapa 1: o pedido do cliente
  sincronizar(jogo.estado);
});
hud.render(jogo.estado);

if (DEV) {
  cena.aoQuadro(criarContadorFps(hud.elementoFps));
  // Debug: posicionar a camera, trocar de vista e ler o estado pelo console (ou pelo Playwright).
  window.sim = {
    jogo,
    cena,
    hud,
    iniciar: () => document.querySelector('#botao-iniciar')?.click(),
    posicionar: (x, z, yaw = 0, pitch = 0) => cena.posicionar(x, z, yaw, pitch),
    vista: (v) => {
      if (jogo.estado.vista !== v) jogo.aplicar(alternarVista);
    },
    fecharPedido: () => hud.abrirPedido(false) || sincronizar(jogo.estado),
    info: () => cena.infoDebug(),
  };
}
