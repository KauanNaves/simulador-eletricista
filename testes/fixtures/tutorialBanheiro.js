// Banheiro do tutorial (rodada 22) montado passo a passo pela API pura, como o jogador faria: 127/220 V bifasico,
// QDC 12, barras de neutro e terra, geral 2P C40, DR 40 A 30 mA, B10 (luz) e C20 (tomada), pente, rabichos, luz no
// teto (octogonal + bocal, conector 2 vias na fase), interruptor simples perto da porta e tomada 20 A perto da pia.
// Usado por testes/tutorial.test.js. Cada funcao `passoN(e)` leva o estado do fim do passo N-1 ao fim do passo N.
import { expect } from 'vitest';
import banheiro from '../../fases/banheiro.json';
import regras from '../../regras/regras.json';
import {
  criarEstadoLivre, colocarPonto, colocarComponente, tracarEletrodutoLivre, passarFio, alternarComponente, alternarInterruptorLivre,
  energizar, prepararFaseLivre, colocarQuadro, colocarBarramento, criarRabicho, colocarPente,
} from '../../src/jogo/livre.js';
import { decapar, ligar, apertar, colocarEmenda } from '../../src/jogo/montagem.js';
import { etiquetarItem } from '../../src/jogo/etiquetas.js';
import { FASE_TUTORIAL } from '../../src/jogo/tutorial.js';

export const fase = prepararFaseLivre({ ...banheiro, ...FASE_TUTORIAL }, regras);
export const POS = { int: { x: 185, y: 120, z: 250 }, luz: { x: 100, y: 270, z: 125 }, tomada: { x: 200, y: 120, z: 170 }, quadro: { x: 120, y: 150, z: 365 } };
export const IDS = { geral: 'Q1', dr: 'Q2', luz: 'Q3', tug: 'Q4', cxL: 'cx-luz-1', cxI: 'cx-interruptor-1', cxT: 'cx-tomada-1' };

export const novo = () => criarEstadoLivre(fase, { fornecimento: 'bi127' });
const ok = (r) => {
  expect(r.erro).toBeUndefined();
  return r;
};
export const ligarPonta = (e, ponta, borne) => apertar(ligar(decapar(e, fase, ponta, 11), fase, ponta, borne), borne);
export function fio(e, de, ate, secaoMm2, cor) {
  const r = ok(passarFio(e, fase, regras, { secaoMm2, cor }, de, ate));
  return [r.estado, r.fioId];
}
export function rabicho(e, cor, de, ate, secaoMm2 = 10) {
  const r = ok(criarRabicho(e, fase, regras, { secaoMm2, cor }, 'quadro', 20));
  e = ligarPonta(r.estado, `${r.fioId}@quadro#1`, de);
  return [ligarPonta(e, `${r.fioId}@quadro#2`, ate), r.fioId];
}
/** Fio entre dois lugares pela cor (o primeiro que achar). */
export const fioDe = (e, de, ate, cor) => e.livre.fios.find((f) => !f.rabicho && f.cor === cor && ((f.de === de && f.ate === ate) || (f.de === ate && f.ate === de)));

export const passo1 = (e) => ok(colocarQuadro(e, fase, regras, 12, POS.quadro)).estado;
export function passo2(e) {
  e = ok(colocarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 64, y: -110 })).estado;
  return ok(colocarBarramento(e, { tipo: 'terra', furos: 8 }, { x: 64, y: -140 })).estado;
}
export function passo3(e) {
  for (const c of [{ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 }, { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }, { tipo: 'disjuntor', polos: 1, curva: 'B', correnteA: 10 }, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 }]) e = colocarComponente(e, c).estado;
  return e;
}
export function passo4(e) {
  e = ok(colocarPente(e, { fases: 1, polos: 2 }, 4)).estado; // Q3 na posicao 4 e Q4 na 5 (geral 0-1, DR 2-3)
  [e] = rabicho(e, 'preto', `dj:${IDS.geral}:out:1`, `dj:${IDS.dr}:in:1`);
  [e] = rabicho(e, 'preto', `dj:${IDS.dr}:out:1`, `dj:${IDS.luz}:in`);
  [e] = rabicho(e, 'azul-claro', `dj:${IDS.dr}:out:2`, 'barra-neutro-B1:8');
  return e;
}
export function passo5(e) {
  e = ok(colocarPonto(e, fase, 'luz-teto', POS.luz)).estado;
  e = ok(colocarPonto(e, fase, 'interruptor-simples', POS.int)).estado;
  return ok(colocarPonto(e, fase, 'tomada-20', POS.tomada)).estado;
}
export function passo6(e) {
  e = tracarEletrodutoLivre(e, fase, 'QD', [], IDS.cxL, 25);
  e = tracarEletrodutoLivre(e, fase, IDS.cxL, [], IDS.cxI, 25);
  return tracarEletrodutoLivre(e, fase, 'QD', [], IDS.cxT, 25);
}
export function passo7(e, { bitolaTomada = 2.5, retorno = 'branco' } = {}) {
  [e] = fio(e, 'quadro', IDS.cxL, 1.5, 'preto');
  [e] = fio(e, 'quadro', IDS.cxL, 1.5, 'azul-claro');
  [e] = fio(e, IDS.cxL, IDS.cxI, 1.5, 'preto');
  [e] = fio(e, IDS.cxI, IDS.cxL, 1.5, retorno);
  [e] = fio(e, 'quadro', IDS.cxT, bitolaTomada, 'preto');
  [e] = fio(e, 'quadro', IDS.cxT, bitolaTomada, 'azul-claro');
  [e] = fio(e, 'quadro', IDS.cxT, bitolaTomada, 'verde-amarelo');
  return e;
}
/** Octogonal: conector 2 vias na fase (do quadro + para o interruptor), neutro e retorno direto no bocal. Interruptor L/R. Tomada F/N/PE. */
export function passo8(e, { neutroNoInterruptor = false } = {}) {
  const { cxL, cxI, cxT } = IDS;
  const fF = fioDe(e, 'quadro', cxL, 'preto').id, fN = fioDe(e, 'quadro', cxL, 'azul-claro').id;
  const fI = fioDe(e, cxL, cxI, 'preto').id, fR = e.livre.fios.find((f) => f.de === cxI && f.ate === cxL).id;
  e = colocarEmenda(e, cxL, 'conector', 2);
  e = ligarPonta(e, `${fF}@${cxL}`, `em:${cxL}:EM1:1`);
  e = ligarPonta(e, `${fI}@${cxL}`, `em:${cxL}:EM1:2`);
  e = ligarPonta(e, `${fN}@${cxL}`, `mod:${cxL}:N`);
  e = ligarPonta(e, `${fR}@${cxL}`, `mod:${cxL}:F`);
  e = ligarPonta(e, `${fI}@${cxI}`, `mod:${cxI}:L`);
  e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R`);
  if (neutroNoInterruptor) e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R`);
  const t = (cor) => fioDe(e, 'quadro', cxT, cor).id;
  e = ligarPonta(e, `${t('preto')}@${cxT}`, `mod:${cxT}:F`);
  e = ligarPonta(e, `${t('azul-claro')}@${cxT}`, `mod:${cxT}:N`);
  return ligarPonta(e, `${t('verde-amarelo')}@${cxT}`, `mod:${cxT}:PE`);
}
export function passo9(e) {
  const { cxL, cxT } = IDS;
  e = ligarPonta(e, `${fioDe(e, 'quadro', cxL, 'preto').id}@quadro`, `dj:${IDS.luz}:out`);
  e = ligarPonta(e, `${fioDe(e, 'quadro', cxL, 'azul-claro').id}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fioDe(e, 'quadro', cxT, 'preto').id}@quadro`, `dj:${IDS.tug}:out`);
  e = ligarPonta(e, `${fioDe(e, 'quadro', cxT, 'azul-claro').id}@quadro`, 'barra-neutro-B1:2');
  return ligarPonta(e, `${fioDe(e, 'quadro', cxT, 'verde-amarelo').id}@quadro`, 'barra-terra-B2:1');
}
/** Cabo de entrada: F1 preto, F2 vermelho, N azul, PE verde-amarelo (10 mm²). Padrao F/F2/N/PE; quadro geral 1/2, N no DR, PE na barra verde. */
export function passo10(e, { neutroNaBarra = false } = {}) {
  e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
  let f1, f2, n, pe;
  [e, f1] = fio(e, 'padrao', 'quadro', 10, 'preto');
  [e, f2] = fio(e, 'padrao', 'quadro', 10, 'vermelho');
  [e, n] = fio(e, 'padrao', 'quadro', 10, 'azul-claro');
  [e, pe] = fio(e, 'padrao', 'quadro', 10, 'verde-amarelo');
  e = ligarPonta(e, `${f1}@padrao`, 'mod:padrao:F');
  e = ligarPonta(e, `${f2}@padrao`, 'mod:padrao:F2');
  e = ligarPonta(e, `${n}@padrao`, 'mod:padrao:N');
  e = ligarPonta(e, `${pe}@padrao`, 'mod:padrao:PE');
  e = ligarPonta(e, `${f1}@quadro`, `dj:${IDS.geral}:in:1`);
  e = ligarPonta(e, `${f2}@quadro`, `dj:${IDS.geral}:in:2`);
  e = ligarPonta(e, `${n}@quadro`, neutroNaBarra ? 'barra-neutro-B1:3' : `dj:${IDS.dr}:in:2`);
  return ligarPonta(e, `${pe}@quadro`, 'barra-terra-B2:8');
}
const en = (e) => energizar(e, fase, regras);
export function passo11(e) {
  for (const id of [IDS.geral, IDS.dr, IDS.luz, IDS.tug]) e = en(alternarComponente(e, id));
  return en(alternarInterruptorLivre(e, 'interruptor-1'));
}
export const passo12 = (e) => e; // testador e multimetro: eventos (ver tutorial.test.js)
export function passo13(e) {
  e = etiquetarItem(e, { tipo: 'componente', id: IDS.luz }, 'LUZ');
  return etiquetarItem(e, { tipo: 'componente', id: IDS.tug }, 'TUG');
}
export const PASSOS = [passo1, passo2, passo3, passo4, passo5, passo6, passo7, passo8, passo9, passo10, passo11, passo12, passo13];
/** Estado no fim do passo n (1..13). */
export function ate(n, opcoes = {}) {
  let e = novo();
  for (let i = 0; i < n; i++) e = PASSOS[i](e, opcoes[i + 1]);
  return e;
}
export { regras };
