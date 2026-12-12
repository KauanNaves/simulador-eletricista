// Instalacao exemplo do banheiro montada pelas MESMAS funcoes que a interface usa.
// Serve para os testes, para o modo dev (sim.exemplo()) e para as capturas do QA.
import { marcarPonto, chumbarCaixa, idCaixa } from './obra.js';
import { tracarEletroduto, QUADRO_ID } from './tracado.js';
import { criarCircuito, atualizarCircuito, atribuirPonto, definirPotencia, definirDR, comandoPadrao, sincronizarComprimentos } from './circuitos.js';
import { adicionarCondutor, alterarCondutor, puxarFios } from './fios.js';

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
