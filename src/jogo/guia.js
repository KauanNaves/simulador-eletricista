// Guia do caderno do eletricista (rodada 18). Puro (sem DOM, sem three.js). Os numeros dos textos vem todos de
// `regras` (ou do estado do jogo): nada de numero de norma solto aqui.
//   paginasGuia(regras)        -> paginas do Guia (aba do caderno), com busca simples (buscarGuia)
//   cartaoAjuda(regras, dados) -> cartao curto da ajuda H (titulo, ate 5 linhas, pagina do guia)
//   dadosDoItem(estado, fase, regras, item) -> os dados do item mirado (mundo ou close) para o cartao
import { resolverLivre, energiaLivre, circuitosLivres, dadosChuveiro, aparelhoDaTomada, ocupacaoEletroduto, dadosFornecimento, fornecimentoDe, geralDoQuadro, estadoComponente, PADRAO_LIVRE } from './livre.js';
import { montagemDe, funcaoDaCor, QUADRO } from './montagem.js';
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
      { titulo: 'Onde a NBR 5410 exige (5.1.3.2.2)', linhas: ['Banheiro (box/chuveiro), cozinha, copa, lavanderia, área de serviço, garagem e áreas externas, e tomadas que alimentam aparelhos lá fora.', 'No jogo a Inspeção cobra no banheiro e perto do box.'] },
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
      { linhas: [`${bi.nome}: fase-neutro ${bi.faseNeutroV} V, fase-fase (F1–F2) ${bi.faseFaseV} V.`, `${mono.nome}: fase-neutro ${mono.faseNeutroV} V.`, `No bifásico, divida os circuitos de ${bi.faseNeutroV} V entre F1 e F2. Diferença acima de ${pct(regras.livre.fornecimento.desequilibrioFrac)} da maior = desequilíbrio.`, `Aparelho de ${bi.faseNeutroV} V em ${bi.faseFaseV} V queima; o de ${bi.faseFaseV} V em ${bi.faseNeutroV} V fica fraco.`] },
    ] },
    { id: 'conduite', titulo: 'Conduíte', secoes: [
      { linhas: [`Ocupação máxima: ${pct(ocup['1'])} com 1 fio, ${pct(ocup['2'])} com 2, ${pct(ocup['3ouMais'])} com 3 ou mais.`, `Entre duas caixas, no máximo ${tr.curvasMaxEntreCaixas} curvas (${tr.grausMaxEntreCaixas}°): mais que isso, ponha uma caixa de passagem.`, `Mais circuitos no mesmo conduíte = o fio aguenta menos (${num(fatorAgrupamento(regras, 2), 2)} com 2 circuitos, ${num(fatorAgrupamento(regras, 3), 2)} com 3).`] },
    ] },
    { id: 'caixas', titulo: 'Caixas e emendas', secoes: [
      { linhas: ['Emenda só dentro de caixa: dentro do conduíte o fio passa inteiro.', `No máximo ${regras.montagem.emendas.maxEmendasPorCaixa} emendas por caixa.`, `Conector de alavanca: descasque de ${regras.montagem.decape.idealMinMm} a ${regras.montagem.decape.idealMaxMm} mm. Emenda torcida: torça bem e passe fita.`] },
    ] },
    { id: 'quadro', titulo: 'Quadro (QDC)', secoes: [
      { linhas: ['Geral 2P na entrada; neutro na barra azul, terra na barra verde.', 'A fase chega aos disjuntores pelo pente ou por rabicho; um disjuntor por circuito.', 'Etiquete cada disjuntor com o circuito (ex.: ILUM, TUG COZ, CHUV).', `Padrão de entrada: disjuntor de ${regras.livre.padrao.disjuntorA} A da concessionária.`] },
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
export const TIPOS_AJUDA = Object.freeze(['disjuntor', 'dr', 'idr', 'dps', 'fio', 'tomada', 'luz', 'chuveiro', 'interruptor', 'campainha', 'conduite', 'caixa', 'quadro', 'padrao', 'emenda', 'barramento', 'pente', 'borne']);
const NOME_ESTADO = { ligado: 'ligado', desligado: 'desligado', desarmado: 'desarmado' };
function textoDesarme(m) {
  if (!m) return 'Desarmou.';
  if (m.motivo === 'curto') return `Desarmou: curto-circuito (${m.entre === 'fases' ? 'fase com fase' : m.entre === 'terra' ? 'fase com o terra' : 'fase com o neutro'}).`;
  if (m.motivo === 'sobrecarga') return `Desarmou: sobrecarga${m.correnteA != null ? ` — ${num(m.correnteA)} A medidos` : ''}.`;
  if (m.motivo === 'fuga') return `Desarmou: fuga de corrente (DR)${m.residualMa != null ? ` — ${num(m.residualMa, 0)} mA` : ''}.`;
  return 'Desarmou.';
}
const estadoTexto = (d) => (d.estado === 'desarmado' ? textoDesarme(d.motivo) : `Agora: ${NOME_ESTADO[d.estado] ?? 'desligado'}.`);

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
        `Desliga na sobrecarga e no curto. ${d.polos === 1 ? `1P: corta uma fase (${f.faseNeutroV} V).` : '2P: corta as duas fases juntas.'}`,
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
      return c(`Tomada ${d.dupla ? 'dupla ' : ''}${d.correnteA} A${d.tensaoV ? ` · ${d.tensaoV} V` : ' · sem energia'}`, [
        `Aguenta até ${d.correnteA} A × ${v} V = ${num(d.correnteA * v)} W.`,
        `O disjuntor do circuito não pode passar de ${d.correnteA} A.`,
        d.aparelho ? `Aparelho: ${d.aparelho.nome} ${num(d.aparelho.potenciaW)} W — ${num(d.aparelho.potenciaW / v)} A.` : 'Sem aparelho (Mão na tomada troca).',
        `Fio mínimo ${mm2(min.tug)}.`,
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
      return c(d.nome ?? 'Interruptor', ['Corta a FASE: o retorno leva a fase até a lâmpada.', 'Paralelo (three-way): 2 pontos. Intermediário (four-way): entre dois paralelos.', `Fio mínimo ${mm2(min.iluminacao)}.`], 'iluminacao');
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
        `Emendas: ${d.emendas} de no máximo ${regras.montagem.emendas.maxEmendasPorCaixa}.`,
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
      return c('Emenda', [d.texto, 'Só dentro de caixa.', `Conector: descasque de ${regras.montagem.decape.idealMinMm} a ${regras.montagem.decape.idealMaxMm} mm.`], 'caixas');
    case 'barramento':
      return c(`Barramento ${d.id} · ${d.tipoBarra === 'terra' ? 'terra (verde)' : 'neutro (azul)'} · ${d.furos} furos`, [d.tipoBarra === 'terra' ? 'Junta os terras dos circuitos e o terra que vem da haste.' : 'Junta os neutros dos circuitos e o neutro que vem do geral.', 'Vira neutro ou terra pelo que se liga nele: a cor tem que bater.'], 'quadro');
    case 'pente':
      return c(`Pente ${d.fases === 2 ? 'bifásico' : 'monofásico'} · ${d.polos} polos`, ['Leva a fase às entradas dos disjuntores vizinhos.', 'Precisa de um fio ou rabicho de alimentação num dos bornes.'], 'quadro');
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
  return { ...comum, tipo: 'dps' };
}
function dadosCaixa(estado, fase, regras, cx, base) {
  const m = montagemDe(estado);
  const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === cx);
  const cxInst = (estado.instalacao.caixas ?? []).find((k) => k.id === cx);
  const mod = m.caixas[cx]?.modulo;
  if (p && mod) {
    const en = energiaLivre(estado, fase, regras);
    if (mod.tipo === 'tomada' || mod.tipo === 'tomada-dupla' || mod.tipo === 'interruptor-tomada') {
      const t = en.tomadas[p.id] ?? {};
      const ap = t.aparelho ? aparelhoDaTomada(estado, p.id, regras) : null;
      return { ...base, tipo: 'tomada', correnteA: Number(mod.correnteA) || regras.montagem.tomada.correntesA[0], tensaoV: t.marcacaoV ?? (t.tensaoV > 60 ? Math.round(t.tensaoV) : null), dupla: mod.tipo === 'tomada-dupla', aparelho: ap ? { nome: ap.nome, potenciaW: ap.potenciaW } : null };
    }
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') {
      const r = resolverLivre(estado, fase, regras).cargas[`carga:${p.id}`];
      return { ...base, tipo: 'luz', potenciaW: Number(mod.potenciaW) || regras.livre.cargas.luzW, nominal: Number(mod.tensaoV) > 0 ? Number(mod.tensaoV) : 'bivolt', tensaoV: r?.tensaoV > 20 ? Math.round(r.tensaoV) : null, ligada: !!r?.ligada, correnteA: r?.correnteA ?? null };
    }
    if (mod.tipo === 'chuveiro') {
      const ch = dadosChuveiro(mod, regras);
      const s = en.chuveiros[p.id] ?? {};
      return { ...base, tipo: 'chuveiro', potenciaW: ch.potenciaW, tensaoV: ch.tensaoV, ligado: !!s.ligado, morno: !!s.morno, queimado: !!s.queimado };
    }
    if (mod.tipo === 'campainha') return { ...base, tipo: 'campainha' };
    if (/^interruptor|pulsador/.test(mod.tipo)) return { ...base, tipo: 'interruptor', nome: { 'interruptor-simples': 'Interruptor simples', 'interruptor-paralelo': 'Interruptor paralelo (three-way)', 'interruptor-intermediario': 'Interruptor intermediário (four-way)', 'interruptor-duplo': 'Interruptor duplo', pulsador: 'Botão de campainha (pulsador)' }[mod.tipo] ?? 'Interruptor' };
  }
  const fios = (estado.livre?.fios ?? []).filter((f) => !f.rabicho && (f.de === cx || f.ate === cx)).length;
  const rabichos = (estado.livre?.fios ?? []).filter((f) => f.rabicho && f.de === cx).length;
  const tipoCx = { '4x2': 'Caixa 4×2', '4x4': 'Caixa 4×4', octogonal: 'Caixa octogonal' }[cxInst?.tipo] ?? 'Caixa';
  return { ...base, tipo: 'caixa', nome: `${tipoCx}${p ? ` · ${(NOME_PONTO[p.tipo] ?? '').toLowerCase()}` : ''}`, fios, rabichos, emendas: (m.caixas[cx]?.emendas ?? []).length, etiqueta: etiquetaDe(estado, { tipo: 'caixa', id: cx }) || '' };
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
  k = s.match(/^mod:(.+):([A-Z]+)\d*$/);
  if (k) {
    if (k[1] === 'padrao') return { ...base, tipo: 'borne', rotulo: k[2], texto: `Padrão de entrada: ${LETRA[k[2]] ?? k[2]}. Ligue o cabo de entrada aqui.`, pagina: 'tensao' };
    const d = dadosCaixa(estado, fase, regras, k[1], base);
    return d && d.tipo !== 'caixa' ? d : { ...base, tipo: 'borne', rotulo: k[2], texto: `${LETRA[k[2]] ?? k[2]}: descasque, ligue e aperte.`, pagina: 'caixas' };
  }
  return { ...base, tipo: 'borne', rotulo: s.split(':').at(-1), texto: 'Ponto de ligação: descasque, ligue e aperte.' };
}

/** Atalho: o cartao do item (ou null). */
export function ajudaDoItem(estado, fase, regras, item) {
  return cartaoAjuda(regras, dadosDoItem(estado, fase, regras, item));
}

export { QUADRO, disjuntoresCircuito, valorDe };
