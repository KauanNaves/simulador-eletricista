// Painel de medicao (rodada 15): visor LCD pequeno do multimetro (com o seletor V~ / Ω / A), LED da caneta detectora
// e os 3 LEDs do testador de tomada com a legenda. So DOM. Some quando a ferramenta da mao nao e de medicao.
// render(vm | null): vm = { ferramenta: 'multimetro'|'detector'|'testador', modo, leitura, sub, alerta, leds, aceso }.
import { h } from './dom.js';
import { LEDS_TESTADOR } from '../jogo/medicao.js';

export const MODOS_MULTIMETRO = Object.freeze([
  { id: 'V', texto: 'V~', nome: 'tensão AC' },
  { id: 'ohm', texto: 'Ω', nome: 'continuidade' },
  { id: 'A', texto: 'A', nome: 'alicate' },
]);
const NOME = { multimetro: 'Multímetro', detector: 'Detector de tensão', testador: 'Testador de tomada' };

export function criarMedicaoUi(raiz, { aoModo = () => {} } = {}) {
  const estado = { modo: 'V' };
  const titulo = h('div', { class: 'med-titulo' });
  const modos = h('div', { class: 'med-modos', role: 'radiogroup', 'aria-label': 'Seletor do multímetro' });
  for (const m of MODOS_MULTIMETRO) {
    modos.append(h('button', { type: 'button', class: 'med-modo', 'data-modo': m.id, title: `${m.texto} — ${m.nome} (tecla R troca)`, onclick: () => definirModo(m.id) }, m.texto));
  }
  const leitura = h('div', { class: 'med-lcd', 'data-leitura': '' });
  const sub = h('div', { class: 'med-sub' });
  const leds = h('div', { class: 'med-leds' }, ...LEDS_TESTADOR.map((l) => h('span', { class: `med-led ${l.cor}`, 'data-led': l.id, title: l.nome }, h('i'), l.nome)));
  const painel = h('div', { class: 'med-painel', role: 'status', 'aria-live': 'polite', hidden: true }, titulo, modos, leds, leitura, sub);
  raiz.append(painel);
  let chave = '';

  function definirModo(id) {
    if (!MODOS_MULTIMETRO.some((m) => m.id === id) || id === estado.modo) return;
    estado.modo = id;
    chave = '';
    aoModo(id);
  }
  function proximoModo() {
    const i = MODOS_MULTIMETRO.findIndex((m) => m.id === estado.modo);
    definirModo(MODOS_MULTIMETRO[(i + 1) % MODOS_MULTIMETRO.length].id);
    return estado.modo;
  }
  function render(vm) {
    const k = vm ? JSON.stringify(vm) + estado.modo : '';
    if (k === chave) return;
    chave = k;
    painel.hidden = !vm;
    if (!vm) return;
    painel.dataset.ferramenta = vm.ferramenta;
    titulo.textContent = NOME[vm.ferramenta] ?? '';
    modos.hidden = vm.ferramenta !== 'multimetro';
    for (const b of modos.children) b.classList.toggle('ativo', b.dataset.modo === estado.modo);
    leds.hidden = vm.ferramenta !== 'testador' && vm.ferramenta !== 'detector';
    for (const [i, el] of [...leds.children].entries()) {
      el.hidden = vm.ferramenta === 'detector' ? i !== 2 : false;
      el.classList.toggle('aceso', vm.ferramenta === 'detector' ? !!vm.aceso : !!vm.leds?.[i]);
    }
    leitura.textContent = vm.leitura ?? '';
    leitura.classList.toggle('alerta', !!vm.alerta);
    sub.textContent = vm.sub ?? '';
  }
  return {
    render,
    definirModo,
    proximoModo,
    get modo() {
      return estado.modo;
    },
    get visivel() {
      return !painel.hidden;
    },
    texto: () => (painel.hidden ? '' : painel.textContent),
    elemento: painel,
  };
}
