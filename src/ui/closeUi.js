// UI do close da montagem (etapas 7 e 8), so DOM: barra de cima (Voltar, titulo, dica do proximo passo,
// Desfazer), pendencias, barra de baixo (ferramentas + inventario com preco + botoes de acao), medidor do
// decape, escolha da etiqueta, chip que segue o dedo ao arrastar do inventario e os marcadores sobre a peca
// (anel na ponta/borne/parafuso, rotulo do borne). Nao conhece three.js nem o estado do jogo: recebe um
// resumo (vm) do controlador (src/montagemClose.js) e chama callbacks. Mouse e toque (Pointer Events), botoes
// de 44 px ou mais, sem hover obrigatorio.
import { FERRAMENTAS, CATEGORIAS_QUADRO } from './closeLogica.js';

const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) el.append(f);
  return el;
};

// Icones em SVG (sem arquivo, sem fonte externa).
const ICONES = {
  mao: '<svg viewBox="0 0 24 24"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4a1.5 1.5 0 0 1 3 0v7m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a6 6 0 0 1-4.6-2.2L4.6 15.3a1.6 1.6 0 0 1 2.3-2.2L8 14"/></svg>',
  desencapador: '<svg viewBox="0 0 24 24"><path d="M4 4l7 7m0 0l-2 9m2-9l9-2M11 11l2-2"/><circle cx="11" cy="11" r="1.6"/></svg>',
  chave: '<svg viewBox="0 0 24 24"><path d="M14.5 9.5l6-6M13 11l-2.5 2.5M4 20l5.5-5.5 1 1L5 21z"/><path d="M12 12l3-3" stroke-width="3.2"/></svg>',
  etiqueta: '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
  voltar: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  desfazer: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/></svg>',
};

// Rotulo do botao da ferramenta: curto, ou com hifen opcional (&shy;) para quebrar em duas linhas no botao estreito.
const ROTULO_FERRAMENTA = { 'Chave de fenda': 'Chave', Desencapador: 'Desen\u00adcapador' };

/**
 * raiz: #hud. callbacks: { aoFerramenta(id), aoItemPressionar(item, evento), aoBotao(id), aoVoltar(), aoDesfazer(),
 *   aoCategoria(id), aoPolos(n), aoCurva(c), aoEtiqueta(id | null), aoFecharEtiqueta() }.
 */
export function criarCloseUi(raiz, cb) {
  const titulo = h('div', { class: 'cl-titulo' });
  const dica = h('div', { class: 'cl-dica', role: 'status', 'aria-live': 'polite' });
  const voltar = h('button', { type: 'button', class: 'cl-botao cl-voltar', 'aria-label': 'Voltar (Esc)', onclick: () => cb.aoVoltar() });
  voltar.innerHTML = `${ICONES.voltar}<span>Voltar</span><kbd>Esc</kbd>`;
  const desfazer = h('button', { type: 'button', class: 'cl-botao cl-desfazer', 'aria-label': 'Desfazer (Ctrl+Z)', onclick: () => cb.aoDesfazer() });
  desfazer.innerHTML = `${ICONES.desfazer}<span>Desfazer</span>`;
  const topo = h('div', { class: 'cl-topo' }, voltar, h('div', { class: 'cl-texto' }, titulo, dica), desfazer);
  const pendencias = h('ul', { class: 'cl-pendencias' });
  const mensagem = h('div', { class: 'cl-mensagem', role: 'status', hidden: true });

  // Ferramentas.
  const ferramentas = h('div', { class: 'cl-ferramentas', role: 'toolbar', 'aria-label': 'Ferramentas' });
  const botoesF = {};
  for (const f of FERRAMENTAS) {
    const b = h('button', { type: 'button', class: 'cl-ferramenta', 'data-ferramenta': f.id, 'aria-label': `${f.nome} (${f.tecla})`, 'aria-pressed': 'false', onclick: () => cb.aoFerramenta(f.id) });
    b.innerHTML = `${ICONES[f.id]}<span>${ROTULO_FERRAMENTA[f.nome] ?? f.nome}</span><kbd>${f.tecla}</kbd>`;
    botoesF[f.id] = b;
    ferramentas.append(b);
  }
  // Inventario: filtros (so no quadro) e itens.
  const categorias = h('div', { class: 'cl-filtros', role: 'tablist' });
  const opcoes = h('div', { class: 'cl-filtros cl-opcoes' });
  const filtros = h('div', { class: 'cl-linha-filtros' }, categorias, opcoes);
  const itens = h('div', { class: 'cl-itens', 'aria-label': 'Peças' });
  // Caixa da lista: esmaece a borda e mostra a seta quando ha pecas escondidas para o lado (a lista rola).
  const caixaItens = h('div', { class: 'cl-itens-caixa' }, itens);
  const indicarRolagem = () => {
    const resto = itens.scrollWidth - itens.clientWidth;
    caixaItens.classList.toggle('mais-dir', resto > 2 && itens.scrollLeft < resto - 2);
    caixaItens.classList.toggle('mais-esq', resto > 2 && itens.scrollLeft > 2);
  };
  itens.addEventListener('scroll', indicarRolagem, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(indicarRolagem).observe(itens);
  const acoes = h('div', { class: 'cl-acoes' });
  const barra = h('div', { class: 'cl-barra' }, filtros, h('div', { class: 'cl-linha' }, ferramentas, caixaItens, acoes));

  // Medidor do decape.
  const medidaValor = h('strong');
  const medidaFaixa = h('div', { class: 'cl-medida-faixa' }, h('span', { class: 'cl-medida-ok' }), h('span', { class: 'cl-medida-ideal' }), h('span', { class: 'cl-medida-cursor' }));
  const medida = h('div', { class: 'cl-medida', hidden: true }, h('span', {}, 'Descascado'), medidaValor, medidaFaixa, h('small', {}, 'ideal 10–12 mm'));
  // Aperto (anel enchendo).
  const aperto = h('div', { class: 'cl-aperto', hidden: true });

  // Etiqueta.
  const listaEtq = h('div', { class: 'cl-etq-lista' });
  const etiquetas = h('div', { class: 'cl-etiquetas', role: 'dialog', 'aria-label': 'Etiqueta do disjuntor', hidden: true },
    h('div', { class: 'cl-etq-caixa' }, h('div', { class: 'cl-etq-titulo' }, 'Etiqueta do disjuntor'), listaEtq,
      h('button', { type: 'button', class: 'cl-botao', onclick: () => cb.aoFecharEtiqueta() }, 'Cancelar')));

  const chip = h('div', { class: 'cl-chip', hidden: true });
  const marcas = h('div', { class: 'cl-marcas', 'aria-hidden': 'true' });
  const elemento = h('div', { class: 'close-ui', hidden: true }, marcas, topo, pendencias, mensagem, medida, aperto, barra, etiquetas, chip);
  raiz.append(elemento);

  // ---------- render (so mexe no DOM quando muda) ----------
  const chaves = new WeakMap();
  const trocar = (alvo, dados, criar) => {
    const k = JSON.stringify(dados);
    if (chaves.get(alvo) === k) return false;
    chaves.set(alvo, k);
    alvo.replaceChildren(...[].concat(criar(dados)).filter(Boolean));
    return true;
  };
  const texto = (el, t) => el.textContent !== t && (el.textContent = t);

  /**
   * vm: { titulo, dica, pendencias: [texto], ferramenta, inventario: { tipo: 'modulos'|'quadro', itens: [{ chave, nome,
   * precoTexto, ativo?, armado? }], categoria, polos, curva }, botoes: [{ id, texto, ativo }], podeDesfazer, mensagem }.
   */
  function render(vm) {
    texto(titulo, vm.titulo ?? '');
    texto(dica, vm.dica ?? '');
    trocar(pendencias, vm.pendencias ?? [], (l) => l.map((t) => h('li', {}, t)));
    pendencias.hidden = !(vm.pendencias ?? []).length;
    desfazer.disabled = !vm.podeDesfazer;
    for (const [id, b] of Object.entries(botoesF)) {
      b.classList.toggle('ativa', id === vm.ferramenta);
      b.setAttribute('aria-pressed', String(id === vm.ferramenta));
    }
    const inv = vm.inventario ?? { tipo: 'nenhum', itens: [] };
    filtros.hidden = inv.tipo !== 'quadro';
    if (inv.tipo === 'quadro') {
      const cats = inv.categorias ?? CATEGORIAS_QUADRO; // rodada 16: no Livre tambem Barramento e Pente
      trocar(categorias, { c: inv.categoria, n: cats.length }, () => cats.map((c) => h('button', { type: 'button', role: 'tab', class: `cl-filtro${c.id === inv.categoria ? ' ativo' : ''}`, 'aria-selected': String(c.id === inv.categoria), 'data-categoria': c.id, onclick: () => cb.aoCategoria(c.id) }, c.nome)));
      trocar(opcoes, { c: inv.categoria, p: inv.polos, k: inv.curva, o: inv.opcoes ?? null }, () => inv.opcoes ? inv.opcoes.map((o) => (o.rotulo ? h('span', { class: 'cl-filtro ativo', 'data-opcao': o.id }, o.texto) : h('button', { type: 'button', class: `cl-filtro${o.ativo ? ' ativo' : ''}`, 'data-opcao': o.id, onclick: () => cb.aoOpcao?.(o.id) }, o.texto))) : inv.categoria !== 'disjuntor' ? [] : [
        ...[1, 2].map((n) => h('button', { type: 'button', class: `cl-filtro${n === inv.polos ? ' ativo' : ''}`, 'data-polos': n, onclick: () => cb.aoPolos(n) }, `${n}P`)),
        h('span', { class: 'cl-sep' }),
        ...['B', 'C'].map((c) => h('button', { type: 'button', class: `cl-filtro${c === inv.curva ? ' ativo' : ''}`, 'data-curva': c, onclick: () => cb.aoCurva(c) }, `curva ${c}`)),
      ]);
    }
    trocar(itens, { i: inv.itens.map((i) => [i.chave, i.ativo, i.armado]), t: inv.tipo }, () => inv.itens.map((i) => {
      const b = h('button', { type: 'button', class: `cl-item${i.ativo ? ' ativo' : ''}${i.armado ? ' armado' : ''}`, 'data-item': i.chave, title: i.nome }, h('span', { class: 'cl-item-nome' }, i.nome), h('span', { class: 'cl-item-preco' }, i.precoTexto));
      b.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        e.preventDefault();
        cb.aoItemPressionar(i, e);
      });
      b.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), cb.aoItemPressionar(i, null)));
      return b;
    }));
    itens.hidden = !inv.itens.length;
    caixaItens.hidden = itens.hidden;
    if (!itens.hidden) indicarRolagem();
    trocar(acoes, vm.botoes ?? [], (l) => l.map((b) => h('button', { type: 'button', class: `cl-botao cl-acao${b.id === 'remover-modulo' || b.id === 'abrir-tampa' ? ' secundario' : ''}`, 'data-acao': b.id, disabled: !b.ativo, onclick: () => cb.aoBotao(b.id) }, b.texto)));
    mensagem.hidden = !vm.mensagem;
    texto(mensagem, vm.mensagem ?? '');
  }

  // ---------- marcadores sobre a peca ----------
  const pool = [];
  /** lista: [{ x, y, classe, texto? }] em px do cliente. */
  function marcadores(lista) {
    while (pool.length < lista.length) {
      const m = h('div', { class: 'cl-marca' }, h('span'));
      marcas.append(m);
      pool.push({ el: m, classe: '', texto: '' });
    }
    pool.forEach((p, i) => {
      const m = lista[i];
      if (!m) {
        if (!p.el.hidden) p.el.hidden = true;
        return;
      }
      p.el.hidden = false;
      if (p.classe !== m.classe) {
        p.el.className = `cl-marca ${m.classe}`;
        p.classe = m.classe;
      }
      const t = m.texto ?? '';
      if (p.texto !== t) {
        p.el.firstChild.textContent = t;
        p.texto = t;
      }
      p.el.style.transform = `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px)`;
    });
  }

  /** Medidor do decape: { mm, faixa: 'ideal'|'aceitavel'|'curto'|'longo', maxMm } ou null. */
  function medidor(info) {
    medida.hidden = !info;
    if (!info) return;
    texto(medidaValor, `${info.mm.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mm`);
    medida.dataset.faixa = info.faixa;
    const pct = (mm) => `${Math.max(0, Math.min(100, (mm / info.maxMm) * 100))}%`;
    const [ok, ideal, cursor] = medidaFaixa.children;
    ok.style.left = pct(info.okMin);
    ok.style.width = `calc(${pct(info.okMax)} - ${pct(info.okMin)})`;
    ideal.style.left = pct(info.idealMin);
    ideal.style.width = `calc(${pct(info.idealMax)} - ${pct(info.idealMin)})`;
    cursor.style.left = pct(info.mm);
  }
  /** Anel do aperto em volta do parafuso: { x, y, frac } ou null. */
  function anelAperto(info) {
    aperto.hidden = !info;
    if (!info) return;
    aperto.style.transform = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`;
    aperto.style.setProperty('--frac', String(info.frac));
  }

  function abrirEtiquetas(lista, atual) {
    listaEtq.replaceChildren(...lista.map((o) => h('button', { type: 'button', class: `cl-botao cl-etq${o.id === atual ? ' ativo' : ''}`, 'data-etiqueta': o.id, onclick: () => cb.aoEtiqueta(o.id) }, h('strong', {}, o.texto), h('span', {}, o.nome))),
      ...(atual ? [h('button', { type: 'button', class: 'cl-botao cl-etq secundario', 'data-etiqueta': '', onclick: () => cb.aoEtiqueta(null) }, 'Tirar etiqueta')] : []));
    etiquetas.hidden = false;
  }
  const fecharEtiquetas = () => (etiquetas.hidden = true);

  function chipArrasto(info) {
    chip.hidden = !info;
    if (!info) return;
    texto(chip, info.texto);
    chip.classList.toggle('encaixa', !!info.encaixa);
    chip.style.transform = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`;
  }

  /** Altura (px) das barras de cima e de baixo (o close enquadra a peca no meio do que sobra). */
  function alturas() {
    const t = topo.getBoundingClientRect();
    const b = barra.getBoundingClientRect();
    return { topo: Math.max(0, t.bottom), base: Math.max(0, innerHeight - b.top) };
  }

  return {
    elemento,
    mostrar(v) {
      elemento.hidden = !v;
      if (!v) {
        marcadores([]);
        medidor(null);
        anelAperto(null);
        chipArrasto(null);
        fecharEtiquetas();
      }
    },
    render,
    marcadores,
    medidor,
    anelAperto,
    abrirEtiquetas,
    fecharEtiquetas,
    get etiquetasAbertas() {
      return !etiquetas.hidden;
    },
    chipArrasto,
    alturas,
  };
}
