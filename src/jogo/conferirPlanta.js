// Casa editada depois de comecar a eletrica: confere o trabalho salvo contra a planta nova. Puro.
// Ponto que nao esta mais numa parede/laje valida sai (com a caixa e os eletrodutos dela); ponto que mudou de
// comodo (ids dos comodos podem mudar) e atualizado; eletroduto que saia do quadro antigo (quadro mudou de lugar) sai.
import { superficieEm, validarMarcacao, removerPonto } from './obra.js';
import { QUADRO_ID, noDoQuadro, removerEletroduto } from './tracado.js';

const mesmo = (a, b) => !!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.z - b.z) < 0.5;

/** Devolve { estado, pontosRemovidos: [id], eletrodutosRemovidos: [id], mudou }. */
export function conferirPlanta(estado, fase) {
  let e = estado;
  const pontosRemovidos = [];
  for (const p of estado.instalacao.pontos) {
    if (validarMarcacao(fase, p.tipo, p.posicao)) {
      e = removerPonto(e, p.id);
      pontosRemovidos.push(p.id);
      continue;
    }
    const sup = superficieEm(fase, p.posicao);
    if (sup.comodo !== p.comodo) {
      const pontos = e.instalacao.pontos.map((k) => (k.id === p.id ? { ...k, comodo: sup.comodo, normal: { ...sup.normal } } : k));
      e = { ...e, instalacao: { ...e.instalacao, pontos } };
    }
  }
  const eletrodutosRemovidos = [];
  const qd = fase.geometria.quadro ? noDoQuadro(fase) : null;
  for (const el of e.instalacao.eletrodutos) {
    const c = el.caminho || [];
    const ruim = (el.de === QUADRO_ID && !mesmo(c[0], qd)) || (el.ate === QUADRO_ID && !mesmo(c[c.length - 1], qd));
    if (ruim) eletrodutosRemovidos.push(el.id);
  }
  for (const id of eletrodutosRemovidos) e = removerEletroduto(e, id);
  return { estado: e, pontosRemovidos, eletrodutosRemovidos, mudou: e !== estado };
}
