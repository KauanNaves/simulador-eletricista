// Controlador do close da montagem (etapas 7 e 8). Liga os eventos do close (src/cena/close.js), as funcoes puras
// de src/jogo/montagem.js (fonte da verdade: estado.montagem), a cena derivada (src/cena/montagem3d.js) e a UI
// (src/ui/closeUi.js). Sem three.js aqui: o 3D devolve os alvos ja projetados na tela e a escolha/acao saem de
// src/ui/closeLogica.js (testada no Vitest).
//
// Gestos (mouse e toque iguais): toque curto = acao da ferramenta (selecionar ponta, ligar no borne, desligar fio,
// etiquetar); segurar com o Desencapador na ponta = decapa (mm ao vivo, soltar fixa); segurar com a Chave no
// parafuso = aperta (catraca, 0,6 s); arrastar a ponta com a Mao ate o borne = liga; arrastar um item do inventario
// (ou um componente encaixado) ate o trilho = encaixa (fora do trilho = tira). Arrastar no vazio orbita; pinca da zoom.
import { reporDanos, marcaDeTrocas, alvosDoItem, nomeDaPeca, textoDano, danoDe, borneQueimado } from './jogo/danos.js';
import {
  colocarModulo, removerModulo, fixarModulo, soltarModulo, encaixarEspelho, decapar, ligar, desligar, apertar, encaixarComponente,
  removerComponente, etiquetar, fecharTampa, abrirTampa, montagemDe, QUADRO, colocarEmenda, removerEmenda, torcerEmenda, passarFita,
  moverComponente, organizarTrilho, colocarCega, removerCega, pentesSemEncaixe, puxarParaFora, guardarNaCaixa,
} from './jogo/montagem.js';
import { CFG_BANCADA, chipsDaCaixa, acaoDoChip, filtrosDaCaixa, esmaecidos, contadorEmenda } from './jogo/bancada.js';
import {
  FERRAMENTAS, TEMPO_APERTO_S, TOQUE_MAX_S, DECAPE_MAX_MM, RAIO_MOUSE_PX, RAIO_DEDO_PX, inventarioModulos, inventarioQuadro, CATEGORIAS_CAIXA, categoriaDoModulo,
  descreverCaixa, descreverQuadro, escolherAlvo, acaoDoToque, gestoDoPressionar, mmDoDecape, avaliarDecape, encaixeNoTrilho,
  ocupacaoTrilho, dicaCaixa, dicaQuadro, empilhar, areaLivre, tituloDoLugar, botoesDoLugar, motivoNaoFixar, opcoesEtiqueta,
  nomeComponente, nomeFuncao, inventarioEmendas, botoesRabicho, centrosPara, CATEGORIAS_QUADRO_LIVRE, sugestaoRabicho, acaoPrincipal,
} from './ui/closeLogica.js';
import { criarCloseUi } from './ui/closeUi.js';
import { bornePrevisto, setaNaBorda } from './cena/zoomLogica.js';
import { etiquetaDe, etiquetarItem, dicaComEtiqueta, nomeItem, sugestoesEtiqueta, contextoEtiqueta, dicaEmenda } from './jogo/etiquetas.js';
import { fiosDaObra } from './jogo/montagem.js';
import { criarRabicho, removerFio, resolverLivre, colocarBarramento, removerBarramento, colocarPente, removerPente, validarBarramento, moverBarramento, moverPente,
  colocarCanaleta, removerCanaleta, pentearFios, colocarTrilho, moverTrilho, removerTrilho, validarTrilho, trilhoEm, colocarConectorNoQuadro, moverConectorNoQuadro, validarConectorNoQuadro } from './jogo/livre.js';
import { alimentacaoDoQuadro } from './jogo/alimentacao.js';
import { medirTensao, medirContinuidade, medirCorrente, detectar, noDaPonta, fioDaPontaId, opcoesMedicao } from './jogo/medicao.js';
import { etiquetasRecentes } from './ui/etiquetaUi.js';

const GIZMO = { mao: 'mao', desencapador: 'desencapador', chave: 'chave', etiqueta: 'mao' };
const LETRA_FUNCAO = { fase: 'F', neutro: 'N', retorno: 'R', terra: '⏚' };
const LIMIAR_ARRASTO_PX = 8;
// Rodada 15: ferramentas de medicao no close (so no Livre). A mao continua como gizmo; o toque mede em vez de agir.
const MEDICAO = new Set(['multimetro', 'detector']);
// Rodada 19: ultima escolha do seletor do rabicho (conveniencia do jogador neste aparelho; sem storage, o padrao).
const CHAVE_RABICHO = 'simulador-eletricista:rabicho';
function lerRabicho() {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE_RABICHO) ?? 'null');
    return r && Number.isFinite(r.secaoMm2) && typeof r.cor === 'string' ? r : null;
  } catch {
    return null;
  }
}
function gravarRabicho(r) {
  try {
    localStorage.setItem(CHAVE_RABICHO, JSON.stringify(r));
  } catch {
    /* sem storage */
  }
}
const ehToque = () => typeof document !== 'undefined' && document.documentElement.classList.contains('toque');

/** jogo, cena (criarCena), fase, regras, raiz (#hud), som, aoMudar() (pede redesenho do 3D pela interacao). */
export function criarMontagemClose({ jogo, cena, fase, regras, raiz, som, aoMudar = () => {}, etiquetas = null, faseAgora = () => fase, fioDaBarra = () => null, medicao = null, ajuda = null, danos = null }) {
  const close = cena.close;
  const m3d = cena.montagem3d;
  const ui = {
    onde: null,
    ferramenta: 'mao',
    selecionado: null,
    gesto: null, // { tipo, alvo, x0, y0, t0, tPerf, movido, ... }
    arrastoInv: null, // { item, pointerId, x0, y0, movido, posicao }
    armado: null, // item do inventario tocado (sem arrastar): o proximo toque no trilho encaixa
    historico: [],
    categoria: 'disjuntor',
    categoriaCaixa: 'tomadas', // rodada 27: aba da lista de modulos da caixa (Livre)
    polos: 1,
    curva: 'C',
    etiquetando: null,
    mensagem: null,
    mensagemAte: 0,
    toque: false,
    medicao: null, // 'multimetro' | 'detector' | null
    sondas: [], // [{ alvoId, no, fio, rotulo }]: ponta vermelha e preta (multimetro), ou o ponto do detector/alicate
    medidaChave: null, // ultima medicao que tocou bip / faisca (nao repete a cada quadro)
    penteFases: 1, // rodada 16: pente do inventario (1 ou 2 fases, 2 a 12 polos)
    pentePolos: 4,
    // Rodada 19: seletor do rabicho ({ aberto, secaoMm2, cor, comprimentoCm, origem }), a ultima escolha e a lupa.
    rabicho: { aberto: false, secaoMm2: 1.5, cor: 'preto', comprimentoCm: regras.livre?.rabicho?.comprimentoPadraoCm ?? 20, origem: 'padrao' },
    ultimaRabicho: lerRabicho(),
    ultimaMudanca: -Infinity,
    lupa: null,
    // Rodada 21 (bancada): conector em foco (id da emenda) e o filtro ('todos' | 'e:<etiqueta>' | 'c:<cor>').
    focoEmenda: null,
    filtro: 'todos',
  };
  const ORG = regras.livre?.organizar ?? { lupa: { zoom: 2.5, diametroPx: 124, acimaDoDedoPx: 96, distanciaBornePx: 60 }, zoomBorne: { acimaDeFrac: 0.8, fator: 0.72 }, rabicho: { bitolasMm2: [1.5, 2.5, 4, 6, 10], passoCm: 5 } };
  const CORES = regras.livre?.cores ?? ['preto', 'vermelho', 'azul-claro', 'verde-amarelo', 'branco'];
  if (ui.ultimaRabicho?.comprimentoCm) ui.rabicho.comprimentoCm = ui.ultimaRabicho.comprimentoCm;
  close.configurarToqueDuplo?.({ ms: ORG.toqueDuploMs, fator: ORG.toqueDuploFator });
  // Rodada 20: zoom para mexer nos equipamentos (limites, foco no item, botoes, inercia).
  const ZOOM = regras.livre?.zoom ?? {};
  close.configurarZoom?.(ZOOM);
  /** Tocar/clicar numa peca, borne ou conector enquadra a regiao dele (so se a camera estiver longe ou ele na borda). */
  // Ponta/fio nao: pegar a ponta e para ver os destinos (o foco nela esconderia os bornes; a seta ajuda no resto).
  const TIPO_FOCO = { borne: 'borne', parafuso: 'borne', alavanca: 'emenda', emenda: 'emenda', componente: 'componente', barramento: 'componente', pente: 'componente', trilho: 'componente' };
  function focarNoAlvo(alvo0, x, y) {
    // Sem fio na mao o borne nao e alvo de acao, mas o toque perto dele enquadra o borne (ver de perto antes de pegar a ponta).
    const borne = ['ponta', 'fio', 'parafuso', 'alavanca', 'borne'].includes(alvo0?.tipo) ? null : m3d.naTela(ui.onde).filter((c) => c.tipo === 'borne' && Math.hypot(c.x - x, c.y - y) <= raioPx()).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    const alvo = borne ?? alvo0;
    const tipo = alvo && TIPO_FOCO[alvo.tipo];
    if (!tipo || !close.focar) return false;
    return close.focar(x, y, { tipo });
  }
  function zoomBotao(id) {
    if (id === 'tudo') close.verTudo?.();
    else close.passoZoom?.(id === 'mais' ? close.passoBotao ?? 0.7 : 1 / (close.passoBotao ?? 0.7));
  }
  const opcMed = opcoesMedicao(regras);
  const estado = () => jogo.estado;
  const raioPx = () => (ui.toque ? RAIO_DEDO_PX : RAIO_MOUSE_PX);
  const desc = () => (ui.onde === QUADRO ? descreverQuadro(estado(), fase) : descreverCaixa(estado(), fase, ui.onde));

  function avisar(texto, ms = 2200) {
    ui.mensagem = texto;
    ui.mensagemAte = performance.now() + ms;
  }

  /** Aplica uma funcao pura da montagem guardando o estado anterior para desfazer. Devolve se mudou. */
  function aplicar(fn, ...args) {
    const e0 = estado();
    // Rabicho (rodada 13): os fios do Livre tambem voltam no desfazer do close.
    const antes = { trocas: marcaDeTrocas(e0), montagem: e0.montagem, etiquetas: e0.etiquetas, ...(e0.livre ? { fios: e0.livre.fios } : {}) };
    jogo.aplicar(fn, ...args);
    if (estado() === e0) return false;
    ui.historico = empilhar(ui.historico, antes);
    ui.ultimaMudanca = performance.now();
    return true;
  }
  function desfazer() {
    const m = ui.historico[ui.historico.length - 1];
    if (!m) return avisar('Nada para desfazer.', 1200);
    ui.historico = ui.historico.slice(0, -1);
    jogo.aplicar((e) => {
      const volta = { ...e, montagem: m.montagem, ...(m.etiquetas !== undefined || e.etiquetas !== undefined ? { etiquetas: m.etiquetas ?? {} } : {}), ...(m.fios && e.livre ? { livre: { ...e.livre, fios: m.fios } } : {}) };
      return e.livre ? reporDanos(volta, e, m.trocas) : volta; // rodada 23: o que queimou nao volta bom
    });
    selecionar(null);
    som.tocar('encaixe');
  }

  function ferramenta(id) {
    if (id === 'medidor') {
      // Rodada 19: o botao do medidor na coluna alterna multimetro -> detector -> Mao.
      if (!ui.medicao) return ferramenta('multimetro');
      if (ui.medicao === 'multimetro') return ferramenta('detector');
      return ferramenta('mao');
    }
    if (MEDICAO.has(id)) {
      if (estado().modo !== 'livre' || !medicao) return;
      ui.medicao = id;
      ui.sondas = [];
      ui.medidaChave = null;
      selecionar(null);
      if (close.ativo) close.ferramenta('mao');
      return;
    }
    if (!FERRAMENTAS.some((f) => f.id === id)) return;
    ui.medicao = null; // trocar de ferramenta guarda o multimetro (o visor some)
    ui.ferramenta = id;
    if (close.ativo) close.ferramenta(GIZMO[id]);
  }
  function selecionar(fio) {
    ui.selecionado = fio;
    m3d.selecionar(fio);
  }

  // ---------- entrar / sair ----------
  const tela = criarCloseUi(raiz, {
    aoFerramenta: ferramenta,
    aoItemPressionar: itemPressionado,
    aoBotao: botao,
    aoVoltar: () => (ui.focoEmenda ? sairDoFoco() : sair()),
    aoSairFoco: () => sairDoFoco(),
    aoChip: (fio) => tocarChip(fio),
    aoFiltro: (id) => {
      ui.filtro = id;
    },
    aoDesfazer: desfazer,
    aoCategoria: (c) => (ui.onde === QUADRO ? (ui.categoria = c) : (ui.categoriaCaixa = c)),
    aoPolos: (n) => (ui.polos = n),
    aoCurva: (c) => (ui.curva = c),
    aoOpcao: (id) => {
      // Rodada 16: opcoes do pente (fases e corte em polos).
      if (id === 'pente-1' || id === 'pente-2') ui.penteFases = Number(id.slice(-1));
      else if (id === 'pente-menos') ui.pentePolos = Math.max(2, ui.pentePolos - 1);
      else if (id === 'pente-mais') ui.pentePolos = Math.min(12, ui.pentePolos + 1);
      if (ui.armado?.pente) ui.armado = itensDoInventario()[0];
    },
    aoEtiqueta: (id) => {
      if (ui.etiquetando) {
        aplicar(etiquetar, ui.etiquetando, id);
        som.tocar('encaixe');
      }
      ui.etiquetando = null;
      tela.fecharEtiquetas();
    },
    aoFecharEtiqueta: () => {
      ui.etiquetando = null;
      tela.fecharEtiquetas();
    },
    aoRabicho: (acao, valor) => seletorRabicho(acao, valor),
    aoZoom: (id) => zoomBotao(id),
  });

  // ---------- rodada 19: seletor do rabicho (bitola, cor e comprimento; sugestao pela ponta na mao) ----------
  function seletorRabicho(acao, valor) {
    const R = regras.livre.rabicho;
    const r = ui.rabicho;
    if (acao === 'abrir') {
      const s = sugestaoRabicho(desc(), { selecionado: ui.selecionado, ultima: ui.ultimaRabicho, fioDaBarra: fioDaBarra(), bitolas: ORG.rabicho.bitolasMm2, cores: CORES });
      ui.rabicho = { ...r, aberto: true, secaoMm2: s.secaoMm2, cor: s.cor, origem: s.origem, fioId: s.fioId ?? null };
    } else if (acao === 'fechar') ui.rabicho = { ...r, aberto: false };
    else if (acao === 'bitola' && ORG.rabicho.bitolasMm2.includes(Number(valor))) ui.rabicho = { ...r, secaoMm2: Number(valor), origem: 'escolha' };
    else if (acao === 'cor' && CORES.includes(valor)) ui.rabicho = { ...r, cor: valor, origem: 'escolha' };
    else if (acao === 'menos') ui.rabicho = { ...r, comprimentoCm: Math.max(R.comprimentoMinCm, r.comprimentoCm - ORG.rabicho.passoCm) };
    else if (acao === 'mais') ui.rabicho = { ...r, comprimentoCm: Math.min(R.comprimentoMaxCm, r.comprimentoCm + ORG.rabicho.passoCm) };
    else if (acao === 'criar') criarRabichoEscolhido();
  }
  function criarRabichoEscolhido() {
    const { secaoMm2, cor, comprimentoCm } = ui.rabicho;
    let r = null;
    if (aplicar((e) => (r = criarRabicho(e, fase, regras, { secaoMm2, cor }, ui.onde, comprimentoCm)).estado)) {
      ui.ultimaRabicho = { secaoMm2, cor, comprimentoCm };
      gravarRabicho(ui.ultimaRabicho);
      ui.rabicho = { ...ui.rabicho, aberto: false };
      som.tocar('encaixe');
      selecionar(null);
      ferramenta('desencapador');
      avisar(`Rabicho ${r.fioId} (${String(secaoMm2).replace('.', ',')} mm² ${cor}, ${comprimentoCm} cm): descasque as duas pontas e ligue (conector, borne do módulo ou do bocal).`, 3200);
    } else if (r?.erro) avisar(r.erro, 2400);
  }
  const vmRabicho = () => (ui.rabicho.aberto ? {
    secaoMm2: ui.rabicho.secaoMm2, cor: ui.rabicho.cor, comprimentoCm: ui.rabicho.comprimentoCm, bitolas: ORG.rabicho.bitolasMm2, cores: CORES,
    nota: ui.rabicho.origem === 'ponta' ? `sugestão: igual ao fio ${ui.rabicho.fioId}` : ui.rabicho.origem === 'ultima' ? 'a última escolha' : '',
    preco: Math.round((regras.precos.fioPorM[ui.rabicho.secaoMm2] ?? 0) * ui.rabicho.comprimentoCm) / 100,
  } : null);

  /** Avisa o pente que ficou sem disjuntor embaixo num polo (rodada 19: mover nao tira o pente). */
  function avisarPente(antes) {
    const perdas = pentesSemEncaixe(antes, estado());
    if (!perdas.length) return false;
    avisar(perdas.map((p) => `Pente ${p.penteId}: o polo ${p.polos.join(', ')} ficou sem disjuntor embaixo (sem encaixe).`).join(' '), 3400);
    return true;
  }

  /** Entra no close de uma caixa ('cx-<pontoId>') ou do quadro ('quadro'). */
  function entrar(onde) {
    if (close.ativo || close.emTransicao) return false;
    ui.onde = onde;
    ui.selecionado = null;
    ui.gesto = null;
    ui.medicao = null;
    ui.sondas = [];
    ui.armado = null;
    ui.historico = [];
    ui.rabicho = { ...ui.rabicho, aberto: false };
    ui.lupa = null;
    ui.focoEmenda = null;
    ui.filtro = 'todos';
    if (onde !== QUADRO) {
      const cx = montagemDe(estado()).caixas[onde];
      const octogonal = ['octogonal', '20x20'].includes(estado().instalacao.caixas.find((k) => k.id === onde)?.tipo);
      ui.categoriaCaixa = cx?.modulo ? categoriaDoModulo(cx.modulo) : octogonal || cx?.emendas?.length ? 'emendas' : 'tomadas';
    }
    m3d.orientarBancada?.(onde); // rodada 21: a bancada fica de pe na tela (no teto, "cima" e a frente do jogador)
    aoMudar();
    let enq = m3d.enquadramento(onde);
    if (!enq) {
      ui.onde = null;
      return false;
    }
    tela.mostrar(true);
    renderUi(true);
    const alt = tela.alturas();
    const { topo, base } = alt;
    const area = areaLivre(innerHeight, topo, base);
    // Rodada 21: a bancada se arruma na area util da tela (sem as barras e a coluna de ferramentas).
    m3d.definirAreaBancada?.(areaBancada(alt));
    enq = m3d.enquadramento(onde) ?? enq;
    close.entrar({ centro: enq.centro, normal: enq.normal }, { raioCm: enq.raioCm, alturaUtilFrac: area.alturaFrac, subirFrac: area.subirFrac, ferramenta: GIZMO[ui.ferramenta],
      ...(enq.bancada ? { distanciaM: enq.distanciaM, panMaxM: enq.panMaxM } : {}) });
    close.definirAlvos([m3d.grupo, cena.cena3d.getObjectByName('obra')].filter(Boolean));
    return true;
  }
  function sair() {
    if (close.ativo) close.sair();
  }

  // ---------- rodada 21: bancada da caixa (puxar para fora, foco num conector, chips, filtro) ----------
  /** Area util da tela (px) para arrumar a bancada: sem as barras de cima/baixo e as colunas laterais. */
  function areaBancada(alt = tela.alturas()) {
    const esq = alt.esquerda ?? 0, dir = alt.direita ?? 0;
    return { larguraPx: Math.round(Math.max(240, innerWidth - esq - dir - 12)), alturaPx: Math.round(Math.max(140, innerHeight - alt.topo - alt.base - 6)), dxPx: Math.round((esq - dir) / 2) };
  }
  const naBancada = () => ui.onde && ui.onde !== QUADRO && !!desc().bancada;
  /** Isola o conector: os outros esmaecem, a camera enquadra ele (a esquerda do painel de chips). */
  function focarEmenda(id) {
    const c = m3d.centroEmenda?.(ui.onde, id);
    if (!c) return;
    ui.focoEmenda = id;
    renderUi(true);
    const alt = tela.alturas();
    const painel = tela.larguraFoco?.() ?? 260;
    const W = Math.max(160, innerWidth - (alt.esquerda ?? 0) - painel - 24);
    const H = Math.max(120, innerHeight - alt.topo - alt.base - 16);
    const pxPorCm = Math.min(CFG_BANCADA.focoMaxPxPorCm ?? 65, (W * 0.8) / c.largura, (H * 0.75) / (c.altura + 1.2));
    const r = cena.renderer?.domElement?.getBoundingClientRect?.() ?? { height: innerHeight };
    const distM = r.height / (2 * Math.tan(((cena.camera?.fov ?? close.camera?.fov ?? 60) * Math.PI) / 360) * pxPorCm * 100);
    const cx = (alt.esquerda ?? 0) + 12 + W / 2, cy = alt.topo + 8 + H / 2;
    close.focarPonto?.(c.centro, { distM, dxPx: innerWidth / 2 - cx, dyPx: innerHeight / 2 - cy });
  }
  /** Toque curto num conector da bancada (Mao/Chave): foco nele. Devolve se tratou o toque. */
  function focoNaBancada(alvo) {
    if (alvo?.tipo !== 'emenda' || !alvo.bancada || ui.ferramenta === 'etiqueta' || ui.medicao) return false;
    const id = alvo.id.split('/').pop();
    if (id !== ui.focoEmenda) focarEmenda(id);
    mostrarDicaItem({ tipo: 'emenda', id: alvo.id }, 2400);
    return true;
  }
  function sairDoFoco() {
    if (!ui.focoEmenda) return false;
    ui.focoEmenda = null;
    close.verTudo?.();
    return true;
  }
  function tocarChip(fio) {
    if (!ui.focoEmenda) return;
    const a = acaoDoChip(desc(), ui.focoEmenda, fio);
    if (a.tipo === 'ligar') return void ligarNoBorne(a.fio, a.borne);
    if (a.tipo === 'descascar') {
      selecionar(a.fio);
      som.tocar('encaixe');
    }
    avisar(a.texto, 2400);
  }
  /** A caixa entrou ou saiu da bancada (botao, automatico ou desfazer): enquadra de novo (o close continua). */
  let bancadaDesenhada = null;
  function reenquadrar() {
    const alt = tela.alturas();
    m3d.definirAreaBancada?.(areaBancada(alt));
    const enq = m3d.enquadramento(ui.onde);
    if (!enq || close.emTransicao) return false;
    const area = areaLivre(innerHeight, alt.topo, alt.base);
    close.entrar({ centro: enq.centro, normal: enq.normal }, { raioCm: enq.raioCm, alturaUtilFrac: area.alturaFrac, subirFrac: area.subirFrac, duracao: 0.35,
      ...(enq.bancada ? { distanciaM: enq.distanciaM, panMaxM: enq.panMaxM } : {}) });
    return true;
  }
  let chaveEsmaecer = '';
  function atualizarEsmaecer(d) {
    const ativa = ui.onde !== QUADRO && !!d.bancada;
    if (!ativa && (ui.focoEmenda || ui.filtro !== 'todos')) {
      ui.focoEmenda = null;
      ui.filtro = 'todos';
    }
    if (ui.focoEmenda && !(d.emendas ?? []).some((e) => e.id === ui.focoEmenda)) ui.focoEmenda = null;
    const k = ativa ? `${ui.onde}|${ui.focoEmenda}|${ui.filtro}|${d.fios.map((f) => `${f.id}>${f.borne}`).join()}|${(d.emendas ?? []).map((e) => e.id + e.etiqueta).join()}` : `${ui.onde}|-`;
    if (k === chaveEsmaecer) return;
    chaveEsmaecer = k;
    if (!ativa) return void m3d.esmaecerBancada?.(ui.onde, null);
    const e = esmaecidos(d, { foco: ui.focoEmenda, filtro: ui.filtro });
    m3d.esmaecerBancada?.(ui.onde, { ...e, modulo: !!ui.focoEmenda });
    ui.esmaecidos = e;
  }
  function vmBancada(d) {
    if (ui.onde === QUADRO || !d.bancada) return null;
    const em = ui.focoEmenda && d.emendas.find((e) => e.id === ui.focoEmenda);
    const nome = em ? (em.tipo === 'conector' ? `Conector ${em.vias} vias` : 'Emenda torcida') : '';
    return {
      foco: em ? { titulo: `${nome}${em.etiqueta ? ` · ${em.etiqueta}` : ''}`, sub: `${contadorEmenda(em)} vias ocupadas`, chips: chipsDaCaixa(d) } : null,
      filtros: filtrosDaCaixa(d).map((o) => ({ ...o, ativo: o.id === ui.filtro })),
    };
  }
  close.ao('saiu', () => {
    if (!ui.onde) return;
    m3d.esmaecerBancada?.(ui.onde, null);
    chaveEsmaecer = '';
    bancadaDesenhada = null;
    ui.focoEmenda = null;
    ui.filtro = 'todos';
    cancelarGesto();
    ui.armado = null;
    m3d.fantasmaPeca?.(null);
    ui.onde = null;
    ui.selecionado = null;
    ui.medicao = null;
    ui.sondas = [];
    medicao?.render(null);
    m3d.selecionar(null);
    tela.mostrar(false);
    aoMudar();
  });

  // ---------- acoes ----------
  function executar(acao) {
    if (!acao) return;
    if (acao.fio && ['selecionar', 'ligar', 'desligar'].includes(acao.tipo)) danos?.choqueNaPonta(acao.fio); // rodada 23
    if (acao.tipo === 'selecionar') {
      selecionar(acao.fio);
      som.tocar('encaixe');
      if (acao.aviso) avisar(acao.aviso, 1600);
    } else if (acao.tipo === 'deselecionar') selecionar(null);
    else if (acao.tipo === 'ligar') ligarNoBorne(acao.fio, acao.borne);
    else if (acao.tipo === 'alavanca') {
      if (acao.fechada) return avisar('Alavanca fechada ✓', 1200);
      if (aplicar(apertar, acao.borne)) {
        som.tocar('estalo');
        avisar('Clique! Alavanca fechada.', 1300);
      }
    } else if (acao.tipo === 'dicaEmenda') mostrarDicaItem({ tipo: 'emenda', id: acao.id }, 2400); else if (acao.tipo === 'desligar') {
      if (aplicar(desligar, acao.fio)) {
        som.tocar('encaixe');
        selecionar(acao.fio);
      }
    } else if (acao.tipo === 'etiquetar') {
      if (!etiquetas) {
        ui.etiquetando = acao.componenteId;
        return void tela.abrirEtiquetas(opcoesEtiqueta(estado()), montagemDe(estado()).quadro.etiquetas[acao.componenteId] ?? null);
      }
      abrirEtiqueta(acao.alvo ?? { tipo: 'componente', id: acao.componenteId });
    } else if (acao.tipo === 'aviso') avisar(acao.texto);
  }

  /** Liga a ponta no borne ou na via da emenda (rodada 12: conector cheio / emenda torcida recusam). */
  function motivoNaoLigar(borne, fio) {
    const d = desc();
    const b = d.bornes.find((k) => k.id === borne);
    if (!b) return null;
    if (b.papel !== 'emenda') return b.cheio && !b.fios.includes(fio) ? (b.pente ? 'Esse borne já tem o pente e 1 fio: o máximo são 2 condutores por borne.' : b.capacidade === 1 ? 'Esse ponto já tem fio: é um fio por ponto. Use outro ponto dos bornes.' : 'Esse borne já tem 2 fios (o máximo). Para sair com mais, leve um rabicho até bornes com ponte ou um conector (aba Derivar).') : null;
    const em = d.emendas.find((e) => e.id === b.emenda);
    if (em?.tipo === 'torcida' && em.torcaoS > 0) return 'Emenda já torcida: tire uma ponta (Mão no fio) para refazer.';
    const livres = d.bornes.filter((k) => k.emenda === b.emenda && !k.fios.length).length;
    return !livres && !b.fios.includes(fio) ? (em?.tipo === 'conector' ? `Conector cheio: as ${em.vias} vias estão ocupadas.` : 'A emenda torcida leva no máximo 3 pontas.') : null;
  }
  function ligarNoBorne(fio, borne) {
    const motivo = motivoNaoLigar(borne, fio);
    if (motivo) return void avisar(motivo, 2200);
    if (!aplicar(ligar, fase, fio, borne)) return;
    som.tocar('encaixe');
    selecionar(null);
    const b = desc().bornes.find((k) => k.id === borne);
    if (b?.papel !== 'emenda') return void ferramenta('chave'); // proximo passo natural: apertar
    ferramenta('mao');
    if (b.tipoEmenda === 'conector') avisar('Na via ✓ — toque na alavanca laranja para fechar.', 2000);
  }

  // ---------- etiquetas (rodada 11): campo de texto; a dica mostra o nome do fio e a etiqueta ----------
  const pontaDe = (id) => fiosDaObra(estado(), faseAgora()).find((p) => p.id === id) ?? null;
  const dicaDoItem = (item) => (item.tipo === 'emenda' ? `${dicaEmenda(estado(), item.id, regras)} · emenda só dentro de caixa${String(item.id).startsWith('quadro/') ? ' ou do quadro' : ''}` : dicaComEtiqueta(estado(), item, item.tipo === 'fio' ? { fio: pontaDe(item.id) } : undefined));
  function abrirEtiqueta(item) {
    const nome = nomeItem(estado(), item, item.tipo === 'fio' ? { fio: pontaDe(item.id) } : undefined);
    etiquetas.abrir({
      titulo: `Etiqueta · ${nome}`,
      valor: etiquetaDe(estado(), item),
      sugestoes: sugestoesEtiqueta(estado(), item, { ...contextoEtiqueta(estado(), faseAgora(), item), recentes: etiquetasRecentes() }),
      toque: ui.toque,
    }, (texto) => {
      const mudou = aplicar(etiquetarItem, item, texto);
      if (!mudou && texto !== etiquetaDe(estado(), item)) return avisar(item.tipo === 'componente' ? 'Na obra, a etiqueta do disjuntor é o circuito: escolha uma das sugestões.' : 'Essa etiqueta não vale aqui.', 2600);
      som.tocar('encaixe');
      mostrarDicaItem(item, 2200);
    });
  }
  /** Dica temporaria do close (passar o mouse ou tocar numa ponta de fio). */
  function mostrarDicaItem(item, ms = 1600) {
    const k = alvosDoItem(estado(), item)[0];
    ui.dicaItem = { texto: `${k ? '⚠ ' : ''}${dicaDoItem(item)}${k ? ` · ${textoDano(estado(), k, regras).curto}. ${textoDano(estado(), k, regras).causa}` : ''}`, ate: performance.now() + ms };
  }
  /** Rodada 23: peca queimada neste close (a primeira) na frente da dica normal. */
  const dicaDano = () => {
    if (estado().modo !== 'livre') return '';
    const k = alvosDoItem(estado(), ui.onde === QUADRO ? { tipo: 'quadro' } : ui.onde === 'padrao' ? { tipo: 'padrao' } : { tipo: 'caixa', id: ui.onde })[0];
    return k ? `⚠ ${nomeDaPeca(estado(), k, regras)}: ${textoDano(estado(), k, regras).curto} · ` : '';
  };
  const dicaAtual = (d) => (ui.dicaItem && performance.now() < ui.dicaItem.ate ? ui.dicaItem.texto : `${dicaDano()}${ui.onde === QUADRO ? dicaQuadro(d, { ...ui, alimentacao: estado().modo === 'livre' && !d.tampa ? alimentacaoDoQuadro(estado(), fase, regras) : null }) : dicaCaixa(d, ui)}`);

  function botao(id) {
    const d = desc();
    if (id === 'fixar') {
      const motivo = motivoNaoFixar(d);
      if (motivo) return avisar(motivo, 2600);
      if (aplicar(fixarModulo, ui.onde)) {
        selecionar(null);
        som.tocar('catraca', { cliques: 8 });
      }
    } else if (id === 'espelho') {
      if (aplicar(encaixarEspelho, ui.onde)) setTimeout(() => som.tocar('estalo'), 220);
    } else if (id === 'soltar-modulo') {
      if (aplicar(soltarModulo, ui.onde)) som.tocar('catraca', { cliques: 5 });
    } else if (id === 'remover-modulo') {
      if (danoDe(estado(), ui.onde)) danos?.choqueNaPeca(ui.onde);
      ui.categoriaCaixa = categoriaDoModulo(desc().modulo); // a lista abre na aba do que saiu
      if (aplicar(removerModulo, ui.onde)) som.tocar('encaixe');
    } else if (id === 'fechar-tampa') {
      if (aplicar(fecharTampa)) {
        selecionar(null);
        setTimeout(() => som.tocar('estalo'), 260);
      }
    } else if (id === 'abrir-tampa') {
      if (aplicar(abrirTampa)) som.tocar('encaixe');
    } else if (id === 'rabicho') {
      seletorRabicho(ui.rabicho.aberto ? 'fechar' : 'abrir');
    } else if (id === 'organizar-trilho') {
      const antes = estado();
      if (aplicar(organizarTrilho)) {
        som.tocar('disjuntorLiga');
        if (!avisarPente(antes)) avisar('Trilho organizado: tudo junto à esquerda, na mesma ordem (os fios foram junto). Ctrl+Z desfaz.', 2600);
      }
    } else if (id === 'pentear') {
      if (aplicar(pentearFios)) {
        som.tocar('encaixe');
        avisar(montagemDe(estado()).quadro.penteado ? 'Fios penteados: do borne reto até a canaleta e por ela até o eletroduto, com abraçadeiras.' : 'Fios soltos de novo (o chicote saiu).', 2400);
      }
    } else if (id === 'remover-canaleta') {
      if (aplicar(removerCanaleta)) {
        som.tocar('encaixe');
        avisar('Canaleta tirada. Ctrl+Z desfaz.', 1600);
      }
    } else if (id === 'remover-fio') {
      // Rodada 13: tira o fio inteiro da ponta na mao (as duas pontas, as ligacoes e a etiqueta). Ctrl+Z desfaz.
      const ponta = ui.selecionado;
      const nome = ponta && dicaComEtiqueta(estado(), { tipo: 'fio', id: ponta });
      if (ponta) danos?.choqueNaPonta(ponta);
      if (ponta && aplicar(removerFio, ponta.split('@')[0])) {
        selecionar(null);
        som.tocar('encaixe');
        avisar(`${nome} tirado (as duas pontas). Ctrl+Z desfaz.`, 2000);
      }
    } else if (id === 'remover-rabicho') {
      const ids = [...new Set(d.fios.filter((k) => k.rabicho).map((k) => k.circuitoId))];
      const ultimo = ids.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).at(-1);
      if (ultimo && aplicar(removerFio, ultimo)) {
        som.tocar('encaixe');
        avisar(`Rabicho ${ultimo} tirado.`, 1600);
      }
    } else if (id === 'remover-barramento' || id === 'remover-pente') {
      const lista = id === 'remover-barramento' ? d.barramentos : d.pentes;
      const ultimo = lista?.find((k) => k.id === ui.pecaTocada) ?? lista?.find((k) => k.dano) ?? lista?.at(-1); // rodada 23: o queimado sai primeiro
      if (ultimo && aplicar(id === 'remover-barramento' ? removerBarramento : removerPente, ultimo.id)) {
        som.tocar('encaixe');
        avisar(`${id === 'remover-barramento' ? 'Barramento' : 'Pente'} ${ultimo.id} tirado${id === 'remover-barramento' ? ' (os fios dele ficam soltos)' : ''}. Ctrl+Z desfaz.`, 2000);
      }
    } else if (id === 'remover-trilho') {
      // Rodada 32: o trilho tocado por ultimo (ou o ultimo posto); so sai vazio.
      const soltos = (d.trilhos ?? []).filter((t) => !t.fixo);
      const t = soltos.find((k) => k.id === ui.pecaTocada) ?? soltos.at(-1);
      let r = null;
      if (t && aplicar((x) => (r = removerTrilho(x, t.id)).estado)) {
        som.tocar('encaixe');
        avisar(`Trilho ${t.id} tirado. Ctrl+Z desfaz.`, 1800);
      } else if (r?.erro) avisar(r.erro, 2400);
    } else if (id === 'puxar-caixa') {
      if (aplicar(puxarParaFora, ui.onde)) {
        som.tocar('encaixe');
        avisar('Emendas e pontas puxadas para fora: toque num conector para trabalhar nele.', 2400);
      }
    } else if (id === 'guardar-caixa') {
      ui.focoEmenda = null;
      if (aplicar(guardarNaCaixa, ui.onde)) {
        selecionar(null);
        som.tocar('encaixe');
        avisar('Emendas guardadas na caixa (as ligações ficam).', 2000);
      }
    } else if (id === 'remover-emenda') {
      const ultima = d.emendas?.find((k) => k.id === ui.focoEmenda) ?? (ui.onde === QUADRO ? d.emendas?.find((k) => k.id === ui.pecaTocada) : null) ?? d.emendas?.find((k) => k.dano) ?? d.emendas?.at(-1); // rodada 24: a que esta em foco; // rodada 23: a queimada sai primeiro
      if (ultima && aplicar(removerEmenda, ui.onde, ultima.id)) {
        som.tocar('encaixe');
        avisar(`${ultima.tipo === 'conector' ? `Conector ${ultima.vias} vias` : 'Emenda torcida'} tirado ${ui.onde === QUADRO ? 'do quadro' : 'da caixa'} (os fios ficam soltos).`, 2000);
      }
    }
  }

  function itensDoInventario() {
    if (ui.onde === QUADRO) return inventarioQuadro(regras, { categoria: ui.categoria, polos: ui.polos, curva: ui.curva, penteFases: ui.penteFases, pentePolos: ui.pentePolos });
    // Caixa: modulos (sem modulo) e, no Livre, as emendas (com ou sem modulo, enquanto a caixa esta aberta).
    const d = desc();
    if (d.padrao) return [];
    if (!d.livre) return d.modulo ? [] : inventarioModulos(regras);
    // Rodada 27: sem modulo, a lista vem em abas (tomadas, interruptores...; emendas na ultima).
    if (d.modulo || ui.categoriaCaixa === 'emendas' || d.tipoCaixa === '20x20') return d.fixado ? [] : inventarioEmendas(regras);
    return inventarioModulos(regras, { livre: true, tipoCaixa: d.tipoCaixa }).filter((i) => categoriaDoModulo(i.modulo) === ui.categoriaCaixa);
  }

  // Inventario: na caixa, toque encaixa o modulo; no quadro, arrastar ate o trilho (ou tocar e depois tocar no trilho).
  function itemPressionado(item, e) {
    if (!ui.onde) return;
    if (ui.onde !== QUADRO && item.emenda) {
      if (aplicar(colocarEmenda, ui.onde, item.emenda.tipo, item.emenda.vias)) {
        som.tocar('encaixe');
        selecionar(null);
        ferramenta('mao');
        avisar(item.emenda.tipo === 'conector' ? `${item.nome} na caixa: descasque cada ponta (~11 mm), leve até uma via e feche a alavanca.` : 'Emenda torcida: leve 2 ou 3 pontas descascadas, segure para torcer e de novo para a fita.', 3200);
      } else avisar('Não cabe mais emenda nesta caixa.', 1800);
      return;
    }
    if (ui.onde === QUADRO && item.canaleta) {
      // Rodada 19: canaleta para quadro (toque instala; "Tirar canaleta" tira).
      let r = null;
      if (aplicar((x) => (r = colocarCanaleta(x)).estado)) {
        som.tocar('catraca', { cliques: 4 });
        avisar(montagemDe(estado()).quadro.penteado ? 'Canaleta instalada: os fios penteados correm por ela.' : 'Canaleta instalada. Toque em "Pentear fios" para correr os fios por ela.', 2600);
      } else avisar(r?.erro ?? 'Não deu para instalar a canaleta.', 1800);
      return;
    }
    if (ui.onde !== QUADRO) {
      if (aplicar(colocarModulo, ui.onde, item.modulo)) {
        som.tocar('encaixe');
        selecionar(null);
        ferramenta('mao');
      }
      return;
    }
    if (desc().tampa) return avisar('Abra a tampa para mexer no trilho.');
    if (item.irPara === 'pente') return armar({ pente: { fases: ui.penteFases } }); // rodada 26: barramento de fase
    if (pecaDeFundo(item)) {
      // Rodada 16: o barramento vai em posicao livre no fundo; o fantasma segue o ponteiro e o toque prende.
      // Rodada 32: o trilho a mais e o conector tambem.
      ui.armado = ui.armado?.chave === item.chave ? null : item;
      if (ui.armado) avisar(`${item.nome}: toque no fundo do quadro onde quer prender (acima ou abaixo do trilho).`, 2600);
      else m3d.fantasmaPeca(null);
      return;
    }
    if (!e) {
      ui.armado = ui.armado?.chave === item.chave ? null : item;
      if (ui.armado) avisar(`${item.nome}: toque num espaço livre do trilho para encaixar.`, 2400);
      return;
    }
    ui.arrastoInv = { item, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, movido: false, posicao: null };
  }

  // ---------- rodada 16 e 32: pecas presas no fundo do quadro (barramento, trilho a mais e conector) ----------
  const passo5 = (p) => p && { x: Math.round(p.x / 5) * 5, y: Math.round(p.y / 5) * 5 };
  /** O que muda de uma peca do fundo para outra: { ponto(x, y), fantasma(pos), validar(pos), colocar(estado, pos), feito(r) } ou null. */
  function pecaDeFundo(item) {
    if (item?.barramento) return {
      ponto: (x, y) => passo5(m3d.pontoNoQuadro(x, y)), fantasma: (p) => [{ barramento: item.barramento }, p], validar: (p) => validarBarramento(estado(), item.barramento, p),
      colocar: (e, p) => colocarBarramento(e, item.barramento, p), feito: (r) => `Barramento ${r.barramentoId} preso. Ele vira neutro ou terra pelo que você ligar nele.`,
    };
    if (item?.trilho) return {
      ponto: (x, y) => passo5(m3d.pontoNoQuadro(x, y, { centro: true })), validar: (p) => validarTrilho(estado(), item.trilho, p),
      fantasma: (p) => { const t = trilhoEm(estado(), item.trilho, p); return [{ trilho: { modulos: t.modulos } }, { x: t.x, y: t.y }]; },
      colocar: (e, p) => colocarTrilho(e, item.trilho, p), feito: (r) => `Trilho ${r.trilhoId} preso. ${item.trilho.curto ? 'Ele recebe bornes e repartidor (aba Derivar).' : 'Encaixe nele disjuntores, DR ou bornes.'}`,
    };
    if (item?.conector) return {
      ponto: (x, y) => passo5(m3d.pontoNoQuadro(x, y, { centro: true })), fantasma: (p) => [{ conector: item.conector }, p], validar: (p) => validarConectorNoQuadro(estado(), item.conector, p),
      colocar: (e, p) => colocarConectorNoQuadro(e, item.conector, p), feito: () => 'Conector no quadro: descasque as pontas (~11 mm), leve até uma via e feche a alavanca laranja.',
    };
    return null;
  }
  function fantasmaDeFundo(peca, p) {
    if (!p) return void m3d.fantasmaPeca(null);
    const [oque, onde] = peca.fantasma(p);
    m3d.fantasmaPeca(oque, onde, !peca.validar(p));
  }
  /** Trilho ou conector do quadro sendo arrastado, no formato de pecaDeFundo (com `mover`). */
  function fundoArrastado(g) {
    const q = montagemDe(estado()).quadro;
    if (g.tipo === 'arrastarTrilho') {
      const t = (q.trilhos ?? []).find((k) => k.id === g.id);
      return t && { ...pecaDeFundo({ trilho: { curto: t.curto } }), centro: { x: t.x + t.modulos * 9, y: t.y }, validar: (p) => validarTrilho(estado(), t, p, t.id), mover: (e, p) => moverTrilho(e, t.id, p), feito: `Trilho ${t.id} mudou de lugar (as peças e os fios foram junto).` };
    }
    const em = (q.emendas ?? []).find((k) => k.id === g.id);
    return em && { ...pecaDeFundo({ conector: em.vias }), centro: em.pos, validar: (p) => validarConectorNoQuadro(estado(), em.vias, p, em.id), mover: (e, p) => moverConectorNoQuadro(e, em.id, p), feito: `Conector ${em.id} mudou de lugar (os fios foram junto).` };
  }

  function encaixarItem(item, posicao) {
    if (item.pente) {
      let r = null;
      if (aplicar((x) => (r = colocarPente(x, item.pente, posicao)).estado)) {
        som.tocar('encaixe');
        ui.armado = null;
        m3d.fantasmaPeca(null);
        avisar(`Pente ${r.penteId} encaixado: agora leve um rabicho da saída do geral (ou do DR) a um dos bornes dele.`, 2800);
        return true;
      }
      avisar(r?.erro ?? 'O pente não cabe aí.', 2200);
      return false;
    }
    if (item.cega ? aplicar(colocarCega, posicao) : aplicar(encaixarComponente, item.componente, posicao)) {
      som.tocar(item.cega ? 'encaixe' : 'disjuntorLiga');
      ui.armado = null;
      m3d.destaqueTrilho?.(null);
      return true;
    }
    avisar('Não cabe aí: escolha um espaço livre do trilho.');
    return false;
  }

  window.addEventListener('pointermove', (e) => {
    ui.ponteiro = { x: e.clientX, y: e.clientY }; // rodada 18: a ajuda H pega o que esta sob o mouse
    const a = ui.arrastoInv;
    if (a && e.pointerId === a.pointerId) {
      if (!a.movido && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) > LIMIAR_ARRASTO_PX) a.movido = true;
      if (!a.movido) return;
      const q = montagemDe(estado()).quadro;
      const ocup = a.item.pente ? (q.pentes ?? []).map((k) => ({ de: k.posicao, ate: k.posicao + k.polos })) : ocupacaoTrilho(q.trilho, null, q.cegas);
      const pos = encaixeNoTrilho(centrosPara(m3d.centrosTrilho(), a.item.componente), e.clientX, e.clientY, a.item.largura, ocup, raioPx() * 2.2);
      if (pos !== a.posicao && pos != null) som.tocar('encaixe');
      a.posicao = pos;
      if (a.item.pente) m3d.fantasmaPeca(a.item.pente ? { pente: a.item.pente } : null, pos);
      else m3d.fantasma(a.item.componente, pos);
      m3d.destaqueTrilho?.(pos == null ? null : { posicao: pos, largura: a.item.largura }); // rodada 19: onde encaixa
      tela.chipArrasto({ texto: `${a.item.nome} · ${a.item.precoTexto}`, x: e.clientX, y: e.clientY, encaixa: pos != null });
      return;
    }
    const g = ui.gesto;
    if (!g && ui.onde === QUADRO && ui.armado && (pecaDeFundo(ui.armado) || ui.armado.pente) && close.ativo && !close.emTransicao) {
      // Rodada 16: previa fantasma da peca armada sob o ponteiro (barramento no fundo, pente no trilho).
      const fundo = pecaDeFundo(ui.armado);
      if (fundo) fantasmaDeFundo(fundo, fundo.ponto(e.clientX, e.clientY));
      else {
        const q = montagemDe(estado()).quadro;
        const pos = encaixeNoTrilho(centrosPara(m3d.centrosTrilho()), e.clientX, e.clientY, ui.armado.largura, (q.pentes ?? []).map((k) => ({ de: k.posicao, ate: k.posicao + k.polos })), raioPx() * 2.2);
        m3d.fantasmaPeca({ pente: ui.armado.pente }, pos);
      }
    }
    if (!g && ui.onde && close.ativo && !close.emTransicao && e.pointerType === 'mouse') {
      // Passar o mouse numa ponta de fio: nome do fio e etiqueta (as duas pontas mostram a mesma).
      const cands = m3d.naTela(ui.onde);
      const c = escolherAlvo(cands, e.clientX, e.clientY, { ferramenta: 'desencapador', raioPx: raioPx() });
      if (c) mostrarDicaItem({ tipo: 'fio', id: c.id }, 1200);
      else {
        const em = escolherAlvo(cands.filter((k) => k.tipo === 'emenda'), e.clientX, e.clientY, { ferramenta: 'etiqueta', raioPx: raioPx() * 1.3 });
        if (em) mostrarDicaItem({ tipo: 'emenda', id: em.id }, 1200);
      }
    }
    if (!g || !ui.onde) return;
    if (!close.arrastar.ativo) return cancelarGesto();
    if (!g.movido && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > LIMIAR_ARRASTO_PX) g.movido = true;
    if (!g.movido) return;
    if (g.tipo === 'arrastarFio') {
      const borne = escolherAlvo(m3d.naTela(ui.onde).filter((c) => c.tipo === 'borne'), e.clientX, e.clientY, { ferramenta: 'mao', selecionado: g.fio, raioPx: raioPx() });
      if ((borne?.id ?? null) !== g.snap && borne) som.tocar('encaixe');
      g.snap = borne?.id ?? null;
      m3d.arrastarPonta(g.fio, e.clientX, e.clientY, g.snap);
    } else if (g.tipo === 'arrastarComponente') {
      const q = montagemDe(estado()).quadro;
      const t = q.trilho.find((k) => k.componente.id === g.componenteId) ?? (q.cegas ?? []).find((k) => k.id === g.componenteId);
      if (!t) return;
      const larg = desc().trilho.find((k) => k.componente.id === g.componenteId)?.largura ?? 1;
      const pos = encaixeNoTrilho(centrosPara(m3d.centrosTrilho(), t.componente), e.clientX, e.clientY, larg, ocupacaoTrilho(q.trilho, g.componenteId, q.cegas), raioPx() * 2.2);
      if (pos !== g.posicao && pos != null) som.tocar('encaixe');
      g.posicao = pos;
      m3d.moverComponente(g.componenteId, e.clientX, e.clientY, pos);
      m3d.destaqueTrilho?.(pos == null ? null : { posicao: pos, largura: larg });
    } else if (g.tipo === 'arrastarBarramento') {
      // Rodada 19: o barramento muda de lugar no fundo (previa amarela onde cabe, vermelha onde nao); os fios vao junto.
      const b = (montagemDe(estado()).quadro.barramentos ?? []).find((k) => k.id === g.id);
      const p = b && m3d.pontoNoQuadro(e.clientX, e.clientY);
      g.pos = p && { x: Math.round(p.x / 5) * 5, y: Math.round(p.y / 5) * 5 };
      if (b) m3d.fantasmaPeca({ barramento: { tipo: b.tipo, furos: b.furos } }, g.pos, !!g.pos && !validarBarramento(estado(), b, g.pos, b.id));
    } else if (g.tipo === 'arrastarTrilho' || g.tipo === 'arrastarConector') {
      const k = fundoArrastado(g);
      if (!k) return;
      // A peca anda o quanto o dedo andou (nao pula com o centro para baixo do dedo).
      const ini = (g.ini ??= k.ponto(g.x0, g.y0)), p = k.ponto(e.clientX, e.clientY);
      g.pos = ini && p && passo5({ x: k.centro.x + p.x - ini.x, y: k.centro.y + p.y - ini.y });
      fantasmaDeFundo(k, g.pos);
    } else if (g.tipo === 'arrastarPente') {
      const q = montagemDe(estado()).quadro;
      const pe = (q.pentes ?? []).find((k) => k.id === g.id);
      if (!pe) return;
      const pos = encaixeNoTrilho(centrosPara(m3d.centrosTrilho()), e.clientX, e.clientY, pe.polos, q.pentes.filter((k) => k.id !== g.id).map((k) => ({ de: k.posicao, ate: k.posicao + k.polos })), raioPx() * 2.2);
      if (pos !== g.posicao && pos != null) som.tocar('encaixe');
      g.posicao = pos;
      m3d.fantasmaPeca({ pente: { fases: pe.fases, polos: pe.polos } }, pos);
      m3d.destaqueTrilho?.(pos == null ? null : { posicao: pos, largura: pe.polos });
    }
  }, { passive: true });

  const fimInv = (e) => {
    const a = ui.arrastoInv;
    if (!a || e.pointerId !== a.pointerId) return;
    ui.arrastoInv = null;
    m3d.fantasma(null);
    m3d.destaqueTrilho?.(null);
    if (a?.item?.pente) m3d.fantasmaPeca(null);
    tela.chipArrasto(null);
    if (e.type === 'pointercancel') return;
    if (!a.movido) {
      ui.armado = ui.armado?.chave === a.item.chave ? null : a.item; // tocou: o proximo toque no trilho encaixa
      if (ui.armado) avisar(`${a.item.nome}: toque num espaço livre do trilho para encaixar.`, 2400);
      return;
    }
    if (a.posicao != null) encaixarItem(a.item, a.posicao);
  };
  window.addEventListener('pointerup', fimInv);
  window.addEventListener('pointercancel', fimInv);

  // ---------- eventos do close ----------
  /** Onde a peca armada (disjuntor, bornes, pente...) encaixa se o toque for em (x, y), ou null. */
  function encaixeDoArmado(x, y) {
    if (ui.onde !== QUADRO || !ui.armado?.largura || desc().tampa) return null;
    const q = montagemDe(estado()).quadro;
    const ocup = ui.armado.pente ? (q.pentes ?? []).map((k) => ({ de: k.posicao, ate: k.posicao + k.polos })) : ocupacaoTrilho(q.trilho, null, q.cegas);
    return encaixeNoTrilho(centrosPara(m3d.centrosTrilho(), ui.armado.componente), x, y, ui.armado.largura, ocup, raioPx() * 2.2);
  }
  close.ao('pressionar', ({ x, y, t, evento }) => {
    if (!ui.onde || tela.etiquetasAbertas || etiquetas?.aberto) return;
    ui.toque = evento?.pointerType === 'touch' || evento?.pointerType === 'pen';
    if (ui.medicao) return; // medindo: toque curto encosta a ponta de prova (evento 'toque'); arrastar orbita
    if (ui.onde === QUADRO && (ui.armado?.pente || pecaDeFundo(ui.armado))) return;
    if (encaixeDoArmado(x, y) != null) return; // rodada 32: com a peca na mao, o toque no trilho encaixa (nao pega o fio ou o trilho de tras)
    const d = desc();
    const ctx = { ferramenta: ui.ferramenta, selecionado: ui.selecionado, tampa: ui.onde === QUADRO && d.tampa };
    const alvo = escolherAlvo(m3d.naTela(ui.onde), x, y, { ...ctx, raioPx: raioPx() });
    const g = gestoDoPressionar(alvo, ctx);
    if (!g) return;
    // Rodada 24: 'Tirar barramento' e 'Tirar pente' agem na peca tocada por ultimo, nao na ultima colocada.
    if (['arrastarBarramento', 'arrastarPente', 'arrastarTrilho', 'arrastarConector'].includes(g.tipo)) ui.pecaTocada = g.id;
    close.arrastar.iniciar(m3d.alca, { som: false });
    ui.gesto = { ...g, alvo, x0: x, y0: y, t0: t ?? performance.now(), tPerf: performance.now(), movido: false, cliques: 0, snap: null, posicao: null };
    if (g.tipo === 'decape') selecionar(g.fio);
  });

  function cancelarGesto() {
    const g = ui.gesto;
    if (!g) return;
    ui.gesto = null;
    if (g.tipo === 'decape') m3d.decapeAoVivo(g.fio, null);
    if (g.tipo === 'aperto') m3d.apertoAoVivo(g.borne, null);
    if (g.tipo === 'arrastarFio' && g.movido) m3d.soltarPonta(g.fio);
    if (g.tipo === 'arrastarComponente' && g.movido) m3d.soltarComponente(g.componenteId);
    if (['arrastarBarramento', 'arrastarPente', 'arrastarTrilho', 'arrastarConector'].includes(g.tipo)) m3d.fantasmaPeca(null);
    m3d.destaqueTrilho?.(null);
    ui.lupa = null;
    tela.lupa?.(null);
    tela.medidor(null);
    tela.anelAperto(null);
  }
  close.ao('cancelar', cancelarGesto);

  close.ao('soltar', ({ x, y, t }) => {
    const g = ui.gesto;
    if (!g) return;
    ui.gesto = null;
    tela.medidor(null);
    tela.anelAperto(null);
    ui.lupa = null;
    tela.lupa?.(null);
    m3d.destaqueTrilho?.(null);
    const dur = Math.max(0, ((t ?? performance.now()) - g.t0) / 1000);
    const ctx = { ferramenta: ui.ferramenta, selecionado: ui.selecionado, tampa: ui.onde === QUADRO && desc().tampa };
    if (g.tipo === 'decape') {
      if (dur < TOQUE_MAX_S) {
        m3d.decapeAoVivo(g.fio, null);
        return executar(acaoDoToque(g.alvo, ctx));
      }
      // Tempo entre os eventos (timeStamp do pressionar e do soltar), nao entre quadros.
      const mm = mmDoDecape(dur);
      const mudou = aplicar(decapar, fase, g.fio, mm);
      if (!mudou) m3d.decapeAoVivo(g.fio, null);
      close.animarFerramenta('decapar');
      som.tocar('decapar');
      const faixa = avaliarDecape(mm, regras);
      avisar(`${mm.toLocaleString('pt-BR')} mm descascados${faixa === 'ideal' ? ' ✓' : faixa === 'curto' ? ' — pouco cobre' : faixa === 'longo' ? ' — cobre demais' : ''}`, 1800);
      if (faixa === 'ideal' || faixa === 'aceitavel') ferramenta('mao');
      return;
    }
    if (g.tipo === 'torcer') {
      if (dur < TOQUE_MAX_S) return focoNaBancada(g.alvo) || executar(acaoDoToque(g.alvo, ctx));
      const [cx, emId] = g.id.split('/');
      const em = desc().emendas.find((k) => k.id === emId);
      if (!em) return;
      const T = regras.montagem.emendas.torcida;
      if (!(em.torcaoS > 0)) {
        if (em.fios < 2) return avisar('Leve 2 ou 3 pontas descascadas até a emenda antes de torcer.', 2400);
        if (aplicar(torcerEmenda, cx, emId, dur)) {
          som.tocar('catraca', { cliques: 6 });
          avisar(dur >= T.torcaoMinS ? 'Torcida ✓ — agora segure de novo para passar a fita.' : 'Torção curta: mau contato e aquecimento (Ctrl+Z e torça de novo).', 2600);
        }
        return;
      }
      if (aplicar(passarFita, cx, emId, dur)) {
        som.tocar('decapar');
        const ok = (desc().emendas.find((k) => k.id === emId)?.fitaS ?? 0) >= T.fitaMinS;
        avisar(ok ? 'Fita ✓ — emenda isolada.' : 'Pouca fita: ainda sobra cobre exposto (choque). Segure mais.', 2400);
      }
      return;
    }
    if (g.tipo === 'aperto') {
      if (dur >= TEMPO_APERTO_S) {
        m3d.apertoAoVivo(g.borne, 1);
        if (aplicar(apertar, g.borne)) {
          som.tocar('tranco');
          ferramenta('mao');
        } else avisar('Esse parafuso já está apertado.', 1400);
      } else {
        m3d.apertoAoVivo(g.borne, null);
        avisar('Segure a chave no parafuso até a catraca travar.', 1600);
      }
      return;
    }
    if (g.tipo === 'arrastarFio' && g.movido) {
      const motivo = g.snap && motivoNaoLigar(g.snap, g.fio);
      if (g.snap && !motivo && aplicar(ligar, fase, g.fio, g.snap)) {
        const b = desc().bornes.find((k) => k.id === g.snap);
        som.tocar('encaixe');
        selecionar(null);
        ferramenta(b?.papel === 'emenda' ? 'mao' : 'chave');
        if (b?.tipoEmenda === 'conector') avisar('Na via ✓ — toque na alavanca laranja para fechar.', 2000);
      } else {
        m3d.soltarPonta(g.fio);
        if (g.snap) avisar(motivo || 'Esse borne já tem 2 fios.');
      }
      return;
    }
    if (g.tipo === 'arrastarComponente' && g.movido) {
      const q = montagemDe(estado()).quadro;
      const t0 = q.trilho.find((k) => k.componente.id === g.componenteId);
      const cega = !t0 && (q.cegas ?? []).find((k) => k.id === g.componenteId);
      if (!t0 && !cega) return;
      if (g.posicao == null) {
        if (aplicar(cega ? removerCega : removerComponente, g.componenteId)) {
          som.tocar('encaixe');
          avisar(`${cega ? 'Tampa cega' : nomeComponente(t0.componente)} tirado do trilho.`, 1800);
        }
      } else if (g.posicao !== (t0 ?? cega).posicao) {
        // Rodada 19: mudar de lugar mantem o id: as pontas acompanham o borne (os fios nao caem). Pente: avisa o polo solto.
        const antes = estado();
        if (aplicar(moverComponente, g.componenteId, g.posicao)) {
          som.tocar('disjuntorLiga');
          if (!avisarPente(antes) && t0 && montagemDe(antes).quadro.ligacoes.some((l) => l.borne.startsWith(`dj:${g.componenteId}:`))) avisar('Mudou de lugar com os fios ligados ✓', 1400);
        } else m3d.soltarComponente(g.componenteId);
      } else m3d.soltarComponente(g.componenteId);
      return;
    }
    if (g.tipo === 'arrastarBarramento' && g.movido) {
      m3d.fantasmaPeca(null);
      let r = null;
      if (g.pos && aplicar((e) => (r = moverBarramento(e, g.id, g.pos)).estado)) {
        som.tocar('catraca', { cliques: 4 });
        avisar(`Barramento ${g.id} mudou de lugar (os fios dos furos foram junto).`, 2000);
      } else if (r?.erro || !g.pos) avisar(r?.erro ?? 'Solte no fundo do quadro.', 2200);
      return;
    }
    if ((g.tipo === 'arrastarTrilho' || g.tipo === 'arrastarConector') && g.movido) {
      m3d.fantasmaPeca(null);
      const k = fundoArrastado(g);
      let r = null;
      if (k && g.pos && aplicar((e) => (r = k.mover(e, g.pos)).estado)) {
        som.tocar('catraca', { cliques: 4 });
        avisar(k.feito, 2000);
      } else if (r?.erro || !g.pos) avisar(r?.erro ?? 'Solte no fundo do quadro.', 2400);
      return;
    }
    if (g.tipo === 'arrastarPente' && g.movido) {
      m3d.fantasmaPeca(null);
      let r = null;
      const antes = estado();
      if (g.posicao != null && aplicar((e) => (r = moverPente(e, g.id, g.posicao)).estado)) {
        som.tocar('encaixe');
        if (!avisarPente(antes)) avisar(`Pente ${g.id} reencaixado.`, 1600);
      } else if (r?.erro || g.posicao == null) avisar(r?.erro ?? 'Solte o pente em cima do trilho.', 2000);
      return;
    }
    // Toque curto (ou arrastou pouco): a acao da ferramenta no alvo.
    if (g.tipo === 'arrastarComponente') m3d.soltarComponente(g.componenteId);
    if (!g.movido) {
      if (focoNaBancada(g.alvo)) return; // rodada 21
      if (!naBancada()) focarNoAlvo(g.alvo, x, y); // rodada 20 (na bancada o enquadramento e o dela e o do foco)
      executar(acaoDoToque(g.alvo, ctx));
    }
  });

  close.ao('toque', ({ x, y, evento }) => {
    if (!ui.onde || tela.etiquetasAbertas || etiquetas?.aberto) return;
    ui.toque = evento?.pointerType === 'touch' || evento?.pointerType === 'pen';
    if (ui.medicao) return void medirNoToque(x, y);
    const fundo = ui.onde === QUADRO && pecaDeFundo(ui.armado);
    if (fundo) {
      let r = null;
      const p = fundo.ponto(x, y);
      if (p && aplicar((k) => (r = fundo.colocar(k, p)).estado)) {
        som.tocar('catraca', { cliques: 4 });
        avisar(fundo.feito(r), 2600);
        ui.armado = null;
        m3d.fantasmaPeca(null);
      } else avisar(r?.erro ?? 'Toque no fundo do quadro.', 2200);
      return;
    }
    if (ui.onde === QUADRO && ui.armado) {
      const pos = encaixeDoArmado(x, y);
      if (pos != null) return void encaixarItem(ui.armado, pos);
    }
    const d = desc();
    const ctx = { ferramenta: ui.ferramenta, selecionado: ui.selecionado, tampa: ui.onde === QUADRO && d.tampa };
    const alvoToque = escolherAlvo(m3d.naTela(ui.onde), x, y, { ...ctx, raioPx: raioPx() });
    // Rodada 21 (bancada): tocar/clicar num conector o isola (foco + chips dos fios); a etiqueta continua etiquetando.
    if (focoNaBancada(alvoToque)) return;
    // Rodada 20: tocar/clicar num borne, peca ou conector enquadra a regiao dele (zoom e pan animados).
    // (Rodada 19 so aproximava o borne no toque; sem close.focar, continua assim.)
    if (!naBancada() && !focarNoAlvo(alvoToque, x, y) && !close.focar && ui.toque && alvoToque?.tipo === 'borne') close.aproximar?.(x, y, { fator: ORG.zoomBorne.fator, seAcimaDeFrac: ORG.zoomBorne.acimaDeFrac });
    if (alvoToque && (alvoToque.tipo === 'ponta' || alvoToque.tipo === 'fio')) mostrarDicaItem({ tipo: 'fio', id: alvoToque.id }, 2200);
    if (alvoToque?.tipo === 'emenda') mostrarDicaItem({ tipo: 'emenda', id: alvoToque.id }, 2400);
    executar(acaoDoToque(alvoToque, ctx));
  });

  close.ao('tecla', (e) => {
    if (e.type !== 'keydown' || e.repeat || !ui.onde || etiquetas?.aberto) return;
    const n = e.code.match(/^(?:Digit|Numpad)([1-4])$/);
    if (n) return ferramenta(FERRAMENTAS[Number(n[1]) - 1].id);
    // Rodada 20: 0 = Ver tudo; + e - = aproximar/afastar (teclas livres no close).
    if (e.code === 'Digit0' || e.code === 'Numpad0') return void zoomBotao('tudo');
    if (e.code === 'Equal' || e.code === 'NumpadAdd') return void zoomBotao('mais');
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') return void zoomBotao('menos');
    if (e.code === 'KeyR' && ui.medicao === 'multimetro') return void medicao.proximoModo();
    // Rodada 18: H = ajuda do que esta sob o mouse; C = caderno.
    if (e.code === 'KeyH' && ajuda && !e.ctrlKey && !e.metaKey) return void ajuda.aoH(itemSobPonteiro(), ui.ponteiro);
    if (e.code === 'KeyC' && ajuda && !e.ctrlKey && !e.metaKey) return void ajuda.aoC();
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      return desfazer();
    }
    if (e.code === 'Backspace' || e.code === 'Delete') return desfazer();
  });

  // ---------- ajuda H (rodada 18) ----------
  /** O item sob o ponteiro no close (borne, ponta/fio, componente, emenda) ou o proprio lugar (caixa/quadro/padrao). */
  function itemSobPonteiro(p = ui.ponteiro) {
    const lugar = ui.onde === QUADRO ? { tipo: 'quadro' } : ui.onde === 'padrao' ? { tipo: 'padrao' } : { tipo: 'caixa', id: ui.onde };
    if (!p || !ui.onde) return lugar;
    const ordem = { borne: 0, alavanca: 0, parafuso: 0, ponta: 1, fio: 2, emenda: 3, componente: 4 };
    let melhor = null;
    let nota = Infinity;
    for (const c of m3d.naTela(ui.onde)) {
      const k = ordem[c.tipo];
      if (k == null) continue;
      const d = c.x1 != null ? Math.hypot(Math.max(c.x1 - p.x, 0, p.x - c.x2), Math.max(c.y1 - p.y, 0, p.y - c.y2)) : Math.hypot(c.x - p.x, c.y - p.y);
      if (d > raioPx() * 1.3) continue;
      if (d + k * 3 < nota) {
        nota = d + k * 3;
        melhor = c;
      }
    }
    if (!melhor) return lugar;
    if (melhor.tipo === 'componente') return { tipo: 'componente', id: melhor.id };
    if (melhor.tipo === 'ponta' || melhor.tipo === 'fio') return { tipo: 'fio', id: melhor.id };
    if (melhor.tipo === 'emenda') return { tipo: 'emenda', id: melhor.id };
    return { tipo: 'borne', id: melhor.id };
  }

  // ---------- medicao (rodada 15) ----------
  /** Ponto de medicao de um alvo do close: borne (o proprio no) ou ponta/fio (o borne onde esta, ou a ponta solta). */
  function pontoDeMedicao(c) {
    if (!c) return null;
    if (c.tipo === 'borne') {
      const l = (ui.onde === QUADRO ? montagemDe(estado()).quadro : montagemDe(estado()).caixas[ui.onde])?.ligacoes?.find((k) => k.borne === c.id);
      return { alvoId: c.id, no: c.id, fio: l ? fioDaPontaId(l.fio) : null, rotulo: `${c.rotulo || c.id.split(':').at(-1)}${borneQueimado(estado(), c.id) ? ' (queimado)' : ''}`, cobre: true };
    }
    if (c.tipo === 'ponta' || c.tipo === 'fio') {
      const p = noDaPonta(estado(), c.id);
      return { alvoId: c.id, no: p.no, fio: fioDaPontaId(c.id), rotulo: `${fioDaPontaId(c.id)}${danoDe(estado(), fioDaPontaId(c.id)) ? ' (queimado)' : ''}`, cobre: p.decapeMm > 0 };
    }
    if (c.tipo === 'emenda') return { alvoId: c.id, no: `EM:${c.id.replace('/', ':')}`, fio: null, rotulo: 'emenda', cobre: true };
    return null;
  }
  function alvoDeMedicao(x, y) {
    const tipos = ui.medicao === 'multimetro' && medicao.modo === 'A' ? ['ponta', 'fio', 'borne'] : ['borne', 'ponta', 'fio', 'emenda'];
    let melhor = null;
    let nota = Infinity;
    for (const c of m3d.naTela(ui.onde)) {
      const k = tipos.indexOf(c.tipo);
      if (k < 0) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d > raioPx() * 1.3) continue;
      if (d + k * 4 < nota) {
        nota = d + k * 4;
        melhor = c;
      }
    }
    return melhor;
  }
  function medirNoToque(x, y) {
    medirAlvo(alvoDeMedicao(x, y));
  }
  /** Encosta a ponta de prova (ou o detector / o alicate) no alvo do close. */
  function medirAlvo(c) {
    const p = pontoDeMedicao(c);
    if (!p) return avisar(ui.medicao === 'detector' ? 'Encoste o detector num fio, borne ou emenda.' : 'Toque num borne, numa via de conector ou numa ponta descascada.', 1800);
    ui.medidaChave = null;
    if (ui.medicao === 'detector' || medicao.modo === 'A') {
      if (ui.medicao !== 'detector' && !p.fio) return avisar('Alicate: toque num fio (ou no borne com fio) para abraçar.', 1800);
      ui.sondas = [p];
      return;
    }
    if (!p.cobre) return avisar('Ponta encapada: descasque para encostar a ponta de prova.', 1800);
    ui.sondas = ui.sondas.length === 1 ? [ui.sondas[0], p] : [p];
    if (ui.sondas.length === 1) som.tocar('encaixe', { volume: 0.25 });
  }
  let cacheCont = null;
  /** O que o visor mostra agora (recalcula a cada quadro: ligar o disjuntor muda a leitura na hora). */
  function vmMedicao() {
    if (!ui.medicao || !medicao) return null;
    const med = resolverLivre(estado(), fase, regras);
    const [a, b] = ui.sondas;
    const uma = (k) => {
      if (k && k !== ui.medidaChave) {
        ui.medidaChave = k;
        return true;
      }
      return false;
    };
    if (ui.medicao === 'detector') {
      if (!a) return { ferramenta: 'detector', leitura: '', sub: 'Encoste num fio, borne ou emenda' };
      const d = detectar(med, a.no, opcMed);
      if (uma(`det:${a.alvoId}:${d.energizado}`) && d.energizado) som.tocar('bipDetector');
      return { ferramenta: 'detector', aceso: d.energizado, leitura: d.energizado ? 'TENSÃO' : 'sem tensão', alerta: d.energizado, sub: a.rotulo };
    }
    const modo = medicao.modo;
    const base = { ferramenta: 'multimetro', modo };
    if (modo === 'A') {
      if (!a) return { ...base, leitura: '', sub: 'Toque num fio (alicate)' };
      return { ...base, leitura: medirCorrente(med, a.fio).texto, sub: `Fio ${a.fio}` };
    }
    if (!a) return { ...base, leitura: '', sub: 'Toque no 1º ponto (vermelha)' };
    if (!b) return { ...base, leitura: '', sub: `+ ${a.rotulo} · toque no 2º ponto (preta)` };
    const sub = `${a.rotulo} ↔ ${b.rotulo}`;
    if (modo === 'V') return { ...base, leitura: medirTensao(med, a.no, b.no).texto, sub };
    if (!cacheCont || cacheCont.med !== med || cacheCont.a !== a || cacheCont.b !== b) cacheCont = { med, a, b, v: medirContinuidade(med, a.no, b.no, opcMed) };
    const c = cacheCont.v;
    const chave = `ohm:${a.alvoId}:${b.alvoId}:${c.energizado ? 'E' : c.continuidade ? 'C' : 'A'}`;
    if (c.energizado) {
      if (uma(chave)) {
        avisar(`${c.aviso}.`, 2600);
        som.tocar('faisca', { dur: 0.12, volume: 0.25 }); // susto leve: o multimetro nao queima e o jogador nao leva dano
      }
      return { ...base, leitura: '⚠ tensão', alerta: true, sub: c.aviso };
    }
    if (c.continuidade && uma(chave)) som.tocar('bip');
    else uma(chave);
    return { ...base, leitura: c.texto, sub: `${sub}${c.continuidade ? ' · bip' : ''}` };
  }

  const opcoesPente = () => [
    { id: 'pente-1', texto: 'monofásico', ativo: ui.penteFases === 1 },
    { id: 'pente-2', texto: 'bifásico', ativo: ui.penteFases === 2 },
    { id: 'pente-menos', texto: '−', ativo: false },
    { id: 'pente-polos', texto: `${ui.pentePolos} polos`, ativo: true, rotulo: true },
    { id: 'pente-mais', texto: '+', ativo: false },
  ];
  /** Rodada 16: arma uma peca do quadro vinda da barra do jogo ({ barramento } | { pente }). Rodada 19: { cega } | { canaleta }. */
  function armar(dados) {
    if (ui.onde !== QUADRO) return;
    if (dados?.canaleta || dados?.cega) {
      ui.categoria = 'organizar';
      const it = inventarioQuadro(regras, { categoria: 'organizar' }).find((i) => (dados.canaleta ? i.canaleta : i.cega));
      if (dados.canaleta) return void itemPressionado(it, null);
      ui.armado = it;
      avisar('Tampa cega: toque num espaço livre do trilho para reservar o módulo.', 2600);
      return;
    }
    if (dados?.trilho || dados?.conector) {
      ui.categoria = dados.trilho ? 'trilho' : 'derivar';
      ui.armado = inventarioQuadro(regras, { categoria: ui.categoria }).find((i) => (dados.trilho ? i.trilho.curto === !!dados.trilho.curto : i.conector === dados.conector)) ?? null;
      if (ui.armado) avisar(`${ui.armado.nome}: toque no fundo do quadro onde quer prender.`, 2600);
      return;
    }
    if (dados?.barramento) {
      ui.categoria = 'barramento';
      ui.armado = inventarioQuadro(regras, { categoria: 'barramento' }).find((i) => i.barramento?.tipo === dados.barramento.tipo && i.barramento.furos === dados.barramento.furos) ?? null;
      if (ui.armado) avisar(`${ui.armado.nome}: toque no fundo do quadro onde quer prender.`, 2600);
    } else if (dados?.pente) {
      ui.categoria = 'pente';
      ui.penteFases = dados.pente.fases;
      ui.armado = itensDoInventario()[0];
      avisar(`Pente: escolha quantos polos (− +) e toque no trilho, em cima das entradas dos disjuntores.`, 2800);
    }
  }

  // ---------- a cada quadro ----------
  let chaveUi = '';
  function renderUi(forcar = false) {
    const d = desc();
    const itens = itensDoInventario().map((i) => ({ ...i, ativo: !!(ui.onde !== QUADRO && d.modulo && i.modulo && i.modulo.tipo === d.modulo.tipo && (i.modulo.correnteA ?? null) === (d.modulo.correnteA ?? null)), armado: ui.armado?.chave === i.chave }));
    const livre = estado().modo === 'livre';
    // Rodada 32: tirar trilho e conector aparecem na aba deles (a barra ja tem muitos botoes).
    const foraDaAba = ui.onde === QUADRO ? { 'remover-trilho': ui.categoria !== 'trilho', 'remover-emenda': ui.categoria !== 'derivar' } : {};
    const botoes = [...botoesDoLugar(d).filter((b) => !foraDaAba[b.id]), ...botoesRabicho(d, { livre }),
      ...(livre && ui.selecionado && ui.ferramenta === 'mao' ? [{ id: 'remover-fio', texto: 'Tirar fio', ativo: true }] : [])];
    const compacto = ehToque();
    const vm = {
      titulo: tituloDoLugar(d),
      dica: dicaAtual(d),
      pendencias: d.pendencias.map((p) => p.texto),
      ferramenta: ui.medicao ? 'medidor' : ui.ferramenta,
      // Rodada 19: medidor na coluna de ferramentas (Livre); no celular a barra de baixo so tem a principal e "Mais".
      medidor: livre && !!medicao ? { modo: ui.medicao } : null,
      compacto,
      principal: compacto ? acaoPrincipal(botoes, { temItens: itens.length > 0, pedeItens: ui.onde === QUADRO || !d.modulo }) : null,
      desfazerRecente: performance.now() - ui.ultimaMudanca < 4500,
      rabicho: vmRabicho(),
      // Caixa: o inventario de modulos so aparece sem modulo (Trocar modulo tira o atual).
      inventario: { tipo: ui.onde === QUADRO ? 'quadro' : itens.length ? 'modulos' : 'nenhum', itens, categoria: ui.onde === QUADRO ? ui.categoria : ui.categoriaCaixa, polos: ui.polos, curva: ui.curva,
        ...(ui.onde !== QUADRO && livre && !d.modulo && !d.padrao ? { categorias: d.tipoCaixa === '20x20' ? CATEGORIAS_CAIXA.filter((c) => c.id === 'emendas') : CATEGORIAS_CAIXA } : {}),
        ...(ui.onde === QUADRO && estado().modo === 'livre' ? { categorias: CATEGORIAS_QUADRO_LIVRE, opcoes: ui.categoria === 'pente' ? opcoesPente() : null } : {}) },
      botoes,
      podeDesfazer: ui.historico.length > 0,
      mensagem: ui.mensagem && performance.now() < ui.mensagemAte ? ui.mensagem : null,
      bancada: vmBancada(d),
    };
    // Rodada 21: na bancada sem ponta solta, o proximo passo e guardar as emendas na caixa.
    if (compacto && d.bancada && !d.fios.some((f) => !f.borne)) vm.principal = botoes.find((b) => b.id === 'guardar-caixa') ?? vm.principal;
    const k = JSON.stringify(vm);
    if (!forcar && k === chaveUi) return d;
    chaveUi = k;
    tela.render(vm);
    return d;
  }

  /** Rodada 19 (toque): o borne mais perto do dedo arrastando (ou do ultimo toque, com a ponta na mao). */
  function borneMaisPerto(cands) {
    const g = ui.gesto;
    if (g?.tipo === 'arrastarFio' && g.snap) return g.snap;
    const p = g?.tipo === 'arrastarFio' ? ui.ponteiro : ui.selecionado ? ui.ponteiro : null;
    if (!p) return null;
    let melhor = null, dmin = Infinity;
    for (const c of cands) {
      if (c.tipo !== 'borne' || c.cheio) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < dmin) {
        dmin = d;
        melhor = c.id;
      }
    }
    return melhor;
  }
  function marcadores(d) {
    const lista = [];
    const cands = m3d.naTela(ui.onde);
    const sel = ui.selecionado;
    const f = ui.ferramenta;
    const fechada = ui.onde === QUADRO && d.tampa;
    const barrasRotuladas = new Set();
    // Rodada 19: no celular, rotulo so na ponta na mao e no borne mais proximo (a tela nao fica cheia de texto).
    const enxuto = ui.toque || ehToque();
    const perto = enxuto ? borneMaisPerto(cands) : null;
    const arrastando = ui.gesto?.tipo === 'arrastarFio' ? ui.gesto.fio : null;
    // Rodada 21 (bancada): rotulos so do conector em foco e da ponta na mao; contador "3/5" em cada conector; o que
    // esta esmaecido (foco/filtro) fica sem marcador.
    const banc = ui.onde !== QUADRO && !!d.bancada;
    const apagado = banc ? ui.esmaecidos ?? { emendas: new Set(), fios: new Set() } : null;
    for (const c of cands) {
      if (fechada && c.tipo !== 'componente') continue;
      if (banc) {
        if ((c.tipo === 'ponta' || c.tipo === 'fio') && apagado.fios.has(c.id) && c.id !== sel) continue;
        if ((c.tipo === 'borne' || c.tipo === 'alavanca') && c.id.startsWith('em:') && apagado.emendas.has(c.id.split(':')[2])) continue;
        if (c.tipo === 'ponta') {
          lista.push({ x: c.x, y: c.y, classe: `ponta${c.id === sel ? ' sel' : ''}${c.decapeMm > 0 ? ' decapada' : ''}${f === 'mao' || f === 'desencapador' || f === 'etiqueta' ? ' alvo' : ''}`, texto: c.id === sel || c.id === arrastando ? LETRA_FUNCAO[c.funcao] ?? '' : '' });
          continue;
        }
        if (c.tipo === 'borne' && c.emenda) {
          const quer = (sel && !c.cheio) || !!ui.medicao;
          if (!quer && c.emenda !== ui.focoEmenda) continue;
          lista.push({ x: c.x, y: c.y, classe: `borne${quer ? ' alvo' : ''}${c.ocupado ? ' ocupado' : ''}`, texto: c.emenda === ui.focoEmenda ? c.rotulo : '' });
          continue;
        }
        if (c.tipo === 'emenda' && c.bancada) {
          const id = c.id.split('/').pop();
          if (!apagado.emendas.has(id) || id === ui.focoEmenda) lista.push({ x: c.xc, y: c.yc, classe: `contador${id === ui.focoEmenda ? ' foco' : ''}${c.contador.split('/')[0] === c.contador.split('/')[1] ? ' cheio' : ''}`, texto: c.contador });
        }
      }
      if (c.tipo === 'ponta') {
        const classe = `ponta${c.id === sel ? ' sel' : ''}${c.decapeMm > 0 ? ' decapada' : ''}${f === 'mao' || f === 'desencapador' || f === 'etiqueta' ? ' alvo' : ''}`;
        const texto = ui.onde === QUADRO ? `${c.circuitoId} ${LETRA_FUNCAO[c.funcao] ?? ''}` : (LETRA_FUNCAO[c.funcao] ?? '');
        lista.push({ x: c.x, y: c.y, classe, texto: !enxuto || c.id === sel || c.id === arrastando || ui.onde !== QUADRO ? texto : '' });
      } else if (c.tipo === 'borne') {
        const livre = !c.cheio;
        const quer = (sel && livre) || !!ui.medicao;
        if (ui.onde === QUADRO && !quer && c.id.startsWith('barra-')) continue; // furos da barra: so com fio na mao
        if (ui.onde === QUADRO && !quer && (c.emenda || (!c.id.includes(':out') && !c.id.endsWith(':pe')))) continue;
        // Furos da barra lado a lado: so o primeiro livre de cada barra leva o rotulo (sem rotulos encavalados).
        const barra = c.id.startsWith('barra-') ? c.id.split(':')[0] : null;
        const rotular = enxuto && ui.onde === QUADRO ? c.id === perto : (quer || (ui.onde !== QUADRO && !c.emenda)) && !(barra && barrasRotuladas.has(barra)); // vias da emenda: numero so com a ponta na mao
        if (barra && rotular) barrasRotuladas.add(barra);
        lista.push({ x: c.x, y: c.y, classe: `borne${barra ? ' barra' : ''}${quer ? ' alvo' : ''}${c.ocupado ? ' ocupado' : ''}`, texto: rotular ? c.rotulo : '' });
      } else if (c.tipo === 'alavanca' && (f === 'mao' || f === 'chave') && !sel) {
        lista.push({ x: c.x, y: c.y, classe: `parafuso${c.apertado ? ' ok' : ' alvo'}`, texto: '' });
      } else if (c.tipo === 'emenda' && c.tipoEmenda === 'torcida' && f === 'mao' && !sel && c.fios >= 2 && !(c.torcida && c.fitaOk)) {
        lista.push({ x: c.x, y: c.y, classe: 'parafuso alvo', texto: c.torcida ? 'fita' : 'torcer' });
      } else if (c.tipo === 'emenda' && f === 'etiqueta') {
        lista.push({ x: c.x, y: c.y, classe: 'componente alvo', texto: '' });
      } else if (c.tipo === 'parafuso' && f === 'chave') {
        lista.push({ x: c.x, y: c.y, classe: `parafuso${c.apertado ? ' ok' : ' alvo'}`, texto: '' });
      } else if (c.tipo === 'componente' && f === 'etiqueta') {
        lista.push({ x: c.x, y: c.y, classe: 'componente alvo', texto: c.etiqueta ? '' : '?' });
      }
    }
    // Pontas de prova (rodada 15): vermelha (+) e preta (COM) no ponto onde encostaram.
    ui.sondas.forEach((s, i) => {
      const c = cands.find((k) => k.id === s.alvoId);
      if (c) lista.push({ x: c.x, y: c.y, classe: `sonda ${i === 0 && ui.medicao === 'multimetro' ? 'vermelha' : i === 1 ? 'preta' : 'vermelha'}`, texto: ui.medicao === 'multimetro' && medicao.modo !== 'A' ? (i === 0 ? '+' : 'COM') : '' });
    });
    tela.marcadores(lista);
  }

  /**
   * Rodada 19: lupa (toque). Arrastando uma ponta perto dos bornes ou dos furos das barras, um circulo ampliado aparece
   * acima do dedo (como a selecao de texto do celular). Desenhada logo depois do render (o canvas ainda tem a imagem).
   */
  function atualizarLupa(infoQuadro) {
    const g = ui.gesto;
    const L = ORG.lupa;
    if (!(g?.tipo === 'arrastarFio' && g.movido && (ui.toque || ehToque()) && ui.ponteiro)) {
      if (ui.lupa) tela.lupa?.(null);
      ui.lupa = null;
      return;
    }
    const p = ui.ponteiro;
    const cands = m3d.naTela(ui.onde).filter((c) => c.tipo === 'borne');
    const perto = cands.some((c) => Math.hypot(c.x - p.x, c.y - p.y) <= L.distanciaBornePx);
    if (!perto) {
      if (ui.lupa) tela.lupa?.(null);
      ui.lupa = null;
      return;
    }
    if (infoQuadro && infoQuadro.renderizou === false && ui.lupa) return; // sem quadro novo: a lupa fica como esta
    ui.lupa = { x: p.x, y: p.y, zoom: L.zoom, diametroPx: L.diametroPx, acimaPx: L.acimaDoDedoPx, snap: g.snap };
    tela.lupa?.({ ...ui.lupa, fonte: cena.renderer?.domElement ?? null, pontos: cands.filter((c) => Math.hypot(c.x - p.x, c.y - p.y) < L.diametroPx / L.zoom).map((c) => ({ x: c.x, y: c.y, alvo: c.id === g.snap, cheio: !!c.cheio })) });
  }

  cena.aoQuadro((dt, infoQuadro) => {
    if (!ui.onde || !close.ativo) return;
    const d = renderUi();
    atualizarEsmaecer(d);
    const temLayout = ui.onde !== QUADRO && !!m3d.layoutDe?.(ui.onde);
    if (bancadaDesenhada === null || close.emTransicao) bancadaDesenhada = bancadaDesenhada ?? temLayout;
    else if (temLayout !== bancadaDesenhada && reenquadrar()) bancadaDesenhada = temLayout;
    atualizarLupa(infoQuadro);
    medicao?.render(vmMedicao());
    const g = ui.gesto;
    if (g && !close.arrastar.ativo) cancelarGesto();
    else if (g?.tipo === 'decape') {
      const dur = (performance.now() - g.tPerf) / 1000;
      if (dur >= TOQUE_MAX_S) {
        const mm = mmDoDecape(dur);
        m3d.decapeAoVivo(g.fio, mm);
        const { idealMinMm, idealMaxMm, folgaMm } = regras.montagem.decape;
        tela.medidor({ mm, faixa: avaliarDecape(mm, regras), maxMm: Math.min(DECAPE_MAX_MM, 25), idealMin: idealMinMm, idealMax: idealMaxMm, okMin: idealMinMm - folgaMm, okMax: idealMaxMm + folgaMm });
      }
    } else if (g?.tipo === 'torcer') {
      const dur = (performance.now() - g.tPerf) / 1000;
      if (dur >= TOQUE_MAX_S) {
        const em = desc().emendas?.find((k) => `${ui.onde}/${k.id}` === g.id);
        const T = regras.montagem.emendas.torcida;
        const frac = Math.min(1, dur / (em?.torcaoS > 0 ? T.fitaMinS : T.torcaoMinS));
        const n = Math.floor(frac * 6);
        if (n > g.cliques && frac < 1) {
          g.cliques = n;
          som.tocar('cliqueCatraca');
        }
        tela.anelAperto({ x: g.x0, y: g.y0, frac });
      }
    } else if (g?.tipo === 'aperto') {
      const dur = (performance.now() - g.tPerf) / 1000;
      const frac = Math.min(1, dur / TEMPO_APERTO_S);
      m3d.apertoAoVivo(g.borne, frac);
      const n = Math.floor(frac * 7);
      if (n > g.cliques && frac < 1) {
        g.cliques = n;
        som.tocar('cliqueCatraca');
      }
      tela.anelAperto({ x: g.x0, y: g.y0, frac });
    }
    if (close.emTransicao) return (tela.marcadores([]), tela.seta?.(null));
    marcadores(d);
    setaDoDestino();
  });

  /**
   * Rodada 20: com uma ponta na mao (arrastando ou selecionada), se o borne de destino mais provavel (zoomLogica.
   * bornePrevisto: livre, da cor certa, o mais perto) esta fora da tela, uma seta na borda aponta para ele.
   */
  let setaAntes = '';
  function setaDoDestino() {
    const g = ui.gesto;
    const arrastando = g?.tipo === 'arrastarFio' && g.movido ? g.fio : null;
    const pontaId = arrastando ?? (typeof ui.selecionado === 'string' ? ui.selecionado : null);
    let info = null;
    if (pontaId && !ui.medicao) {
      const cands = m3d.naTela(ui.onde);
      const r = cena.renderer?.domElement?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
      // A ponta pode ter ficado atras da camera (zoom bem perto): conta do meio da tela, com a cor do fio.
      const fio = (estado().livre?.fios ?? []).find((f) => f.id === fioDaPontaId(pontaId));
      const ponta = cands.find((c) => (c.tipo === 'ponta' || c.tipo === 'fio') && c.id === pontaId) ?? (fio ? { x: r.left + r.width / 2, y: r.top + r.height / 2, cor: fio.cor } : null);
      if (ponta) {
        const de = arrastando && ui.ponteiro ? { ...ponta, x: ui.ponteiro.x, y: ui.ponteiro.y } : ponta;
        const b = bornePrevisto(cands.filter((c) => c.tipo === 'borne' && !motivoNaoLigar(c.id, pontaId)), de);
        const s = b ? setaNaBorda({ x: b.x, y: b.y, larg: r.width, alt: r.height, esq: r.left, topo: r.top, margem: 30 }) : null;
        if (s) info = { ...s, texto: b.rotulo ?? '', borne: b.id };
      }
    }
    const k = info ? `${Math.round(info.x)},${Math.round(info.y)},${Math.round(info.anguloGraus)}` : '';
    if (k === setaAntes) return;
    setaAntes = k;
    ui.seta = info;
    tela.seta?.(info);
  }

  return {
    entrar,
    sair,
    desfazer,
    armar,
    ferramenta,
    get onde() {
      return ui.onde;
    },
    get ativo() {
      return !!ui.onde;
    },
    /** Rodada 15: medindo no close ('multimetro' | 'detector' | null), limpar as pontas e medir num alvo pelo id (e2e). */
    get medicao() {
      return ui.medicao;
    },
    avisar,
    limparSondas: () => {
      ui.sondas = [];
      ui.medidaChave = null;
    },
    medirEm: (alvoId) => medirAlvo(m3d.naTela(ui.onde).find((c) => c.id === alvoId) ?? null),
    /** Rodada 19 (e2e): a lupa do toque ({ x, y, zoom, snap } ou null) e o seletor do rabicho. */
    lupa: () => (ui.lupa ? { ...ui.lupa } : null),
    /** Rodada 20 (e2e): a seta na borda ({ x, y, anguloGraus, borne } ou null) e os botoes de zoom. */
    seta: () => (ui.seta ? { ...ui.seta } : null),
    /** Rodada 21: sai do foco no conector (Esc); devolve se estava em foco. */
    sairDoFoco,
    /** Rodada 21 (e2e): foco num conector, chip e filtro por codigo, e o estado da bancada. */
    focarEmenda,
    tocarChip,
    filtrar: (id) => (ui.filtro = id),
    bancada: () => ({ ativa: naBancada(), foco: ui.focoEmenda, filtro: ui.filtro, layout: ui.onde ? m3d.layoutDe?.(ui.onde) ?? null : null, area: ui.onde ? areaBancada() : null, alturas: ui.onde ? tela.alturas() : null }),
    zoom: (id) => zoomBotao(id),
    rabicho: (acao, valor) => (acao ? seletorRabicho(acao, valor) : vmRabicho()),
    leitura: () => vmMedicao(),
    ui,
    /** QA: estado da UI do close e os alvos na tela (px do cliente) para clicar de verdade. */
    estadoDebug: () => ({
      onde: ui.onde,
      ferramenta: ui.ferramenta,
      selecionado: ui.selecionado,
      gesto: ui.gesto?.tipo ?? null,
      historico: ui.historico.length,
      armado: ui.armado?.chave ?? null,
      alvos: ui.onde ? m3d.naTela(ui.onde) : [],
      trilho: ui.onde === QUADRO ? m3d.centrosTrilho() : [],
      dica: ui.onde ? dicaAtual(desc()) : null,
    }),
    nomeFuncao,
    /** e2e: dica de um item como se o mouse estivesse em cima ({ tipo: 'fio', id }). */
    dicaDe: (item) => dicaDoItem(item),
    passarMouse: (item) => mostrarDicaItem(item, 4000),
    /** Rodada 18: o item da ajuda H sob (x, y) (ou sob o ultimo ponteiro). */
    itemSob: (x, y) => itemSobPonteiro(x != null ? { x, y } : ui.ponteiro),
  };
}
