// Calculadora do caderno do eletricista (rodada 18). Puro (sem DOM, sem three.js). Nenhum numero de norma aqui:
// tudo vem de `regras` (capacidadeConducaoA, disjuntoresComerciaisA, secaoMinimaMm2, fatorAgrupamento, caderno).
//
// O jogador monta quantas linhas de circuito quiser (nome, tipo, tensao, fase, itens = quantidade x potencia) e
// marca quais entram no total. Cada linha sugere fio, disjuntor e curva; o total sugere o geral e, no bifasico,
// mostra a carga de F1 e F2. "Importar do quadro" cria linhas a partir do que esta ligado em cada disjuntor.
// E so sugestao: nada aqui trava o jogo. O caderno fica fora do estado do jogo (o Ctrl+Z nao mexe nele).
import { circuitosLivres, dadosChuveiro, dadosFornecimento } from './livre.js';
import { correnteDaTomada } from './aparelhos.js';
import { montagemDe } from './montagem.js';
import { idCaixa } from './obra.js';
import { etiquetaDe } from './etiquetas.js';

const cfg = (regras) => regras.caderno;
/** Valor de regras: numero ou caminho ('livre.cargas.luzW'). */
export const valorDe = (regras, v) => (typeof v === 'string' ? v.split('.').reduce((o, k) => o?.[k], regras) : v);

// ---------- tabelas ----------
export const tiposLinha = (regras) => cfg(regras).tipos;
export const tipoLinha = (regras, id) => tiposLinha(regras).find((t) => t.id === id) ?? tiposLinha(regras).find((t) => t.id === 'outro');
/** Atalhos de potencia: [{ id, nome, potenciaW, unidade, tipos }] (potencia ja resolvida). */
export const atalhosPotencia = (regras) => cfg(regras).atalhos.map((a) => ({ ...a, potenciaW: Number(valorDe(regras, a.potenciaW)) }));
export const filtrosRapidos = (regras) => cfg(regras).filtros;
/** Secoes da tabela de capacidade (mm2), em ordem. */
export const secoesTabela = (regras) => Object.keys(regras.capacidadeConducaoA).map(Number).sort((a, b) => a - b);
export const capacidadeA = (regras, secao) => regras.capacidadeConducaoA[String(secao)] ?? null;
/** Disjuntores comerciais dos circuitos (validados) e do geral (mais os que o jogo vende, ate 63 A). */
export const disjuntoresCircuito = (regras) => [...regras.disjuntoresComerciaisA].sort((a, b) => a - b);
export const disjuntoresGeral = (regras) => {
  const c = regras.disjuntoresComerciaisA;
  return [...new Set([...c, ...(regras.livre?.disjuntoresA ?? []).filter((a) => a > Math.max(...c))])].sort((a, b) => a - b);
};

/** Fator de agrupamento (NBR 5410 tab. 42) para n circuitos no mesmo eletroduto. */
export function fatorAgrupamento(regras, n = 1) {
  let f = 1;
  for (const l of [...regras.fatorAgrupamento.tabela].sort((a, b) => a.circuitos - b.circuitos)) if (n >= l.circuitos) f = l.fator;
  return f;
}
/** a "acima" de b: estrito com folga (caderno.folgaEstrita), senao >= (o limite da norma). */
const acima = (regras, a, b) => (cfg(regras).folgaEstrita ? a > b + 1e-9 : a >= b - 1e-9);

/** Menor fio que o disjuntor protege pela norma (Iz >= In, sem agrupamento): { secaoMm2, izA, noLimite } ou null. */
export function fioMinimoDoDisjuntor(regras, correnteA, minimoMm2 = 0) {
  for (const s of secoesTabela(regras)) {
    const iz = capacidadeA(regras, s);
    if (s >= minimoMm2 && iz >= correnteA) return { secaoMm2: s, izA: iz, noLimite: iz === correnteA };
  }
  return null;
}

/** Tensoes possiveis de uma linha no fornecimento ('bi127': 127 e 220; 'mono127': so 127; 'mono220': so 220). */
export function tensoesPossiveis(regras, fornecimento) {
  const f = dadosFornecimento(regras, fornecimento);
  return f.faseFaseV ? [f.faseNeutroV, f.faseFaseV] : [f.faseNeutroV];
}
/** Fases possiveis: bifasico 127 V -> F1 | F2; bifasico 220 V -> F1F2; monofasico -> F. */
export function fasesPossiveis(regras, fornecimento, tensaoV) {
  const f = dadosFornecimento(regras, fornecimento);
  if (!f.faseFaseV) return ['F'];
  return Number(tensaoV) === f.faseFaseV ? ['F1F2'] : ['F1', 'F2'];
}

// ---------- caderno (dados) ----------
export function criarCaderno() {
  return { versao: 1, seq: 0, linhas: [] };
}
const proximo = (c, prefixo) => [{ ...c, seq: c.seq + 1 }, `${prefixo}${c.seq + 1}`];
const limitar = (v, min, max, padrao) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const texto = (v, max = 28) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function itemLimpo(regras, it, id) {
  const C = cfg(regras);
  return { id, nome: texto(it.nome, 32) || 'Carga', qtd: Math.round(limitar(it.qtd, 0, C.maxQuantidade, 1)), potenciaW: Math.round(limitar(it.potenciaW, 0, C.maxPotenciaW, 0)), ...(it.atalho ? { atalho: String(it.atalho) } : {}) };
}
/** Tensao e fase coerentes com o fornecimento (troca de fornecimento ou tensao nova). */
function ajustarTensaoFase(regras, linha, fornecimento) {
  const ts = tensoesPossiveis(regras, fornecimento);
  const tensaoV = ts.includes(Number(linha.tensaoV)) ? Number(linha.tensaoV) : ts[0];
  const fs = fasesPossiveis(regras, fornecimento, tensaoV);
  return { ...linha, tensaoV, fase: fs.includes(linha.fase) ? linha.fase : fs[0] };
}

/** Nova linha. opcoes: { tipo, nome, tensaoV, fase, itens, origem, somar }. */
export function novaLinha(caderno, regras, fornecimento, opcoes = {}) {
  if (caderno.linhas.length >= cfg(regras).maxLinhas) return caderno;
  const tipo = tipoLinha(regras, opcoes.tipo ?? 'iluminacao');
  const f = dadosFornecimento(regras, fornecimento);
  let [c, id] = proximo(caderno, 'L');
  const n = caderno.linhas.filter((l) => l.tipo === tipo.id).length + 1;
  // Tensao padrao: a fase-neutro; o chuveiro no bifasico vai em 220 V (F1 + F2).
  const tensaoV = opcoes.tensaoV ?? (f.faseFaseV && tipo.tensaoBi127 ? tipo.tensaoBi127 : f.faseNeutroV);
  // Fase padrao: a mais leve das marcadas (o jogador troca).
  let fase = opcoes.fase;
  if (!fase && f.faseFaseV && tensaoV === f.faseNeutroV) {
    const t = calcularTotal(caderno, regras, fornecimento);
    fase = t.fases && t.fases.F2.potenciaW < t.fases.F1.potenciaW ? 'F2' : 'F1';
  }
  const itens = [];
  for (const it of (opcoes.itens ?? []).slice(0, cfg(regras).maxItensPorLinha)) {
    let iid;
    [c, iid] = proximo(c, 'I');
    itens.push(itemLimpo(regras, it, iid));
  }
  const linha = ajustarTensaoFase(regras, {
    id, nome: texto(opcoes.nome) || `${tipo.nome} ${n}`, tipo: tipo.id, tensaoV, fase, somar: opcoes.somar ?? true,
    circuitosNoConduite: 1, itens, origem: opcoes.origem ?? null,
  }, fornecimento);
  return { ...c, linhas: [...c.linhas, linha] };
}

const mudarLinha = (c, id, fn) => ({ ...c, linhas: c.linhas.map((l) => (l.id === id ? fn(l) : l)) });
/** Muda nome, tipo, tensaoV, fase, somar ou circuitosNoConduite de uma linha. */
export function editarLinha(caderno, regras, fornecimento, id, mudanca) {
  return mudarLinha(caderno, id, (l) => {
    const n = { ...l };
    if ('nome' in mudanca) n.nome = texto(mudanca.nome) || l.nome;
    if ('tipo' in mudanca) n.tipo = tipoLinha(regras, mudanca.tipo).id;
    if ('somar' in mudanca) n.somar = !!mudanca.somar;
    if ('circuitosNoConduite' in mudanca) n.circuitosNoConduite = Math.round(limitar(mudanca.circuitosNoConduite, 1, 30, 1));
    if ('tensaoV' in mudanca) n.tensaoV = Number(mudanca.tensaoV);
    if ('fase' in mudanca) n.fase = mudanca.fase;
    return ajustarTensaoFase(regras, n, fornecimento);
  });
}
export const apagarLinha = (caderno, id) => ({ ...caderno, linhas: caderno.linhas.filter((l) => l.id !== id) });

/** Item novo: { atalho } (potencia e nome do atalho) ou { nome, potenciaW }; qtd padrao 1. */
export function adicionarItem(caderno, regras, linhaId, item) {
  const l = caderno.linhas.find((k) => k.id === linhaId);
  if (!l || l.itens.length >= cfg(regras).maxItensPorLinha) return caderno;
  const at = item.atalho ? atalhosPotencia(regras).find((a) => a.id === item.atalho) : null;
  const [c, id] = proximo(caderno, 'I');
  const novo = itemLimpo(regras, at ? { nome: at.nome, potenciaW: at.potenciaW, qtd: item.qtd ?? 1, atalho: at.id } : item, id);
  return mudarLinha(c, linhaId, (k) => ({ ...k, itens: [...k.itens, novo] }));
}
export function editarItem(caderno, regras, linhaId, itemId, mudanca) {
  return mudarLinha(caderno, linhaId, (l) => ({ ...l, itens: l.itens.map((i) => (i.id === itemId ? itemLimpo(regras, { ...i, ...mudanca }, i.id) : i)) }));
}
export const apagarItem = (caderno, linhaId, itemId) => mudarLinha(caderno, linhaId, (l) => ({ ...l, itens: l.itens.filter((i) => i.id !== itemId) }));

/** Filtro rapido: marca (somar) so as linhas dos tipos do filtro e desmarca as outras. */
export function aplicarFiltro(caderno, regras, filtroId) {
  const f = filtrosRapidos(regras).find((k) => k.id === filtroId);
  if (!f) return caderno;
  return { ...caderno, linhas: caderno.linhas.map((l) => ({ ...l, somar: f.tipos.includes(l.tipo) })) };
}

/** Caderno vindo do save (ou de fora): so o que for valido; fornecimento ajusta tensao e fase. */
export function normalizarCaderno(x, regras, fornecimento) {
  const c = criarCaderno();
  if (!x || typeof x !== 'object' || !Array.isArray(x.linhas)) return c;
  let seq = Number.isInteger(x.seq) && x.seq > 0 ? x.seq : 0;
  const linhas = [];
  const ids = new Set();
  for (const l of x.linhas.slice(0, cfg(regras).maxLinhas)) {
    if (!l || typeof l !== 'object' || typeof l.id !== 'string' || ids.has(l.id)) continue;
    ids.add(l.id);
    const itens = (Array.isArray(l.itens) ? l.itens : []).filter((i) => i && typeof i.id === 'string').slice(0, cfg(regras).maxItensPorLinha).map((i) => itemLimpo(regras, i, i.id));
    const inst = l.origem?.instalado;
    const origem = l.origem && typeof l.origem.componenteId === 'string' ? { componenteId: l.origem.componenteId, instalado: inst && typeof inst === 'object' ? { tipo: String(inst.tipo ?? 'disjuntor'), polos: Number(inst.polos) || 1, curva: inst.curva ?? null, correnteA: Number(inst.correnteA) || 0, secaoMm2: Number(inst.secaoMm2) || null } : null } : null;
    linhas.push(ajustarTensaoFase(regras, {
      id: l.id, nome: texto(l.nome) || 'Circuito', tipo: tipoLinha(regras, l.tipo).id, tensaoV: Number(l.tensaoV), fase: l.fase, somar: l.somar !== false,
      circuitosNoConduite: Math.round(limitar(l.circuitosNoConduite, 1, 30, 1)), itens, origem,
    }, fornecimento));
    for (const k of [l.id, ...itens.map((i) => i.id)]) seq = Math.max(seq, Number(String(k).slice(1)) || 0);
  }
  return { versao: 1, seq, linhas };
}

// ---------- contas ----------
/**
 * Uma linha: { potenciaW, correnteA, tensaoV, fator, minimoMm2, fioMm2, izA (do fio, com o fator), disjuntorA, curva,
 * avisos: [texto] }. I = P/V (W ou VA, fator de potencia 1). Disjuntor: o comercial acima de IB. Fio: a menor secao
 * (a partir do minimo do tipo) com Iz x fator acima do disjuntor.
 */
export function calcularLinha(linha, regras) {
  const tipo = tipoLinha(regras, linha.tipo);
  const potenciaW = linha.itens.reduce((s, i) => s + i.qtd * i.potenciaW, 0);
  const tensaoV = Number(linha.tensaoV) || 0;
  const correnteA = tensaoV > 0 ? potenciaW / tensaoV : 0;
  const n = Math.max(1, Number(linha.circuitosNoConduite) || 1);
  const fator = fatorAgrupamento(regras, n);
  const minimoMm2 = regras.secaoMinimaMm2[tipo.minimo] ?? 0;
  const avisos = [];
  const lista = disjuntoresCircuito(regras);
  let disjuntorA = null;
  let fioMm2 = minimoMm2;
  if (potenciaW > 0) {
    disjuntorA = lista.find((a) => acima(regras, a, correnteA)) ?? null;
    if (disjuntorA == null) avisos.push(`Passa do maior disjuntor (${lista.at(-1)} A): divida em mais circuitos.`);
    const alvo = disjuntorA ?? correnteA;
    fioMm2 = secoesTabela(regras).filter((s) => s >= minimoMm2).find((s) => acima(regras, capacidadeA(regras, s) * fator, alvo)) ?? null;
    if (fioMm2 == null) avisos.push('Nenhum fio da tabela aguenta com esse agrupamento: divida o circuito ou separe os conduítes.');
  }
  if (tipo.tomadaA && disjuntorA > tipo.tomadaA) avisos.push(`Tomada de ${tipo.tomadaA} A pede disjuntor de até ${tipo.tomadaA} A: divida o circuito.`);
  const exclusivo = regras.circuitoExclusivo?.correnteAcimaDeA;
  const qtd = linha.itens.reduce((s, i) => s + (i.potenciaW > 0 ? i.qtd : 0), 0);
  if ((tipo.id === 'tue' || tipo.id === 'chuveiro') && exclusivo != null && correnteA > exclusivo && qtd > 1) avisos.push(`TUE acima de ${exclusivo} A pede circuito só dela (NBR 5410 9.5.3).`);
  const temLuz = linha.itens.some((i) => i.atalho === 'lampada' && i.qtd > 0);
  const temTomada = linha.itens.some((i) => /^tug/.test(i.atalho ?? '') && i.qtd > 0) || tipo.tomadaA;
  const mistura = cfg(regras).misturaLuzTomadaAteA;
  if (temLuz && temTomada && mistura != null && correnteA > mistura) avisos.push(`Luz e tomada juntas só até ${mistura} A (NBR 5410 9.5.3): separe.`);
  const izA = fioMm2 != null ? capacidadeA(regras, fioMm2) * fator : null;
  return { potenciaW, correnteA, tensaoV, fator, n, minimoMm2, fioMm2, izA, disjuntorA, curva: tipo.curva, avisos };
}

/**
 * Compara com o que esta no quadro (linha importada): { disjuntor: 'C10', correnteA, secaoMm2, ok, avisos }.
 * Pela norma (IB <= In <= Iz x fator, fio no minimo, tomada nao menor que o disjuntor). null sem origem.
 */
export function compararInstalado(linha, regras, calc = calcularLinha(linha, regras)) {
  const inst = linha.origem?.instalado;
  if (!inst) return null;
  const tipo = tipoLinha(regras, linha.tipo);
  const avisos = [];
  const In = inst.correnteA;
  const iz = inst.secaoMm2 ? (capacidadeA(regras, inst.secaoMm2) ?? 0) * calc.fator : null;
  if (calc.correnteA > In + 1e-9) avisos.push(`a carga (${num(calc.correnteA, 1)} A) passa do disjuntor de ${In} A`);
  if (iz != null && In > iz + 1e-9) avisos.push(`o disjuntor de ${In} A é maior que o fio aguenta (${num(iz, 1)} A)`);
  if (inst.secaoMm2 && inst.secaoMm2 < calc.minimoMm2) avisos.push(`fio abaixo do mínimo (${num(calc.minimoMm2)} mm²)`);
  if (tipo.tomadaA && In > tipo.tomadaA) avisos.push(`tomada de ${tipo.tomadaA} A com disjuntor de ${In} A`);
  if (!inst.secaoMm2) avisos.push('sem fio no circuito');
  const nome = inst.tipo === 'idr' ? `DDR ${inst.curva ?? ''}${In}` : `${inst.polos ?? 1}P ${inst.curva ?? ''}${In}`;
  return { disjuntor: nome, correnteA: In, secaoMm2: inst.secaoMm2, ok: !avisos.length, avisos };
}

/**
 * Total das linhas marcadas: { linhas, potenciaW, correnteA (a da fase mais carregada no bifasico), geralA, fases:
 * { F1: { potenciaW, correnteA }, F2 } | null, desequilibrioPct, desequilibrioAlto, avisos }. Sem fator de demanda
 * (tudo ligado ao mesmo tempo). Linha de 220 V no bifasico (F1 + F2) divide a potencia entre as duas fases.
 */
export function calcularTotal(caderno, regras, fornecimento) {
  const f = dadosFornecimento(regras, fornecimento);
  const bi = !!f.faseFaseV;
  const marcadas = caderno.linhas.filter((l) => l.somar);
  const F1 = { potenciaW: 0, correnteA: 0 }, F2 = { potenciaW: 0, correnteA: 0 };
  let potenciaW = 0, somaA = 0;
  for (const l of marcadas) {
    const c = calcularLinha(l, regras);
    potenciaW += c.potenciaW;
    somaA += c.correnteA;
    if (!bi) continue;
    if (l.fase === 'F1F2') {
      for (const k of [F1, F2]) {
        k.potenciaW += c.potenciaW / 2;
        k.correnteA += c.correnteA;
      }
    } else {
      const k = l.fase === 'F2' ? F2 : F1;
      k.potenciaW += c.potenciaW;
      k.correnteA += c.correnteA;
    }
  }
  const correnteA = bi ? Math.max(F1.correnteA, F2.correnteA) : somaA;
  const avisos = [];
  const geralA = potenciaW > 0 ? disjuntoresGeral(regras).find((a) => acima(regras, a, correnteA)) ?? null : null;
  const padraoA = regras.livre?.padrao?.disjuntorA;
  if (potenciaW > 0 && (geralA == null || (padraoA && geralA > padraoA))) avisos.push(`Passa do disjuntor do padrão (${padraoA} A): sem fator de demanda, tudo ligado junto.`);
  const maior = Math.max(F1.potenciaW, F2.potenciaW);
  const desequilibrioPct = bi && maior > 0 ? (Math.abs(F1.potenciaW - F2.potenciaW) / maior) * 100 : 0;
  const lim = (regras.livre?.fornecimento?.desequilibrioFrac ?? 0) * 100;
  const desequilibrioAlto = bi && lim > 0 && desequilibrioPct > lim;
  if (desequilibrioAlto) avisos.push(`Desequilíbrio acima de ${num(lim)} %: passe circuitos de 127 V da fase mais carregada para a outra.`);
  return { linhas: marcadas.length, potenciaW, correnteA, geralA, fases: bi ? { F1, F2 } : null, desequilibrioPct, desequilibrioAlto, limiteDesequilibrioPct: lim, avisos };
}

// ---------- importar do quadro ----------
/**
 * O que esta ligado em cada disjuntor (pela rede: circuitosLivres): [{ componenteId, componente, secaoMm2, tensaoV,
 * fases, etiqueta, cargas: [{ tipo: 'luz'|'tomada'|'chuveiro', nome, potenciaW, tomadaA? }] }]. Mesmas cargas da
 * Inspecao (lampada pela potencia; tomada = 600 ou 100 VA pela norma ou o que esta ligado nela, se for mais; chuveiro pela tensao).
 */
export function circuitosDoQuadro(estado, fase, regras) {
  const m = montagemDe(estado);
  return circuitosLivres(estado, fase, regras).map((c) => {
    const cargas = [];
    for (const pid of c.pontos) {
      const mod = m.caixas[idCaixa(pid)]?.modulo;
      if (!mod) continue;
      if (mod.tipo === 'bocal' || mod.tipo === 'plafon') cargas.push({ tipo: 'luz', nome: 'Lâmpada', potenciaW: Number(mod.potenciaW) || regras.livre.cargas.lampadaW });
      else if (c.tomadas[pid]) {
        // Rodada 27: conjunto = um ponto de tomada; vale a maior corrente entre as tomadas deste circuito.
        const tomadaA = Math.max(...c.tomadas[pid].map((k) => correnteDaTomada(mod, regras, k)));
        // Rodada 28: com aparelho maior que o minimo da tomada (600 ou 100 VA, rodada 33), vale o aparelho.
        const va = Math.round(c.cargas[pid]);
        const comAparelho = va > c.minimosVA[pid];
        cargas.push({ tipo: 'tomada', nome: `Tomada ${tomadaA} A${comAparelho ? ' com aparelho' : ''}`, potenciaW: va, tomadaA, ...(comAparelho ? { comAparelho } : {}) });
      }
      else if (mod.tipo === 'chuveiro') {
        const ch = dadosChuveiro(mod, regras);
        cargas.push({ tipo: 'chuveiro', nome: `Chuveiro ${ch.tensaoV} V`, potenciaW: ch.potenciaW });
      }
    }
    return { componenteId: c.componenteId, componente: c.componente, secaoMm2: c.secaoMinMm2, tensaoV: c.tensaoV, fases: c.fases, cargas, etiqueta: etiquetaDe(estado, { tipo: 'componente', id: c.componenteId }) || '' };
  });
}

/** Opcoes de novaLinha para um circuito do quadro (circuitosDoQuadro). */
export function linhaDoCircuito(circ, regras, fornecimento) {
  const f = dadosFornecimento(regras, fornecimento);
  const tipos = new Set(circ.cargas.map((k) => k.tipo));
  const tipo = tipos.has('chuveiro') ? 'chuveiro' : tipos.has('tomada') ? (circ.cargas.some((k) => k.tomadaA >= 20) ? 'tug20' : 'tug10') : tipos.has('luz') ? 'iluminacao' : 'outro';
  const grupos = new Map();
  for (const k of circ.cargas) {
    const chave = `${k.nome}|${k.potenciaW}`;
    const g = grupos.get(chave) ?? { nome: k.nome, potenciaW: k.potenciaW, qtd: 0, atalho: k.tipo === 'luz' ? 'lampada' : k.tipo === 'tomada' && !k.comAparelho ? (k.potenciaW === regras.minimosPorComodo.tug.potencia.altaVA ? 'tug600' : 'tug100') : null };
    g.qtd += 1;
    grupos.set(chave, g);
  }
  const tensaoV = circ.tensaoV ?? f.faseNeutroV;
  const fase = !f.faseFaseV ? 'F' : tensaoV === f.faseFaseV ? 'F1F2' : circ.fases?.[0] === 'REDE:F2' ? 'F2' : 'F1';
  const c = circ.componente;
  return {
    tipo, nome: `${circ.componenteId}${circ.etiqueta ? ` ${circ.etiqueta}` : ''} · ${tipoLinha(regras, tipo).nome}`, tensaoV, fase,
    itens: [...grupos.values()].map(({ atalho, ...g }) => ({ ...g, ...(atalho ? { atalho } : {}) })),
    origem: { componenteId: circ.componenteId, instalado: { tipo: c.tipo, polos: c.tipo === 'disjuntor' ? c.polos : 2, curva: c.curva ?? null, correnteA: c.correnteA, secaoMm2: circ.secaoMm2 ?? null } },
  };
}

/**
 * Cria (ou atualiza, se ja veio desse disjuntor) uma linha por circuito do quadro. A linha atualizada mantem o id,
 * o "somar" e o numero de circuitos no conduite. Devolve { caderno, criadas, atualizadas }.
 */
export function importarDoQuadro(caderno, regras, fornecimento, circuitos) {
  let c = caderno;
  let criadas = 0, atualizadas = 0;
  for (const circ of circuitos) {
    const op = linhaDoCircuito(circ, regras, fornecimento);
    const atual = c.linhas.find((l) => l.origem?.componenteId === circ.componenteId);
    const antes = c;
    c = novaLinha(c, regras, fornecimento, atual ? { ...op, somar: atual.somar } : op);
    if (c === antes) continue;
    if (atual) {
      const nova = { ...c.linhas.at(-1), id: atual.id, circuitosNoConduite: atual.circuitosNoConduite };
      c = { ...c, linhas: c.linhas.slice(0, -1).map((l) => (l.id === atual.id ? nova : l)) };
      atualizadas += 1;
    } else criadas += 1;
  }
  return { caderno: c, criadas, atualizadas };
}

/** Numero no jeito brasileiro (virgula), ate `casas` decimais. */
export function num(v, casas = 1) {
  return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });
}
