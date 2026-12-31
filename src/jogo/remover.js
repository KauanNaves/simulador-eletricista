// Ferramenta Remover (rodada 24, pedido do Kauan): tira SO o item apontado, nunca a caixa inteira com as ligacoes.
// PURO. O que nao da para tirar sozinho (conduite com fio dentro, caixa com conduites, quadro com pecas) pede confirmacao:
// planoDeRemocao devolve `leva` com o que sai junto e a interacao so aplica no 2o clique no mesmo item.
import { idCaixa } from './obra.js';
import { QUADRO, montagemDe, removerEmenda, removerModulo, removerCega, emendaDoBorne } from './montagem.js';
import { removerFio, removerEletrodutoLivre, removerPontoLivre, removerComponenteLivre, removerBarramento, removerPente, removerQuadroLivre, sincronizarTipos, removerTrilho } from './livre.js';
import { semPonto } from './aparelhos.js';

const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
const lista = (partes) => partes.filter(Boolean).join(partes.filter(Boolean).length > 2 ? ', ' : ' e ');

/** Tira so o modulo (tomada, interruptor, bocal...): a caixa, os conduites, as emendas e os fios ficam. */
export function removerModuloLivre(estado, cx) {
  const novo = removerModulo(estado, cx);
  if (novo === estado) return estado;
  const p = cx.slice(3);
  const en = novo.livre.energia;
  const semP = (o) => (o ? semPonto(o, p) : o);
  return sincronizarTipos({ ...novo, livre: { ...novo.livre, energia: { ...en, interruptores: semP(en.interruptores), aparelhos: semP(en.aparelhos), desligados: semP(en.desligados), queimados: semP(en.queimados) } } });
}

/**
 * item: { tipo: 'fio'|'emenda'|'componente'|'barramento'|'pente'|'cega'|'eletroduto'|'caixa'|'quadro', id } (o que esta na mira).
 * Devolve { chave, tipo, leva: null | texto do que sai junto, fica: texto | null, aplicar(estado) } ou null.
 */
export function planoDeRemocao(estado, item) {
  if (!item) return null;
  const { tipo, id } = item;
  const plano = (aplicar, { leva = null, fica = null, tipoReal = tipo } = {}) => ({ chave: `${tipoReal}:${id ?? ''}`, tipo: tipoReal, leva, fica, aplicar });
  const { fios } = estado.livre;
  const { eletrodutos } = estado.instalacao;
  switch (tipo) {
    case 'fio': {
      const f = String(id).split('@')[0];
      return fios.some((k) => k.id === f) ? { ...plano((e) => removerFio(e, f)), chave: `fio:${f}` } : null;
    }
    case 'emenda': {
      const [cx, em] = String(id).split('/');
      const m = montagemDe(estado);
      const n = ((cx === QUADRO ? m.quadro : m.caixas[cx])?.ligacoes ?? []).filter((l) => emendaDoBorne(l.borne) === em).length;
      return plano((e) => removerEmenda(e, cx, em), { fica: n ? `os fios ficam soltos ${cx === QUADRO ? 'no quadro' : 'na caixa'}` : null });
    }
    case 'componente': return plano((e) => removerComponenteLivre(e, id), { fica: 'os fios ficam soltos no quadro' });
    case 'barramento': return plano((e) => removerBarramento(e, id), { fica: 'os fios ficam soltos no quadro' });
    case 'pente': return plano((e) => removerPente(e, id), { fica: 'os disjuntores e os fios ficam' });
    case 'cega': return plano((e) => removerCega(e, id));
    // Rodada 32: trilho a mais. So sai vazio (o que veio com o quadro nao sai).
    case 'trilho': return removerTrilho(estado, id).erro ? null : plano((e) => removerTrilho(e, id).estado);
    case 'eletroduto': {
      const n = fios.filter((f) => f.eletrodutos.includes(id)).length;
      return plano((e) => removerEletrodutoLivre(e, id), { leva: n ? plural(n, 'fio', 'fios') : null });
    }
    case 'caixa': {
      const c = montagemDe(estado).caixas[id];
      if (c?.modulo) return plano((e) => removerModuloLivre(e, id), { tipoReal: 'modulo', fica: 'a caixa e os fios ficam' });
      const els = eletrodutos.filter((k) => k.de === id || k.ate === id);
      const nf = fios.filter((f) => f.de === id || f.ate === id || f.eletrodutos.some((k) => els.some((x) => x.id === k))).length;
      const ne = c?.emendas?.length ?? 0;
      const leva = lista([els.length && plural(els.length, 'conduíte', 'conduítes'), nf && plural(nf, 'fio', 'fios'), ne && plural(ne, 'emenda', 'emendas')]);
      const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === id);
      return p ? plano((e) => removerPontoLivre(e, p.id), { leva: leva || null }) : null;
    }
    case 'quadro': {
      const q = montagemDe(estado).quadro;
      const pecas = q.trilho.length + (q.barramentos?.length ?? 0) + (q.pentes?.length ?? 0) + (q.cegas?.length ?? 0) + (q.emendas?.length ?? 0) + (q.trilhos ?? []).filter((t) => !t.fixo).length;
      const els = eletrodutos.filter((k) => k.de === 'QD' || k.ate === 'QD');
      const nf = fios.filter((f) => f.de === QUADRO || f.ate === QUADRO || f.eletrodutos.some((k) => els.some((x) => x.id === k))).length;
      const leva = lista([pecas && plural(pecas, 'peça', 'peças'), els.length && plural(els.length, 'conduíte', 'conduítes'), nf && plural(nf, 'fio', 'fios')]);
      return estado.livre.quadro ? plano((e) => removerQuadroLivre(e), { leva: leva || null }) : null;
    }
    default: return null;
  }
}
