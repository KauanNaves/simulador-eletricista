// UI do tutorial (rodada 22). Tela limpa: um cartao de 1 linha no topo ("Passo 5/14 · ...") que abre ao tocar (a
// explicacao, os itens do passo, o erro explicado e "Mostrar onde"); no celular o cartao recolhido e so o numero do
// passo. Mais a seta na borda da tela (alvo fora de vista), as marcas no close (o borne ou a ponta certos) e a tela de
// conclusao. Dica, Pular passo e Sair ficam no ☰ (partida). So DOM.
import { h } from './dom.js';

/**
 * acoes: { aoMostrarOnde(ligar), aoLivre(), aoRecomecar(), aoAbrir(aberto) }.
 * Devolve { render(est, { toque, close }), esconder(), confirmar(texto, ok), mostrarFim(resumo), fecharFim(),
 *           seta(p | null), marcas(lista), aberto, mostrandoOnde, fimAberto, elementos }.
 */
export function criarTutorialUi(raiz, acoes) {
  let aberto = false;
  let onde = false;
  const num = h('span', { class: 'tut-num' });
  const texto = h('span', { class: 'tut-texto' });
  const cartao = h('button', { type: 'button', class: 'tut-cartao', 'aria-expanded': 'false', title: 'Tutorial: toque para ver o passo (T)', onclick: () => abrir(!aberto) }, num, texto);
  const titulo = h('h2', { class: 'tut-titulo' });
  const explica = h('p', { class: 'tut-explica' });
  const itens = h('ul', { class: 'tut-itens' });
  const erro = h('p', { class: 'tut-erro', role: 'alert', hidden: true });
  const dica = h('p', { class: 'tut-dica' });
  const bOnde = h('button', { type: 'button', class: 'botao pequeno tut-onde', 'aria-pressed': 'false', onclick: () => definirOnde(!onde) }, 'Mostrar onde');
  const confirma = h('div', { class: 'tut-confirma', hidden: true });
  const painel = h('div', { class: 'tut-painel', role: 'region', 'aria-label': 'Passo do tutorial', hidden: true }, titulo, explica, itens, erro, dica, h('div', { class: 'tut-acoes' }, bOnde), confirma);
  const seta = h('div', { class: 'tut-seta', hidden: true, 'aria-hidden': 'true' });
  const marcas = h('div', { class: 'tut-marcas', 'aria-hidden': 'true' });
  // Conclusao.
  const fimTitulo = h('h2', {});
  const fimTexto = h('p', { class: 'tut-fim-texto' });
  const fimNumeros = h('dl', { class: 'tut-fim-numeros' });
  const fimLista = h('ol', { class: 'tut-fim-lista' });
  const bLivre = h('button', { type: 'button', class: 'botao', 'data-tutorial': 'livre', onclick: () => acoes.aoLivre() }, 'Jogar livre nesta casa');
  const bRecomecar = h('button', { type: 'button', class: 'botao secundario', 'data-tutorial': 'recomecar', onclick: () => acoes.aoRecomecar() }, 'Recomeçar tutorial');
  const fim = h('div', { class: 'tut-fim', role: 'dialog', 'aria-label': 'Tutorial concluído', hidden: true },
    h('div', { class: 'tut-fim-caixa' }, h('div', { class: 'tut-fim-selo' }, 'Tutorial concluído'), fimTitulo, fimTexto, fimNumeros, fimLista, h('div', { class: 'tut-fim-botoes' }, bLivre, bRecomecar)));
  raiz.append(cartao, painel, seta, marcas, fim);

  function abrir(v) {
    aberto = !!v;
    painel.hidden = !aberto;
    cartao.setAttribute('aria-expanded', String(aberto));
    if (!aberto) confirma.hidden = true;
    acoes.aoAbrir?.(aberto);
  }
  function definirOnde(v) {
    onde = !!v;
    bOnde.setAttribute('aria-pressed', String(onde));
    bOnde.textContent = onde ? 'Esconder marcador' : 'Mostrar onde';
    acoes.aoMostrarOnde?.(onde);
  }
  let chave = '';
  function render(est, { toque = false, close = false } = {}) {
    cartao.hidden = false;
    cartao.classList.toggle('compacto', toque && !aberto);
    cartao.classList.toggle('erro', !!est.erros.length);
    const k = JSON.stringify([est.numero, est.curto, est.texto, est.itens, est.erros, est.dica, toque]);
    if (k === chave) return;
    chave = k;
    num.textContent = toque && !aberto ? String(est.numero) : `${est.erros.length ? '⚠ ' : ''}Passo ${est.numero}/${est.total}`;
    texto.textContent = est.curto;
    cartao.setAttribute('aria-label', `Tutorial, passo ${est.numero} de ${est.total}: ${est.curto}${est.erros.length ? ' (tem um erro)' : ''}`);
    titulo.textContent = `${est.numero}. ${est.titulo}`;
    explica.textContent = est.texto;
    itens.replaceChildren(...est.itens.map((x) => h('li', { class: x.feito ? 'feito' : '' }, h('span', { class: 'tut-check', 'aria-hidden': 'true' }, x.feito ? '✓' : '○'), x.texto)));
    erro.hidden = !est.erros.length;
    erro.textContent = est.erros.map((x) => x.texto).join(' ');
    dica.textContent = est.dica ? `Próximo: ${est.dica}` : '';
    dica.hidden = !est.dica;
    bOnde.hidden = !est.alvo;
    void close;
  }
  function esconder() {
    cartao.hidden = true;
    painel.hidden = true;
    seta.hidden = true;
    marcas.replaceChildren();
    aberto = false;
    chave = '';
  }
  /** Pergunta dentro do painel (Pular passo). */
  function confirmar(txt, ok) {
    abrir(true);
    confirma.replaceChildren(h('p', {}, txt),
      h('div', { class: 'tut-acoes' },
        h('button', { type: 'button', class: 'botao pequeno', 'data-tutorial': 'confirmar-pular', onclick: () => { confirma.hidden = true; ok(); } }, 'Pular'),
        h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => (confirma.hidden = true) }, 'Voltar')));
    confirma.hidden = false;
  }
  function mostrarFim(r) {
    abrir(false);
    fimTitulo.textContent = r.titulo;
    fimTexto.textContent = r.texto;
    fimNumeros.replaceChildren(h('dt', {}, 'Tempo'), h('dd', {}, r.tempoTexto), h('dt', {}, 'Material'), h('dd', {}, r.custoTexto), ...(r.pulados ? [h('dt', {}, 'Pulados'), h('dd', {}, String(r.pulados))] : []));
    fimLista.replaceChildren(...r.passos.map((p) => h('li', { class: p.pulado ? 'pulado' : '' }, p.titulo, p.pulado ? ' (pulado)' : '')));
    fim.hidden = false;
    setTimeout(() => bLivre.focus(), 0);
  }
  function fecharFim() {
    if (fim.hidden) return false;
    fim.hidden = true;
    return true;
  }
  /** Seta na borda: { x, y, angulo (rad, 0 = direita) } ou null. */
  function definirSeta(p) {
    seta.hidden = !p;
    if (p) seta.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) rotate(${p.angulo}rad)`;
  }
  /** Marcas no close: [{ x, y, r }] (px). */
  function definirMarcas(lista) {
    if (marcas.childElementCount !== lista.length) marcas.replaceChildren(...lista.map(() => h('span', { class: 'tut-marca' })));
    lista.forEach((m, i) => {
      const el = marcas.children[i];
      el.style.transform = `translate(${Math.round(m.x - m.r)}px, ${Math.round(m.y - m.r)}px)`;
      el.style.width = el.style.height = `${Math.round(m.r * 2)}px`;
    });
  }
  return {
    render,
    esconder,
    abrir,
    confirmar,
    mostrarFim,
    fecharFim,
    seta: definirSeta,
    marcas: definirMarcas,
    definirOnde,
    get aberto() {
      return aberto;
    },
    get mostrandoOnde() {
      return onde;
    },
    get fimAberto() {
      return !fim.hidden;
    },
    elementos: { cartao, painel, seta, marcas, fim },
  };
}
