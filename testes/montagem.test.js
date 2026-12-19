// Etapas 7 (ligar modulos) e 8 (montar quadro): src/jogo/montagem.js, teste com o instalado, migracao do save
// e o fluxo do banheiro inteiro ate aprovado. Tudo sem three.js.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import { criarEstado, irParaEtapa, progressoEtapa, concluirEtapa, etapaAtual, ETAPAS, avancarEtapa } from '../src/jogo/estado.js';
import {
  montarExemplo, montarExemploCompleto, montarExemploMontado, montarExemploMontagemComErros, montarExemploComErrosMontado,
  modulosExemplo, quadroExemplo, dimensionarExemplo, fiosExemplo, CORRENTES_DR_EXEMPLO, DECAPE_EXEMPLO_MM, CIRCUITOS_COM_ERROS,
} from '../src/jogo/exemplo.js';
import {
  QUADRO, QUADRO_PADRAO, MODULOS, TIPOS_MODULO, REGRAS_MONTAGEM, MAX_FIOS_POR_BORNE, criarMontagem, montagemDe,
  fiosDaObra, fiosEm, caixasComFios, circuitosNoQuadro, bornesDaCaixa, bornesDoQuadro, posicaoBorne, ondeDoFio, ondeDoBorne,
  colocarModulo, removerModulo, fixarModulo, encaixarEspelho, decapar, ligar, desligar, apertar,
  encaixarComponente, removerComponente, etiquetar, fecharTampa, abrirTampa,
  pendenciasModulos, pendenciasQuadro, verificarMontagem, instalacaoMontada, protecaoDosCircuitos,
} from '../src/jogo/montagem.js';
import { resultadoDoTeste, alternarDisjuntor, efeitosDoTeste, GERAL, testeDe } from '../src/jogo/teste.js';
import { custoMaterial, custoReferencia, avaliarObra } from '../src/jogo/pontuacao.js';
import { salvar, carregar, migrarSave, CHAVE_SAVE, VERSAO_SAVE } from '../src/jogo/salvamento.js';
import { atualizarCircuito, definirDR } from '../src/jogo/circuitos.js';
import { alterarCondutor, puxarFios } from '../src/jogo/fios.js';

const novo = () => criarEstado(fase);
const fios6 = () => montarExemploCompleto(novo(), fase); // etapas 2 a 6, nada montado
const montado = () => montarExemploMontado(novo(), fase);
const pt = (e, tipo) => e.instalacao.pontos.find((p) => p.tipo === tipo);
const cx = (e, tipo) => `cx-${pt(e, tipo).id}`;
const fio = (e, cid, funcao, onde) => `${cid}:${funcao}:0@${onde}`;
const mod = (caixa, nome) => `mod:${caixa}:${nome}`;
const certo = (e, f, borne, mm = 11) => apertar(ligar(decapar(e, fase, f, mm), fase, f, borne), borne);
const regrasDe = (lista) => new Set(lista.map((f) => f.regra));
const ligarTudo = (estado) => {
  const r = resultadoDoTeste(estado, fase, regras);
  let e = alternarDisjuntor(estado, GERAL, r);
  for (const c of e.instalacao.circuitos) e = alternarDisjuntor(e, c.id, r);
  return { e, r };
};
/** Montagem certa das caixas e o quadro so com C1..C3 em disjuntores sem DR (para testes pontuais do quadro). */
const comModulos = () => modulosExemplo(fios6(), fase);

describe('fios (pontas) da obra', () => {
  it('sem fios puxados nao ha pontas', () => {
    expect(fiosDaObra(dimensionarExemplo(montarExemplo(novo(), fase), fase), fase)).toEqual([]);
  });

  it('cada condutor tem ponta no quadro e na caixa de cada ponto do circuito; o retorno nao vai ao quadro', () => {
    const e = fios6();
    const pontas = fiosDaObra(e, fase);
    const luz = cx(e, 'luz');
    const int = cx(e, 'interruptor');
    const c1 = pontas.filter((p) => p.circuitoId === 'C1').map((p) => p.id);
    expect(c1).toEqual([
      `C1:fase:0@${QUADRO}`, `C1:fase:0@${luz}`, `C1:fase:0@${int}`,
      `C1:neutro:0@${QUADRO}`, `C1:neutro:0@${luz}`, `C1:neutro:0@${int}`,
      `C1:retorno:0@${luz}`, `C1:retorno:0@${int}`,
      `C1:terra:0@${QUADRO}`, `C1:terra:0@${luz}`, `C1:terra:0@${int}`,
    ]);
    expect(pontas.find((p) => p.id === `C1:fase:0@${luz}`)).toEqual({ id: `C1:fase:0@${luz}`, circuitoId: 'C1', funcao: 'fase', indice: 0, cor: 'preto', secaoMm2: 1.5, onde: luz, pontoId: pt(e, 'luz').id });
    // C2 passa pela caixa da luz (E1 -> E3) mas so termina na tomada.
    expect(fiosEm(e, fase, luz).some((p) => p.circuitoId === 'C2')).toBe(false);
    expect(fiosEm(e, fase, cx(e, 'tomada')).map((p) => p.funcao)).toEqual(['fase', 'neutro', 'terra']);
    expect(fiosEm(e, fase, QUADRO).length).toBe(9);
    expect(caixasComFios(e, fase)).toEqual(e.instalacao.pontos.map((p) => `cx-${p.id}`));
    expect(circuitosNoQuadro(e, fase)).toEqual(['C1', 'C2', 'C3']);
    expect(ondeDoFio(`C1:fase:0@${luz}`)).toBe(luz);
  });

  it('o indice conta so os condutores da mesma funcao; circuito com fios a puxar de novo some', () => {
    let e = fios6();
    e = alterarCondutor(e, 'C3', 1, { funcao: 'fase' }); // C3: fase, fase, terra
    expect(fiosDaObra(e, fase).some((p) => p.circuitoId === 'C3')).toBe(false); // mudou: puxar de novo
    e = puxarFios(e, fase, 'C3');
    expect(fiosEm(e, fase, QUADRO).filter((p) => p.circuitoId === 'C3').map((p) => p.id)).toEqual(['C3:fase:0@quadro', 'C3:fase:1@quadro', 'C3:terra:0@quadro']);
  });
});

describe('bornes', () => {
  it('modulo: ids mod:<caixa>:<nome>, papel e posicao sugerida; sem modulo, nenhum', () => {
    const e = fios6();
    const t = cx(e, 'tomada');
    expect(bornesDaCaixa(e, t)).toEqual([]);
    const e1 = colocarModulo(e, t, { tipo: 'tomada', correnteA: 20 });
    expect(bornesDaCaixa(e1, t).map((b) => [b.id, b.papel])).toEqual([[mod(t, 'F'), 'fase'], [mod(t, 'N'), 'neutro'], [mod(t, 'PE'), 'terra']]);
    expect(posicaoBorne(e1, mod(t, 'PE'))).toEqual({ x: 0, y: 14 });
    expect(ondeDoBorne(mod(t, 'PE'))).toBe(t);
    for (const tipo of TIPOS_MODULO) expect(MODULOS[tipo].bornes.length).toBeGreaterThanOrEqual(2);
    expect(MODULOS['interruptor-paralelo'].bornes.map((b) => b.nome)).toEqual(['C', 'R1', 'R2']);
    expect(MODULOS.bocal.bornes.map((b) => b.nome)).toEqual(['F', 'N']);
  });

  it('quadro: entrada/saida por polo, DPS com terra, barras numeradas e posicao no trilho', () => {
    let e = fios6();
    e = encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10, curva: 'C' }, 0); // Q1
    e = encaixarComponente(e, { tipo: 'disjuntor', polos: 2, correnteA: 32, curva: 'B' }, 1); // Q2
    e = encaixarComponente(e, { tipo: 'dr', correnteA: 40 }, 3); // Q3
    e = encaixarComponente(e, { tipo: 'dps' }, 5); // Q4
    const ids = bornesDoQuadro(e).map((b) => b.id);
    expect(ids.slice(0, 12)).toEqual([
      'dj:Q1:in', 'dj:Q1:out', 'dj:Q2:in:1', 'dj:Q2:in:2', 'dj:Q2:out:1', 'dj:Q2:out:2',
      'dj:Q3:in:1', 'dj:Q3:in:2', 'dj:Q3:out:1', 'dj:Q3:out:2', 'dj:Q4:in', 'dj:Q4:pe',
    ]);
    expect(ids.filter((b) => b.startsWith('barra-neutro:')).length).toBe(QUADRO_PADRAO.furosBarra);
    expect(ids).toContain(`barra-terra:${QUADRO_PADRAO.furosBarra}`);
    expect(posicaoBorne(e, 'dj:Q2:out:2')).toEqual({ x: (1 + 2 - 0.5) * 18, y: -40 });
    expect(posicaoBorne(e, 'barra-terra:2')).toEqual({ x: 29, y: -140 });
    expect(ondeDoBorne('barra-terra:2')).toBe(QUADRO);
    expect(posicaoBorne(e, 'dj:Q9:out')).toBeNull();
  });
});

describe('etapa 7: modulos', () => {
  it('coloca so em caixa existente e modulo valido (tomada 10 A por padrao; 10 ou 20 A)', () => {
    const e = fios6();
    const t = cx(e, 'tomada');
    expect(colocarModulo(e, 'cx-nada', 'tomada')).toBe(e);
    expect(colocarModulo(e, t, { tipo: 'disjuntor' })).toBe(e);
    expect(colocarModulo(e, t, { tipo: 'tomada', correnteA: 15 })).toBe(e);
    const e1 = colocarModulo(e, t, 'tomada');
    expect(montagemDe(e1).caixas[t].modulo).toEqual({ tipo: 'tomada', correnteA: 10 });
    expect(colocarModulo(e1, t, { tipo: 'tomada', correnteA: 10 })).toBe(e1);
    expect(montagemDe(colocarModulo(e, cx(e, 'luz'), { tipo: 'bocal', correnteA: 20 })).caixas[cx(e, 'luz')].modulo).toEqual({ tipo: 'bocal' });
    expect(e.montagem).toEqual(criarMontagem()); // o estado original nao muda
  });

  it('trocar o modulo solta as ligacoes e mantem o decape; remover zera parafuso e espelho', () => {
    let e = colocarModulo(fios6(), cx(fios6(), 'tomada'), { tipo: 'tomada', correnteA: 20 });
    const t = cx(e, 'tomada');
    e = certo(e, fio(e, 'C2', 'fase', t), mod(t, 'F'));
    e = encaixarEspelho(fixarModulo(e, t), t);
    expect(montagemDe(e).caixas[t]).toMatchObject({ fixado: true, espelho: true, ligacoes: [{ fio: fio(e, 'C2', 'fase', t), borne: mod(t, 'F'), apertado: true }] });
    const trocado = colocarModulo(e, t, { tipo: 'tomada', correnteA: 10 });
    expect(montagemDe(trocado).caixas[t]).toMatchObject({ ligacoes: [], fixado: false, espelho: false, decapados: { [fio(e, 'C2', 'fase', t)]: 11 } });
    const sem = removerModulo(e, t);
    expect(montagemDe(sem).caixas[t]).toMatchObject({ modulo: null, ligacoes: [], fixado: false, espelho: false });
    expect(removerModulo(sem, t)).toBe(sem);
  });

  it('parafusar exige modulo; espelho exige modulo parafusado e que tenha espelho (bocal nao tem)', () => {
    const e = fios6();
    const t = cx(e, 'tomada');
    const l = cx(e, 'luz');
    expect(fixarModulo(e, t)).toBe(e);
    let k = colocarModulo(e, t, 'tomada');
    expect(encaixarEspelho(k, t)).toBe(k);
    k = fixarModulo(k, t);
    expect(fixarModulo(k, t)).toBe(k);
    expect(montagemDe(encaixarEspelho(k, t)).caixas[t].espelho).toBe(true);
    const b = fixarModulo(colocarModulo(e, l, 'bocal'), l);
    expect(encaixarEspelho(b, l)).toBe(b);
  });

  it('decapar: so ponta que existe, entre 0 e 50 mm, de meio em meio mm', () => {
    const e = fios6();
    const f = fio(e, 'C2', 'fase', cx(e, 'tomada'));
    expect(decapar(e, fase, 'C9:fase:0@quadro', 10)).toBe(e);
    expect(montagemDe(decapar(e, fase, f, 11.3)).caixas[cx(e, 'tomada')].decapados[f]).toBe(11.5);
    expect(montagemDe(decapar(e, fase, f, 99)).caixas[cx(e, 'tomada')].decapados[f]).toBe(50);
    expect(montagemDe(decapar(e, fase, f, -3)).caixas[cx(e, 'tomada')].decapados[f]).toBe(0);
    const q = decapar(e, fase, 'C1:fase:0@quadro', 12);
    expect(montagemDe(q).quadro.decapados['C1:fase:0@quadro']).toBe(12);
    expect(decapar(q, fase, 'C1:fase:0@quadro', 12)).toBe(q);
  });

  it('ligar: mesmo lugar, borne que existe, no maximo 2 fios por borne; religar muda de borne; desligar e apertar', () => {
    let e = colocarModulo(fios6(), cx(fios6(), 'tomada'), 'tomada');
    const t = cx(e, 'tomada');
    const [ff, fn, ft] = ['fase', 'neutro', 'terra'].map((x) => fio(e, 'C2', x, t));
    expect(ligar(e, fase, ff, mod(t, 'X'))).toBe(e); // borne nao existe
    expect(ligar(e, fase, ff, mod(cx(e, 'luz'), 'F'))).toBe(e); // outra caixa
    expect(ligar(e, fase, ff, 'barra-terra:1')).toBe(e); // ponta da caixa no quadro
    expect(ligar(e, fase, 'C2:fase:0@quadro', mod(t, 'F'))).toBe(e);
    e = ligar(e, fase, ff, mod(t, 'F'));
    expect(ligar(e, fase, ff, mod(t, 'F'))).toBe(e);
    e = ligar(ligar(e, fase, fn, mod(t, 'F')), fase, ft, mod(t, 'F'));
    expect(MAX_FIOS_POR_BORNE).toBe(2);
    expect(montagemDe(e).caixas[t].ligacoes.map((l) => l.fio)).toEqual([ff, fn]); // o terceiro nao entrou
    e = ligar(e, fase, fn, mod(t, 'N')); // muda de borne
    expect(montagemDe(e).caixas[t].ligacoes.map((l) => [l.fio, l.borne])).toEqual([[ff, mod(t, 'F')], [fn, mod(t, 'N')]]);
    e = apertar(e, mod(t, 'F'));
    expect(apertar(e, mod(t, 'F'))).toBe(e);
    expect(apertar(e, mod(t, 'PE'))).toBe(e);
    expect(montagemDe(e).caixas[t].ligacoes.map((l) => l.apertado)).toEqual([true, false]);
    e = desligar(e, fn);
    expect(desligar(e, fn)).toBe(e);
    expect(montagemDe(e).caixas[t].ligacoes.map((l) => l.fio)).toEqual([ff]);
  });

  it('pendencias: modulo, borne vazio com ponta solta e parafuso (nao cobra aperto, decape nem norma)', () => {
    let e = irParaEtapa(fios6(), 'modulos');
    const t = cx(e, 'tomada');
    expect(progressoEtapa(e, fase)).toMatchObject({ feitos: 0, total: 4 });
    expect(pendenciasModulos(e, fase).map((p) => p.texto)).toContain('Colocar o módulo: Tomada 120 cm');
    e = colocarModulo(e, t, 'tomada');
    expect(pendenciasModulos(e, fase).filter((p) => p.id === pt(e, 'tomada').id).map((p) => p.texto)).toEqual(['Ligar os fios: Tomada 120 cm (3 bornes vazios)', 'Parafusar o módulo: Tomada 120 cm']);
    // Fase no N, neutro no F, terra no PE, nada apertado nem descascado: a etapa nao cobra.
    e = ligar(ligar(ligar(e, fase, fio(e, 'C2', 'fase', t), mod(t, 'N')), fase, fio(e, 'C2', 'neutro', t), mod(t, 'F')), fase, fio(e, 'C2', 'terra', t), mod(t, 'PE'));
    e = fixarModulo(e, t);
    expect(pendenciasModulos(e, fase).some((p) => p.id === pt(e, 'tomada').id)).toBe(false);
    expect(progressoEtapa(e, fase)).toMatchObject({ feitos: 1, total: 4 });
    expect(concluirEtapa(e, fase)).toBe(e);
    const pronto = modulosExemplo(e, fase);
    expect(progressoEtapa(pronto, fase)).toEqual({ feitos: 4, total: 4, pendencias: [] });
    expect(etapaAtual(concluirEtapa(pronto, fase)).id).toBe('quadro');
  });

  it('interruptor com fase e retorno ligados esta pronto (neutro e terra ficam no fundo da caixa)', () => {
    let e = irParaEtapa(fios6(), 'modulos');
    const i = cx(e, 'interruptor');
    e = colocarModulo(e, i, 'interruptor-simples');
    e = fixarModulo(certo(certo(e, fio(e, 'C1', 'fase', i), mod(i, 'L')), fio(e, 'C1', 'retorno', i), mod(i, 'R')), i);
    expect(pendenciasModulos(e, fase).some((p) => p.id === pt(e, 'interruptor').id)).toBe(false);
  });

  it('tomada de circuito sem terra: o PE vazio nao trava a etapa (o motor cobra o terra)', () => {
    const e = irParaEtapa(modulosExemplo(fiosExemplo(dimensionarExemplo(montarExemplo(novo(), fase), fase, CIRCUITOS_COM_ERROS), fase, CIRCUITOS_COM_ERROS), fase), 'modulos');
    expect(pendenciasModulos(e, fase)).toEqual([]);
    expect(bornesDaCaixa(e, cx(e, 'tomada')).length).toBe(3);
    expect(montagemDe(e).caixas[cx(e, 'tomada')].ligacoes.length).toBe(2);
  });
});

describe('etapa 8: quadro', () => {
  it('encaixa no trilho sem sobrepor nem sair dele; ids Q1, Q2...; valida o componente', () => {
    let e = fios6();
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 3, correnteA: 10 }, 0)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10, curva: 'D' }, 0)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 0 }, 0)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'contator', correnteA: 10 }, 0)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10 }, -1)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10 }, 1.5)).toBe(e);
    expect(encaixarComponente(e, { tipo: 'dr', correnteA: 40 }, QUADRO_PADRAO.modulosDin - 1)).toBe(e); // 2 modulos nao cabem
    e = encaixarComponente(e, { tipo: 'dr', correnteA: 40 }, 0);
    expect(encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10 }, 1)).toBe(e); // em cima do DR
    e = encaixarComponente(e, { tipo: 'disjuntor', correnteA: 10 }, 2);
    expect(montagemDe(e).quadro.trilho).toEqual([
      { posicao: 0, componente: { tipo: 'dr', polos: 2, correnteA: 40, sensibilidadeMa: 30, id: 'Q1' } },
      { posicao: 2, componente: { tipo: 'disjuntor', polos: 1, correnteA: 10, curva: 'C', id: 'Q2' } },
    ]);
    e = encaixarComponente(e, { tipo: 'idr', correnteA: 32 }, 3);
    expect(montagemDe(e).quadro.trilho[2].componente).toEqual({ tipo: 'idr', polos: 2, correnteA: 32, curva: 'C', sensibilidadeMa: 30, id: 'Q3' });
  });

  it('remover leva as ligacoes e a etiqueta; etiqueta so de circuito que existe ou geral; tampa', () => {
    let e = encaixarComponente(fios6(), { tipo: 'disjuntor', polos: 1, correnteA: 10 }, 0);
    e = certo(e, 'C1:fase:0@quadro', 'dj:Q1:out');
    e = certo(e, 'C1:neutro:0@quadro', 'barra-neutro:1');
    expect(etiquetar(e, 'Q1', 'C9')).toBe(e);
    expect(etiquetar(e, 'Q9', 'C1')).toBe(e);
    e = etiquetar(e, 'Q1', 'C1');
    expect(etiquetar(e, 'Q1', 'C1')).toBe(e);
    expect(montagemDe(etiquetar(e, 'Q1', 'geral')).quadro.etiquetas).toEqual({ Q1: 'geral' });
    expect(montagemDe(etiquetar(e, 'Q1', null)).quadro.etiquetas).toEqual({});
    const sem = removerComponente(e, 'Q1');
    expect(montagemDe(sem).quadro).toMatchObject({ trilho: [], etiquetas: {}, ligacoes: [{ fio: 'C1:neutro:0@quadro', borne: 'barra-neutro:1', apertado: true }] });
    expect(removerComponente(sem, 'Q1')).toBe(sem);
    const f = fecharTampa(e);
    expect(montagemDe(f).quadro.tampa).toBe(true);
    expect(fecharTampa(f)).toBe(f);
    expect(montagemDe(abrirTampa(f)).quadro.tampa).toBe(false);
    expect(abrirTampa(e)).toBe(e);
  });

  it('pendencias: toda ponta do quadro ligada (nao cobra disjuntor certo, aperto nem tampa)', () => {
    let e = irParaEtapa(comModulos(), 'quadro');
    expect(progressoEtapa(e, fase)).toMatchObject({ feitos: 0, total: 3 });
    expect(pendenciasQuadro(e, fase).map((p) => p.texto)).toEqual(['Ligar no quadro: C1 (fase, neutro, terra)', 'Ligar no quadro: C2 (fase, neutro, terra)', 'Ligar no quadro: C3 (fase, neutro, terra)']);
    e = encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10 }, 0);
    e = ligar(ligar(ligar(e, fase, 'C1:fase:0@quadro', 'dj:Q1:out'), fase, 'C1:neutro:0@quadro', 'barra-neutro:1'), fase, 'C1:terra:0@quadro', 'barra-terra:1');
    expect(progressoEtapa(e, fase)).toMatchObject({ feitos: 1, total: 3 });
    expect(concluirEtapa(e, fase)).toBe(e);
    const pronto = quadroExemplo(e, fase);
    expect(progressoEtapa(pronto, fase)).toEqual({ feitos: 3, total: 3, pendencias: [] });
    expect(etapaAtual(concluirEtapa(pronto, fase)).id).toBe('testar');
  });

  it('montagem certa do exemplo: DR 40 A geral a esquerda, disjuntores C dimensionados, etiquetas e tampa', () => {
    const q = montagemDe(montado()).quadro;
    expect(q.trilho.map((t) => [t.posicao, t.componente.tipo, t.componente.correnteA])).toEqual([[0, 'dr', 40], [2, 'disjuntor', 10], [3, 'disjuntor', 16], [4, 'disjuntor', 32]]);
    expect(q.etiquetas).toEqual({ Q1: 'geral', Q2: 'C1', Q3: 'C2', Q4: 'C3' });
    expect(q.tampa).toBe(true);
    expect(q.ligacoes.every((l) => l.apertado && q.decapados[l.fio] === DECAPE_EXEMPLO_MM)).toBe(true);
    // DR proprio vira DDR (idr) a esquerda do DR geral; sem DR, disjuntor antes de tudo.
    let e = definirDR(definirDR(montado(), 'C2', 'proprio'), 'C1', 'nenhum');
    e = quadroExemplo(e, fase);
    expect(montagemDe(e).quadro.trilho.map((t) => t.componente.tipo)).toEqual(['disjuntor', 'idr', 'dr', 'disjuntor']);
    expect(montagemDe(e).quadro.ligacoes.find((l) => l.fio === 'C2:neutro:0@quadro').borne).toBe('dj:Q2:out:2');
    expect(resultadoDoTeste(e, fase, regras).falhas.map((f) => [f.regra, f.circuitoId])).toEqual([['dr_area_molhada', 'C1']]);
  });
});

describe('instalacaoMontada: o motor usa o que esta instalado', () => {
  it('disjuntor, curva e DR vem do trilho (pente: o DR protege os disjuntores a direita dele)', () => {
    const inst = instalacaoMontada(montado(), fase);
    expect(inst.circuitos.map((c) => [c.id, c.disjuntorA, c.curva, c.temDR, c.drGeral, c.drSensibilidadeMa])).toEqual([
      ['C1', 10, 'C', true, true, 30], ['C2', 16, 'C', true, true, 30], ['C3', 32, 'C', true, true, 30],
    ]);
    // Disjuntor do C3 movido para antes do DR: sem DR; 25 A no lugar dos 32 A dimensionados.
    let e = removerComponente(montado(), 'Q4');
    e = encaixarComponente(removerComponente(e, 'Q1'), { tipo: 'disjuntor', polos: 1, correnteA: 25, curva: 'B' }, 5);
    const novoId = montagemDe(e).quadro.trilho.find((t) => t.posicao === 5).componente.id;
    expect(novoId).toBe('Q4'); // id = maior que sobrou + 1
    e = certo(e, 'C3:fase:0@quadro', `dj:${novoId}:out`);
    const c3 = instalacaoMontada(e, fase).circuitos.find((c) => c.id === 'C3');
    expect([c3.disjuntorA, c3.curva, c3.temDR, c3.drGeral, c3.drSensibilidadeMa]).toEqual([25, 'B', false, false, undefined]);
    expect(e.instalacao.circuitos.find((c) => c.id === 'C3').disjuntorA).toBe(32); // a prancheta nao muda
  });

  it('DR com um circuito so nao e "geral"; DDR protege o proprio circuito; fase solta deixa o dimensionado', () => {
    let e = encaixarComponente(fios6(), { tipo: 'dr', correnteA: 25 }, 0);
    e = encaixarComponente(e, { tipo: 'disjuntor', correnteA: 10 }, 2); // Q2, no DR
    e = encaixarComponente(e, { tipo: 'idr', correnteA: 16 }, 3); // Q3
    e = certo(certo(e, 'C1:fase:0@quadro', 'dj:Q2:out'), 'C2:fase:0@quadro', 'dj:Q3:out:1');
    const [c1, c2, c3] = instalacaoMontada(e, fase).circuitos;
    expect([c1.temDR, c1.drGeral, c1.disjuntorA]).toEqual([true, false, 10]);
    expect([c2.temDR, c2.drGeral, c2.disjuntorA, c2.polos]).toEqual([true, false, 16, 1]);
    expect(c3).toEqual(instalacaoMontada(fios6(), fase).circuitos[2]);
    // Fase direto na saida do DR: protegido pelo DR, sem disjuntor (fica o dimensionado).
    const d = certo(e, 'C3:fase:0@quadro', 'dj:Q1:out:1');
    expect(protecaoDosCircuitos(d, fase).get('C3')).toMatchObject({ protecao: null, dr: { id: 'Q1' } });
    expect(instalacaoMontada(d, fase).circuitos[2]).toMatchObject({ disjuntorA: 32, temDR: true });
    expect(regrasDe(verificarMontagem(d, fase, regras).filter((f) => f.circuitoId === 'C3'))).toContain('montagem_disjuntor');
  });
});

describe('verificarMontagem: regras da tabela do contrato', () => {
  const erros = () => montarExemploMontagemComErros(novo(), fase);
  const resultadoErros = () => resultadoDoTeste(erros(), fase, regras);

  it.each([
    ['montagem_aperto', 'aquecimento'],
    ['montagem_decape', 'aquecimento'],
    ['montagem_decape', 'choque'],
    ['montagem_polaridade', 'fora_da_norma'],
    ['montagem_terra', 'choque'],
    ['montagem_interruptor', 'fora_da_norma'],
    ['montagem_curto', 'desarme'],
    ['montagem_disjuntor', 'incompleto'],
    ['dr_area_molhada', 'choque'],
    ['disjuntor_desarme', 'desarme'], // disjuntor instalado (20 A) diferente do dimensionado (32 A): vale o instalado
    ['montagem_modulo', 'incompleto'],
    ['montagem_tomada', 'fora_da_norma'],
    ['montagem_dr', 'desarme'],
    ['montagem_solto', 'incompleto'],
  ])('montagem-erros: %s (%s)', (regra, tipo) => {
    expect(resultadoErros().falhas.some((f) => f.regra === regra && f.tipo === tipo)).toBe(true);
  });

  it('montagem-erros: sem espelho, sem etiqueta e tampa aberta sao avisos (boa pratica)', () => {
    const r = resultadoErros();
    const acab = r.avisos.filter((a) => a.regra === 'montagem_acabamento');
    expect(acab.every((a) => a.tipo === 'boa_pratica')).toBe(true);
    expect(acab.map((a) => a.mensagem).join('\n')).toMatch(/sem espelho[\s\S]*sem etiqueta[\s\S]*tampa/);
    expect(r.falhas.some((f) => f.regra === 'montagem_acabamento')).toBe(false);
    // Todas as regras da montagem aparecem no exemplo de erros.
    expect([...regrasDe([...r.falhas, ...r.avisos])].filter((x) => x.startsWith('montagem_')).sort()).toEqual([...REGRAS_MONTAGEM].sort());
    expect(r.aprovado).toBe(false);
  });

  it('a referencia montada nao tem falha nem aviso da montagem', () => {
    expect(verificarMontagem(montado(), fase, regras)).toEqual([]);
    const r = resultadoDoTeste(montado(), fase, regras);
    expect(r).toMatchObject({ aprovado: true, falhas: [], avisos: [] });
  });

  it('so acabamento errado: avisos, mas aprovada', () => {
    let e = abrirTampa(etiquetar(montado(), 'Q2', null));
    const r = resultadoDoTeste(e, fase, regras);
    expect(r.aprovado).toBe(true);
    expect(r.avisos.map((a) => a.regra)).toEqual(['montagem_acabamento', 'montagem_acabamento']);
    e = etiquetar(montado(), 'Q2', 'C3');
    expect(resultadoDoTeste(e, fase, regras).avisos[0].mensagem).toMatch(/etiqueta do Q2 diz C3, mas ele alimenta C1/);
  });

  it('nada montado: cada caixa sem modulo e cada circuito sem disjuntor', () => {
    const f = verificarMontagem(fios6(), fase, regras);
    expect(f.filter((x) => x.regra === 'montagem_modulo').length).toBe(4);
    expect(f.filter((x) => x.regra === 'montagem_disjuntor').map((x) => x.circuitoId)).toEqual(['C1', 'C2', 'C3']);
    expect(f.filter((x) => x.regra === 'montagem_terra').length).toBe(3); // terra solto no quadro
    expect(f.filter((x) => x.regra === 'montagem_solto').length).toBe(3); // neutro solto no quadro
  });

  // Casos pontuais: monta tudo certo e estraga uma coisa so.
  const caixaCom = (tipoPonto, modulo, ligacoes, extra = (e) => e) => {
    let e = montado();
    const c = cx(e, tipoPonto);
    const cid = pt(e, tipoPonto).circuitoId;
    e = colocarModulo(removerModulo(e, c), c, modulo);
    for (const [funcao, borne, mm] of ligacoes) e = certo(e, fio(e, cid, funcao, c), mod(c, borne), mm);
    return extra(encaixarEspelho(fixarModulo(e, c), c));
  };
  const falhasDe = (e) => verificarMontagem(e, fase, regras).filter((f) => f.tipo !== 'boa_pratica');

  it('decape: dentro da folga passa; pouco cobre aquece; demais no terra nao da choque', () => {
    const tom = (mmFase, mmTerra = 11) => caixaCom('tomada', { tipo: 'tomada', correnteA: 20 }, [['fase', 'F', mmFase], ['neutro', 'N'], ['terra', 'PE', mmTerra]]);
    expect(falhasDe(tom(8))).toEqual([]);
    expect(falhasDe(tom(14))).toEqual([]);
    expect(falhasDe(tom(7.5)).map((f) => [f.regra, f.tipo, f.pontoId, f.circuitoId])).toEqual([['montagem_decape', 'aquecimento', 'tomada-1', 'C2']]);
    expect(falhasDe(tom(14.5)).map((f) => [f.regra, f.tipo])).toEqual([['montagem_decape', 'choque']]);
    expect(falhasDe(tom(11, 25))).toEqual([]);
  });

  it('bocal: fase/neutro invertidos (rosca energizada) e fase direto na lampada comandada', () => {
    const inv = caixaCom('luz', 'bocal', [['neutro', 'F'], ['retorno', 'N']]);
    expect(falhasDe(inv).map((f) => f.mensagem)).toEqual([expect.stringMatching(/rosca fica energizada/)]);
    // Retorno e terra no mesmo borne: curto quando o interruptor liga.
    const terra = caixaCom('luz', 'bocal', [['retorno', 'F'], ['neutro', 'N'], ['terra', 'F']]);
    expect([...regrasDe(falhasDe(terra))].sort()).toEqual(['montagem_curto', 'montagem_terra']);
    const direto = caixaCom('luz', 'bocal', [['fase', 'F'], ['neutro', 'N']]);
    expect(falhasDe(direto).map((f) => f.regra)).toEqual(['montagem_interruptor']);
    expect(falhasDe(caixaCom('luz', 'plafon', [['retorno', 'F'], ['neutro', 'N'], ['terra', 'PE']]))).toEqual([]);
  });

  it('terra: fase no PE energiza a carcaca; neutro no PE; PE vazio com o terra solto', () => {
    const fasePE = caixaCom('tomada', { tipo: 'tomada', correnteA: 20 }, [['fase', 'PE'], ['neutro', 'N'], ['terra', 'F']]);
    expect(falhasDe(fasePE).filter((f) => f.regra === 'montagem_terra').map((f) => f.mensagem).join(' ')).toMatch(/carcaça do aparelho fica energizada/);
    const neutroPE = caixaCom('chuveiro', 'chuveiro', [['fase', 'F'], ['neutro', 'PE']]);
    expect(falhasDe(neutroPE).map((f) => f.mensagem).join(' ')).toMatch(/neutro foi ligado no borne de terra[\s\S]*terra chegou na caixa/);
    // Chuveiro com F e N trocados nao e falha (carga resistiva).
    expect(falhasDe(caixaCom('chuveiro', 'chuveiro', [['fase', 'N'], ['neutro', 'F'], ['terra', 'PE']]))).toEqual([]);
  });

  it('interruptor paralelo usado como simples (comum + um retorno) passa; neutro no interruptor nao', () => {
    expect(falhasDe(caixaCom('interruptor', 'interruptor-paralelo', [['fase', 'C'], ['retorno', 'R2']]))).toEqual([]);
    expect(falhasDe(caixaCom('interruptor', 'interruptor-simples', [['retorno', 'L'], ['fase', 'R']]))).toEqual([]);
    // Neutro e retorno no interruptor: a luz nunca acende, mas nao e curto (a fase nao passa por ele).
    const neutro = caixaCom('interruptor', 'interruptor-simples', [['neutro', 'L'], ['retorno', 'R']]);
    expect(falhasDe(neutro).map((f) => f.regra)).toEqual(['montagem_interruptor']);
    const curto = caixaCom('interruptor', 'interruptor-simples', [['fase', 'L'], ['neutro', 'R']]);
    expect(falhasDe(curto).map((f) => f.regra)).toEqual(['montagem_interruptor', 'montagem_curto']);
  });

  it('curto: fase e neutro no mesmo borne; o disjuntor do circuito desarma no teste', () => {
    const e = irParaEtapa(caixaCom('tomada', { tipo: 'tomada', correnteA: 20 }, [['fase', 'F'], ['neutro', 'F'], ['terra', 'PE']]), 'testar');
    const f = falhasDe(e);
    expect(f.map((x) => [x.regra, x.tipo, x.circuitoId])).toContainEqual(['montagem_curto', 'desarme', 'C2']);
    const { e: lig } = ligarTudo(e);
    expect(testeDe(lig).disjuntores).toEqual({ C1: 'ligado', C2: 'desarmado', C3: 'ligado' });
  });

  it('tomada: carga acima de 10 A pede 20 A; tomada de 20 A num disjuntor de 25 A tambem falha', () => {
    let e = caixaCom('tomada', { tipo: 'tomada', correnteA: 10 }, [['fase', 'F'], ['neutro', 'N'], ['terra', 'PE']]);
    e = quadroExemplo(atualizarCircuito(e, 'C2', { disjuntorA: 10 }), fase);
    expect(falhasDe(e)).toEqual([]);
    const carga = { ...e, instalacao: { ...e.instalacao, pontos: e.instalacao.pontos.map((p) => (p.tipo === 'tomada' ? { ...p, potenciaVA: 2500 } : p)) } };
    expect(falhasDe(carga).map((f) => f.mensagem)).toEqual([expect.stringMatching(/tomada de 10 A para 11,4 A de carga/)]);
    const vinte = quadroExemplo(atualizarCircuito(caixaCom('tomada', { tipo: 'tomada', correnteA: 20 }, [['fase', 'F'], ['neutro', 'N'], ['terra', 'PE']]), 'C2', { disjuntorA: 25 }), fase);
    expect(falhasDe(vinte).map((f) => f.regra)).toEqual(['montagem_tomada']);
    const semRegra = verificarMontagem(vinte, fase, { ...regras, montagem: { ...regras.montagem, tomada: { ...regras.montagem.tomada, naoMenorQueDisjuntor: false } } });
    expect(semRegra.filter((f) => f.regra === 'montagem_tomada')).toEqual([]);
  });

  it('quadro: fase na barra, neutro na entrada, terra no disjuntor, neutro na barra de terra, 2P e DPS', () => {
    const base = () => {
      let e = comModulos();
      e = encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10 }, 0); // Q1 C1
      e = encaixarComponente(e, { tipo: 'disjuntor', polos: 2, correnteA: 16 }, 1); // Q2 C2 (2P)
      e = encaixarComponente(e, { tipo: 'idr', correnteA: 32 }, 3); // Q3 C3
      e = encaixarComponente(e, { tipo: 'dps' }, 5); // Q4
      for (const [q, c] of [['Q1', 'C1'], ['Q2', 'C2'], ['Q3', 'C3']]) e = etiquetar(e, q, c);
      return fecharTampa(e);
    };
    const montar = (lig) => lig.reduce((e, [f, b]) => certo(e, f, b), base());
    const ok = montar([
      ['C1:fase:0@quadro', 'dj:Q1:out'], ['C1:neutro:0@quadro', 'barra-neutro:1'], ['C1:terra:0@quadro', 'barra-terra:1'],
      ['C2:fase:0@quadro', 'dj:Q2:out:1'], ['C2:neutro:0@quadro', 'dj:Q2:out:2'], ['C2:terra:0@quadro', 'dj:Q4:pe'],
      ['C3:fase:0@quadro', 'dj:Q3:out:1'], ['C3:neutro:0@quadro', 'dj:Q3:out:2'], ['C3:terra:0@quadro', 'barra-terra:2'],
    ]);
    expect(verificarMontagem(ok, fase, regras)).toEqual([]);
    const troca = (de, para) => (e) => certo(e, de, para);
    const falhas = (fn) => falhasDe(fn(ok)).map((f) => [f.regra, f.tipo, f.circuitoId]);
    expect(falhas(troca('C1:fase:0@quadro', 'barra-neutro:5'))).toEqual([['montagem_curto', 'desarme', 'C1']]);
    expect(falhas(troca('C1:fase:0@quadro', 'dj:Q1:in'))).toEqual([['montagem_disjuntor', 'incompleto', 'C1']]);
    expect(falhas(troca('C1:neutro:0@quadro', 'dj:Q1:in'))).toEqual([['montagem_curto', 'desarme', 'C1']]);
    expect(falhas(troca('C1:terra:0@quadro', 'dj:Q1:out'))).toContainEqual(['montagem_curto', 'desarme', 'C1']);
    expect(falhas(troca('C1:neutro:0@quadro', 'barra-terra:6'))).toEqual([['montagem_terra', 'choque', 'C1']]);
    expect(falhas((e) => certo(certo(e, 'C2:fase:0@quadro', 'dj:Q2:out:2'), 'C2:neutro:0@quadro', 'dj:Q2:out:1'))).toEqual(expect.arrayContaining([['montagem_polaridade', 'fora_da_norma', 'C2'], ['montagem_curto', 'desarme', 'C2']]));
    expect(falhas(troca('C3:neutro:0@quadro', 'barra-neutro:4'))).toEqual([['montagem_dr', 'desarme', 'C3']]);
    expect(falhas(troca('C2:fase:0@quadro', 'dj:Q4:in'))).toEqual([['montagem_disjuntor', 'incompleto', 'C2']]);
    expect(falhas((e) => desligar(e, 'C3:terra:0@quadro'))).toEqual([['montagem_terra', 'choque', 'C3']]);
    expect(falhas((e) => desligar(e, 'C1:neutro:0@quadro'))).toEqual([['montagem_solto', 'incompleto', 'C1']]);
  });
});

describe('teste (etapa 9) com a montagem', () => {
  it('fluxo completo do banheiro, etapa por etapa, ate aprovado (a montagem pelas funcoes provisórias)', () => {
    let e = avancarEtapa(novo());
    const passo = (fn, id) => {
      e = fn(e);
      expect(etapaAtual(e).id).toBe(id);
      expect(progressoEtapa(e, fase).pendencias).toEqual([]);
      e = concluirEtapa(e, fase);
    };
    passo((k) => montarExemplo(k, fase), 'marcar-pontos'); // marca, chumba e traca de uma vez
    expect(etapaAtual(e).id).toBe('caixinhas');
    e = concluirEtapa(concluirEtapa(e, fase), fase);
    passo((k) => dimensionarExemplo(k, fase), 'dimensionar');
    passo((k) => fiosExemplo(k, fase), 'fios');
    expect(etapaAtual(e).id).toBe('modulos');
    expect(concluirEtapa(e, fase)).toBe(e); // nada montado: nao avanca
    passo((k) => modulosExemplo(k, fase), 'modulos');
    expect(concluirEtapa(e, fase)).toBe(e);
    passo((k) => quadroExemplo(k, fase), 'quadro');
    expect(etapaAtual(e).id).toBe('testar');
    const { e: lig, r } = ligarTudo(e);
    expect(r.aprovado).toBe(true);
    const fx = efeitosDoTeste(lig, fase, r);
    expect(fx.luzesAcesas).toEqual([pt(lig, 'luz').id]);
    expect(fx.chuveiros[pt(lig, 'chuveiro').id]).toMatchObject({ energizado: true, agua: true });
    const av = avaliarObra(lig, fase, regras, 10 * 60);
    expect(av.pontuacao).toMatchObject({ aprovado: true, seguranca: 100, custo: 100, tempo: 100, final: 100 });
    expect(av.referencia).toBe(av.material.total);
  });

  it('montagem com erros: luz nao acende, chuveiro desarma (20 A) e faisca onde da choque', () => {
    const { e, r } = ligarTudo(irParaEtapa(montarExemploMontagemComErros(novo(), fase), 'testar'));
    const fx = efeitosDoTeste(e, fase, r);
    expect(fx.luzesAcesas).toEqual([]);
    expect(testeDe(e).disjuntores.C3).toBe('desarmado');
    expect(fx.chuveiros[pt(e, 'chuveiro').id].agua).toBe(false);
  });

  it('erros de projeto com a montagem certa: as falhas sao so as do motor', () => {
    const r = resultadoDoTeste(montarExemploComErrosMontado(novo(), fase), fase, regras);
    expect(r.falhas.every((f) => !f.regra.startsWith('montagem_'))).toBe(true);
    expect([...new Set(r.falhas.map((f) => f.tipo))].sort()).toEqual(['aquecimento', 'choque', 'fora_da_norma']);
  });
});

describe('custo com os componentes instalados', () => {
  it('modulos, suportes e espelhos montados e componentes do trilho, com os precos do catalogo', () => {
    const m = custoMaterial(montado(), fase, regras);
    const item = (g, k) => m.itens.find((i) => i.grupo === g && i.chave === k);
    const cat = regras.montagem.catalogo;
    expect(item('modulo', 'tomada-20')).toMatchObject({ quantidade: 1, precoUnitario: cat.modulos.tomada.precoPorCorrente['20'] });
    expect(item('modulo', 'bocal').precoUnitario).toBe(cat.modulos.bocal.preco);
    expect(item('acabamento', 'suporte-4x2').quantidade).toBe(2); // tomada e interruptor
    expect(item('acabamento', 'suporte-4x4')).toBeUndefined(); // o chuveiro nao usa suporte
    expect(item('acabamento', 'espelho-4x4').quantidade).toBe(1); // espelho com saida de fio do chuveiro
    expect(item('disjuntor', '1P-C-10').precoUnitario).toBe(cat.quadro.disjuntor.precos['1'].C['10']);
    expect(item('dr', 'dr-40').precoUnitario).toBe(cat.quadro.dr.precos['40']);
    expect(custoReferencia(fase, regras)).toBe(m.total);
    // Sem espelho: sai do material. DDR e DPS tambem entram.
    let e = removerModulo(montado(), cx(montado(), 'tomada'));
    e = encaixarComponente(encaixarComponente(e, { tipo: 'idr', correnteA: 32 }, 6), { tipo: 'dps' }, 8);
    const m2 = custoMaterial(e, fase, regras);
    expect(m2.itens.find((i) => i.chave === 'espelho-4x2').quantidade).toBe(1);
    expect(m2.itens.find((i) => i.chave === 'idr-32')).toMatchObject({ grupo: 'idr', precoUnitario: cat.quadro.idr.precos['32'] });
    expect(m2.itens.find((i) => i.chave === 'dps')).toMatchObject({ grupo: 'dps', precoUnitario: cat.quadro.dps.preco });
  });

  it('catalogo coerente: todo modulo tem preco e ponto; disjuntor 1P/2P B/C para toda corrente comercial; DR do exemplo', () => {
    const cat = regras.montagem.catalogo;
    for (const tipo of TIPOS_MODULO) {
      expect(cat.modulos[tipo]).toBeTruthy();
      expect(Object.values(regras.montagem.moduloPorPonto).flat()).toContain(tipo);
    }
    for (const polos of ['1', '2']) for (const curva of ['B', 'C']) {
      for (const a of regras.disjuntoresComerciaisA) expect(cat.quadro.disjuntor.precos[polos][curva][String(a)]).toBeGreaterThan(0);
    }
    expect(Object.keys(cat.quadro.dr.precos).map(Number)).toEqual(CORRENTES_DR_EXEMPLO);
    expect(regras.montagem.tomada.correntesA).toEqual([10, 20]);
    expect(regras.montagem.decape).toEqual({ idealMinMm: 10, idealMaxMm: 12, folgaMm: 2 });
  });
});

describe('salvamento com montagem (versao 2) e migracao da versao 1', () => {
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  const v1 = (estado, extra = {}) => ({ versao: 1, faseId: fase.id, tempoS: 90, finalizado: true, estado, ...extra });
  const semMontagem = (e) => {
    const { montagem, ...resto } = e;
    return resto;
  };

  it('salva e carrega a montagem', () => {
    const s = memoria();
    const e = montado();
    salvar(s, fase.id, { estado: e, tempoS: 10 });
    expect(JSON.parse(s.getItem(CHAVE_SAVE)).versao).toBe(VERSAO_SAVE);
    expect(carregar(s, fase.id).estado.montagem).toEqual(e.montagem);
  });

  it('save v1 no teste (etapa 7 antiga) vai para Ligar modulos, com montagem vazia e sem finalizar', () => {
    const s = memoria();
    const antigo = { ...semMontagem(fios6()), etapa: 6, teste: { geral: 'ligado', disjuntores: {}, testados: {}, interruptores: {}, tentativas: {} } };
    s.setItem(CHAVE_SAVE, JSON.stringify(v1(antigo)));
    const c = carregar(s, fase.id);
    expect(ETAPAS[c.estado.etapa].id).toBe('modulos');
    expect(c.estado.montagem).toEqual(criarMontagem());
    expect(c.estado.teste).toBeNull();
    expect(c.finalizado).toBe(false);
    expect(c.tempoS).toBe(90);
    expect(c.estado.instalacao).toEqual(antigo.instalacao);
    expect(progressoEtapa(c.estado, fase).total).toBe(4);
  });

  it('save v1 nas etapas 1 a 6 continua na mesma etapa; v1 invalido e versao desconhecida viram null', () => {
    const s = memoria();
    for (const [etapa, id] of [[0, 'pedido'], [3, 'eletrodutos'], [5, 'fios']]) {
      s.setItem(CHAVE_SAVE, JSON.stringify(v1({ ...semMontagem(fios6()), etapa })));
      expect(ETAPAS[carregar(s, fase.id).estado.etapa].id).toBe(id);
    }
    s.setItem(CHAVE_SAVE, JSON.stringify(v1({ ...semMontagem(fios6()), etapa: 7 })));
    expect(carregar(s, fase.id)).toBeNull(); // v1 so tinha 7 etapas (0 a 6)
    s.setItem(CHAVE_SAVE, JSON.stringify({ ...v1(fios6()), versao: 99 }));
    expect(carregar(s, fase.id)).toBeNull();
    expect(migrarSave(null)).toBeNull();
    const ja = { versao: VERSAO_SAVE, estado: {} };
    expect(migrarSave(ja)).toBe(ja);
    expect(migrarSave({ versao: 2, estado: { etapa: 3 } })).toEqual({ versao: VERSAO_SAVE, assinaturaFase: null, estado: { etapa: 3, etiquetas: {} } }); // v2 -> v3 -> v4 (rodada 11: etiquetas)
  });

  it('save v2 sem montagem ganha uma vazia; montagem estragada vira null', () => {
    const s = memoria();
    const gravar = (estado) => s.setItem(CHAVE_SAVE, JSON.stringify({ versao: VERSAO_SAVE, faseId: fase.id, tempoS: 1, estado }));
    gravar(semMontagem(fios6()));
    expect(carregar(s, fase.id).estado.montagem).toEqual(criarMontagem());
    const m = montado().montagem;
    const ruins = [
      [], 'x', { caixas: [], quadro: m.quadro }, { caixas: m.caixas, quadro: null },
      { ...m, quadro: { ...m.quadro, trilho: [{ posicao: 'a', componente: {} }] } },
      { ...m, quadro: { ...m.quadro, ligacoes: [{ fio: 1, borne: 'x' }] } },
      { ...m, caixas: { 'cx-a': { modulo: 'tomada', ligacoes: [] } } },
    ];
    for (const montagem of ruins) {
      gravar({ ...fios6(), montagem });
      expect(carregar(s, fase.id)).toBeNull();
    }
  });
});
