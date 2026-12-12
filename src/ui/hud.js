// HUD em HTML/CSS sobre o canvas. So le o estado do jogo e chama callbacks; nao conhece three.js.
import { ETAPAS, etapaAtual } from '../jogo/estado.js';

const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) el.append(f);
  return el;
};

const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Chuveiro e resistivo: mostra em W. Os demais em VA. Interruptor nao tem potencia. */
export function textoPotencia(item) {
  if (!item.potenciaVA) return '—';
  const n = item.potenciaVA.toLocaleString('pt-BR');
  return item.tipo === 'chuveiro' ? `${n} W` : `${n} VA`;
}

function listaPedido(fase) {
  return h('ul', { class: 'lista-pedido' },
    fase.pedido.map((item) =>
      h('li', {},
        h('span', {}, maiuscula(item.descricao.replace(/ de \d+ W$/, ''))),
        h('span', { class: `pot${item.potenciaVA ? '' : ' vazia'}` }, textoPotencia(item)),
      ),
    ),
  );
}

export function criarHud(raiz, fase, { aoComecarMarcar, aoFecharPedido }) {
  const etapaRotulo = h('div', { class: 'rotulo' });
  const etapaNome = h('div', { class: 'nome' });
  const trilha = h('div', { class: 'trilha', 'aria-hidden': 'true' }, ETAPAS.map(() => h('span')));
  const caixaEtapa = h('div', { class: 'hud-etapa', role: 'status' }, etapaRotulo, etapaNome, trilha);

  const pedido = h('aside', { class: 'hud-pedido', 'aria-label': 'Pedido do cliente' },
    h('h2', {}, h('span', {}, 'Pedido do cliente'), h('span', {}, h('kbd', {}, 'P'))),
    listaPedido(fase),
  );

  const controles = h('div', { class: 'hud-controles' },
    h('span', {}, h('kbd', {}, 'W'), h('kbd', {}, 'A'), h('kbd', {}, 'S'), h('kbd', {}, 'D'), ' andar'),
    h('span', {}, 'mouse olhar'),
    h('span', {}, h('kbd', {}, 'Shift'), ' correr'),
    h('span', {}, h('kbd', {}, 'M'), ' planta baixa'),
    h('span', {}, h('kbd', {}, 'Esc'), ' soltar o mouse'),
  );

  const aviso = h('div', { class: 'hud-aviso' }, 'Clique na tela para olhar e andar');
  const mira = h('div', { class: 'hud-mira', hidden: true });
  const faixa = h('div', { class: 'hud-faixa', hidden: true });
  const legendaPlanta = h('div', { class: 'hud-planta', hidden: true },
    h('strong', {}, 'Planta baixa'), ' · medidas em cm', h('br'),
    h('span', { class: 'sim', style: 'background:#2b2d31' }), 'parede em corte', h('br'),
    h('span', { class: 'sim', style: 'background:#7f8689' }), 'área do box', h('br'),
    h('span', { class: 'sim', style: 'background:#f2b705' }), 'você', h('br'),
    h('kbd', {}, 'M'), ' volta para a obra',
  );
  const fps = h('div', { class: 'hud-fps', hidden: true }, '-- FPS');

  const botaoComecar = h('button', { class: 'botao', type: 'button', onclick: () => aoComecarMarcar() }, 'Começar a marcar pontos');
  const botaoOlhar = h('button', { class: 'botao secundario', type: 'button', onclick: () => aoFecharPedido() }, 'Olhar a obra primeiro');
  const modalPedido = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titulo-pedido', hidden: true },
    h('div', { class: 'modal-caixa' },
      h('div', { class: 'modal-topo' },
        h('div', { class: 'rotulo' }, `${fase.nome} · ${fase.tensaoV} V`),
        h('h2', { id: 'titulo-pedido' }, 'Pedido do cliente'),
        h('p', {}, 'A obra está no reboco, sem nenhum ponto elétrico. O cliente quer:'),
      ),
      h('div', { class: 'modal-corpo' }, listaPedido(fase)),
      h('div', { class: 'modal-rodape' }, botaoOlhar, botaoComecar),
    ),
  );

  raiz.append(caixaEtapa, faixa, pedido, aviso, mira, legendaPlanta, controles, fps, modalPedido);

  let travado = false;
  let pedidoAberto = false;
  let ultimo = null;

  function render(estado = ultimo) {
    ultimo = estado;
    const etapa = etapaAtual(estado);
    etapaRotulo.textContent = `Etapa ${estado.etapa + 1}/${ETAPAS.length}`;
    etapaNome.textContent = etapa.nome;
    [...trilha.children].forEach((s, i) => {
      s.className = i < estado.etapa ? 'feita' : i === estado.etapa ? 'atual' : '';
    });
    const emPlanta = estado.vista === 'planta';
    faixa.hidden = estado.etapa === 0 || emPlanta;
    if (!faixa.hidden) {
      faixa.replaceChildren(h('strong', {}, `${etapa.nome}: em construção.`), ' Esta etapa chega na próxima fase do jogo. Por enquanto, ande pela obra e confira a planta baixa.');
    }
    botaoComecar.hidden = estado.etapa !== 0;
    botaoOlhar.textContent = estado.etapa === 0 ? 'Olhar a obra primeiro' : 'Fechar';
    modalPedido.hidden = !pedidoAberto;
    legendaPlanta.hidden = !emPlanta;
    aviso.hidden = travado || pedidoAberto || emPlanta;
    mira.hidden = !travado || emPlanta;
    controles.hidden = emPlanta;
  }

  return {
    render,
    elementoFps: fps,
    get pedidoAberto() {
      return pedidoAberto;
    },
    abrirPedido(v = true) {
      pedidoAberto = v;
      if (v) setTimeout(() => (ultimo?.etapa === 0 ? botaoComecar : botaoOlhar).focus(), 0);
      render();
    },
    definirTravado(v) {
      travado = v;
      render();
    },
  };
}
