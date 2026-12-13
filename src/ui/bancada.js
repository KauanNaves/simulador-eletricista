// Etapa 6: bancada de carreteis. Para cada circuito o jogador monta os condutores (funcao, cor, secao).
// Nada vem pronto: cor e secao erradas sao aceitas e o motor cobra no teste.
import { h, seletor, trocarConteudo } from './dom.js';
import { rodape } from './prancheta.js';
import { NOME_PONTO } from '../jogo/obra.js';
import { NOME_TIPO_CIRCUITO, secoesDisponiveis, modoDR } from '../jogo/circuitos.js';
import { FUNCOES_CONDUTOR, CORES_FIO, adicionarCondutor, alterarCondutor, removerCondutor, fiosPuxados, pendenciasFios } from '../jogo/fios.js';
import { distanciasAoQuadro } from '../jogo/tracado.js';

const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;
export const fundoCor = (c) => (c.listra ? `repeating-linear-gradient(135deg, ${c.hex} 0 5px, ${c.listra} 5px 10px)` : c.hex);

export function criarBancada(raiz, { jogo, fase, regras, aoConcluir, aoVoltar, aoFechar }) {
  const el = h('div', { class: 'painel-cheio bancada', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bancada de carretéis', hidden: true });
  raiz.append(el);
  let aberto = false;
  let verPendencias = false;
  const aplicar = (fn, ...args) => jogo.aplicar(fn, ...args);

  function linhaCondutor(c, k, i) {
    const chave = `${c.id}-${i}`;
    return h('li', { class: 'condutor' },
      h('span', { class: 'fio-amostra', style: `background:${k.cor ? fundoCor(CORES_FIO.find((x) => x.cor === k.cor)) : 'transparent'}`, 'aria-hidden': 'true' }),
      seletor(`fun-${chave}`, FUNCOES_CONDUTOR.map((f) => ({ valor: f.funcao, texto: f.nome })), k.funcao, (v) => v && aplicar(alterarCondutor, c.id, i, { funcao: v }), { vazio: 'Função', rotulo: 'Função do condutor' }),
      h('div', { class: 'cores', role: 'radiogroup', 'aria-label': 'Cor do condutor' },
        CORES_FIO.map((cor) => h('button', {
          type: 'button', role: 'radio', class: `carretel${k.cor === cor.cor ? ' ativo' : ''}`, 'aria-checked': String(k.cor === cor.cor), title: cor.nome, 'aria-label': cor.nome,
          'data-chave': `cor-${chave}-${cor.cor}`, style: `--cor:${fundoCor(cor)}`, onclick: () => aplicar(alterarCondutor, c.id, i, { cor: cor.cor }),
        })),
      ),
      h('span', { class: 'cor-nome' }, k.cor ? CORES_FIO.find((x) => x.cor === k.cor).nome : 'sem cor'),
      seletor(`sec-${chave}`, secoesDisponiveis(regras).map((s) => ({ valor: s, texto: mm2(s) })), k.secaoMm2, (v) => aplicar(alterarCondutor, c.id, i, { secaoMm2: v }), { vazio: 'Seção', rotulo: 'Seção do condutor' }),
      h('button', { type: 'button', class: 'icone', 'aria-label': 'Tirar condutor', title: 'Tirar condutor', onclick: () => aplicar(removerCondutor, c.id, i) }, '×'),
    );
  }

  function cartao(c, estado, dist) {
    const pontos = estado.instalacao.pontos.filter((p) => p.circuitoId === c.id);
    const puxado = fiosPuxados(estado, fase, c.id, dist);
    const status = puxado ? 'Fios puxados' : c.puxado ? 'Puxar de novo no quadro' : 'Falta puxar no quadro';
    return h('article', { class: 'circ bancada-circ' },
      h('header', {},
        h('strong', { class: 'circ-id' }, c.id),
        h('span', { class: 'circ-tipo' }, `${NOME_TIPO_CIRCUITO[c.tipo]} · ${pontos.map((p) => NOME_PONTO[p.tipo]).join(', ') || 'sem pontos'}`),
        h('span', { class: `selo${puxado ? ' ok' : ''}` }, status),
      ),
      h('div', { class: 'circ-projeto' }, `Projeto: ${c.secaoMm2 ? mm2(c.secaoMm2) : '—'} · disjuntor ${c.disjuntorA ?? '—'} A · DR ${{ proprio: 'próprio', geral: 'geral do quadro', nenhum: 'não' }[modoDR(c)] ?? '—'}`),
      (c.condutores || []).length
        ? h('ul', { class: 'condutores' }, c.condutores.map((k, i) => linhaCondutor(c, k, i)))
        : h('p', { class: 'vazio' }, 'Nenhum condutor. Puxe dos carretéis abaixo.'),
      h('div', { class: 'adicionar' }, h('span', {}, 'Puxar do carretel:'),
        FUNCOES_CONDUTOR.map((f) => h('button', { type: 'button', class: 'botao secundario pequeno', 'data-chave': `add-${c.id}-${f.funcao}`, onclick: () => aplicar(adicionarCondutor, c.id, f.funcao) }, `+ ${f.nome}`))),
    );
  }

  function render(estado = jogo.estado) {
    if (!aberto) return;
    const dist = distanciasAoQuadro(estado, fase);
    trocarConteudo(el,
      h('div', { class: 'pc-caixa' },
        h('header', { class: 'pc-topo' },
          h('div', {},
            h('div', { class: 'rotulo' }, `Bancada · ${fase.nome}`),
            h('h2', {}, 'Passar fios'),
            h('p', {}, 'Monte os condutores de cada circuito: função, cor e seção. Depois vá até o quadro, escolha o circuito e ', h('span', { class: 'so-pc' }, 'segure E'), h('span', { class: 'so-toque' }, 'segure o botão Segurar'), ' para puxar.'),
          ),
          h('ul', { class: 'carreteis', 'aria-label': 'Carretéis na bancada' },
            CORES_FIO.map((c) => h('li', {}, h('span', { class: 'carretel grande', style: `--cor:${fundoCor(c)}`, 'aria-hidden': 'true' }), c.nome))),
        ),
        h('div', { class: 'pc-corpo uma', 'data-rolagem': 'bancada' },
          estado.instalacao.circuitos.map((c) => cartao(c, estado, dist)),
        ),
        rodape(pendenciasFios(estado, fase), { aoFechar, aoVoltar, aoConcluir, verPendencias, rotuloFechar: 'Ir ao quadro' }),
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
