// Liga estado do jogo, cena 3D e HUD.
// estilo.css é carregado por inicio.js
import fase from '../fases/banheiro.json';
import regras from '../regras/regras.json';
import { criarJogo, avancarEtapa, alternarVista, criarEstado, etapaAtual } from './jogo/estado.js';
import { criarCena } from './cena/index.js';
import { criarHud } from './ui/hud.js';
import { criarTelaInicial } from './ui/telaInicial.js';
import { criarContadorFps } from './ui/fps.js';
import { criarInteracao } from './interacao.js';
import { irParaEtapa } from './jogo/estado.js';
import { marcarPonto, chumbarCaixa, ajustarAltura } from './jogo/obra.js';
import { tracarEletroduto, distanciasAoQuadro, iniciarTracado, adicionarPassagem } from './jogo/tracado.js';
import {
  marcarExemplo, chumbarExemplo, montarExemplo, dimensionarExemplo, montarExemploCompleto, CIRCUITOS_COM_ERROS,
  modulosExemplo, montarExemploMontado, montarExemploComErrosMontado, montarExemploMontagemComErros,
} from './jogo/exemplo.js';
import * as montagem from './jogo/montagem.js';
import { criarCircuito, atualizarCircuito, atribuirPonto, definirPotencia, definirComando } from './jogo/circuitos.js';
import { adicionarCondutor, alterarCondutor, puxarFios } from './jogo/fios.js';
import { alternarDisjuntor, alternarInterruptor, efeitosDoTeste, GERAL } from './jogo/teste.js';
import { avaliarObra } from './jogo/pontuacao.js';
import { salvar, carregar, apagar } from './jogo/salvamento.js';
import { criarPrancheta } from './ui/prancheta.js';
import { criarBancada } from './ui/bancada.js';
import { criarResultado } from './ui/resultado.js';
import { criarToque } from './ui/toque.js';
import { telaCheiaPaisagem } from './pwa.js';
import { som } from './cena/som.js';
import { criarBotaoMudo } from './ui/botaoMudo.js';
import { ligarSonsDoJogo } from './somDoJogo.js';
import { criarDemoClose } from './cena/closeDemo.js';
import { criarMontagemClose } from './montagemClose.js';

// localStorage pode nao existir ou lancar (aba anonima, bloqueado): o jogo segue sem salvar.
function storageSeguro() {
  try {
    const s = window.localStorage;
    const k = '__teste__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}
const storage = storageSeguro();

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
  aoFerramenta: (n) => interacao.ferramenta(n),
  aoMontagemAuto: () => interacao.montagemAutomatica(), // so no modo dev (QA)
});

let iniciado = false;
// Cronometro: do inicio da etapa 2 ate o teste (para enquanto a tela final esta aberta).
let tempoS = 0;
let finalizado = false;
const raizHud = document.querySelector('#hud');
const acoesPainel = {
  aoConcluir: () => interacao.concluir(),
  aoVoltar: () => interacao.voltar(),
  aoFechar: () => interacao.painelDaEtapa(false) && cena.controles.travar(),
};
const paineis = {
  prancheta: criarPrancheta(raizHud, { jogo, fase, regras, ...acoesPainel }),
  bancada: criarBancada(raizHud, { jogo, fase, regras, ...acoesPainel }),
  resultado: criarResultado(raizHud, {
    aoFechar: () => {
      paineis.resultado.fechar();
      aoPainel(false);
      cena.controles.travar();
    },
    aoCorrigir: (etapaId) => {
      finalizado = false;
      paineis.resultado.fechar();
      aoPainel(false);
      jogo.aplicar(irParaEtapa, etapaId);
      salvarAgora();
    },
    aoNovaObra: () => novaObra(),
  }),
};
function aoPainel(aberto) {
  hud.definirPainel(aberto || interacao.painelAberto());
  sincronizar(jogo.estado);
}
let montagemClose = null; // criado logo abaixo (precisa da interacao para pedir redesenho)
const interacao = criarInteracao({ jogo, cena, hud, fase, regras, pronto: () => iniciado, paineis, aoFinalizar: finalizar, aoPainel, montagem: () => montagemClose, dev: DEV });
// Etapas 7 e 8: montagem em close (Usar numa caixa com fios ou no quadro).
montagemClose = criarMontagemClose({ jogo, cena, fase, regras, raiz: raizHud, som, aoMudar: () => interacao.redesenhar() });
// Som (Web Audio sintetizado; liga no primeiro gesto) e botao de mudo no HUD.
criarBotaoMudo(raizHud, som);
const sons = ligarSonsDoJogo({ jogo, cena, interacao, fase });

function finalizar() {
  finalizado = true;
  cena.controles.soltar();
  const av = avaliarObra(jogo.estado, fase, regras, tempoS);
  paineis.resultado.abrir(av, jogo.estado.instalacao);
  aoPainel(true);
  salvarAgora();
  return av;
}

function novaObra() {
  apagar(storage);
  finalizado = false;
  tempoS = 0;
  interacao.fecharPaineis();
  jogo.aplicar(() => criarEstado(fase));
  hud.abrirPedido(true);
  sincronizar(jogo.estado);
}

function salvarAgora() {
  if (iniciado) salvar(storage, fase.id, { estado: jogo.estado, tempoS, finalizado });
}

function sincronizar(estado) {
  if (estado.vista !== cena.vista) cena.definirVista(estado.vista);
  cena.controles.ativo = estado.vista === 'primeira-pessoa' && !hud.pedidoAberto && !interacao.painelAberto();
  hud.render(estado);
}
jogo.assinar(sincronizar);
// Autosave a cada mudanca de etapa e a cada 30 s.
jogo.assinar((novo, anterior) => {
  if (novo.etapa !== anterior.etapa) salvarAgora();
});
setInterval(salvarAgora, 30000);
cena.aoQuadro((dt) => {
  if (iniciado && !finalizado && jogo.estado.etapa >= 1) tempoS += dt;
  hud.definirTempo(tempoS);
});

cena.controles.pointer.addEventListener('lock', () => hud.definirTravado(true));
cena.controles.pointer.addEventListener('unlock', () => hud.definirTravado(false));

// Clique no canvas trava o mouse (so em primeira pessoa e sem painel aberto).
cena.renderer.domElement.addEventListener('click', () => {
  if (!iniciado || hud.pedidoAberto || interacao.painelAberto() || jogo.estado.vista !== 'primeira-pessoa') return;
  cena.controles.travar();
});

/** Obra <-> planta baixa (tecla M ou botao Planta no toque). */
function alternarPlanta() {
  if (hud.pedidoAberto) return;
  jogo.aplicar(alternarVista);
  if (jogo.estado.vista === 'primeira-pessoa') cena.controles.travar();
}
/** Abre/fecha o pedido do cliente (tecla P ou botao Pedido no toque). */
function alternarPedido() {
  const abrir = !hud.pedidoAberto;
  if (abrir) cena.controles.soltar();
  hud.abrirPedido(abrir);
  sincronizar(jogo.estado);
  if (!abrir && jogo.estado.vista === 'primeira-pessoa') cena.controles.travar();
}

document.addEventListener('keydown', (e) => {
  if (!iniciado || e.repeat || e.target?.closest?.('input, select, textarea')) return;
  if (interacao.painelAberto()) return;
  if (e.code === 'KeyM') alternarPlanta();
  else if (e.code === 'KeyP') alternarPedido();
});

// ---------- modo toque (celular/tablet) ----------
// Liga quando a tela e de toque (pointer: coarse) ou no primeiro toque. Sem pointer lock: a mira fica
// no centro e os botoes de toque chamam as mesmas acoes do mouse e do teclado.
let toque = null;
function ativarToque() {
  if (toque) return;
  document.documentElement.classList.add('toque');
  // Sem zoom por pinca durante o jogo (o iOS ignora user-scalable; o gesturestart cobre).
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  cena.controles.modoToque = true;
  interacao.ui.toque = true;
  hud.definirToque(true);
  toque = criarToque(raizHud, {
    canvas: cena.renderer.domElement,
    controles: cena.controles,
    acoes: { ...interacao, alternarPlanta, alternarPedido },
    contexto: () => ({ iniciado, vista: jogo.estado.vista, pedidoAberto: hud.pedidoAberto, painel: interacao.painelAberto(), close: cena.close.ativo || cena.close.emTransicao }),
  });
  interacao.aoVm((vm) => toque.render(vm));
}
let telaDeToque = false;
try {
  telaDeToque = matchMedia('(pointer: coarse)').matches;
} catch {
  /* navegador sem matchMedia: espera o primeiro toque */
}
if (telaDeToque) ativarToque();
else window.addEventListener('touchstart', ativarToque, { once: true, capture: true, passive: true });

// "Construir casa": o banheiro para e libera o 3D; o modo casa usa o mesmo #cena e #rotulos.
// Voltar ao inicio recarrega a pagina (o banheiro volta do jeito que estava salvo).
let modoCasa = null;
async function abrirCasa() {
  if (modoCasa) return modoCasa;
  iniciado = false;
  raizHud.hidden = true;
  cena.destruir();
  const { abrirModoCasa } = await import('./casa/modoCasa.js');
  modoCasa = abrirModoCasa({
    app: document.querySelector('#app'),
    storage,
    aoInicio: () => location.reload(),
    ehToque: () => !!toque || telaDeToque,
  });
  if (window.sim) window.sim.casa = modoCasa;
  return modoCasa;
}

const save = carregar(storage, fase.id);
criarTelaInicial(document.querySelector('#tela-inicial'), fase, (continuar) => {
  if (toque) telaCheiaPaisagem(); // celular: tela cheia e paisagem (no iframe pode falhar; segue igual)
  iniciado = true;
  raizHud.hidden = false;
  if (continuar && save) {
    try {
      tempoS = save.tempoS;
      jogo.aplicar(() => save.estado);
      sincronizar(jogo.estado);
      if (save.finalizado && etapaAtual(jogo.estado).id === 'testar') finalizar();
      else if (!interacao.painelDaEtapa(true) && jogo.estado.etapa === 0) hud.abrirPedido(true);
      return;
    } catch (erro) {
      // Save que passou na checagem mas nao abre: comeca obra nova em vez de travar.
      console.warn('Save da obra ignorado:', erro);
      tempoS = 0;
      finalizado = false;
      interacao.fecharPaineis();
      jogo.aplicar(() => criarEstado(fase));
    }
  }
  apagar(storage);
  hud.abrirPedido(true); // etapa 1: o pedido do cliente
  sincronizar(jogo.estado);
}, save, () => abrirCasa());
hud.render(jogo.estado);

if (DEV) {
  cena.aoQuadro(criarContadorFps(hud.elementoFps));
  // Debug: posicionar a camera, trocar de vista e ler o estado pelo console (ou pelo Playwright).
  window.sim = {
    jogo,
    cena,
    hud,
    iniciar: () => document.querySelector('#botao-iniciar')?.click(),
    /** Abre "Construir casa" (devolve a API do modo casa: lista, editor, construir, info...). */
    abrirCasa: () => {
      document.querySelector('#tela-inicial').hidden = true;
      return abrirCasa();
    },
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
      const f = {
        'marcar-pontos': marcarExemplo,
        caixinhas: (e) => chumbarExemplo(marcarExemplo(e, fase)),
        eletrodutos: montarExemplo,
        dimensionar: (e) => dimensionarExemplo(montarExemplo(e, fase), fase),
        fios: montarExemploCompleto,
        modulos: (e) => modulosExemplo(montarExemploCompleto(e, fase), fase),
        quadro: montarExemploMontado,
        erros: montarExemploComErrosMontado, // erros de projeto (etapas 2-6) com a montagem certa
        'dimensionar-erros': (e) => dimensionarExemplo(montarExemplo(e, fase), fase, CIRCUITOS_COM_ERROS),
        'montagem-erros': montarExemploMontagemComErros, // projeto certo, cada regra da montagem errada
      }[ate];
      if (!f) throw new Error(`Exemplo desconhecido: ${ate}`);
      jogo.aplicar((e) => f(e, fase));
    },
    // Etapas 7 e 8 por codigo (src/jogo/montagem.js). cx: 'cx-<pontoId>'; fio e borne: ids de fios()/bornes().
    montagem: {
      fios: (onde) => (onde ? montagem.fiosEm(jogo.estado, fase, onde) : montagem.fiosDaObra(jogo.estado, fase)),
      bornesDaCaixa: (cx) => montagem.bornesDaCaixa(jogo.estado, cx),
      bornesDoQuadro: () => montagem.bornesDoQuadro(jogo.estado),
      estado: () => jogo.estado.montagem,
      colocarModulo: (cx, modulo) => jogo.aplicar(montagem.colocarModulo, cx, modulo),
      removerModulo: (cx) => jogo.aplicar(montagem.removerModulo, cx),
      decapar: (fio, mm) => jogo.aplicar(montagem.decapar, fase, fio, mm),
      ligar: (fio, borne) => jogo.aplicar(montagem.ligar, fase, fio, borne),
      desligar: (fio) => jogo.aplicar(montagem.desligar, fio),
      apertar: (borne) => jogo.aplicar(montagem.apertar, borne),
      fixar: (cx) => jogo.aplicar(montagem.fixarModulo, cx),
      espelho: (cx) => jogo.aplicar(montagem.encaixarEspelho, cx),
      encaixar: (componente, posicao) => jogo.aplicar(montagem.encaixarComponente, componente, posicao),
      removerComponente: (id) => jogo.aplicar(montagem.removerComponente, id),
      etiquetar: (id, circuitoId) => jogo.aplicar(montagem.etiquetar, id, circuitoId),
      tampa: (fechada = true) => jogo.aplicar(fechada ? montagem.fecharTampa : montagem.abrirTampa),
      pendencias: () => ({ modulos: montagem.pendenciasModulos(jogo.estado, fase), quadro: montagem.pendenciasQuadro(jogo.estado, fase) }),
      verificar: () => montagem.verificarMontagem(jogo.estado, fase, regras),
      instalacao: () => montagem.instalacaoMontada(jogo.estado, fase),
      automatica: () => interacao.montagemAutomatica(), // atalho de QA (so no modo dev)
    },
    // Etapas 5, 6 e 9 por codigo.
    criarCircuito: (tipo) => jogo.aplicar(criarCircuito, tipo),
    atualizarCircuito: (id, campos) => jogo.aplicar(atualizarCircuito, id, campos),
    atribuir: (pontoId, circuitoId) => jogo.aplicar(atribuirPonto, pontoId, circuitoId),
    potencia: (pontoId, va) => jogo.aplicar(definirPotencia, pontoId, va),
    comando: (interruptorId, luzId) => jogo.aplicar(definirComando, interruptorId, luzId),
    condutor: (circuitoId, funcao, cor, secaoMm2) => {
      jogo.aplicar(adicionarCondutor, circuitoId, funcao);
      const i = jogo.estado.instalacao.circuitos.find((c) => c.id === circuitoId).condutores.length - 1;
      jogo.aplicar(alterarCondutor, circuitoId, i, { cor, secaoMm2 });
    },
    puxar: (circuitoId) => jogo.aplicar(puxarFios, fase, circuitoId),
    /** Segura E no quadro por codigo: comeca o puxar (o tempo corre a cada quadro com a mira no QD). */
    segurarE: (v = true) => document.dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code: 'KeyE' })),
    painel: (abrir) => interacao.painelDaEtapa(abrir),
    disjuntor: (id) => jogo.aplicar(alternarDisjuntor, id, interacao.resultado()),
    ligarTudo: () => {
      if (jogo.estado.teste?.geral !== 'ligado') jogo.aplicar(alternarDisjuntor, GERAL, interacao.resultado());
      for (const c of jogo.estado.instalacao.circuitos) if (jogo.estado.teste?.disjuntores?.[c.id] !== 'ligado') jogo.aplicar(alternarDisjuntor, c.id, interacao.resultado());
    },
    interruptor: (pontoId) => jogo.aplicar(alternarInterruptor, pontoId),
    efeitos: () => efeitosDoTeste(jogo.estado, fase, interacao.resultado()),
    resultado: () => interacao.resultado(),
    finalizar,
    novaObra,
    tempo: (s) => (s === undefined ? tempoS : (tempoS = s)),
    salvarAgora,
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
    toque: () => !!toque,
    /** Modo toque: dedos presos por papel (joystick, olhar, acao), segurando e posicao do pino. */
    toqueEstado: () => toque?.estadoDebug() ?? null,
    /** Liga/desliga o balanco de caminhada. */
    balanco: (v) => (cena.controles.balanco = v),
    /**
     * Close (montagem): a API de src/cena/close.js mais demo('quadro' | 'caixa') para testar (quadro aberto montado ou
     * uma caixa chumbada com pontas de fio; tocar num parafuso aperta, num disjuntor liga) e sair().
     */
    close: Object.assign(Object.create(cena.close), criarDemoClose({ cenaApi: cena, fase, obterEstado: () => jogo.estado }), {
      sair: (o) => cena.close.sair(o),
      estado: () => cena.close.estado(),
    }),
    /**
     * Close da montagem (etapas 7 e 8): entrar('cx-<pontoId>' | 'quadro'), sair(), ferramenta(id), desfazer(),
     * estado() (ferramenta, selecionado, alvos na tela em px para clicar de verdade, centros do trilho, dica).
     */
    montagemClose: {
      entrar: (onde) => montagemClose.entrar(onde),
      sair: () => montagemClose.sair(),
      ferramenta: (id) => montagemClose.ferramenta(id),
      desfazer: () => montagemClose.desfazer(),
      estado: () => montagemClose.estadoDebug(),
      info: () => cena.montagem3d?.info(),
    },
    /** Sons: tocar(nome), nomes, mudo (get/set), passos(v). */
    som: { tocar: (n, o) => som.tocar(n, o), nomes: som.nomes, mudo: (v) => (v === undefined ? som.mudo : (som.mudo = v)), passos: (v) => (sons.passos = !!v), ativo: () => som.ativo },
  };
}
