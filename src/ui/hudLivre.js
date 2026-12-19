// HUD do modo Livre (sandbox). Tela limpa: mira, barra de ferramentas compacta embaixo, uma dica curta perto da
// mira (some sozinha) e o ☰ no canto. Paineis grandes (menu de equipamentos, inspecao, ajuda) so por tecla/botao,
// Esc fecha. So DOM: recebe um resumo (vm) da interacao a cada quadro e chama callbacks. Sem three.js.
import { h } from './dom.js';
import { CATEGORIAS_LIVRES } from '../jogo/livre.js';
import { CORES_FIO } from '../jogo/fios.js';

const COR = (cor) => {
  const c = CORES_FIO.find((k) => k.cor === cor);
  if (!c) return '#888';
  return c.listra ? `repeating-linear-gradient(135deg, ${c.hex} 0 4px, ${c.listra} 4px 8px)` : c.hex;
};
const ICONE_TIPO = { quadro: '▦', ponto: '◫', componente: '▮', eletroduto: '〰', fio: '━', ferramenta: '✋' };
const ICONE_FERR = { mao: '✋', desencapador: '✂', chave: '🪛', etiqueta: '🏷', marreta: '🔨', remover: '✖' };
const TEMPO_DICA_MS = 2600;

/** Rotulo curto para a barra (cabe em ~60 px). */
export function rotuloCurto(item) {
  if (!item) return '';
  const d = item.dados;
  if (item.tipo === 'quadro') return `QDC ${d.modulos}`;
  if (item.tipo === 'fio') return `${String(d.secaoMm2).replace('.', ',')}`;
  if (item.tipo === 'eletroduto') return item.nome.match(/([\d/]+")/)?.[1] ?? `Ø${d.diametroMm}`;
  if (item.tipo === 'componente') return item.nome.replace('DR ', 'DR').replace(' A', 'A');
  if (item.tipo === 'ferramenta') return item.nome.split(' ')[0];
  return { 'tomada-10': 'T 10A', 'tomada-20': 'T 20A', 'interruptor-simples': 'Int.', 'interruptor-paralelo': 'Paral.', 'luz-teto': 'Luz', arandela: 'Arand.', chuveiro: 'Chuv.', 'caixa-4x2': '4×2', 'caixa-4x4': '4×4', 'caixa-octogonal': 'Oct.' }[d.chave] ?? item.nome;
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
    const b = h('button', { type: 'button', class: 'livre-slot', 'data-slot': String(i), onclick: () => acoes.aoSlot(i) },
      h('span', { class: 'livre-slot-tecla' }, String(i + 1)), h('span', { class: 'livre-slot-icone' }), h('span', { class: 'livre-slot-nome' }));
    slots.push(b);
    barra.append(b);
  }
  const nomeItem = h('div', { class: 'livre-item-nome', 'aria-hidden': 'true' });
  const botaoMaterial = h('button', { type: 'button', class: 'livre-botao-material', onclick: () => abrirMaterial(true), title: 'Material (Tab ou I)' }, 'Material ', h('kbd', {}, 'Tab'));
  barra.prepend(botaoMaterial);

  // ---------- menu de equipamentos ----------
  let categoria = 'pontos';
  const abas = h('div', { class: 'livre-abas', role: 'tablist' });
  const grade = h('div', { class: 'livre-grade', 'data-rolagem': 'grade' });
  const fecharMat = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => abrirMaterial(false) }, 'Fechar ', h('kbd', {}, 'Esc'));
  const textoSlot = h('span', { class: 'livre-mat-slot' });
  const material = h('div', { class: 'livre-material', role: 'dialog', 'aria-label': 'Menu de equipamentos', hidden: true },
    h('div', { class: 'livre-mat-topo' }, h('h2', {}, 'Material'), textoSlot, fecharMat),
    abas, grade);
  function desenharAbas() {
    abas.replaceChildren(...CATEGORIAS_LIVRES.map((c) => h('button', {
      type: 'button', role: 'tab', class: `livre-aba${c.id === categoria ? ' ativa' : ''}`, 'aria-selected': String(c.id === categoria), 'data-categoria': c.id,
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
        type: 'button', class: 'livre-card', 'data-item': i.id, title: i.nome,
        onclick: () => acoes.aoEscolherItem(i.id),
      },
      i.tipo === 'fio' ? h('span', { class: 'livre-cor', style: `background:${COR(i.dados.cor)}` }) : h('span', { class: 'livre-card-icone' }, i.tipo === 'ferramenta' ? ICONE_FERR[i.dados.ferramenta] : ICONE_TIPO[i.tipo]),
      h('span', { class: 'livre-card-nome' }, i.nome),
      i.precoTexto ? h('span', { class: 'livre-card-preco' }, `${i.precoTexto}${i.unidade ?? ''}`) : null))),
    ]));
    grade.scrollTop = 0;
  }
  function abrirMaterial(v = true) {
    material.hidden = !v;
    if (v) {
      fecharInspecao();
      desenharAbas();
      desenharGrade();
      setTimeout(() => abas.querySelector('.ativa')?.focus(), 0);
    }
    acoes.aoMaterial?.(v);
  }

  // ---------- inspecao ----------
  const listaInsp = h('ul', { class: 'livre-insp-lista', 'data-rolagem': 'insp' });
  const resumoInsp = h('p', { class: 'livre-insp-resumo' });
  const fecharInsp = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => abrirInspecao(false) }, 'Fechar ', h('kbd', {}, 'Esc'));
  const inspecao = h('div', { class: 'livre-inspecao', role: 'dialog', 'aria-label': 'Inspeção NBR 5410', hidden: true },
    h('div', { class: 'livre-mat-topo' }, h('h2', {}, 'Inspeção · NBR 5410'), fecharInsp), resumoInsp, listaInsp);
  const NOME_TIPO = { choque: 'Choque', desarme: 'Desarma', aquecimento: 'Esquenta', fora_da_norma: 'Fora da norma', incompleto: 'Incompleto', aviso: 'Aviso' };
  function abrirInspecao(itens) {
    if (!itens) return fecharInspecao();
    material.hidden = true;
    inspecao.hidden = false;
    const max = 8;
    resumoInsp.textContent = itens.length ? `${itens.length} problema${itens.length > 1 ? 's' : ''} no que está montado. Nada aqui trava o jogo.` : 'Nenhum problema no que está montado ✓';
    listaInsp.replaceChildren(...itens.slice(0, max).map((i) => h('li', { class: `insp-${i.tipo}` }, h('strong', {}, NOME_TIPO[i.tipo] ?? i.tipo), ' ', i.texto)));
    if (itens.length > max) listaInsp.append(h('li', { class: 'insp-mais' }, `… e mais ${itens.length - max}`));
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
      vm.barra.forEach((id, i) => {
        const it = porId.get(id);
        const b = slots[i];
        b.classList.toggle('ativo', i === vm.slot);
        b.classList.toggle('vazio', !it);
        b.setAttribute('aria-pressed', String(i === vm.slot));
        b.setAttribute('aria-label', `${i + 1}: ${it ? it.nome : 'vazio'}`);
        b.title = it ? it.nome : 'Vazio: escolha no Material';
        const ic = b.children[1];
        ic.replaceChildren(it?.tipo === 'fio' ? h('span', { class: 'livre-cor', style: `background:${COR(it.dados.cor)}` }) : (it ? (it.tipo === 'ferramenta' ? ICONE_FERR[it.dados.ferramenta] : ICONE_TIPO[it.tipo]) : ''));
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
      botaoMaterial.hidden = v; // no toque o botao Material fica junto do Usar
    },
    elementos: { mira, dica, barra, orcamento, material, inspecao },
  };
}
