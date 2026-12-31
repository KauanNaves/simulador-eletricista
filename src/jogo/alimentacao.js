// Rodada 26: como a fase sai do geral e chega aos outros disjuntores do quadro (rabicho/jumper ou pente).
// Puro (sem three.js, sem DOM). Usado pela Inspecao (inspecaoLivre.js) e pela dica do close do quadro.
// Nada aqui trava ou liga coisa alguma: so aponta o que falta ou o que ficou perigoso.
import { montagemDe, bornesSobPente, pinosDoPente, funcaoDaCor, ehBloco, QUADRO } from './montagem.js';
import { redeDoLivre, conexoesDaRede, circuitosLivres, geralDoQuadro } from './livre.js';

const ehFase = (n) => !!n && n.startsWith('REDE:F');
const umPolo = (c) => c.tipo === 'disjuntor' && c.polos === 1;
/** Bornes de entrada do componente: 1P tem um; 2P, DR e DDR tem dois. */
export const entradasDo = (c) => (umPolo(c) ? [`dj:${c.id}:in`] : [`dj:${c.id}:in:1`, `dj:${c.id}:in:2`]);
/** Tem protecao de sobrecorrente (o DR sozinho nao tem). */
const protege = (c) => c.tipo === 'disjuntor' || c.tipo === 'idr';

let cache = { chave: null, valor: null };
/** Igual a calcularAlimentacao, guardando o ultimo resultado (a dica do close pergunta a cada quadro). */
export function alimentacaoDoQuadro(estado, fase, regras) {
  const l = estado.livre ?? {};
  const chave = [estado.instalacao, estado.montagem, l.fios, l.quadro, l.fornecimento, l.danos, fase, regras];
  if (cache.chave && chave.every((x, i) => x === cache.chave[i])) return cache.valor;
  const valor = calcularAlimentacao(estado, fase, regras);
  cache = { chave, valor };
  return valor;
}

/**
 * {
 *   geral: id | null,
 *   semFase: [ids],            // disjuntor, DR ou DDR sem fase na entrada (nada ligado, ou ligado em algo sem fase)
 *   antesDoGeral: [ids],       // recebem a fase sem passar pelo geral
 *   pentesNos2Polos: [{ penteId, componenteId, geral }], // pente monofasico que juntou os dois polos de uma peca
 *   finos: [{ fioId, secaoMm2, izA, papel: 'fase'|'neutro', disjuntores: [ids], somaA, geralA, secaoIdealMm2 | null }],
 * }
 */
function calcularAlimentacao(estado, fase, regras) {
  const q = montagemDe(estado).quadro;
  const comps = [...q.trilho].sort((a, b) => a.posicao - b.posicao).map((t) => t.componente).filter((c) => c.tipo !== 'dps' && c.tipo !== 'cega' && !ehBloco(c));
  const r = { geral: geralDoQuadro(estado), semFase: [], antesDoGeral: [], pentesNos2Polos: [], finos: [] };
  if (!comps.length) return r;
  const geral = comps.find((c) => c.id === r.geral) ?? null;
  const { rede } = redeDoLivre(estado, fase, regras);
  const conexoes = (opcoes = {}) => conexoesDaRede(rede, { chavesFechadas: true, ...opcoes });
  const tudo = conexoes();
  const temFase = (cx, c) => entradasDo(c).some((b) => ehFase(cx.fixo(b)));

  // ---------- pente monofasico em cima dos dois polos da mesma peca (o caso classico: comecou no geral 2P) ----------
  const sobPenteRuim = new Set();
  for (const p of q.pentes ?? []) {
    if (p.fases !== 1) continue;
    const bornes = pinosDoPente(q.trilho, p).map((k) => k.borne).filter(Boolean);
    for (const c of comps) {
      if (umPolo(c) || !entradasDo(c).every((b) => bornes.includes(b))) continue;
      r.pentesNos2Polos.push({ penteId: p.id, componenteId: c.id, geral: c.id === r.geral });
      for (const b of bornes) sobPenteRuim.add(b);
    }
  }

  // ---------- sem fase na entrada ----------
  const sob = bornesSobPente(estado);
  const ocupado = new Set([...q.ligacoes.map((l) => l.borne), ...sob.keys()]);
  const energizado = comps.some((c) => temFase(tudo, c));
  for (const c of comps) {
    if (c === geral) continue; // o geral tem os avisos dele (cabo de entrada, neutro)
    const vazio = entradasDo(c).every((b) => !ocupado.has(b));
    // Embaixo de um pente sem alimentacao, quem avisa e o pente.
    if (vazio || (energizado && !temFase(tudo, c) && !entradasDo(c).some((b) => sob.has(b)))) r.semFase.push(c.id);
  }
  if (!geral) return r;

  // ---------- fase que chega sem passar pelo geral ----------
  const semGeral = conexoes({ abertas: [geral.id] });
  for (const c of comps) {
    if (c === geral || !protege(c) || !temFase(semGeral, c)) continue;
    if (entradasDo(c).some((b) => sobPenteRuim.has(b))) continue; // ja avisado pelo pente
    // Disjuntor que alimenta o proprio geral (esta antes dele de proposito): sem ele o geral perde a fase.
    if (temFase(tudo, geral) && !temFase(conexoes({ abertas: [c.id] }), geral)) continue;
    r.antesDoGeral.push(c.id);
  }

  // ---------- rabicho mais fino do que o geral, com carga para passar do limite dele ----------
  // So o geral protege o trecho entre ele e os outros disjuntores. O rabicho esta certo se aguenta a corrente do geral
  // OU a soma dos disjuntores que ele alimenta (eles desarmam antes de o fio passar do limite).
  const parciais = comps.filter((c) => c !== geral && protege(c));
  const soGeral = conexoes({ abertas: parciais.map((c) => c.id) });
  const circuitos = new Map(circuitosLivres(estado, fase, regras).map((c) => [c.componenteId, c]));
  const fios = estado.livre?.fios ?? [];
  const neutrosDo = (c) => (circuitos.get(c.id)?.fios ?? []).filter((id) => funcaoDaCor(fios.find((f) => f.id === id)?.cor) === 'neutro')
    .flatMap((id) => q.ligacoes.filter((l) => l.fio === `${id}@${QUADRO}`).map((l) => l.borne));
  const secoes = Object.entries(regras.capacidadeConducaoA).map(([s, a]) => [Number(s), Number(a)]).sort((a, b) => a[0] - b[0]);
  for (const f of fios) {
    if (!f.rabicho || f.de !== QUADRO) continue;
    const k = rede.condutores.find((c) => c.id === f.id);
    if (!k || k.aberto || String(k.a).startsWith('ponta:') || String(k.b).startsWith('ponta:')) continue;
    const origem = tudo.fixo(k.a);
    if (!origem || origem === 'TERRA') continue;
    if (semGeral.fixo(k.a) || !soGeral.fixo(k.a)) continue; // antes do geral, ou ja depois de outro disjuntor
    const izA = Number(regras.capacidadeConducaoA[String(f.secaoMm2)]) || 0;
    if (izA >= geral.correnteA) continue;
    const sem = conexoes({ semFio: f.id });
    const perde = (b) => tudo.fixo(b) === origem && sem.fixo(b) !== origem;
    const dele = parciais.filter((c) => [...entradasDo(c), ...(ehFase(origem) ? [] : neutrosDo(c))].some(perde));
    const somaA = dele.reduce((s, c) => s + c.correnteA, 0);
    if (izA >= somaA) continue;
    const precisa = Math.min(geral.correnteA, somaA);
    r.finos.push({ fioId: f.id, secaoMm2: f.secaoMm2, izA, papel: ehFase(origem) ? 'fase' : 'neutro', disjuntores: dele.map((c) => c.id), somaA, geralA: geral.correnteA, secaoIdealMm2: secoes.find(([, a]) => a >= precisa)?.[0] ?? null });
  }
  return r;
}

/** 'Q2', 'Q2 e Q3', 'Q2, Q3 e Q4'. */
export const listaDe = (ids) => (ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} e ${ids.at(-1)}`);

/** Dica curta do close do quadro: o proximo passo para a fase chegar aos disjuntores (ou null). */
export function dicaAlimentacao(a) {
  if (!a) return null;
  const p = a.pentesNos2Polos[0];
  if (p) return p.geral ? `O pente ${p.penteId} pegou os dois polos do geral ${p.componenteId}: arraste-o para começar no disjuntor seguinte.` : `O pente ${p.penteId} juntou os dois polos do ${p.componenteId}: tire o ${p.componenteId} de baixo dele.`;
  if (a.antesDoGeral.length) return `${listaDe(a.antesDoGeral)}: a fase vem de antes do geral. Tire-a da saída (embaixo) do ${a.geral}.`;
  if (a.semFase.length) return `${listaDe(a.semFase)} sem fase: rabicho (jumper) da saída do geral à entrada do ${a.semFase[0]}${a.semFase.length > 1 ? ' e de uma entrada à outra, ou um Pente por cima delas' : ''}.`;
  return null;
}
