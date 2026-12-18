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

/**
 * Chuveiro e resistivo: mostra em W. So o equipamento (chuveiro) tem potencia no pedido: a previsao
 * da tomada e da luz e decisao do jogador na etapa 5 (o motor cobra os minimos).
 */
export function textoPotencia(item) {
  if (!item.potenciaVA || item.tipo !== 'chuveiro') return '—';
  const n = item.potenciaVA.toLocaleString('pt-BR');
  return item.tipo === 'chuveiro' ? `${n} W` : `${n} VA`;
}

function listaPedido(fase) {
  return h('ul', { class: 'lista-pedido' },
    fase.pedido.map((item) =>
      h('li', {},
        h('span', {}, maiuscula(item.descricao.replace(/ de \d+ W$/, ''))),
        h('span', { class: `pot${textoPotencia(item) === '—' ? ' vazia' : ''}` }, textoPotencia(item)),
      ),
    ),
  );
}

export function criarHud(raiz, fase, { aoComecarMarcar, aoFecharPedido, aoConcluir = () => {}, aoVoltar = () => {}, aoFerramenta = () => {}, aoMontagemAuto = () => {} }) {
  let toque = false; // modo toque: mira sempre no centro, ferramentas tocaveis, paineis recolhiveis
  const etapaRotulo = h('div', { class: 'rotulo' });
  const etapaNome = h('div', { class: 'nome' });
  const tempo = h('span', { class: 'tempo', title: 'Tempo de obra' });
  const trilha = h('div', { class: 'trilha', 'aria-hidden': 'true' }, ETAPAS.map(() => h('span')));
  const caixaEtapa = h('div', { class: 'hud-etapa', role: 'status' }, tempo, etapaRotulo, etapaNome, trilha);

  const pedido = h('aside', { class: 'hud-pedido', 'aria-label': 'Pedido do cliente' },
    h('h2', { onclick: () => toque && pedido.classList.toggle('aberto') }, h('span', {}, 'Pedido do cliente'), h('span', {}, h('kbd', {}, 'P'))),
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
  // Painel da etapa (2 a 9): ferramenta atual, instrucoes, contador, pendencias e botoes.
  const painelTitulo = h('div', { class: 'titulo', onclick: () => toque && faixa.classList.toggle('recolhida') });
  const painelInstrucoes = h('dl', { class: 'instrucoes' });
  const painelAlvo = h('div', { class: 'alvo' });
  const painelContador = h('div', { class: 'contador' });
  const painelPendencias = h('ul', { class: 'pendencias' });
  // PROVISORIO: substituido pelo close na rodada 2 (etapas 7 e 8: montagem automatica).
  const botaoMontagem = h('button', { class: 'botao secundario', type: 'button', hidden: true, onclick: () => aoMontagemAuto() }, 'Montagem automática (provisório) ', h('kbd', {}, '1'));
  const painelAcoes = h('div', { class: 'acoes' },
    h('button', { class: 'botao secundario', type: 'button', onclick: () => aoVoltar() }, 'Voltar ', h('kbd', {}, 'Backspace')),
    botaoMontagem,
    h('button', { class: 'botao', type: 'button', onclick: () => aoConcluir() }, 'Concluir etapa ', h('kbd', {}, 'Enter')),
  );
  const faixa = h('div', { class: 'hud-faixa', hidden: true }, painelTitulo, h('div', { class: 'faixa-meio' }, painelInstrucoes, painelAlvo, painelContador, painelPendencias), painelAcoes);
  const ferramentas = h('div', { class: 'hud-ferramentas', hidden: true, role: 'toolbar', 'aria-label': 'Ferramentas' });
  const fitaValor = h('strong');
  const fitaRotulo = h('span');
  const fita = h('div', { class: 'hud-fita', hidden: true }, fitaValor, fitaRotulo);
  const progresso = h('div', { class: 'hud-progresso', hidden: true }, h('span'));
  const mensagem = h('div', { class: 'hud-mensagem', role: 'status', hidden: true });
  const legendaPlanta = h('div', { class: 'hud-planta', hidden: true },
    h('strong', {}, 'Planta baixa'), ' · medidas em cm', h('br'),
    h('span', { class: 'sim', style: 'background:#2b2d31' }), 'parede em corte', h('br'),
    h('span', { class: 'sim', style: 'background:#7f8689' }), 'área do box', h('br'),
    h('span', { class: 'sim', style: 'background:#f2b705' }), 'você', h('br'),
    h('span', { class: 'sim fino', style: 'background:#e0701a' }), 'eletroduto na laje', h('br'),
    h('span', { class: 'sim fino', style: 'background:#c99600' }), 'eletroduto na parede', h('br'),
    ' ▲ tomada · ● luz/interruptor · ■ chuveiro', h('br'),
    h('span', { class: 'so-pc' }, h('kbd', {}, 'M'), ' volta para a obra'),
    h('span', { class: 'so-toque' }, 'Toque em Obra para voltar'),
  );
  const listaEletrodutos = h('ul', { class: 'lista-eletrodutos' });
  legendaPlanta.append(listaEletrodutos);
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

  raiz.append(caixaEtapa, faixa, pedido, aviso, mira, fita, progresso, mensagem, legendaPlanta, ferramentas, controles, fps, modalPedido);

  let travado = false;
  let chaveFerramentas = '';
  let pedidoAberto = false;
  let painel = false; // prancheta, bancada ou resultado aberto (tela cheia)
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
    faixa.hidden = estado.etapa === 0 || emPlanta || painel;
    pedido.hidden = painel;
    painelAcoes.firstChild.hidden = estado.etapa <= 1;
    botaoComecar.hidden = estado.etapa !== 0;
    botaoOlhar.textContent = estado.etapa === 0 ? 'Olhar a obra primeiro' : 'Fechar';
    modalPedido.hidden = !pedidoAberto;
    legendaPlanta.hidden = !emPlanta;
    aviso.hidden = travado || pedidoAberto || emPlanta || painel;
    mira.hidden = !travado || emPlanta || painel || pedidoAberto;
    controles.hidden = emPlanta || painel;
    ferramentas.hidden = emPlanta || painel || !ferramentas.childElementCount;
    if (emPlanta || !travado) fita.hidden = progresso.hidden = true;
  }

  // Chamado a cada quadro pela interacao; so mexe no DOM quando algo muda.
  const chaves = new WeakMap();
  function trocarLista(alvo, itens, criar) {
    const k = JSON.stringify(itens);
    if (chaves.get(alvo) === k) return;
    chaves.set(alvo, k);
    alvo.replaceChildren(...itens.flatMap(criar));
  }
  function trocarTexto(alvo, texto) {
    if (alvo.textContent !== texto) alvo.textContent = texto;
  }
  let ultimoObra = '';
  function renderObra(vm) {
    const chave = JSON.stringify(vm) + travado + painel + (ultimo?.vista ?? '');
    if (chave === ultimoObra) return;
    ultimoObra = chave;
    const emPlanta = ultimo?.vista === 'planta';
    // Texto que muda a cada quadro (fita, alvo) nao pode recriar listas: um dedo que comecou num item
    // removido perde os eventos. So troca cada parte quando ela muda.
    trocarTexto(painelTitulo, vm.titulo ?? '');
    trocarLista(painelInstrucoes, vm.instrucoes, ([k, t]) => [h('dt', {}, k), h('dd', {}, t)]);
    trocarTexto(painelAlvo, vm.alvo ?? '');
    painelAlvo.hidden = !vm.alvo;
    trocarTexto(painelContador, vm.contador ?? '');
    painelContador.hidden = !vm.contador;
    painelContador.classList.toggle('completo', !!vm.completo);
    trocarLista(painelPendencias, vm.pendencias, (t) => [h('li', {}, t)]);
    botaoMontagem.hidden = !vm.montagemAuto; // PROVISORIO: substituido pelo close na rodada 2
    painelPendencias.hidden = !vm.pendencias.length;
    // So recria a barra quando ela muda (senao o toque num botao se perde entre o toque e o clique).
    const chaveF = JSON.stringify(vm.ferramentas) + toque;
    if (chaveF !== chaveFerramentas) {
      chaveFerramentas = chaveF;
      ferramentas.replaceChildren(...vm.ferramentas.map((f) => (toque
        ? h('button', { type: 'button', class: `ferramenta${f.ativa ? ' ativa' : ''}`, 'aria-pressed': String(!!f.ativa), onclick: () => aoFerramenta(Number(f.tecla)) }, f.nome)
        : h('span', { class: `ferramenta${f.ativa ? ' ativa' : ''}` }, h('kbd', {}, f.tecla), f.nome))));
    }
    ferramentas.hidden = emPlanta || painel || !vm.ferramentas.length;
    const mostrarMira = travado && !emPlanta;
    fita.hidden = !mostrarMira || !vm.fita;
    if (vm.fita) {
      trocarTexto(fitaValor, vm.fita.valor);
      trocarTexto(fitaRotulo, vm.fita.rotulo);
      fita.classList.toggle('erro', !vm.fita.ok);
    }
    progresso.hidden = !mostrarMira || vm.progresso == null;
    if (vm.progresso != null) progresso.firstChild.style.width = `${Math.round(vm.progresso * 100)}%`;
    mira.className = `hud-mira ${vm.mira}`;
    trocarLista(listaEletrodutos, vm.eletrodutos || [], (t) => [h('li', {}, t)]);
    listaEletrodutos.hidden = !vm.eletrodutos?.length;
    mensagem.hidden = !vm.mensagem || emPlanta || painel;
    trocarTexto(mensagem, vm.mensagem ?? '');
  }

  return {
    render,
    renderObra,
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
      travado = v || toque;
      render();
    },
    /** Modo toque: sem pointer lock (a mira fica no centro), ferramentas viram botoes, pedido recolhido. */
    definirToque(v) {
      toque = v;
      travado = travado || v;
      ultimoObra = '';
      // Celular deitado: o painel comeca so com titulo, alvo, contador e botoes (toque no titulo mostra as instrucoes).
      if (v && matchMedia('(max-height: 500px)').matches) faixa.classList.add('recolhida');
      if (ultimo) render();
    },
    /** Painel de tela cheia aberto: some com faixa, mira, ferramentas e dicas. */
    definirPainel(v) {
      painel = v;
      ultimoObra = '';
      render();
    },
    get painelAberto() {
      return painel;
    },
    definirTempo(s) {
      const t = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      if (tempo.textContent !== t) tempo.textContent = t;
    },
  };
}
