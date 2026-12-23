// Editor de planta (tela propria, DOM + canvas 2D). A geometria e as regras ficam em src/jogo/planta/
// (puro); aqui so ponteiro, teclado, botoes e desenho.
import { desenharPlanta, fmtM2 } from './desenho.js';
import { criarVista, paraTela, paraCm, zoomEm, arrastar, enquadrar } from './vista.js';
import { analisarProjeto } from '../jogo/planta/analise.js';
import {
  adicionarParede, apagarParede, alterarParede, moverVertice, adicionarAbertura, alterarAbertura, apagarAbertura, posicaoNaParede,
  definirComodo, apagarComodo, definirBox, definirPeDireito, definirMobiliar, renomear, encaixar, ortogonal, paredeProxima,
  aberturaProxima, adicionarBloco, alterarBloco, apagarBloco, blocoProximo, criarHistorico, registrar, desfazer, refazer,
} from '../jogo/planta/projeto.js';
import { TIPOS_COMODO, PORTAS, VAOS, JANELAS, BOXES, PE_DIREITO, BALCAO, MEIA_PAREDE, ILHA, TIPOS_BLOCO, TIPOS_PAREDE, tipoParede, nomeBaixa, medidasAbertura } from '../jogo/planta/catalogo.js';
import { salvarProjeto, exportarProjeto, importarProjeto } from '../jogo/planta/armazenamento.js';
import { contem } from '../jogo/planta/geometria.js';

const ICONE = {
  selecionar: '<path d="M5 3l14 7-6 2-2 6z"/>',
  parede: '<path d="M3 6h18v4H3zM3 14h8v4H3zM13 14h8v4h-8z"/>',
  meia: '<path d="M3 12h18v8H3z"/><path d="M3 5h18" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>',
  balcao: '<path d="M2 8h20v3.5H2z"/><path d="M5 13h14v7H5z" fill="none" stroke="currentColor" stroke-width="2"/>',
  vao: '<path d="M2 20h5V4h10v16h5" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  pilar: '<path d="M8 3h8v18H8z"/><path d="M4 3h16M4 21h16" stroke="currentColor" stroke-width="2"/>',
  ilha: '<path d="M3 6h18v12H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 10h10v4H7z"/>',
  divisao: '<path d="M3 4h18v16H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 5v2.5M12 10.5v3M12 16.5V19" stroke="currentColor" stroke-width="2.4"/>',
  porta: '<path d="M5 20V4h9v16M5 20h15M14 4a10 10 0 0 1 0 16" fill="none" stroke="currentColor" stroke-width="2"/>',
  janela: '<path d="M3 8h18v8H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18" stroke="currentColor" stroke-width="2"/>',
  quadro: '<path d="M6 3h12v18H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 6l-3 6h3l-2 5 4-7h-3z"/>',
  comodo: '<path d="M3 3h18v18H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 15h10M7 11h6" stroke="currentColor" stroke-width="2"/>',
  box: '<path d="M4 4h12v12H4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 9l5-5M4 14l10-10M9 16l7-7" stroke="currentColor" stroke-width="1.5"/>',
  apagar: '<path d="M6 7h12l-1 14H7zM9 4h6l1 3H8z" fill="none" stroke="currentColor" stroke-width="2"/>',
};
const FERRAMENTAS = [
  ['selecionar', 'Mover'], ['parede', 'Parede'], ['meia', 'Meia\u2011par.', 'Meia-parede'], ['balcao', 'Balcão'], ['divisao', 'Divisão'],
  ['porta', 'Porta'], ['vao', 'Passag.', 'Passagem sem porta'], ['janela', 'Janela'], ['pilar', 'Pilar'], ['ilha', 'Ilha', 'Ilha de cozinha'],
  ['quadro', 'Quadro'], ['comodo', 'Cômodo'], ['box', 'Box'], ['apagar', 'Apagar'],
];
// Teclas 1-9: as mesmas de antes das ferramentas novas.
const TECLAS = ['selecionar', 'parede', 'divisao', 'porta', 'janela', 'quadro', 'comodo', 'box', 'apagar'];
// Ferramentas que desenham de ponto a ponto e o tipo de parede de cada uma (Parede: o escolhido na barra de baixo).
const TIPO_DA_FERRAMENTA = { divisao: 'divisao', meia: 'meia', balcao: 'balcao' };
const DICAS = {
  selecionar: 'Toque numa parede, porta, janela ou cômodo para editar. Arraste um vértice para mover; arraste o vazio para mover a vista.',
  parede: 'Toque ponto a ponto (ou arraste) para desenhar. Toque de novo no último ponto ou em Terminar para parar.',
  meia: 'Meia-parede (mureta) sem tampo: desenhe como a parede e ajuste a altura embaixo. Pode terminar solta dentro da casa.',
  balcao: 'Balcão com tampo de granito: desenhe como a parede e ajuste a altura embaixo. Pode terminar solto, para deixar passagem.',
  vao: 'Toque numa parede para abrir uma passagem sem porta; depois arraste para ajustar a posição.',
  pilar: 'Toque onde vai o pilar (encaixa nas paredes e nos cantos). Em Mover, arraste para ajustar.',
  ilha: 'Toque dentro da cozinha para pôr a ilha. Em Mover, arraste para ajustar. A tomada dela chega pelo piso.',
  divisao: 'Divisão sem parede (ex.: cozinha e sala abertas): desenhe como a parede, de parede a parede. Cada lado vira um cômodo com nome próprio.',
  porta: 'Toque numa parede para pôr a porta; depois arraste para ajustar a posição.',
  janela: 'Toque numa parede para pôr a janela; depois arraste para ajustar a posição.',
  quadro: 'Toque numa parede para pôr o quadro de distribuição (centro a 150 cm do piso).',
  comodo: 'Toque dentro de um cômodo fechado e escolha o tipo.',
  box: 'Toque perto do canto do banheiro onde vai o box.',
  apagar: 'Toque no que quer apagar (porta, janela, parede, box ou tipo do cômodo).',
};
const ESPESSURAS = Object.entries(TIPOS_PAREDE).map(([id, t]) => [id, t.nome, t.campos]);

const el = (tag, attrs = {}, filhos = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'texto') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of [].concat(filhos)) if (f) e.append(f);
  return e;
};
const icone = (nome) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">${ICONE[nome]}</svg>`;

/**
 * raiz: elemento (fica escondido ate abrir). storage: o do navegador ou null.
 * aoVoltar(): volta para a lista de projetos. aoConstruir(projeto): planta valida -> casa 3D.
 */
export function criarEditor(raiz, { storage, aoVoltar, aoConstruir }) {
  let hist = null;
  let ferramenta = 'parede';
  let selecao = null; // { tipo: 'parede' | 'abertura' | 'comodo', id }
  let hover = null;
  let mira = null;
  let cadeia = null; // ponto atual da parede ponto a ponto
  let inicioCadeia = null;
  let previa = null;
  let destaques = new Set();
  let opcoes = { espessura: 'externa', alturaBalcao: BALCAO.alturaPadraoCm, alturaMeia: MEIA_PAREDE.alturaPadraoCm, alturaIlha: ILHA.alturaPadraoCm, pilar: { larguraCm: 20, profundidadeCm: 20 }, ilha: { larguraCm: 180, profundidadeCm: 90 }, vao: 'v90', porta: 'p80', janela: 'correr120', box: { larguraCm: 90, profundidadeCm: 90 } };
  const desenhaParede = () => ferramenta === 'parede' || ferramenta in TIPO_DA_FERRAMENTA;
  const tipoDesenho = () => TIPO_DA_FERRAMENTA[ferramenta] ?? opcoes.espessura;
  /** Campos da parede que o desenho cria agora (balcao e meia-parede levam a altura escolhida). */
  const camposDesenho = () => {
    const t = tipoDesenho();
    const alturaCm = t === 'balcao' ? opcoes.alturaBalcao : t === 'meia' ? opcoes.alturaMeia : null;
    return alturaCm ? { ...TIPOS_PAREDE[t].campos, alturaCm } : TIPOS_PAREDE[t].campos;
  };
  const espessuraDesenho = () => ({ externa: 15, interna: 12, divisao: 0, meia: BALCAO.espessuraCm, balcao: BALCAO.espessuraCm })[tipoDesenho()];
  let vista = criarVista();
  let arrastando = false; // analise leve (sem mobilia) durante arrasto
  let cacheAnalise = { p: null, leve: null, a: null };
  let toque = false;

  // ---------- DOM ----------
  const nome = el('input', { class: 'ed-nome', maxlength: 60, 'aria-label': 'Nome do projeto', spellcheck: 'false' });
  const salvo = el('span', { class: 'ed-salvo', 'aria-live': 'polite' });
  const bt = (acao, rotulo, titulo, classe = 'ed-bt') => el('button', { type: 'button', class: classe, 'data-acao': acao, title: titulo, 'aria-label': titulo, html: rotulo });
  const btPend = bt('pendencias', '<span aria-hidden="true">⚠</span> <b>0</b>', 'Pendências', 'ed-bt ed-pend');
  const topo = el('header', { class: 'ed-topo' }, [
    bt('voltar', '‹', 'Voltar aos projetos'), nome, salvo,
    el('div', { class: 'ed-topo-acoes' }, [
      bt('desfazer', '↶', 'Desfazer (Ctrl+Z)'), bt('refazer', '↷', 'Refazer (Ctrl+Y)'), bt('enquadrar', '⤢', 'Enquadrar a planta'),
      bt('casa', '⚙', 'Pé-direito e mobília'), bt('exportar', '⇩', 'Exportar .json'), bt('importar', '⇧', 'Importar .json'),
      btPend, bt('construir', 'Construir', 'Construir a casa em 3D', 'botao ed-construir'),
    ]),
  ]);
  const barra = el('nav', { class: 'ed-ferramentas', 'aria-label': 'Ferramentas' });
  const botoesFerr = {};
  for (const [id, rot, titulo = rot] of FERRAMENTAS) {
    const b = el('button', { type: 'button', class: 'ed-ferr', 'data-ferramenta': id, 'aria-label': titulo, title: titulo, html: `${icone(id)}<span>${rot}</span>` });
    b.addEventListener('click', () => escolher(id));
    botoesFerr[id] = b;
    barra.append(b);
  }
  const canvas = el('canvas', { class: 'ed-canvas', 'aria-label': 'Planta baixa' });
  const dica = el('div', { class: 'ed-dica' });
  const popup = el('div', { class: 'ed-popup', hidden: true });
  const area = el('div', { class: 'ed-area' }, [canvas, dica, popup]);
  const barraOpcoes = el('div', { class: 'ed-opcoes' });
  const listaPend = el('div', { class: 'ed-lista' });
  const painelPend = el('aside', { class: 'ed-painel', hidden: true, 'aria-label': 'Pendências' }, [
    el('div', { class: 'ed-painel-topo' }, [el('h2', { texto: 'Pendências' }), el('button', { type: 'button', class: 'ed-bt', 'aria-label': 'Fechar', texto: '×', onclick: () => abrirPainel(null) })]),
    listaPend,
  ]);
  const peInput = el('input', { type: 'range', min: PE_DIREITO.min, max: PE_DIREITO.max, step: 5, 'aria-label': 'Pé-direito' });
  const peValor = el('output');
  const mobInput = el('input', { type: 'checkbox' });
  const resumo = el('p', { class: 'ed-resumo' });
  const painelCasa = el('aside', { class: 'ed-painel', hidden: true, 'aria-label': 'Casa' }, [
    el('div', { class: 'ed-painel-topo' }, [el('h2', { texto: 'Casa' }), el('button', { type: 'button', class: 'ed-bt', 'aria-label': 'Fechar', texto: '×', onclick: () => abrirPainel(null) })]),
    el('label', { class: 'ed-campo' }, [el('span', { texto: 'Pé-direito' }), peInput, peValor]),
    el('label', { class: 'ed-campo ed-check' }, [mobInput, el('span', { texto: 'Mobiliar automaticamente' })]),
    resumo,
  ]);
  const aviso = el('div', { class: 'ed-aviso', role: 'status', hidden: true });
  const arquivo = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const caixa = el('div', { class: 'editor' }, [topo, barra, area, barraOpcoes, painelPend, painelCasa, aviso, arquivo]);
  raiz.append(caixa);
  const ctx = canvas.getContext('2d');

  // ---------- estado ----------
  const projeto = () => hist.atual;
  function analise() {
    const p = projeto();
    if (cacheAnalise.p !== p || cacheAnalise.leve !== arrastando) {
      cacheAnalise = { p, leve: arrastando, a: analisarProjeto(arrastando ? { ...p, mobiliar: false } : p) };
    }
    return cacheAnalise.a;
  }
  let timerSalvar = 0;
  function aplicar(novo, { historico = true } = {}) {
    if (!novo || novo === hist.atual) return;
    hist = historico ? registrar(hist, novo) : { ...hist, atual: novo };
    destaques = new Set([...destaques].filter((id) => analise().pendencias.some((p) => p.id === id)));
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(salvarAgora, 250);
    atualizarUi();
  }
  function salvarAgora() {
    clearTimeout(timerSalvar);
    if (!hist) return;
    const ok = salvarProjeto(storage, hist.atual);
    salvo.textContent = ok ? 'Salvo' : 'Sem armazenamento: exporte o .json';
    salvo.classList.toggle('erro', !ok);
  }
  /** Confirma um arrasto: o projeto do comeco vai para o historico. */
  function confirmar(base) {
    arrastando = false;
    if (hist.atual !== base) hist = { passado: [...hist.passado, base].slice(-100), atual: hist.atual, futuro: [] };
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(salvarAgora, 250);
    atualizarUi();
  }

  let avisoTimer = 0;
  function avisar(texto, erro = false) {
    aviso.textContent = texto;
    aviso.hidden = false;
    aviso.classList.toggle('erro', erro);
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => (aviso.hidden = true), 2600);
  }

  // ---------- desenho ----------
  let pedido = 0;
  let w = 1, h = 1;
  function medir() {
    const r = area.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function desenhar() {
    pedido = 0;
    if (!hist || caixa.hidden) return;
    const a = analise();
    desenharPlanta(ctx, w, h, vista, projeto(), a, {
      ferramenta, selecao, hover, cadeia, previa, mira, destaques, pendencias: a.pendencias,
      mostrarVertices: ferramenta === 'selecionar' || desenhaParede(),
    });
  }
  const pedirDesenho = () => {
    if (!pedido) pedido = requestAnimationFrame(desenhar);
  };
  const observador = window.ResizeObserver ? new ResizeObserver(() => (medir(), pedirDesenho())) : null;
  observador?.observe(area);
  window.addEventListener('resize', () => (medir(), pedirDesenho()));

  function enquadrarTudo() {
    const p = projeto();
    const pts = p.paredes.flatMap((q) => [[q.x1, q.z1], [q.x2, q.z2]]);
    const bb = pts.length
      ? { x1: Math.min(...pts.map((q) => q[0])), z1: Math.min(...pts.map((q) => q[1])), x2: Math.max(...pts.map((q) => q[0])), z2: Math.max(...pts.map((q) => q[1])) }
      : { x1: 0, z1: 0, x2: 800, z2: 600 };
    vista = enquadrar(bb, w, h - 26, toque ? 28 : 48); // 26 px: a dica no rodape
    pedirDesenho();
  }

  // ---------- interface (barra de opcoes, pendencias, topo) ----------
  const chip = (texto, ativo, fn, extra = '') => el('button', { type: 'button', class: `ed-chip${ativo ? ' ativo' : ''} ${extra}`, 'aria-pressed': ativo ? 'true' : 'false', texto, onclick: fn });
  function opcoesUi() {
    const a = analise();
    const lista = [];
    const sel = selecao;
    if (sel?.tipo === 'parede') {
      const p = projeto().paredes.find((q) => q.id === sel.id);
      if (!p) return [];
      const atual = tipoParede(p);
      lista.push(el('span', { class: 'ed-rot', texto: 'Parede' }));
      for (const [id, rot, campos] of ESPESSURAS) lista.push(chip(rot, atual === id, () => aplicar(alterarParede(projeto(), p.id, campos))));
      if (p.balcao) lista.push(controleAltura(p.alturaCm, (cm) => aplicar(alterarParede(projeto(), p.id, { alturaCm: cm })), atual === 'meia' ? MEIA_PAREDE : BALCAO, nomeBaixa(p).de));
      lista.push(chip('Apagar', false, () => apagarSelecao(), 'perigo'));
    } else if (sel?.tipo === 'abertura') {
      const ab = a.aberturas.find((q) => q.id === sel.id);
      if (!ab) return [];
      if (ab.tipo === 'porta') {
        for (const [id, m] of Object.entries(PORTAS)) lista.push(chip(String(m.larguraCm), ab.modelo === id, () => trocarModelo(ab, id)));
        lista.push(chip(`Dobradiça: ${ab.dobradica === 'direita' ? 'direita' : 'esquerda'}`, false, () => aplicar(alterarAbertura(projeto(), ab.id, { dobradica: ab.dobradica === 'direita' ? 'esquerda' : 'direita' }))));
        const lado = ab.lado ?? ab.ladoDentro ?? 1;
        const dentro = ab.ladoDentro == null || lado === ab.ladoDentro;
        lista.push(chip(dentro ? 'Abre para dentro' : 'Abre para fora', false, () => aplicar(alterarAbertura(projeto(), ab.id, { lado: -lado }))));
      } else if (ab.tipo === 'vao') {
        for (const [id, m] of Object.entries(VAOS)) lista.push(chip(m.nome, ab.modelo === id, () => trocarModelo(ab, id)));
      } else if (ab.tipo === 'janela') {
        for (const [id, m] of Object.entries(JANELAS)) lista.push(chip(m.nome, ab.modelo === id, () => trocarModelo(ab, id)));
      } else {
        lista.push(el('span', { class: 'ed-rot', texto: 'Quadro · centro a 150 cm' }));
        lista.push(chip('Virar para o outro lado', false, () => aplicar(alterarAbertura(projeto(), ab.id, { lado: -(ab.lado ?? 1) }))));
      }
      lista.push(chip('Apagar', false, () => apagarSelecao(), 'perigo'));
    } else if (sel?.tipo === 'bloco') {
      const b = (projeto().blocos ?? []).find((q) => q.id === sel.id);
      if (!b) return [];
      lista.push(...opcoesBloco(b.tipo, b, (campos) => aplicar(alterarBloco(projeto(), b.id, campos))));
      lista.push(chip('Apagar', false, () => apagarSelecao(), 'perigo'));
    } else if (sel?.tipo === 'comodo') {
      const c = a.comodos.find((k) => k.regiaoId === sel.id);
      if (!c) return [];
      for (const [id, t] of Object.entries(TIPOS_COMODO)) lista.push(chip(t.nome, c.tipo === id, () => marcarTipo(c.regiao.centro, id)));
      if (c.tipo === 'banheiro' && c.etiqueta?.box) {
        const b = c.etiqueta.box;
        for (const t of BOXES) lista.push(chip(`Box ${t.larguraCm}×${t.profundidadeCm}`, b.larguraCm === t.larguraCm && b.profundidadeCm === t.profundidadeCm, () => aplicar(definirBox(projeto(), c.etiqueta.id, { ...b, ...t }))));
        lista.push(chip('Girar box', false, () => aplicar(definirBox(projeto(), c.etiqueta.id, { ...b, larguraCm: b.profundidadeCm, profundidadeCm: b.larguraCm }))));
      }
      if (c.etiqueta) lista.push(chip('Tirar tipo', false, () => (aplicar(apagarComodo(projeto(), c.etiqueta.id)), (selecao = null), atualizarUi()), 'perigo'));
    } else if (ferramenta === 'parede') {
      for (const id of ['externa', 'interna']) lista.push(chip(TIPOS_PAREDE[id].nome, opcoes.espessura === id, () => ((opcoes.espessura = id), atualizarUi())));
      if (cadeia) lista.push(chip('Terminar', false, () => terminarCadeia(), 'forte'));
    } else if (ferramenta === 'balcao' || ferramenta === 'meia') {
      const meia = ferramenta === 'meia';
      const campo = meia ? 'alturaMeia' : 'alturaBalcao';
      lista.push(el('span', { class: 'ed-rot', texto: meia ? 'Meia-parede sem tampo' : 'Balcão com tampo' }));
      lista.push(controleAltura(opcoes[campo], (cm) => ((opcoes[campo] = cm), atualizarUi()), meia ? MEIA_PAREDE : BALCAO, meia ? 'da meia-parede' : 'do balcão'));
      if (cadeia) lista.push(chip('Terminar', false, () => terminarCadeia(), 'forte'));
    } else if (ferramenta === 'pilar') {
      lista.push(...opcoesBloco('pilar', opcoes.pilar, (campos) => ((opcoes.pilar = { ...opcoes.pilar, ...campos }), atualizarUi())));
    } else if (ferramenta === 'ilha') {
      lista.push(...opcoesBloco('ilha', { ...opcoes.ilha, alturaCm: opcoes.alturaIlha }, ({ alturaCm, ...med }) => {
        if (alturaCm) opcoes.alturaIlha = alturaCm;
        opcoes.ilha = { ...opcoes.ilha, ...med };
        atualizarUi();
      }));
    } else if (ferramenta === 'vao') {
      for (const [id, m] of Object.entries(VAOS)) lista.push(chip(m.nome, opcoes.vao === id, () => ((opcoes.vao = id), atualizarUi())));
    } else if (ferramenta === 'divisao') {
      lista.push(el('span', { class: 'ed-rot', texto: 'Divisão sem parede · tracejada' }));
      if (cadeia) lista.push(chip('Terminar', false, () => terminarCadeia(), 'forte'));
    } else if (ferramenta === 'porta') {
      for (const [id, m] of Object.entries(PORTAS)) lista.push(chip(m.nome, opcoes.porta === id, () => ((opcoes.porta = id), atualizarUi())));
    } else if (ferramenta === 'janela') {
      for (const [id, m] of Object.entries(JANELAS)) lista.push(chip(m.nome, opcoes.janela === id, () => ((opcoes.janela = id), atualizarUi())));
    } else if (ferramenta === 'box') {
      for (const t of BOXES) lista.push(chip(`${t.larguraCm}×${t.profundidadeCm}`, opcoes.box.larguraCm === t.larguraCm && opcoes.box.profundidadeCm === t.profundidadeCm, () => ((opcoes.box = { ...t }), atualizarUi())));
      lista.push(chip('Girar', false, () => ((opcoes.box = { larguraCm: opcoes.box.profundidadeCm, profundidadeCm: opcoes.box.larguraCm }), atualizarUi())));
    }
    return lista;
  }

  /** Tamanhos do pilar ou da ilha (em qualquer sentido), Girar e, na ilha, a altura. */
  function opcoesBloco(tipo, atual, mudar) {
    const t = TIPOS_BLOCO[tipo];
    const lista = [el('span', { class: 'ed-rot', texto: t.nome })];
    const emPe = atual.profundidadeCm > atual.larguraCm;
    for (const [a, b] of t.tamanhos) {
      const [menor, maior] = [Math.min(a, b), Math.max(a, b)];
      const [larguraCm, profundidadeCm] = emPe ? [menor, maior] : [maior, menor];
      lista.push(chip(`${a}×${b}`, atual.larguraCm === larguraCm && atual.profundidadeCm === profundidadeCm, () => mudar({ larguraCm, profundidadeCm })));
    }
    if (atual.larguraCm !== atual.profundidadeCm) lista.push(chip('Girar', false, () => mudar({ larguraCm: atual.profundidadeCm, profundidadeCm: atual.larguraCm })));
    if (tipo === 'ilha') lista.push(controleAltura(atual.alturaCm, (alturaCm) => mudar({ alturaCm }), ILHA, 'da ilha'));
    return lista;
  }

  /** Altura da parede baixa ou da ilha: deslizante na faixa dela (passo de 5). */
  function controleAltura(valor, aoMudar, faixa = BALCAO, de = 'do balcão') {
    const out = el('output', { texto: `${valor} cm` });
    const r = el('input', { type: 'range', min: faixa.alturaMinCm, max: faixa.alturaMaxCm, step: 5, value: valor, 'aria-label': `Altura ${de}`, 'data-campo': 'altura-balcao' });
    r.addEventListener('input', () => (out.textContent = `${r.value} cm`));
    r.addEventListener('change', () => aoMudar(Number(r.value)));
    return el('label', { class: 'ed-campo ed-altura' }, [el('span', { texto: 'Altura' }), r, out]);
  }

  function trocarModelo(ab, modelo) {
    const L = medidasAbertura({ ...ab, modelo }).larguraCm;
    const c = posicaoNaParede(analise(), ab.paredeId, ab.centro, L, ab.id);
    aplicar(alterarAbertura(projeto(), ab.id, c == null ? { modelo } : { modelo, centro: c }));
    if (c == null) avisar('Não cabe nesta parede: veja a pendência.', true);
  }

  function atualizarUi() {
    if (!hist) return;
    const a = analise();
    const p = projeto();
    if (document.activeElement !== nome) nome.value = p.nome;
    for (const [id, b] of Object.entries(botoesFerr)) b.classList.toggle('ativo', id === ferramenta);
    topo.querySelector('[data-acao="desfazer"]').disabled = !hist.passado.length;
    topo.querySelector('[data-acao="refazer"]').disabled = !hist.futuro.length;
    btPend.querySelector('b').textContent = String(a.pendencias.length);
    btPend.classList.toggle('ok', !a.pendencias.length);
    barraOpcoes.replaceChildren(...opcoesUi());
    barraOpcoes.hidden = !barraOpcoes.children.length;
    dica.textContent = `${DICAS[ferramenta]}  ·  ${a.comodos.length} cômodo(s), ${fmtM2(a.areaTotalM2)}`;
    // pendencias
    listaPend.replaceChildren(
      ...(a.pendencias.length
        ? a.pendencias.map((pd) => el('button', { type: 'button', class: `ed-item${destaques.has(pd.id) ? ' destaque' : ''}`, texto: pd.mensagem, onclick: () => mostrarPendencia(pd) }))
        : [el('p', { class: 'ed-ok', texto: 'Tudo certo: a planta pode ser construída.' })]),
    );
    peInput.value = p.peDireitoCm;
    peValor.textContent = `${p.peDireitoCm} cm`;
    mobInput.checked = p.mobiliar !== false;
    resumo.textContent = `${a.comodos.filter((c) => c.tipo).length} cômodo(s) com tipo · ${fmtM2(a.areaTotalM2)} de área útil · ${a.aberturas.filter((x) => x.tipo === 'porta').length} porta(s), ${a.aberturas.filter((x) => x.tipo === 'janela').length} janela(s).`;
    pedirDesenho();
  }

  function abrirPainel(qual) {
    painelPend.hidden = qual !== 'pendencias';
    painelCasa.hidden = qual !== 'casa';
  }

  function mostrarPendencia(pd) {
    destaques = new Set([pd.id]);
    const al = pd.alvo;
    let pt = al.x != null ? { x: al.x, z: al.z } : null;
    if (al.tipo === 'abertura') {
      const ab = analise().aberturas.find((q) => q.id === al.id);
      if (ab?.eixo) pt = ab.eixo === 'x' ? { x: ab.centro, z: ab.linha } : { x: ab.linha, z: ab.centro };
      selecao = { tipo: 'abertura', id: al.id };
    } else if (al.tipo === 'bloco') selecao = { tipo: 'bloco', id: al.id };
    else if (al.tipo === 'regiao') selecao = { tipo: 'comodo', id: al.regiaoId };
    if (pt) {
      const s = paraTela(vista, pt.x, pt.z);
      vista = arrastar(vista, w / 2 - s.x, h / 2 - s.y);
    }
    if (toque) abrirPainel(null);
    atualizarUi();
  }

  // ---------- acoes ----------
  function escolher(id) {
    ferramenta = id;
    terminarCadeia(false);
    selecao = null;
    previa = null;
    fecharPopup();
    atualizarUi();
  }
  function terminarCadeia(redesenhar = true) {
    cadeia = null;
    inicioCadeia = null;
    previa = null;
    if (redesenhar) atualizarUi();
  }
  function apagarSelecao() {
    if (!selecao) return;
    if (selecao.tipo === 'parede') aplicar(apagarParede(projeto(), selecao.id));
    else if (selecao.tipo === 'abertura') aplicar(apagarAbertura(projeto(), selecao.id));
    else if (selecao.tipo === 'bloco') aplicar(apagarBloco(projeto(), selecao.id));
    else if (selecao.tipo === 'comodo') {
      const c = analise().comodos.find((k) => k.regiaoId === selecao.id);
      if (c?.etiqueta) aplicar(apagarComodo(projeto(), c.etiqueta.id));
    }
    selecao = null;
    atualizarUi();
  }
  function marcarTipo(pt, tipo) {
    const r = definirComodo(projeto(), analise(), pt.x, pt.z, tipo);
    aplicar(r.projeto);
    if (tipo === 'banheiro' && !analise().comodos.find((c) => c.etiqueta?.id === r.id)?.etiqueta?.box) avisar('Banheiro marcado: agora use a ferramenta Box num canto.');
  }
  function fecharPopup() {
    popup.hidden = true;
    popup.replaceChildren();
  }
  function popupTipos(px, py, cm) {
    popup.replaceChildren(
      el('div', { class: 'ed-popup-titulo', texto: 'Tipo do cômodo' }),
      ...Object.entries(TIPOS_COMODO).map(([id, t]) => chip(t.nome, false, () => (marcarTipo(cm, id), fecharPopup()))),
    );
    popup.hidden = false;
    const r = popup.getBoundingClientRect();
    popup.style.left = `${Math.max(6, Math.min(w - r.width - 6, px - r.width / 2))}px`;
    popup.style.top = `${Math.max(6, Math.min(h - r.height - 6, py + 14))}px`;
  }

  function colocarAbertura(tipo, cm) {
    const a = analise();
    const alvo = paredeProxima(projeto(), cm.x, cm.z, tolCm(), (p) => !p.virtual);
    if (!alvo) return avisar('Toque em cima de uma parede.', true);
    if (alvo.parede.balcao) return avisar(`Porta, janela, passagem e quadro não vão ${nomeBaixa(alvo.parede).em}.`, true);
    const modelo = tipo === 'porta' ? opcoes.porta : tipo === 'vao' ? opcoes.vao : tipo === 'janela' ? opcoes.janela : 'qd';
    const L = medidasAbertura({ tipo, modelo }).larguraCm;
    const centro = posicaoNaParede(a, alvo.parede.id, alvo.t, L);
    if (centro == null) return avisar('Não cabe nesta parede.', true);
    if (tipo === 'quadro' && a.quadros.length) return avisar('A casa já tem um quadro: apague o outro antes.', true);
    let r = adicionarAbertura(projeto(), { tipo, modelo, paredeId: alvo.parede.id, centro, ...(tipo === 'porta' ? { dobradica: 'esquerda' } : {}) });
    // lado padrao: porta abre para dentro; quadro virado para o lado de dentro
    const ab = analisarProjeto({ ...r.projeto, mobiliar: false }).aberturas.find((q) => q.id === r.id);
    let lado = 1;
    if (tipo === 'porta') lado = ab?.ladoDentro ?? 1;
    else if (tipo === 'quadro') lado = ab?.lados?.[1] === 'exterior' ? -1 : 1;
    if (tipo !== 'janela' && tipo !== 'vao') r = { ...r, projeto: alterarAbertura(r.projeto, r.id, { lado }) };
    aplicar(r.projeto);
    selecao = { tipo: 'abertura', id: r.id };
    atualizarUi();
    return r.id;
  }

  /** Pilar ou ilha com o centro no ponto tocado (o pilar encaixa em canto e eixo de parede). */
  function colocarBloco(tipo, cm) {
    const pt = tipo === 'pilar' ? encaixar(projeto(), cm.x, cm.z, tolCm()) : cm;
    const r = adicionarBloco(projeto(), { tipo, x: pt.x, z: pt.z, ...opcoes[tipo], ...(tipo === 'ilha' ? { alturaCm: opcoes.alturaIlha } : {}) });
    aplicar(r.projeto);
    selecao = { tipo: 'bloco', id: r.id };
    const pd = analise().pendencias.find((p) => p.alvo.tipo === 'bloco' && p.alvo.id === r.id);
    if (pd) avisar(pd.mensagem, true);
    atualizarUi();
  }

  function cliqueApagar(cm) {
    const a = analise();
    const bl = blocoProximo(projeto(), cm.x, cm.z);
    if (bl) return aplicar(apagarBloco(projeto(), bl.id));
    const ab = aberturaProxima(a, cm.x, cm.z, tolCm());
    if (ab) return aplicar(apagarAbertura(projeto(), ab.id));
    const p = paredeProxima(projeto(), cm.x, cm.z, tolCm());
    if (p) return aplicar(apagarParede(projeto(), p.parede.id));
    const c = a.comodos.find((k) => k.regiao.interior.some((r) => contem(r, cm.x, cm.z)));
    if (c?.box && contem({ x1: c.box.x, z1: c.box.z, x2: c.box.x + c.box.larguraCm, z2: c.box.z + c.box.profundidadeCm }, cm.x, cm.z)) return aplicar(definirBox(projeto(), c.etiqueta.id, null));
    if (c?.etiqueta) return aplicar(apagarComodo(projeto(), c.etiqueta.id));
    avisar('Nada para apagar aqui.');
  }

  function cliqueBox(cm) {
    const a = analise();
    const c = a.comodos.find((k) => k.regiao.interior.some((r) => contem(r, cm.x, cm.z)));
    if (!c || c.tipo !== 'banheiro') return avisar('O box vai dentro de um banheiro (marque o tipo com a ferramenta Cômodo).', true);
    const b = opcoes.box;
    aplicar(definirBox(projeto(), c.etiqueta.id, { x: cm.x - b.larguraCm / 2, z: cm.z - b.profundidadeCm / 2, ...b }));
    if (!analise().comodos.find((k) => k.regiaoId === c.regiaoId)?.box) avisar('Esse box não cabe num canto deste banheiro.', true);
  }

  function tocarParede(pt) {
    if (!cadeia) {
      cadeia = pt;
      inicioCadeia = pt;
      return atualizarUi();
    }
    if (pt.x === cadeia.x && pt.z === cadeia.z) return terminarCadeia();
    const fim = ortogonal(cadeia, pt);
    const r = adicionarParede(projeto(), cadeia, fim, camposDesenho());
    aplicar(r.projeto);
    if (inicioCadeia && fim.x === inicioCadeia.x && fim.z === inicioCadeia.z) return terminarCadeia();
    cadeia = fim;
    atualizarUi();
  }

  // ---------- ponteiro ----------
  const TOL_PX = () => (toque ? 22 : 12);
  const tolCm = () => TOL_PX() / vista.escala;
  const ponteiros = new Map();
  let gesto = null;
  let espaco = false;
  const posDe = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function verticeSob(cm) {
    let melhor = null;
    for (const n of analise().nos.values()) {
      const d = Math.hypot(n.x - cm.x, n.z - cm.z);
      if (d <= tolCm() && (!melhor || d < melhor.d)) melhor = { x: n.x, z: n.z, d };
    }
    return melhor;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') toque = true;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* sem captura */
    }
    const p = posDe(e);
    ponteiros.set(e.pointerId, p);
    fecharPopup();
    if (ponteiros.size === 2) {
      // pinca: cancela o que estava em andamento (arrasto volta ao comeco)
      if (gesto?.base) hist = { ...hist, atual: gesto.base };
      arrastando = false;
      const [a, b] = [...ponteiros.values()];
      gesto = { tipo: 'pinca', dist: Math.hypot(a.x - b.x, a.y - b.y), meio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      previa = null;
      return pedirDesenho();
    }
    if (ponteiros.size > 2) return;
    const cm = paraCm(vista, p.x, p.y);
    if (e.button === 1 || e.button === 2 || espaco) {
      gesto = { tipo: 'pan', ultimo: p };
      return;
    }
    if (ferramenta === 'selecionar') {
      const v = verticeSob(cm);
      if (v) {
        gesto = { tipo: 'vertice', de: v, base: projeto(), inicio: p };
        hover = { tipo: 'vertice', x: v.x, z: v.z };
        return;
      }
      const ab = aberturaProxima(analise(), cm.x, cm.z, tolCm());
      if (ab) {
        selecao = { tipo: 'abertura', id: ab.id };
        gesto = { tipo: 'abertura', id: ab.id, base: projeto(), baseAnalise: analise(), inicio: p };
        return atualizarUi();
      }
      const bl = blocoProximo(projeto(), cm.x, cm.z, toque ? tolCm() / 2 : 0);
      if (bl) {
        selecao = { tipo: 'bloco', id: bl.id };
        gesto = { tipo: 'bloco', id: bl.id, bloco: bl, base: projeto(), inicio: p, cm };
        return atualizarUi();
      }
      gesto = { tipo: 'toque-ou-pan', inicio: p, ultimo: p, cm };
      return;
    }
    if (desenhaParede()) {
      gesto = { tipo: 'parede', a: encaixar(projeto(), cm.x, cm.z, tolCm()), inicio: p };
      return;
    }
    gesto = { tipo: 'toque-ou-pan', inicio: p, ultimo: p, cm };
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = posDe(e);
    if (ponteiros.has(e.pointerId)) ponteiros.set(e.pointerId, p);
    const cm = paraCm(vista, p.x, p.y);
    if (gesto?.tipo === 'pinca' && ponteiros.size >= 2) {
      const [a, b] = [...ponteiros.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      vista = arrastar(zoomEm(vista, gesto.meio.x, gesto.meio.y, dist / Math.max(1, gesto.dist)), meio.x - gesto.meio.x, meio.y - gesto.meio.y);
      gesto.dist = dist;
      gesto.meio = meio;
      return pedirDesenho();
    }
    if (gesto?.tipo === 'pan') {
      vista = arrastar(vista, p.x - gesto.ultimo.x, p.y - gesto.ultimo.y);
      gesto.ultimo = p;
      return pedirDesenho();
    }
    if (gesto?.tipo === 'toque-ou-pan') {
      if (Math.hypot(p.x - gesto.inicio.x, p.y - gesto.inicio.y) > 8) gesto.tipo = 'pan';
      return;
    }
    if (gesto?.tipo === 'vertice') {
      arrastando = true;
      hist = { ...hist, atual: moverVertice(gesto.base, gesto.de, cm) };
      return pedirDesenho();
    }
    if (gesto?.tipo === 'abertura') {
      const ab = gesto.baseAnalise.aberturas.find((q) => q.id === gesto.id);
      if (ab?.eixo) {
        arrastando = true;
        const c = posicaoNaParede(gesto.baseAnalise, ab.paredeId, ab.eixo === 'x' ? cm.x : cm.z, ab.larguraCm, ab.id);
        if (c != null) hist = { ...hist, atual: alterarAbertura(gesto.base, ab.id, { centro: c }) };
      }
      return pedirDesenho();
    }
    if (gesto?.tipo === 'bloco') {
      if (!gesto.arrastou && Math.hypot(p.x - gesto.inicio.x, p.y - gesto.inicio.y) <= 6) return;
      gesto.arrastou = true;
      arrastando = true;
      let x = gesto.bloco.x + cm.x - gesto.cm.x, z = gesto.bloco.z + cm.z - gesto.cm.z;
      if (gesto.bloco.tipo === 'pilar') ({ x, z } = encaixar(gesto.base, x, z, tolCm() / 2));
      hist = { ...hist, atual: alterarBloco(gesto.base, gesto.id, { x, z }) };
      return pedirDesenho();
    }
    if (gesto?.tipo === 'parede') {
      const b = encaixar(projeto(), cm.x, cm.z, tolCm());
      if (Math.hypot(p.x - gesto.inicio.x, p.y - gesto.inicio.y) > 10) gesto.arrastou = true;
      previa = gesto.arrastou ? { a: gesto.a, b: ortogonal(gesto.a, b), espessura: espessuraDesenho() } : null;
      mira = b;
      return pedirDesenho();
    }
    // sem botao: hover/mira (mouse)
    if (e.pointerType === 'mouse') {
      if (desenhaParede()) {
        mira = encaixar(projeto(), cm.x, cm.z, tolCm());
        previa = cadeia ? { a: cadeia, b: ortogonal(cadeia, mira), espessura: espessuraDesenho() } : null;
      } else {
        mira = null;
        const v = ferramenta === 'selecionar' ? verticeSob(cm) : null;
        const pp = !v && ['selecionar', 'apagar', 'porta', 'vao', 'janela', 'quadro'].includes(ferramenta) ? paredeProxima(projeto(), cm.x, cm.z, tolCm()) : null;
        hover = v ? { tipo: 'vertice', x: v.x, z: v.z } : pp ? { tipo: 'parede', id: pp.parede.id } : null;
      }
      pedirDesenho();
    }
  });

  function fimPonteiro(e) {
    const p = ponteiros.get(e.pointerId) ?? posDe(e);
    ponteiros.delete(e.pointerId);
    if (!gesto) return;
    if (gesto.tipo === 'pinca') {
      if (ponteiros.size === 0) gesto = null;
      return;
    }
    const g = gesto;
    gesto = null;
    const cm = paraCm(vista, p.x, p.y);
    if (e.type === 'pointercancel') {
      if (g.base) hist = { ...hist, atual: g.base };
      arrastando = false;
      previa = null;
      return atualizarUi();
    }
    if (g.tipo === 'bloco' && !g.arrastou) return;
    if (g.tipo === 'vertice' && hist.atual === g.base) {
      // toque sem arrastar num canto com pilar: seleciona o pilar
      const bl = blocoProximo(projeto(), cm.x, cm.z);
      if (bl) selecao = { tipo: 'bloco', id: bl.id };
    }
    if (g.tipo === 'vertice' || g.tipo === 'abertura' || g.tipo === 'bloco') return confirmar(g.base);
    if (g.tipo === 'parede') {
      if (g.arrastou) {
        const b = encaixar(projeto(), cm.x, cm.z, tolCm());
        const r = adicionarParede(projeto(), g.a, ortogonal(g.a, b), camposDesenho());
        aplicar(r.projeto);
        previa = null;
        terminarCadeia();
      } else tocarParede(g.a);
      return;
    }
    if (g.tipo !== 'toque-ou-pan') return;
    // toque simples
    if (ferramenta === 'selecionar') {
      const pp = paredeProxima(projeto(), g.cm.x, g.cm.z, tolCm());
      if (pp) selecao = { tipo: 'parede', id: pp.parede.id };
      else {
        const rid = analise().regiaoEm(g.cm.x, g.cm.z);
        selecao = analise().regioes.some((r) => r.id === rid) ? { tipo: 'comodo', id: rid } : null;
      }
      atualizarUi();
    } else if (ferramenta === 'porta' || ferramenta === 'vao' || ferramenta === 'janela' || ferramenta === 'quadro') colocarAbertura(ferramenta, g.cm);
    else if (ferramenta === 'pilar' || ferramenta === 'ilha') colocarBloco(ferramenta, g.cm);
    else if (ferramenta === 'comodo') {
      const rid = analise().regiaoEm(g.cm.x, g.cm.z);
      if (!analise().regioes.some((r) => r.id === rid)) return avisar('Toque dentro de um cômodo fechado.', true);
      selecao = { tipo: 'comodo', id: rid };
      atualizarUi();
      popupTipos(g.inicio.x, g.inicio.y, g.cm);
    } else if (ferramenta === 'box') cliqueBox(g.cm);
    else if (ferramenta === 'apagar') cliqueApagar(g.cm);
  }
  canvas.addEventListener('pointerup', fimPonteiro);
  canvas.addEventListener('pointercancel', fimPonteiro);
  canvas.addEventListener('pointerleave', () => {
    if (!gesto) {
      mira = null;
      hover = null;
      if (!cadeia) previa = null;
      pedirDesenho();
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = posDe(e);
    vista = zoomEm(vista, p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    pedirDesenho();
  }, { passive: false });
  for (const t of ['touchstart', 'touchmove']) canvas.addEventListener(t, (e) => e.cancelable && e.preventDefault(), { passive: false });

  // ---------- teclado ----------
  const ativo = () => hist && !caixa.hidden;
  document.addEventListener('keydown', (e) => {
    if (!ativo() || e.target?.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault();
      hist = e.shiftKey ? refazer(hist) : desfazer(hist);
      salvarAgora();
      return atualizarUi();
    }
    if ((e.ctrlKey || e.metaKey) && k === 'y') {
      e.preventDefault();
      hist = refazer(hist);
      salvarAgora();
      return atualizarUi();
    }
    if (e.code === 'Space') {
      espaco = true;
      canvas.style.cursor = 'grab';
      e.preventDefault();
    } else if (e.key === 'Escape') {
      if (cadeia) terminarCadeia();
      else {
        selecao = null;
        fecharPopup();
        abrirPainel(null);
        atualizarUi();
      }
    } else if (e.key === 'Delete' || e.key === 'Backspace') apagarSelecao();
    else if (/^[1-9]$/.test(e.key)) escolher(TECLAS[Number(e.key) - 1]);
    else if (e.key === 'Enter' && cadeia) terminarCadeia();
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      espaco = false;
      canvas.style.cursor = '';
    }
  });

  // ---------- topo ----------
  nome.addEventListener('change', () => aplicar(renomear(projeto(), nome.value)));
  peInput.addEventListener('input', () => aplicar(definirPeDireito(projeto(), Number(peInput.value)), { historico: false }));
  peInput.addEventListener('change', () => aplicar(definirPeDireito(projeto(), Number(peInput.value))));
  mobInput.addEventListener('change', () => aplicar(definirMobiliar(projeto(), mobInput.checked)));
  arquivo.addEventListener('change', () => {
    const f = arquivo.files?.[0];
    if (!f) return;
    f.text().then((t) => {
      const r = importarProjeto(t);
      if (r.erro) return avisar(r.erro, true);
      abrir({ ...r.projeto, id: `casa-${Date.now().toString(36)}` });
      salvarAgora();
      avisar(`Planta "${r.projeto.nome}" importada.`);
    });
    arquivo.value = '';
  });
  topo.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'voltar') {
      salvarAgora();
      aoVoltar?.();
    } else if (acao === 'desfazer') ((hist = desfazer(hist)), salvarAgora(), atualizarUi());
    else if (acao === 'refazer') ((hist = refazer(hist)), salvarAgora(), atualizarUi());
    else if (acao === 'enquadrar') enquadrarTudo();
    else if (acao === 'casa') abrirPainel(painelCasa.hidden ? 'casa' : null);
    else if (acao === 'pendencias') abrirPainel(painelPend.hidden ? 'pendencias' : null);
    else if (acao === 'exportar') exportar();
    else if (acao === 'importar') arquivo.click();
    else if (acao === 'construir') construir();
  });

  function exportar() {
    try {
      const blob = new Blob([exportarProjeto(projeto())], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(projeto().nome || 'planta').replace(/[^\p{L}\p{N}_-]+/gu, '-')}.json`;
      document.body.append(a);
      a.click();
      setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
    } catch {
      avisar('Não foi possível exportar neste navegador.', true);
    }
  }

  function construir() {
    const a = analisarProjeto(projeto());
    if (a.pendencias.length) {
      destaques = new Set(a.pendencias.map((p) => p.id));
      abrirPainel('pendencias');
      avisar(`Resolva ${a.pendencias.length} pendência(s) antes de construir.`, true);
      return atualizarUi();
    }
    salvarAgora();
    aoConstruir?.(projeto());
  }

  // ---------- abrir/fechar ----------
  function abrir(p) {
    hist = criarHistorico(p);
    selecao = null;
    destaques = new Set();
    terminarCadeia(false);
    caixa.hidden = false;
    abrirPainel(null);
    try {
      toque = matchMedia('(pointer: coarse)').matches || document.documentElement.classList.contains('toque');
    } catch {
      /* sem matchMedia */
    }
    ferramenta = p.paredes.length ? 'selecionar' : 'parede';
    medir();
    enquadrarTudo();
    salvo.textContent = '';
    atualizarUi();
  }
  /** Volta ao mesmo projeto sem perder historico nem vista (saindo da casa 3D). */
  function retomar() {
    if (!hist) return;
    caixa.hidden = false;
    medir();
    atualizarUi();
  }
  function fechar() {
    salvarAgora();
    caixa.hidden = true;
    abrirPainel(null);
  }
  caixa.hidden = true;

  return {
    abrir,
    retomar,
    fechar,
    // ---- debug e testes (window.sim.casa.editor) ----
    estado: () => ({ ferramenta, selecao, cadeia, pendencias: hist ? analise().pendencias : [], projeto: hist?.atual }),
    projeto: () => hist?.atual,
    analise: () => (hist ? analise() : null),
    telaDe(x, z) {
      const r = canvas.getBoundingClientRect();
      const s = paraTela(vista, x, z);
      return { x: r.left + s.x, y: r.top + s.y };
    },
    ferramenta: escolher,
    enquadrar: enquadrarTudo,
    vista: () => ({ ...vista }),
    definirVista: (v) => ((vista = { ...vista, ...v }), pedirDesenho()),
    opcoes: (o) => ((opcoes = { ...opcoes, ...o }), atualizarUi()),
    construir,
    salvarAgora,
  };
}
