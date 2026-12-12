// Instalacao exemplo do banheiro montada pelas MESMAS funcoes que a interface usa.
// Serve para os testes, para o modo dev (sim.exemplo()) e para as capturas do QA.
import { marcarPonto, chumbarCaixa, idCaixa } from './obra.js';
import { tracarEletroduto, QUADRO_ID } from './tracado.js';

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
