// Modo Livre (sandbox): pecas colocadas livremente, eletrodutos, fios soltos de bitola/cor escolhida, energia ao vivo
// e orcamento. Puro (sem three.js, sem DOM). Contrato: docs/LIVRE.md.
// Reaproveita o formato da Obra guiada (instalacao + montagem) para a cena e o close funcionarem iguais; os fios
// do sandbox ficam em estado.livre.fios e montagem.fiosDaObra devolve as pontas deles (estado.modo === 'livre').
import { superficieEm, encaixar, proximoId, idCaixa, pontoProximo, NOME_PONTO } from './obra.js';
import { QUADRO_ID, grafoEletrodutos, comprimentoM, iniciarTracado, adicionarPassagem, concluirTracado } from './tracado.js';
import {
  QUADRO, MODULOS, QUADRO_PADRAO, temEspelho, criarMontagem, montagemDe, bornesDaCaixa, bornesDoQuadro, encaixarComponente,
  removerComponente, ondeDoBorne, funcaoDaCor,
} from './montagem.js';
import { areaCaboMm2, areaInternaEletrodutoMm2, limiteOcupacao } from '../../motor/calculos.js';
import { resolverRede } from './rede.js';

export const MODO_LIVRE = 'livre';
export const GERAL_LIVRE = 'GERAL';
export const ehLivre = (estado) => estado?.modo === MODO_LIVRE;

// ---------- catalogo (menu de equipamentos) ----------
/** Pontos: o que nasce ao clicar na parede/laje (caixa chumbada + modulo parafusado). */
export const PONTOS_LIVRES = Object.freeze({
  'tomada-10': { nome: 'Tomada 10 A', tipo: 'tomada', caixa: '4x2', modulo: { tipo: 'tomada', correnteA: 10 }, onde: 'parede' },
  'tomada-20': { nome: 'Tomada 20 A', tipo: 'tomada', caixa: '4x2', modulo: { tipo: 'tomada', correnteA: 20 }, onde: 'parede' },
  'interruptor-simples': { nome: 'Interruptor simples', tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-simples' }, onde: 'parede' },
  'interruptor-paralelo': { nome: 'Interruptor paralelo', tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-paralelo' }, onde: 'parede' },
  'luz-teto': { nome: 'Lâmpada no teto', tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal' }, onde: 'laje' },
  arandela: { nome: 'Arandela (lâmpada na parede)', tipo: 'luz', caixa: '4x2', modulo: { tipo: 'bocal' }, onde: 'parede' },
  chuveiro: { nome: 'Chuveiro', tipo: 'chuveiro', caixa: '4x2', modulo: { tipo: 'chuveiro' }, onde: 'parede' },
  'caixa-4x2': { nome: 'Caixa 4×2', tipo: 'caixa', caixa: '4x2', modulo: null, onde: 'parede' },
  'caixa-4x4': { nome: 'Caixa 4×4', tipo: 'caixa', caixa: '4x4', modulo: null, onde: 'parede' },
  'caixa-octogonal': { nome: 'Octogonal de laje', tipo: 'caixa', caixa: 'octogonal', modulo: null, onde: 'qualquer' },
});
export const FERRAMENTAS_LIVRES = Object.freeze({
  mao: 'Mão',
  desencapador: 'Desencapador',
  chave: 'Chave de fenda',
  etiqueta: 'Etiqueta',
  marreta: 'Marreta (abrir parede)',
  remover: 'Remover',
});
const NOME_COR = { preto: 'preto', vermelho: 'vermelho', 'azul-claro': 'azul-claro', 'verde-amarelo': 'verde-amarelo', branco: 'branco', verde: 'verde' };
const real = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

/** Preco de um componente do trilho (catalogo da montagem + extras do Livre para 6 e 63 A). */
export function precoComponente(c, regras) {
  const cat = regras.montagem.catalogo.quadro;
  const extra = regras.livre?.precos?.disjuntorExtra ?? {};
  if (c.tipo === 'disjuntor') return cat.disjuntor.precos[String(c.polos)]?.[c.curva]?.[c.correnteA] ?? extra[String(c.polos)]?.[c.curva]?.[c.correnteA] ?? 0;
  if (c.tipo === 'dr') return cat.dr.precos[c.correnteA] ?? 0;
  if (c.tipo === 'idr') return cat.idr.precos[c.correnteA] ?? 0;
  return cat.dps.preco ?? 0;
}

function precoPonto(p, regras) {
  const cat = regras.montagem.catalogo;
  const caixa = regras.precos.caixa[p.caixa] ?? 0;
  const m = p.modulo;
  if (!m) return caixa;
  const ac = (t) => (temEspelho(m.tipo) && m.tipo !== 'chuveiro' ? (cat.acabamento.suporte[t] ?? 0) + (cat.acabamento.espelho[t] ?? 0) : 0);
  let mod = 0;
  if (m.tipo === 'tomada') mod = cat.modulos.tomada.precoPorCorrente[m.correnteA] ?? 0;
  else if (m.tipo === 'bocal') mod = (cat.modulos.bocal.preco ?? 0) + (regras.livre?.precos?.lampada ?? 0);
  else if (m.tipo === 'chuveiro') mod = (cat.modulos.chuveiro.preco ?? 0) + (regras.livre?.precos?.chuveiro ?? 0);
  else mod = cat.modulos[m.tipo]?.preco ?? 0;
  return caixa + mod + ac(p.caixa === '4x4' ? '4x4' : '4x2');
}

/**
 * Itens do menu: [{ id, categoria: 'quadro'|'pontos'|'infra'|'fios'|'ferramentas', tipo: 'componente'|'ponto'|
 * 'eletroduto'|'fio'|'ferramenta', nome, preco, precoTexto, dados }]. Ids: 'dj:1:C:16', 'dr:40', 'idr:20', 'dps',
 * 'ponto:tomada-10', 'eletroduto:25', 'fio:2.5:preto', 'ferr:mao'.
 */
export function catalogoLivre(regras) {
  const L = regras.livre;
  const itens = [];
  const add = (i) => itens.push({ ...i, precoTexto: i.preco != null ? real(i.preco) : '' });
  for (const polos of [1, 2]) {
    for (const curva of ['B', 'C']) {
      for (const a of L.disjuntoresA) {
        const componente = { tipo: 'disjuntor', polos, curva, correnteA: a };
        add({ id: `dj:${polos}:${curva}:${a}`, categoria: 'quadro', grupo: `Disjuntor ${polos}P curva ${curva}`, tipo: 'componente', nome: `${polos}P ${curva}${a}`, preco: precoComponente(componente, regras), dados: componente });
      }
    }
  }
  const sens = regras.montagem.catalogo.quadro.dr.sensibilidadeMa;
  for (const a of L.drA) {
    const componente = { tipo: 'dr', correnteA: a, sensibilidadeMa: sens };
    add({ id: `dr:${a}`, categoria: 'quadro', grupo: 'DR 30 mA', tipo: 'componente', nome: `DR ${a} A`, preco: precoComponente(componente, regras), dados: componente });
  }
  for (const a of L.ddrA) {
    const componente = { tipo: 'idr', correnteA: a, curva: 'C', sensibilidadeMa: sens };
    add({ id: `idr:${a}`, categoria: 'quadro', grupo: 'DDR (disjuntor DR) 30 mA', tipo: 'componente', nome: `DDR C${a}`, preco: precoComponente(componente, regras), dados: componente });
  }
  add({ id: 'dps', categoria: 'quadro', grupo: 'DPS', tipo: 'componente', nome: 'DPS 20 kA', preco: precoComponente({ tipo: 'dps' }, regras), dados: { tipo: 'dps' } });
  for (const [k, p] of Object.entries(PONTOS_LIVRES)) {
    add({ id: `ponto:${k}`, categoria: 'pontos', grupo: p.tipo === 'caixa' ? 'Caixas' : 'Pontos', tipo: 'ponto', nome: p.nome, preco: precoPonto(p, regras), dados: { chave: k, ...p } });
  }
  for (const e of L.eletrodutos) {
    add({ id: `eletroduto:${e.diametroMm}`, categoria: 'infra', grupo: 'Eletroduto corrugado', tipo: 'eletroduto', nome: `Conduíte ${e.nome} (Ø${e.diametroMm})`, preco: regras.precos.eletrodutoPorM[e.diametroMm] ?? 0, unidade: '/m', dados: { diametroMm: e.diametroMm } });
  }
  for (const s of L.secoesMm2) {
    for (const cor of L.cores) {
      add({ id: `fio:${s}:${cor}`, categoria: 'fios', grupo: `Fio ${mm2(s)}`, tipo: 'fio', nome: `${mm2(s)} ${NOME_COR[cor] ?? cor}`, preco: regras.precos.fioPorM[s] ?? 0, unidade: '/m', dados: { secaoMm2: s, cor } });
    }
  }
  for (const [k, nome] of Object.entries(FERRAMENTAS_LIVRES)) add({ id: `ferr:${k}`, categoria: 'ferramentas', grupo: 'Ferramentas', tipo: 'ferramenta', nome, preco: null, dados: { ferramenta: k } });
  return itens;
}
export const CATEGORIAS_LIVRES = Object.freeze([
  { id: 'quadro', nome: 'Quadro e proteção' },
  { id: 'pontos', nome: 'Pontos' },
  { id: 'infra', nome: 'Infra' },
  { id: 'fios', nome: 'Fios' },
  { id: 'ferramentas', nome: 'Ferramentas' },
]);
/** Barra inicial (teclas 1 a 9). */
export const BARRA_PADRAO = Object.freeze(['ferr:mao', 'ponto:tomada-10', 'ponto:interruptor-simples', 'ponto:luz-teto', 'eletroduto:25', 'fio:2.5:preto', 'fio:2.5:azul-claro', 'dj:1:C:10', 'ferr:remover']);

// ---------- estado ----------
export function criarEnergia() {
  return { geral: 'desligado', componentes: {}, interruptores: {}, aparelhos: {}, eventos: 0, ultimo: null };
}
export function criarEstadoLivre(fase) {
  return {
    faseId: fase.id,
    modo: MODO_LIVRE,
    etapa: 0,
    vista: 'primeira-pessoa',
    instalacao: { pontos: [], caixas: [], circuitos: [], eletrodutos: [] },
    montagem: criarMontagem(),
    teste: null,
    livre: { fios: [], energia: criarEnergia() },
  };
}
const livreDe = (estado) => estado.livre ?? { fios: [], energia: criarEnergia() };
const comLivre = (estado, fn) => ({ ...estado, livre: fn(livreDe(estado)) });
const comEnergia = (estado, fn) => comLivre(estado, (l) => ({ ...l, energia: fn(l.energia ?? criarEnergia()) }));

/** Tipo do ponto pelo modulo da caixa (o 3D e a norma usam o tipo). */
export function tipoDoModulo(modulo) {
  if (!modulo) return 'caixa';
  if (modulo.tipo === 'tomada') return 'tomada';
  if (modulo.tipo.startsWith('interruptor')) return 'interruptor';
  if (modulo.tipo === 'bocal' || modulo.tipo === 'plafon') return 'luz';
  return 'chuveiro';
}

/** Mantem o tipo do ponto igual ao modulo da caixa (o close pode trocar o modulo). */
export function sincronizarTipos(estado) {
  const m = montagemDe(estado);
  let mudou = false;
  const pontos = estado.instalacao.pontos.map((p) => {
    const t = tipoDoModulo(m.caixas[idCaixa(p.id)]?.modulo ?? null);
    if (t === p.tipo) return p;
    mudou = true;
    return { ...p, tipo: t };
  });
  return mudou ? { ...estado, instalacao: { ...estado.instalacao, pontos } } : estado;
}

// ---------- colocar e remover ----------
/** Onde o item pode ir na posicao mirada? Devolve a mensagem do problema ou null. */
export function validarColocacao(estado, fase, chave, pos) {
  const item = PONTOS_LIVRES[chave];
  if (!item) return 'Item desconhecido.';
  const sup = pos && superficieEm(fase, pos);
  if (!sup) return 'Mire numa parede ou na laje.';
  if (item.onde === 'laje' && sup.tipo !== 'laje') return `${item.nome}: vai na laje (teto).`;
  if (item.onde === 'parede' && sup.tipo !== 'parede') return `${item.nome}: vai na parede.`;
  if (sup.tipo === 'parede' && (pos.y < 10 || pos.y > fase.peDireitoCm - 12)) return 'Muito perto do piso ou do teto.';
  const p = encaixar(fase, pos, sup);
  if (pontoProximo(estado, p, 11)) return 'Já tem uma caixa aqui.';
  return null;
}

/**
 * Coloca o ponto: caixa chumbada + modulo parafusado (com espelho), na posicao encaixada na parede/laje.
 * Mirando uma caixa sem modulo (passagem), coloca o modulo nela. Devolve { estado, pontoId, erro }.
 */
export function colocarPonto(estado, fase, chave, pos, { caixaId = null } = {}) {
  const item = PONTOS_LIVRES[chave];
  if (!item) return { estado, erro: 'Item desconhecido.' };
  if (caixaId && item.modulo) {
    const atual = montagemDe(estado).caixas[caixaId];
    if (atual?.modulo) return { estado, erro: 'Essa caixa já tem módulo: use Remover ou troque no close (E).' };
    const pontoId = caixaId.slice(3);
    return { estado: comModulo(estado, caixaId, item.modulo), pontoId };
  }
  const erro = validarColocacao(estado, fase, chave, pos);
  if (erro) return { estado, erro };
  const sup = superficieEm(fase, pos);
  const posicao = encaixar(fase, pos, sup);
  const tipo = item.tipo;
  const pontoId = proximoId(estado.instalacao.pontos, `${tipo}-`);
  const ponto = { id: pontoId, tipo, comodo: sup.comodo, alturaCm: posicao.y, posicao, normal: { ...sup.normal }, potenciaVA: null, circuitoId: null, livre: chave };
  const inst = estado.instalacao;
  let novo = { ...estado, instalacao: { ...inst, pontos: [...inst.pontos, ponto], caixas: [...(inst.caixas || []), { id: idCaixa(pontoId), pontoId, tipo: item.caixa }] } };
  if (item.modulo) novo = comModulo(novo, idCaixa(pontoId), item.modulo);
  return { estado: novo, pontoId };
}

function comModulo(estado, cx, modulo) {
  const m = montagemDe(estado);
  const antes = m.caixas[cx] ?? { ligacoes: [], decapados: {} };
  const caixa = { modulo: { ...modulo }, ligacoes: [], decapados: antes.decapados ?? {}, fixado: true, espelho: temEspelho(modulo.tipo) };
  return sincronizarTipos({ ...estado, montagem: { ...m, caixas: { ...m.caixas, [cx]: caixa } } });
}

/** Tira fios (e as ligacoes/decapes das pontas deles). */
export function removerFios(estado, ids) {
  const fora = new Set(ids);
  if (!livreDe(estado).fios.some((f) => fora.has(f.id))) return estado;
  const pontaFora = (fio) => fora.has(String(fio).split('@')[0]);
  const limpa = (l) => ({ ...l, ligacoes: l.ligacoes.filter((k) => !pontaFora(k.fio)), decapados: Object.fromEntries(Object.entries(l.decapados ?? {}).filter(([k]) => !pontaFora(k))) });
  const m = montagemDe(estado);
  const caixas = Object.fromEntries(Object.entries(m.caixas).map(([k, c]) => [k, limpa(c)]));
  return comLivre({ ...estado, montagem: { ...m, caixas, quadro: limpa(m.quadro) } }, (l) => ({ ...l, fios: l.fios.filter((f) => !fora.has(f.id)) }));
}
export const removerFio = (estado, id) => removerFios(estado, [id]);

/** Tira o eletroduto e os fios que passam por ele. */
export function removerEletrodutoLivre(estado, id) {
  if (!estado.instalacao.eletrodutos.some((e) => e.id === id)) return estado;
  const fios = livreDe(estado).fios.filter((f) => f.eletrodutos.includes(id)).map((f) => f.id);
  const sem = removerFios(estado, fios);
  return { ...sem, instalacao: { ...sem.instalacao, eletrodutos: sem.instalacao.eletrodutos.filter((e) => e.id !== id) } };
}

/** Tira o ponto: caixa, modulo, eletrodutos que chegam nela e fios que terminam ou passam por ela. */
export function removerPontoLivre(estado, pontoId) {
  if (!estado.instalacao.pontos.some((p) => p.id === pontoId)) return estado;
  const cx = idCaixa(pontoId);
  const els = estado.instalacao.eletrodutos.filter((e) => e.de === cx || e.ate === cx).map((e) => e.id);
  const fios = livreDe(estado).fios.filter((f) => f.de === cx || f.ate === cx || f.eletrodutos.some((e) => els.includes(e))).map((f) => f.id);
  let e = removerFios(estado, fios);
  const inst = e.instalacao;
  const m = montagemDe(e);
  const caixas = { ...m.caixas };
  delete caixas[cx];
  const energia = livreDe(e).energia;
  const limpar = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => k !== pontoId));
  e = {
    ...e,
    instalacao: { ...inst, pontos: inst.pontos.filter((p) => p.id !== pontoId), caixas: (inst.caixas || []).filter((c) => c.id !== cx), eletrodutos: inst.eletrodutos.filter((k) => !els.includes(k.id)) },
    montagem: { ...m, caixas },
  };
  return comEnergia(e, () => ({ ...energia, interruptores: limpar(energia.interruptores), aparelhos: limpar(energia.aparelhos) }));
}

/** Componente no primeiro espaco livre do trilho. Devolve { estado, componenteId, erro }. */
export function colocarComponente(estado, componente) {
  for (let p = 0; p < QUADRO_PADRAO.modulosDin; p++) {
    const novo = encaixarComponente(estado, componente, p);
    if (novo !== estado) {
      const t = montagemDe(novo).quadro.trilho;
      return { estado: novo, componenteId: t[t.length - 1].componente.id };
    }
  }
  return { estado, erro: `O trilho do quadro está cheio (${QUADRO_PADRAO.modulosDin} módulos): tire um componente com Remover.` };
}

export function removerComponenteLivre(estado, componenteId) {
  const novo = removerComponente(estado, componenteId);
  if (novo === estado) return estado;
  return comEnergia(novo, (en) => {
    const componentes = { ...en.componentes };
    delete componentes[componenteId];
    return { ...en, componentes };
  });
}

// ---------- eletroduto ----------
/** Atalho (testes e sim): eletroduto de um no a outro ('QD' ou 'cx-...') passando pelos pontos dados. */
export function tracarEletrodutoLivre(estado, fase, de, passagens, ate, diametroMm = 25) {
  let t = iniciarTracado(estado, fase, de, diametroMm);
  if (!t) return estado;
  for (const p of passagens) t = adicionarPassagem(t, fase, p);
  return concluirTracado(estado, fase, t, ate);
}

// ---------- fios ----------
const noDoGrafo = (onde) => (onde === QUADRO ? QUADRO_ID : onde);
const ondeDoNo = (no) => (no === QUADRO_ID ? QUADRO : no);
/** Lugar ('quadro' | 'cx-...') a partir de um no do grafo ou do proprio lugar. */
export const lugar = (x) => ondeDoNo(x === QUADRO ? QUADRO_ID : x);

/** Caminho mais curto (Dijkstra) pelos eletrodutos entre dois lugares: [ids] ou null. */
export function caminhoEletrodutos(estado, fase, de, ate) {
  const adj = grafoEletrodutos(estado, fase);
  const a = noDoGrafo(de), b = noDoGrafo(ate);
  if (!adj.has(a) || !adj.has(b) || a === b) return null;
  const dist = new Map([[a, 0]]);
  const via = new Map();
  const abertos = new Set([a]);
  const feitos = new Set();
  while (abertos.size) {
    let u = null;
    for (const n of abertos) if (u === null || dist.get(n) < dist.get(u)) u = n;
    abertos.delete(u);
    feitos.add(u);
    if (u === b) break;
    for (const { vizinho, eletrodutoId, comprimentoCm } of adj.get(u) ?? []) {
      if (feitos.has(vizinho)) continue;
      const d = dist.get(u) + comprimentoCm;
      if (!dist.has(vizinho) || d < dist.get(vizinho)) {
        dist.set(vizinho, d);
        via.set(vizinho, { de: u, eletrodutoId });
        abertos.add(vizinho);
      }
    }
  }
  if (!dist.has(b)) return null;
  const ids = [];
  for (let n = b; via.has(n); n = via.get(n).de) ids.unshift(via.get(n).eletrodutoId);
  return ids;
}

/** Ocupacao do eletroduto com os fios que passam nele (mais `extra`): { fracao, limite, n }. */
export function ocupacaoEletroduto(estado, regras, eletrodutoId, extra = []) {
  const e = estado.instalacao.eletrodutos.find((k) => k.id === eletrodutoId);
  const fios = [...livreDe(estado).fios.filter((f) => f.eletrodutos.includes(eletrodutoId)), ...extra];
  const area = fios.reduce((s, f) => s + areaCaboMm2(f.secaoMm2, regras), 0);
  const interna = areaInternaEletrodutoMm2(e?.diametroMm ?? 25, regras);
  return { fracao: interna > 0 ? area / interna : 1, limite: limiteOcupacao(fios.length, regras), n: fios.length };
}

/**
 * Passa um fio (bitola e cor) de um lugar a outro ('quadro' | 'cx-...') pelo caminho mais curto de eletrodutos.
 * Respeita a ocupacao maxima de cada eletroduto. Devolve { estado, fioId, erro }.
 */
export function passarFio(estado, fase, regras, { secaoMm2, cor }, de, ate) {
  const a = lugar(de), b = lugar(ate);
  if (a === b) return { estado, erro: 'Escolha outra caixa (ou o quadro) para o fim do fio.' };
  if (!regras.capacidadeConducaoA[String(secaoMm2)]) return { estado, erro: 'Bitola desconhecida.' };
  const rota = caminhoEletrodutos(estado, fase, a, b);
  if (!rota) return { estado, erro: 'Sem eletroduto ligando esses dois pontos: passe um conduíte antes.' };
  const novoFio = { secaoMm2: Number(secaoMm2), cor };
  for (const id of rota) {
    const o = ocupacaoEletroduto(estado, regras, id, [novoFio]);
    if (o.fracao > o.limite + 1e-9) {
      return { estado, erro: `O eletroduto ${id} ficaria cheio (${Math.round(o.fracao * 100)}% da seção, o máximo com ${o.n} fios é ${Math.round(o.limite * 100)}%). Use um conduíte maior ou outro caminho.` };
    }
  }
  const fios = livreDe(estado).fios;
  const fioId = proximoId(fios, 'F');
  const fio = { id: fioId, secaoMm2: Number(secaoMm2), cor, de: a, ate: b, eletrodutos: rota };
  return { estado: comLivre(estado, (l) => ({ ...l, fios: [...l.fios, fio] })), fioId };
}

/** Comprimento (m) do fio: os eletrodutos do caminho mais a sobra das duas pontas. */
export function comprimentoFio(estado, regras, fio) {
  const porId = new Map(estado.instalacao.eletrodutos.map((e) => [e.id, e]));
  const m = fio.eletrodutos.reduce((s, id) => s + (porId.has(id) ? comprimentoM(porId.get(id)) : 0), 0);
  return m + 2 * (regras.livre?.sobraFioPorPontaM ?? 0.2);
}

// ---------- energia: comandos ----------
export const estadoComponente = (estado, id) => (id === GERAL_LIVRE ? livreDe(estado).energia.geral : livreDe(estado).energia.componentes[id]) ?? 'desligado';
const proximo = (s) => (s === 'ligado' ? 'desligado' : 'ligado'); // desarmado: rearma

/** Liga/desliga (ou rearma) o geral ou um componente do trilho ('GERAL' | 'Q1'...). */
export function alternarComponente(estado, id) {
  if (id !== GERAL_LIVRE && !montagemDe(estado).quadro.trilho.some((t) => t.componente.id === id && t.componente.tipo !== 'dps')) return estado;
  const s = proximo(estadoComponente(estado, id));
  return comEnergia(estado, (en) => (id === GERAL_LIVRE ? { ...en, geral: s } : { ...en, componentes: { ...en.componentes, [id]: s } }));
}

/** Interruptor: simples liga/desliga (comeca desligado); paralelo troca de posicao (1 <-> 2). */
export function alternarInterruptorLivre(estado, pontoId) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  if (!mod?.tipo.startsWith('interruptor')) return estado;
  const atual = livreDe(estado).energia.interruptores[pontoId];
  const novo = mod.tipo === 'interruptor-paralelo' ? (atual === 2 ? 1 : 2) : !atual;
  return comEnergia(estado, (en) => ({ ...en, interruptores: { ...en.interruptores, [pontoId]: novo } }));
}

/** Tomada: liga/desliga um aparelho (carga TUG); chuveiro: liga/desliga (comeca ligado). */
export function alternarAparelho(estado, pontoId) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  if (!mod || (mod.tipo !== 'tomada' && mod.tipo !== 'chuveiro')) return estado;
  const atual = aparelhoLigado(estado, pontoId, mod);
  return comEnergia(estado, (en) => ({ ...en, aparelhos: { ...en.aparelhos, [pontoId]: !atual } }));
}
function aparelhoLigado(estado, pontoId, mod) {
  const v = livreDe(estado).energia.aparelhos[pontoId];
  return v === undefined ? mod.tipo === 'chuveiro' : !!v;
}
/** Posicao do interruptor: simples true/false; paralelo 1/2. */
export function posicaoInterruptor(estado, pontoId) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  const v = livreDe(estado).energia.interruptores[pontoId];
  return mod?.tipo === 'interruptor-paralelo' ? (v === 2 ? 2 : 1) : !!v;
}

// ---------- energia: rede ----------
/**
 * Rede do sandbox para o solucionador (src/jogo/rede.js) e os mapas de volta para o jogo.
 * Devolve { rede, opcoes, ligacoes: [{ fio, borne, onde, decapeMm, apertado }] }.
 */
export function redeDoLivre(estado, fase, regras) {
  const L = regras.livre;
  const en = livreDe(estado).energia;
  const m = montagemDe(estado);
  const V = Number(fase.tensaoV) || 220;
  const rede = { fixos: { 'REDE:F': V, 'REDE:N': 0, TERRA: 0 }, condutores: [], chaves: [], cargas: [], protecoes: [] };
  const ponte = (a, b) => rede.condutores.push({ id: `ponte:${a}|${b}`, a, b });
  // Geral 2P (ja ligado na concessionaria) e barras.
  const geral = en.geral === 'ligado';
  rede.chaves.push({ id: 'GERAL:1', a: 'REDE:F', b: 'GERAL:F', fechada: geral }, { id: 'GERAL:2', a: 'REDE:N', b: 'GERAL:N', fechada: geral });
  rede.protecoes.push({ id: GERAL_LIVRE, correnteA: L.geralA, chaves: ['GERAL:1', 'GERAL:2'] });
  ponte('GERAL:N', 'BARRA:N');
  ponte('TERRA', 'BARRA:PE');
  for (let n = 1; n <= QUADRO_PADRAO.furosBarra; n++) {
    ponte(`barra-neutro:${n}`, 'BARRA:N');
    ponte(`barra-terra:${n}`, 'BARRA:PE');
  }
  // Pente: na ordem do trilho; o DR alimenta os componentes a direita dele ate o proximo DR.
  let fonteF = 'GERAL:F', fonteN = 'GERAL:N';
  for (const t of [...m.quadro.trilho].sort((a, b) => a.posicao - b.posicao)) {
    const c = t.componente;
    const id = c.id;
    const ligado = en.componentes[id] === 'ligado';
    const b = (s) => `dj:${id}:${s}`;
    if (c.tipo === 'dps') {
      ponte(b('in'), fonteF);
      continue;
    }
    if (c.tipo === 'dr') {
      fonteF = 'GERAL:F';
      fonteN = 'GERAL:N';
    }
    if (c.tipo === 'disjuntor' && c.polos === 1) {
      ponte(b('in'), fonteF);
      rede.chaves.push({ id: `${id}:1`, a: b('in'), b: b('out'), fechada: ligado });
      rede.protecoes.push({ id, correnteA: c.correnteA, chaves: [`${id}:1`] });
      continue;
    }
    ponte(b('in:1'), fonteF);
    ponte(b('in:2'), fonteN);
    rede.chaves.push({ id: `${id}:1`, a: b('in:1'), b: b('out:1'), fechada: ligado }, { id: `${id}:2`, a: b('in:2'), b: b('out:2'), fechada: ligado });
    const p = { id, chaves: [`${id}:1`, `${id}:2`] };
    if (c.tipo !== 'dr') p.correnteA = c.correnteA;
    if (c.tipo === 'dr' || c.tipo === 'idr') p.sensibilidadeMa = c.sensibilidadeMa;
    rede.protecoes.push(p);
    if (c.tipo === 'dr') {
      fonteF = b('out:1');
      fonteN = b('out:2');
    }
  }
  // Modulos das caixas.
  for (const p of estado.instalacao.pontos) {
    const cx = idCaixa(p.id);
    const mod = m.caixas[cx]?.modulo;
    if (!mod) continue;
    const b = (n) => `mod:${cx}:${n}`;
    if (mod.tipo === 'interruptor-simples') rede.chaves.push({ id: `int:${p.id}`, a: b('L'), b: b('R'), fechada: posicaoInterruptor(estado, p.id) === true });
    else if (mod.tipo === 'interruptor-paralelo') {
      const pos = posicaoInterruptor(estado, p.id);
      rede.chaves.push({ id: `int:${p.id}:1`, a: b('C'), b: b('R1'), fechada: pos === 1 }, { id: `int:${p.id}:2`, a: b('C'), b: b('R2'), fechada: pos === 2 });
    } else if (mod.tipo === 'bocal' || mod.tipo === 'plafon') rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: L.cargas.luzW });
    else if (mod.tipo === 'tomada' && aparelhoLigado(estado, p.id, mod)) rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: L.cargas.tugVA });
    else if (mod.tipo === 'chuveiro' && aparelhoLigado(estado, p.id, mod)) rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: L.cargas.chuveiroW });
  }
  // Fios: as duas pontas ligadas (e descascadas: sem descascar a isolacao nao faz contato).
  const ligacoes = [];
  const validos = new Map();
  const bornesOk = (onde) => {
    if (!validos.has(onde)) validos.set(onde, new Set((onde === QUADRO ? bornesDoQuadro(estado) : bornesDaCaixa(estado, onde)).map((k) => k.id)));
    return validos.get(onde);
  };
  const pontaEm = new Map();
  for (const onde of [QUADRO, ...Object.keys(m.caixas)]) {
    const local = onde === QUADRO ? m.quadro : m.caixas[onde];
    for (const l of local.ligacoes) {
      if (!bornesOk(onde).has(l.borne)) continue;
      const decapeMm = Number(local.decapados?.[l.fio]) || 0;
      const k = { fio: l.fio, borne: l.borne, onde, decapeMm, apertado: !!l.apertado };
      ligacoes.push(k);
      if (decapeMm > 0) pontaEm.set(l.fio, l.borne);
    }
  }
  for (const f of livreDe(estado).fios) {
    const a = pontaEm.get(`${f.id}@${f.de}`), b = pontaEm.get(`${f.id}@${f.ate}`);
    if (a && b) rede.condutores.push({ id: f.id, a, b, izA: regras.capacidadeConducaoA[String(f.secaoMm2)] ?? 0 });
  }
  const opcoes = { tensaoNominalV: V, tensaoAcesaFrac: L.tensaoAcesaFrac, fatorSobrecarga: L.fatorSobrecarga };
  return { rede, opcoes, ligacoes };
}

let cache = { chave: null, valor: null };
/** Resolve a rede do estado (cache pelo estado de instalacao, montagem e energia). */
export function resolverLivre(estado, fase, regras) {
  const chave = [estado.instalacao, estado.montagem, estado.livre];
  if (cache.valor && cache.fase === fase && cache.chave.every((x, i) => x === chave[i])) return cache.valor;
  const { rede, opcoes, ligacoes } = redeDoLivre(estado, fase, regras);
  const r = resolverRede(rede, opcoes);
  cache = { chave, fase, valor: { ...r, rede, ligacoes } };
  return cache.valor;
}

/** Onde aconteceu um desarme (caixas do caminho do curto ou o quadro): ['cx-...' | 'quadro']. */
function lugaresDoDesarme(d) {
  if (d.motivo !== 'curto') return [QUADRO];
  const caixas = [...new Set((d.caminho ?? []).map(ondeDoBorne).filter((o) => o && o !== QUADRO))];
  return caixas.length ? caixas : [QUADRO];
}

/**
 * Roda o solucionador e grava os desarmes (a protecao cai e fica 'desarmado' ate o jogador rearmar).
 * energia.eventos conta os desarmes e energia.ultimo guarda o ultimo ({ protecaoId, motivo, entre, lugares }).
 * Sem desarme novo: o mesmo estado.
 */
export function energizar(estado, fase, regras) {
  if (!ehLivre(estado)) return estado;
  const r = resolverLivre(estado, fase, regras);
  if (!r.desarmes.length) return estado;
  return comEnergia(estado, (en) => {
    const componentes = { ...en.componentes };
    let geral = en.geral;
    for (const d of r.desarmes) {
      if (d.protecaoId === GERAL_LIVRE) geral = 'desarmado';
      else componentes[d.protecaoId] = 'desarmado';
    }
    const d = r.desarmes[r.desarmes.length - 1];
    return { ...en, geral, componentes, eventos: (en.eventos ?? 0) + r.desarmes.length, ultimo: { protecaoId: d.protecaoId, motivo: d.motivo, entre: d.entre ?? null, lugares: lugaresDoDesarme(d) } };
  });
}

/**
 * O que a cena e o HUD mostram: {
 *   componentes: { GERAL|Qn: 'ligado'|'desligado'|'desarmado' }, luzes: [pontoId acesos], tomadas: { pontoId: V },
 *   interruptores: { pontoId: pos }, chuveiros: { pontoId: { ligado, aquecendo } }, fiosQuentes, eletrodutosQuentes,
 *   avisos: [{ tipo: 'choque'|'aquecimento', onde, pontoId?, texto }], cargaTotalW
 * }
 */
export function energiaLivre(estado, fase, regras) {
  const r = resolverLivre(estado, fase, regras);
  const en = livreDe(estado).energia;
  const m = montagemDe(estado);
  const L = regras.livre;
  const V = (n) => r.nos[n] ?? null;
  const componentes = { [GERAL_LIVRE]: en.geral };
  for (const t of m.quadro.trilho) if (t.componente.tipo !== 'dps') componentes[t.componente.id] = en.componentes[t.componente.id] ?? 'desligado';
  const luzes = [];
  const tomadas = {};
  const chuveiros = {};
  const interruptores = {};
  const fiosQuentes = Object.entries(r.condutores).filter(([id, c]) => c.aquecendo && !id.startsWith('ponte:')).map(([id]) => id);
  const quentes = new Set(fiosQuentes);
  const fios = livreDe(estado).fios;
  const avisos = [];
  for (const p of estado.instalacao.pontos) {
    const cx = idCaixa(p.id);
    const mod = m.caixas[cx]?.modulo;
    if (!mod) continue;
    const carga = r.cargas[`carga:${p.id}`];
    const vfn = (V(`mod:${cx}:F`) ?? 0) - (V(`mod:${cx}:N`) ?? 0);
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') {
      if (carga?.ligada) luzes.push(p.id);
    } else if (mod.tipo === 'tomada') tomadas[p.id] = { tensaoV: Math.abs(vfn), aparelho: aparelhoLigado(estado, p.id, mod), ligada: !!carga?.ligada };
    else if (mod.tipo === 'chuveiro') {
      const aquecendo = fios.some((f) => quentes.has(f.id) && (f.de === cx || f.ate === cx));
      chuveiros[p.id] = { ligado: !!carga?.ligada, aquecendo, aparelho: aparelhoLigado(estado, p.id, mod) };
    } else interruptores[p.id] = posicaoInterruptor(estado, p.id);
    // Carcaca (borne de terra) energizada: fase ligada no PE.
    const vpe = V(`mod:${cx}:PE`);
    if (vpe != null && vpe >= L.limiteChoqueV) avisos.push({ tipo: 'choque', onde: cx, pontoId: p.id, texto: `${NOME_PONTO[p.tipo] ?? 'Caixa'}: o borne de terra está com ${Math.round(vpe)} V — a carcaça dá choque.` });
  }
  // Pontas: cobre exposto energizado (choque) e borne frouxo / pouco cobre com corrente (mau contato).
  const { idealMinMm, idealMaxMm, folgaMm } = regras.montagem.decape;
  const corrente = (fio) => r.condutores[String(fio).split('@')[0]]?.correnteA ?? 0;
  const nomeLugar = (onde) => (onde === QUADRO ? 'Quadro' : NOME_PONTO[estado.instalacao.pontos.find((p) => idCaixa(p.id) === onde)?.tipo] ?? 'Caixa');
  for (const l of r.ligacoes) {
    const v = V(l.borne);
    const fioId = String(l.fio).split('@')[0];
    if (l.decapeMm > idealMaxMm + folgaMm && v != null && v >= L.limiteChoqueV) avisos.push({ tipo: 'choque', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} está descascado ${l.decapeMm} mm — cobre exposto energizado, dá choque.` });
    if (corrente(l.fio) > 0.01 && (!l.apertado || (l.decapeMm > 0 && l.decapeMm < idealMinMm - folgaMm))) {
      avisos.push({ tipo: 'aquecimento', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} ${!l.apertado ? 'está com o parafuso frouxo' : 'tem pouco cobre no borne'} — mau contato, esquenta.` });
    }
    if (l.decapeMm <= 0) avisos.push({ tipo: 'aquecimento', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} entrou no borne sem descascar — não faz contato.` });
  }
  for (const id of fiosQuentes) {
    const f = fios.find((k) => k.id === id);
    if (f) avisos.push({ tipo: 'aquecimento', onde: f.ate, texto: `Fio ${id} (${mm2(f.secaoMm2)}) com ${r.condutores[id].correnteA.toFixed(1).replace('.', ',')} A — passa do que ele aguenta (${regras.capacidadeConducaoA[String(f.secaoMm2)]} A) e esquenta.` });
  }
  const eletrodutosQuentes = [...new Set(fios.filter((f) => quentes.has(f.id)).flatMap((f) => f.eletrodutos))];
  const cargaTotalW = Object.values(r.cargas).reduce((s, c) => s + c.correnteA * c.tensaoV, 0);
  return { componentes, luzes, tomadas, chuveiros, interruptores, fiosQuentes, eletrodutosQuentes, avisos, cargaTotalW, desarmes: r.desarmes, ultimo: en.ultimo, eventos: en.eventos ?? 0 };
}

// ---------- circuitos (o que esta ligado em cada disjuntor) ----------
/**
 * Circuitos que saem do quadro: um por componente de protecao com fio na saida.
 * [{ componenteId, componente, fios: [ids], pontos: [ids], secaoMinMm2, cargaW, dr: bool }].
 * Segue os fios pelas caixas (todo borne de um modulo conta como passagem para achar os pontos do circuito).
 */
export function circuitosLivres(estado, fase, regras) {
  const m = montagemDe(estado);
  const fios = livreDe(estado).fios;
  const ligPorLugar = new Map();
  for (const onde of [QUADRO, ...Object.keys(m.caixas)]) ligPorLugar.set(onde, (onde === QUADRO ? m.quadro : m.caixas[onde]).ligacoes);
  const comps = [...m.quadro.trilho].sort((a, b) => a.posicao - b.posicao);
  const drAntes = new Map();
  let dr = null;
  for (const t of comps) {
    if (t.componente.tipo === 'dr') dr = t.componente;
    drAntes.set(t.componente.id, t.componente.tipo === 'idr' ? t.componente : dr);
  }
  const cargaDe = (p) => {
    const mod = m.caixas[idCaixa(p.id)]?.modulo;
    if (!mod) return 0;
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') return regras.livre.cargas.luzW;
    if (mod.tipo === 'tomada') return regras.livre.cargas.tugVA;
    if (mod.tipo === 'chuveiro') return regras.livre.cargas.chuveiroW;
    return 0;
  };
  const r = [];
  for (const t of comps) {
    const c = t.componente;
    if (c.tipo === 'dps' || c.tipo === 'dr') continue;
    const saidas = new Set(m.quadro.ligacoes.filter((l) => l.borne.startsWith(`dj:${c.id}:out`)).map((l) => l.fio.split('@')[0]));
    if (!saidas.size) continue;
    const vistosF = new Set(saidas);
    const vistosL = new Set();
    const fila = [...saidas];
    while (fila.length) {
      const id0 = fila.shift();
      const f = fios.find((k) => k.id === id0);
      if (!f) continue;
      for (const onde of [f.de, f.ate]) {
        if (onde === QUADRO || vistosL.has(onde)) continue;
        vistosL.add(onde);
        for (const l of ligPorLugar.get(onde) ?? []) {
          const id = l.fio.split('@')[0];
          if (!vistosF.has(id)) {
            vistosF.add(id);
            fila.push(id);
          }
        }
      }
    }
    const lista = fios.filter((f) => vistosF.has(f.id));
    const pontos = estado.instalacao.pontos.filter((p) => vistosL.has(idCaixa(p.id)));
    const vivos = lista.filter((f) => funcaoDaCor(f.cor) !== 'terra');
    r.push({
      componenteId: c.id, componente: c, fios: lista.map((f) => f.id), pontos: pontos.map((p) => p.id),
      secaoMinMm2: lista.length ? Math.min(...(vivos.length ? vivos : lista).map((f) => f.secaoMm2)) : null,
      cargaW: pontos.reduce((s, p) => s + cargaDe(p), 0),
      dr: !!drAntes.get(c.id),
    });
  }
  return r;
}

// ---------- orcamento ----------
/** Custo do material usado (R$): caixas e modulos, componentes, eletroduto e fio por metro. */
export function orcamentoLivre(estado, fase, regras) {
  const m = montagemDe(estado);
  const itens = { pontos: 0, quadro: 0, eletrodutos: 0, fios: 0 };
  for (const c of estado.instalacao.caixas || []) {
    const mod = m.caixas[c.id]?.modulo ?? null;
    itens.pontos += precoPonto({ caixa: c.tipo, modulo: mod }, regras);
  }
  for (const t of m.quadro.trilho) itens.quadro += precoComponente(t.componente, regras);
  for (const e of estado.instalacao.eletrodutos) itens.eletrodutos += comprimentoM(e) * (regras.precos.eletrodutoPorM[e.diametroMm] ?? 0);
  for (const f of livreDe(estado).fios) itens.fios += comprimentoFio(estado, regras, f) * (regras.precos.fioPorM[f.secaoMm2] ?? 0);
  const total = Object.values(itens).reduce((s, v) => s + v, 0);
  return { ...Object.fromEntries(Object.entries(itens).map(([k, v]) => [k, Math.round(v * 100) / 100])), total: Math.round(total * 100) / 100, texto: real(total) };
}

// ---------- save (um por casa) ----------
export const CHAVE_LIVRE = 'simulador-eletricista:livre';
export const VERSAO_LIVRE = 1;
export const chaveLivre = (faseId) => `${CHAVE_LIVRE}:${faseId}`;
const lista = (v) => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Grava o sandbox da casa. extra: { barra } (a barra de ferramentas do jogador). */
export function salvarLivre(storage, faseId, estado, extra = {}) {
  if (!storage) return false;
  try {
    storage.setItem(chaveLivre(faseId), JSON.stringify({ versao: VERSAO_LIVRE, faseId, salvoEm: new Date().toISOString(), estado: { ...estado, vista: 'primeira-pessoa' }, ...extra }));
    return true;
  } catch {
    return false;
  }
}

/** { estado, barra, salvoEm } ou null (sem save, outra casa, versao desconhecida ou corrompido). */
export function carregarLivre(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(chaveLivre(faseId));
    if (!txt) return null;
    const s = JSON.parse(txt);
    if (s?.versao !== VERSAO_LIVRE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!obj(e) || e.modo !== MODO_LIVRE || !obj(e.instalacao) || !obj(e.montagem) || !obj(e.livre)) return null;
    if (!['pontos', 'caixas', 'eletrodutos'].every((k) => lista(e.instalacao[k]))) return null;
    if (!lista(e.livre.fios) || !e.livre.fios.every((f) => typeof f.id === 'string' && Array.isArray(f.eletrodutos))) return null;
    if (!obj(e.montagem.caixas) || !obj(e.montagem.quadro) || !lista(e.montagem.quadro.trilho)) return null;
    const energia = { ...criarEnergia(), ...(obj(e.livre.energia) ? e.livre.energia : {}) };
    const barra = Array.isArray(s.barra) && s.barra.length === 9 && s.barra.every((x) => x === null || typeof x === 'string') ? s.barra : null;
    return { estado: { ...e, instalacao: { ...e.instalacao, circuitos: [] }, livre: { ...e.livre, energia } }, barra, salvoEm: s.salvoEm };
  } catch {
    return null;
  }
}

export function apagarLivre(storage, faseId) {
  try {
    storage?.removeItem(chaveLivre(faseId));
  } catch {
    /* sem storage */
  }
}

export { MODULOS };
