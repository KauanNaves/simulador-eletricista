// Instalacao exemplo do banheiro montada pelas MESMAS funcoes que a interface usa.
// Serve para os testes, para o modo dev (sim.exemplo()) e para as capturas do QA.
import { marcarPonto, chumbarCaixa, idCaixa } from './obra.js';
import { tracarEletroduto, QUADRO_ID } from './tracado.js';
import { criarCircuito, atualizarCircuito, atribuirPonto, definirPotencia, definirDR, comandoPadrao, sincronizarComprimentos } from './circuitos.js';
import { adicionarCondutor, alterarCondutor, puxarFios } from './fios.js';
import {
  QUADRO, fiosDaObra, caixasComFios, bornesDaCaixa, colocarModulo, removerModulo, fixarModulo, encaixarEspelho, decapar, ligar, apertar,
  encaixarComponente, removerComponente, etiquetar, fecharTampa, montagemDe, GERAL_ETIQUETA,
} from './montagem.js';

export const PONTOS_EXEMPLO = [
  { tipo: 'chuveiro', pos: { x: 45, y: 220, z: 0 }, caixa: '4x4' }, // parede norte, dentro do box
  { tipo: 'tomada', pos: { x: 200, y: 120, z: 170 }, caixa: '4x2' }, // parede leste, acima da bancada
  { tipo: 'luz', pos: { x: 100, y: 270, z: 125 }, caixa: 'octogonal' }, // laje, centro do banheiro
  { tipo: 'interruptor', pos: { x: 185, y: 120, z: 250 }, caixa: '4x2' }, // ao lado da porta
];

export function marcarExemplo(estado, fase) {
  return PONTOS_EXEMPLO.reduce((e, p) => marcarPonto(e, fase, p.tipo, p.pos), estado);
}

export function chumbarExemplo(estado) {
  return estado.instalacao.pontos.reduce((e, p) => {
    const ex = PONTOS_EXEMPLO.find((x) => x.tipo === p.tipo);
    return ex ? chumbarCaixa(e, p.id, ex.caixa) : e;
  }, estado);
}

export function tracarExemplo(estado, fase) {
  const cx = (tipo) => idCaixa(estado.instalacao.pontos.find((p) => p.tipo === tipo).id);
  let e = estado;
  e = tracarEletroduto(e, fase, QUADRO_ID, [], cx('luz'), 25); // E1: quadro -> laje -> luz
  e = tracarEletroduto(e, fase, cx('luz'), [], cx('interruptor'), 20); // E2: luz -> interruptor
  e = tracarEletroduto(e, fase, cx('luz'), [], cx('tomada'), 20); // E3: luz -> tomada da pia
  e = tracarEletroduto(e, fase, QUADRO_ID, [{ x: 45, y: 270, z: 60 }], cx('chuveiro'), 25); // E4: exclusivo do chuveiro
  return e;
}

export function montarExemplo(estado, fase) {
  return tracarExemplo(chumbarExemplo(marcarExemplo(estado, fase)), fase);
}

// ---------- etapas 5 e 6: circuitos e fios da instalacao correta ----------
// C1 iluminacao (luz + interruptor), C2 TUG da pia, C3 TUE do chuveiro, os tres no DR geral do quadro
// (banheiro e area molhada: todos precisam de DR, e um DR so protege os tres). Ver VALIDACAO.md.
export const CIRCUITOS_EXEMPLO = [
  { tipo: 'iluminacao', pontos: ['luz', 'interruptor'], secaoMm2: 1.5, disjuntorA: 10, dr: 'geral',
    condutores: [['fase', 'preto'], ['neutro', 'azul-claro'], ['retorno', 'branco'], ['terra', 'verde-amarelo']] },
  { tipo: 'tug', pontos: ['tomada'], secaoMm2: 2.5, disjuntorA: 16, dr: 'geral',
    condutores: [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']] },
  { tipo: 'tue', pontos: ['chuveiro'], secaoMm2: 4, disjuntorA: 32, dr: 'geral',
    condutores: [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']] },
];
export const POTENCIAS_EXEMPLO = { luz: 100, tomada: 600, chuveiro: 5500 };

export function dimensionarExemplo(estado, fase, circuitos = CIRCUITOS_EXEMPLO, potencias = POTENCIAS_EXEMPLO) {
  let e = estado;
  for (const p of e.instalacao.pontos) if (potencias[p.tipo] != null) e = definirPotencia(e, p.id, potencias[p.tipo]);
  for (const c of circuitos) {
    e = criarCircuito(e, c.tipo);
    const id = e.instalacao.circuitos[e.instalacao.circuitos.length - 1].id;
    e = atualizarCircuito(e, id, { secaoMm2: c.secaoMm2, disjuntorA: c.disjuntorA });
    e = definirDR(e, id, c.dr);
    for (const p of e.instalacao.pontos.filter((k) => c.pontos.includes(k.tipo))) e = atribuirPonto(e, p.id, id);
  }
  e = comandoPadrao(e);
  return sincronizarComprimentos(e, fase);
}

export function fiosExemplo(estado, fase, circuitos = CIRCUITOS_EXEMPLO) {
  let e = estado;
  circuitos.forEach((c, i) => {
    const id = e.instalacao.circuitos[i].id;
    c.condutores.forEach(([funcao, cor, secao], k) => {
      e = adicionarCondutor(e, id, funcao);
      e = alterarCondutor(e, id, k, { cor, secaoMm2: secao ?? c.secaoMm2 });
    });
    e = puxarFios(e, fase, id);
  });
  return e;
}

/** Instalacao correta inteira (etapas 2 a 6), pronta para o teste. */
export function montarExemploCompleto(estado, fase) {
  return fiosExemplo(dimensionarExemplo(montarExemplo(estado, fase), fase), fase);
}

// Instalacao com erros (QA): chuveiro com 2,5 mm2 e 32 A, sem DR; tomada sem terra; neutro preto.
export const CIRCUITOS_COM_ERROS = [
  CIRCUITOS_EXEMPLO[0],
  { ...CIRCUITOS_EXEMPLO[1], condutores: [['fase', 'preto'], ['neutro', 'preto']] },
  { tipo: 'tue', pontos: ['chuveiro'], secaoMm2: 2.5, disjuntorA: 32, dr: 'nenhum',
    condutores: [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']] },
];

export function montarExemploComErros(estado, fase) {
  return fiosExemplo(dimensionarExemplo(montarExemplo(estado, fase), fase, CIRCUITOS_COM_ERROS), fase, CIRCUITOS_COM_ERROS);
}

// ---------- etapas 7 e 8: montagem (modulos e quadro) ----------
export const DECAPE_EXEMPLO_MM = 11; // meio da faixa ideal (10 a 12 mm, regras.json -> montagem.decape)
// Correntes dos DR bipolares do catalogo (regras.json -> montagem.catalogo.quadro.dr): o menor que cobre o maior disjuntor.
export const CORRENTES_DR_EXEMPLO = [25, 40, 63];
const MODULO_DO_PONTO = { tomada: 'tomada', interruptor: 'interruptor-simples', luz: 'bocal', chuveiro: 'chuveiro' };

/** Liga a ponta no borne do jeito certo: descasca no meio da faixa ideal, encaixa e aperta. */
function ligarCerto(estado, fase, fio, borne, mm = DECAPE_EXEMPLO_MM) {
  return apertar(ligar(decapar(estado, fase, fio, mm), fase, fio, borne), borne);
}

/**
 * Etapa 7 do jeito certo, para QUALQUER circuito puxado (tambem os do exemplo com erros): modulo certo
 * para o ponto (tomada de 20 A se o disjuntor passa de 10 A), cada funcao no seu borne, aperto, parafuso e espelho.
 * Refaz as caixas do zero.
 */
export function modulosExemplo(estado, fase) {
  let e = estado;
  const pontas = fiosDaObra(e, fase);
  for (const cx of caixasComFios(e, fase, pontas)) {
    const p = e.instalacao.pontos.find((k) => `cx-${k.id}` === cx);
    const c = e.instalacao.circuitos.find((k) => k.id === p.circuitoId);
    const tipo = MODULO_DO_PONTO[p.tipo];
    e = colocarModulo(removerModulo(e, cx), cx, tipo === 'tomada' ? { tipo, correnteA: Number(c?.disjuntorA) > 10 ? 20 : 10 } : { tipo });
    const aqui = pontas.filter((k) => k.onde === cx);
    const de = (funcao) => aqui.find((k) => k.funcao === funcao && k.indice === 0);
    const comandada = e.instalacao.pontos.some((k) => k.tipo === 'interruptor' && k.comandaId === p.id);
    for (const b of bornesDaCaixa(e, cx)) {
      let fio = null;
      if (b.papel === 'fase' || b.papel === 'neutro' || b.papel === 'terra') fio = de(b.papel);
      else if (b.papel === 'carga') fio = (comandada && de('retorno')) || de('fase');
      else if (b.papel === 'chave') fio = b.nome === 'L' || b.nome === 'C' ? de('fase') : b.nome === 'R' || b.nome === 'R1' ? de('retorno') : null;
      if (fio) e = ligarCerto(e, fase, fio.id, b.id);
    }
    e = encaixarEspelho(fixarModulo(e, cx), cx);
  }
  return e;
}

/**
 * Etapa 8 do jeito certo: quadro refeito do zero, na ordem do pente
 * [disjuntores sem DR][DDR dos circuitos com DR proprio][DR geral][disjuntores no DR geral]; disjuntor curva C
 * com a corrente dimensionada (2 polos se o circuito tem 2 fases); fase na saida, neutro e terra nas barras
 * (no DDR o neutro volta pela saida N dele); etiquetas e tampa.
 */
export function quadroExemplo(estado, fase) {
  let e = montagemDe(estado).quadro.trilho.reduce((k, t) => removerComponente(k, t.componente.id), estado);
  const pontas = fiosDaObra(e, fase).filter((p) => p.onde === QUADRO);
  const circuitos = e.instalacao.circuitos.filter((c) => pontas.some((p) => p.circuitoId === c.id));
  const grupo = (c) => (c.temDR !== true ? 0 : c.drGeral ? 2 : 1);
  let pos = 0;
  let nFuro = { neutro: 0, terra: 0 };
  const encaixar = (comp) => {
    const antes = montagemDe(e).quadro.trilho.length;
    e = encaixarComponente(e, comp, pos);
    const t = montagemDe(e).quadro.trilho[antes];
    if (!t) return null; // trilho cheio: o circuito fica sem disjuntor
    pos += t.componente.tipo === 'disjuntor' ? t.componente.polos : t.componente.tipo === 'dps' ? 1 : 2;
    return t.componente.id;
  };
  const barra = (barraNome) => `barra-${barraNome}:${(nFuro[barraNome] += 1)}`;
  const ligarCircuito = (c, compId, ddr) => {
    if (!compId) return;
    const aqui = pontas.filter((p) => p.circuitoId === c.id);
    const fases = aqui.filter((p) => p.funcao === 'fase');
    const polos = ddr ? 2 : Math.min(2, Math.max(1, fases.length));
    fases.forEach((p, i) => (e = ligarCerto(e, fase, p.id, polos === 1 ? `dj:${compId}:out` : `dj:${compId}:out:${Math.min(i + 1, 2)}`)));
    for (const p of aqui.filter((k) => k.funcao === 'neutro')) e = ligarCerto(e, fase, p.id, ddr ? `dj:${compId}:out:2` : barra('neutro'));
    for (const p of aqui.filter((k) => k.funcao === 'terra')) e = ligarCerto(e, fase, p.id, barra('terra'));
    e = etiquetar(e, compId, c.id);
  };
  const fasesDe = (c) => pontas.filter((p) => p.circuitoId === c.id && p.funcao === 'fase').length;
  for (const c of circuitos.filter((k) => grupo(k) === 0)) {
    ligarCircuito(c, encaixar({ tipo: 'disjuntor', polos: Math.min(2, Math.max(1, fasesDe(c))), correnteA: c.disjuntorA, curva: 'C' }), false);
  }
  for (const c of circuitos.filter((k) => grupo(k) === 1)) ligarCircuito(c, encaixar({ tipo: 'idr', correnteA: c.disjuntorA, curva: 'C', sensibilidadeMa: 30 }), true);
  const noGeral = circuitos.filter((k) => grupo(k) === 2);
  if (noGeral.length) {
    const maior = Math.max(...noGeral.map((c) => Number(c.disjuntorA) || 0));
    const correnteA = CORRENTES_DR_EXEMPLO.find((a) => a >= maior) ?? CORRENTES_DR_EXEMPLO[CORRENTES_DR_EXEMPLO.length - 1];
    const dr = encaixar({ tipo: 'dr', correnteA, sensibilidadeMa: 30 });
    if (dr) e = etiquetar(e, dr, GERAL_ETIQUETA);
    for (const c of noGeral) ligarCircuito(c, encaixar({ tipo: 'disjuntor', polos: Math.min(2, Math.max(1, fasesDe(c))), correnteA: c.disjuntorA, curva: 'C' }), false);
  }
  return fecharTampa(e);
}

/** Instalacao correta inteira (etapas 2 a 8): sai aprovada no teste. */
export function montarExemploMontado(estado, fase) {
  return quadroExemplo(modulosExemplo(montarExemploCompleto(estado, fase), fase), fase);
}

/** Erros das etapas 2 a 6 (CIRCUITOS_COM_ERROS) com a montagem certa por cima: as falhas do teste sao so as de projeto. */
export function montarExemploComErrosMontado(estado, fase) {
  return quadroExemplo(modulosExemplo(montarExemploComErros(estado, fase), fase), fase);
}

/**
 * Projeto certo (etapas 2 a 6) com a montagem errada: cada regra da montagem dispara pelo menos uma vez.
 * - luz: tomada na caixa do teto (montagem_modulo)
 * - interruptor: fase em L e NEUTRO em R (montagem_interruptor + montagem_curto)
 * - tomada: 10 A num circuito de 16 A (montagem_tomada), fase e neutro trocados (montagem_polaridade),
 *   terra sem apertar (montagem_aperto), sem espelho (montagem_acabamento)
 * - chuveiro: fase sem descascar e neutro com 20 mm descascados (montagem_decape), terra junto do neutro
 *   e PE vazio (montagem_terra)
 * - quadro: C3 num disjuntor de 16 A antes do DDR (fica sem DR: dr_area_molhada; e o motor usa os 16 A: 25 A sao
 *   1,56 x In, disjuntor_desarme); C1 num DDR de 16 A com o neutro na barra (montagem_dr) e o terra na barra de neutro
 *   (montagem_terra); C2 no mesmo DDR do C1 (montagem_disjuntor); neutro de C2 solto (montagem_solto);
 *   sem etiquetas e tampa aberta (montagem_acabamento).
 */
export function montarExemploMontagemComErros(estado, fase) {
  let e = montarExemploCompleto(estado, fase);
  const pontas = fiosDaObra(e, fase);
  const pt = (tipo) => e.instalacao.pontos.find((p) => p.tipo === tipo);
  const fio = (cid, funcao, onde) => pontas.find((p) => p.circuitoId === cid && p.funcao === funcao && p.indice === 0 && p.onde === onde).id;
  const cx = (tipo) => `cx-${pt(tipo).id}`;
  const c = (tipo) => pt(tipo).circuitoId;
  const mod = (caixa, nome) => `mod:${caixa}:${nome}`;
  // Luz: modulo errado.
  e = colocarModulo(e, cx('luz'), { tipo: 'tomada', correnteA: 10 });
  e = ligarCerto(e, fase, fio(c('luz'), 'retorno', cx('luz')), mod(cx('luz'), 'F'));
  e = ligarCerto(e, fase, fio(c('luz'), 'neutro', cx('luz')), mod(cx('luz'), 'N'));
  e = ligarCerto(e, fase, fio(c('luz'), 'terra', cx('luz')), mod(cx('luz'), 'PE'));
  e = encaixarEspelho(fixarModulo(e, cx('luz')), cx('luz'));
  // Interruptor: neutro no lugar do retorno.
  e = colocarModulo(e, cx('interruptor'), { tipo: 'interruptor-simples' });
  e = ligarCerto(e, fase, fio(c('interruptor'), 'fase', cx('interruptor')), mod(cx('interruptor'), 'L'));
  e = ligarCerto(e, fase, fio(c('interruptor'), 'neutro', cx('interruptor')), mod(cx('interruptor'), 'R'));
  e = encaixarEspelho(fixarModulo(e, cx('interruptor')), cx('interruptor'));
  // Tomada: 10 A, invertida, terra sem apertar, sem espelho.
  e = colocarModulo(e, cx('tomada'), { tipo: 'tomada', correnteA: 10 });
  e = ligarCerto(e, fase, fio(c('tomada'), 'fase', cx('tomada')), mod(cx('tomada'), 'N'));
  e = ligarCerto(e, fase, fio(c('tomada'), 'neutro', cx('tomada')), mod(cx('tomada'), 'F'));
  e = ligar(decapar(e, fase, fio(c('tomada'), 'terra', cx('tomada')), DECAPE_EXEMPLO_MM), fase, fio(c('tomada'), 'terra', cx('tomada')), mod(cx('tomada'), 'PE'));
  e = fixarModulo(e, cx('tomada'));
  // Chuveiro: decape errado e terra no borne do neutro.
  e = colocarModulo(e, cx('chuveiro'), { tipo: 'chuveiro' });
  e = ligarCerto(e, fase, fio(c('chuveiro'), 'fase', cx('chuveiro')), mod(cx('chuveiro'), 'F'), 0);
  e = ligarCerto(e, fase, fio(c('chuveiro'), 'neutro', cx('chuveiro')), mod(cx('chuveiro'), 'N'), 20);
  e = ligarCerto(e, fase, fio(c('chuveiro'), 'terra', cx('chuveiro')), mod(cx('chuveiro'), 'N'));
  e = encaixarEspelho(fixarModulo(e, cx('chuveiro')), cx('chuveiro'));
  // Quadro: Q1 disjuntor 1P C16 (C3, sem DR), Q2 DDR 16 A (C1 e C2).
  const [c1, c2, c3] = [c('luz'), c('tomada'), c('chuveiro')];
  e = encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 16, curva: 'C' }, 0);
  e = encaixarComponente(e, { tipo: 'idr', correnteA: 16, curva: 'C', sensibilidadeMa: 30 }, 1);
  e = ligarCerto(e, fase, fio(c3, 'fase', QUADRO), 'dj:Q1:out');
  e = ligarCerto(e, fase, fio(c3, 'neutro', QUADRO), 'barra-neutro:1');
  e = ligarCerto(e, fase, fio(c3, 'terra', QUADRO), 'barra-terra:1');
  e = ligarCerto(e, fase, fio(c1, 'fase', QUADRO), 'dj:Q2:out:1');
  e = ligarCerto(e, fase, fio(c1, 'neutro', QUADRO), 'barra-neutro:2');
  e = ligarCerto(e, fase, fio(c1, 'terra', QUADRO), 'barra-neutro:3');
  e = ligarCerto(e, fase, fio(c2, 'fase', QUADRO), 'dj:Q2:out:1');
  e = ligarCerto(e, fase, fio(c2, 'terra', QUADRO), 'barra-terra:2');
  return e;
}
