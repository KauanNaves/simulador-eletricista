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
  medidor: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.2"/><rect x="8.5" y="5" width="7" height="4.5" rx="0.8"/><circle cx="12" cy="14.5" r="2.6"/><path d="M12 14.5l1.4-1.6"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>',
  verTudo: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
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
  // Rodada 19: medidor (multimetro -> detector -> Mao) na mesma coluna das ferramentas (so no Livre).
  const botaoMedidor = h('button', { type: 'button', class: 'cl-ferramenta cl-medidor', 'data-ferramenta': 'medidor', 'aria-label': 'Medidor (multímetro / detector)', 'aria-pressed': 'false', hidden: true, onclick: () => cb.aoFerramenta('medidor') });
  botaoMedidor.innerHTML = `${ICONES.medidor}<span>Medir</span>`;
  ferramentas.append(botaoMedidor);
  // Inventario: filtros (no quadro e, no Livre, na caixa sem modulo) e itens.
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
  const linha = h('div', { class: 'cl-linha' }, ferramentas, caixaItens, acoes);
  const barra = h('div', { class: 'cl-barra' }, filtros, linha);
  // Rodada 19 (celular): barra de baixo com a acao principal e "Mais"; o "Mais" abre a folha com o resto (pecas e acoes).
  const principal = h('div', { class: 'cl-principais' });
  const botaoMais = h('button', { type: 'button', class: 'cl-botao cl-mais-botao', 'aria-expanded': 'false', 'data-acao': 'mais', onclick: () => abrirMais(!maisAberto) });
  botaoMais.innerHTML = `${ICONES.mais}<span>Mais</span>`;
  principal.append(botaoMais);
  const fecharMais = h('button', { type: 'button', class: 'cl-botao secundario cl-mais-fechar', onclick: () => abrirMais(false) }, 'Fechar');
  const mais = h('div', { class: 'cl-mais', role: 'dialog', 'aria-label': 'Mais ações', hidden: true }, h('div', { class: 'cl-mais-topo' }, h('strong', {}, 'Peças e ações'), fecharMais));
  let maisAberto = false;
  let compacto = false;
  function abrirMais(v) {
    maisAberto = !!v && compacto;
    mais.hidden = !maisAberto;
    botaoMais.setAttribute('aria-expanded', String(maisAberto));
  }
  /** Liga/desliga o layout do celular: move filtros, pecas e acoes para a folha "Mais" (e de volta). */
  function definirCompacto(v) {
    if (v === compacto) return;
    compacto = v;
    elemento.classList.toggle('compacto', v);
    if (v) {
      mais.append(zoomUi, filtroBancada, filtros, caixaItens, acoes);
      barra.append(principal);
      elemento.append(ferramentas); // coluna lateral fina
    } else {
      barra.prepend(filtros);
      linha.replaceChildren(ferramentas, caixaItens, acoes);
      principal.remove();
      elemento.append(zoomUi, filtroBancada);
      abrirMais(false);
    }
  }

  // Rodada 20: zoom (+, - e Ver tudo). PC: coluna pequena no canto direito; celular: dentro do "Mais" (o close fica
  // com <= 8 controles visiveis; no celular a pinca, o toque duplo e o toque no item sao o zoom principal).
  const bz = (id, rotulo, html, classe = '') => {
    const b = h('button', { type: 'button', class: `cl-zoom-bt${classe}`, 'data-zoom': id, 'aria-label': rotulo, title: rotulo, onclick: () => cb.aoZoom?.(id) });
    b.innerHTML = html;
    return b;
  };
  const zoomUi = h('div', { class: 'cl-zoom', role: 'group', 'aria-label': 'Zoom' },
    bz('mais', 'Aproximar (+)', '<span>+</span>'), bz('menos', 'Afastar (−)', '<span>−</span>'), bz('tudo', 'Ver tudo (0)', `${ICONES.verTudo}<span class="cl-zoom-rot">Ver tudo</span>`, ' cl-zoom-tudo'));
  // Rodada 20: seta na borda apontando o borne provavel da ponta na mao (quando ele esta fora da tela).
  const seta = h('div', { class: 'cl-seta', 'aria-hidden': 'true', hidden: true }, h('span'));

  // Rodada 19: seletor do rabicho (bitola, cor e comprimento). Botoes de 44 px no toque.
  const NOME_COR = { preto: 'preto', vermelho: 'vermelho', 'azul-claro': 'azul-claro', 'verde-amarelo': 'verde-amarelo', branco: 'branco', verde: 'verde' };
  const rabichoCaixa = h('div', { class: 'cl-rabicho', role: 'dialog', 'aria-label': 'Rabicho: bitola, cor e comprimento', hidden: true });

  // Rodada 19: lupa (toque) acima do dedo, desenhada a partir do canvas da cena.
  const lupaCanvas = h('canvas', { class: 'cl-lupa', 'aria-hidden': 'true', hidden: true });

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

  // Rodada 21 (bancada): painel do foco num conector (titulo, contador e os fios disponiveis da caixa em chips) e o
  // filtro por etiqueta/cor (PC: em cima a esquerda; celular: no "Mais").
  const focoTitulo = h('strong');
  const focoSub = h('span', { class: 'cl-foco-sub' });
  const focoChips = h('div', { class: 'cl-foco-chips', role: 'list' });
  const focoVoltar = h('button', { type: 'button', class: 'cl-botao secundario cl-foco-voltar', 'data-foco': 'voltar', onclick: () => cb.aoSairFoco?.() }, 'Voltar');
  const foco = h('div', { class: 'cl-foco', role: 'dialog', 'aria-label': 'Conector em foco: fios disponíveis', hidden: true },
    h('div', { class: 'cl-foco-topo' }, h('div', { class: 'cl-foco-tit' }, focoTitulo, focoSub), focoVoltar), focoChips);
  const filtroBancada = h('div', { class: 'cl-filtros cl-filtro-bancada', role: 'tablist', 'aria-label': 'Filtro por circuito ou cor', hidden: true });
  const chip = h('div', { class: 'cl-chip', hidden: true });
  const marcas = h('div', { class: 'cl-marcas', 'aria-hidden': 'true' });
  const elemento = h('div', { class: 'close-ui', hidden: true }, marcas, seta, topo, pendencias, mensagem, medida, aperto, barra, mais, zoomUi, filtroBancada, foco, rabichoCaixa, lupaCanvas, etiquetas, chip);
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
    definirCompacto(!!vm.compacto);
    desfazer.disabled = !vm.podeDesfazer;
    // Celular: o Desfazer aparece uns segundos depois de cada acao (e fica sempre no "Mais").
    desfazer.hidden = compacto && !(vm.podeDesfazer && vm.desfazerRecente);
    for (const [id, b] of Object.entries(botoesF)) {
      b.classList.toggle('ativa', id === vm.ferramenta);
      b.setAttribute('aria-pressed', String(id === vm.ferramenta));
    }
    botaoMedidor.hidden = !vm.medidor;
    botaoMedidor.classList.toggle('ativa', vm.ferramenta === 'medidor');
    botaoMedidor.setAttribute('aria-pressed', String(vm.ferramenta === 'medidor'));
    texto(botaoMedidor.lastChild, vm.medidor?.modo === 'detector' ? 'Detector' : vm.medidor?.modo === 'multimetro' ? 'Multím.' : 'Medir');
    renderRabicho(vm.rabicho ?? null);
    const inv = vm.inventario ?? { tipo: 'nenhum', itens: [] };
    filtros.hidden = inv.tipo !== 'quadro' && !inv.categorias;
    if (!filtros.hidden) {
      const cats = inv.categorias ?? CATEGORIAS_QUADRO; // rodada 16: no Livre tambem Barramento e Pente
      trocar(categorias, { c: inv.categoria, n: cats.map((c) => c.id) }, () => cats.map((c) => h('button', { type: 'button', role: 'tab', class: `cl-filtro${c.id === inv.categoria ? ' ativo' : ''}`, 'aria-selected': String(c.id === inv.categoria), 'data-categoria': c.id, onclick: () => cb.aoCategoria(c.id) }, c.nome)));
      trocar(opcoes, { c: inv.categoria, p: inv.polos, k: inv.curva, o: inv.opcoes ?? null }, () => inv.tipo !== 'quadro' ? [] : inv.opcoes ? inv.opcoes.map((o) => (o.rotulo ? h('span', { class: 'cl-filtro ativo', 'data-opcao': o.id }, o.texto) : h('button', { type: 'button', class: `cl-filtro${o.ativo ? ' ativo' : ''}`, 'data-opcao': o.id, onclick: () => cb.aoOpcao?.(o.id) }, o.texto))) : inv.categoria !== 'disjuntor' ? [] : [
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
        // Celular (rodada 19): tocar na peca do "Mais" arma (ou encaixa, na caixa) e fecha a folha.
        if (compacto) {
          abrirMais(false);
          return void cb.aoItemPressionar(i, null);
        }
        cb.aoItemPressionar(i, e);
      });
      b.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), cb.aoItemPressionar(i, null)));
      return b;
    }));
    itens.hidden = !inv.itens.length;
    caixaItens.hidden = itens.hidden;
    if (!itens.hidden) indicarRolagem();
    const acaoBotao = (id) => {
      if (compacto) abrirMais(false);
      cb.aoBotao(id);
    };
    trocar(acoes, { b: vm.botoes ?? [], c: compacto, d: compacto && vm.podeDesfazer }, () => [
      ...(vm.botoes ?? []).map((b) => h('button', { type: 'button', class: `cl-botao cl-acao${b.id.startsWith('remover-') || b.id === 'abrir-tampa' ? ' secundario' : ''}`, 'data-acao': b.id, disabled: !b.ativo, onclick: () => acaoBotao(b.id) }, b.texto)),
      ...(compacto && vm.podeDesfazer ? [h('button', { type: 'button', class: 'cl-botao cl-acao secundario', 'data-acao': 'desfazer', onclick: () => (abrirMais(false), cb.aoDesfazer()) }, 'Desfazer')] : []),
    ]);
    if (compacto) {
      const pr = vm.principal;
      trocar(principal, { p: pr, k: 1 }, () => [
        ...(pr ? [h('button', { type: 'button', class: 'cl-botao cl-acao cl-principal', 'data-acao': pr.id, 'data-principal': pr.id, disabled: !pr.ativo, onclick: () => (pr.id === 'pecas' ? abrirMais(true) : cb.aoBotao(pr.id)) }, pr.texto)] : []),
        botaoMais,
      ]);
    }
    mensagem.hidden = !vm.mensagem;
    texto(mensagem, vm.mensagem ?? '');
    renderBancada(vm.bancada ?? null);
  }

  /** Rodada 21: bancada { foco: { titulo, sub, chips: [{ fio, texto, cor, decapada }] } | null, filtros: [{ id, texto, ativo }] }. */
  function renderBancada(b) {
    const f = b?.foco ?? null;
    foco.hidden = !f;
    elemento.classList.toggle('em-foco', !!f);
    if (f) {
      texto(focoTitulo, f.titulo);
      texto(focoSub, f.sub ?? '');
      trocar(focoChips, f.chips, (lista) => (lista.length ? lista.map((c) => h('button', { type: 'button', role: 'listitem', class: `cl-chip-fio${c.decapada ? ' decapada' : ''}`, 'data-chip': c.fio, title: c.decapada ? 'Enfiar na próxima via livre' : 'Descasque primeiro', onclick: () => cb.aoChip?.(c.fio) },
        h('i', { class: `cl-amostra cor-${c.cor}` }), h('span', {}, c.texto), h('small', {}, c.decapada ? '→ via' : 'descascar'))) : [h('p', { class: 'cl-foco-vazio' }, 'Nenhuma ponta solta nesta caixa.')]));
    }
    const ops = b?.filtros ?? [];
    filtroBancada.hidden = ops.length < 2;
    trocar(filtroBancada, ops, (lista) => lista.map((o) => h('button', { type: 'button', role: 'tab', class: `cl-filtro${o.ativo ? ' ativo' : ''}`, 'aria-selected': String(!!o.ativo), 'data-filtro': o.id, onclick: () => (compacto && abrirMais(false), cb.aoFiltro?.(o.id)) }, o.texto)));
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

  /** Rodada 20: seta { x, y, anguloGraus, texto } (px do cliente) ou null. */
  function setaBorda(info) {
    seta.hidden = !info;
    if (!info) return;
    seta.style.transform = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px) rotate(${Math.round(info.anguloGraus)}deg)`;
    texto(seta.firstChild, info.texto ?? '');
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

  function renderRabicho(r) {
    rabichoCaixa.hidden = !r;
    if (!r) return;
    trocar(rabichoCaixa, r, () => [
      h('div', { class: 'cl-rab-topo' }, h('strong', {}, 'Rabicho'), h('span', { class: 'cl-rab-nota' }, r.nota || 'escolha a bitola, a cor e o comprimento')),
      h('div', { class: 'cl-rab-linha', role: 'radiogroup', 'aria-label': 'Bitola (mm²)' }, h('span', { class: 'cl-rab-rotulo' }, 'mm²'),
        ...r.bitolas.map((b) => h('button', { type: 'button', class: `cl-rab-op${b === r.secaoMm2 ? ' ativo' : ''}`, role: 'radio', 'aria-checked': String(b === r.secaoMm2), 'data-bitola': String(b), onclick: () => cb.aoRabicho?.('bitola', b) }, String(b).replace('.', ',')))),
      h('div', { class: 'cl-rab-linha', role: 'radiogroup', 'aria-label': 'Cor' }, h('span', { class: 'cl-rab-rotulo' }, 'cor'),
        ...r.cores.map((c) => h('button', { type: 'button', class: `cl-rab-cor${c === r.cor ? ' ativo' : ''}`, role: 'radio', 'aria-checked': String(c === r.cor), 'aria-label': NOME_COR[c] ?? c, title: NOME_COR[c] ?? c, 'data-cor': c, onclick: () => cb.aoRabicho?.('cor', c) }, h('span', { class: `cl-amostra cor-${c}` })))),
      h('div', { class: 'cl-rab-linha' }, h('span', { class: 'cl-rab-rotulo' }, 'cm'),
        h('button', { type: 'button', class: 'cl-rab-op', 'data-rabicho': 'menos', 'aria-label': 'Mais curto', onclick: () => cb.aoRabicho?.('menos') }, '−'),
        h('span', { class: 'cl-rab-valor' }, `${r.comprimentoCm} cm`),
        h('button', { type: 'button', class: 'cl-rab-op', 'data-rabicho': 'mais', 'aria-label': 'Mais comprido', onclick: () => cb.aoRabicho?.('mais') }, '+'),
        h('span', { class: 'cl-rab-preco' }, `R$ ${r.preco.toFixed(2).replace('.', ',')}`)),
      h('div', { class: 'cl-rab-linha cl-rab-fim' },
        h('button', { type: 'button', class: 'cl-botao secundario', 'data-rabicho': 'fechar', onclick: () => cb.aoRabicho?.('fechar') }, 'Cancelar'),
        h('button', { type: 'button', class: 'cl-botao cl-acao', 'data-rabicho': 'criar', onclick: () => cb.aoRabicho?.('criar') }, `Criar ${String(r.secaoMm2).replace('.', ',')} mm² ${NOME_COR[r.cor] ?? r.cor}`)),
    ]);
  }

  /**
   * Lupa: { x, y (dedo, px do cliente), zoom, diametroPx, acimaPx, fonte (canvas da cena), pontos: [{ x, y, alvo }] } ou null.
   * Copia o pedaco do canvas em volta do dedo (ampliado) para um circulo acima dele; marca os bornes e o encaixe.
   */
  function lupa(info) {
    if (!info || !info.fonte) {
      lupaCanvas.hidden = true;
      return;
    }
    const D = info.diametroPx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (lupaCanvas.width !== Math.round(D * dpr)) {
      lupaCanvas.width = lupaCanvas.height = Math.round(D * dpr);
      lupaCanvas.style.width = lupaCanvas.style.height = `${D}px`;
    }
    const cx = Math.max(D / 2 + 4, Math.min(innerWidth - D / 2 - 4, info.x));
    const cy = Math.max(D / 2 + 4, info.y - info.acimaPx - D / 2 + 30);
    lupaCanvas.style.transform = `translate(${Math.round(cx - D / 2)}px, ${Math.round(cy - D / 2)}px)`;
    lupaCanvas.hidden = false;
    const ctx = lupaCanvas.getContext('2d');
    if (!ctx) return;
    const r = info.fonte.getBoundingClientRect();
    const kx = info.fonte.width / Math.max(1, r.width), ky = info.fonte.height / Math.max(1, r.height);
    const meio = D / info.zoom / 2; // px CSS da cena mostrados de cada lado do centro
    ctx.save();
    ctx.clearRect(0, 0, lupaCanvas.width, lupaCanvas.height);
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, lupaCanvas.width, lupaCanvas.height);
    try {
      ctx.drawImage(info.fonte, (info.x - meio - r.left) * kx, (info.y - meio - r.top) * ky, meio * 2 * kx, meio * 2 * ky, 0, 0, lupaCanvas.width, lupaCanvas.height);
    } catch {
      /* canvas sem imagem neste quadro */
    }
    const escala = (lupaCanvas.width / (meio * 2));
    for (const p of info.pontos ?? []) {
      const x = (p.x - (info.x - meio)) * escala, y = (p.y - (info.y - meio)) * escala;
      ctx.beginPath();
      ctx.arc(x, y, (p.alvo ? 9 : 5) * dpr, 0, Math.PI * 2);
      ctx.lineWidth = (p.alvo ? 3 : 1.5) * dpr;
      ctx.strokeStyle = p.alvo ? '#f2b705' : p.cheio ? 'rgba(255,120,100,0.8)' : 'rgba(255,255,255,0.75)';
      ctx.stroke();
    }
    // Mira no centro (onde a ponta esta).
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2 * dpr;
    const c = lupaCanvas.width / 2;
    ctx.beginPath();
    ctx.moveTo(c - 7 * dpr, c); ctx.lineTo(c + 7 * dpr, c); ctx.moveTo(c, c - 7 * dpr); ctx.lineTo(c, c + 7 * dpr);
    ctx.stroke();
    ctx.restore();
  }

  /** Altura (px) das barras de cima e de baixo (o close enquadra a peca no meio do que sobra). */
  function alturas() {
    const t = topo.getBoundingClientRect();
    const b = barra.getBoundingClientRect();
    // Rodada 21: a coluna de ferramentas (celular) e a do zoom (PC) tiram largura da area util.
    const esquerda = compacto ? Math.max(0, ferramentas.getBoundingClientRect().right) : 0;
    const z = !compacto && !zoomUi.hidden ? zoomUi.getBoundingClientRect() : null;
    // O filtro da bancada (PC) fica embaixo da barra de cima: conta na altura de cima.
    const fb = !compacto && !filtroBancada.hidden ? filtroBancada.getBoundingClientRect() : null;
    return { topo: Math.max(0, t.bottom, fb && fb.height ? fb.bottom : 0), base: Math.max(0, innerHeight - b.top), esquerda, direita: z && z.width ? Math.max(0, innerWidth - z.left) : 0 };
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
        lupa(null);
        setaBorda(null);
        abrirMais(false);
      }
    },
    seta: setaBorda,
    lupa,
    get maisAberto() {
      return maisAberto;
    },
    abrirMais,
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
    /** Rodada 21: largura (px) do painel do foco (o conector fica a esquerda dele). */
    larguraFoco: () => (foco.hidden ? (compacto ? 220 : 280) : foco.getBoundingClientRect().width + 12),
  };
}
