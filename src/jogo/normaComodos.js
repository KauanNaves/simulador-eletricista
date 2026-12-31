// Modo livre (casa sem pedido do cliente): minimos da NBR 5410 por comodo (9.5.2), como AVISO.
// Puro (sem three.js, sem DOM). Valores em regras.json -> minimosPorComodo. Nao reprova: entra nos avisos
// do resultado (e o HUD mostra o resumo ao vivo por comodo).

/** Modo livre = fase sem pedido do cliente (a casa do editor). O banheiro de treino tem pedido. */
export const ehModoLivre = (fase) => !(fase?.pedido?.length > 0);

const perimetroM = (c) => (c.perimetroCm ?? 2 * ((c.larguraCm || 0) + (c.profundidadeCm || 0))) / 100;
const areaM2 = (c) => c.areaM2 ?? ((c.larguraCm || 0) * (c.profundidadeCm || 0)) / 10000;
const porFracao = (perM, passoM) => Math.max(1, Math.ceil(perM / passoM - 1e-9));

/** Quantas tomadas de uso geral (TUG) a norma pede no comodo. */
export function minimoTug(comodo, regras) {
  const t = regras.minimosPorComodo.tug;
  const passo = t.perimetroPorTomadaM[comodo.tipo];
  if (passo) return porFracao(perimetroM(comodo), passo);
  if (t.peloMenos[comodo.tipo] != null) return t.peloMenos[comodo.tipo];
  if (areaM2(comodo) <= t.demais.ateAreaM2) return t.demais.minimo;
  return porFracao(perimetroM(comodo), t.demais.perimetroPorTomadaM);
}

/**
 * Rodada 33: carga minima (VA) de cada ponto de tomada de um circuito (NBR 5410 9.5.2.2.2): 600 VA nos tres primeiros de
 * cada banheiro, cozinha ou area de servico e 100 VA nos demais. pontos: os de tomada do circuito. Map pontoId -> VA.
 */
export function minimoTomadasVA(pontos, comodos, regras) {
  const P = regras.minimosPorComodo.tug.potencia;
  const conta = new Map();
  return new Map(pontos.map((p) => {
    const c = comodos.find((k) => k.id === p.comodo);
    const alto = c?.tipo ? P.comodos.includes(c.tipo) : !!c?.areaMolhada;
    const n = conta.get(p.comodo) ?? 0;
    conta.set(p.comodo, n + 1);
    return [p.id, alto && n < P.ate ? P.altaVA : P.demaisVA];
  }));
}

/** Potencia minima de iluminacao (VA) do comodo: 100 VA ate 6 m², mais 60 VA a cada 4 m² inteiros. */
export function minimoLuzVA(comodo, regras) {
  const l = regras.minimosPorComodo.luz;
  const a = areaM2(comodo);
  if (a <= l.potenciaAteAreaM2) return l.potenciaBaseVA;
  return l.potenciaBaseVA + Math.floor((a - l.potenciaAteAreaM2) / l.acrescimoACadaM2 + 1e-9) * l.acrescimoVA;
}

/**
 * Resumo por comodo: [{ id, nome, luz: { tem, min }, tug: { tem, min }, luzVA: { tem, min } }].
 * TUG = tomada fora de circuito TUE (antes da etapa 5, toda tomada conta). ponto.comTomada (rodada 27): interruptor com
 * tomada no mesmo espelho.
 */
export function resumoComodos(instalacao, fase, regras) {
  const tue = new Set((instalacao.circuitos || []).filter((c) => c.tipo === 'tue').map((c) => c.id));
  return fase.comodos.map((c) => {
    const pts = instalacao.pontos.filter((p) => p.comodo === c.id);
    const luzes = pts.filter((p) => p.tipo === 'luz');
    return {
      id: c.id,
      nome: c.nome ?? c.id,
      luz: { tem: luzes.length, min: regras.minimosPorComodo.luz.pontosPorComodo },
      tug: { tem: pts.filter((p) => (p.tipo === 'tomada' || p.comTomada) && !tue.has(p.circuitoId)).length, min: minimoTug(c, regras) },
      luzVA: { tem: luzes.reduce((s, p) => s + (Number(p.potenciaVA) || 0), 0), min: minimoLuzVA(c, regras) },
    };
  });
}

const m2 = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/**
 * Avisos do modo livre (formato dos avisos do motor): { tipo: 'boa_pratica', comodo, regra, mensagem }.
 * Regras: minimo_luz_comodo, minimo_luz_potencia, minimo_tug_comodo. Fora do modo livre: [].
 */
export function avisosNormaComodos(instalacao, fase, regras) {
  if (!ehModoLivre(fase) || !regras.minimosPorComodo) return [];
  const r = [];
  for (const s of resumoComodos(instalacao, fase, regras)) {
    const c = fase.comodos.find((k) => k.id === s.id);
    if (s.luz.tem < s.luz.min) {
      r.push({ tipo: 'boa_pratica', comodo: s.id, regra: 'minimo_luz_comodo', mensagem: `${s.nome}: a NBR 5410 pede pelo menos ${s.luz.min} ponto de luz no teto (tem ${s.luz.tem}).` });
    } else if (s.luzVA.tem < s.luzVA.min) {
      r.push({ tipo: 'boa_pratica', comodo: s.id, regra: 'minimo_luz_potencia', mensagem: `${s.nome} (${m2(areaM2(c))} m²): iluminação de pelo menos ${s.luzVA.min} VA (previsto ${s.luzVA.tem} VA).` });
    }
    if (s.tug.tem < s.tug.min) {
      r.push({ tipo: 'boa_pratica', comodo: s.id, regra: 'minimo_tug_comodo', mensagem: `${s.nome} (perímetro ${m2(perimetroM(c))} m): a NBR 5410 pede pelo menos ${s.tug.min} tomada${s.tug.min > 1 ? 's' : ''} de uso geral (tem ${s.tug.tem}).` });
    }
  }
  return r;
}
