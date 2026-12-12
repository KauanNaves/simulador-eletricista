// Etapa 5: prancheta de projeto em tela cheia. O jogador cria circuitos, atribui pontos, preve a potencia
// e escolhe secao, disjuntor e DR. Nao mostra Ib, Iz nem queda: so a soma de potencia e o comprimento.
import { h, numBR, seletor, trocarConteudo } from './dom.js';
import { NOME_PONTO } from '../jogo/obra.js';
import {
  MODOS_DR, modoDR, definirDR, circuitosNoDRGeral,
  TIPOS_CIRCUITO, NOME_TIPO_CIRCUITO, secoesDisponiveis, disjuntoresDisponiveis, criarCircuito, removerCircuito,
  atualizarCircuito, atribuirPonto, definirPotencia, definirComando, somaPotencia, rotaCircuito, temPotencia, pendenciasDimensionar,
} from '../jogo/circuitos.js';
import { distanciasAoQuadro } from '../jogo/tracado.js';

const unidade = (p) => (p.tipo === 'chuveiro' ? 'W' : 'VA');
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

export function criarPrancheta(raiz, { jogo, fase, regras, aoConcluir, aoVoltar, aoFechar }) {
  const el = h('div', { class: 'painel-cheio prancheta', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Prancheta: dimensionar circuitos', hidden: true });
  raiz.append(el);
  let aberto = false;
  let verPendencias = false;
  const calc = { w: '', v: String(fase.tensaoV) };

  const aplicar = (fn, ...args) => jogo.aplicar(fn, ...args);
  const comodo = (id) => fase.comodos.find((c) => c.id === id)?.nome ?? id ?? '—';

  function calculadora() {
    const saida = h('output', { class: 'calc-saida' });
    const atualizar = () => {
      const w = Number(String(calc.w).replace(',', '.'));
      const v = Number(String(calc.v).replace(',', '.'));
      saida.textContent = w > 0 && v > 0 ? `${numBR(w / v, 2)} A` : '— A';
    };
    const campo = (k, rotulo) => h('input', { type: 'text', inputmode: 'decimal', 'data-chave': `calc-${k}`, 'aria-label': rotulo, value: calc[k], oninput: (e) => { calc[k] = e.target.value; atualizar(); } });
    atualizar();
    return h('div', { class: 'calc', 'aria-label': 'Calculadora de bolso' },
      h('div', { class: 'calc-rotulo' }, 'Calculadora de bolso'),
      h('div', { class: 'calc-linha' }, campo('w', 'Potência em W ou VA'), h('span', {}, 'W'), h('span', { class: 'op' }, '÷'), campo('v', 'Tensão em V'), h('span', {}, 'V'), h('span', { class: 'op' }, '='), saida),
    );
  }

  function linhaPonto(p, estado) {
    const inst = estado.instalacao;
    const opcoesCircuito = inst.circuitos.map((c) => ({ valor: c.id, texto: `${c.id} · ${NOME_TIPO_CIRCUITO[c.tipo]}` }));
    let potencia;
    if (temPotencia(p)) {
      potencia = h('label', { class: 'campo-unidade' },
        h('input', {
          type: 'number', min: '0', step: '10', inputmode: 'numeric', placeholder: '—', 'data-chave': `pot-${p.id}`, 'aria-label': `Potência prevista: ${NOME_PONTO[p.tipo]}`,
          value: p.potenciaVA ?? '', onchange: (e) => aplicar(definirPotencia, p.id, e.target.value),
          onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
        }),
        h('span', {}, unidade(p)));
    } else {
      const luzes = inst.pontos.filter((k) => k.tipo === 'luz').map((k, i) => ({ valor: k.id, texto: `Comanda: luz ${i + 1}` }));
      potencia = seletor(`cmd-${p.id}`, luzes, p.comandaId ?? null, (v) => aplicar(definirComando, p.id, v), { vazio: 'Comanda: —', rotulo: 'Luz que o interruptor comanda' });
    }
    const onde = p.tipo === 'luz' ? 'laje' : `parede · ${p.alturaCm} cm`;
    return h('tr', {},
      h('th', { scope: 'row' }, h('span', { class: `simb simb-${p.tipo}`, 'aria-hidden': 'true' }), h('span', {}, NOME_PONTO[p.tipo], h('small', {}, `${comodo(p.comodo)} · ${onde}`))),
      h('td', {}, potencia),
      h('td', {}, seletor(`circ-${p.id}`, opcoesCircuito, p.circuitoId, (v) => aplicar(atribuirPonto, p.id, v), { vazio: inst.circuitos.length ? 'Circuito: —' : 'Crie um circuito', rotulo: `Circuito de ${NOME_PONTO[p.tipo]}` })),
    );
  }

  function cartaoCircuito(c, estado, dist) {
    const pontos = estado.instalacao.pontos.filter((p) => p.circuitoId === c.id);
    const rota = rotaCircuito(estado, fase, c.id, dist);
    const soma = somaPotencia(estado, c.id);
    const modo = modoDR(c);
    const textoDR = { nenhum: 'Não', proprio: 'Próprio', geral: 'Geral do quadro' };
    const dicaDR = { nenhum: 'Sem DR', proprio: 'Um DR só deste circuito', geral: 'O DR geral do quadro protege este e os outros circuitos marcados com ele (um DR só)' };
    const dr = (m) => h('button', { type: 'button', class: `alternar${modo === m ? ' ativo' : ''}`, 'aria-pressed': String(modo === m), 'data-chave': `dr-${c.id}-${m}`, title: dicaDR[m], onclick: () => aplicar(definirDR, c.id, m) }, textoDR[m]);
    const noGeral = circuitosNoDRGeral(estado.instalacao.circuitos);
    const comprimento = rota.comprimentoM != null ? `${numBR(rota.comprimentoM)} m` : pontos.length ? 'sem caminho' : '—';
    return h('article', { class: 'circ', 'aria-label': `Circuito ${c.id}` },
      h('header', {},
        h('strong', { class: 'circ-id' }, c.id),
        seletor(`tipo-${c.id}`, TIPOS_CIRCUITO.map((t) => ({ valor: t.tipo, texto: t.nome })), c.tipo, (v) => v && aplicar(atualizarCircuito, c.id, { tipo: v }), { vazio: 'Tipo', rotulo: 'Tipo do circuito' }),
        h('button', { type: 'button', class: 'icone', title: `Excluir ${c.id}`, 'aria-label': `Excluir ${c.id}`, onclick: () => aplicar(removerCircuito, c.id) }, '×'),
      ),
      h('ul', { class: 'circ-pontos' }, pontos.length ? pontos.map((p) => h('li', {}, h('span', { class: `simb simb-${p.tipo}`, 'aria-hidden': 'true' }), NOME_PONTO[p.tipo])) : h('li', { class: 'vazio' }, 'Nenhum ponto: escolha na lista ao lado')),
      h('dl', { class: 'circ-dados' },
        h('div', {}, h('dt', {}, 'Potência total'), h('dd', {}, `${soma.toLocaleString('pt-BR')} VA`)),
        h('div', {}, h('dt', {}, 'Comprimento'), h('dd', { title: 'Pelos eletrodutos, do quadro até o ponto mais distante' }, comprimento)),
      ),
      h('div', { class: 'circ-campos' },
        h('label', {}, h('span', {}, 'Seção'), seletor(`secao-${c.id}`, secoesDisponiveis(regras).map((s) => ({ valor: s, texto: mm2(s) })), c.secaoMm2, (v) => aplicar(atualizarCircuito, c.id, { secaoMm2: v == null ? null : Number(v) }), { rotulo: 'Seção do condutor' })),
        h('label', {}, h('span', {}, 'Disjuntor'), seletor(`disj-${c.id}`, disjuntoresDisponiveis(regras).map((a) => ({ valor: a, texto: `${a} A` })), c.disjuntorA, (v) => aplicar(atualizarCircuito, c.id, { disjuntorA: v == null ? null : Number(v) }), { rotulo: 'Disjuntor' })),
        h('div', { class: 'campo-dr', role: 'group', 'aria-label': 'DR 30 mA' }, h('span', {}, 'DR 30 mA'), h('div', { class: 'par' }, ...MODOS_DR.map((m) => dr(m.modo))),
          modo === 'geral' ? h('small', { class: 'dr-nota' }, `DR geral protege: ${noGeral.join(', ')}`) : null),
      ),
    );
  }

  function render(estado = jogo.estado) {
    if (!aberto) return;
    const inst = estado.instalacao;
    const dist = distanciasAoQuadro(estado, fase);
    const pend = pendenciasDimensionar(estado);
    const total = inst.pontos.reduce((s, p) => s + (Number(p.potenciaVA) || 0), 0);
    const novo = (tipo, texto) => h('button', { type: 'button', class: 'botao secundario pequeno', 'data-chave': `novo-${tipo}`, onclick: () => aplicar(criarCircuito, tipo) }, texto);
    trocarConteudo(el,
      h('div', { class: 'pc-caixa' },
        h('header', { class: 'pc-topo' },
          h('div', {},
            h('div', { class: 'rotulo' }, `Prancheta · ${fase.nome} · ${fase.tensaoV} V monofásico`),
            h('h2', {}, 'Dimensionar circuitos'),
            h('p', {}, 'Separe os pontos em circuitos, preveja a potência de cada um e escolha o cabo, o disjuntor e o DR. As contas são suas.'),
          ),
          calculadora(),
        ),
        h('div', { class: 'pc-corpo' },
          h('section', { class: 'pc-pontos', 'aria-label': 'Pontos da obra' },
            h('h3', {}, 'Pontos', h('span', { class: 'cont' }, `${inst.pontos.filter((p) => p.circuitoId).length}/${inst.pontos.length} em circuito`)),
            h('div', { class: 'rolagem', 'data-rolagem': 'pontos' },
              h('table', { class: 'tabela-pontos' },
                h('thead', {}, h('tr', {}, h('th', {}, 'Ponto'), h('th', {}, 'Potência prevista'), h('th', {}, 'Circuito'))),
                h('tbody', {}, inst.pontos.map((p) => linhaPonto(p, estado))),
              ),
            ),
            h('div', { class: 'pc-soma' }, h('span', {}, 'Carga instalada'), h('strong', {}, `${total.toLocaleString('pt-BR')} VA`)),
          ),
          h('section', { class: 'pc-circuitos', 'aria-label': 'Circuitos' },
            h('h3', {}, 'Circuitos', h('span', { class: 'novos' }, novo('iluminacao', '+ Iluminação'), novo('tug', '+ TUG'), novo('tue', '+ TUE'))),
            h('div', { class: 'rolagem grade-circ', 'data-rolagem': 'circuitos' },
              inst.circuitos.length ? inst.circuitos.map((c) => cartaoCircuito(c, estado, dist)) : h('p', { class: 'vazio' }, 'Nenhum circuito ainda. Crie o primeiro com os botões acima.'),
            ),
          ),
        ),
        rodape(pend, { aoFechar, aoVoltar, aoConcluir, verPendencias, rotuloFechar: 'Ver a obra' }),
      ),
    );
  }

  jogo.assinar((e) => render(e));

  return {
    get aberto() {
      return aberto;
    },
    abrir() {
      aberto = true;
      el.hidden = false;
      render();
      setTimeout(() => el.querySelector('input, select, button')?.focus({ preventScroll: true }), 0);
    },
    fechar() {
      aberto = false;
      el.hidden = true;
      verPendencias = false;
    },
    mostrarPendencias() {
      verPendencias = true;
      render();
    },
    render,
  };
}

/** Rodape comum (prancheta e bancada): pendencias, fechar o painel, voltar e concluir. */
export function rodape(pend, { aoFechar, aoVoltar, aoConcluir, verPendencias, rotuloFechar, extra = null }) {
  const n = pend.length;
  return h('footer', { class: 'pc-rodape' },
    h('div', { class: 'pc-status' },
      h('span', { class: `contador${n ? '' : ' completo'}` }, n ? `Falta${n > 1 ? 'm' : ''} ${n} ${n > 1 ? 'itens' : 'item'}` : 'Tudo preenchido'),
      verPendencias && n ? h('ul', { class: 'pendencias', 'data-rolagem': 'pend' }, pend.map((p) => h('li', {}, p.texto))) : null,
    ),
    h('div', { class: 'acoes' },
      extra,
      h('button', { type: 'button', class: 'botao secundario', onclick: () => aoFechar() }, `${rotuloFechar} `, h('kbd', {}, 'Q')),
      h('button', { type: 'button', class: 'botao secundario', onclick: () => aoVoltar() }, 'Voltar ', h('kbd', {}, 'Backspace')),
      h('button', { type: 'button', class: 'botao', onclick: () => aoConcluir() }, 'Concluir etapa ', h('kbd', {}, 'Enter')),
    ),
  );
}
