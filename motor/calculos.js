// Calculos eletricos puros. Nenhum valor de norma fixo aqui: tudo vem de `regras`.

// Condutores que carregam a corrente da carga (o terra so conduz em caso de defeito).
const FUNCOES_CARREGADAS = ['fase', 'neutro', 'retorno'];

// Corrente de um ponto: I = S / V (potencia aparente em VA dividida pela tensao).
export function correntePonto(ponto, tensaoV) {
  return (Number(ponto.potenciaVA) || 0) / tensaoV;
}

export function pontosDoCircuito(circuitoId, pontos) {
  return pontos.filter((p) => p.circuitoId === circuitoId);
}

// Corrente de projeto (Ib): soma das correntes de todos os pontos do circuito.
// MVP: sem fator de demanda (todas as cargas ligadas ao mesmo tempo).
export function correnteProjeto(circuito, pontos, tensaoV) {
  return pontosDoCircuito(circuito.id, pontos).reduce(
    (soma, p) => soma + correntePonto(p, tensaoV),
    0,
  );
}

// Secao que limita o circuito: o menor condutor carregado. Se nao houver
// condutores descritos, usa a secao declarada do circuito.
export function secaoEfetiva(circuito) {
  const carregados = (circuito.condutores || []).filter(
    (c) => FUNCOES_CARREGADAS.includes(c.funcao) && Number(c.secaoMm2) > 0,
  );
  if (carregados.length > 0) {
    return Math.min(...carregados.map((c) => Number(c.secaoMm2)));
  }
  return Number(circuito.secaoMm2);
}

// Capacidade de conducao (Iz) da tabela de regras; null se a secao nao esta tabelada.
export function capacidadeConducao(secaoMm2, regras) {
  const valor = regras.capacidadeConducaoA[String(secaoMm2)];
  return typeof valor === 'number' ? valor : null;
}

// Queda de tensao monofasica: dV% = (2 * rho * L * Ib) / (S * V) * 100.
export function quedaTensaoPercent(ib, comprimentoM, secaoMm2, tensaoV, regras) {
  const rho = regras.resistividadeCobreOhmMm2PorM;
  return ((2 * rho * comprimentoM * ib) / (secaoMm2 * tensaoV)) * 100;
}

export function areaCirculoMm2(diametroMm) {
  return Math.PI * (diametroMm / 2) ** 2;
}

// Area da secao transversal externa do cabo (com isolacao); null se nao tabelado.
export function areaCaboMm2(secaoMm2, regras) {
  const d = regras.diametroExternoCaboMm[String(secaoMm2)];
  return typeof d === 'number' ? areaCirculoMm2(d) : null;
}

// Area interna util do eletroduto; null se o diametro nominal nao esta tabelado.
export function areaInternaEletrodutoMm2(diametroNominalMm, regras) {
  const d = regras.diametroInternoEletrodutoMm[String(diametroNominalMm)];
  return typeof d === 'number' ? areaCirculoMm2(d) : null;
}

// Fracao maxima de ocupacao conforme a quantidade de condutores.
export function limiteOcupacao(quantidadeCondutores, regras) {
  const tabela = regras.ocupacaoMaximaEletroduto;
  if (quantidadeCondutores <= 1) return tabela['1'];
  if (quantidadeCondutores === 2) return tabela['2'];
  return tabela['3ouMais'];
}

// Distancia horizontal (plano do piso, eixos x e z) de um ponto ate a borda
// do retangulo do box. Dentro do box a distancia e 0.
export function distanciaHorizontalAoBoxCm(posicao, box) {
  const x0 = box.x;
  const x1 = box.x + box.larguraCm;
  const z0 = box.z;
  const z1 = box.z + box.profundidadeCm;
  const dx = Math.max(x0 - posicao.x, 0, posicao.x - x1);
  const dz = Math.max(z0 - posicao.z, 0, posicao.z - z1);
  return Math.hypot(dx, dz);
}

export function distanciaHorizontalCm(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
