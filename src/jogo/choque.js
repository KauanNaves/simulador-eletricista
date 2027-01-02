// Levar choque no modo Livre (rodada 35): o corpo entra na rede como uma resistencia entre o ponto tocado e a terra.
// PURO: a rede (rede.js) decide a corrente e se o DR cai; aqui ficam onde a mao encosta, a faixa do efeito e os textos.
// Valores: regras.livre.choque (VALIDACAO.md, itens 269-276).
//
// levarChoque(estado, fase, regras, item, condicao) -> { estado, resultado }. item = o que esta na mira, no formato das
// etiquetas ({ tipo: 'caixa' | 'fio' | 'emenda' | 'componente' | 'barramento' | 'pente' | 'quadro' | 'padrao', id }).
// resultado = { nivel, condicao, ponto: { no, em } | null, tensaoV, correnteMa, drs: [{ id, tempoS }], temDr, texto }:
//   'isolado' nao ha metal ao alcance da mao · 'nada' abaixo da percepcao · 'formiga' formiga e solta ·
//   'dr' o DR desarmou · 'preso' a mao trava · 'apaga' respiracao trava, risco de parada cardiaca.
import { montagemDe, QUADRO, bornesDoQuadro, bornesDaCaixa, emendasDe, emendaDoBorne, temEspelho, ondeDoFio } from './montagem.js';
import { resolverLivre, LUGAR_PADRAO } from './livre.js';
import { resolverRede } from './rede.js';
import { noDaPonta } from './medicao.js';
import { tomadasDoModulo, aparelhoDaTomada } from './aparelhos.js';
import { danoDe } from './danos.js';
import { idCaixa } from './obra.js';

export const CONDICOES = Object.freeze(['descalco', 'molhado', 'bota']);
const CORPO = 'CORPO';
const num = (v, c = 0) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: c });
const textoMa = (i) => `${num(i, i < 10 ? 1 : 0)} mA`;

/** Resistencia do corpo (ohm), da mao ao pe, para a tensao que fica nele (tabela com interpolacao). */
export function resistenciaCorpo(tensaoV, regras, condicao = 'descalco') {
  const { corpoOhm: t, condicoes } = regras.livre.choque;
  const k = t.findIndex(([v]) => v >= tensaoV);
  let r;
  if (k === 0) r = t[0][1];
  else if (k < 0) r = t[t.length - 1][1];
  else {
    const [v1, r1] = t[k - 1], [v2, r2] = t[k];
    r = r1 + ((r2 - r1) * (tensaoV - v1)) / (v2 - v1);
  }
  return r * condicoes[condicao].fatorPele;
}

// ---------- onde a mao encosta ----------
/** Cobre a mostra numa ponta: descascada ou com a capa derretida. */
function pontaNua(estado, pontaId) {
  const p = noDaPonta(estado, pontaId);
  return p.decapeMm > 0 || danoDe(estado, String(pontaId).split('@')[0]) ? p.no : null;
}
/** Pontas dos fios que chegam no lugar ('F4@cx-p3', rabicho 'F7@cx-p3#1'). */
const pontasEm = (estado, onde) => estado.livre.fios.flatMap((f) => (f.rabicho ? (f.de === onde ? [1, 2].map((n) => `${f.id}@${onde}#${n}`) : []) : [f.de, f.ate].includes(onde) ? [`${f.id}@${onde}`] : []));
const emendaIsolada = (em, regras) => em.tipo === 'conector' || (em.fitaS || 0) >= regras.montagem.emendas.torcida.fitaMinS;
/** Nos com cobre a mostra numa emenda (so as vias com fio). */
function nosDaEmenda(estado, onde, id) {
  const m = montagemDe(estado);
  const ligacoes = (onde === QUADRO ? m.quadro : m.caixas[onde])?.ligacoes ?? [];
  return ligacoes.filter((l) => emendaDoBorne(l.borne) === id && pontaNua(estado, l.fio)).map((l) => l.borne);
}
/** Fios soltos e emendas sem fita do lugar (o conector e isolado e o fio nele tambem). */
function cobreSolto(estado, onde, regras) {
  const isoladas = new Set(emendasDe(estado, onde).filter((em) => emendaIsolada(em, regras)).map((em) => em.id));
  return pontasEm(estado, onde).map((k) => pontaNua(estado, k)).filter((no) => no && !isoladas.has(emendaDoBorne(no))).map((no) => ({ no, em: 'no fio descascado' }));
}

/** Pontos de metal ao alcance da mao: { pontos: [{ no, em }], isolado: por que nao tem nenhum }. */
export function pontosDeToque(estado, regras, item) {
  const m = montagemDe(estado);
  const so = (pontos, isolado) => ({ pontos, isolado: pontos.length ? '' : isolado });
  const noQuadro = ['quadro', 'componente', 'barramento', 'pente', 'trilho', 'cega'].includes(item?.tipo) || (item?.tipo === 'fio' && ondeDoFio(item.id) === QUADRO) || (item?.tipo === 'emenda' && String(item.id).startsWith(`${QUADRO}/`));
  if (noQuadro && m.quadro.tampa) return so([], 'A tampa do quadro está fechada: não tem nada energizado ao alcance da mão.');
  switch (item?.tipo) {
    case 'fio': {
      const onde = ondeDoFio(item.id);
      if (m.caixas[onde]?.espelho) return pontosDeToque(estado, regras, { tipo: 'caixa', id: onde });
      const no = pontaNua(estado, item.id);
      return so(no ? [{ no, em: 'no fio descascado' }] : [], 'A capa do fio isola: só dá choque no cobre à mostra.');
    }
    case 'emenda': {
      const [onde, id] = String(item.id).split('/');
      const em = emendasDe(estado, onde).find((k) => k.id === id);
      if (!em || emendaIsolada(em, regras)) return so([], em?.tipo === 'torcida' ? 'A fita isola a emenda.' : 'O conector é isolado.');
      return so(nosDaEmenda(estado, onde, id).map((no) => ({ no, em: 'na emenda sem fita' })), 'Essa emenda ainda não tem cobre à mostra.');
    }
    case 'componente': return so(bornesDoQuadro(estado).filter((b) => b.id.startsWith(`dj:${item.id}:`)).map((b) => ({ no: b.id, em: `no borne do ${item.id}` })), 'Aqui só tem plástico.');
    case 'barramento': return so([{ no: `BARRA:${item.id}`, em: `no barramento ${item.id}` }], '');
    case 'pente': return so([0, 1].map((n) => ({ no: `PENTE:${item.id}:${n}`, em: `no pente ${item.id}` })), '');
    case 'quadro': return so([
      ...bornesDoQuadro(estado).filter((b) => !b.id.startsWith('em:')).map((b) => ({ no: b.id, em: b.id.startsWith('dj:') ? `no borne do ${b.id.split(':')[1]}` : `no barramento ${b.barramentoId}` })),
      ...cobreSolto(estado, QUADRO, regras),
    ], 'O quadro está vazio.');
    case 'padrao': return so(['F', 'F2', 'N'].map((n) => ({ no: `mod:${LUGAR_PADRAO}:${n}`, em: 'no borne do padrão' })), '');
    case 'caixa': return daCaixa(estado, regras, item.id, so);
    default: return so([], 'Aqui não tem nada energizado para encostar.');
  }
}
function daCaixa(estado, regras, cx, so) {
  const c = montagemDe(estado).caixas[cx];
  const mod = c?.modulo;
  const pontoId = cx.slice(3);
  const b = (nome, em) => ({ no: `mod:${cx}:${nome}`, em });
  if (!mod) return so(cobreSolto(estado, cx, regras), 'Nada com cobre à mostra nesta caixa.');
  // A carcaca e o registro sao o mesmo metal do borne de terra.
  if (mod.tipo === 'chuveiro') return so([b('PE', 'no registro do chuveiro')], '');
  if (mod.tipo === 'bocal' || mod.tipo === 'plafon') return so([b('N', 'na rosca da lâmpada')], '');
  const aberta = temEspelho(mod.tipo) && !c.espelho;
  if (aberta) return so([...bornesDaCaixa(estado, cx).map((k) => b(k.nome, 'no borne aberto da caixa')), ...cobreSolto(estado, cx, regras)], 'Nada com cobre à mostra nesta caixa.');
  const pontos = tomadasDoModulo(pontoId, mod).flatMap((t) => {
    const ap = aparelhoDaTomada(estado, t.chave, regras);
    if (!ap) return ['F', 'N', 'PE'].map((k) => b(t[k], 'no contato da tomada'));
    return ap.terra ? [b(t.PE, `na carcaça do aparelho (${ap.nome.toLowerCase()})`)] : []; // plugue de 2 pinos: corpo isolado
  });
  return so(pontos, tomadasDoModulo(pontoId, mod).length ? 'O corpo desse aparelho é isolado.' : 'O espelho isola: não tem metal ao alcance da mão.');
}

// ---------- corrente pelo corpo ----------
/** A agua leva corrente da resistencia ligada ate o registro, metade por cada borne (sem terra, e o "choquinho" do banho). */
function fugasPelaAgua(estado, r, regras, Vn) {
  const ohm = regras.livre.choque.aguaFugaOhm * 2;
  return estado.instalacao.pontos.filter((p) => montagemDe(estado).caixas[idCaixa(p.id)]?.modulo?.tipo === 'chuveiro' && r.cargas[`carga:${p.id}`]?.correnteA > 0)
    .flatMap((p) => ['F', 'N'].map((n) => ({ id: `agua:${p.id}:${n}`, a: `mod:${idCaixa(p.id)}:${n}`, b: `mod:${idCaixa(p.id)}:PE`, potenciaW: Vn ** 2 / ohm, tensaoNominalV: Vn })));
}

export function levarChoque(estado, fase, regras, item, condicao = 'descalco') {
  const C = regras.livre.choque;
  const extra = C.condicoes[condicao].extraOhm;
  const temDr = montagemDe(estado).quadro.trilho.some((t) => ['dr', 'idr'].includes(t.componente.tipo));
  const { pontos, isolado } = pontosDeToque(estado, regras, item);
  const fim = (r, novo = estado) => {
    const resultado = { condicao, drs: [], temDr, tensaoV: 0, correnteMa: 0, ponto: null, ...r };
    return { estado: novo, resultado: { ...resultado, texto: textoChoque(resultado, regras) } };
  };
  if (isolado) return fim({ nivel: 'isolado', isolado });

  const base = resolverLivre(estado, fase, regras);
  const Vn = base.opcoes.tensaoNominalV;
  const rede = { ...base.rede, cargas: [...base.rede.cargas, ...fugasPelaAgua(estado, base, regras, Vn)] };
  const comCorpo = (no, ohm, protecoes) => resolverRede({ ...rede, protecoes, cargas: [...rede.cargas, { id: CORPO, a: no, b: 'TERRA', potenciaW: Vn ** 2 / ohm, tensaoNominalV: Vn }] }, base.opcoes);
  // O pior ponto ao alcance da mao (antes de encostar).
  const aberto = resolverRede({ ...rede, protecoes: [] }, base.opcoes);
  const v = (p) => aberto.nos[p.no] ?? 0;
  const ponto = pontos.reduce((a, b) => (v(b) > v(a) ? b : a));
  // A resistencia do corpo cai com a tensao nele: algumas voltas bastam.
  let corpo = resistenciaCorpo(v(ponto), regras, condicao);
  let correnteA = 0;
  for (let n = 0; n < 8; n++) {
    correnteA = comCorpo(ponto.no, corpo + extra, []).cargas[CORPO].correnteA;
    corpo = resistenciaCorpo(correnteA * corpo, regras, condicao);
  }
  const correnteMa = correnteA * 1000;
  // Agora com as protecoes: o DR ve a corrente que passou pelo corpo.
  const r = comCorpo(ponto.no, corpo + extra, rede.protecoes);
  const fugas = r.desarmes.filter((d) => d.motivo === 'fuga');
  const drs = fugas.map((d) => {
    const sens = rede.protecoes.find((p) => p.id === d.protecaoId).sensibilidadeMa;
    return { id: d.protecaoId, tempoS: C.drTempoS.filter(([k]) => d.residualMa >= k * sens).at(-1)[1] };
  });
  const depoisMa = r.cargas[CORPO].correnteA * 1000;
  const faixa = (i) => (i < C.percebeMa ? 'nada' : i < C.naoSoltaMa ? 'formiga' : i < C.apagaMa ? 'preso' : 'apaga');
  const nivel = drs.length && depoisMa < C.naoSoltaMa ? 'dr' : faixa(correnteMa);
  return fim({ nivel, ponto, tensaoV: v(ponto), correnteMa, drs, agua: item.tipo === 'caixa' && ponto.em.includes('chuveiro') }, desarmar(estado, fugas));
}

/** O DR caiu por causa do corpo: fica desarmado ate rearmar, com o motivo para a ajuda H (pessoa: true). */
function desarmar(estado, fugas) {
  if (!fugas.length) return estado;
  const en = estado.livre.energia;
  const dados = (d) => ({ motivo: 'fuga', entre: null, correnteA: null, residualMa: d.residualMa, pessoa: true });
  return { ...estado, livre: { ...estado.livre, energia: {
    ...en,
    componentes: { ...en.componentes, ...Object.fromEntries(fugas.map((d) => [d.protecaoId, 'desarmado'])) },
    motivos: { ...(en.motivos ?? {}), ...Object.fromEntries(fugas.map((d) => [d.protecaoId, dados(d)])) },
    eventos: (en.eventos ?? 0) + fugas.length,
    ultimo: { protecaoId: fugas[0].protecaoId, motivo: 'fuga', entre: null, pessoa: true, lugares: [QUADRO] },
  } } };
}

// ---------- textos ----------
/** { titulo, detalhe, porque, evitar }: so o 'apaga' usa os dois ultimos. */
export function textoChoque(r, regras) {
  if (r.nivel === 'isolado') return { titulo: '', detalhe: r.isolado };
  const C = regras.livre.choque;
  const onde = r.ponto.em;
  const tensao = `${Math.round(r.tensaoV)} V`;
  const ma = textoMa(r.correnteMa);
  const passou = r.correnteMa < 2 ? 'Passou' : 'Passaram';
  if (r.nivel === 'nada') return { titulo: '', detalhe: r.tensaoV < 1 ? `Encostou ${onde}: sem tensão, não aconteceu nada.` : `Encostou ${onde}: ${tensao}, mas você não sentiu nada.` };
  if (r.nivel === 'formiga') {
    const porque = r.condicao === 'bota' ? ' A bota segurou.' : r.agua ? ' A água traz corrente da resistência: falta o fio terra no chuveiro.' : '';
    return { titulo: 'Formigou!', detalhe: `${passou} ${ma} por você, ${onde} (${tensao}).${porque}` };
  }
  if (r.nivel === 'dr') {
    const t = Math.max(...r.drs.map((d) => d.tempoS));
    return { titulo: 'Choque!', detalhe: `${passou} ${ma} por você, ${onde} (${tensao}). O ${r.drs.map((d) => d.id).join(' e o ')} (DR) desarmou em até ${num(t, 2)} s e te soltou.` };
  }
  const semDr = r.temDr ? 'O DR do quadro não viu: este ponto fica antes dele ou fora dele.' : 'O quadro não tem DR.';
  const disjuntor = `O disjuntor não desarma com isso: ${num(r.correnteMa / 1000, 2)} A para ele não é nada.`;
  if (r.nivel === 'preso') return { titulo: 'A mão travou!', detalhe: `${passou} ${ma} por você, ${onde} (${tensao}). Acima de ${C.naoSoltaMa} mA o músculo trava e a mão não solta. ${semDr}` };
  return {
    titulo: 'Você apagou',
    detalhe: `${passou} ${ma} da mão ao pé, ${onde} (${tensao}). Acima de ${C.apagaMa} mA a respiração trava e o coração pode parar.`,
    porque: `${semDr} ${disjuntor}`,
    evitar: 'Desligue o disjuntor e confira com o detector de tensão antes de pôr a mão.',
  };
}
