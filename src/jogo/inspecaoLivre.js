// Inspecao do modo Livre (botao "Inspecao" / tecla F): a NBR 5410 no que esta montado, sem travar nada.
// Puro (sem three.js, sem DOM). Reaproveita verificarMontagem (bornes, decape, aperto, polaridade, terra, neutro no
// interruptor), normaComodos (minimos por comodo) e as regras do motor (secao minima, capacidade, DR em area
// molhada, cores); os circuitos saem do que esta ligado em cada disjuntor (circuitosLivres).
import { verificarMontagem, montagemDe, QUADRO, bornesDaCaixa, funcaoDaCor, ocupacaoCaixa, emendaDoBorne } from './montagem.js';
import { avisosNormaComodos } from './normaComodos.js';
import { circuitosLivres, energiaLivre, geralDoQuadro } from './livre.js';
import { idCaixa, NOME_PONTO } from './obra.js';
import { distanciaHorizontalAoBoxCm } from '../../motor/calculos.js';
import { curvasDoEletroduto, TRACADO } from './tracado.js';

const GRAVIDADE = { choque: 0, desarme: 1, aquecimento: 2, fora_da_norma: 3, incompleto: 4, aviso: 5, acabamento: 6 };
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

/**
 * Lista curta de problemas: [{ tipo: 'choque'|'desarme'|'aquecimento'|'fora_da_norma'|'incompleto'|'aviso', texto,
 * pontoId?, componenteId? }], do mais grave para o menos. Nada aqui trava o jogador.
 */
export function inspecionarLivre(estado, fase, regras) {
  const r = [];
  const ja = new Set();
  const add = (tipo, texto, extra = {}) => {
    if (ja.has(texto)) return;
    ja.add(texto);
    r.push({ tipo, texto, ...extra });
  };
  const m = montagemDe(estado);
  const pontos = estado.instalacao.pontos;
  const porId = new Map(pontos.map((p) => [p.id, p]));

  // ---------- montagem das caixas (verificarMontagem: so caixas com modulo e com fios) ----------
  const fiosEm = new Set((estado.livre?.fios ?? []).flatMap((f) => [f.de, f.ate]));
  for (const f of verificarMontagem(estado, fase, regras)) {
    const p = f.pontoId && porId.get(f.pontoId);
    if (p && (p.tipo === 'caixa' || !fiosEm.has(idCaixa(p.id)))) continue; // passagem ou caixa ainda sem fio
    if (f.regra === 'montagem_acabamento') continue; // espelho/tampa/etiqueta: o acabamento do Livre vem abaixo
    add(f.tipo === 'boa_pratica' ? 'aviso' : f.tipo, f.mensagem.replace(/ de Circuito (F\d+)/g, ' (fio $1)'), { pontoId: f.pontoId });
  }

  // ---------- cores pela funcao real do borne ----------
  const cores = regras.cores;
  const papelDoBorne = (borne) => {
    if (borne.startsWith('barra-neutro')) return 'neutro';
    if (borne.startsWith('barra-terra') || borne.endsWith(':pe')) return 'terra';
    if (borne.startsWith('dj:')) return /:(in|out):2$/.test(borne) ? 'neutro' : 'fase';
    if (borne.startsWith('mod:')) {
      const [, cx, nome] = borne.split(':');
      const b = bornesDaCaixa(estado, cx).find((k) => k.nome === nome);
      return b?.papel === 'terra' ? 'terra' : b?.papel === 'neutro' ? 'neutro' : 'fase';
    }
    return null;
  };
  for (const onde of [QUADRO, ...Object.keys(m.caixas)]) {
    const local = onde === QUADRO ? m.quadro : m.caixas[onde];
    for (const l of local.ligacoes) {
      const fio = (estado.livre?.fios ?? []).find((f) => `${f.id}@${onde}` === l.fio);
      if (!fio) continue;
      const papel = papelDoBorne(l.borne);
      if (papel === 'neutro' && !cores.neutro.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) faz papel de neutro: o neutro é azul-claro.`);
      else if (papel === 'terra' && !cores.terra.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) faz papel de terra: o terra é verde-amarelo.`);
      else if (papel === 'fase' && cores.proibidasFaseRetorno.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) leva fase: azul-claro e verde-amarelo não podem ser fase nem retorno.`);
    }
  }

  // ---------- circuitos (o que esta em cada disjuntor) ----------
  const molhado = (p) => fase.comodos.find((c) => c.id === p.comodo)?.areaMolhada
    || [].concat(fase.box || []).some((b) => b.comodo === p.comodo && distanciaHorizontalAoBoxCm(p.posicao, b) <= (regras.areaMolhada?.distanciaMinimaBoxCm ?? 60));
  const tensao = Number(fase.tensaoV) || 220;
  for (const c of circuitosLivres(estado, fase, regras)) {
    const nome = `${c.componenteId} (${c.componente.curva ?? ''}${c.componente.correnteA} A)`;
    const pts = c.pontos.map((id) => porId.get(id)).filter(Boolean);
    const tipos = new Set(pts.map((p) => p.tipo));
    const iz = regras.capacidadeConducaoA[String(c.secaoMinMm2)];
    const minimo = tipos.has('tomada') || tipos.has('chuveiro') ? regras.secaoMinimaMm2.tug : regras.secaoMinimaMm2.iluminacao;
    if (c.secaoMinMm2 && c.secaoMinMm2 < minimo) add('fora_da_norma', `${nome}: fio de ${mm2(c.secaoMinMm2)} — ${tipos.has('tomada') || tipos.has('chuveiro') ? 'tomadas e chuveiro pedem' : 'iluminação pede'} pelo menos ${mm2(minimo)}.`, { componenteId: c.componenteId });
    if (iz && c.componente.correnteA > iz) add('aquecimento', `${nome} é maior do que o fio aguenta (${mm2(c.secaoMinMm2)} = ${iz} A): numa sobrecarga o fio esquenta antes de o disjuntor desarmar.`, { componenteId: c.componenteId });
    const ib = c.cargaW / tensao;
    if (ib > c.componente.correnteA) add('desarme', `${nome}: a carga prevista (${Math.round(c.cargaW)} W = ${ib.toFixed(1).replace('.', ',')} A) passa do disjuntor — ele desarma com tudo ligado.`, { componenteId: c.componenteId });
    if (tipos.has('chuveiro') && pts.length > 1) add('fora_da_norma', `${nome}: o chuveiro precisa de circuito só dele.`, { componenteId: c.componenteId });
    if ((regras.dr?.obrigatorioEmAreaMolhada ?? true) && !c.dr && pts.some(molhado)) add('choque', `${nome} tem ponto em área molhada (banheiro/box) sem DR — exigido pela NBR 5410.`, { componenteId: c.componenteId });
  }
  const comProtecao = new Set(circuitosLivres(estado, fase, regras).flatMap((c) => c.pontos));
  for (const p of pontos) {
    if (p.tipo === 'caixa' || !fiosEm.has(idCaixa(p.id))) continue;
    if (!comProtecao.has(p.id) && p.tipo !== 'interruptor') add('incompleto', `${NOME_PONTO[p.tipo] ?? 'Ponto'} ${p.id}: não chega fio de nenhum disjuntor.`, { pontoId: p.id });
  }

  // ---------- casa do zero: quadro, cabo de entrada, terra da haste e geral ----------
  const fiosL = estado.livre?.fios ?? [];
  const doPadrao = fiosL.filter((f) => f.de === 'padrao' || f.ate === 'padrao');
  if (!estado.livre?.quadro) add('incompleto', 'Falta o quadro de distribuição: Material → Quadro e proteção, e embuta numa parede.');
  else {
    if (!doPadrao.length) add('incompleto', 'Falta o cabo de entrada: passe um conduíte do padrão de entrada até o quadro e os fios (fase, neutro e terra).');
    else if (!doPadrao.some((f) => funcaoDaCor(f.cor) === 'terra')) add('fora_da_norma', 'Sem terra: leve um fio verde-amarelo da haste (padrão de entrada) até o barramento de terra do quadro.');
    if (m.quadro.trilho.length && !geralDoQuadro(estado)) add('aviso', 'Sem disjuntor geral: ponha um disjuntor 2P no trilho e ligue o cabo de entrada nele (o pente sai da saída dele).');
  }

  // ---------- acabamento: identificacao dos circuitos no quadro (NBR 5410; rodada 11). Nao trava. ----------
  const comSaida = new Set(m.quadro.ligacoes.filter((l) => /^dj:[^:]+:out/.test(l.borne)).map((l) => l.borne.split(':')[1]));
  for (const t of m.quadro.trilho) {
    const c = t.componente;
    if ((c.tipo === 'disjuntor' || c.tipo === 'idr') && comSaida.has(c.id) && !m.quadro.etiquetas?.[c.id]) {
      add('acabamento', `Quadro: o disjuntor ${c.id} ficou sem etiqueta. A NBR 5410 pede os circuitos identificados no quadro (ferramenta Etiqueta).`, { componenteId: c.id });
    }
  }

  // ---------- conduites: curvas entre caixas (NBR 5410: no maximo 3 de 90 graus ou equivalente) ----------
  for (const el of estado.instalacao.eletrodutos) {
    const c = curvasDoEletroduto(el);
    if (c.excede) add('fora_da_norma', `Conduíte ${el.id}: ${c.curvas} curvas (${c.graus}°) entre caixas — a NBR 5410 pede no máximo ${TRACADO.curvasMaxEntreCaixas} de 90°. Ponha uma caixa de passagem no meio.`);
  }

  // ---------- emendas (rodada 12): so dentro de caixa (por construcao), caixa cheia, torcida sem fita ----------
  const T = regras.montagem.emendas.torcida;
  const { idealMinMm, folgaMm } = regras.montagem.decape;
  for (const [cx, c] of Object.entries(m.caixas)) {
    const p = porId.get(cx.slice(3));
    if (!p) continue;
    const lugar = `${NOME_PONTO[p.tipo] ?? 'Caixa'} ${p.id}`;
    const oc = ocupacaoCaixa(estado, fase, cx, regras);
    if (oc.cheia) add('aviso', `${lugar}: caixa cheia (${oc.pontas} pontas de fio${oc.conectores ? ` + ${oc.conectores} de conector` : ''}${c.modulo ? ' + módulo' : ''} = ${oc.usado}; a caixa ${(estado.instalacao.caixas || []).find((k) => k.id === cx)?.tipo ?? ''} comporta ${oc.limite}). Fios apertados esquentam: use uma caixa maior ou de passagem.`, { pontoId: p.id });
    for (const em of c.emendas ?? []) {
      const ligs = c.ligacoes.filter((l) => emendaDoBorne(l.borne) === em.id);
      if (!ligs.length) continue;
      const curto = ligs.some((l) => (Number(c.decapados?.[l.fio]) || 0) > 0 && (Number(c.decapados?.[l.fio]) || 0) < idealMinMm - folgaMm);
      const semDecape = ligs.some((l) => !(Number(c.decapados?.[l.fio]) > 0));
      if (em.tipo === 'conector') {
        if (ligs.some((l) => !l.apertado)) add('aquecimento', `${lugar}: conector ${em.vias} vias com alavanca aberta — mau contato, esquenta. Feche a alavanca de cada via.`, { pontoId: p.id });
        if (semDecape) add('aquecimento', `${lugar}: fio no conector sem descascar — não faz contato.`, { pontoId: p.id });
        else if (curto) add('aquecimento', `${lugar}: fio com pouco cobre no conector (o ideal é ${idealMinMm} a ${regras.montagem.decape.idealMaxMm} mm) — mau contato.`, { pontoId: p.id });
        continue;
      }
      if (!(em.torcaoS > 0)) {
        if (ligs.length >= 2) add('incompleto', `${lugar}: emenda com ${ligs.length} pontas ainda sem torcer — segure "Torcer" no close.`, { pontoId: p.id });
        continue;
      }
      if ((em.fitaS || 0) < T.fitaMinS) add('choque', `${lugar}: emenda torcida ${(em.fitaS || 0) > 0 ? 'com pouca fita' : 'sem fita isolante'} — cobre exposto, dá choque. Segure "Fita" até cobrir.`, { pontoId: p.id });
      if (em.torcaoS < T.torcaoMinS || curto || semDecape) add('aquecimento', `${lugar}: emenda torcida ${em.torcaoS < T.torcaoMinS ? 'com torção curta' : 'com pouco cobre'} — mau contato e aquecimento.`, { pontoId: p.id });
    }
  }

  // ---------- energia ao vivo (o que esta acontecendo agora) ----------
  for (const a of energiaLivre(estado, fase, regras).avisos) add(a.tipo, a.texto, { pontoId: a.pontoId });
  // ---------- minimos por comodo (aviso) ----------
  for (const a of avisosNormaComodos(estado.instalacao, { ...fase, pedido: [] }, regras)) add('aviso', a.mensagem);

  return r.sort((a, b) => GRAVIDADE[a.tipo] - GRAVIDADE[b.tipo]);
}
