// Caderno do eletricista (rodada 18): cartao de ajuda do que esta na mira (H) e painel lateral com Guia e
// Calculadora (C). So DOM: os textos vem de src/jogo/guia.js e as contas de src/jogo/calculadora.js.
// Nada aparece sem pedido; Esc fecha. No PC o painel fica na direita (o jogo segue visivel); no toque, tela cheia.
import { h, trocarConteudo } from './dom.js';
import { paginasGuia, buscarGuia } from '../jogo/guia.js';
import {
  criarCaderno, novaLinha, editarLinha, apagarLinha, adicionarItem, editarItem, apagarItem, aplicarFiltro, calcularLinha, calcularTotal,
  compararInstalado, tiposLinha, atalhosPotencia, filtrosRapidos, tensoesPossiveis, fasesPossiveis, importarDoQuadro, num,
} from '../jogo/calculadora.js';

const mm2 = (s) => (s == null ? '—' : `${num(s)} mm²`);
const NOME_FASE = { F1: 'F1', F2: 'F2', F1F2: 'F1 + F2', F: 'F' };

/** Cartao pequeno ao lado da mira. aoMais(pagina): abre o caderno no Guia. Devolve { mostrar, fechar, aberto, chave, texto }. */
export function criarAjudaUi(raiz, { aoMais = () => {} } = {}) {
  const titulo = h('div', { class: 'cad-ajuda-titulo' });
  const linhas = h('ul', { class: 'cad-ajuda-linhas' });
  let pagina = null;
  const mais = h('button', { type: 'button', class: 'cad-ajuda-mais', onclick: () => aoMais(pagina) }, 'Mais no caderno ', h('kbd', {}, 'C'));
  const fechar = h('button', { type: 'button', class: 'cad-ajuda-fechar', 'aria-label': 'Fechar', onclick: () => fecharCartao() }, '×');
  const el = h('div', { class: 'cad-ajuda', role: 'status', 'aria-live': 'polite', hidden: true }, h('div', { class: 'cad-ajuda-topo' }, titulo, fechar), linhas, mais);
  raiz.append(el);
  let chave = null;
  function mostrar(cartao, { chave: k = null, x = null, y = null } = {}) {
    if (!cartao) return false;
    chave = k;
    pagina = cartao.pagina;
    titulo.textContent = cartao.titulo;
    linhas.replaceChildren(...cartao.linhas.map((l) => h('li', {}, l)));
    el.hidden = false;
    // Perto do ponteiro (close) ou ao lado da mira; sem cobrir o centro.
    el.classList.toggle('no-ponteiro', x != null);
    if (x != null) {
      const w = Math.min(300, innerWidth - 24);
      const esq = x + 24 + w > innerWidth - 12 ? Math.max(12, x - 24 - w) : x + 24;
      el.style.left = `${esq}px`;
      el.style.top = `${Math.max(12, Math.min(y - 20, innerHeight - 220))}px`;
    } else el.style.left = el.style.top = '';
    return true;
  }
  function fecharCartao() {
    if (el.hidden) return false;
    el.hidden = true;
    chave = null;
    return true;
  }
  return {
    mostrar,
    fechar: fecharCartao,
    get aberto() {
      return !el.hidden;
    },
    get chave() {
      return chave;
    },
    get pagina() {
      return pagina;
    },
    texto: () => (el.hidden ? '' : `${titulo.textContent}\n${[...linhas.children].map((l) => l.textContent).join('\n')}`),
    elemento: el,
  };
}

/**
 * Painel do caderno. regras; fornecimento() -> 'bi127' | 'mono127' | 'mono220'; circuitos() -> circuitosDoQuadro(...) (importar);
 * aoAbrir(aberto); aoMudar(caderno) (salvar). Devolve { abrir({ aba, pagina }), fechar(), alternar(), aberto, caderno,
 * definir(caderno), definirToque(v), elemento, total() }.
 */
export function criarCadernoUi(raiz, { regras, fornecimento = () => 'bi127', circuitos = () => [], aoAbrir = () => {}, aoMudar = () => {} }) {
  const paginas = paginasGuia(regras);
  let caderno = criarCaderno();
  let aba = 'guia';
  let pagina = null;
  let busca = '';
  const abertas = new Set(); // linhas com o editor aberto
  let aviso = '';

  const abaGuia = h('button', { type: 'button', role: 'tab', class: 'livre-aba', 'data-aba': 'guia', onclick: () => irAba('guia') }, 'Guia');
  const abaCalc = h('button', { type: 'button', role: 'tab', class: 'livre-aba', 'data-aba': 'calculadora', onclick: () => irAba('calculadora') }, 'Calculadora');
  const fecharB = h('button', { type: 'button', class: 'botao secundario pequeno cad-fechar', onclick: () => fechar() }, 'Fechar ', h('kbd', {}, 'Esc'));
  const corpo = h('div', { class: 'cad-corpo', 'data-rolagem': 'cad' });
  const rodape = h('div', { class: 'cad-total', 'aria-live': 'polite' });
  const el = h('aside', { class: 'cad-painel', role: 'dialog', 'aria-label': 'Caderno do eletricista', hidden: true },
    h('div', { class: 'livre-mat-topo' }, h('h2', {}, 'Caderno'), h('span', { class: 'livre-mat-slot' }), fecharB),
    h('div', { class: 'livre-abas', role: 'tablist' }, abaGuia, abaCalc), corpo, rodape);
  raiz.append(el);
  // Esc dentro do painel (ate num campo): fecha o caderno; as teclas do jogo nao passam.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (pagina && aba === 'guia' && !e.target.closest('input')) {
        pagina = null;
        render();
      } else fechar();
      return;
    }
    e.stopPropagation();
  });

  function irAba(a) {
    aba = a;
    render();
  }
  function mudar(novo) {
    if (novo === caderno) return;
    caderno = novo;
    aoMudar(caderno);
    render();
  }
  const forn = () => fornecimento();

  // ---------- guia ----------
  function renderGuia() {
    const campo = h('input', { type: 'search', class: 'cad-busca', placeholder: 'Buscar no guia (ex.: curva, chuveiro, 220)', 'data-chave': 'busca', value: busca, 'aria-label': 'Buscar no guia',
      oninput: (e) => {
        busca = e.target.value;
        pagina = null;
        render();
      } });
    if (pagina) {
      const p = paginas.find((k) => k.id === pagina);
      if (p) {
        return [h('button', { type: 'button', class: 'cad-voltar', onclick: () => {
          pagina = null;
          render();
        } }, '← Todas as páginas'), h('article', { class: 'cad-pagina', 'data-pagina': p.id }, h('h3', {}, p.titulo), ...p.secoes.map((s) => h('section', {},
          s.titulo ? h('h4', {}, s.titulo) : null,
          ...(s.linhas ?? []).map((l) => h('p', {}, l)),
          s.tabela ? h('table', { class: 'cad-tabela' }, h('thead', {}, h('tr', {}, s.tabela.cabecalho.map((c) => h('th', {}, c)))), h('tbody', {}, s.tabela.linhas.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))))) : null)))];
      }
    }
    const achadas = buscarGuia(paginas, busca);
    return [campo, h('ul', { class: 'cad-indice' }, achadas.length ? achadas.map((p) => h('li', {}, h('button', { type: 'button', class: 'cad-indice-item', 'data-pagina': p.id, onclick: () => {
      pagina = p.id;
      render();
    } }, p.titulo))) : h('li', { class: 'cad-vazio' }, 'Nada encontrado.'))];
  }

  // ---------- calculadora ----------
  const opcao = (valor, texto, atual) => h('option', { value: String(valor), ...(String(valor) === String(atual) ? { selected: true } : {}) }, texto);
  function renderLinha(l) {
    const c = calcularLinha(l, regras);
    const cmp = compararInstalado(l, regras, c);
    const aberta = abertas.has(l.id);
    const tipos = tiposLinha(regras);
    const res = c.potenciaW > 0 ? `${num(c.potenciaW, 0)} W · ${num(c.correnteA)} A` : 'sem carga';
    const sug = c.potenciaW > 0 ? `→ ${c.disjuntorA ? `${c.curva}${c.disjuntorA}` : '—'} · ${mm2(c.fioMm2)}${c.fator < 1 ? ` (fator ${num(c.fator, 2)})` : ''}` : '';
    const topo = h('div', { class: 'cad-linha-topo' },
      h('input', { type: 'checkbox', class: 'cad-somar', 'data-chave': `somar-${l.id}`, 'aria-label': `Somar ${l.nome}`, ...(l.somar ? { checked: true } : {}), onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { somar: e.target.checked })) }),
      h('button', { type: 'button', class: 'cad-linha-nome', 'aria-expanded': String(aberta), title: 'Editar', onclick: () => {
        if (aberta) abertas.delete(l.id);
        else abertas.add(l.id);
        render();
      } }, h('span', {}, l.nome), h('small', {}, `${tipos.find((t) => t.id === l.tipo)?.nome ?? ''} · ${l.tensaoV} V${l.fase && l.fase !== 'F' ? ` · ${NOME_FASE[l.fase]}` : ''}`)),
      h('span', { class: 'cad-linha-res' }, res, h('br'), h('b', {}, sug)));
    const extra = [];
    if (cmp) extra.push(h('div', { class: `cad-inst ${cmp.ok ? 'ok' : 'alerta'}` }, `Instalado: ${cmp.disjuntor} · ${mm2(cmp.secaoMm2)} ${cmp.ok ? '✓' : `⚠ ${cmp.avisos.join('; ')}`}`));
    for (const a of c.avisos) extra.push(h('div', { class: 'cad-aviso' }, `⚠ ${a}`));
    if (!aberta) return h('div', { class: 'cad-linha', 'data-linha': l.id }, topo, ...extra);
    const ts = tensoesPossiveis(regras, forn());
    const fs = fasesPossiveis(regras, forn(), l.tensaoV);
    const at = atalhosPotencia(regras).filter((a) => a.tipos.includes(l.tipo));
    const sel = h('select', { class: 'cad-atalho', 'data-chave': `atalho-${l.id}`, 'aria-label': 'Carga para adicionar' },
      ...at.map((a) => h('option', { value: a.id }, `${a.nome} ${num(a.potenciaW, 0)} ${a.unidade}`)), h('option', { value: '' }, 'Potência livre'));
    const editor = h('div', { class: 'cad-editor' },
      h('div', { class: 'cad-campos' },
        h('label', {}, 'Nome', h('input', { type: 'text', maxlength: '28', value: l.nome, 'data-chave': `nome-${l.id}`, onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { nome: e.target.value })) })),
        h('label', {}, 'Tipo', h('select', { 'data-chave': `tipo-${l.id}`, onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { tipo: e.target.value })) }, ...tipos.map((t) => opcao(t.id, t.nome, l.tipo)))),
        h('label', {}, 'Tensão', h('select', { 'data-chave': `tensao-${l.id}`, ...(ts.length < 2 ? { disabled: true } : {}), onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { tensaoV: Number(e.target.value) })) }, ...ts.map((v) => opcao(v, `${v} V`, l.tensaoV)))),
        fs.length > 1 ? h('label', {}, 'Fase', h('select', { 'data-chave': `fase-${l.id}`, onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { fase: e.target.value })) }, ...fs.map((f) => opcao(f, NOME_FASE[f], l.fase)))) : null,
        h('label', { title: 'Circuitos no mesmo conduíte (fator de agrupamento)' }, 'No conduíte', h('input', { type: 'number', min: '1', max: '30', value: String(l.circuitosNoConduite), 'data-chave': `cond-${l.id}`, onchange: (e) => mudar(editarLinha(caderno, regras, forn(), l.id, { circuitosNoConduite: e.target.value })) }))),
      h('ul', { class: 'cad-itens' }, l.itens.map((i) => h('li', { 'data-item': i.id },
        h('input', { type: 'number', min: '0', max: String(regras.caderno.maxQuantidade), value: String(i.qtd), class: 'cad-qtd', 'aria-label': 'Quantidade', 'data-chave': `qtd-${i.id}`, onchange: (e) => mudar(editarItem(caderno, regras, l.id, i.id, { qtd: e.target.value })) }),
        h('span', { class: 'cad-x' }, '×'),
        h('input', { type: 'text', value: i.nome, class: 'cad-item-nome', maxlength: '32', 'aria-label': 'Nome da carga', 'data-chave': `inome-${i.id}`, onchange: (e) => mudar(editarItem(caderno, regras, l.id, i.id, { nome: e.target.value })) }),
        h('input', { type: 'number', min: '0', max: String(regras.caderno.maxPotenciaW), step: '10', value: String(i.potenciaW), class: 'cad-pot', 'aria-label': 'Potência (W)', 'data-chave': `pot-${i.id}`, onchange: (e) => mudar(editarItem(caderno, regras, l.id, i.id, { potenciaW: e.target.value })) }),
        h('span', { class: 'cad-x' }, 'W'),
        h('button', { type: 'button', class: 'cad-apagar', 'aria-label': `Tirar ${i.nome}`, onclick: () => mudar(apagarItem(caderno, l.id, i.id)) }, '×')))),
      h('div', { class: 'cad-add' }, sel, h('button', { type: 'button', class: 'botao secundario pequeno cad-add-item', onclick: () => {
        const v = sel.value;
        mudar(adicionarItem(caderno, regras, l.id, v ? { atalho: v } : { nome: 'Carga', potenciaW: 100 }));
      } }, '+ Item'), h('button', { type: 'button', class: 'botao secundario pequeno cad-apagar-linha', onclick: () => {
        abertas.delete(l.id);
        mudar(apagarLinha(caderno, l.id));
      } }, 'Apagar circuito')));
    return h('div', { class: 'cad-linha aberta', 'data-linha': l.id }, topo, ...extra, editor);
  }
  function renderCalc() {
    const novo = h('button', { type: 'button', class: 'botao pequeno cad-novo', onclick: () => {
      const n = novaLinha(caderno, regras, forn(), { tipo: 'iluminacao' });
      if (n === caderno) return;
      const l = n.linhas.at(-1);
      abertas.clear(); // so a linha nova fica aberta (a lista nao cresce na tela)
      abertas.add(l.id);
      mudar(adicionarItem(n, regras, l.id, { atalho: 'lampada' }));
    } }, '+ Circuito');
    const imp = h('button', { type: 'button', class: 'botao secundario pequeno cad-importar', title: 'Cria linhas com o que está ligado em cada disjuntor', onclick: () => {
      const r = importarDoQuadro(caderno, regras, forn(), circuitos());
      aviso = r.criadas || r.atualizadas ? `Do quadro: ${r.criadas} nova(s), ${r.atualizadas} atualizada(s).` : 'Nenhum disjuntor com circuito ligado ainda.';
      if (r.caderno !== caderno) mudar(r.caderno);
      else render();
    } }, 'Importar do quadro');
    const filtros = h('div', { class: 'cad-filtros', 'aria-label': 'Marcar para somar' }, h('span', {}, 'Somar:'), ...filtrosRapidos(regras).map((f) => h('button', { type: 'button', class: 'cad-filtro', 'data-filtro': f.id, onclick: () => mudar(aplicarFiltro(caderno, regras, f.id)) }, f.nome)));
    return [h('div', { class: 'cad-acoes' }, novo, imp), aviso ? h('p', { class: 'cad-nota' }, aviso) : null, caderno.linhas.length ? filtros : null,
      caderno.linhas.length ? h('div', { class: 'cad-linhas' }, caderno.linhas.map(renderLinha))
        : h('p', { class: 'cad-vazio' }, 'Nenhum circuito ainda. Crie com "+ Circuito" ou traga o que já está no quadro. Marque quais entram no total.')];
  }
  function renderTotal() {
    if (aba !== 'calculadora' || !caderno.linhas.length) {
      rodape.hidden = true;
      return;
    }
    const t = calcularTotal(caderno, regras, forn());
    rodape.hidden = false;
    rodape.replaceChildren(...[
      h('div', { class: 'cad-total-linha', 'data-total': '' }, h('b', {}, `Marcadas: ${t.linhas}`), ` · ${num(t.potenciaW, 0)} W · ${num(t.correnteA)} A${t.geralA ? ` → geral 2P ${t.geralA} A` : ''}`),
      t.fases ? h('div', { class: `cad-total-fases${t.desequilibrioAlto ? ' alerta' : ''}` }, `F1 ${num(t.fases.F1.potenciaW, 0)} W (${num(t.fases.F1.correnteA)} A) · F2 ${num(t.fases.F2.potenciaW, 0)} W (${num(t.fases.F2.correnteA)} A) · desequilíbrio ${num(t.desequilibrioPct, 0)} %`) : null,
      ...t.avisos.map((a) => h('div', { class: 'cad-aviso' }, `⚠ ${a}`)),
      h('div', { class: 'cad-nota' }, 'Só sugestão: nada aqui trava o jogo. Sem fator de demanda.')].filter(Boolean));
  }
  function render() {
    if (el.hidden) return;
    abaGuia.classList.toggle('ativa', aba === 'guia');
    abaCalc.classList.toggle('ativa', aba === 'calculadora');
    abaGuia.setAttribute('aria-selected', String(aba === 'guia'));
    abaCalc.setAttribute('aria-selected', String(aba === 'calculadora'));
    trocarConteudo(corpo, ...(aba === 'guia' ? renderGuia() : renderCalc()).filter(Boolean));
    renderTotal();
  }

  function abrir({ aba: a = null, pagina: p = undefined } = {}) {
    if (a) aba = a;
    if (p !== undefined) {
      pagina = p;
      aba = 'guia';
      busca = '';
    }
    aviso = '';
    const estava = !el.hidden;
    el.hidden = false;
    render();
    if (!estava) aoAbrir(true);
    setTimeout(() => (aba === 'guia' && !pagina ? corpo.querySelector('.cad-busca') : fecharB)?.focus({ preventScroll: true }), 0);
  }
  function fechar() {
    if (el.hidden) return false;
    el.hidden = true;
    document.activeElement?.blur?.();
    aoAbrir(false);
    return true;
  }
  return {
    abrir,
    fechar,
    alternar: () => (el.hidden ? abrir() : fechar()),
    get aberto() {
      return !el.hidden;
    },
    get caderno() {
      return caderno;
    },
    get aba() {
      return aba;
    },
    get pagina() {
      return pagina;
    },
    definir(c) {
      caderno = c ?? criarCaderno();
      abertas.clear();
      render();
    },
    total: () => calcularTotal(caderno, regras, forn()),
    elemento: el,
  };
}
