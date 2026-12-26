import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import faseBanheiro from '../fases/banheiro.json';
import referencia from './fixtures/banheiro-referencia.json';
import { testarInstalacao, areaCaboMm2, areaInternaEletrodutoMm2 } from '../motor/index.js';

// ---------- auxiliares ----------
const copia = (obj) => structuredClone(obj);
const ref = () => copia(referencia);
const testar = (inst, fase = faseBanheiro, r = regras) => testarInstalacao(inst, fase, r);
const falhasDa = (resultado, regra) => resultado.falhas.filter((f) => f.regra === regra);
const circuito = (inst, id) => inst.circuitos.find((c) => c.id === id);
const ponto = (inst, id) => inst.pontos.find((p) => p.id === id);
const condutor = (inst, cid, funcao) => circuito(inst, cid).condutores.find((k) => k.funcao === funcao);

function esperaFalha(inst, regra, tipo, fase) {
  const r = testar(inst, fase);
  const lista = falhasDa(r, regra);
  expect(lista.length, JSON.stringify(r.falhas, null, 2)).toBeGreaterThan(0);
  expect(r.aprovado).toBe(false);
  if (tipo) expect(lista.every((f) => f.tipo === tipo)).toBe(true);
  return lista;
}

function esperaSemFalha(inst, regra, fase) {
  const r = testar(inst, fase);
  expect(falhasDa(r, regra), JSON.stringify(r.falhas, null, 2)).toEqual([]);
  return r;
}

// ---------- instalacao de referencia ----------
describe('instalacao de referencia do banheiro', () => {
  it('sai aprovada, sem nenhuma falha', () => {
    const r = testar(ref());
    expect(r.falhas).toEqual([]);
    expect(r.aprovado).toBe(true);
  });

  it('devolve medidas calculadas (Ib do chuveiro = 25 A)', () => {
    const r = testar(ref());
    const c3 = r.medidas.circuitos.find((c) => c.id === '3');
    expect(c3.ibA).toBeCloseTo(25, 6);
    expect(c3.izA).toBe(32);
  });
});

// ---------- regra 1 e 2: secao minima ----------
describe('regra 1/2: secao minima', () => {
  it('iluminacao com 1,5 mm2 passa', () => {
    esperaSemFalha(ref(), 'secao_minima');
  });

  it('iluminacao com 1,0 mm2 falha', () => {
    const inst = ref();
    const c1 = circuito(inst, '1');
    c1.secaoMm2 = 1;
    c1.condutores.forEach((k) => (k.secaoMm2 = 1));
    const [f] = esperaFalha(inst, 'secao_minima', 'fora_da_norma');
    expect(f.circuitoId).toBe('1');
    expect(f.mensagem).toContain('1,5 mm²');
  });

  it('TUG com 2,5 mm2 passa e com 1,5 mm2 falha', () => {
    esperaSemFalha(ref(), 'secao_minima');
    const inst = ref();
    const c2 = circuito(inst, '2');
    c2.secaoMm2 = 1.5;
    c2.condutores.forEach((k) => (k.secaoMm2 = 1.5));
    esperaFalha(inst, 'secao_minima', 'fora_da_norma');
  });

  it('TUE com 2,5 mm2 respeita o minimo (mesmo que aqueca o fio do chuveiro)', () => {
    const inst = ref();
    const c3 = circuito(inst, '3');
    c3.secaoMm2 = 2.5;
    c3.condutores.forEach((k) => (k.secaoMm2 = 2.5));
    c3.disjuntorA = 25;
    esperaSemFalha(inst, 'secao_minima');
  });

  it('terra mais fino que o minimo no circuito de tomada falha', () => {
    const inst = ref();
    condutor(inst, '2', 'terra').secaoMm2 = 1.5;
    const [f] = esperaFalha(inst, 'secao_minima', 'fora_da_norma');
    expect(f.mensagem).toContain('o terra');
  });
});

// ---------- tipo de circuito (extra) ----------
describe('extra: tipo de ponto compativel com o circuito', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'tipo_circuito'));

  it('tomada ligada no circuito de iluminacao falha', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').circuitoId = '1';
    esperaFalha(inst, 'tipo_circuito', 'fora_da_norma');
  });

  it('chuveiro em circuito TUG falha', () => {
    const inst = ref();
    circuito(inst, '3').tipo = 'tug';
    esperaFalha(inst, 'tipo_circuito', 'fora_da_norma');
  });
});

// ---------- regra 3: circuito exclusivo ----------
describe('regra 3: carga acima de 10 A em circuito exclusivo', () => {
  it('chuveiro sozinho no circuito passa', () => esperaSemFalha(ref(), 'circuito_exclusivo'));

  it('chuveiro dividindo circuito com a tomada falha', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').circuitoId = '3';
    const [f] = esperaFalha(inst, 'circuito_exclusivo', 'fora_da_norma');
    expect(f.pontoId).toBe('chuveiro');
  });

  it('tomada de 9,1 A pode dividir circuito; de 11 A nao pode', () => {
    const fase = copia(faseBanheiro);
    fase.comodos.push({ id: 'sala', nome: 'Sala', areaMolhada: false });
    const base = ref();
    base.circuitos.push({
      id: '4', tipo: 'tug', disjuntorA: 20, temDR: false, secaoMm2: 2.5, comprimentoM: 10,
      condutores: [
        { funcao: 'fase', cor: 'preto', secaoMm2: 2.5 },
        { funcao: 'neutro', cor: 'azul-claro', secaoMm2: 2.5 },
        { funcao: 'terra', cor: 'verde', secaoMm2: 2.5 },
      ],
    });
    base.pontos.push(
      { id: 'tom-a', tipo: 'tomada', comodo: 'sala', alturaCm: 30, potenciaVA: 2000, circuitoId: '4' },
      { id: 'tom-b', tipo: 'tomada', comodo: 'sala', alturaCm: 30, potenciaVA: 100, circuitoId: '4' },
    );
    esperaSemFalha(base, 'circuito_exclusivo', fase);
    ponto(base, 'tom-a').potenciaVA = 2420; // 11 A
    esperaFalha(base, 'circuito_exclusivo', 'fora_da_norma', fase);
  });
});

// ---------- regra 4: Ib <= In <= Iz ----------
describe('regra 4: escolha do disjuntor (Ib <= In <= Iz)', () => {
  it('referencia passa em desarme e aquecimento', () => {
    esperaSemFalha(ref(), 'disjuntor_desarme');
    esperaSemFalha(ref(), 'fio_aquecimento');
  });

  it('Ib bem acima de In: chuveiro de 25 A com disjuntor de 16 A (1,56 x In) desarma', () => {
    const inst = ref();
    circuito(inst, '3').disjuntorA = 16;
    const [f] = esperaFalha(inst, 'disjuntor_desarme', 'desarme');
    expect(f.mensagem).toBe(
      'Circuito 3: chuveiro puxa 25,0 A, mas o disjuntor é de 16 A — ele vai desarmar com a carga ligada.',
    );
    esperaSemFalha(inst, 'disjuntor_sobrecarga');
  });

  it('Ib pouco acima de In: 25 A num disjuntor de 20 A (1,25 x In) reprova, mas nao promete desarme', () => {
    const inst = ref();
    circuito(inst, '3').disjuntorA = 20;
    const [f] = esperaFalha(inst, 'disjuntor_sobrecarga', 'aquecimento');
    expect(f.mensagem).toBe(
      'Circuito 3: chuveiro puxa 25,0 A e passa do disjuntor de 20 A, mas é pouco para ele desarmar — o circuito trabalha sobrecarregado.',
    );
    esperaSemFalha(inst, 'disjuntor_desarme');
  });

  it('Ib = In (25 A com disjuntor de 25 A) nao desarma', () => {
    const inst = ref();
    circuito(inst, '3').disjuntorA = 25;
    esperaSemFalha(inst, 'disjuntor_desarme');
    esperaSemFalha(inst, 'fio_aquecimento');
  });

  it('Ib > Iz: chuveiro em fio de 2,5 mm2 aquece', () => {
    const inst = ref();
    const c3 = circuito(inst, '3');
    c3.secaoMm2 = 2.5;
    c3.condutores.forEach((k) => (k.secaoMm2 = 2.5));
    c3.disjuntorA = 25;
    const [f] = esperaFalha(inst, 'fio_aquecimento', 'aquecimento');
    expect(f.mensagem).toBe(
      'Circuito 3: chuveiro puxa 25,0 A, mas o fio de 2,5 mm² aguenta 24 A — o fio vai aquecer.',
    );
  });

  it('In > Iz: disjuntor de 40 A em fio de 4 mm2 (32 A) aquece', () => {
    const inst = ref();
    circuito(inst, '3').disjuntorA = 40;
    const [f] = esperaFalha(inst, 'fio_aquecimento', 'aquecimento');
    expect(f.mensagem).toContain('40 A');
    expect(f.mensagem).toContain('32 A');
  });

  it('extra: disjuntor que nao existe no comercio (30 A) falha', () => {
    const inst = ref();
    circuito(inst, '3').disjuntorA = 30;
    esperaFalha(inst, 'disjuntor_comercial', 'fora_da_norma');
    esperaSemFalha(ref(), 'disjuntor_comercial');
  });

  it('extra: secao sem capacidade tabelada falha', () => {
    const inst = ref();
    const c3 = circuito(inst, '3');
    c3.secaoMm2 = 16;
    c3.condutores.forEach((k) => (k.secaoMm2 = 16));
    esperaFalha(inst, 'secao_tabelada', 'fora_da_norma');
  });

  it('tensao e parametro da fase: o mesmo chuveiro em 127 V desarma e aquece', () => {
    const fase127 = { ...copia(faseBanheiro), tensaoV: 127 };
    esperaFalha(ref(), 'disjuntor_desarme', 'desarme', fase127);
    esperaFalha(ref(), 'fio_aquecimento', 'aquecimento', fase127);
  });
});

// ---------- terra ----------
describe('choque: condutor terra em todos os circuitos', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'terra_obrigatorio'));

  it('TUG sem terra falha com tipo choque', () => {
    const inst = ref();
    const c2 = circuito(inst, '2');
    c2.condutores = c2.condutores.filter((k) => k.funcao !== 'terra');
    const [f] = esperaFalha(inst, 'terra_obrigatorio', 'choque');
    expect(f.circuitoId).toBe('2');
  });

  it('TUE do chuveiro sem terra falha', () => {
    const inst = ref();
    const c3 = circuito(inst, '3');
    c3.condutores = c3.condutores.filter((k) => k.funcao !== 'terra');
    esperaFalha(inst, 'terra_obrigatorio', 'choque');
  });

  it('iluminacao sem terra falha', () => {
    const inst = ref();
    const c1 = circuito(inst, '1');
    c1.condutores = c1.condutores.filter((k) => k.funcao !== 'terra');
    const [f] = esperaFalha(inst, 'terra_obrigatorio', 'choque');
    expect(f.circuitoId).toBe('1');
  });
});

// ---------- regra 5: DR ----------
describe('regra 5: DR de 30 mA nos circuitos do banheiro', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'dr_area_molhada'));

  it('circuito do banheiro sem DR falha com tipo choque', () => {
    const inst = ref();
    circuito(inst, '1').temDR = false;
    const [f] = esperaFalha(inst, 'dr_area_molhada', 'choque');
    expect(f.circuitoId).toBe('1');
  });

  it('DR de 300 mA no banheiro falha', () => {
    const inst = ref();
    circuito(inst, '2').drSensibilidadeMa = 300;
    esperaFalha(inst, 'dr_area_molhada', 'choque');
  });

  it('circuito que nao atende area molhada pode ficar sem DR', () => {
    const fase = copia(faseBanheiro);
    fase.comodos.push({ id: 'corredor', nome: 'Corredor', areaMolhada: false });
    const inst = ref();
    inst.circuitos.push({
      id: '4', tipo: 'tug', disjuntorA: 16, temDR: false, secaoMm2: 2.5, comprimentoM: 12,
      condutores: [
        { funcao: 'fase', cor: 'vermelho', secaoMm2: 2.5 },
        { funcao: 'neutro', cor: 'azul-claro', secaoMm2: 2.5 },
        { funcao: 'terra', cor: 'verde-amarelo', secaoMm2: 2.5 },
      ],
    });
    inst.pontos.push({ id: 'tom-corredor', tipo: 'tomada', comodo: 'corredor', alturaCm: 30, potenciaVA: 100, circuitoId: '4' });
    const r = testar(inst, fase);
    expect(r.falhas).toEqual([]);
    expect(r.aprovado).toBe(true);
  });
});

// ---------- regra 6: cores ----------
describe('regra 6: cores dos condutores', () => {
  it('referencia passa (terra verde e verde-amarelo)', () => esperaSemFalha(ref(), 'cor_condutor'));

  it('aceita grafias como "Verde/Amarelo" e "Azul Claro"', () => {
    const inst = ref();
    condutor(inst, '2', 'terra').cor = 'Verde/Amarelo';
    condutor(inst, '2', 'neutro').cor = 'Azul Claro';
    esperaSemFalha(inst, 'cor_condutor');
  });

  it('neutro preto falha', () => {
    const inst = ref();
    condutor(inst, '2', 'neutro').cor = 'preto';
    const [f] = esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
    expect(f.mensagem).toContain('azul-claro');
  });

  it('terra azul-claro falha', () => {
    const inst = ref();
    condutor(inst, '3', 'terra').cor = 'azul-claro';
    esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
  });

  it('fase azul-claro falha', () => {
    const inst = ref();
    condutor(inst, '3', 'fase').cor = 'azul-claro';
    const [f] = esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
    expect(f.mensagem).toContain('reservada para o neutro');
  });

  it('retorno verde-amarelo falha', () => {
    const inst = ref();
    condutor(inst, '1', 'retorno').cor = 'verde-amarelo';
    const [f] = esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
    expect(f.mensagem).toContain('reservada para o terra');
  });

  it('fase verde falha', () => {
    const inst = ref();
    condutor(inst, '2', 'fase').cor = 'verde';
    esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
  });
});

// ---------- regra 7: alturas ----------
describe('regra 7: alturas a partir do piso', () => {
  it('referencia passa (tomada media e interruptor a 120 cm)', () => esperaSemFalha(ref(), 'altura_ponto'));

  it.each([30, 120, 220, 123, 117])('tomada a %i cm passa', (h) => {
    const inst = ref();
    ponto(inst, 'tomada-pia').alturaCm = h;
    esperaSemFalha(inst, 'altura_ponto');
  });

  it.each([80, 126, 160, 20])('tomada a %i cm falha', (h) => {
    const inst = ref();
    ponto(inst, 'tomada-pia').alturaCm = h;
    const [f] = esperaFalha(inst, 'altura_ponto', 'fora_da_norma');
    expect(f.pontoId).toBe('tomada-pia');
  });

  it('interruptor a 125 cm passa e a 110 cm falha', () => {
    const inst = ref();
    ponto(inst, 'interruptor-entrada').alturaCm = 125;
    esperaSemFalha(inst, 'altura_ponto');
    ponto(inst, 'interruptor-entrada').alturaCm = 110;
    esperaFalha(inst, 'altura_ponto', 'fora_da_norma');
  });

  it('tolerancia vem do regras.json', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').alturaCm = 128;
    esperaFalha(inst, 'altura_ponto');
    const regrasFolgadas = copia(regras);
    regrasFolgadas.alturasCm.toleranciaCm = 10;
    expect(falhasDa(testar(inst, faseBanheiro, regrasFolgadas), 'altura_ponto')).toEqual([]);
  });
});

// ---------- regras 8 e 9: potencia minima ----------
describe('regras 8/9: potencia minima', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'potencia_minima'));

  it('tomada do banheiro com 300 VA falha', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').potenciaVA = 300;
    const [f] = esperaFalha(inst, 'potencia_minima', 'fora_da_norma');
    expect(f.mensagem).toContain('600 VA');
  });

  it('ponto de luz com 60 VA falha', () => {
    const inst = ref();
    ponto(inst, 'luz-teto').potenciaVA = 60;
    const [f] = esperaFalha(inst, 'potencia_minima', 'fora_da_norma');
    expect(f.mensagem).toContain('100 VA');
  });

  it('tomada de 100 VA fora de area molhada nao e cobrada', () => {
    const fase = copia(faseBanheiro);
    fase.comodos.push({ id: 'sala', nome: 'Sala', areaMolhada: false });
    const inst = ref();
    inst.pontos.push({ id: 'tom-sala', tipo: 'tomada', comodo: 'sala', alturaCm: 30, potenciaVA: 100, circuitoId: '2' });
    esperaSemFalha(inst, 'potencia_minima', fase);
  });
});

// ---------- regra 10: ocupacao do eletroduto ----------
describe('regra 10: ocupacao do eletroduto', () => {
  it('referencia passa', () => {
    const r = esperaSemFalha(ref(), 'ocupacao_eletroduto');
    const e1 = r.medidas.eletrodutos.find((e) => e.id === 'E1');
    expect(e1.ocupacaoPercent).toBeLessThan(40);
    expect(e1.limitePercent).toBeCloseTo(40, 6);
  });

  it('os tres circuitos num eletroduto de 20 mm passam de 40% e falham', () => {
    const inst = ref();
    inst.eletrodutos = [{ id: 'E1', diametroMm: 20, circuitos: ['1', '2', '3'] }];
    const [f] = esperaFalha(inst, 'ocupacao_eletroduto', 'fora_da_norma');
    expect(f.eletrodutoId).toBe('E1');
    expect(f.mensagem).toContain('40%');
  });

  it('os tres circuitos num eletroduto de 32 mm passam', () => {
    const inst = ref();
    inst.eletrodutos = [{ id: 'E1', diametroMm: 32, circuitos: ['1', '2', '3'] }];
    esperaSemFalha(inst, 'ocupacao_eletroduto');
  });

  it('limite para 2 condutores (31%) e mais rigido que para 3 (40%)', () => {
    // 2 condutores de 10 mm2 (d = 6,4 mm) em 20 mm: ~34,5% -> falha com 2
    const regrasTeste = copia(regras);
    const inst = ref();
    inst.circuitos.push({
      id: '9', tipo: 'tue', disjuntorA: 10, temDR: true, secaoMm2: 10, comprimentoM: 5,
      condutores: [
        { funcao: 'fase', cor: 'preto', secaoMm2: 10 },
        { funcao: 'neutro', cor: 'azul-claro', secaoMm2: 10 },
      ],
    });
    inst.eletrodutos.push({ id: 'E9', diametroMm: 20, circuitos: ['9'] });
    const r = testar(inst, faseBanheiro, regrasTeste);
    const f = falhasDa(r, 'ocupacao_eletroduto');
    expect(f.map((x) => x.eletrodutoId)).toEqual(['E9']);
    regrasTeste.ocupacaoMaximaEletroduto['2'] = 0.4;
    expect(falhasDa(testar(inst, faseBanheiro, regrasTeste), 'ocupacao_eletroduto')).toEqual([]);
  });

  it('extra: eletroduto de diametro nao tabelado falha', () => {
    const inst = ref();
    inst.eletrodutos[0].diametroMm = 15;
    esperaFalha(inst, 'eletroduto_tabelado', 'fora_da_norma');
  });
});

// ---------- regra 11: queda de tensao ----------
describe('regra 11: queda de tensao maxima de 4%', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'queda_tensao'));

  it('chuveiro a 32 m em 4 mm2 (~3,8%) passa', () => {
    const inst = ref();
    circuito(inst, '3').comprimentoM = 32;
    esperaSemFalha(inst, 'queda_tensao');
  });

  it('chuveiro a 40 m em 4 mm2 (~4,8%) falha', () => {
    const inst = ref();
    circuito(inst, '3').comprimentoM = 40;
    const [f] = esperaFalha(inst, 'queda_tensao', 'fora_da_norma');
    expect(f.mensagem).toContain('4,8%');
  });

  it('extra: circuito sem comprimento fica incompleto', () => {
    const inst = ref();
    delete circuito(inst, '2').comprimentoM;
    esperaFalha(inst, 'comprimento_circuito', 'incompleto');
  });
});

// ---------- regra 12: distancia do box ----------
describe('regra 12: tomada e interruptor a pelo menos 60 cm do box', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'distancia_box'));

  it('tomada a exatamente 60 cm passa', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').posicao = { x: 150, y: 120, z: 40 };
    esperaSemFalha(inst, 'distancia_box');
  });

  it('tomada a 30 cm do box falha', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').posicao = { x: 120, y: 120, z: 40 };
    const [f] = esperaFalha(inst, 'distancia_box', 'fora_da_norma');
    expect(f.mensagem).toContain('30 cm');
  });

  it('tomada dentro do box falha', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').posicao = { x: 45, y: 120, z: 45 };
    esperaFalha(inst, 'distancia_box', 'fora_da_norma');
  });

  it('interruptor a 40 cm do box falha', () => {
    const inst = ref();
    ponto(inst, 'interruptor-entrada').posicao = { x: 130, y: 120, z: 40 };
    const [f] = esperaFalha(inst, 'distancia_box', 'fora_da_norma');
    expect(f.pontoId).toBe('interruptor-entrada');
    expect(f.mensagem).toContain('40 cm');
  });

  it('interruptor a exatamente 60 cm passa', () => {
    const inst = ref();
    ponto(inst, 'interruptor-entrada').posicao = { x: 150, y: 120, z: 40 };
    esperaSemFalha(inst, 'distancia_box');
  });
});

// ---------- pedido da fase ----------
describe('pedido da fase (incompleto)', () => {
  it('referencia cumpre o pedido', () => esperaSemFalha(ref(), 'pedido_completo'));

  it('sem chuveiro fica incompleto', () => {
    const inst = ref();
    inst.pontos = inst.pontos.filter((p) => p.id !== 'chuveiro');
    const [f] = esperaFalha(inst, 'pedido_completo', 'incompleto');
    expect(f.pedidoId).toBe('chuveiro');
  });

  it('chuveiro de 4400 W nao atende o pedido de 5500 W', () => {
    const inst = ref();
    ponto(inst, 'chuveiro').potenciaVA = 4400;
    esperaFalha(inst, 'pedido_completo', 'incompleto');
  });

  it('tomada longe da pia nao conta como "tomada perto da pia"', () => {
    const inst = ref();
    ponto(inst, 'tomada-pia').posicao = { x: 150, y: 120, z: 40 };
    const [f] = esperaFalha(inst, 'pedido_completo', 'incompleto');
    expect(f.pedidoId).toBe('tomada-pia');
  });

  it('sem interruptor fica incompleto', () => {
    const inst = ref();
    inst.pontos = inst.pontos.filter((p) => p.tipo !== 'interruptor');
    esperaFalha(inst, 'pedido_completo', 'incompleto');
  });
});

// ---------- ligacoes basicas (extra) ----------
describe('extra: ligacoes basicas', () => {
  it('referencia passa', () => {
    esperaSemFalha(ref(), 'condutores_basicos');
    esperaSemFalha(ref(), 'ponto_ligado');
  });

  it('circuito sem neutro fica incompleto', () => {
    const inst = ref();
    const c2 = circuito(inst, '2');
    c2.condutores = c2.condutores.filter((k) => k.funcao !== 'neutro');
    esperaFalha(inst, 'condutores_basicos', 'incompleto');
  });

  it('iluminacao com interruptor e sem retorno fica incompleta', () => {
    const inst = ref();
    const c1 = circuito(inst, '1');
    c1.condutores = c1.condutores.filter((k) => k.funcao !== 'retorno');
    const [f] = esperaFalha(inst, 'condutores_basicos', 'incompleto');
    expect(f.mensagem).toContain('retorno');
  });

  it('ponto ligado a circuito inexistente fica incompleto', () => {
    const inst = ref();
    ponto(inst, 'luz-teto').circuitoId = '99';
    esperaFalha(inst, 'ponto_ligado', 'incompleto');
  });

  it('eletroduto citando circuito inexistente fica incompleto', () => {
    const inst = ref();
    inst.eletrodutos[0].circuitos.push('99');
    esperaFalha(inst, 'referencia_eletroduto', 'incompleto');
  });

  it('fase sem tensao lanca erro', () => {
    expect(() => testarInstalacao(ref(), { ...faseBanheiro, tensaoV: 0 }, regras)).toThrow();
  });
});

// ---------- QA: valores ausentes ----------
describe('qa: valores ausentes geram falha clara (incompleto)', () => {
  it('disjuntor nao informado', () => {
    const inst = ref();
    delete circuito(inst, '2').disjuntorA;
    const [f] = esperaFalha(inst, 'disjuntor_comercial', 'incompleto');
    expect(f.mensagem).not.toContain('NaN');
  });

  it('secao do circuito nao informada', () => {
    const inst = ref();
    const c2 = circuito(inst, '2');
    delete c2.secaoMm2;
    c2.condutores = [];
    const r = testar(inst);
    expect(falhasDa(r, 'secao_minima').map((f) => f.tipo)).toEqual(['incompleto']);
    expect(falhasDa(r, 'secao_tabelada')).toEqual([]);
    expect(r.falhas.some((f) => f.mensagem.includes('NaN'))).toBe(false);
  });

  it('condutor sem secao nao passa calado', () => {
    const inst = ref();
    delete condutor(inst, '3', 'fase').secaoMm2;
    inst.eletrodutos = inst.eletrodutos.filter((e) => e.id !== 'E2');
    esperaFalha(inst, 'secao_minima', 'incompleto');
  });

  it('altura nao informada', () => {
    const inst = ref();
    const p = ponto(inst, 'interruptor-entrada');
    delete p.alturaCm;
    delete p.posicao.y;
    const [f] = esperaFalha(inst, 'altura_ponto', 'incompleto');
    expect(f.mensagem).not.toContain('NaN');
  });

  it('instalacao nula lanca erro claro', () => {
    expect(() => testarInstalacao(null, faseBanheiro, regras)).toThrow('instalacao');
  });
});

// ---------- QA: fronteiras e casos que faltavam ----------
describe('qa: fronteiras das regras', () => {
  it('exatamente 10 A (2200 VA em 220 V) ainda pode dividir circuito', () => {
    const fase = copia(faseBanheiro);
    fase.comodos.push({ id: 'sala', nome: 'Sala', areaMolhada: false });
    const inst = ref();
    inst.circuitos.push({
      id: '4', tipo: 'tug', disjuntorA: 20, temDR: false, secaoMm2: 2.5, comprimentoM: 10,
      condutores: [
        { funcao: 'fase', cor: 'preto', secaoMm2: 2.5 },
        { funcao: 'neutro', cor: 'azul-claro', secaoMm2: 2.5 },
        { funcao: 'terra', cor: 'verde', secaoMm2: 2.5 },
      ],
    });
    inst.pontos.push(
      { id: 'tom-a', tipo: 'tomada', comodo: 'sala', alturaCm: 30, potenciaVA: 2200, circuitoId: '4' },
      { id: 'tom-b', tipo: 'tomada', comodo: 'sala', alturaCm: 30, potenciaVA: 100, circuitoId: '4' },
    );
    esperaSemFalha(inst, 'circuito_exclusivo', fase);
  });

  it('queda exatamente no limite passa', () => {
    const queda = testar(ref()).medidas.circuitos.find((c) => c.id === '3').quedaTensaoPercent;
    const r = copia(regras);
    r.quedaTensaoMaximaPercent = queda;
    expect(falhasDa(testar(ref(), faseBanheiro, r), 'queda_tensao')).toEqual([]);
  });

  it('ocupacao exatamente no limite (3 condutores) passa', () => {
    // E2: 3 condutores de 4 mm2 em eletroduto de 20 mm
    const a = areaCaboMm2(4, regras);
    const r = copia(regras);
    r.ocupacaoMaximaEletroduto['3ouMais'] = (0 + a + a + a) / areaInternaEletrodutoMm2(20, regras);
    expect(falhasDa(testar(ref(), faseBanheiro, r), 'ocupacao_eletroduto')).toEqual([]);
  });

  it('neutro verde ou verde-amarelo falha', () => {
    for (const cor of ['verde', 'verde-amarelo']) {
      const inst = ref();
      condutor(inst, '2', 'neutro').cor = cor;
      esperaFalha(inst, 'cor_condutor', 'fora_da_norma');
    }
  });

  it('TUE com 1,5 mm2 falha na secao minima', () => {
    const inst = ref();
    inst.pontos.push({ id: 'tom-tue', tipo: 'tomada', comodo: 'banheiro', alturaCm: 120, posicao: { x: 200, y: 120, z: 200 }, potenciaVA: 600, circuitoId: '5' });
    inst.circuitos.push({
      id: '5', tipo: 'tue', disjuntorA: 10, temDR: true, secaoMm2: 1.5, comprimentoM: 5,
      condutores: [
        { funcao: 'fase', cor: 'preto', secaoMm2: 1.5 },
        { funcao: 'neutro', cor: 'azul-claro', secaoMm2: 1.5 },
        { funcao: 'terra', cor: 'verde', secaoMm2: 1.5 },
      ],
    });
    const [f] = esperaFalha(inst, 'secao_minima', 'fora_da_norma');
    expect(f.circuitoId).toBe('5');
  });
});

// ---------- comodo do ponto ----------
describe('incompleto: ponto precisa informar o comodo', () => {
  it('referencia passa', () => esperaSemFalha(ref(), 'comodo_ponto'));

  it('tomada sem comodo falha como incompleto', () => {
    const inst = ref();
    delete ponto(inst, 'tomada-pia').comodo;
    const [f] = esperaFalha(inst, 'comodo_ponto', 'incompleto');
    expect(f.pontoId).toBe('tomada-pia');
  });

  it('ponto com comodo inexistente falha como incompleto', () => {
    const inst = ref();
    ponto(inst, 'interruptor-entrada').comodo = 'cozinha';
    const [f] = esperaFalha(inst, 'comodo_ponto', 'incompleto');
    expect(f.mensagem).toContain('cozinha');
  });
});
