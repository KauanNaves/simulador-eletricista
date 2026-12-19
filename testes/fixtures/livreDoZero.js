// Casa do zero no banheiro pronto (modo Livre, rodada 7): quadro, geral, cabo de entrada e uma luz com interruptor.
// Usado por testes/livre.test.js e testes/rede.test.js.
import { expect } from 'vitest';
import banheiro from '../../fases/banheiro.json';
import regras from '../../regras/regras.json';
import {
  criarEstadoLivre, colocarPonto, colocarComponente, tracarEletrodutoLivre, passarFio, alternarComponente, alternarInterruptorLivre,
  energizar, prepararFaseLivre, colocarQuadro,
} from '../../src/jogo/livre.js';
import { decapar, ligar, apertar, encaixarComponente } from '../../src/jogo/montagem.js';

export const fase = prepararFaseLivre(banheiro, regras);
export const POS = { int: { x: 185, y: 120, z: 250 }, luz: { x: 100, y: 270, z: 125 }, tomada: { x: 200, y: 120, z: 170 }, chuveiro: { x: 45, y: 220, z: 0 }, quadro: { x: 120, y: 150, z: 365 } };
export const GERAL_2P = { tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 };

export function colocar(e, chave, pos) {
  const r = colocarPonto(e, fase, chave, pos);
  expect(r.erro).toBeUndefined();
  return [r.estado, `cx-${r.pontoId}`, r.pontoId];
}
export function fio(e, de, ate, secaoMm2, cor) {
  const r = passarFio(e, fase, regras, { secaoMm2, cor }, de, ate);
  expect(r.erro).toBeUndefined();
  return [r.estado, r.fioId];
}
// Ponta descascada 11 mm, ligada e apertada (como no close).
export const ligarPonta = (e, ponta, borne) => apertar(ligar(decapar(e, fase, ponta, 11), fase, ponta, borne), borne);

/** Quadro de 12 modulos na parede do fundo do corredor (o padrao fica na mesma parede, mais alto, em x = 50). */
export function comQuadro(e = criarEstadoLivre(fase), modulos = 12) {
  const r = colocarQuadro(e, fase, regras, modulos, POS.quadro);
  expect(r.erro).toBeUndefined();
  return r.estado;
}
/** Cabo de entrada: conduite do padrao ao quadro, fase (preto) e neutro (azul-claro) no geral, terra na barra. */
export function caboDeEntrada(e, geral) {
  e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
  let fF, fN, fT;
  [e, fF] = fio(e, 'padrao', 'quadro', 10, 'preto');
  [e, fN] = fio(e, 'padrao', 'quadro', 10, 'azul-claro');
  [e, fT] = fio(e, 'padrao', 'quadro', 10, 'verde-amarelo');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${geral}:in:1`);
  e = ligarPonta(e, `${fN}@quadro`, `dj:${geral}:in:2`);
  e = ligarPonta(e, `${fT}@quadro`, 'barra-terra:8');
  return { e, fF, fN, fT };
}

/**
 * Do zero: quadro, geral 2P (Q1) e cabo de entrada; luz no teto comandada por interruptor simples num C10 (Q2,
 * encostado no geral: pente), fase preta, retorno branco, neutro azul. entrada: false = sem cabo de entrada.
 */
export function montarLuz({ entrada = true, posicaoC10 = null } = {}) {
  let e = comQuadro();
  let cxI, cxL, pI, pL, q, geral;
  ({ estado: e, componenteId: geral } = colocarComponente(e, GERAL_2P));
  if (entrada) e = caboDeEntrada(e, geral).e;
  [e, cxI, pI] = colocar(e, 'interruptor-simples', POS.int);
  [e, cxL, pL] = colocar(e, 'luz-teto', POS.luz);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 25);
  e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
  if (posicaoC10 != null) {
    e = encaixarC10(e, posicaoC10);
    q = e.montagem.quadro.trilho.at(-1).componente.id;
  } else ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
  let fF, fR, fN;
  [e, fF] = fio(e, 'quadro', cxI, 1.5, 'preto');
  [e, fR] = fio(e, cxI, cxL, 1.5, 'branco');
  [e, fN] = fio(e, 'quadro', cxL, 1.5, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:L`);
  e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R`);
  e = ligarPonta(e, `${fR}@${cxL}`, `mod:${cxL}:F`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro:1');
  e = ligarPonta(e, `${fN}@${cxL}`, `mod:${cxL}:N`);
  return { e, cxI, cxL, pI, pL, q, fF, fR, fN, geral };
}
export const encaixarC10 = (e, p) => encaixarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }, p);
export const ligarTudo = (e, q, pI) => energizar(alternarInterruptorLivre(alternarComponente(alternarComponente(e, 'Q1'), q), pI), fase, regras);
