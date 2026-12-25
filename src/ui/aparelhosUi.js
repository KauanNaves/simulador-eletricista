// Menu da tomada (rodada 23): escolher o aparelho (icone, potencia, corrente, tensao; categorias, busca e os usados ha
// pouco primeiro) e, na tomada ocupada, ligar/desligar, tirar ou trocar. So DOM; as regras estao em src/jogo/aparelhos.js.
// Fecha com Esc, no X ou tocando fora. Nada dele fica no HUD.
import { h, trocarConteudo } from './dom.js';
import { iconeAparelho } from './iconesAparelhos.js';
import { itensDoMenu, correnteNominal } from '../jogo/aparelhos.js';

const CHAVE_RECENTES = 'simulador-eletricista:aparelhos-recentes';
const MAX_RECENTES = 6;
const num = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
const reais = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
const volts = (t) => (t === 'bivolt' ? 'bivolt' : `${t} V`);

/**
 * raiz: o #hud. acoes: { plugar(chave, id) → erro|null, tirar(chave), ligar(chave, bool) }.
 * dados(pontoId) → itens de energiaLivre().tomadas[pontoId] (uma entrada por tomada) ou null. fornecimento() → id.
 * Devolve { abrir(pontoId, chave?), fechar(), atualizar(), aberto }.
 */
export function criarAparelhosUi(raiz, { regras, dados, fornecimento, acoes, dano = () => null, storage = null, aoAbrir = () => {}, aoFechar = () => {} }) {
  let ponto = null;
  let sel = null; // chave da tomada da parede em foco
  let escolhendo = null; // chave que vai receber o aparelho (null = mostra o que esta ligado)
  let categoria = null;
  let busca = '';
  let erro = '';
  let recentes = [];
  try {
    const r = JSON.parse(storage?.getItem(CHAVE_RECENTES) ?? '[]');
    if (Array.isArray(r)) recentes = r.filter((x) => typeof x === 'string').slice(0, MAX_RECENTES);
  } catch {
    /* sem storage */
  }
  const caixa = h('div', { class: 'apar-caixa' });
  const el = h('div', { class: 'apar-menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Aparelhos da tomada', tabindex: '-1', hidden: true }, caixa);
  raiz.append(el);
  el.addEventListener('pointerdown', (e) => {
    if (e.target === el) fechar({ voltar: true });
  });
  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // as teclas do jogo nao valem com o menu aberto
    if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
    }
  });

  const icone = (id) => {
    const s = h('span', { class: 'livre-card-icone' });
    s.innerHTML = iconeAparelho(id);
    return s;
  };
  const botao = (texto, chave, fn, classe = 'secundario') => h('button', { type: 'button', class: `botao ${classe} pequeno`, 'data-chave': chave, onclick: fn }, texto);

  function lembrar(id) {
    recentes = [id, ...recentes.filter((x) => x !== id)].slice(0, MAX_RECENTES);
    try {
      storage?.setItem(CHAVE_RECENTES, JSON.stringify(recentes));
    } catch {
      /* sem storage */
    }
  }
  function escolher(ap) {
    const chave = escolhendo;
    if (!ap.adaptador && dano(ap.id)) acoes.novo(ap.id); // rodada 23: o seu queimou; escolher de novo compra outro
    erro = acoes.plugar(chave, ap.id) ?? '';
    if (erro) return void desenhar();
    if (!ap.adaptador) lembrar(ap.id);
    escolhendo = null;
    // Aparelho direto na parede: pronto, volta ao jogo. No benjamim segue aberto para encher as outras.
    if (!ap.adaptador && !chave.includes('/')) fechar({ voltar: true });
    else desenhar();
  }

  /** Cartao de um aparelho no menu; `tomada`: { tensaoV, tomadaA } onde ele vai entrar. */
  function cartao(ap, tomada) {
    const difere = !ap.adaptador && ap.tensaoV !== 'bivolt' && tomada.marcacaoV && Number(ap.tensaoV) !== tomada.marcacaoV;
    const queimou = ap.adaptador ? null : dano(ap.id);
    const naoEntra = (ap.plugue ?? 10) > tomada.tomadaA;
    return h('button', {
      type: 'button', class: `livre-card apar-card${naoEntra ? ' nao-entra' : ''}${queimou ? ' queimado' : ''}`, 'data-aparelho': ap.id, 'data-chave': `ap-${ap.id}`,
      'aria-label': ap.adaptador ? `${ap.nomeBase}, até ${ap.correnteMaxA} A` : `${ap.nomeBase}, ${ap.potenciaW} W, ${volts(ap.tensaoV)}, plugue de ${ap.plugue ?? 10} A${queimou ? `, queimado: novo por ${reais(queimou.preco)}` : ''}`,
      onclick: () => escolher(ap),
    }, icone(ap.id), h('span', { class: 'livre-card-nome' }, ap.nomeBase),
    h('span', { class: 'apar-dados' }, ap.adaptador ? `até ${ap.correnteMaxA} A` : `${num(ap.potenciaW)} W · ${num(correnteNominal(ap, tomada.marcacaoV))} A`),
    h('span', { class: 'apar-selos' }, ap.adaptador ? null : h('b', { class: `apar-tensao${difere ? ' difere' : ''}` }, volts(ap.tensaoV)),
      ap.plugue === 20 ? h('b', { class: 'apar-plugue' }, 'plugue 20 A') : null, queimou ? h('b', { class: 'apar-queimado' }, `queimado · novo ${reais(queimou.preco)}`) : null));
  }

  function telaEscolha(tomada) {
    const naParede = !escolhendo.includes('/');
    const grade = h('div', { class: 'livre-grade', 'data-rolagem': 'aparelhos' });
    const encher = () => {
      const itens = itensDoMenu(regras, { fornecimento: fornecimento(), categoria, busca, recentes, adaptadores: naParede });
      grade.replaceChildren(itens.length ? h('div', { class: 'livre-grupo' }, itens.map((ap) => cartao(ap, tomada))) : h('p', { class: 'apar-vazio' }, 'Nenhum aparelho com esse nome.'));
    };
    const campo = h('input', { class: 'apar-busca', type: 'search', placeholder: 'Buscar aparelho', 'aria-label': 'Buscar aparelho', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', 'data-chave': 'busca', value: busca,
      oninput: (e) => {
        busca = e.target.value;
        encher();
      } });
    const cats = [{ id: null, nome: 'Todos' }, ...(regras.livre.aparelhos.categorias ?? []), ...(naParede ? [{ id: 'adaptadores', nome: 'Benjamim e extensão' }] : [])];
    const abas = h('div', { class: 'livre-abas apar-abas' }, campo, cats.map((c) => h('button', {
      type: 'button', class: `livre-aba${c.id === categoria ? ' ativa' : ''}`, 'data-categoria': c.id ?? 'todos', 'data-chave': `cat-${c.id}`, 'aria-pressed': String(c.id === categoria),
      onclick: () => {
        categoria = c.id;
        desenhar();
      } }, c.nome)));
    encher();
    return [abas, grade];
  }

  /** Linha do aparelho ligado: estado e botoes. */
  function linha(ap, chave, tomada) {
    const estado = ap.adaptador ? `${num(tomada.correnteA)} A de ${Math.min(ap.correnteMaxA, tomada.tomadaA)} A`
      : ap.queimado ? `Queimado. ${dano(ap.id)?.texto ?? 'Recebeu tensão errada.'}`
        : !ap.botao ? 'Desligado'
          : ap.ligada ? `Ligado · ${num(ap.correnteA)} A`
            : ap.fraco ? `Fraco: só ${num(ap.tensaoAgoraV)} V` : 'Sem energia na tomada';
    const classe = ap.adaptador ? (tomada.correnteA > Math.min(ap.correnteMaxA, tomada.tomadaA) * 1.02 ? 'ruim' : '') : ap.queimado ? 'ruim' : ap.botao && ap.ligada ? 'bom' : '';
    return h('div', { class: 'apar-linha', 'data-tomada': chave }, icone(ap.id),
      h('div', { class: 'apar-info' }, h('strong', {}, ap.nomeBase),
        ap.adaptador ? null : h('span', {}, `${num(ap.potenciaW)} W · `, h('b', { class: 'apar-tensao' }, volts(ap.tensaoV))),
        h('span', { class: `apar-estado ${classe}` }, estado)),
      h('div', { class: 'apar-botoes' },
        ap.adaptador || ap.queimado ? null : botao(ap.botao ? 'Desligar' : 'Ligar', `ligar-${chave}`, () => (acoes.ligar(chave, !ap.botao), desenhar()), ap.botao ? 'secundario' : ''),
        ap.queimado ? botao(`Trocar por um novo${dano(ap.id) ? ` (${reais(dano(ap.id).preco)})` : ''}`, `novo-${chave}`, () => (acoes.novo(ap.id), desenhar()), '') : null,
        botao(ap.queimado ? 'Outro aparelho' : 'Trocar', `trocar-${chave}`, () => comecar(chave)),
        botao('Tirar', `tirar-${chave}`, () => (acoes.tirar(chave), desenhar()))));
  }
  function comecar(chave) {
    escolhendo = chave;
    categoria = null;
    busca = '';
    erro = '';
    desenhar();
  }

  function desenhar() {
    const itens = dados(ponto);
    const tomada = itens?.find((t) => t.chave === sel) ?? itens?.[0];
    if (!tomada) return void fechar();
    sel = tomada.chave;
    if (!tomada.aparelho && escolhendo !== sel) escolhendo = sel; // vazia: direto no menu
    const noBenjamim = escolhendo?.includes('/');
    const onde = noBenjamim ? { ...tomada, tomadaA: tomada.aparelho.correnteMaxA } : tomada;
    const titulo = noBenjamim ? `${tomada.aparelho.nome} · tomada ${escolhendo.split('/')[1]}` : itens.length > 1 ? `Tomada ${tomada.nome.toLowerCase()}` : 'Tomada';
    const topo = h('div', { class: 'livre-mat-topo apar-topo' }, h('h2', {}, titulo),
      h('span', { class: 'livre-mat-slot' }, `${onde.tomadaA} A · `, h('b', { class: 'apar-tensao' }, tomada.marcacaoV ? `${tomada.marcacaoV} V` : 'sem ligação'), tomada.marcacaoV && !(tomada.tensaoV > 60) ? ' · sem energia' : ''),
      escolhendo && tomada.aparelho ? botao('Voltar', 'voltar', () => {
        escolhendo = null;
        erro = '';
        desenhar();
      }) : null,
      h('button', { type: 'button', class: 'botao secundario pequeno apar-fechar', 'aria-label': 'Fechar', 'data-chave': 'fechar', onclick: () => fechar({ voltar: true }) }, '✕'));
    const qual = itens.length > 1 && !noBenjamim ? h('div', { class: 'livre-abas apar-tomadas' }, itens.map((t) => h('button', {
      type: 'button', class: `livre-aba${t.chave === sel ? ' ativa' : ''}`, 'data-qual': t.chave, 'data-chave': `qual-${t.chave}`, 'aria-pressed': String(t.chave === sel),
      onclick: () => {
        sel = t.chave;
        escolhendo = null;
        erro = '';
        desenhar();
      } }, `${t.nome}: ${t.aparelho?.nomeBase ?? 'vazia'}`))) : null;
    const corpo = escolhendo ? telaEscolha(onde) : [h('div', { class: 'livre-grade apar-lista', 'data-rolagem': 'ligados' }, linha(tomada.aparelho, tomada.chave, tomada),
      (tomada.bocas ?? []).map((b) => (b.aparelho ? linha(b.aparelho, b.chave, tomada)
        : h('button', { type: 'button', class: 'apar-linha apar-livre', 'data-tomada': b.chave, 'data-chave': `boca-${b.chave}`, onclick: () => comecar(b.chave) }, `${b.nome}: vazia. Ligar um aparelho`))))];
    trocarConteudo(caixa, topo, ...(qual ? [qual] : []), ...(erro ? [h('p', { class: 'apar-erro', role: 'alert' }, erro)] : []), ...corpo);
  }

  /** chave: a tomada mirada (na dupla, a de cima ou a de baixo). */
  function abrir(pontoId, chave = null) {
    if (!dados(pontoId)) return false;
    ponto = pontoId;
    sel = chave ?? pontoId;
    escolhendo = null;
    categoria = null;
    busca = '';
    erro = '';
    el.hidden = false;
    desenhar();
    aoAbrir(true);
    el.focus({ preventScroll: true });
    return true;
  }
  /** voltar: o jogador fechou por escolha (o mouse volta a olhar no PC). */
  function fechar({ voltar = false } = {}) {
    if (el.hidden) return false;
    el.hidden = true;
    ponto = null;
    caixa.replaceChildren();
    aoAbrir(false);
    aoFechar(voltar);
    return true;
  }
  return {
    abrir,
    fechar: () => fechar(),
    atualizar: () => !el.hidden && desenhar(),
    get aberto() {
      return !el.hidden;
    },
  };
}
