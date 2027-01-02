// Uma partida do modo Livre (sandbox) numa fase: banheiro pronto (casa rapida) ou uma casa do editor.
// Estado (src/jogo/livre.js, energia ao vivo a cada mudanca), cena 3D (montagem sempre ativa + src/cena/livre3d.js),
// HUD limpo (src/ui/hudLivre.js e o menu ☰), interacao (src/interacaoLivre.js), close da montagem, som, toque e save.
import { criarJogo, alternarVista } from './jogo/estado.js';
import { avancarFisica } from './jogo/fisica.js';
import { criarDanosLivre } from './danosLivre.js';
import { criarChoqueUi } from './ui/choqueUi.js';
import { textoDano, textoPrejuizo, trocarPeca, precoDaPeca } from './jogo/danos.js';
import { resolverLivre, criarEstadoLivre, energizar, sincronizarTipos, salvarLivre, apagarLivre, colocarPonto, colocarComponente, passarFio, tracarEletrodutoLivre, colocarBarramento, colocarTrilho, colocarConectorNoQuadro, colocarPente, criarRabicho,
  alternarComponente, alternarInterruptorLivre, alternarAparelho, energiaLivre, circuitosLivres, orcamentoLivre, removerPontoLivre, removerFio,
  PADRAO_LIVRE, catalogoLivre, prepararFaseLivre, faseDoLivre, colocarQuadro, removerQuadroLivre, definirFornecimento, fornecimentoDe, dadosFornecimento, FORNECIMENTOS } from './jogo/livre.js';
import { criarAparelhosUi } from './ui/aparelhosUi.js';
import { plugarAparelho, tirarAparelho, ligarAparelho, aparelhoDaTomada, adaptadorDe } from './jogo/aparelhos.js';
import { criarEscolhaFornecimento } from './ui/fornecimentoUi.js';
import { inspecionarLivre, rotularInspecao } from './jogo/inspecaoLivre.js';
import * as montagem from './jogo/montagem.js';
import { criarCena } from './cena/index.js';
import { criarLivre3d } from './cena/livre3d.js';
import { criarHudLivre } from './ui/hudLivre.js';
import { criarMenuJogo, listaTeclas } from './ui/menuJogo.js';
import { opcoesDeControle } from './ui/opcoesJogo.js';
import { criarContadorFps } from './ui/fps.js';
import { criarInteracaoLivre } from './interacaoLivre.js';
import { criarMontagemClose } from './montagemClose.js';
import { criarToque } from './ui/toque.js';
import { telaCheiaPaisagem } from './pwa.js';
import { som } from './cena/som.js';
import { ligarSonsDoJogo } from './somDoJogo.js';
import { h } from './ui/dom.js';
import { criarEditorEtiqueta } from './ui/etiquetaUi.js';
import { criarMedicaoUi } from './ui/medicaoUi.js';
import { etiquetarItem, etiquetaDe } from './jogo/etiquetas.js';
import { curvasDe, comprimentoM } from './jogo/tracado.js';
import { criarAjudaUi, criarCadernoUi } from './ui/cadernoUi.js';
import { ajudaDoItem } from './jogo/guia.js';
import { circuitosDoQuadro, normalizarCaderno, criarCaderno } from './jogo/calculadora.js';
import { portasDoSave } from './jogo/portas.js';
import { criarTutorialLivre } from './tutorialLivre.js';
import { exportarCasa, eletricaDaCasa } from './jogo/exportarCasa.js';
import { baixarJson } from './ui/baixar.js';
import { EVENTOS } from './jogo/tutorial.js';
import { textosTutorial as textosTutorialDe } from './jogo/guia.js';

const CHAVE_DICAS = 'simulador-eletricista:dicas-vistas';

/** O tique da fisica so mexeu nas temperaturas? (sem desarme, queima nem obra). */
const mudouSoTemperatura = (a, b) => (a.livre.energia.eventos ?? 0) === (b.livre.energia.eventos ?? 0) && a.livre.energia.componentes === b.livre.energia.componentes;

/**
 * fase, regras, storage (ou null), raizHud, container, rotulos, dev, fps (contador so com ?dev=1), telaDeToque,
 * aoSair() (volta para a tela inicial), casa: null ou { projeto, aoEditarPlanta() }.
 * Devolve { jogo, cena, interacao, iniciar(save|null), destruir(), salvarAgora(), sim }.
 */
export function criarPartidaLivre({ fase: faseDaPlanta, regras, storage, raizHud, container, rotulos, dev = false, fps = false, telaDeToque = false, aoSair = () => location.reload(), casa = null, tutorial = false }) {
  let vivo = true;
  let iniciado = false;
  // Casa do zero (rodada 7): a fase do Livre nao tem quadro (o jogador instala) e tem o padrao de entrada.
  const fase = prepararFaseLivre(faseDaPlanta, regras);
  const jogo = criarJogo(fase, { depois: (novo) => energizar(sincronizarTipos(novo), fase, regras) });
  jogo.aplicar(() => criarEstadoLivre(fase));
  /** Rodada 23: quem quer os eventos da fisica (docs/FISICA.md): fn(eventos, estado). */
  const ouvintesFisica = new Set();
  const faseAgora = () => faseDoLivre(fase, jogo.estado);
  const cena = criarCena({ container, camadaRotulos: rotulos, fase, iluminacao: 'livre', portas: regras.livre.portas ?? null });
  const livre3d = criarLivre3d({ cena, fase, faseAgora });
  raizHud.replaceChildren();
  raizHud.classList.add('livre');

  let interacao = null;
  const hudLivre = criarHudLivre(raizHud, {
    catalogo: catalogoLivre(regras),
    acoes: {
      aoSlot: (i) => interacao.escolher(i + 1),
      aoEscolherItem: (id) => {
        interacao.definirItem(id);
        hudLivre.abrirMaterial(false);
      },
      aoMaterial: (aberto) => aoPainel(aberto),
    },
  });

  // Menu ☰: som, ajuda, material, inspecao, planta, editar planta (casa), sair.
  const teclas = listaTeclas([
    [['W', 'A', 'S', 'D'], 'andar (Shift corre) · mouse olha'],
    [['1', '…', '9'], 'escolhe a posição da barra (ou a roda do mouse)'],
    ['Tab', 'menu de equipamentos (ou I)'],
    ['Clique', 'usa o item: coloca, traça conduíte, passa fio, liga disjuntor/interruptor'],
    ['E', 'monta de perto (close) a caixa ou o quadro mirado'],
    ['L', 'lanterna'],
    ['R', 'troca o modo do multímetro (V~ · Ω · A)'],
    [['Clique dir.'], 'tira o que está na mira (no conduíte: desfaz o último ponto)'],
    [['Ctrl', 'Z'], 'desfaz'],
    ['F', 'inspeção (NBR 5410)'],
    ['H', 'informação do que está na mira (no close: sob o mouse) · no toque: segure o dedo na tela'],
    ['C', 'caderno: guia (disjuntores, fios, norma) e calculadora de circuitos'],
    ['M', 'planta baixa'],
    ['Esc', 'fecha painel / solta o mouse'],
    ...(tutorial ? [['T', 'tutorial: abre o passo (explicação e Mostrar onde)']] : []),
  ]);
  const menu = criarMenuJogo(raizHud, {
    som,
    opcoes: opcoesDeControle(cena.controles),
    ajuda: teclas,
    aoAbrir: (v) => aoPainel(v),
    itens: [
      { id: 'material', texto: 'Material', tecla: 'Tab', acao: () => hudLivre.abrirMaterial(true) },
      { id: 'lanterna', texto: 'Lanterna (liga/desliga)', tecla: 'L', acao: () => alternarLanterna() },
      { id: 'inspecao', texto: 'Inspeção (NBR 5410)', tecla: 'F', acao: () => abrirInspecao() },
      { id: 'planta', texto: 'Planta baixa', tecla: 'M', acao: () => alternarPlanta() },
      { id: 'caderno', texto: 'Caderno (guia e calculadora)', tecla: 'C', acao: () => caderno.abrir() },
      { id: 'desfazer', texto: 'Desfazer', tecla: 'Ctrl+Z', acao: () => interacao.desfazer() },
      ...(casa ? [{ id: 'editar-planta', texto: 'Editar planta', acao: () => casa.aoEditarPlanta?.() }] : []),
      ...(casa?.projeto ? [{ id: 'exportar', texto: 'Exportar casa e elétrica (.json)', acao: () => exportar() }] : []),
      // Rodada 17: 127/220 V bifasico, 127 V ou 220 V monofasico (trocar reinicia a energia).
      { id: 'fornecimento', texto: 'Tipo de fornecimento (127/220 V · 127 V · 220 V)', acao: () => escolhaForn.abrir({ troca: true, atual: fornecimentoDe(jogo.estado) }) },
      // Rodada 22: tutorial (so na casa do tutorial; somem quando ele nao esta ativo).
      ...(tutorial ? [
        { id: 'tutorial-dica', texto: 'Tutorial: dica (o próximo detalhe)', acao: () => tut?.dica() },
        { id: 'tutorial-pular', texto: 'Tutorial: pular passo', acao: () => tut?.pular() },
        { id: 'tutorial-sair', texto: 'Sair do tutorial (continua no Livre)', acao: () => tut?.sair() },
        { id: 'tutorial-retomar', texto: 'Voltar ao tutorial', acao: () => tut?.retomar() },
      ] : []),
      { id: 'recomecar', texto: tutorial ? 'Recomeçar tutorial (apaga a casa)' : 'Recomeçar esta casa (apaga)', acao: () => recomecar() },
      { id: 'sair', texto: 'Sair para o início', acao: () => sair() },
    ],
  });

  // Barra de teclas do rodape: so nos primeiros segundos da primeira partida (depois, so na Ajuda).
  let primeiraVez = false;
  try {
    primeiraVez = !storage?.getItem(CHAVE_DICAS);
  } catch {
    primeiraVez = false;
  }
  const rodape = h('div', { class: 'hud-controles livre-rodape', hidden: true },
    h('span', {}, h('kbd', {}, 'WASD'), ' andar'), h('span', {}, h('kbd', {}, '1–9'), ' barra'), h('span', {}, h('kbd', {}, 'Tab'), ' material'),
    h('span', {}, h('kbd', {}, 'E'), ' de perto'), h('span', {}, h('kbd', {}, 'F'), ' inspeção'), h('span', {}, h('kbd', {}, 'Ctrl+Z'), ' desfaz'));
  raizHud.append(rodape);
  const fpsEl = h('div', { class: 'hud-fps', hidden: true }, '-- FPS');
  raizHud.append(fpsEl);
  if (fps) cena.aoQuadro(criarContadorFps(fpsEl));

  // Campo da etiqueta (rodada 11): ferramenta Etiqueta no mundo e no close.
  const editorEtiqueta = criarEditorEtiqueta(raizHud);
  // Rodada 17: tipo de fornecimento (casa nova: escolhe antes de construir; menu ☰: troca e reinicia a energia).
  const padraoForn = regras.livre.fornecimento?.padrao ?? 'bi127';
  const tiposForn = [padraoForn, ...FORNECIMENTOS.filter((t) => t !== padraoForn)].map((id) => dadosFornecimento(regras, id));
  let avisoInicial = null;
  const escolhaForn = criarEscolhaFornecimento(raizHud, {
    tipos: tiposForn,
    aoAbrir: (v) => aoPainel(v),
    aoEscolher: (tipo, { troca }) => {
      const nome = dadosFornecimento(regras, tipo).nome;
      if (troca) {
        if (tipo === fornecimentoDe(jogo.estado)) return;
        jogo.aplicar(definirFornecimento, tipo);
        caderno.definir(normalizarCaderno(caderno.caderno, regras, tipo)); // tensao e fase das linhas no fornecimento novo
        salvarDepois();
        interacao.avisar(`Fornecimento: ${nome}. A energia foi reiniciada (o quadro ficou desligado).`, 4200);
      } else {
        jogo.aplicar(() => criarEstadoLivre(fase, { fornecimento: tipo }));
        // Aviso pendente do iniciar (save antigo reiniciado) tem prioridade.
        interacao.avisar(avisoInicial ?? `Casa ${nome}. A energia vem do padrão de entrada, na fachada. Comece pelo quadro (Material).`, avisoInicial ? 6000 : 4800);
        avisoInicial = null;
      }
      interacao.redesenhar();
    },
  });
  // Rodada 18: caderno do eletricista. Cartao H (nao pausa) e painel C (guia + calculadora), salvo com a casa.
  const ajuda = criarAjudaUi(raizHud, { aoMais: (pagina) => abrirCaderno(pagina) });
  const caderno = criarCadernoUi(raizHud, {
    regras,
    fornecimento: () => fornecimentoDe(jogo.estado),
    circuitos: () => circuitosDoQuadro(jogo.estado, fase, regras),
    aoAbrir: (v) => {
      if (v) ajuda.fechar();
      aoPainel(v);
    },
    aoMudar: () => salvarDepois(),
  });
  function abrirCaderno(pagina) {
    ajuda.fechar();
    caderno.abrir(pagina ? { pagina } : {});
  }
  const chaveItem = (it) => (it ? `${it.tipo}:${it.id ?? ''}` : null);
  /** H: mostra (ou fecha) o cartao do item. pos: { x, y } no close (perto do ponteiro). */
  function mostrarAjuda(item, pos = null) {
    const k = chaveItem(item);
    if (ajuda.aberto && ajuda.chave === k) return void ajuda.fechar();
    const c = item ? ajudaDoItem(jogo.estado, faseAgora(), regras, item) : null;
    if (!c) {
      ajuda.fechar();
      return void interacao.avisar(toque ? 'Mire num disjuntor, fio, tomada, caixa ou conduíte e segure o dedo.' : 'H: mire num disjuntor, fio, tomada, caixa ou conduíte.', 1600);
    }
    ajuda.mostrar(c, { chave: k, ...(pos ? { x: pos.x, y: pos.y } : {}) });
  }
  function painelAberto() {
    return hudLivre.painelAberto || menu.aberto || editorEtiqueta.aberto || escolhaForn.aberto || caderno.aberto || aparelhos.aberto || choqueUi.ocupado;
  }
  function aoPainel(aberto) {
    if (aberto) cena.controles.soltar();
    cena.controles.ativo = jogo.estado.vista === 'primeira-pessoa' && !painelAberto();
  }

  // Rodada 23: menu da tomada (a Mao na tomada abre). Plugar/tirar nao e obra: Ctrl+Z nao mexe nisso.
  const aparelhos = criarAparelhosUi(raizHud, {
    regras,
    storage,
    fornecimento: () => fornecimentoDe(jogo.estado),
    dados: (pontoId) => energiaLivre(jogo.estado, fase, regras).tomadas[pontoId]?.itens ?? null,
    aoAbrir: (v) => aoPainel(v),
    aoFechar: (voltar) => voltar && !toque && !cena.close.ativo && cena.controles.travar(),
    dano: (id) => {
      const t = textoDano(jogo.estado, `ap:${id}`, regras);
      return t && { texto: `${t.causa} ${t.evitar}`, preco: precoDaPeca(jogo.estado, `ap:${id}`, regras) };
    },
    acoes: {
      /** Rodada 23: compra outro igual no lugar do queimado. */
      novo(id) {
        jogo.aplicar(trocarPeca, `ap:${id}`);
        som?.tocar('encaixe');
        salvarDepois();
      },
      plugar(chave, id) {
        const r = plugarAparelho(jogo.estado, chave, id, regras);
        if (r.erro) return r.erro;
        const antes = jogo.estado.livre.energia.eventos ?? 0;
        jogo.aplicar((e) => plugarAparelho(e, chave, id, regras).estado);
        som?.tocar('encaixe');
        salvarDepois();
        // Queimou ou desarmou: o aviso do evento fica na tela.
        if ((jogo.estado.livre.energia.eventos ?? 0) === antes) {
          const ap = aparelhoDaTomada(jogo.estado, chave, regras);
          interacao.avisar(adaptadorDe(regras, id) ? `${ap.nome} na tomada.` : `${ap.nome} (${ap.potenciaW} W) na tomada.`, 1800);
        }
        return null;
      },
      tirar(chave) {
        jogo.aplicar(tirarAparelho, chave);
        som?.tocar('encaixe');
        salvarDepois();
      },
      ligar(chave, v) {
        jogo.aplicar(ligarAparelho, chave, v);
        som?.tocar('interruptor');
        salvarDepois();
      },
    },
  });

  let montagemClose = null;
  // Visor da medicao (rodada 15): o mesmo painel no mundo e no close; trocar o modo tira as pontas de prova.
  const medicaoUi = criarMedicaoUi(raizHud, { aoModo: () => montagemClose?.limparSondas() });
  const avisarDano = (t, ms) => {
    interacao.avisar(t, ms);
    montagemClose?.avisar(t, ms); // no close, o aviso aparece la
  };
  const danos = criarDanosLivre({ jogo, fase, regras, som, livre3d, avisar: avisarDano, ouvintes: ouvintesFisica, raiz: raizHud });
  // Rodada 35: levar choque. Com a mao presa ninguem anda; no apagao o mouse solta para o botao Levantar.
  const choqueUi = criarChoqueUi(raizHud, {
    palco: container,
    som,
    avisar: (t, ms) => interacao.avisar(t, ms),
    aoMudar: (levantou) => {
      aoPainel(choqueUi.apagado);
      if (levantou && !toque) cena.controles.travar();
    },
  });
  interacao = criarInteracaoLivre({
    danos,
    choque: choqueUi,
    medicao: medicaoUi,
    jogo, cena, hud: hudLivre, livre3d, fase, faseAgora, regras, som, dev,
    pronto: () => iniciado && vivo,
    painelAberto,
    montagem: () => montagemClose,
    etiquetas: editorEtiqueta,
    aoTomada: (pontoId, chave) => aparelhos.abrir(pontoId, chave),
    aoPorta: () => salvarDepois(), // rodada 22: porta aberta/fechada fica salva com a casa
  });
  function alternarLanterna(v = !livre3d.lanterna) {
    livre3d.definirLanterna(v);
    interacao.avisar(v ? 'Lanterna ligada.' : 'Lanterna desligada.', 1000);
    return livre3d.lanterna;
  }
  montagemClose = criarMontagemClose({ danos, jogo, cena, fase, regras, raiz: raizHud, som, aoMudar: () => interacao.redesenhar(), etiquetas: editorEtiqueta, faseAgora, fioDaBarra: () => {
    const it = interacao.itemDaBarra?.();
    return it?.tipo === 'fio' ? it.dados : null;
  }, medicao: medicaoUi, ajuda: { aoH: (item, pos) => mostrarAjuda(item, pos), aoC: () => (caderno.aberto ? caderno.fechar() : abrirCaderno(ajuda.aberto ? ajuda.pagina : null)) } });
  // No close, o Esc fecha antes o cartao e o caderno.
  cena.close.interceptarEsc = () => caderno.fechar() || ajuda.fechar() || !!montagemClose?.sairDoFoco?.(); // rodada 21: e o foco no conector
  // O cartao some quando a mira sai do item (no mundo) ou ao entrar/sair do close.
  let closeAntes = false;
  cena.aoQuadro(() => {
    const noClose = cena.close.ativo || cena.close.emTransicao;
    if (noClose !== closeAntes) {
      closeAntes = noClose;
      ajuda.fechar();
    }
    if (ajuda.aberto && !noClose && chaveItem(interacao.alvoAjuda()) !== ajuda.chave) ajuda.fechar();
  });
  const sons = ligarSonsDoJogo({ jogo, cena, interacao, fase });

  function abrirInspecao() {
    hudLivre.abrirInspecao(rotularInspecao(inspecionarLivre(jogo.estado, fase, regras), jogo.estado, fase), textoPrejuizo(jogo.estado));
    tut?.registrar(EVENTOS.inspecao);
  }
  function alternarPlanta() {
    jogo.aplicar(alternarVista);
    cena.definirVista(jogo.estado.vista);
    if (jogo.estado.vista === 'primeira-pessoa' && !toque) cena.controles.travar();
  }
  /** Rodada 30: planta, quadro, caixas e conduites num .json. */
  function exportar() {
    const r = exportarCasa(casa.projeto, eletricaDaCasa(jogo.estado, fase));
    interacao.avisar(baixarJson(r.arquivo, r.texto) ? r.resumo : 'Não foi possível exportar neste navegador.', 4200);
  }
  function sair() {
    salvarAgora();
    aoSair();
  }
  function recomecar() {
    if (tutorial) return recomecarTutorial();
    apagarLivre(storage, fase.id);
    jogo.aplicar(() => criarEstadoLivre(fase));
    caderno.definir(criarCaderno());
    interacao.avisar('Casa limpa: comece de novo.', 2000);
    escolhaForn.abrir();
  }

  // ---------- teclado global (paineis) ----------
  const aoTecla = (e) => {
    if (!vivo || !iniciado || e.target?.closest?.('input, select, textarea')) return;
    if (cena.close.ativo || cena.close.emTransicao) return;
    if (e.code === 'Escape') {
      if (escolhaForn.aberto) {
        escolhaForn.fecharComEsc();
        e.preventDefault();
        return;
      }
      if (choqueUi.levantar() || editorEtiqueta.fechar() || aparelhos.fechar() || caderno.fechar() || ajuda.fechar() || hudLivre.fecharPaineis() || menu.fecharTudo() || tut?.fecharFim()) {
        e.preventDefault();
        aoPainel(false);
      }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Tab' || e.code === 'KeyI') {
      if (menu.aberto) return;
      if (hudLivre.materialAberto) {
        if (e.code === 'KeyI') {
          hudLivre.abrirMaterial(false);
          e.preventDefault();
        }
        return; // Tab dentro do menu: navega pelo teclado
      }
      e.preventDefault();
      hudLivre.abrirMaterial(true);
      return;
    }
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && (caderno.aberto || !painelAberto())) {
      if (caderno.aberto) caderno.fechar();
      else abrirCaderno(ajuda.aberto ? ajuda.pagina : null);
      return;
    }
    if (painelAberto()) return;
    if (tut?.tecla(e)) return;
    if (e.code === 'KeyH') mostrarAjuda(interacao.alvoAjuda());
    else if (e.code === 'KeyF') abrirInspecao();
    else if (e.code === 'KeyM') alternarPlanta();
    else if (e.code === 'KeyL') alternarLanterna();
  };
  document.addEventListener('keydown', aoTecla);

  // Clique no canvas trava o mouse (primeira pessoa, sem painel).
  const aoClicarCanvas = () => {
    if (!iniciado || painelAberto() || jogo.estado.vista !== 'primeira-pessoa' || cena.close.ativo) return;
    cena.controles.travar();
  };
  cena.renderer.domElement.addEventListener('click', aoClicarCanvas);

  // ---------- toque ----------
  let toque = null;
  function ativarToque() {
    if (toque || !vivo) return;
    document.documentElement.classList.add('toque');
    document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    cena.controles.modoToque = true;
    interacao.ui.toque = true;
    hudLivre.definirToque(true);
    toque = criarToque(raizHud, {
      canvas: cena.renderer.domElement,
      controles: cena.controles,
      semTopo: true,
      acoes: { ...interacao, ajuda: () => !painelAberto() && mostrarAjuda(interacao.alvoAjuda()), material: () => hudLivre.abrirMaterial(true), lanterna: () => alternarLanterna(), alternarPlanta, alternarPedido: () => {} },
      contexto: () => ({ iniciado: iniciado && vivo, vista: jogo.estado.vista, pedidoAberto: false, painel: painelAberto(), close: cena.close.ativo || cena.close.emTransicao }),
      atrasoMiraMs: regras.livre?.zoom?.miraAtrasoMs ?? 220,
    });
    interacao.aoVm((vm) => vivo && toque.render(vm));
  }
  if (telaDeToque) ativarToque();
  else window.addEventListener('touchstart', ativarToque, { once: true, capture: true, passive: true });

  // ---------- save ----------
  function salvarAgora() {
    if (iniciado && vivo) salvarLivre(storage, fase.id, jogo.estado, { barra: interacao.ui.barra, caderno: caderno.caderno, portas: cena.portas?.estados ?? null, ...(tut ? { tutorial: tut.progresso } : {}) });
  }
  jogo.assinar((novo, ant) => {
    if (novo.instalacao !== ant.instalacao || novo.montagem !== ant.montagem || novo.livre?.fios !== ant.livre?.fios || novo.livre?.fornecimento !== ant.livre?.fornecimento || novo.livre?.danos !== ant.livre?.danos) salvarDepois();
  });
  let tSalvar = null;
  function salvarDepois() {
    clearTimeout(tSalvar);
    tSalvar = setTimeout(salvarAgora, 800);
  }
  const intervalo = setInterval(salvarAgora, 30000);

  // ---------- tempo da fisica (rodada 23) ----------
  // Poucas vezes por segundo. avancarFisica devolve o MESMO estado quando nada muda (frio, desligado ou em regime): ai o
  // laco so compara dois ponteiros ate alguem mexer. Temperatura sozinha entra em silencio: nao redesenha a cena.
  let fisicaParada = null;
  let tFisica = performance.now();
  const laco = setInterval(() => {
    const t = performance.now();
    const dt = Math.min(1, (t - tFisica) / 1000);
    tFisica = t;
    const antes = jogo.estado;
    if (!iniciado || !vivo || antes === fisicaParada || document.hidden) return;
    const { estado: novo, eventos } = avancarFisica(antes, dt, regras, fase);
    if (novo !== antes) {
      if (mudouSoTemperatura(antes, novo) && resolverLivre(antes, fase, regras) === resolverLivre(novo, fase, regras)) jogo.trocarEmSilencio(novo);
      else jogo.aplicar(() => novo);
    } else fisicaParada = antes;
    if (eventos.length) for (const fn of ouvintesFisica) fn(eventos, jogo.estado);
    danos.conferir();
  }, regras.livre.fisica.passoS * 1000);
  const salvarAoEsconder = () => document.visibilityState === 'hidden' && salvarAgora();
  window.addEventListener('pagehide', salvarAgora);
  document.addEventListener('visibilitychange', salvarAoEsconder);

  cena.controles.pointer.addEventListener('lock', () => interacao.redesenhar());

  /** Comeca (save = carregarLivre(...) ou null). */
  function iniciar(save = null) {
    if (toque) telaCheiaPaisagem();
    iniciado = true;
    raizHud.hidden = false;
    let aviso = null;
    if (save?.reiniciado) {
      // Save da rodada 6 (quadro e geral automaticos): descartado, a casa recomeca do zero.
      apagarLivre(storage, fase.id);
      aviso = 'A casa foi reiniciada do zero: agora só vem o padrão de entrada. Instale o quadro, o geral e o cabo de entrada.';
    }
    if (save?.estado) {
      if (save.aviso) aviso = save.aviso; // rodada 16: save antigo migrado para o quadro manual
      try {
        jogo.aplicar(() => save.estado);
        if (save.barra) save.barra.forEach((id, i) => id && interacao.definirItem(id, i));
        caderno.definir(normalizarCaderno(save.caderno, regras, fornecimentoDe(jogo.estado)));
        cena.portas?.definir(portasDoSave(save.portas, cena.portas.portas));
        interacao.ui.slot = 0;
      } catch (erro) {
        console.warn('Save do Livre ignorado:', erro);
        jogo.aplicar(() => criarEstadoLivre(fase));
      }
    }
    interacao.redesenhar();
    if (tutorial) {
      // Rodada 22: tutorial do banheiro: 127/220 V direto (sem a tela de fornecimento), progresso salvo com a casa.
      if (!save?.estado) jogo.aplicar(() => criarEstadoLivre(fase, { fornecimento: regras.livre.tutorial.fornecimento }));
      iniciarTutorial(save?.estado ? save.tutorial : null);
      const p0 = tut.progresso;
      const boasVindas = save?.estado && tut.ativo ? tutTextos.retomar(p0.passo + 1, tutTextos.passos.length, tutTextos.passos[p0.passo].titulo) : 'Tutorial: siga o cartão no topo. Toque nele (ou T) para ver o porquê e o Mostrar onde.';
      interacao.avisar(aviso ?? boasVindas, 5200);
    } else if (!save?.estado) {
      avisoInicial = aviso;
      escolhaForn.abrir();
      if (aviso) interacao.avisar(aviso, 6000);
    } else interacao.avisar(aviso ?? (jogo.estado.livre?.quadro ? (toque ? 'Livre: escolha na barra, mire e toque em Usar. Material abre o menu.' : 'Livre: clique na tela para olhar. Tab abre o Material; 1–9 escolhe.')
      : 'Casa do zero: a energia vem do padrão de entrada, na fachada. Comece pelo quadro (Material).'), aviso ? 6000 : 4800);
    if (primeiraVez) {
      // Rodada 18: uma unica dica do caderno, so na primeira partida (depois, so na Ajuda).
      const t0 = performance.now();
      const tDica = setInterval(() => {
        if (!vivo) return clearInterval(tDica);
        if (performance.now() - t0 < 6500 || painelAberto() || interacao.vm()?.mensagem) return;
        clearInterval(tDica);
        interacao.avisar(toque ? 'Segure o dedo na tela: informação do que está na mira · ☰ → Caderno' : 'H: informação do que está na mira · C: caderno', 5000);
      }, 1000);
    }
    if (primeiraVez && !toque) {
      rodape.hidden = false;
      setTimeout(() => (rodape.hidden = true), 9000);
      try {
        storage?.setItem(CHAVE_DICAS, '1');
      } catch {
        /* sem storage */
      }
    }
  }

  // ---------- tutorial (rodada 22) ----------
  let tut = null;
  const tutTextos = tutorial ? textosTutorialDe(regras) : null;
  function mostrarItensTutorial(ativo) {
    const vis = (id, v) => {
      const b = menu.lista.querySelector(`[data-menu="${id}"]`);
      if (b) b.hidden = !v;
    };
    const fim = !!tut?.progresso.concluido;
    vis('tutorial-dica', ativo && !fim);
    vis('tutorial-pular', ativo && !fim);
    vis('tutorial-sair', ativo);
    vis('tutorial-retomar', !ativo && !fim);
  }
  function iniciarTutorial(progresso) {
    if (tut) return;
    tut = criarTutorialLivre({
      jogo, fase, regras, cena, interacao, hud: hudLivre, raizHud, som, progresso,
      montagem: () => montagemClose,
      toque: () => !!toque,
      aoMudar: () => salvarDepois(),
      aoRecomecar: () => recomecarTutorial(),
      aoAtivo: (v) => mostrarItensTutorial(v),
    });
    mostrarItensTutorial(tut.ativo);
  }
  function recomecarTutorial() {
    apagarLivre(storage, fase.id);
    if (cena.close.ativo) montagemClose.sair?.();
    jogo.aplicar(() => criarEstadoLivre(fase, { fornecimento: regras.livre.tutorial.fornecimento }));
    caderno.definir(criarCaderno());
    cena.portas?.definir({});
    tut?.recomecar();
    mostrarItensTutorial(true);
    interacao.avisar(`Tutorial do começo: ${tutTextos.passos[0].curto}.`, 3000);
    salvarDepois();
  }

  function destruir() {
    if (!vivo) return;
    salvarAgora();
    sons.passos = false;
    if (cena.close.ativo) montagemClose.sair?.();
    vivo = false;
    iniciado = false;
    clearInterval(intervalo);
    clearInterval(laco);
    clearTimeout(tSalvar);
    window.removeEventListener('pagehide', salvarAgora);
    document.removeEventListener('visibilitychange', salvarAoEsconder);
    document.removeEventListener('keydown', aoTecla);
    window.removeEventListener('touchstart', ativarToque, { capture: true });
    danos.destruir();
    choqueUi.destruir();
    interacao.destruir();
    toque?.zerar();
    cena.destruir();
    raizHud.replaceChildren();
    raizHud.classList.remove('livre');
    raizHud.hidden = true;
  }

  // ---------- debug (?dev=1): window.sim ----------
  const sim = {
    modo: 'livre',
    jogo,
    cena,
    fase,
    interacao,
    hud: hudLivre,
    menu,
    // Rodada 18: caderno (C) e ajuda (H).
    caderno: { aberto: () => caderno.aberto, abrir: (o) => caderno.abrir(o), fechar: () => caderno.fechar(), dados: () => caderno.caderno, total: () => caderno.total(), aba: () => caderno.aba, pagina: () => caderno.pagina },
    ajuda: { aberta: () => ajuda.aberto, texto: () => ajuda.texto(), mostrar: (item) => mostrarAjuda(item ?? interacao.alvoAjuda()), fechar: () => ajuda.fechar(), alvo: () => interacao.alvoAjuda() },
    livre3d,
    estado: () => jogo.estado,
    faseAgora,
    // Rodada 23: fisica (avancar = segundos de jogo na mao; ao = ouvir os eventos).
    fisica: { avancar: (s) => { const r = avancarFisica(jogo.estado, s, regras, fase); jogo.aplicar(() => r.estado); if (r.eventos.length) for (const fn of ouvintesFisica) fn(r.eventos, jogo.estado); return r.eventos; }, termica: () => jogo.estado.livre?.energia?.termica ?? null, ao: (fn) => (ouvintesFisica.add(fn), () => ouvintesFisica.delete(fn)) },
    quadro: (modulos, x, y, z) => {
      let r = null;
      jogo.aplicar((e) => (r = colocarQuadro(e, fase, regras, modulos, { x, y, z })).estado);
      return r.erro ?? 'ok';
    },
    removerQuadro: () => jogo.aplicar(removerQuadroLivre),
    lanterna: (v) => alternarLanterna(v ?? !livre3d.lanterna),
    posicionar: (x, z, yaw = 0, pitch = 0) => cena.posicionar(x, z, yaw, pitch),
    forcarMira: (v = true) => (interacao.ui.forcarMira = v),
    alvo: () => interacao.alvo,
    clicar: () => interacao.primaria(),
    abrir: () => interacao.abrir(),
    remover: () => interacao.remover(),
    desfazer: () => interacao.desfazer(),
    ferramenta: (n) => interacao.escolher(n),
    item: (id, slot) => interacao.definirItem(id, slot),
    barra: () => ({ barra: [...interacao.ui.barra], slot: interacao.ui.slot }),
    vista: (v) => {
      if (jogo.estado.vista !== v) alternarPlanta();
    },
    // Construir por codigo (posicoes em cm; lugares 'quadro' | 'cx-<pontoId>'; nos do conduite 'QD' | 'cx-...').
    colocar: (chave, x, y, z) => jogo.aplicar((e) => colocarPonto(e, fase, chave, { x, y, z }).estado),
    componente: (c) => jogo.aplicar((e) => colocarComponente(e, c).estado),
    conduite: (de, passagens, ate, diametroMm = 25) => jogo.aplicar(tracarEletrodutoLivre, fase, de, passagens, ate, diametroMm),
    fio: (secaoMm2, cor, de, ate) => {
      let r = null;
      jogo.aplicar((e) => (r = passarFio(e, fase, regras, { secaoMm2, cor }, de, ate)).estado);
      return r.erro ?? r.fioId;
    },
    removerPonto: (id) => jogo.aplicar(removerPontoLivre, id),
    removerFio: (id) => jogo.aplicar(removerFio, id),
    // Rodada 21: emenda na caixa e decape por codigo (e2e da bancada).
    emenda: (cx, tipo = 'conector', vias = 5) => jogo.aplicar(montagem.colocarEmenda, cx, tipo, vias),
    decapar: (ponta, mm = 11) => jogo.aplicar(montagem.decapar, fase, ponta, mm),
    ligarPonta: (ponta, borne, mm = 11) => {
      jogo.aplicar(montagem.decapar, fase, ponta, mm);
      jogo.aplicar(montagem.ligar, fase, ponta, borne);
      jogo.aplicar(montagem.apertar, borne);
    },
    // Rodada 16: pecas avulsas do quadro e rabicho por codigo (o quadro e todo manual).
    barramento: (tipo, furos, x, y) => {
      let r = null;
      jogo.aplicar((e) => (r = colocarBarramento(e, { tipo, furos }, { x, y })).estado);
      return r.erro ?? r.barramentoId;
    },
    // Rodada 32: trilho a mais e conector no fundo do quadro (pos em mm no referencial do quadro).
    trilho: (curto, x, y) => {
      let r = null;
      jogo.aplicar((e) => (r = colocarTrilho(e, { curto }, { x, y })).estado);
      return r.erro ?? r.trilhoId;
    },
    conectorQuadro: (vias, x, y) => {
      let r = null;
      jogo.aplicar((e) => (r = colocarConectorNoQuadro(e, vias, { x, y })).estado);
      return r.erro ?? r.emendaId;
    },
    pente: (fases, polos, posicao) => {
      let r = null;
      jogo.aplicar((e) => (r = colocarPente(e, { fases, polos }, posicao)).estado);
      return r.erro ?? r.penteId;
    },
    rabicho: (secaoMm2, cor, onde, de, ate) => {
      let r = null;
      jogo.aplicar((e) => (r = criarRabicho(e, fase, regras, { secaoMm2, cor }, onde)).estado);
      if (r.erro) return r.erro;
      for (const [n, b] of [[1, de], [2, ate]]) if (b) {
        const ponta = `${r.fioId}@${onde}#${n}`;
        jogo.aplicar(montagem.decapar, fase, ponta, 11);
        jogo.aplicar(montagem.ligar, fase, ponta, b);
        jogo.aplicar(montagem.apertar, b);
      }
      return r.fioId;
    },
    acionar: (id) => jogo.aplicar(alternarComponente, id),
    // Rodada 17: fornecimento ('bi127' | 'mono127' | 'mono220'); sem argumento devolve o atual. escolhaFornecimento: a tela.
    fornecimento: (tipo) => (tipo ? (jogo.aplicar(definirFornecimento, tipo), fornecimentoDe(jogo.estado)) : fornecimentoDe(jogo.estado)),
    escolhaFornecimento: { aberta: () => escolhaForn.aberto, abrir: (troca = false) => escolhaForn.abrir({ troca, atual: fornecimentoDe(jogo.estado) }) },
    interruptor: (pontoId) => jogo.aplicar(alternarInterruptorLivre, pontoId),
    aparelho: (pontoId) => jogo.aplicar(alternarAparelho, pontoId),
    // Rodada 23: menu da tomada e plugar por codigo (chaves de src/jogo/aparelhos.js: 'p3', 'p3#2', 'p3/1').
    aparelhos: { aberto: () => aparelhos.aberto, abrir: (pontoId, chave) => aparelhos.abrir(pontoId, chave), fechar: () => aparelhos.fechar(), plugar: (chave, id) => { let r = null; jogo.aplicar((e) => (r = plugarAparelho(e, chave, id, regras)).estado); return r.erro ?? 'ok'; }, tirar: (chave) => jogo.aplicar(tirarAparelho, chave), ligar: (chave, v) => jogo.aplicar(ligarAparelho, chave, v) },
    padrao: () => jogo.aplicar(alternarComponente, PADRAO_LIVRE),
    energia: () => energiaLivre(jogo.estado, fase, regras),
    circuitos: () => circuitosLivres(jogo.estado, fase, regras),
    inspecao: () => inspecionarLivre(jogo.estado, fase, regras),
    abrirInspecao,
    danos: { lista: () => jogo.estado.livre?.danos ?? {}, prejuizo: () => jogo.estado.livre?.prejuizo ?? null, info: () => danos.info(), eventos: (evs) => ouvintesFisica.forEach((fn) => fn(evs, jogo.estado)) },
    choque: { apagado: () => choqueUi.apagado, ocupado: () => choqueUi.ocupado, texto: () => choqueUi.texto(), levantar: () => choqueUi.levantar() },
    orcamento: () => orcamentoLivre(jogo.estado, fase, regras),
    montagem: { fios: (onde) => (onde ? montagem.fiosEm(jogo.estado, fase, onde) : montagem.fiosDaObra(jogo.estado, fase)), estado: () => jogo.estado.montagem, bornesDaCaixa: (cx) => montagem.bornesDaCaixa(jogo.estado, cx), bornesDoQuadro: () => montagem.bornesDoQuadro(jogo.estado) },
    montagemClose: { entrar: (o) => montagemClose.entrar(o), bancada: () => montagemClose.bancada(), focarEmenda: (id) => montagemClose.focarEmenda(id), sairDoFoco: () => montagemClose.sairDoFoco(), filtrar: (id) => montagemClose.filtrar(id), sair: () => montagemClose.sair(), ferramenta: (id) => montagemClose.ferramenta(id), estado: () => montagemClose.estadoDebug(), info: () => cena.montagem3d?.info(),
      medirEm: (alvoId) => montagemClose.medirEm(alvoId), leitura: () => montagemClose.leitura(), lupa: () => montagemClose.lupa(), rabicho: (a, v) => montagemClose.rabicho(a, v), seta: () => montagemClose.seta(), zoom: (id) => montagemClose.zoom(id) },
    // Medicao (rodada 15): visor (texto), modo do multimetro e a leitura no mundo.
    medicao: { texto: () => medicaoUi.texto(), visivel: () => medicaoUi.visivel, modo: (m) => (m ? medicaoUi.definirModo(m) : medicaoUi.modo), mundo: () => interacao.medicaoMundo() },
    info: () => ({ ...cena.infoDebug(), comodo: cena.comodoAtual(), livre3d: livre3d.info() }),
    close: Object.assign(Object.create(cena.close), { estado: () => cena.close.estado(), sair: (o) => cena.close.sair(o) }),
    /** Posicao (cm, mundo) da alavanca de um componente do quadro ('Q1'...) ou da caixa do padrao ('PADRAO'). */
    posAcionavel: (id) => {
      if (id === PADRAO_LIVRE) return livre3d.info().padrao?.pos ?? null;
      const q = cena.montagem3d?.estacao('quadro');
      const peca = q?.componentes.get(id)?.peca;
      if (!peca) return null;
      peca.updateMatrixWorld(true);
      const alavanca = peca.userData.partes?.alavanca ?? peca;
      const v = alavanca.getWorldPosition(alavanca.position.clone());
      return { x: v.x * 100, y: v.y * 100, z: v.z * 100 };
    },
    // Etiquetas (rodada 11): item = { tipo: 'fio'|'caixa'|'modulo'|'componente'|'eletroduto'|'quadro', id }.
    etiquetar: (item, texto) => jogo.aplicar(etiquetarItem, item, texto),
    etiqueta: (item) => etiquetaDe(jogo.estado, item),
    editorEtiqueta: { aberto: () => editorEtiqueta.aberto, escrever: (t) => editorEtiqueta.escrever(t), fechar: () => editorEtiqueta.fechar(), texto: () => editorEtiqueta.texto },
    dica: () => interacao.vm()?.dica ?? '',
    itemMirado: () => interacao.itemMirado(),
    rota: (id) => {
      const e = jogo.estado.instalacao.eletrodutos.find((k) => k.id === id);
      return e ? { caminho: e.caminho, curvas: curvasDe(e.caminho), comprimentoM: comprimentoM(e) } : null;
    },
    /** Posicao (cm, mundo) da ponta de fio ('F1@quadro') desenhada: a anilha, se tiver, ou um pouco antes do cobre. */
    posPonta: (id) => cena.montagem3d?.posPonta?.(id) ?? null,
    salvarAgora,
    // Rodada 22: tutorial (estado do passo, progresso, pular, dica, mostrar onde...) e portas.
    get tutorial() {
      return tut?.sim ?? null;
    },
    // Rodada 22: portas (info: id, aberta, angulo; alternar como a Mao; mirada: a folha no centro da tela).
    portas: { info: () => cena.portas?.info() ?? [], alternar: (id) => cena.portas?.alternar(id) ?? null, mirada: () => interacao.porta },
    toque: () => !!toque,
    toqueEstado: () => toque?.estadoDebug() ?? null,
    som: { tocar: (n, o) => som.tocar(n, o), mudo: (v) => (v === undefined ? som.mudo : (som.mudo = v)) },
    /**
     * Rodada 19: controles que o jogador ve agora (botoes e o joystick do #hud, dentro da tela e nao escondidos por
     * rolagem). Mede a "poluicao" da tela no mundo e no close (meta no celular: mundo <= 5, close <= 8 sem o "Mais").
     */
    controlesVisiveis: () => {
      const vis = (el) => {
        if (el.closest('[hidden]')) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
          if (e !== el && /(hidden|auto|scroll|clip)/.test(s.overflow + s.overflowX + s.overflowY)) {
            const p = e.getBoundingClientRect();
            if (cx < p.left || cx > p.right || cy < p.top || cy > p.bottom) return false;
          }
        }
        return true;
      };
      return [...raizHud.querySelectorAll('button, .toque-joystick')].filter(vis).map((x) => (x.getAttribute('aria-label') || x.textContent || x.className).trim().replace(/\s+/g, ' ').slice(0, 24));
    },
    /** HUD visivel: elementos de primeiro nivel do #hud que aparecem na tela (para o e2e contar). */
    hudVisivel: () => [...raizHud.children].filter((el) => {
      if (el.hidden || el.closest('[hidden]')) return false;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
    }).map((el) => el.className || el.tagName),
  };

  return {
    jogo, cena, interacao, fase, iniciar, destruir, salvarAgora, sim,
    get iniciado() {
      return iniciado;
    },
  };
}
