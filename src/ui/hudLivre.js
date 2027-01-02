// HUD do modo Livre (sandbox). Tela limpa: mira, barra de ferramentas compacta embaixo, uma dica curta perto da
// mira (some sozinha) e o ☰ no canto. Paineis grandes (menu de equipamentos, inspecao, ajuda) so por tecla/botao,
// Esc fecha. So DOM: recebe um resumo (vm) da interacao a cada quadro e chama callbacks. Sem three.js.
import { h } from './dom.js';
import { CATEGORIAS_LIVRES } from '../jogo/livre.js';
import { iconeDe } from './icones.js';
import { paraCorrigir } from '../jogo/inspecaoLivre.js';

/** <span> com o icone SVG do item (desenho de src/ui/icones.js). */
const spanIcone = (classe, id) => {
  const s = h('span', { class: classe, 'aria-hidden': 'true' });
  if (id) s.innerHTML = iconeDe(id);
  return s;
};
const TEMPO_DICA_MS = 2600;

/** Rotulo curto para a barra (cabe em ~60 px). */
export function rotuloCurto(item) {
  if (!item) return '';
  const d = item.dados;
  if (item.tipo === 'quadro') return `QDC ${d.modulos}`;
  if (item.tipo === 'fio') return `${String(d.secaoMm2).replace('.', ',')}`;
  if (item.tipo === 'eletroduto') return item.nome.match(/([\d/]+")/)?.[1] ?? `Ø${d.diametroMm}`;
  if (item.dados?.tipo === 'bornes') return `${d.pecas} born.`;
  if (item.dados?.tipo === 'repartidor') return 'Repart.';
  if (item.dados?.trilho) return 'Trilho';
  if (item.tipo === 'componente') return item.dados.tipo === 'dps' ? 'DPS' : item.nome.replace('DR ', 'DR').replace(' A', 'A');
  if (item.tipo === 'ferramenta') return d.curto ?? item.nome.split(' ')[0];
  return { 'tomada-10': 'T 10A', 'tomada-20': 'T 20A', 'interruptor-simples': 'Int.', 'interruptor-paralelo': 'Paral.', 'interruptor-intermediario': 'Interm.', 'interruptor-duplo': '2 S', 'interruptor-tomada': 'S+T10', 'tomada-dupla': '2T 10A', 'luz-teto': 'Luz', arandela: 'Arand.', chuveiro: 'Chuv.', 'caixa-4x2': '4×2', 'caixa-4x4': '4×4', 'caixa-octogonal': 'Oct.', 'caixa-20x20': '20×20' }[d.chave] ?? d.curto ?? item.nome;
}

/**
 * catalogo: catalogoLivre(regras). acoes: { aoSlot(i), aoEscolherItem(id), aoInspecao(), aoMaterial(abrir), aoFechar() }.
 * Devolve { render(vm), abrirMaterial(v), abrirInspecao(itens|false), materialAberto, inspecaoAberta, painelAberto,
 *           fecharPaineis() → bool, dica(texto, ms), definirToque(v), elementos }.
 */
export function criarHudLivre(raiz, { catalogo, acoes }) {
  const porId = new Map(catalogo.map((i) => [i.id, i]));
  let toque = false;

  const mira = h('div', { class: 'hud-mira livre-mira', hidden: true });
  const dica = h('div', { class: 'livre-dica', role: 'status', 'aria-live': 'polite', hidden: true });
  const orcamento = h('div', { class: 'livre-orcamento', title: 'Custo do material usado' });
  const barra = h('div', { class: 'livre-barra', role: 'toolbar', 'aria-label': 'Barra de ferramentas (teclas 1 a 9)' });
  const slots = [];
  for (let i = 0; i < 9; i++) {
    const b = h('button', { type: 'button', class: 'livre-slot', 'data-slot': String(i), onclick: () => aoSlot(i) },
      h('span', { class: 'livre-slot-tecla' }, String(i + 1)), h('span', { class: 'livre-slot-icone', 'aria-hidden': 'true' }), h('span', { class: 'livre-slot-nome' }));
    slots.push(b);
    barra.append(b);
  }
  const nomeItem = h('div', { class: 'livre-item-nome', 'aria-hidden': 'true' });
  const botaoMaterial = h('button', { type: 'button', class: 'livre-botao-material', onclick: () => abrirMaterial(true), title: 'Material (Tab ou I)' }, 'Material ', h('kbd', {}, 'Tab'));
  barra.prepend(botaoMaterial);
  // Rodada 19 (celular): a barra fica recolhida atras do item atual (o botao Material/Barra). Tocar nele abre a barra
  // (5 visiveis, rola para o lado, com o Material no comeco); escolher um item recolhe de novo.
  let barraAberta = false;
  let slotAtual = 0;
  function abrirBarra(v) {
    barraAberta = !!v && toque;
    barra.classList.toggle('aberta', barraAberta);
    slots[slotAtual]?.setAttribute('aria-expanded', String(barraAberta));
    if (barraAberta) setTimeout(() => slots[slotAtual]?.scrollIntoView?.({ inline: 'center', block: 'nearest' }), 0);
  }
  function aoSlot(i) {
    if (toque && !barraAberta && i === slotAtual) return abrirBarra(true);
    acoes.aoSlot(i);
    if (toque) abrirBarra(false);
  }

  // ---------- menu de equipamentos ----------
  let categoria = 'pontos';
  // Rodada 22 (tutorial): itens do passo destacados (nao bloqueia nada); ao abrir com destaque novo, vai na categoria dele.
  let destaque = new Set();
  let destaqueVisto = '';
  const abas = h('div', { class: 'livre-abas', role: 'tablist' });
  const grade = h('div', { class: 'livre-grade', 'data-rolagem': 'grade' });
  const fecharMat = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => abrirMaterial(false) }, 'Fechar ', h('kbd', {}, 'Esc'));
  const textoSlot = h('span', { class: 'livre-mat-slot' });
  const material = h('div', { class: 'livre-material', role: 'dialog', 'aria-label': 'Menu de equipamentos', hidden: true },
    h('div', { class: 'livre-mat-topo' }, h('h2', {}, 'Material'), textoSlot, fecharMat),
    abas, grade);
  function desenharAbas() {
    const comDestaque = new Set([...destaque].map((id) => porId.get(id)?.categoria).filter(Boolean));
    abas.replaceChildren(...CATEGORIAS_LIVRES.map((c) => h('button', {
      type: 'button', role: 'tab', class: `livre-aba${c.id === categoria ? ' ativa' : ''}${comDestaque.has(c.id) ? ' destaque' : ''}`, 'aria-selected': String(c.id === categoria), 'data-categoria': c.id,
      onclick: () => {
        categoria = c.id;
        desenharAbas();
        desenharGrade();
      },
    }, c.nome)));
  }
  function desenharGrade() {
    const itens = catalogo.filter((i) => i.categoria === categoria);
    const grupos = new Map();
    for (const i of itens) grupos.set(i.grupo, [...(grupos.get(i.grupo) ?? []), i]);
    grade.replaceChildren(...[...grupos].flatMap(([g, lista]) => [
      h('h3', {}, g),
      h('div', { class: 'livre-grupo' }, lista.map((i) => h('button', {
        type: 'button', class: `livre-card${destaque.has(i.id) ? ' destaque' : ''}`, 'data-item': i.id, title: destaque.has(i.id) ? `${i.nome} (para este passo do tutorial)` : i.nome,
        onclick: () => acoes.aoEscolherItem(i.id),
      },
      spanIcone('livre-card-icone', i.id),
      h('span', { class: 'livre-card-nome' }, i.nome),
      i.precoTexto ? h('span', { class: 'livre-card-preco' }, `${i.precoTexto}${i.unidade ?? ''}`) : null))),
    ]));
    grade.scrollTop = 0;
    if (destaque.size) setTimeout(() => grade.querySelector('.livre-card.destaque')?.scrollIntoView?.({ block: 'nearest' }), 0);
  }
  function abrirMaterial(v = true) {
    material.hidden = !v;
    if (v) abrirBarra(false);
    if (v) {
      fecharInspecao();
      const k = [...destaque].join(',');
      if (k && k !== destaqueVisto) {
        destaqueVisto = k;
        categoria = porId.get([...destaque].find((id) => porId.has(id)))?.categoria ?? categoria;
      }
      desenharAbas();
      desenharGrade();
      setTimeout(() => abas.querySelector('.ativa')?.focus(), 0);
    }
    acoes.aoMaterial?.(v);
  }

  // ---------- inspecao ----------
  // Rodada 33: tudo aparece (antes so os 8 primeiros), em grupos: o que esta desligado agora, o que e para corrigir e, fechados,
  // os avisos e o acabamento (abrem sozinhos quando nao ha nada para corrigir).
  const corpoInsp = h('div', { class: 'livre-insp-corpo', 'data-rolagem': 'insp' });
  const resumoInsp = h('p', { class: 'livre-insp-resumo' });
  const fecharInsp = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => abrirInspecao(false) }, 'Fechar ', h('kbd', {}, 'Esc'));
  const inspecao = h('div', { class: 'livre-inspecao', role: 'dialog', 'aria-label': 'Inspeção NBR 5410', hidden: true },
    h('div', { class: 'livre-mat-topo' }, h('h2', {}, 'Inspeção · NBR 5410'), fecharInsp), resumoInsp, corpoInsp);
  const NOME_TIPO = { choque: 'Choque', desarme: 'Desarma', queima: 'Queima', luz: 'Luz', aquecimento: 'Esquenta', fora_da_norma: 'Fora da norma', incompleto: 'Incompleto', agora: 'Desligado', aviso: 'Aviso', acabamento: 'Acabamento' };
  const listaDeItens = (itens) => h('ul', { class: 'livre-insp-lista' }, ...itens.map((i) => h('li', { class: `insp-${i.tipo}` },
    h('strong', {}, NOME_TIPO[i.tipo] ?? i.tipo), i.onde ? h('span', { class: 'insp-onde' }, i.onde) : null, h('span', { class: 'insp-texto' }, i.texto))));
  function abrirInspecao(itens, rodape = '') {
    if (!itens) return fecharInspecao();
    material.hidden = true;
    inspecao.hidden = false;
    const corrigir = paraCorrigir(itens), de = (tipo) => itens.filter((i) => i.tipo === tipo);
    const agora = de('agora'), n = corrigir.length;
    resumoInsp.textContent = `${n ? `${n} ${n > 1 ? 'problemas' : 'problema'} para corrigir.` : 'Nada para corrigir ✓'}${rodape ? ` ${rodape}.` : ''}`; // rodada 23: prejuizo com o que queimou
    const grupo = (nome, lista) => (lista.length ? h('details', { class: 'livre-insp-grupo', ...(n || agora.length ? {} : { open: true }) }, h('summary', {}, `${nome} (${lista.length})`), listaDeItens(lista)) : null);
    corpoInsp.replaceChildren(...[agora.length + n ? listaDeItens([...agora, ...corrigir]) : null, grupo('Avisos', de('aviso')), grupo('Acabamento', de('acabamento'))].filter(Boolean));
    corpoInsp.scrollTop = 0;
    setTimeout(() => fecharInsp.focus(), 0);
    acoes.aoMaterial?.(true);
  }
  function fecharInspecao() {
    if (inspecao.hidden) return false;
    inspecao.hidden = true;
    acoes.aoMaterial?.(false);
    return true;
  }

  barra.append(orcamento); // contador discreto do custo, na ponta da barra
  raiz.append(mira, dica, nomeItem, barra, material, inspecao);

  // ---------- dica curta: aparece quando muda e some sozinha ----------
  let textoDica = '';
  let dicaAte = 0;
  let dicaFixa = null; // { texto, ate } (mensagens: avisar)
  function mostrarDica(texto, ms = TEMPO_DICA_MS) {
    dicaFixa = { texto, ate: performance.now() + ms };
  }

  let chaveBarra = '';
  function render(vm) {
    const agora = performance.now();
    const painel = !material.hidden || !inspecao.hidden || vm.painel;
    mira.hidden = !vm.mira || painel;
    if (vm.mira) mira.className = `hud-mira livre-mira ${vm.mira}`;
    barra.hidden = vm.planta || vm.close;
    orcamento.hidden = vm.planta || vm.close || painel;
    if (orcamento.textContent !== vm.orcamento) orcamento.textContent = vm.orcamento ?? '';
    const k = JSON.stringify([vm.barra, vm.slot, toque]);
    if (k !== chaveBarra) {
      chaveBarra = k;
      slotAtual = vm.slot;
      vm.barra.forEach((id, i) => {
        const it = porId.get(id);
        const b = slots[i];
        b.classList.toggle('ativo', i === vm.slot);
        b.classList.toggle('vazio', !it);
        b.setAttribute('aria-pressed', String(i === vm.slot));
        b.setAttribute('aria-label', `${i + 1}: ${it ? it.nome : 'vazio'}`);
        b.title = it ? it.nome : 'Vazio: escolha no Material';
        const ic = b.children[1];
        if (ic.dataset.item !== (it?.id ?? '')) {
          ic.dataset.item = it?.id ?? '';
          ic.innerHTML = it ? iconeDe(it.id) : '';
        }
        b.children[2].textContent = rotuloCurto(it);
      });
      textoSlot.textContent = `vai para a posição ${vm.slot + 1} da barra`;
      const atual = porId.get(vm.barra[vm.slot]);
      nomeItem.textContent = atual ? `${atual.nome}${atual.precoTexto ? ` · ${atual.precoTexto}${atual.unidade ?? ''}` : ''}` : '';
      nomeItem.classList.remove('some');
      void nomeItem.offsetWidth;
      nomeItem.classList.add('some');
    }
    nomeItem.hidden = painel || vm.planta || vm.close;
    // Dica: mensagem (avisar) ganha; senao a contextual, que some depois de alguns segundos parada.
    let texto = '';
    let classe = '';
    if (dicaFixa && agora < dicaFixa.ate) {
      texto = dicaFixa.texto;
      classe = 'aviso';
    } else {
      dicaFixa = null;
      if (vm.dica !== textoDica) {
        textoDica = vm.dica ?? '';
        dicaAte = agora + TEMPO_DICA_MS;
      }
      if (agora < dicaAte) texto = textoDica;
    }
    if (vm.mensagem) {
      texto = vm.mensagem;
      classe = 'aviso';
    }
    dica.hidden = !texto || painel || vm.planta || vm.close;
    if (dica.textContent !== texto) dica.textContent = texto;
    dica.className = `livre-dica ${classe}${vm.dicaErro && !classe ? ' erro' : ''}`;
  }

  return {
    render,
    abrirMaterial,
    abrirInspecao,
    dica: mostrarDica,
    get materialAberto() {
      return !material.hidden;
    },
    get inspecaoAberta() {
      return !inspecao.hidden;
    },
    get painelAberto() {
      return !material.hidden || !inspecao.hidden;
    },
    fecharPaineis() {
      if (!material.hidden) {
        abrirMaterial(false);
        return true;
      }
      return fecharInspecao();
    },
    definirToque(v) {
      toque = v;
      chaveBarra = '';
      barra.classList.toggle('compacta', !!v); // rodada 19: recolhida atras do item atual; o Material fica dentro dela
      abrirBarra(false);
    },
    abrirBarra,
    /** Rodada 22: itens do Material destacados para o passo do tutorial ([] tira). */
    destacarMaterial(ids = []) {
      const k = ids.join(',');
      if (k === [...destaque].join(',')) return;
      destaque = new Set(ids);
      if (!material.hidden) {
        desenharAbas();
        desenharGrade();
      }
    },
    get destaque() {
      return [...destaque];
    },
    get barraAberta() {
      return barraAberta;
    },
    elementos: { mira, dica, barra, orcamento, material, inspecao },
  };
}
