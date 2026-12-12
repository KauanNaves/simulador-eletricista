// Liga estado do jogo, cena 3D e HUD.
import './ui/estilo.css';
import fase from '../fases/banheiro.json';
import { criarJogo, avancarEtapa, alternarVista } from './jogo/estado.js';
import { criarCena } from './cena/index.js';
import { criarHud } from './ui/hud.js';
import { criarTelaInicial } from './ui/telaInicial.js';
import { criarContadorFps } from './ui/fps.js';
import { criarInteracao } from './interacao.js';
import { irParaEtapa } from './jogo/estado.js';
import { marcarPonto, chumbarCaixa, ajustarAltura } from './jogo/obra.js';
import { tracarEletroduto, distanciasAoQuadro, iniciarTracado, adicionarPassagem } from './jogo/tracado.js';
import { marcarExemplo, chumbarExemplo, montarExemplo } from './jogo/exemplo.js';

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
  aoConcluir: () => interacao.concluir(),
  aoVoltar: () => interacao.voltar(),
});

let iniciado = false;
const interacao = criarInteracao({ jogo, cena, hud, fase, pronto: () => iniciado });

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
    // Etapas 2-4 por codigo (testes visuais e QA). Posicoes em cm.
    etapa: (id) => jogo.aplicar(irParaEtapa, id),
    marcarPonto: (tipo, x, y, z) => jogo.aplicar(marcarPonto, fase, tipo, { x, y, z }),
    ajustarAltura: (pontoId, deltaCm) => jogo.aplicar(ajustarAltura, fase, pontoId, deltaCm),
    chumbarCaixa: (pontoId, tipo) => jogo.aplicar(chumbarCaixa, pontoId, tipo),
    /** de/ate: 'QD' ou id da caixa ('cx-tomada-1'); passagens: [{x,y,z}]. */
    tracarEletroduto: (de, passagens, ate, diametroMm = 20) => jogo.aplicar(tracarEletroduto, fase, de, passagens, ate, diametroMm),
    /** Deixa um tracado em andamento (aparece em branco com a previa do proximo trecho). */
    tracadoEmAndamento: (de, passagens = [], diametroMm = 20) =>
      interacao.definirTracado(passagens.reduce((t, p) => adicionarPassagem(t, fase, p), iniciarTracado(jogo.estado, fase, de, diametroMm))),
    exemplo: (ate = 'eletrodutos') => {
      const f = { 'marcar-pontos': marcarExemplo, caixinhas: (e) => chumbarExemplo(marcarExemplo(e, fase)), eletrodutos: montarExemplo }[ate];
      jogo.aplicar((e) => f(e, fase));
    },
    comprimentos: () => Object.fromEntries(distanciasAoQuadro(jogo.estado, fase)),
    /** Mira e fita sem travar o mouse (o Playwright nao trava o ponteiro). */
    forcarMira: (v = true) => {
      interacao.ui.forcarMira = v;
      hud.definirTravado(v);
    },
    alvo: () => interacao.alvo,
    clicar: () => interacao.primaria(),
    remover: () => interacao.remover(),
    rolar: (deltaY, rapido = false) => interacao.rolar(deltaY, rapido),
    ferramenta: (n) => interacao.escolher(n),
    concluir: () => interacao.concluir(),
    voltar: () => interacao.voltar(),
    interacao,
  };
}
