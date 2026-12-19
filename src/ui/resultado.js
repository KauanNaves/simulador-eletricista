// Tela final: aprovado/reprovado, notas, falhas agrupadas, avisos, medidas (agora sim, para aprender)
// e a lista de material. Botoes: voltar ao quadro, corrigir (volta a uma etapa) e nova obra.
import { h, numBR, reais, mmss, trocarConteudo } from './dom.js';
import { NOME_TIPO_CIRCUITO } from '../jogo/circuitos.js';
import { ETAPAS } from '../jogo/estado.js';

const GRUPOS = [
  { tipo: 'choque', nome: 'Risco de choque' },
  { tipo: 'aquecimento', nome: 'Aquecimento' },
  { tipo: 'desarme', nome: 'Desarme' },
  { tipo: 'fora_da_norma', nome: 'Fora da norma' },
  { tipo: 'incompleto', nome: 'Incompleto' },
];
const CORRIGIVEIS = ['marcar-pontos', 'caixinhas', 'eletrodutos', 'dimensionar', 'fios', 'modulos', 'quadro'];
const n1 = (v) => (v == null ? '—' : numBR(v, 1));

export function criarResultado(raiz, { aoFechar, aoCorrigir, aoNovaObra }) {
  const el = h('div', { class: 'painel-cheio resultado', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Resultado da obra', hidden: true });
  raiz.append(el);
  let aberto = false;
  let etapaCorrigir = 'dimensionar';

  function nota(rotulo, valor, detalhe, classe = '') {
    return h('div', { class: `nota ${classe}` }, h('span', { class: 'nota-rotulo' }, rotulo), h('strong', {}, valor == null ? '—' : numBR(valor, 0)), h('span', { class: 'nota-detalhe' }, detalhe));
  }

  function render(av, instalacao) {
    const { resultado: r, pontuacao: p, material, referencia, tempoS } = av;
    const circ = new Map(instalacao.circuitos.map((c) => [c.id, c]));
    const ruins = (tipo, id) => r.falhas.some((f) => f.circuitoId === id && f.tipo === tipo);
    const falhasPorTipo = GRUPOS.map((g) => ({ ...g, lista: r.falhas.filter((f) => f.tipo === g.tipo) })).filter((g) => g.lista.length);
    const seletorEtapa = h('select', { 'aria-label': 'Etapa para corrigir', onchange: (e) => { etapaCorrigir = e.target.value; } },
      CORRIGIVEIS.map((id) => h('option', { value: id }, `${ETAPAS.findIndex((x) => x.id === id) + 1} · ${ETAPAS.find((x) => x.id === id).nome}`)));
    seletorEtapa.value = etapaCorrigir;
    const razao = referencia > 0 ? Math.round((material.total / referencia) * 100) : 100;

    trocarConteudo(el,
      h('div', { class: 'pc-caixa' },
        h('header', { class: `pc-topo veredito ${p.aprovado ? 'aprovado' : 'reprovado'}` },
          h('div', {},
            h('div', { class: 'rotulo' }, 'Resultado da obra'),
            h('h2', {}, p.aprovado ? 'Instalação aprovada' : 'Instalação reprovada'),
            h('p', {}, p.aprovado
              ? 'Tudo dentro da norma. Confira as medidas abaixo e compare com o que você calculou.'
              : `${r.falhas.length} falha${r.falhas.length > 1 ? 's' : ''} encontrada${r.falhas.length > 1 ? 's' : ''}. A obra não pode ser entregue assim, mesmo com nota.`),
          ),
          h('div', { class: 'notas' },
            nota('Nota final', p.final, p.aprovado ? 'aprovada' : 'reprovada', 'final'),
            nota('Segurança', p.seguranca, `${r.falhas.length} falha(s) · ${r.avisos.length} aviso(s)`),
            nota('Custo', p.custo, p.modoLivre ? `${reais(material.total)} · modo livre` : `${reais(material.total)} · ${razao}% da ref.`),
            nota('Tempo', p.tempo, p.modoLivre ? `${mmss(tempoS)} · sem prazo` : mmss(tempoS)),
          ),
        ),
        h('div', { class: 'pc-corpo resultado-corpo', 'data-rolagem': 'resultado' },
          h('section', { class: 'res-falhas' },
            h('h3', {}, 'Falhas'),
            falhasPorTipo.length
              ? falhasPorTipo.map((g) => h('div', { class: `grupo-falha ${g.tipo}` },
                h('h4', {}, g.nome, h('span', { class: 'cont' }, String(g.lista.length))),
                h('ul', {}, g.lista.map((f) => h('li', {}, f.mensagem)))))
              : h('p', { class: 'vazio ok' }, 'Nenhuma falha.'),
            h('h3', {}, 'Boas práticas'),
            r.avisos.length ? h('ul', { class: 'avisos' }, r.avisos.map((a) => h('li', {}, a.mensagem))) : h('p', { class: 'vazio ok' }, 'Nenhum aviso.'),
          ),
          h('section', { class: 'res-medidas' },
            h('h3', {}, 'Medidas por circuito'),
            h('div', { class: 'rolagem-x' }, h('table', { class: 'tabela-medidas' },
              h('thead', {}, h('tr', {}, ['Circuito', 'Ib (A)', 'In (A)', 'Iz (A)', 'Seção', 'Compr.', 'Queda'].map((t) => h('th', {}, t)))),
              h('tbody', {}, r.medidas.circuitos.map((m) => {
                const c = circ.get(m.id);
                return h('tr', {},
                  h('th', { scope: 'row' }, `${m.id} · ${NOME_TIPO_CIRCUITO[c?.tipo] ?? ''}`),
                  h('td', { class: ruins('desarme', m.id) ? 'ruim' : '' }, n1(m.ibA)),
                  h('td', {}, m.inA ? String(m.inA) : '—'),
                  h('td', { class: ruins('aquecimento', m.id) ? 'ruim' : '' }, n1(m.izA)),
                  h('td', {}, m.secaoMm2 ? `${String(m.secaoMm2).replace('.', ',')} mm²` : '—'),
                  h('td', {}, c?.comprimentoM ? `${numBR(c.comprimentoM)} m` : '—'),
                  h('td', { class: r.falhas.some((f) => f.circuitoId === m.id && f.regra === 'queda_tensao') ? 'ruim' : '' }, m.quedaTensaoPercent == null ? '—' : `${numBR(m.quedaTensaoPercent, 2)}%`),
                );
              })),
            )),
            h('p', { class: 'nota-tabela' }, 'Ib = corrente de projeto (potência ÷ tensão) · In = disjuntor · Iz = capacidade do cabo. Precisa Ib ≤ In ≤ Iz e queda ≤ 4%.'),
            h('h3', {}, 'Ocupação dos eletrodutos'),
            h('div', { class: 'rolagem-x' }, h('table', { class: 'tabela-medidas' },
              h('thead', {}, h('tr', {}, ['Eletroduto', 'Ø', 'Condutores', 'Ocupação', 'Máximo'].map((t) => h('th', {}, t)))),
              h('tbody', {}, r.medidas.eletrodutos.map((m) => {
                const e = instalacao.eletrodutos.find((x) => x.id === m.id);
                const ruim = m.ocupacaoPercent != null && m.ocupacaoPercent > m.limitePercent;
                return h('tr', {},
                  h('th', { scope: 'row' }, `${m.id}${e?.circuitos?.length ? ` · ${e.circuitos.join(', ')}` : ''}`),
                  h('td', {}, `${e?.diametroMm ?? '—'} mm`),
                  h('td', {}, String(m.quantidadeCondutores)),
                  h('td', { class: ruim ? 'ruim' : '' }, m.ocupacaoPercent == null ? '—' : `${numBR(m.ocupacaoPercent, 0)}%`),
                  h('td', {}, `${numBR(m.limitePercent, 0)}%`),
                );
              })),
            )),
            h('h3', {}, 'Material'),
            h('div', { class: 'rolagem-x' }, h('table', { class: 'tabela-medidas material' },
              h('thead', {}, h('tr', {}, ['Item', 'Qtd.', 'Preço', 'Total'].map((t) => h('th', {}, t)))),
              h('tbody', {}, material.itens.map((i) => h('tr', {},
                h('th', { scope: 'row' }, i.descricao),
                h('td', {}, i.unidade === 'm' ? `${numBR(i.quantidade)} m` : `${i.quantidade} un`),
                h('td', {}, reais(i.precoUnitario)),
                h('td', {}, reais(i.total))))),
              h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Total'), h('td', {}, ''), h('td', {}, referencia == null ? '' : `ref. ${reais(referencia)}`), h('td', {}, reais(material.total)))),
            )),
          ),
        ),
        h('footer', { class: 'pc-rodape' },
          h('div', { class: 'pc-status' }, h('span', { class: 'contador' }, 'Preços aproximados, a validar.')),
          h('div', { class: 'acoes' },
            h('button', { type: 'button', class: 'botao secundario', onclick: () => aoFechar() }, 'Ver a obra'),
            h('span', { class: 'corrigir' }, seletorEtapa, h('button', { type: 'button', class: 'botao secundario', onclick: () => aoCorrigir(etapaCorrigir) }, 'Corrigir')),
            h('button', { type: 'button', class: 'botao', onclick: () => aoNovaObra() }, 'Nova obra'),
          ),
        ),
      ),
    );
  }

  return {
    get aberto() {
      return aberto;
    },
    abrir(av, instalacao) {
      aberto = true;
      el.hidden = false;
      render(av, instalacao);
    },
    fechar() {
      aberto = false;
      el.hidden = true;
    },
  };
}
