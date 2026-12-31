// Inspecao do modo Livre (botao "Inspecao" / tecla F): a NBR 5410 no que esta montado, sem travar nada.
// Puro (sem three.js, sem DOM). Reaproveita verificarMontagem (bornes, decape, aperto, polaridade, terra, neutro no
// interruptor), normaComodos (minimos por comodo) e as regras do motor (secao minima, capacidade, DR em area
// molhada, cores); os circuitos saem do que esta ligado em cada disjuntor (circuitosLivres).
import { verificarMontagem, montagemDe, QUADRO, bornesDaCaixa, funcaoDaCor, ocupacaoCaixa, emendaDoBorne, bornesSobPente, MAX_FIOS_POR_BORNE, PADRAO_LUGAR, bornesDoBarramento, blocoDoBorne, ehBloco, pontosDoBloco } from './montagem.js';
import { avisosNormaComodos } from './normaComodos.js';
import { circuitosLivres, energiaLivre, geralDoQuadro, conexoesLivre, drsDosComponentes, fornecimentoDe, dadosChuveiro, resolverLivre } from './livre.js';
import { teclasDe, tomadasDe } from './conjuntos.js';
import { aparelhosDoPonto, aparelhoDaTomada, correnteDaTomada, tomadasDoModulo, tomadaDaChave, adaptadorDe } from './aparelhos.js';
import { idCaixa, NOME_PONTO } from './obra.js';
import { distanciaHorizontalAoBoxCm } from '../../motor/calculos.js';
import { curvasDoEletroduto, TRACADO } from './tracado.js';
import { bancadaAtiva } from './bancada.js';
import { danosDe, fraseDano, choqueNaPeca } from './danos.js';
import { alimentacaoDoQuadro, listaDe } from './alimentacao.js';
import { quedasDosCircuitos } from './queda.js';
import { tempoDesarmeS } from './termica.js';
import { diagnosticoDasLuzes } from './comandos.js';
import { etiquetaDe } from './etiquetas.js';

const GRAVIDADE = { choque: 0, desarme: 1, queima: 1, luz: 2, aquecimento: 3, fora_da_norma: 4, incompleto: 5, agora: 6, aviso: 7, acabamento: 8 };
/** Rodada 33: o que e para corrigir; o resto e aviso, acabamento ou o estado de agora (disjuntor desligado). */
const CORRIGIR = new Set(['choque', 'desarme', 'queima', 'luz', 'aquecimento', 'fora_da_norma', 'incompleto']);
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

/**
 * Lista de problemas: [{ tipo: 'choque'|'desarme'|'queima'|'luz'|'aquecimento'|'fora_da_norma'|'incompleto'|'agora'|'aviso'|
 * 'acabamento', texto, pontoId?, componenteId? }], do mais grave para o menos. Nada aqui trava o jogador.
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

  // ---------- rodada 23: o que queimou (aparelho, lampada e resistencia saem nos avisos da energia, no fim) ----------
  for (const alvo of Object.keys(danosDe(estado))) {
    if (/^(ap|carga):/.test(alvo)) continue;
    const v = choqueNaPeca(estado, fase, regras, alvo);
    add(v ? 'choque' : 'queima', `${v ? `Cobre à mostra com ${Math.round(v)} V. ` : ''}${fraseDano(estado, alvo, regras, { conserto: true })}`, { ...(alvo.startsWith('cx-') ? { pontoId: alvo.slice(3) } : {}), ...(alvo.startsWith('Q') ? { componenteId: alvo } : {}) });
  }

  // ---------- montagem das caixas (verificarMontagem: so caixas com modulo e com fios) ----------
  const fiosEm = new Set((estado.livre?.fios ?? []).flatMap((f) => [f.de, f.ate]));
  const fechado = conexoesLivre(estado, fase, regras, { chavesFechadas: true }); // de onde vem cada borne, tudo ligado
  const terraJaDito = new Set();
  for (const f of verificarMontagem(estado, fase, regras)) {
    const p = f.pontoId && porId.get(f.pontoId);
    if (p && (p.tipo === 'caixa' || !fiosEm.has(idCaixa(p.id)))) continue; // passagem ou caixa ainda sem fio
    if (f.regra === 'montagem_acabamento') continue; // espelho/tampa/etiqueta: o acabamento do Livre vem abaixo
    // Rodada 33: tomada ou luz em 220 V do bifasico (F1 + F2): a segunda fase no borne N e a ligacao certa, nao inversao.
    if (f.regra === 'montagem_polaridade' && p && entreDuasFases(fechado, idCaixa(p.id), m.caixas[idCaixa(p.id)]?.modulo, p.id)) continue;
    if (f.regra === 'montagem_terra' && f.pontoId) terraJaDito.add(f.pontoId);
    // Rodada 28: so ha curto (e desarme) se o outro fio volta ate o padrao; solto no caminho, ele fica e energizado.
    if (f.regra === 'montagem_curto' && f.borne && semRetorno(fechado, f.borne)) {
      add('choque', `${f.mensagem.split(' — curto-circuito')[0]} — e esse ${/ e o terra de /.test(f.mensagem) ? 'terra está solto no caminho: não fecha curto, nenhum disjuntor desarma e a carcaça fica energizada' : 'neutro está solto no caminho: não fecha curto, nenhum disjuntor desarma e o neutro fica energizado'}.`.replace(/ de Circuito (F\d+)/g, ' (fio $1)'), { pontoId: f.pontoId });
      continue;
    }
    add(f.tipo === 'boa_pratica' ? 'aviso' : f.tipo, f.mensagem.replace(/ de Circuito (F\d+)/g, ' (fio $1)'), { pontoId: f.pontoId });
  }

  terraENeutro(estado, fase, regras, add, { fechado, fiosEm, terraJaDito });

  // ---------- cores pela funcao real do borne ----------
  const cores = regras.cores;
  // Rodada 17: no bifasico o polo 2 do disjuntor e o "N/F" do chuveiro podem levar a F2 (vale o que chega no borne).
  const biCor = fornecimentoDe(estado) === 'bi127';
  const cxCor = biCor ? conexoesLivre(estado, fase, regras, { chavesFechadas: true }) : null;
  // Rodada 27: o bipolar pode cortar o neutro junto com a fase: no polo do neutro, a cor certa e a do neutro.
  const ehBipolar = (borne) => borne.startsWith('mod:') && teclasDe(m.caixas[borne.split(':')[1]]?.modulo).some((q) => q.tipo.startsWith('bipolar'));
  let cxBip = null;
  const papelDoBorne = (borne) => {
    const p0 = papelDoBorne0(borne);
    if (ehBipolar(borne) && (cxBip ??= cxCor ?? conexoesLivre(estado, fase, regras, { chavesFechadas: true })).fixo(borne) === 'REDE:N') return 'neutro';
    return p0 === 'neutro' && cxCor && !borne.startsWith('barra-') && cxCor.fixo(borne) === 'REDE:F2' ? 'fase' : p0;
  };
  const papelDoBorne0 = (borne) => {
    if (borne.startsWith('barra-neutro')) return 'neutro';
    if (borne.startsWith('barra-terra') || borne.endsWith(':pe')) return 'terra';
    // Rodada 32: nos bornes e no repartidor vale o que chega neles (podem ser de fase, neutro ou terra).
    if (blocoDoBorne(estado, borne)) return { 'REDE:F': 'fase', 'REDE:F2': 'fase', 'REDE:N': 'neutro', TERRA: 'terra' }[fechado.fixo(borne)] ?? null;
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
      const fio = (estado.livre?.fios ?? []).find((f) => `${f.id}@${onde}` === l.fio.split('#')[0]);
      if (!fio) continue;
      // Rodada 16: a cor do barramento entra na inspecao (o neutro na barra verde, o terra na azul).
      if (l.borne.startsWith('barra-terra') && funcaoDaCor(fio.cor) === 'neutro') add('fora_da_norma', `Quadro: o neutro (fio ${fio.id}, azul-claro) está na barra verde (terra) — o neutro vai na barra azul.`);
      if (l.borne.startsWith('barra-neutro') && funcaoDaCor(fio.cor) === 'terra') add('fora_da_norma', `Quadro: o terra (fio ${fio.id}, verde-amarelo) está na barra azul (neutro) — o terra vai na barra verde.`);
      const papel = papelDoBorne(l.borne);
      if (papel === 'neutro' && !cores.neutro.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) faz papel de neutro: o neutro é azul-claro.`);
      else if (papel === 'terra' && !cores.terra.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) faz papel de terra: o terra é verde-amarelo.`);
      else if (papel === 'fase' && cores.proibidasFaseRetorno.includes(fio.cor)) add('fora_da_norma', `Fio ${fio.id} (${fio.cor}) leva fase: azul-claro e verde-amarelo não podem ser fase nem retorno.`);
    }
  }

  // ---------- circuitos (o que esta em cada disjuntor) ----------
  // Rodada 33: DR onde a NBR 5410 (5.1.3.2.2) pede. Devolve { tipo, onde } ou null. Caixa de passagem nao e ponto de uso.
  const perto = (p) => [].concat(fase.box || []).some((b) => b.comodo === p.comodo && distanciaHorizontalAoBoxCm(p.posicao, b) <= (regras.areaMolhada?.distanciaMinimaBoxCm ?? 60));
  const pedeDR = (p) => {
    const c = fase.comodos.find((k) => k.id === p.comodo), L = regras.dr.locais;
    if (p.tipo === 'caixa') return null;
    if (perto(p) || L.todos.includes(c?.tipo) || (!c?.tipo && c?.areaMolhada)) return { tipo: 'choque', onde: 'área molhada (banheiro/box)' };
    const temTomadaAqui = tomadasDe(m.caixas[idCaixa(p.id)]?.modulo).length > 0;
    if (L.semLuzAlta.includes(c?.tipo) && (temTomadaAqui || p.tipo === 'chuveiro' || (p.tipo === 'luz' && p.posicao.y < L.alturaLuzCm))) return { tipo: 'fora_da_norma', onde: c.nome.toLowerCase() };
    if (L.soTomadas.includes(c?.tipo) && temTomadaAqui) return { tipo: 'fora_da_norma', onde: `${c.nome.toLowerCase()} (área externa)` };
    return null;
  };
  const bi = fornecimentoDe(estado) === 'bi127';
  const circs = circuitosLivres(estado, fase, regras);
  for (const c of circs) {
    const tensao = c.tensaoV || Number(fase.tensaoV) || 220;
    const nome = `${c.componenteId} (${c.componente.curva ?? ''}${c.componente.correnteA} A)`;
    const pts = c.pontos.map((id) => porId.get(id)).filter(Boolean);
    // Rodada 27: a tomada do conjunto interruptor + tomada pede fio de tomada, se ela e deste circuito.
    const tipos = new Set(pts.flatMap((p) => (c.tomadas[p.id] ? ['tomada'] : [p.tipo])));
    const iz = regras.capacidadeConducaoA[String(c.secaoMinMm2)];
    const minimo = tipos.has('tomada') || tipos.has('chuveiro') ? regras.secaoMinimaMm2.tug : regras.secaoMinimaMm2.iluminacao;
    if (c.secaoMinMm2 && c.secaoMinMm2 < minimo) add('fora_da_norma', `${nome}: fio de ${mm2(c.secaoMinMm2)} — ${tipos.has('tomada') || tipos.has('chuveiro') ? 'tomadas e chuveiro pedem' : 'iluminação pede'} pelo menos ${mm2(minimo)}.`, { componenteId: c.componenteId });
    if (iz && c.componente.correnteA > iz) add('aquecimento', `${nome} é maior do que o fio aguenta (${mm2(c.secaoMinMm2)} = ${iz} A): numa sobrecarga o fio esquenta antes de o disjuntor desarmar.`, { componenteId: c.componenteId });
    const ib = c.cargaW / tensao;
    if (ib > c.componente.correnteA) {
      // Rodada 28: pouco acima da nominal o bimetal nao desarma (NBR NM 60898: ate 1,13 In nunca; com 1,45 In, em ate 1 h).
      const s = tempoDesarmeS(ib, c.componente.correnteA, regras.livre.fisica);
      const carga = `${nome}: a carga prevista (${Math.round(c.cargaW)} VA = ${ib.toFixed(1).replace('.', ',')} A) passa do disjuntor`;
      if (Number.isFinite(s)) add('desarme', `${carga} — com tudo ligado, ele desarma em ${s < 90 ? `cerca de ${Math.max(1, Math.round(s))} s` : `uns ${Math.round(s / 60)} min`}.`, { componenteId: c.componenteId });
      else add('aquecimento', `${carga}, mas é pouco para ele desarmar: com tudo ligado, o circuito trabalha sobrecarregado. Divida em mais circuitos.`, { componenteId: c.componenteId });
    }
    if (tipos.has('chuveiro') && pts.length > 1) add('fora_da_norma', `${nome}: o chuveiro precisa de circuito só dele.`, { componenteId: c.componenteId });
    if ((regras.dr?.obrigatorioEmAreaMolhada ?? true) && !c.dr) {
      // A tomada do conjunto so conta se for deste circuito.
      const locais = pts.filter((p) => !tomadasDe(m.caixas[idCaixa(p.id)]?.modulo).length || c.tomadas[p.id]).map(pedeDR).filter(Boolean);
      const tipo = locais.some((k) => k.tipo === 'choque') ? 'choque' : 'fora_da_norma';
      if (locais.length) add(tipo, `${nome} tem ponto em ${[...new Set(locais.map((k) => k.onde))].join(' e em ')} sem DR — exigido pela NBR 5410.`, { componenteId: c.componenteId });
    }
  }
  // ---------- rodada 28: queda de tensao (NBR 5410 6.2.7) ----------
  const pct = (v) => `${v.toFixed(1).replace('.', ',')} %`;
  for (const q of quedasDosCircuitos(estado, fase, regras, circs)) {
    const c = circs.find((k) => k.componenteId === q.componenteId);
    const onde = `o ponto ${q.pontoId}`;
    const nome = `${c.componenteId} (${c.componente.curva ?? ''}${c.componente.correnteA} A)`;
    const max = regras.quedaTensaoMaximaPercent, total = regras.quedaTensaoTotalPercent;
    const chega = `com ${q.correnteA.toFixed(1).replace('.', ',')} A chegam ${Math.round(q.tensaoV)} V dos ${Math.round(q.nominalV)} V`;
    if (q.quedaPct > max) {
      add('fora_da_norma', `${nome}: queda de tensão de ${pct(q.quedaPct)} do quadro até ${onde} (máximo ${max} %): ${chega}. ${q.secaoIdealMm2 > c.secaoMinMm2 ? `Use fio de ${mm2(q.secaoIdealMm2)} ou encurte o caminho.` : 'Encurte o caminho ou divida a carga.'}`, { componenteId: c.componenteId, pontoId: q.pontoId });
    } else if (total && q.totalPct > total) {
      add('fora_da_norma', `${nome}: queda de tensão de ${pct(q.totalPct)} do padrão até ${onde} (máximo ${total} %): ${chega}. Engrosse o cabo de entrada ou o fio do circuito.`, { componenteId: c.componenteId, pontoId: q.pontoId });
    }
  }
  // ---------- rodada 17: 127/220 V (bifasico) ----------
  if (bi) {
    const nomeF = (f) => (f === 'REDE:F2' ? 'F2' : 'F1');
    const porFase = { 'REDE:F': 0, 'REDE:F2': 0 };
    for (const c of circs) {
      const nome = `${c.componenteId} (${c.componente.curva ?? ''}${c.componente.correnteA} A)`;
      // Circuito 220 V (carga entre F1 e F2) com disjuntor que so corta uma fase.
      if (c.pontosFF.length && (c.componente.tipo === 'disjuntor' && c.componente.polos === 1 || c.fases.length < 2)) {
        add('fora_da_norma', `${nome}: circuito 220 V (F1 + F2) protegido só numa fase — use disjuntor 2P, que corta as duas fases juntas.`, { componenteId: c.componenteId });
      }
      for (const id of c.pontos) {
        const mod = m.caixas[idCaixa(id)]?.modulo;
        if (mod?.tipo !== 'chuveiro') continue;
        const ff = c.pontosFF.includes(id);
        const t220 = dadosChuveiro(mod, regras).tensaoV === 220;
        // Chuveiro 220 V em F1 + F2: o neutro nao precisa ir ate ele.
        const neutro = (estado.livre?.fios ?? []).find((f) => !f.rabicho && funcaoDaCor(f.cor) === 'neutro' && (f.de === idCaixa(id) || f.ate === idCaixa(id)));
        if (t220 && ff && neutro) add('aviso', `Chuveiro ${id} 220 V: ele liga em F1 + F2 — o neutro (fio ${neutro.id}) não precisa ir até ele.`, { pontoId: id });
        if (t220 && !ff && c.fases.length) add('aviso', `Chuveiro ${id} 220 V ligado em fase + neutro (127 V): fica morno — ligue em F1 + F2 com disjuntor 2P.`, { pontoId: id });
        if (!t220 && ff) add('desarme', `Chuveiro ${id} 127 V ligado entre duas fases (220 V): queima — ligue em fase + neutro.`, { pontoId: id });
      }
      // Carga por fase (boa pratica: equilibrar). Circuito F-F divide a carga entre as duas.
      if (c.pontosFF.length && c.fases.length >= 1) {
        porFase['REDE:F'] += c.cargaW / 2;
        porFase['REDE:F2'] += c.cargaW / 2;
      } else if (c.fases.length === 1) porFase[c.fases[0]] += c.cargaW;
    }
    const [a, b] = [porFase['REDE:F'], porFase['REDE:F2']];
    const lim = regras.livre.fornecimento?.desequilibrioFrac ?? 0.3;
    if (Math.max(a, b) > 0 && Math.abs(a - b) / Math.max(a, b) > lim) {
      const menor = a < b ? 'REDE:F' : 'REDE:F2';
      add('aviso', `Fases desequilibradas: F1 ${Math.round(a)} W × F2 ${Math.round(b)} W (${Math.round((Math.abs(a - b) / Math.max(a, b)) * 100)} % de diferença) — passe circuitos para a ${nomeF(menor)} (boa prática: equilibrar as fases).`);
    }
  }
  // ---------- rodada 34: 127 V monofasico: na casa nao ha 220 V ----------
  if (fornecimentoDe(estado) === 'mono127') {
    const so127 = 'esta casa só tem 127 V. Use um de 127 V ou peça o fornecimento 127/220 V.';
    for (const p of pontos) {
      const mod = m.caixas[idCaixa(p.id)]?.modulo;
      if (!mod || !fiosEm.has(idCaixa(p.id))) continue;
      if (mod.tipo === 'chuveiro' && dadosChuveiro(mod, regras).tensaoV === 220) add('aviso', `Chuveiro ${p.id} 220 V: fica morno, porque ${so127}`, { pontoId: p.id });
      if ((mod.tipo === 'bocal' || mod.tipo === 'plafon') && Number(mod.tensaoV) === 220) add('aviso', `Luz ${p.id} com lâmpada de 220 V: acende fraca, porque ${so127}`, { pontoId: p.id });
      for (const { chave } of aparelhosDoPonto(estado, p.id, mod, regras)) {
        const ap = aparelhoDaTomada(estado, chave, regras);
        if (ap?.tensaoV === 220) add('aviso', `${ap.nome} na tomada ${p.id}: não funciona direito, porque ${so127}`, { pontoId: p.id });
      }
    }
  }
  // Rodada 16: aparelho de plugue 20 A so em tomada de 20 A (save antigo); os de potencia alta, em circuito proprio.
  // Rodada 23: vale para as duas da tomada dupla e o que esta no benjamim; benjamim/extensao fixo vira aviso.
  for (const c of circs) {
    for (const id of c.pontos) {
      const mod = m.caixas[idCaixa(id)]?.modulo;
      for (const { chave } of aparelhosDoPonto(estado, id, mod, regras)) {
        if (!c.tomadas[id]?.includes(tomadaDaChave(chave))) continue; // essa tomada do conjunto e de outro circuito
        const def = (regras.livre.aparelhos?.lista ?? []).find((a) => a.id === estado.livre.energia.aparelhos[chave]);
        if (!def) continue;
        if (def.plugue === 20 && correnteDaTomada(mod, regras, chave) !== 20) add('fora_da_norma', `Tomada ${id}: ${def.nome.toLowerCase()} (${def.potenciaW} W) pede tomada de 20 A — use a tomada 20 A.`, { pontoId: id });
        if (def.pedeTomada20 && c.pontos.filter((k) => porId.get(k)?.tipo !== 'caixa').length > 1) add('aviso', `${def.nome} na tomada ${id}: o ideal é um circuito só dele (TUE), com disjuntor próprio no ${c.componenteId}.`, { pontoId: id });
      }
      for (const t of tomadasDoModulo(id, mod)) {
        if (!c.tomadas[id]?.includes(t.chave)) continue;
        const ad = adaptadorDe(regras, estado.livre?.energia?.aparelhos?.[t.chave]);
        if (ad) add('aviso', `${ad.nome} na tomada ${id}: serve para uso rápido e soma até ${ad.correnteMaxA} A. Para uso fixo, faça mais tomadas.`, { pontoId: id });
      }
    }
  }
  neutroDividido(estado, circs, add);
  const luzes = diagnosticoDasLuzes(estado, fase, regras);
  for (const l of luzes) add(l.tipo, l.texto, { pontoId: l.pontoIds[0], ...(l.componenteId ? { componenteId: l.componenteId } : {}) });
  const luzJaDita = new Set(luzes.filter((l) => l.tipo === 'luz').flatMap((l) => l.pontoIds));
  const soltos = new Set(circs.flatMap((c) => c.soltosEm));
  const comProtecao = new Set(circs.flatMap((c) => c.pontos));
  for (const p of pontos) {
    if (p.tipo === 'caixa' || !fiosEm.has(idCaixa(p.id))) continue;
    if (comProtecao.has(p.id) || p.tipo === 'interruptor' || luzJaDita.has(p.id)) continue;
    add('incompleto', `${NOME_PONTO[p.tipo] ?? 'Ponto'} ${p.id}: ${soltos.has(idCaixa(p.id)) ? 'o fio do disjuntor chega na caixa, mas está solto. Ligue no borne L.' : 'não chega fio de nenhum disjuntor.'}`, { pontoId: p.id });
  }

  // ---------- casa do zero: quadro, cabo de entrada, terra da haste e geral ----------
  const fiosL = estado.livre?.fios ?? [];
  const doPadrao = fiosL.filter((f) => f.de === 'padrao' || f.ate === 'padrao');
  if (!estado.livre?.quadro) add('incompleto', 'Falta o quadro de distribuição: Material → Quadro e proteção, e embuta numa parede.');
  else {
    if (!doPadrao.length) add('incompleto', 'Falta o cabo de entrada: passe um conduíte do padrão de entrada até o quadro e os fios (fase, neutro e terra).');
    else if (!doPadrao.some((f) => funcaoDaCor(f.cor) === 'terra')) add('fora_da_norma', 'Sem terra: leve um fio verde-amarelo da haste (padrão de entrada) até o barramento de terra do quadro.');
    if (m.quadro.trilho.length && !geralDoQuadro(estado)) add('aviso', 'Sem disjuntor geral: ponha um disjuntor 2P no trilho e ligue o cabo de entrada nele.');
    quadroManual(estado, fase, regras, add);
  }

  // ---------- acabamento: identificacao dos circuitos no quadro (NBR 5410; rodada 11). Nao trava. ----------
  const comSaida = new Set(m.quadro.ligacoes.filter((l) => /^dj:[^:]+:out/.test(l.borne)).map((l) => l.borne.split(':')[1]));
  for (const t of m.quadro.trilho) {
    const c = t.componente;
    if ((c.tipo === 'disjuntor' || c.tipo === 'idr') && comSaida.has(c.id) && !m.quadro.etiquetas?.[c.id]) {
      add('acabamento', `Quadro: o disjuntor ${c.id} ficou sem etiqueta. A NBR 5410 pede os circuitos identificados no quadro (ferramenta Etiqueta).`, { componenteId: c.id });
    }
  }

  // ---------- rodada 19: fios organizados no quadro (so dica de boa pratica; nada trava) ----------
  if (estado.livre?.quadro && m.quadro.ligacoes.length >= 2) {
    const can = !!m.quadro.canaleta, pent = !!m.quadro.penteado;
    if (!can && !pent) add('acabamento', 'Quadro: organize os fios (boa prática) — leve cada fio reto do borne até uma canaleta lateral e penteie o chicote ("Pentear fios" no close; a Canaleta para quadro fica no Material). Fica mais fácil de achar e mexer no circuito.');
    else if (!pent) add('acabamento', 'Quadro: a canaleta está instalada, mas os fios estão soltos — toque em "Pentear fios" no close para correr os fios por ela.');
    else if (!can) add('acabamento', 'Quadro: fios penteados ✓ — uma Canaleta para quadro (Material) protege o chicote e fecha o acabamento.');
  }

  // ---------- conduites: curvas entre caixas (NBR 5410: no maximo 3 de 90 graus ou equivalente) ----------
  for (const el of estado.instalacao.eletrodutos) {
    const c = curvasDoEletroduto(el);
    if (c.excede) add('fora_da_norma', `Conduíte ${el.id}: ${c.curvas} curvas (${c.graus}°) entre caixas — a NBR 5410 pede no máximo ${TRACADO.curvasMaxEntreCaixas} de 90°. Ponha uma caixa de passagem no meio.`);
  }

  // ---------- emendas (rodada 12): so dentro de caixa (por construcao), caixa cheia, torcida sem fita ----------
  const T = regras.montagem.emendas.torcida;
  const { idealMinMm, folgaMm } = regras.montagem.decape;
  for (const [cx, c] of [...Object.entries(m.caixas), ...(m.quadro.emendas?.length ? [[QUADRO, m.quadro]] : [])]) {
    // Rodada 32: conector dentro do quadro: as mesmas regras (o quadro nao tem "caixa cheia").
    const p = cx === QUADRO ? {} : porId.get(cx.slice(3));
    if (!p) continue;
    const lugar = cx === QUADRO ? 'Quadro' : `${NOME_PONTO[p.tipo] ?? 'Caixa'} ${p.id}`;
    const oc = cx === QUADRO ? {} : ocupacaoCaixa(estado, fase, cx, regras);
    if (oc.cheia) add('aviso', `${lugar}: caixa cheia (${oc.pontas} pontas de fio${oc.conectores ? ` + ${oc.conectores} de conector` : ''}${c.modulo ? ' + módulo' : ''} = ${oc.usado}; a caixa ${(estado.instalacao.caixas || []).find((k) => k.id === cx)?.tipo ?? ''} comporta ${oc.limite}). Fios apertados esquentam: use uma caixa maior ou de passagem.`, { pontoId: p.id });
    // Rodada 21: emendas puxadas para fora (bancada) — so aviso; "Guardar na caixa" no close empurra tudo de volta.
    if (cx !== QUADRO && (c.emendas ?? []).length && bancadaAtiva(c, { emendas: c.emendas.length, pontas: oc.pontas })) add('aviso', `${lugar}: emendas fora da caixa — toque em "Guardar na caixa" no close para empurrar as emendas e os fios de volta (as ligações ficam).`, { pontoId: p.id });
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
  const inst = { ...estado.instalacao, pontos: estado.instalacao.pontos.map((p) => (p.tipo === 'interruptor' && tomadasDe(m.caixas[idCaixa(p.id)]?.modulo).length ? { ...p, comTomada: true } : p)) };
  // Rodada 33: no Livre a luz nao tem VA de projeto (dava "previsto 0 VA" em toda a casa). E o minimo da 9.5.2.1.2 serve para
  // dimensionar o circuito, nao para a potencia da lampada: aqui vale so ter o ponto de luz.
  for (const a of avisosNormaComodos(inst, { ...fase, pedido: [] }, regras)) if (a.regra !== 'minimo_luz_potencia') add('aviso', a.mensagem, { comodo: a.comodo });

  return r.sort((a, b) => GRAVIDADE[a.tipo] - GRAVIDADE[b.tipo]);
}

/** A carga da caixa (luz, chuveiro ou alguma tomada do modulo) esta entre F1 e F2? cx = conexoes com tudo fechado. */
function entreDuasFases(cx, caixa, mod, pontoId) {
  const tomadas = tomadasDoModulo(pontoId, mod);
  return (tomadas.length ? tomadas : [{ F: 'F', N: 'N' }]).some((k) => {
    const a = cx.fixo(`mod:${caixa}:${k.F}`), b = cx.fixo(`mod:${caixa}:${k.N}`);
    return !!a && !!b && a !== b && a.startsWith('REDE:F') && b.startsWith('REDE:F');
  });
}

/** Rodada 33: um neutro servindo a dois circuitos (NBR 5410 6.2.6.2: cada circuito tem o seu). */
function neutroDividido(estado, circs, add) {
  const cor = new Map((estado.livre?.fios ?? []).map((f) => [f.id, funcaoDaCor(f.cor)]));
  circs.forEach((a, i) => {
    for (const b of circs.slice(i + 1)) {
      const comuns = a.fios.filter((id) => b.fios.includes(id));
      if (comuns.some((id) => cor.get(id) === 'fase')) continue; // saidas juntas: derivacoesDoQuadro ja diz
      const n = comuns.find((id) => cor.get(id) === 'neutro');
      if (n) add('fora_da_norma', `O mesmo neutro (fio ${n}) serve ao ${a.componenteId} e ao ${b.componenteId}. A NBR 5410 pede um neutro para cada circuito: dividido, ele soma as duas correntes e pode desarmar o DR.`, { componenteId: a.componenteId });
    }
  });
}

/** Um borne com fase onde a fase nao tem por onde voltar (nem neutro, nem terra, nem outra fase): sem curto, sem desarme. */
function semRetorno(cx, borne) {
  const fases = ['REDE:F', 'REDE:F2'].filter((f) => cx.mesmo(borne, f));
  return fases.length === 1 && !cx.mesmo(borne, 'REDE:N') && !cx.mesmo(borne, 'TERRA');
}

/**
 * Rodada 28: tomada e chuveiro sem terra, e ponto com o neutro solto no caminho (no quadro ou numa caixa). A barra sem
 * alimentacao e o cabo da haste que falta ja tem os avisos deles.
 */
function terraENeutro(estado, fase, regras, add, { fechado: cx, fiosEm, terraJaDito }) {
  if (!estado.livre?.quadro) return;
  const m = montagemDe(estado);
  const fios = estado.livre.fios;
  const ehFase = (n) => !!n && n.startsWith('REDE:F');
  const naBarra = (borne, tipo) => (m.quadro.barramentos ?? []).some((b) => b.tipo === tipo && cx.mesmo(borne, bornesDoBarramento(b)[0].id));
  const nomeDe = (onde) => {
    if (onde === QUADRO) return 'no quadro';
    const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === onde);
    return p ? `na caixa ${p.id}` : 'no padrão';
  };
  /** A ponta sem contato que interrompe o caminho a partir do borne: { fio, texto: 'O fio F5 está solto no quadro' } ou null. */
  const solto = (borne) => {
    for (const f of fios) {
      if (f.rabicho) continue;
      const onde = [f.de, f.ate].find((k) => `mod:${k}` !== borne.split(':').slice(0, 2).join(':') && cx.mesmo(borne, `ponta:${f.id}@${k}`));
      if (onde) return { fio: f, texto: `O fio ${f.id} está solto ${nomeDe(onde)}` };
    }
    return null;
  };
  const nos = resolverLivre(estado, fase, regras).nos;
  for (const p of estado.instalacao.pontos) {
    const caixa = idCaixa(p.id);
    const mod = m.caixas[caixa]?.modulo;
    if (!mod || !fiosEm.has(caixa)) continue;
    const tomadas = tomadasDoModulo(p.id, mod);
    const pecas = tomadas.length ? tomadas : mod.tipo === 'chuveiro' ? [{ F: 'F', N: 'N', PE: 'PE' }] : ['bocal', 'plafon', 'campainha'].includes(mod.tipo) ? [{ F: 'F', N: 'N' }] : [];
    const nome = `${mod.tipo === 'chuveiro' ? 'Chuveiro' : tomadas.length ? 'Tomada' : mod.tipo === 'campainha' ? 'Campainha' : 'Luz'} ${p.id}`;
    const b = (n) => `mod:${caixa}:${n}`;
    const vivas = pecas.filter((k) => ehFase(cx.fixo(b(k.F))) || ehFase(cx.fixo(b(k.N))));
    const semPE = vivas.find((k) => k.PE && !cx.fixo(b(k.PE)) && !naBarra(b(k.PE), 'terra'));
    if (semPE && !terraJaDito.has(p.id)) {
      const s = solto(b(semPE.PE));
      add('fora_da_norma', `${nome}: sem terra. ${s ? `${s.texto}: ligue-o na barra de terra.` : 'Leve um fio verde-amarelo do borne PE até a barra de terra do quadro.'} Sem ele, um defeito no aparelho deixa a carcaça energizada e nenhum disjuntor desarma.`, { pontoId: p.id });
    }
    const semN = vivas.find((k) => ehFase(cx.fixo(b(k.F))) && !cx.fixo(b(k.N)) && !naBarra(b(k.N), 'neutro'));
    if (semN) {
      const s = solto(b(semN.N));
      const v = Math.abs(nos[b(semN.N)] ?? 0);
      // No 220 V bifasico o fio que falta pode ser a segunda fase (cor de fase), nao o neutro.
      const oQue = s && funcaoDaCor(s.fio.cor) !== 'neutro' ? 'segundo fio solto' : 'neutro solto';
      const conserto = s ? `${s.texto}: ligue-o ${oQue === 'neutro solto' ? 'na barra de neutro (ou na saída N do DR)' : 'na saída do disjuntor (segunda fase)'}.` : 'Leve o neutro até o borne N.';
      if (v >= regras.livre.limiteChoqueV) add('choque', `${nome}: ${oQue}. Nada funciona, mas o borne N está com ${Math.round(v)} V, que vêm pelo aparelho ligado: dá choque. ${conserto}`, { pontoId: p.id });
      else add('incompleto', `${nome}: ${oQue} — o circuito não fecha. ${conserto}`, { pontoId: p.id });
    }
  }
}

/**
 * Rodada 16: o quadro e todo manual. Borne sem aperto, mais de 2 fios num borne (o pino do pente conta), geral sem
 * neutro, barramento e pente sem alimentacao, neutro de circuito com DR fora do DR e pontas soltas no padrao.
 */
function quadroManual(estado, fase, regras, add) {
  const m = montagemDe(estado);
  const q = m.quadro;
  const pente = bornesSobPente(estado);
  const fios = estado.livre?.fios ?? [];
  const nomeFio = (pontaId) => {
    const f = fios.find((k) => k.id === String(pontaId).split('@')[0]);
    return f ? `${f.rabicho ? 'rabicho' : 'fio'} ${f.id}` : String(pontaId).split('@')[0];
  };
  const lugares = [[QUADRO, q, 'Quadro'], ...(m.caixas[PADRAO_LUGAR] ? [[PADRAO_LUGAR, m.caixas[PADRAO_LUGAR], 'Padrão']] : [])];
  for (const [, local, nome] of lugares) {
    const porBorne = new Map();
    for (const l of local.ligacoes) porBorne.set(l.borne, [...(porBorne.get(l.borne) ?? []), l]);
    for (const [borne, ligs] of porBorne) {
      const total = ligs.length + (pente.has(borne) ? 1 : 0);
      if (total > MAX_FIOS_POR_BORNE) add('aquecimento', `${nome}: ${total} condutores no mesmo borne (${borne}${pente.has(borne) ? ', com o pente' : ''}) — o máximo é ${MAX_FIOS_POR_BORNE}. Use um barramento ou o pente.`);
      if (emendaDoBorne(borne)) continue; // conector (rodada 32): a alavanca aberta sai em emendas
      for (const l of ligs) if (!l.apertado) add('aquecimento', `${nome}: o ${nomeFio(l.fio)} está no borne sem aperto (${borne}) — aperte com a chave de fenda, senão faz mau contato.`);
    }
  }
  // Padrao: ponta do cabo de entrada solta (nada liga sozinho pela cor).
  const noPadrao = new Set((m.caixas[PADRAO_LUGAR]?.ligacoes ?? []).map((l) => l.fio));
  for (const f of fios) if (!f.rabicho && (f.de === PADRAO_LUGAR || f.ate === PADRAO_LUGAR) && !noPadrao.has(`${f.id}@${PADRAO_LUGAR}`)) add('incompleto', `Padrão: a ponta do fio ${f.id} está solta — no close do padrão ligue ${fornecimentoDe(estado) === 'bi127' ? 'as fases no F1 e no F2' : 'a fase no F'}, o neutro no N e o terra no ⏚ (haste).`);
  // Geral sem neutro.
  const geral = geralDoQuadro(estado);
  const nLig = (b) => q.ligacoes.filter((l) => l.borne === b).length + (pente.has(b) ? 1 : 0);
  // Rodada 17: no bifasico o geral 2P corta F1 e F2 (o neutro vai direto para a barra de neutro).
  const biQ = fornecimentoDe(estado) === 'bi127';
  if (geral && !nLig(`dj:${geral}:in:2`)) add('incompleto', biQ ? `Quadro: o geral ${geral} está sem a F2 na entrada (polo 2): ligue a segunda fase do cabo de entrada nele.` : `Quadro: o geral ${geral} está sem o neutro na entrada (polo 2): ligue o neutro do cabo de entrada nele.`);
  // Rodada 22: no bifasico a F2 sem circuito e reserva (casa pequena / tutorial do banheiro): aviso, nao pendencia.
  else if (geral && !nLig(`dj:${geral}:out:2`)) add(biQ ? 'aviso' : 'incompleto', biQ ? `Quadro: nada sai do polo 2 (F2) do geral ${geral} — a F2 fica de reserva; leve-a ao pente bifásico ou a um disjuntor quando tiver mais circuitos (equilibrar as fases).` : `Quadro: nada sai do polo 2 (neutro) do geral ${geral} — leve um rabicho azul-claro dele até a barra de neutro.`);
  // Barramento e pente sem alimentacao (sem caminho ate o padrao, contando as chaves como fechadas).
  const cx = conexoesLivre(estado, fase, regras, { chavesFechadas: true });
  for (const b of q.barramentos ?? []) {
    if (!cx.fixo(bornesDoBarramento(b)[0].id)) add('incompleto', `Quadro: barramento ${b.id} (${b.tipo === 'neutro' ? 'neutro, azul' : 'terra, verde'}) sem alimentação — ${b.tipo === 'neutro' ? 'ligue nele o neutro que sai do geral' : 'ligue nele o fio verde-amarelo da haste'}.`);
  }
  for (const p of q.pentes ?? []) {
    const nos = [...pente].filter(([, v]) => v.penteId === p.id).map(([borne]) => borne);
    if (!nos.length) add('aviso', `Quadro: o pente ${p.id} não está encaixado em nenhum disjuntor.`);
    else if (!nos.some((n) => cx.fixo(n))) add('incompleto', `Quadro: pente ${p.id} sem alimentação — ligue um rabicho da saída do geral (ou do DR) num dos bornes dele.`);
  }
  // Rodada 26: a distribuicao da fase do geral para os outros disjuntores (alimentacao.js).
  const al = alimentacaoDoQuadro(estado, fase, regras);
  for (const p of al.pentesNos2Polos) {
    add('desarme', p.geral
      ? `Quadro: o pente ${p.penteId} encaixou também no geral ${p.componenteId} e juntou os dois polos dele (${biQ ? 'F1 com F2' : 'fase com neutro'}): dá curto. Comece o pente no disjuntor seguinte e alimente-o com um rabicho da saída do ${p.componenteId}.`
      : `Quadro: o pente monofásico ${p.penteId} juntou os dois polos do ${p.componenteId}: dá curto ou deixa o circuito sem tensão. ${biQ ? 'Use o pente bifásico.' : `Deixe o ${p.componenteId} fora do pente.`}`, { componenteId: p.componenteId });
  }
  if (al.antesDoGeral.length) {
    const n = al.antesDoGeral.length > 1;
    add('choque', `Quadro: ${listaDe(al.antesDoGeral)} ${n ? 'recebem' : 'recebe'} a fase sem passar pelo geral ${al.geral} — com o geral desligado ${n ? 'eles continuam energizados' : 'ele continua energizado'}. Tire a fase da saída (embaixo) do ${al.geral}, não da entrada.`, { componenteId: al.antesDoGeral[0] });
  }
  if (al.semFase.length) {
    const n = al.semFase.length > 1;
    const emUso = al.semFase.some((id) => q.ligacoes.some((l) => l.borne.startsWith(`dj:${id}:out`)));
    add(emUso ? 'incompleto' : 'aviso', `Quadro: ${listaDe(al.semFase)} sem fase na entrada — leve um rabicho (jumper) da saída do geral${n ? ` ao ${al.semFase[0]} e siga de uma entrada à outra, ou encaixe um pente (barramento de fase) por cima delas` : ' (ou de um disjuntor vizinho já alimentado, pela entrada)'}.`, { componenteId: al.semFase[0] });
  }
  for (const f of al.finos) {
    add('aquecimento', `Quadro: o rabicho ${f.fioId} (${mm2(f.secaoMm2)} = ${String(f.izA).replace('.', ',')} A) leva ${f.papel === 'fase' ? 'a fase' : 'o neutro'} de ${listaDe(f.disjuntores)} (${f.somaA} A somados) e só o geral de ${f.geralA} A o protege: pode esquentar sem nada desarmar. ${f.secaoIdealMm2 ? `Use ${mm2(f.secaoIdealMm2)} ou mais.` : 'Nenhuma bitola do jogo aguenta: use um geral menor ou divida em dois rabichos.'}`);
  }
  derivacoesDoQuadro(estado, fase, regras, add, { cx, nomeFio });
  // Neutro de circuito com DR ligado fora do DR (o DR desarma assim que a carga liga).
  const drs = drsDosComponentes(estado, fase, regras);
  const cz = conexoesLivre(estado, fase, regras);
  for (const c of circuitosLivres(estado, fase, regras)) {
    const dr = drs.get(c.componenteId);
    if (!dr) {
      // Rodada 33: o contrario tambem derruba o DR: a fase vem do geral, mas o neutro foi para a barra que sai do DR.
      for (const id of c.fios) {
        const f = fios.find((k) => k.id === id);
        const l = f && !f.rabicho && funcaoDaCor(f.cor) === 'neutro' && q.ligacoes.find((k) => k.fio === `${f.id}@${QUADRO}`);
        const alheio = l && q.trilho.map((t) => t.componente).find((k) => (k.tipo === 'dr' || k.tipo === 'idr') && k.id !== c.componenteId && cz.mesmo(l.borne, `dj:${k.id}:out:2`));
        if (alheio) add('desarme', `Quadro: o neutro do circuito do ${c.componenteId} (fio ${f.id}) está na barra que sai do ${alheio.tipo === 'idr' ? 'DDR' : 'DR'} ${alheio.id}, mas a fase dele não passa pelo ${alheio.id}. O DR desarma quando a carga liga. Passe esse neutro para a barra que vem do geral, ou alimente o ${c.componenteId} pelo ${alheio.id}.`, { componenteId: c.componenteId });
      }
      continue;
    }
    const saidaN = `dj:${dr.id}:out:2`;
    for (const id of c.fios) {
      const f = fios.find((k) => k.id === id);
      if (!f || f.rabicho || funcaoDaCor(f.cor) !== 'neutro' || (f.de !== QUADRO && f.ate !== QUADRO)) continue;
      const l = q.ligacoes.find((k) => k.fio === `${f.id}@${QUADRO}`);
      if (l && !cz.mesmo(l.borne, saidaN)) add('desarme', `Quadro: o neutro do circuito do ${c.componenteId} (fio ${f.id}) não volta pelo ${dr.tipo === 'idr' ? 'DDR' : 'DR'} ${dr.id} — ligue-o na saída N do ${dr.id} (ou na barra de neutro que sai dele). Assim o DR desarma.`, { componenteId: c.componenteId });
    }
  }
}

/**
 * Rodada 32: derivacoes dentro do quadro (bornes, repartidor e conectores): circuitos juntados, bitola que o ponto nao
 * prende e derivacao sem alimentacao. `cx` = conexoes com tudo fechado.
 */
function derivacoesDoQuadro(estado, fase, regras, add, { cx, nomeFio }) {
  const q = montagemDe(estado).quadro;
  const D = regras.livre.derivacao;
  const fios = estado.livre?.fios ?? [];
  // Saidas de dois disjuntores no mesmo ponto eletrico: um continua alimentando o circuito do outro (ou da curto entre fases).
  const direto = conexoesLivre(estado, fase, regras);
  const saidas = q.trilho.filter((t) => t.componente.tipo === 'disjuntor' || t.componente.tipo === 'idr')
    .flatMap(({ componente: c }) => (c.tipo === 'disjuntor' && c.polos === 1 ? [`dj:${c.id}:out`] : [`dj:${c.id}:out:1`, ...(c.tipo === 'disjuntor' ? [`dj:${c.id}:out:2`] : [])]).map((borne) => ({ id: c.id, borne })))
    .filter((s) => q.ligacoes.some((l) => l.borne === s.borne));
  const ditos = new Set();
  saidas.forEach((a, i) => {
    for (const b of saidas.slice(i + 1)) {
      const par = `${a.id}|${b.id}`;
      if (a.id === b.id || ditos.has(par) || !direto.mesmo(a.borne, b.borne)) continue;
      ditos.add(par);
      const fa = cx.fixo(a.borne.replace(':out', ':in')), fb = cx.fixo(b.borne.replace(':out', ':in'));
      add('choque', `Quadro: as saídas do ${a.id} e do ${b.id} estão juntas na mesma derivação${fa && fb && fa !== fb ? ', e em fases diferentes: dá curto' : ''}. Desligar um não corta o circuito, porque o outro continua alimentando. Use uma derivação para cada circuito.`, { componenteId: a.id });
    }
  });
  const dentro = (s, [min, max]) => s >= min && s <= max;
  const faixa = ([min, max]) => `de ${mm2(min)} a ${mm2(max)}`;
  for (const { componente: c } of q.trilho) {
    if (!ehBloco(c)) continue;
    const ligs = q.ligacoes.filter((l) => l.borne.startsWith(`dj:${c.id}:`));
    const nome = `${c.tipo === 'bornes' ? 'os bornes' : 'o repartidor'} ${c.id}`;
    for (const l of ligs) {
      const f = fios.find((k) => k.id === String(l.fio).split('@')[0]);
      const lim = c.tipo === 'bornes' ? D.borneMm2 : l.borne.endsWith(':e') ? D.repartidorEntradaMm2 : D.repartidorSaidaMm2;
      if (!f || dentro(f.secaoMm2, lim)) continue;
      const fino = f.secaoMm2 < lim[0];
      add(fino ? 'aquecimento' : 'fora_da_norma', `Quadro: o ${nomeFio(l.fio)} (${mm2(f.secaoMm2)}) ${fino ? 'é fino demais para' : 'não entra n'}${fino ? ` ${nome}: o parafuso não prende e o contato esquenta` : nome}. Esse ponto aceita ${faixa(lim)}.${fino ? ' Para fio fino, use bornes com ponte.' : ''}`, { componenteId: c.id });
    }
    if (ligs.length && !pontosDoBloco(c).some((k) => cx.fixo(`dj:${c.id}:${k.nome}`))) add('incompleto', `Quadro: ${nome} não ${c.tipo === 'bornes' ? 'recebem' : 'recebe'} alimentação. Leve um rabicho da saída do disjuntor até um dos pontos.`, { componenteId: c.id });
  }
}

// ---------- rodada 33: o que a tela mostra ----------
/** Quantos itens sao para corrigir (sem avisos, acabamento e o que so esta desligado). */
export const paraCorrigir = (itens) => itens.filter((i) => CORRIGIR.has(i.tipo));

const NOME_CURTO = { luz: 'luz', caixa: 'caixa' };
/**
 * Troca os ids internos pelos nomes que o jogador deu: "Interruptor interruptor-49" vira "Interruptor 49 C2 C4" (a etiqueta
 * da caixa ou, sem ela, so o numero) e "Q3" vira "Q3 LUZ". Cada item ganha `onde`: o comodo do ponto, ou null.
 */
export function rotularInspecao(itens, estado, fase) {
  const pontos = estado.instalacao.pontos;
  const porId = new Map(pontos.map((p) => [p.id, p]));
  const numero = (id) => etiquetaDe(estado, { tipo: 'caixa', id: idCaixa(id) }) || String(id).replace(/^.*-(?=\d+$)/, '');
  const comodo = (id) => fase.comodos?.find((c) => c.id === id)?.nome ?? null;
  const tipos = [...new Set([...Object.values(NOME_PONTO), 'Luz', 'Caixa', 'Ponto', 'Paralelo', 'Intermediário'])].sort((a, b) => b.length - a.length).join('|');
  const ids = [...porId.keys()].sort((a, b) => b.length - a.length).map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = ids && new RegExp(`(?:(${tipos}) )?"?(${ids})"?(?![\\w-])`, 'gi');
  const componentes = new Map((montagemDe(estado).quadro.trilho ?? []).map((t) => [t.componente.id, etiquetaDe(estado, { tipo: 'componente', id: t.componente.id })]));
  const nomear = (texto) => {
    const t = re ? texto.replace(re, (_, nome, id) => {
      const p = porId.get(id) ?? porId.get(id.toLowerCase());
      const n = (nome ?? NOME_CURTO[p.tipo] ?? NOME_PONTO[p.tipo]?.toLowerCase() ?? 'ponto').replace(/^Ponto de luz$/, 'Luz').replace(/^ponto de luz$/, 'luz');
      return `${n} ${numero(p.id)}`;
    }) : texto;
    return t.replace(/\bQ\d+\b/g, (q) => (componentes.get(q) ? `${q} ${componentes.get(q)}` : q));
  };
  return itens.map((i) => ({ ...i, texto: nomear(i.texto), onde: i.pontoId ? comodo(porId.get(i.pontoId)?.comodo) : null }));
}
