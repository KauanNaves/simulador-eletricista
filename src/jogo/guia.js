// Guia do caderno do eletricista (rodada 18). Puro (sem DOM, sem three.js). Os numeros dos textos vem todos de
// `regras` (ou do estado do jogo): nada de numero de norma solto aqui.
//   paginasGuia(regras)        -> paginas do Guia (aba do caderno), com busca simples (buscarGuia)
//   cartaoAjuda(regras, dados) -> cartao curto da ajuda H (titulo, ate 5 linhas, pagina do guia)
//   dadosDoItem(estado, fase, regras, item) -> os dados do item mirado (mundo ou close) para o cartao
import { alvosDoItem, aparelhosQueimadosEm, textoDano, nomeDaPeca } from './danos.js';
import { resolverLivre, energiaLivre, circuitosLivres, dadosChuveiro, ocupacaoEletroduto, dadosFornecimento, fornecimentoDe, geralDoQuadro, estadoComponente, PADRAO_LIVRE } from './livre.js';
import { montagemDe, funcaoDaCor, QUADRO, MODULOS, maxEmendasDaCaixa } from './montagem.js';
import { teclasDe, temTecla, temTomada, conjuntoDe } from './conjuntos.js';
import { correnteDaTomada } from './aparelhos.js';
import { idCaixa, NOME_PONTO } from './obra.js';
import { curvasDe, comprimentoM } from './tracado.js';
import { etiquetaDe, dicaEmenda } from './etiquetas.js';
import { calcularLinha, fioMinimoDoDisjuntor, fatorAgrupamento, num, atalhosPotencia, criarCaderno, novaLinha, capacidadeA, secoesTabela, disjuntoresCircuito, valorDe } from './calculadora.js';

const mm2 = (s) => `${num(s)} mm²`;
const pct = (f) => `${num(f * 100, 0)} %`;
const lista = (xs, sep = ', ') => xs.map((x) => num(x)).join(sep);
const curvaTexto = (regras, c) => {
  const k = regras.caderno.curvas[c];
  return k ? `Curva ${c}: ${k.usos} (no curto, dispara de ${k.disparoMinXIn} a ${k.disparoMaxXIn}× In).` : `Curva ${c}.`;
};
const forn = (regras, id) => dadosFornecimento(regras, id);
/** Exemplo da calculadora (o mesmo calculo da aba Calculadora). */
function exemplo(regras, tipo, tensaoV, potenciaW, fornecimento = 'bi127') {
  const c = novaLinha(criarCaderno(), regras, fornecimento, { tipo, tensaoV, itens: [{ nome: 'x', qtd: 1, potenciaW }] });
  return calcularLinha(c.linhas[0], regras);
}

// ---------- paginas do Guia ----------
/** [{ id, titulo, secoes: [{ titulo?, linhas: [texto] } | { titulo?, tabela: { cabecalho, linhas } }] }] */
export function paginasGuia(regras) {
  const bi = forn(regras, 'bi127');
  const mono = forn(regras, 'mono220');
  const mono127 = forn(regras, 'mono127');
  const B = regras.caderno.curvas.B, C = regras.caderno.curvas.C;
  const min = regras.secaoMinimaMm2;
  const ch220 = regras.livre.cargas.chuveiroW, ch127 = regras.livre.cargas.chuveiro127W;
  const exCh = exemplo(regras, 'chuveiro', bi.faseFaseV, ch220);
  const exLuz = exemplo(regras, 'iluminacao', bi.faseNeutroV, regras.livre.cargas.luzW * 10);
  const extras = (regras.livre.disjuntoresA ?? []).filter((a) => !regras.disjuntoresComerciaisA.includes(a));
  const at = Object.fromEntries(atalhosPotencia(regras).map((a) => [a.id, a]));
  const exclusivo = regras.circuitoExclusivo.correnteAcimaDeA;
  const mistura = regras.caderno.misturaLuzTomadaAteA;
  const dr = regras.dr.sensibilidadeMaximaMa;
  const tomadas = regras.montagem.tomada.correntesA;
  const tensoes = [bi.faseNeutroV, bi.faseFaseV];
  const ocup = regras.ocupacaoMaximaEletroduto;
  const tr = regras.obraCivil.tracado;
  const L = regras.minimosPorComodo.luz;
  return [
    { id: 'disjuntores', titulo: 'Disjuntores', secoes: [
      { linhas: ['Desliga sozinho na sobrecarga (devagar, o bimetal esquenta) e no curto-circuito (na hora, a bobina puxa).', 'Ele protege o FIO: escolha pelo fio e pela carga, nunca "um maior para não desarmar".'] },
      { titulo: 'Curvas', linhas: [curvaTexto(regras, 'B'), curvaTexto(regras, 'C')] },
      { titulo: 'Polos', linhas: [`1P corta uma fase: circuito de ${bi.faseNeutroV} V (F + N).`, `2P corta as duas fases juntas: circuito de ${bi.faseFaseV} V (F1 + F2) e o geral do quadro.`] },
      { titulo: 'Valores comerciais', linhas: [`${lista(regras.disjuntoresComerciaisA)} A.${extras.length ? ` No jogo também tem ${lista(extras, ' e ')} A.` : ''}`] },
      { titulo: 'Como escolher, passo a passo', linhas: [
        '1. Some a potência dos pontos do circuito (W ou VA).',
        `2. Corrente de projeto: IB = P ÷ V (${lista(tensoes, ' ou ')} V).`,
        '3. Disjuntor (In): o comercial logo acima de IB.',
        `4. Fio: a menor seção com Iz acima de In, no mínimo ${mm2(min.iluminacao)} na iluminação e ${mm2(min.tug)} nas tomadas. Vários circuitos no mesmo conduíte: Iz × fator de agrupamento.`,
        '5. Confira IB ≤ In ≤ Iz e escolha a curva (B ou C).',
        `Exemplo: chuveiro ${num(ch220)} W em ${bi.faseFaseV} V → IB = ${num(exCh.correnteA)} A → disjuntor 2P ${exCh.curva}${exCh.disjuntorA} → fio ${mm2(exCh.fioMm2)}.`,
        `Exemplo: ${num(regras.livre.cargas.luzW * 10)} W de luz em ${bi.faseNeutroV} V → ${num(exLuz.correnteA)} A → ${exLuz.curva}${exLuz.disjuntorA} → ${mm2(exLuz.fioMm2)}.`,
        regras.caderno.notaFolga,
      ] },
    ] },
    { id: 'dr', titulo: 'DR e DDR', secoes: [
      { linhas: [`O DR compara a corrente que vai com a que volta. Se ${dr} mA "somem" (fuga para o terra ou por uma pessoa), ele desarma.`, 'O DR não protege contra sobrecarga nem curto: precisa de disjuntor junto. O DDR é disjuntor + DR numa peça só.', 'Fase E neutro do circuito passam pelo DR. Neutro de outro circuito no DR = desarma sozinho.'] },
      { titulo: 'Onde a NBR 5410 exige (5.1.3.2.2)', linhas: ['Banheiro (box/chuveiro), cozinha, copa, lavanderia, área de serviço, garagem e áreas externas, e tomadas que alimentam aparelhos lá fora.', 'Na cozinha e na área de serviço, a luz a 2,50 m ou mais pode ficar sem DR. No banheiro, não.'] },
      { titulo: 'Teste', linhas: ['Aperte o botão T todo mês: ele tem que desarmar.'] },
    ] },
    { id: 'dps', titulo: 'DPS', secoes: [
      { linhas: ['Protege contra surto de tensão (raio perto, manobra da rede).', 'Liga entre a fase e a barra de terra, logo na entrada do quadro. Não desliga o circuito: escoa o pico para o terra.', 'Sem um terra bem feito o DPS não tem para onde mandar o surto.'] },
    ] },
    { id: 'fios', titulo: 'Fios e capacidade', secoes: [
      { titulo: 'Capacidade (Iz): cobre, PVC, embutido B1, 2 condutores', tabela: { cabecalho: ['Seção', 'Iz'], linhas: secoesTabela(regras).map((s) => [mm2(s), `${num(capacidadeA(regras, s))} A`]) } },
      { titulo: 'Fator de agrupamento (circuitos no mesmo conduíte, NBR 5410 tab. 42)', tabela: { cabecalho: ['Circuitos', 'Fator'], linhas: regras.fatorAgrupamento.tabela.map((l) => [`${l.circuitos}${l === regras.fatorAgrupamento.tabela.at(-1) ? ' ou mais' : ''}`, num(l.fator, 2)]) } },
      { titulo: 'Cores', linhas: [`Neutro: ${regras.cores.neutro.join(' ou ')}. Terra: ${regras.cores.terra.join(' ou ')}.`, `Fase e retorno: qualquer outra (nunca ${regras.cores.proibidasFaseRetorno.join(', ')}).`] },
      { titulo: 'Mínimos', linhas: [`Iluminação ${mm2(min.iluminacao)}, tomadas (TUG) ${mm2(min.tug)}, TUE ${mm2(min.tue)}.`] },
    ] },
    { id: 'tomadas', titulo: 'Tomadas 10 e 20 A', secoes: [
      { linhas: tomadas.map((a) => `Tomada de ${a} A aguenta ${tensoes.map((v) => `${num(a * v)} W em ${v} V`).join(' ou ')}.`) },
      { linhas: [`O disjuntor do circuito não pode ser maior que a tomada (tomada de ${tomadas[0]} A → disjuntor de até ${tomadas[0]} A).`, `Plugue de ${tomadas[0]} A entra na de ${tomadas.at(-1)} A; o de ${tomadas.at(-1)} A (pino grosso) não entra na de ${tomadas[0]} A.`, 'Ar-condicionado, forno e aparelhos fortes: tomada de 20 A (ou circuito só deles).'] },
      { titulo: 'Potência mínima por tomada (NBR 5410 9.5.2)', linhas: [`Cozinha, área de serviço e banheiro: ${num(at.tug600.potenciaW)} VA nas 3 primeiras, ${num(at.tug100.potenciaW)} VA nas outras.`, `Demais cômodos: ${num(at.tug100.potenciaW)} VA por tomada.`] },
    ] },
    { id: 'iluminacao', titulo: 'Iluminação', secoes: [
      { linhas: [`Fio mínimo ${mm2(min.iluminacao)}, curva ${regras.caderno.tipos.find((t) => t.id === 'iluminacao').curva}.`, 'O interruptor corta a FASE; o fio que volta do interruptor para a lâmpada é o retorno. O neutro vai direto ao bocal.', 'Dois pontos de comando: dois paralelos (three-way). Três ou mais: intermediário (four-way) entre eles.'] },
      { titulo: 'Mínimo por cômodo (NBR 5410 9.5.2.1)', linhas: [`${L.pontosPorComodo} ponto de luz no teto por cômodo. Até ${L.potenciaAteAreaM2} m²: ${L.potenciaBaseVA} VA; acima, mais ${L.acrescimoVA} VA a cada ${L.acrescimoACadaM2} m² inteiros.`] },
    ] },
    { id: 'chuveiro', titulo: 'Chuveiro e TUE', secoes: [
      { linhas: [`TUE (tomada de uso específico) é ponto de um aparelho só. Acima de ${exclusivo} A: circuito só dele.`, `Chuveiro ${num(ch220)} W em ${bi.faseFaseV} V = ${num(ch220 / bi.faseFaseV)} A; ${num(ch127)} W em ${bi.faseNeutroV} V = ${num(ch127 / bi.faseNeutroV)} A.`, `Chuveiro precisa de DR (${dr} mA) e terra. Em ${bi.faseFaseV} V (F1 + F2) use disjuntor 2P; o neutro não vai até ele.`, 'Fio fino no chuveiro esquenta: é o defeito mais comum de obra.'] },
    ] },
    { id: 'divisao', titulo: 'Divisão de circuitos', secoes: [
      { titulo: 'NBR 5410 9.5.3', linhas: [
        'Iluminação e tomadas em circuitos separados.',
        `Exceção: luz e tomadas de uso geral juntas só com IB de até ${mistura} A, e nunca as tomadas da cozinha e da área de serviço.`,
        'Cozinha, copa, área de serviço e lavanderia: tomadas em circuito exclusivo desses locais.',
        `TUE acima de ${exclusivo} A: circuito independente.`,
        'Prefira vários circuitos pequenos: desarma só um pedaço da casa.'] },
    ] },
    { id: 'tensao', titulo: '127 V e 220 V', secoes: [
      { linhas: [`${bi.nome}: fase-neutro ${bi.faseNeutroV} V, fase-fase (F1–F2) ${bi.faseFaseV} V.`, `${mono.nome}: fase-neutro ${mono.faseNeutroV} V.`, `${mono127.nome}: fase-neutro ${mono127.faseNeutroV} V e nenhum 220 V. Chuveiro e aparelho de 220 V não servem.`, `No bifásico, divida os circuitos de ${bi.faseNeutroV} V entre F1 e F2. Diferença acima de ${pct(regras.livre.fornecimento.desequilibrioFrac)} da maior = desequilíbrio.`, `Aparelho de ${bi.faseNeutroV} V em ${bi.faseFaseV} V queima; o de ${bi.faseFaseV} V em ${bi.faseNeutroV} V fica fraco.`] },
    ] },
    { id: 'conduite', titulo: 'Conduíte', secoes: [
      { linhas: [`Ocupação máxima: ${pct(ocup['1'])} com 1 fio, ${pct(ocup['2'])} com 2, ${pct(ocup['3ouMais'])} com 3 ou mais.`, `Entre duas caixas, no máximo ${tr.curvasMaxEntreCaixas} curvas (${tr.grausMaxEntreCaixas}°): mais que isso, ponha uma caixa de passagem.`, `Mais circuitos no mesmo conduíte = o fio aguenta menos (${num(fatorAgrupamento(regras, 2), 2)} com 2 circuitos, ${num(fatorAgrupamento(regras, 3), 2)} com 3).`] },
    ] },
    { id: 'caixas', titulo: 'Caixas e emendas', secoes: [
      { linhas: ['Emenda só dentro de caixa: dentro do conduíte o fio passa inteiro.', `No máximo ${regras.montagem.emendas.maxEmendasPorCaixa} emendas por caixa.`, `Conector de alavanca: descasque de ${regras.montagem.decape.idealMinMm} a ${regras.montagem.decape.idealMaxMm} mm. Emenda torcida: torça bem e passe fita.`] },
    ] },
    { id: 'quadro', titulo: 'Quadro (QDC)', secoes: [
      { linhas: ['Geral 2P na entrada; neutro na barra azul, terra na barra verde.', 'Um disjuntor por circuito. A fase sai do geral e chega aos outros de dois jeitos:', 'Jumper: rabicho da saída 1 do geral à entrada do 1º disjuntor e de uma entrada à outra (até 2 fios por borne).', 'Pente (barramento de fase): encaixa por cima das entradas, fora do geral 2P; um rabicho do geral alimenta todos.', 'O jumper tem que aguentar a corrente do geral, ou a soma dos disjuntores que ele alimenta.', 'Etiquete cada disjuntor com o circuito (ex.: ILUM, TUG COZ, CHUV).', `Padrão de entrada: disjuntor de ${regras.livre.padrao.disjuntorA} A da concessionária.`] },
    ] },
  ];
}

const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Texto de uma pagina (para a busca). */
export const textoDaPagina = (p) => [p.titulo, ...p.secoes.flatMap((s) => [s.titulo ?? '', ...(s.linhas ?? []), ...(s.tabela ? s.tabela.linhas.flat() : [])])].join(' ');
/** Paginas que tem todas as palavras do termo (sem acento, sem caixa). Termo vazio = todas. */
export function buscarGuia(paginas, termo) {
  const ps = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!ps.length) return paginas;
  return paginas.filter((p) => {
    const t = semAcento(textoDaPagina(p));
    return ps.every((w) => t.includes(w));
  });
}

// ---------- cartao da ajuda (H) ----------
export const TIPOS_AJUDA = Object.freeze(['disjuntor', 'dr', 'idr', 'dps', 'fio', 'tomada', 'luz', 'chuveiro', 'interruptor', 'campainha', 'conduite', 'caixa', 'quadro', 'padrao', 'emenda', 'barramento', 'pente', 'borne', 'bornes', 'repartidor', 'trilho']);
const NOME_ESTADO = { ligado: 'ligado', desligado: 'desligado', desarmado: 'desarmado' };
function textoDesarme(m) {
  if (!m) return 'Desarmou.';
  if (m.motivo === 'curto') return `Desarmou: curto-circuito (${m.entre === 'fases' ? 'fase com fase' : m.entre === 'terra' ? 'fase com o terra' : 'fase com o neutro'}).`;
  if (m.motivo === 'sobrecarga') return `Desarmou: sobrecarga${m.correnteA != null ? ` — ${num(m.correnteA)} A medidos` : ''}.`;
  if (m.pessoa) return `Desarmou: você levou um choque e ${num(m.residualMa, 0)} mA voltaram pela terra.`;
  if (m.motivo === 'fuga') return `Desarmou: fuga de corrente (DR)${m.residualMa != null ? ` — ${num(m.residualMa, 0)} mA` : ''}.`;
  return 'Desarmou.';
}
const estadoTexto = (d) => (d.estado === 'desarmado' ? textoDesarme(d.motivo) : `Agora: ${NOME_ESTADO[d.estado] ?? 'desligado'}.`);

/** Rodada 27: como ligar cada tipo de tecla (cartao de ajuda). */
const LIGACAO_TECLA = Object.freeze({
  simples: 'Simples: fase no L, retorno no ↑.',
  paralelo: 'Paralelo (three-way): C na fase (ou na lâmpada); 1 e 2 vão até o outro paralelo.',
  intermediario: 'Intermediário (four-way): entre dois paralelos; A1 e A2 de um, B1 e B2 do outro.',
  bipolar: 'Bipolar: corta os dois fios juntos, para luz em 220 V (F1 + F2).',
  'bipolar-paralelo': 'Bipolar paralelo: dois pontos para luz em 220 V; C1 e C2 num par, 1a/1b e 2a/2b até o outro.',
});
/**
 * Cartao curto: { titulo, linhas: [ate 5], pagina } (pagina = id do Guia). dados: veja dadosDoItem.
 */
export function cartaoAjuda(regras, d) {
  if (!d) return null;
  const min = regras.secaoMinimaMm2;
  const f = forn(regras, d.fornecimento ?? 'bi127');
  const c = (titulo, linhas, pagina) => ({ titulo, linhas: linhas.filter(Boolean).slice(0, 5), pagina });
  switch (d.tipo) {
    case 'disjuntor': {
      const fio = fioMinimoDoDisjuntor(regras, d.correnteA);
      return c(`${d.id ? `${d.id} · ` : ''}Disjuntor ${d.polos}P ${d.curva}${d.correnteA}${d.geral ? ' (geral)' : ''}${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        `Desliga na sobrecarga e no curto. ${d.polos === 1 ? `1P: corta uma fase (${f.faseNeutroV} V).` : f.faseFaseV ? '2P: corta as duas fases juntas.' : '2P: corta a fase e o neutro juntos.'}`,
        curvaTexto(regras, d.curva),
        'Regra: IB ≤ In ≤ Iz (carga ≤ disjuntor ≤ o que o fio aguenta).',
        fio ? `Fio mínimo: ${mm2(fio.secaoMm2)} (Iz ${num(fio.izA)} A${fio.noLimite ? ', no limite' : ''}).` : `Nenhum fio da tabela aguenta ${d.correnteA} A.`,
        estadoTexto(d),
      ], 'disjuntores');
    }
    case 'idr':
    case 'dr': {
      const fio = d.tipo === 'idr' ? fioMinimoDoDisjuntor(regras, d.correnteA) : null;
      return c(`${d.id ? `${d.id} · ` : ''}${d.tipo === 'idr' ? `DDR ${d.curva ?? 'C'}${d.correnteA}` : `DR ${d.correnteA} A`} · ${d.sensibilidadeMa} mA${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        `Compara a corrente que vai com a que volta: ${d.sensibilidadeMa} mA de diferença = fuga (choque) e desarma.`,
        d.tipo === 'idr' ? `DDR = disjuntor + DR. ${fio ? `Fio mínimo ${mm2(fio.secaoMm2)}; IB ≤ In ≤ Iz.` : ''}` : 'Não protege de sobrecarga: precisa de disjuntor junto.',
        'NBR 5410 exige em banheiro, cozinha, área de serviço e áreas externas.',
        'Fase e neutro do circuito passam por ele.',
        estadoTexto(d),
      ], 'dr');
    }
    case 'dps':
      return c(`${d.id ? `${d.id} · ` : ''}DPS (protetor de surto)`, ['Protege contra surto (raio, manobra da rede).', 'Liga entre a fase e a barra de terra, na entrada do quadro.', 'Não desliga o circuito: escoa o pico para o terra.'], 'dps');
    case 'fio': {
      const iz = capacidadeA(regras, d.secaoMm2);
      const papel = { fase: 'fase ou retorno', neutro: 'neutro', terra: 'terra' }[d.funcao] ?? d.funcao;
      return c(`${d.rabicho ? 'Rabicho' : 'Fio'} ${d.id} · ${mm2(d.secaoMm2)} ${d.cor}${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        `Pela cor: ${papel}.`,
        iz != null ? `Corrente agora: ${num(d.correnteA ?? 0)} A de ${num(iz)} A que ele aguenta (${pct((d.correnteA ?? 0) / iz)}).` : 'Seção fora da tabela de capacidade.',
        `Mínimo: ${mm2(min.iluminacao)} na iluminação, ${mm2(min.tug)} nas tomadas e TUE.`,
        d.rabicho ? 'Rabicho: pedaço curto com as duas pontas no mesmo lugar.' : null,
      ], 'fios');
    }
    case 'tomada': {
      const v = d.tensaoV || f.faseNeutroV;
      return c(`${d.conjunto ?? `Tomada ${d.dupla ? 'dupla ' : ''}${d.correnteA} A`}${d.tensaoV ? ` · ${d.tensaoV} V` : ' · sem energia'}`, [
        `Aguenta até ${d.correnteA} A × ${v} V = ${num(d.correnteA * v)} W.`,
        `O disjuntor do circuito não pode passar de ${d.correnteA} A.`,
        d.aparelho ? `Aparelho: ${d.aparelho.nome} ${num(d.aparelho.potenciaW)} W — ${num(d.aparelho.potenciaW / v)} A.` : 'Sem aparelho (Mão na tomada escolhe).',
        d.teclas?.length ? `${LIGACAO_TECLA[d.teclas.at(-1)]} A tomada é à parte: fio mínimo ${mm2(min.tug)}.` : `Fio mínimo ${mm2(min.tug)}.`,
      ], 'tomadas');
    }
    case 'luz': {
      const v = d.tensaoV || f.faseNeutroV;
      return c(`Lâmpada ${num(d.potenciaW)} W ${d.nominal === 'bivolt' ? 'bivolt' : `${d.nominal} V`}`, [
        `No circuito de ${v} V: I = P/V = ${num(d.potenciaW / v, 2)} A.`,
        d.ligada ? `Agora: acesa (${num(d.correnteA ?? d.potenciaW / v, 2)} A).` : 'Agora: apagada.',
        `Iluminação: fio mínimo ${mm2(min.iluminacao)}, circuito separado das tomadas.`,
        'O interruptor corta a fase (retorno até o bocal).',
      ], 'iluminacao');
    }
    case 'chuveiro': {
      const tipo = regras.caderno.tipos.find((t) => t.id === 'chuveiro');
      const s = exemplo(regras, 'chuveiro', d.tensaoV, d.potenciaW, d.fornecimento ?? 'bi127');
      return c(`Chuveiro ${num(d.potenciaW)} W · ${d.tensaoV} V`, [
        `I = P/V = ${num(d.potenciaW / d.tensaoV)} A: circuito só dele (TUE acima de ${regras.circuitoExclusivo.correnteAcimaDeA} A).`,
        s.disjuntorA ? `Sugestão: disjuntor ${tipo.curva}${s.disjuntorA} e fio ${mm2(s.fioMm2)}.` : null,
        `DR de ${regras.dr.sensibilidadeMaximaMa} mA obrigatório (área molhada) e terra.`,
        `Agora: ${d.queimado ? 'queimado (tensão errada)' : d.morno ? 'morno (tensão baixa)' : d.ligado ? 'esquentando' : 'desligado'}.`,
      ], 'chuveiro');
    }
    case 'interruptor':
      return c(d.nome ?? 'Interruptor', ['Corta a FASE: o retorno leva a fase até a lâmpada.', ...(d.teclas?.length ? d.teclas.map((t) => LIGACAO_TECLA[t]) : ['Paralelo (three-way): 2 pontos. Intermediário (four-way): entre dois paralelos.']), `Fio mínimo ${mm2(min.iluminacao)}.`], 'iluminacao');
    case 'campainha':
      return c('Campainha (cigarra)', [`Carga de ${num(regras.livre.cargas.campainhaW)} W entre fase e neutro.`, 'Toca quando o botão pulsador fecha a fase.'], 'iluminacao');
    case 'conduite':
      return c(`Conduíte ${d.id} · Ø${d.diametroMm} mm`, [
        `Fios: ${d.n} · ocupação ${pct(d.fracao)} (máx. ${pct(d.limite)}).`,
        `Curvas: ${d.curvas} (${num(d.graus, 0)}°) de no máximo ${regras.obraCivil.tracado.curvasMaxEntreCaixas} entre caixas.`,
        `Comprimento ${num(d.comprimentoM)} m.`,
        `Circuitos aqui: ${d.circuitos} → fator de agrupamento ${num(fatorAgrupamento(regras, d.circuitos), 2)}.`,
      ], 'conduite');
    case 'caixa':
      return c(`${d.nome}${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        `Fios chegando: ${d.fios}${d.rabichos ? ` · rabichos: ${d.rabichos}` : ''}.`,
        `Emendas: ${d.emendas} de no máximo ${maxEmendasDaCaixa(d.tipoCaixa)}.`,
        'Emenda só dentro de caixa; no conduíte o fio passa inteiro.',
        'E (ou Abrir): monta de perto.',
      ], 'caixas');
    case 'quadro':
      return c(`Quadro QDC ${d.modulos} módulos${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        `${d.componentes} peça(s) no trilho${d.geral ? ` · geral ${d.geral}` : ' · sem geral 2P'}.`,
        'Neutro na barra azul, terra na verde; fase pelo pente ou rabicho.',
        'Um disjuntor por circuito, etiquetado.',
        'C: caderno · Importar do quadro soma os circuitos.',
      ], 'quadro');
    case 'padrao':
      return c(`Padrão de entrada · disjuntor ${regras.livre.padrao.disjuntorA} A`, [`${f.nome}: ${f.detalhe ?? ''}`.trim(), 'É da concessionária: dali sai o cabo de entrada até o geral do quadro.', `Agora: ${NOME_ESTADO[d.estado] ?? 'ligado'}.`], 'tensao');
    case 'emenda':
      return c('Emenda', [d.texto, 'Só dentro de caixa ou do quadro.', `Conector: descasque de ${regras.montagem.decape.idealMinMm} a ${regras.montagem.decape.idealMaxMm} mm.`], 'caixas');
    case 'barramento':
      return c(`Barramento ${d.id} · ${d.tipoBarra === 'terra' ? 'terra (verde)' : 'neutro (azul)'} · ${d.furos} furos`, [d.tipoBarra === 'terra' ? 'Junta os terras dos circuitos e o terra que vem da haste.' : 'Junta os neutros dos circuitos e o neutro que vem do geral.', 'Vira neutro ou terra pelo que se liga nele: a cor tem que bater.'], 'quadro');
    case 'pente':
      return c(`Pente ${d.fases === 2 ? 'bifásico' : 'monofásico'} · ${d.polos} polos`, ['É o barramento de fase: leva a fase às entradas dos disjuntores vizinhos.', 'Precisa de um fio ou rabicho de alimentação num dos bornes.'], 'quadro');
    // Rodada 32: derivar dentro do quadro.
    case 'bornes':
      return c(`${d.id ? `${d.id} · ` : ''}${d.pecas} bornes ${d.ponte ? 'com ponte' : 'sem ponte'}${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, [
        d.ponte ? `A ponte junta todos: ${d.pecas * 2} pontos ligados entre si. Um recebe o fio do disjuntor e os outros saem para a casa.` : 'Cada borne liga o ponto de cima com o de baixo. Sem ponte, um não se liga ao outro.',
        'Um fio por ponto, de 1,5 a 10 mm².',
        'Um conjunto para cada circuito: nunca junte dois disjuntores.',
        'Não protege nem desliga: quem protege é o disjuntor.',
      ], 'quadro');
    case 'repartidor':
      return c(`${d.id ? `${d.id} · ` : ''}Repartidor${d.etiqueta ? ` · ${d.etiqueta}` : ''}`, ['Uma entrada grossa e 6 saídas, todas ligadas por dentro.', 'Serve para levar a fase do geral ao DR e aos disjuntores, no lugar do pente.', `Entrada de ${num(regras.livre.derivacao.repartidorEntradaMm2[0])} a ${num(regras.livre.derivacao.repartidorEntradaMm2[1])} mm²; saídas de ${num(regras.livre.derivacao.repartidorSaidaMm2[0])} a ${num(regras.livre.derivacao.repartidorSaidaMm2[1])} mm².`, 'Fio de luz (1,5 mm²) é fino para ele: use bornes com ponte.'], 'quadro');
    case 'trilho':
      return c(`Trilho DIN ${d.id}`, [d.curto ? 'Curto: só para bornes e repartidor.' : 'Recebe disjuntores, DR, DPS e bornes, como o trilho de fábrica.', d.fixo ? 'Veio com o quadro: não sai nem muda de lugar.' : 'Arraste para mudar de lugar: as peças e os fios vão junto. Para tirar, esvazie antes.'], 'quadro');
    case 'borne':
      return c(`Borne ${d.rotulo}`, [d.texto ?? 'Ponto de ligação: descasque, ligue e aperte.'], d.pagina ?? 'quadro');
    default:
      return null;
  }
}

// ---------- dados do item (do estado do jogo) ----------
const LETRA = { F: 'fase', L: 'fase (entrada do interruptor)', R: 'retorno', N: 'neutro', PE: 'terra', T: 'terra' };
function dadosComponente(estado, regras, id, base) {
  const t = montagemDe(estado).quadro.trilho.find((k) => k.componente.id === id);
  if (!t) return null;
  const k = t.componente;
  const en = estado.livre?.energia ?? {};
  const comum = { ...base, id, etiqueta: etiquetaDe(estado, { tipo: 'componente', id }) || '', estado: estadoComponente(estado, id), motivo: en.motivos?.[id] ?? (en.ultimo?.protecaoId === id ? en.ultimo : null) };
  if (k.tipo === 'disjuntor') return { ...comum, tipo: 'disjuntor', polos: k.polos, curva: k.curva, correnteA: k.correnteA, geral: geralDoQuadro(estado) === id };
  if (k.tipo === 'dr' || k.tipo === 'idr') return { ...comum, tipo: k.tipo, correnteA: k.correnteA, curva: k.curva ?? null, sensibilidadeMa: k.sensibilidadeMa ?? regras.dr.sensibilidadeMaximaMa };
  if (k.tipo === 'bornes') return { ...comum, tipo: 'bornes', pecas: k.pecas, ponte: k.ponte };
  if (k.tipo === 'repartidor') return { ...comum, tipo: 'repartidor' };
  return { ...comum, tipo: 'dps' };
}
function dadosCaixa(estado, fase, regras, cx, base) {
  const m = montagemDe(estado);
  const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === cx);
  const cxInst = (estado.instalacao.caixas ?? []).find((k) => k.id === cx);
  const mod = m.caixas[cx]?.modulo;
  if (p && mod) {
    const en = energiaLivre(estado, fase, regras);
    const teclas = [...new Set(teclasDe(mod).map((q) => q.tipo))];
    if (temTomada(mod)) {
      const t = en.tomadas[p.id] ?? {};
      // Rodada 23: benjamim/extensao mostra a soma do que esta nele.
      const ap = t.aparelho ? { nome: t.aparelhoNome, potenciaW: t.potenciaW } : null;
      return { ...base, tipo: 'tomada', correnteA: correnteDaTomada(mod, regras), tensaoV: t.marcacaoV ?? (t.tensaoV > 60 ? Math.round(t.tensaoV) : null), dupla: mod.tipo === 'tomada-dupla', conjunto: conjuntoDe(mod.tipo)?.nome ?? (mod.tipo === 'interruptor-tomada' ? MODULOS[mod.tipo].nome : null), teclas, aparelho: ap };
    }
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') {
      const r = resolverLivre(estado, fase, regras).cargas[`carga:${p.id}`];
      return { ...base, tipo: 'luz', potenciaW: Number(mod.potenciaW) || regras.livre.cargas.lampadaW, nominal: Number(mod.tensaoV) > 0 ? Number(mod.tensaoV) : 'bivolt', tensaoV: r?.tensaoV > 20 ? Math.round(r.tensaoV) : null, ligada: !!r?.ligada, correnteA: r?.correnteA ?? null };
    }
    if (mod.tipo === 'chuveiro') {
      const ch = dadosChuveiro(mod, regras);
      const s = en.chuveiros[p.id] ?? {};
      return { ...base, tipo: 'chuveiro', potenciaW: ch.potenciaW, tensaoV: ch.tensaoV, ligado: !!s.ligado, morno: !!s.morno, queimado: !!s.queimado };
    }
    if (mod.tipo === 'campainha') return { ...base, tipo: 'campainha' };
    if (temTecla(mod) || mod.tipo === 'pulsador') return { ...base, tipo: 'interruptor', teclas, nome: { 'interruptor-paralelo': 'Interruptor paralelo (three-way)', 'interruptor-intermediario': 'Interruptor intermediário (four-way)' }[mod.tipo] ?? MODULOS[mod.tipo].nome };
  }
  const fios = (estado.livre?.fios ?? []).filter((f) => !f.rabicho && (f.de === cx || f.ate === cx)).length;
  const rabichos = (estado.livre?.fios ?? []).filter((f) => f.rabicho && f.de === cx).length;
  const tipoCx = { '4x2': 'Caixa 4×2', '4x4': 'Caixa 4×4', '20x20': 'Caixa de passagem 20×20', octogonal: 'Caixa octogonal' }[cxInst?.tipo] ?? 'Caixa';
  return { ...base, tipo: 'caixa', tipoCaixa: cxInst?.tipo, nome: `${tipoCx}${p ? ` · ${(NOME_PONTO[p.tipo] ?? '').toLowerCase()}` : ''}`, fios, rabichos, emendas: (m.caixas[cx]?.emendas ?? []).length, etiqueta: etiquetaDe(estado, { tipo: 'caixa', id: cx }) || '' };
}

/**
 * Dados do item para o cartao. item: { tipo: 'componente'|'fio'|'eletroduto'|'caixa'|'quadro'|'padrao'|'emenda'|
 * 'borne'|'barramento'|'pente', id } (o que interacaoLivre.alvoAjuda() ou o close devolvem). null se nao conhece.
 */
export function dadosDoItem(estado, fase, regras, item) {
  if (!item) return null;
  const base = { fornecimento: fornecimentoDe(estado) };
  const m = montagemDe(estado);
  switch (item.tipo) {
    case 'componente':
      return dadosComponente(estado, regras, item.id, base);
    case 'fio': {
      const fid = String(item.id).split('@')[0];
      const f = (estado.livre?.fios ?? []).find((k) => k.id === fid);
      if (!f) return null;
      const r = resolverLivre(estado, fase, regras);
      return { ...base, tipo: 'fio', id: f.id, secaoMm2: f.secaoMm2, cor: f.cor, funcao: funcaoDaCor(f.cor), correnteA: r.condutores[f.id]?.correnteA ?? 0, rabicho: !!f.rabicho, etiqueta: etiquetaDe(estado, { tipo: 'fio', id: item.id }) || '' };
    }
    case 'eletroduto': {
      const e = estado.instalacao.eletrodutos.find((k) => k.id === item.id);
      if (!e) return null;
      const o = ocupacaoEletroduto(estado, regras, e.id);
      const cv = curvasDe(e.caminho);
      // Circuitos no conduite: os circuitos do quadro (circuitosLivres) que tem algum fio passando aqui.
      const aqui = new Set((estado.livre?.fios ?? []).filter((f) => f.eletrodutos.includes(e.id)).map((f) => f.id));
      const circs = circuitosLivres(estado, fase, regras).filter((c) => c.fios.some((id) => aqui.has(id))).length;
      return { ...base, tipo: 'conduite', id: e.id, diametroMm: e.diametroMm, n: o.n, fracao: o.fracao, limite: o.limite, curvas: cv.curvas, graus: cv.graus ?? cv.equivalentes * 90, comprimentoM: comprimentoM(e), circuitos: Math.max(1, circs) };
    }
    case 'caixa':
      return dadosCaixa(estado, fase, regras, item.id, base);
    case 'quadro': {
      const q = estado.livre?.quadro;
      if (!q) return null;
      return { ...base, tipo: 'quadro', modulos: q.modulos, componentes: m.quadro.trilho.length, geral: geralDoQuadro(estado), etiqueta: etiquetaDe(estado, { tipo: 'quadro' }) || '' };
    }
    case 'padrao':
      return { ...base, tipo: 'padrao', estado: estadoComponente(estado, PADRAO_LIVRE) };
    case 'emenda':
      return { ...base, tipo: 'emenda', texto: dicaEmenda(estado, item.id, regras) };
    case 'barramento': {
      const b = (m.quadro.barramentos ?? []).find((k) => k.id === item.id);
      return b ? { ...base, tipo: 'barramento', id: b.id, tipoBarra: b.tipo, furos: b.furos } : null;
    }
    case 'trilho': {
      const t = (m.quadro.trilhos ?? []).find((k) => k.id === item.id);
      return t ? { ...base, tipo: 'trilho', id: t.id, curto: !!t.curto, fixo: !!t.fixo } : null;
    }
    case 'pente': {
      const p = (m.quadro.pentes ?? []).find((k) => k.id === item.id);
      return p ? { ...base, tipo: 'pente', id: p.id, fases: p.fases, polos: p.polos } : null;
    }
    case 'borne':
      return dadosDoBorne(estado, fase, regras, item.id, base);
    default:
      return null;
  }
}

/** Borne do close: disjuntor ('dj:Q2:out'), barramento ('barra-neutro-B1:3'), modulo ('mod:cx-...:F') ou o padrao. */
function dadosDoBorne(estado, fase, regras, id, base) {
  const s = String(id);
  let k = s.match(/^dj:([^:]+):/);
  if (k) return dadosComponente(estado, regras, k[1], base);
  k = s.match(/^barra-(?:neutro|terra)-([^:]+):/);
  if (k) return dadosDoItem(estado, fase, regras, { tipo: 'barramento', id: k[1] });
  k = s.match(/^mod:(.+):([A-Z]+)\d*[ab]?$/);
  if (k) {
    if (k[1] === 'padrao') return { ...base, tipo: 'borne', rotulo: k[2], texto: `Padrão de entrada: ${LETRA[k[2]] ?? k[2]}. Ligue o cabo de entrada aqui.`, pagina: 'tensao' };
    const d = dadosCaixa(estado, fase, regras, k[1], base);
    return d && d.tipo !== 'caixa' ? d : { ...base, tipo: 'borne', rotulo: k[2], texto: `${LETRA[k[2]] ?? k[2]}: descasque, ligue e aperte.`, pagina: 'caixas' };
  }
  return { ...base, tipo: 'borne', rotulo: s.split(':').at(-1), texto: 'Ponto de ligação: descasque, ligue e aperte.' };
}

/** Atalho: o cartao do item (ou null). */
export function ajudaDoItem(estado, fase, regras, item) {
  const c = cartaoAjuda(regras, dadosDoItem(estado, fase, regras, item));
  // Rodada 23: peca queimada (ou o que queimou dentro dela): o porque vem antes do resto.
  const alvo = c && [...alvosDoItem(estado, item), ...aparelhosQueimadosEm(estado, item)][0];
  if (!alvo) return c;
  const t = textoDano(estado, alvo, regras);
  return { ...c, linhas: [`${nomeDaPeca(estado, alvo, regras)}: ${t.curto}.`, t.causa, t.evitar, t.conserto, ...c.linhas].slice(0, 5) };
}

export { QUADRO, disjuntoresCircuito, valorDe };

// ---------- rodada 22: textos do tutorial "Primeira instalacao: banheiro" (src/jogo/tutorial.js) ----------
const nomeDj = (c) => `${c.polos}P ${c.curva}${c.correnteA}`;
/**
 * Textos de cada passo do tutorial: [{ id, titulo, curto (o cartao de 1 linha), texto (1-2 linhas: o porque, com a NBR),
 * subs: { id: rotulo do item }, dicas: { id: o proximo detalhe } }], mais `fim` e `erros`. Numeros de regras.livre.tutorial.
 */
export function textosTutorial(regras) {
  const T = regras.livre.tutorial;
  const bi = forn(regras, T.fornecimento);
  const min = regras.secaoMinimaMm2;
  const dr = regras.dr.sensibilidadeMaximaMa;
  const box = regras.areaMolhada?.distanciaMinimaBoxCm ?? 60;
  const b = T.bitolas;
  const geral = nomeDj(T.geral), luz = nomeDj(T.luz), tug = nomeDj(T.tug);
  const drNome = `DR 2P ${T.dr.correnteA} A ${T.dr.sensibilidadeMa} mA`;
  const eletro = (d) => regras.livre.eletrodutos.find((e) => e.diametroMm === d)?.nome ?? `Ø${d}`;
  const abrir = 'mire e aperte E (no celular: Abrir) para montar de perto';
  const passos = [
    { id: 'quadro', titulo: 'Embutir o quadro', curto: `Embuta o QDC ${T.quadroModulos} na parede do corredor`,
      texto: `O quadro de distribuição junta a proteção de todos os circuitos. Material → Quadro e proteção → QDC ${T.quadroModulos} módulos; mire na parede do fundo do corredor, ao lado do padrão, e clique.`,
      subs: { quadro: `QDC ${T.quadroModulos} embutido na parede` }, dicas: { quadro: `Material → QDC ${T.quadroModulos} → mire na parede do fundo do corredor (onde o marcador pisca) e use.` } },
    { id: 'barras', titulo: 'Barras de neutro e terra', curto: 'Prenda a barra de neutro (azul) e a de terra (verde)',
      texto: 'Cada condutor tem o seu lugar: neutro na barra azul, terra na barra verde (NBR 5410, identificação pelas cores). No close do quadro, a peça vai no fundo.',
      subs: { neutro: 'Barra de neutro (azul) no fundo', terra: 'Barra de terra (verde) no fundo' },
      dicas: { neutro: `Material → Barramento de neutro 8 furos → mire no quadro e use; no close, toque no fundo (prévia amarela = cabe).`, terra: 'Material → Barramento de terra 8 furos → toque no fundo do quadro, longe da azul.' } },
    { id: 'trilho', titulo: 'Geral, DR e disjuntores', curto: `Trilho: geral ${geral}, DR, ${luz} e ${tug}`,
      texto: `Geral ${geral} na entrada; ${drNome}: a NBR 5410 exige DR no banheiro (5.1.3.2.2). Um disjuntor por circuito: ${luz} na luz e ${tug} na tomada (luz e tomadas separadas, 9.5.3).`,
      subs: { geral: `Geral ${geral} (o 2P mais à esquerda)`, dr: drNome, luz: `${luz} (iluminação)`, tug: `${tug} (tomada)`, lado: `${luz} e ${tug} lado a lado (o pente cobre os dois)` },
      dicas: { geral: `Material → Disjuntor 2P curva C → ${geral}; mire no quadro e use (vai no primeiro lugar livre do trilho).`, dr: `Material → DR 30 mA → DR ${T.dr.correnteA} A; mire no quadro e use.`, luz: `Material → Disjuntor 1P curva ${T.luz.curva} → ${luz}.`, tug: `Material → Disjuntor 1P curva ${T.tug.curva} → ${tug}.`, lado: `No close do quadro, arraste o ${tug} (Mão) para logo ao lado do ${luz}.` } },
    { id: 'pente', titulo: 'Pente e rabichos', curto: 'Pente nos disjuntores e rabichos do geral e do DR',
      texto: `O DR compara a fase com o neutro: os dois têm que passar por ele. Rabicho preto do geral ao DR e do DR ao pente; rabicho azul da saída N do DR à barra azul (os neutros dos circuitos saem dela).`,
      subs: { pente: `Pente por cima das entradas do ${luz} e do ${tug}`, geralDr: 'Rabicho preto: saída 1 do geral → entrada 1 do DR', drPente: 'Rabicho preto: saída 1 do DR → um borne do pente', drBarra: 'Rabicho azul: saída 2 (N) do DR → barra azul' },
      dicas: { pente: 'Material → Pente monofásico (ou Peças → Pente no close): − / + deixa 2 polos; toque nas entradas dos dois disjuntores.', geralDr: 'Close do quadro → Rabicho… → 10 mm² preto → Criar. Descasque as pontas e ligue: saída 1 do geral e entrada 1 do DR. Aperte.', drPente: 'Rabicho… preto: saída 1 do DR → entrada de um dos disjuntores (o pente leva aos dois).', drBarra: 'Rabicho… azul-claro: saída 2 (N) do DR → um furo da barra azul.' } },
    { id: 'pontos', titulo: 'Lâmpada, interruptor e tomada', curto: 'Luz no teto, interruptor na porta, tomada 20 A na pia',
      texto: `Luz no teto (octogonal + bocal), interruptor simples ao lado da porta, por dentro, e tomada de 20 A perto da pia, a mais de ${box} cm do box (área molhada).`,
      subs: { luz: 'Lâmpada no teto do banheiro', interruptor: 'Interruptor simples perto da porta', tomada: 'Tomada 20 A perto da pia' },
      dicas: { luz: 'Material → Pontos → Lâmpada no teto; mire no teto do banheiro (marcador) e use.', interruptor: 'Material → Interruptor simples; na parede da porta, por dentro do banheiro, ao lado do batente.', tomada: 'Material → Tomada 20 A; na parede da pia (à direita de quem entra).', longe: 'Está longe demais: Remover e coloque perto do marcador.' } },
    { id: 'conduites', titulo: 'Conduítes', curto: `Conduítes ${eletro(T.eletrodutos.circuitos)}: quadro → luz → interruptor e quadro → tomada`,
      texto: `O fio só anda dentro de conduíte, de caixa em caixa. ${eletro(T.eletrodutos.circuitos)}: quadro → octogonal, octogonal → interruptor e quadro → tomada (até ${regras.obraCivil.tracado.curvasMaxEntreCaixas} curvas entre caixas).`,
      subs: { qdLuz: 'Quadro → octogonal', luzInt: 'Octogonal → interruptor', qdTomada: 'Quadro → tomada' },
      dicas: { qdLuz: `Material → Conduíte ${eletro(T.eletrodutos.circuitos)}: use no quadro, depois na octogonal (no teto).`, luzInt: 'Conduíte: use na octogonal e depois no interruptor.', qdTomada: 'Conduíte: use no quadro e depois na tomada.' } },
    { id: 'fios', titulo: 'Passar os fios', curto: `Fios: luz ${num(b.luz)} mm², tomada ${num(b.tomada)} mm², cores certas`,
      texto: `Iluminação ${mm2(b.luz)}: fase preta e neutro azul do quadro à octogonal; fase e retorno (${T.cores.retorno}) dela ao interruptor. Tomada ${mm2(b.tomada)} (mínimo das TUG): fase, neutro azul e terra verde-amarelo.`,
      subs: { luzFase: `Fase ${mm2(b.luz)} quadro → octogonal`, luzNeutro: `Neutro azul ${mm2(b.luz)} quadro → octogonal`, intFase: 'Fase octogonal → interruptor', intRetorno: `Retorno (${T.cores.retorno}) interruptor → octogonal`, tugFase: `Fase ${mm2(b.tomada)} quadro → tomada`, tugNeutro: `Neutro azul ${mm2(b.tomada)} quadro → tomada`, tugTerra: `Terra verde-amarelo ${mm2(b.tomada)} quadro → tomada` },
      dicas: { luzFase: `Material → Fios → ${mm2(b.luz)} ${T.cores.fase}: use no quadro e depois na octogonal.`, luzNeutro: `${mm2(b.luz)} azul-claro: quadro → octogonal.`, intFase: `${mm2(b.luz)} ${T.cores.fase}: octogonal → interruptor.`, intRetorno: `${mm2(b.luz)} ${T.cores.retorno}: interruptor → octogonal (o retorno leva outra cor, para não confundir com a fase).`, mesmaCor: `O retorno está com a mesma cor da fase: passe o retorno em ${T.cores.retorno} (Remover tira o fio pela ponta).`, tugFase: `${mm2(b.tomada)} ${T.cores.fase}: quadro → tomada.`, tugNeutro: `${mm2(b.tomada)} azul-claro: quadro → tomada.`, tugTerra: `${mm2(b.tomada)} verde-amarelo: quadro → tomada.`, fino: `Fio fino: a tomada pede ${mm2(min.tug)} e a luz ${mm2(min.iluminacao)} (NBR 5410). Remover na ponta tira o fio; passe o certo.` } },
    { id: 'caixas', titulo: 'Ligar as caixas', curto: 'Ligue a octogonal, o interruptor e a tomada de perto',
      texto: `Octogonal: o neutro vai direto ao N do bocal; a fase do quadro emenda no conector com a fase do interruptor; o retorno volta ao F do bocal. Interruptor: fase em L, retorno em ↑. Tomada: L, N e ⏚.`,
      subs: { emenda: 'Octogonal: fase do quadro + fase do interruptor no conector', bocalN: 'Octogonal: neutro no N do bocal', bocalF: 'Octogonal: retorno no F do bocal', intL: 'Interruptor: fase no L', intR: 'Interruptor: retorno no ↑', tomF: 'Tomada: fase no L', tomN: 'Tomada: neutro no N', tomPE: 'Tomada: terra no ⏚' },
      dicas: { conector: `Material → Emendas → Conector ${T.conectorVias} vias: use na octogonal (ou Peças no close).`, abrir: `Na caixa: ${abrir}; no close, Soltar módulo mostra as pontas (Fixar no fim).` } },
    { id: 'quadroCircuitos', titulo: 'Ligar os circuitos no quadro', curto: 'No quadro: fases nos disjuntores, neutros e terra nas barras',
      texto: `No close do quadro: fase da luz na saída do ${luz} e fase da tomada na saída do ${tug}; os neutros na barra azul (a que sai do DR) e o terra na barra verde.`,
      subs: { luzDj: `Fase da luz na saída do ${luz}`, luzN: 'Neutro da luz na barra azul', tugDj: `Fase da tomada na saída do ${tug}`, tugN: 'Neutro da tomada na barra azul', tugPE: 'Terra da tomada na barra verde' },
      dicas: { abrir: `No quadro: ${abrir}.` } },
    { id: 'entrada', titulo: 'Cabo de entrada', curto: 'Cabo do padrão ao quadro: F1, F2, N e terra',
      texto: `Antes, desligue o disjuntor do padrão (Mão nele): vem ligado e dá choque. Conduíte ${eletro(T.eletrodutos.entrada)} do padrão ao quadro e 4 fios de ${mm2(b.entrada)}: F1 ${T.cores.fase}, F2 ${T.cores.fase2}, neutro azul e terra verde-amarelo. Padrão: F1, F2, N e ⏚. Quadro: F1 e F2 no geral, neutro na entrada N do DR, terra na barra verde.`,
      subs: { conduite: `Conduíte ${eletro(T.eletrodutos.entrada)} padrão → quadro`, fios: `4 fios de ${mm2(b.entrada)} (F1, F2, N, terra)`, padrao: 'No padrão: F1, F2, N e ⏚ (haste)', quadro: 'No quadro: F1/F2 no geral, N no DR, terra na barra verde' },
      dicas: { conduite: `Material → Conduíte ${eletro(T.eletrodutos.entrada)}: use na entrada do padrão (alto, na parede do corredor) e depois no quadro.`, fios: `Material → Fios → ${mm2(b.entrada)}: ${T.cores.fase}, ${T.cores.fase2}, azul-claro e verde-amarelo, cada um do padrão ao quadro.`, abrirPadrao: `Padrão desligado antes (senão dá choque). Na entrada do padrão: ${abrir}.`, abrir: `No quadro: ${abrir}.`, reserva: `A F2 entra no geral e fica de reserva: os próximos circuitos de ${bi.faseNeutroV} V vão nela (equilibrar as fases).` } },
    { id: 'energizar', titulo: 'Ligar e acender', curto: 'Ligue geral, DR, disjuntores e acenda a luz',
      texto: 'Religue o disjuntor do padrão. Depois, Mão no quadro: ligue o geral, o DR e os dois disjuntores; depois acione o interruptor. Se algo desarmar, o tutorial explica por quê.',
      subs: { padrao: 'Disjuntor do padrão ligado', geral: 'Geral ligado', dr: 'DR ligado', luz: `${luz} ligado`, tug: `${tug} ligado`, interruptor: 'Interruptor acionado', acesa: 'Lâmpada acesa' },
      dicas: { mao: 'Mão: mire na alavanca do disjuntor e use (de novo: desliga; desarmado: rearma).', interruptor: 'Mão no interruptor (ao lado da porta) e use.', apagada: 'Tudo ligado e a lâmpada apagada: meça com o multímetro (V~) no close da octogonal, entre F e N do bocal.' } },
    { id: 'testar', titulo: 'Testar a tomada', curto: `Testador "correta" e ${bi.faseNeutroV} V no multímetro`,
      texto: `Testador de tomada na tomada da pia: tem que dar "correta" (F–N e F–T acesos). Multímetro V~ no close da tomada, pontas no L e no N: ${bi.faseNeutroV} V.`,
      subs: { testador: 'Testador: "correta"', multimetro: `Multímetro: ${bi.faseNeutroV} V entre L e N` },
      dicas: { testador: 'Material → Ferramentas → Testador de tomada: mire na tomada.', multimetro: 'Material → Multímetro: use na tomada (abre o close), Soltar módulo e toque no L (ponta vermelha) e no N (preta).' } },
    { id: 'inspecao', titulo: 'Inspeção e etiquetas', curto: `Etiquete ${T.luz.etiqueta} e ${T.tug.etiqueta} e passe na Inspeção`,
      texto: `A NBR 5410 pede os circuitos identificados no quadro: ${T.luz.etiqueta} no ${luz} e ${T.tug.etiqueta} no ${tug}. Depois a Inspeção (F) sem nada grave.`,
      subs: { etiquetaLuz: `Etiqueta ${T.luz.etiqueta} no ${luz}`, etiquetaTug: `Etiqueta ${T.tug.etiqueta} no ${tug}`, inspecao: 'Inspeção (F) sem nada grave' },
      dicas: { etiqueta: 'Material → Etiqueta: mire no disjuntor e escreva.', inspecao: 'Abra a Inspeção: tecla F ou ☰ → Inspeção.' } },
    { id: 'fim', titulo: 'Banheiro pronto!', curto: 'Banheiro pronto!', texto: 'Luz e tomada em circuitos separados, com geral e DR. Agora é com você.', subs: {}, dicas: {} },
  ];
  const erros = {
    fuga: `O DR desarmou por fuga: a corrente que foi pela fase não voltou pelo neutro dele (mais de ${dr} mA "sumiram").`,
    drNeutroFora: 'O neutro do cabo de entrada tem que entrar no N do DR (entrada 2); na barra, o neutro passa por fora e o DR desarma assim que a carga liga.',
    neutroForaDr: 'Um neutro de circuito não volta pelo DR: ligue-o na barra azul que sai do DR.',
    curto: 'Curto-circuito: fase encostou no neutro, no terra ou na outra fase. Confira as pontas no interruptor e no bocal.',
    neutroInterruptor: 'Neutro no interruptor: o interruptor corta a FASE (retorno), nunca o neutro. O neutro vai direto ao bocal.',
    sobrecarga: 'Sobrecarga: corrente acima do disjuntor. Tire o aparelho da tomada ou confira o disjuntor do circuito.',
    queima: 'Queimou: o aparelho recebeu tensão demais. Confira se o circuito é de fase + neutro (127 V).',
    desarmado: (nome) => `${nome} está desarmado: arrume o motivo e rearme (Mão na alavanca).`,
  };
  const fim = { titulo: 'Banheiro pronto!', texto: 'Luz e tomada em circuitos separados, geral 2P e DR 30 mA, cores e bitolas certas.', livre: 'Jogar livre nesta casa', recomecar: 'Recomeçar tutorial' };
  // Contracoes ("em a saida" -> "na saida", "de o borne" -> "do borne"): os nomes de borne vem com artigo.
  const contrair = (x, mapa) => String(x).replace(/^(uma|um|a|o) /, (k) => mapa[k.trim()]);
  const em = (x) => contrair(x, { a: 'na ', o: 'no ', um: 'num ', uma: 'numa ' });
  const de = (x) => contrair(x, { a: 'da ', o: 'do ', um: 'de um ', uma: 'de uma ' });
  const ponta = {
    descascar: (nome) => `Desencapador: segure na ponta (${nome}) até descascar ~11 mm.`,
    ligar: (nome, borne) => `Mão: pegue a ponta (${nome}) e toque ${em(borne)}.`,
    trocar: (nome, borne) => `A ponta (${nome}) está no lugar errado: leve-a para ${borne}.`,
    apertar: (borne) => `Chave de fenda: segure no parafuso ${de(borne)} (conector: toque na alavanca laranja).`,
    falta: (nome) => `Falta o fio: ${nome} (passo "Passar os fios").`,
    rabicho: (cor, a, b) => `Close do quadro → Rabicho… ${cor} → Criar; ponta 1 ${em(a)}, ponta 2 ${em(b)}. Descasque, ligue e aperte.`,
  };
  return { passos, erros, fim, ponta, pular: 'Pular este passo? Os próximos podem depender dele (o tutorial segue mesmo assim).', sair: 'Tutorial encerrado: a casa continua aqui no Livre (☰ → Recomeçar tutorial).', retomar: (n, total, titulo) => `Tutorial: passo ${n}/${total} · ${titulo}` };
}
