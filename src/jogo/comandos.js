// Rodada 33: por que a luz nao acende (ou acende so as vezes). PURO (sem three.js, sem DOM).
// Para cada luz com fio, acha os interruptores que estao no caminho dela e testa TODAS as posicoes, com os disjuntores
// ligados: nao depende do que esta ligado agora. Ligacao certa = qualquer tecla, em qualquer posicao das outras, muda a luz.
// Quando nao e assim, procura a causa: ponta solta, borne vazio ou dois fios trocados num paralelo ou intermediario
// (troca dois bornes de mentira e ve se conserta). Usado pela Inspecao (inspecaoLivre.js).
import { redeDoLivre, conexoesDaRede, estadoComponente, geralDoQuadro, PADRAO_LIVRE } from './livre.js';
import { montagemDe, QUADRO, PADRAO_LUGAR, funcaoDaCor } from './montagem.js';
import { teclasDe, contatosDaTecla } from './conjuntos.js';
import { idCaixa, NOME_PONTO } from './obra.js';
import { modoDaProtecao, borneQueimado } from './danos.js';

/** Acima disso sao mais de 256 posicoes: nao testa. */
const MAX_TECLAS = 8;
/** Pares de bornes que, trocados, explicam um comando que falha. */
const TROCAS = Object.freeze({ paralelo: [['C', 'R1'], ['C', 'R2']], intermediario: [['A2', 'B1'], ['A2', 'B2']] });

const lista = (v) => (v.length < 2 ? v[0] ?? '' : `${v.slice(0, -1).join(', ')} e ${v.at(-1)}`);

/** Rede com as protecoes fechadas (menos `abertas`) e todos os interruptores fora do caminho. */
function baseDe(rede, abertas = []) {
  const daProtecao = new Set(rede.protecoes.flatMap((p) => p.chaves));
  return conexoesDaRede({ ...rede, chaves: rede.chaves.filter((c) => daProtecao.has(c.id)) }, { chavesFechadas: true, abertas });
}

/** Teclas da casa: [{ pontoId, tecla, parte, varias, borne(local) -> no da rede }]. */
function teclasDaCasa(estado) {
  const m = montagemDe(estado);
  return estado.instalacao.pontos.flatMap((p) => {
    const cx = idCaixa(p.id);
    const partes = teclasDe(m.caixas[cx]?.modulo);
    return partes.map((parte) => ({ pontoId: p.id, tecla: parte.tecla, parte, varias: partes.length > 1, nos: Object.fromEntries(parte.bornes.map((b) => [b.local, `mod:${cx}:${b.nome}`])) }));
  });
}

/** As teclas no caminho da luz e os trechos (grupos sem fonte) que elas alcancam, a partir dos dois bornes do bocal. */
function caminhoDaLuz(base, teclas, bornes) {
  const trechos = new Set();
  const por = (no) => {
    const g = base.grupo(no);
    if (base.fixo(no) || trechos.has(g)) return false;
    trechos.add(g);
    return true;
  };
  bornes.forEach(por);
  const usadas = [];
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const t of teclas) {
      if (usadas.includes(t) || !Object.values(t.nos).some((n) => trechos.has(base.grupo(n)))) continue;
      usadas.push(t);
      Object.values(t.nos).forEach(por);
      mudou = true;
    }
  }
  return { teclas: usadas, trechos };
}

/** [acesa em cada posicao] (bit i = tecla i acionada). trocas: Map tecla -> [local, local] trocados de lugar. */
function testar(base, teclas, [bF, bN], trocas = new Map()) {
  const r = [];
  const no = (t, local) => {
    const par = trocas.get(t);
    return t.nos[par?.includes(local) ? par.find((x) => x !== local) : local];
  };
  for (let k = 0; k < 1 << teclas.length; k++) {
    const viz = new Map();
    const liga = (a, b) => viz.set(a, [...(viz.get(a) ?? []), b]);
    teclas.forEach((t, i) => {
      const local = new Map(t.parte.bornes.map((b) => [b.nome, b.local]));
      for (const c of contatosDaTecla(t.parte, !!(k & (1 << i)))) {
        if (!c.fechada) continue;
        const a = no(t, local.get(c.a)), b = no(t, local.get(c.b));
        liga(base.grupo(a), b);
        liga(base.grupo(b), a);
      }
    });
    /** Fontes que chegam no borne nesta posicao. */
    const fontes = (borne) => {
      const visto = new Set([base.grupo(borne)]), fila = [borne], achou = new Set();
      while (fila.length) {
        const n = fila.shift();
        const f = base.fixo(n);
        if (f) {
          achou.add(f);
          continue; // da fonte para tras nao interessa
        }
        for (const v of viz.get(base.grupo(n)) ?? []) if (!visto.has(base.grupo(v))) visto.add(base.grupo(v)), fila.push(v);
      }
      return achou;
    };
    const f = fontes(bF), n = fontes(bN);
    r.push(f.size === 1 && n.size === 1 && [...f][0] !== [...n][0] && [...f, ...n].some((x) => x.startsWith('REDE:F')));
  }
  return r;
}
const comanda = (acesa, n) => acesa.every((v, k) => Array.from({ length: n }, (_, i) => acesa[k ^ (1 << i)]).every((o) => o !== v));

/** A menor troca de bornes (uma, ou uma em cada uma de duas teclas) que faz o comando funcionar, ou null. */
function consertoDe(base, teclas, bornes) {
  const uma = teclas.flatMap((t) => (TROCAS[t.parte.tipo] ?? []).map((par) => ({ t, par })));
  const serve = (cs) => comanda(testar(base, teclas, bornes, new Map(cs.map((c) => [c.t, c.par]))), teclas.length);
  for (const c of uma) if (serve([c])) return [c];
  for (const [i, a] of uma.entries()) for (const b of uma.slice(i + 1)) if (a.t !== b.t && serve([a, b])) return [a, b];
  return null;
}

/**
 * Luzes com problema de comando ou de ligacao: [{ pontoIds, tipo: 'luz', texto }], e as que estao certas mas apagadas por
 * causa de uma protecao: [{ pontoIds, tipo: 'agora', texto }].
 */
export function diagnosticoDasLuzes(estado, fase, regras) {
  if (!estado.livre?.quadro) return [];
  const { rede } = redeDoLivre(estado, fase, regras);
  const m = montagemDe(estado);
  const base = baseDe(rede);
  const teclas = teclasDaCasa(estado);
  const porId = new Map(estado.instalacao.pontos.map((p) => [p.id, p]));
  const fios = estado.livre.fios;
  const r = [];

  const nomeDe = (id) => `${NOME_PONTO[porId.get(id)?.tipo] ?? 'caixa'} ${id}`.toLowerCase();
  const nomeTecla = (t) => `${{ simples: 'interruptor', paralelo: 'paralelo', intermediario: 'intermediário' }[t.parte.tipo] ?? 'interruptor'} ${t.pontoId}${t.varias ? ` (tecla ${t.parte.posicao || t.tecla})` : ''}`;
  const rotulo = (t, local) => t.parte.bornes.find((b) => b.local === local).rotulo;
  const nomeLugar = (onde) => (onde === QUADRO ? 'no quadro' : onde === PADRAO_LUGAR ? 'no padrão' : `na ${porId.get(onde.slice(3))?.tipo === 'caixa' ? 'caixa de passagem' : 'caixa'} ${onde.slice(3)}`);

  /** Pontas que nao fazem contato: Map grupo -> [texto]. */
  const falhas = new Map();
  const falha = (no, texto) => falhas.set(base.grupo(no), [...(falhas.get(base.grupo(no)) ?? []), texto]);
  for (const f of fios) {
    const pontas = f.rabicho ? [1, 2].map((n) => [`${f.id}@${f.de}#${n}`, f.de]) : [f.de, f.ate].map((onde) => [`${f.id}@${onde}`, onde]);
    for (const [id, onde] of pontas) {
      const local = onde === QUADRO ? m.quadro : m.caixas[onde];
      const l = (local?.ligacoes ?? []).find((k) => k.fio === id);
      const fio = `${f.rabicho ? 'o rabicho' : 'o fio'} ${f.id} (${f.cor})`;
      if (!l) falha(`ponta:${id}`, `${fio} está solto ${nomeLugar(onde)}`);
      else if (borneQueimado(estado, l.borne)) falha(`ponta:${id}`, `${fio} está num borne queimado ${nomeLugar(onde)}`);
      else if (!(Number(local.decapados?.[id]) > 0)) falha(`ponta:${id}`, `${fio} entrou sem descascar ${nomeLugar(onde)}`);
    }
  }
  // Disjuntor, DR ou geral que recebeu o fio do circuito mas nao tem fase na entrada.
  for (const p of rede.protecoes) {
    const c = rede.chaves.find((k) => k.id === p.chaves[0]);
    if (p.id !== PADRAO_LIVRE && c && !base.fixo(c.a)) falha(c.a, `não chega fase na entrada do ${p.id}`);
  }

  // Luzes nos mesmos dois fios acendem juntas: um diagnostico para o grupo.
  const grupos = new Map();
  for (const p of estado.instalacao.pontos) {
    const cx = idCaixa(p.id);
    if (!['bocal', 'plafon'].includes(m.caixas[cx]?.modulo?.tipo) || !fios.some((f) => f.de === cx || f.ate === cx)) continue;
    const bornes = [`mod:${cx}:F`, `mod:${cx}:N`];
    const k = bornes.map((b) => base.grupo(b)).join('|');
    if (grupos.has(k)) grupos.get(k).ids.push(p.id);
    else grupos.set(k, { ids: [p.id], bornes });
  }

  const certas = [];
  for (const { ids, bornes } of grupos.values()) {
    const cam = caminhoDaLuz(base, teclas, bornes);
    const n = cam.teclas.length;
    if (n > MAX_TECLAS) continue;
    const add = (texto) => r.push({ pontoIds: ids, tipo: 'luz', texto });
    const nomes = lista(ids.map(nomeDe)).replace(/^./, (x) => x.toUpperCase());
    const plural = ids.length > 1;
    const acesa = testar(base, cam.teclas, bornes);
    if (acesa.some(Boolean)) certas.push({ ids, bornes, teclas: cam.teclas });
    if (n && comanda(acesa, n)) continue;

    if (!n && acesa[0]) {
      add(`${nomes}: ${plural ? 'ficam sempre acesas' : 'fica sempre acesa'}, porque a fase chega direto no bocal. Leve a fase ao interruptor e volte com o retorno.`);
      continue;
    }
    const conserto = n ? consertoDe(base, cam.teclas, bornes) : null;
    const vezes = acesa.filter(Boolean).length;
    const quando = !vezes ? (plural ? 'não acendem em nenhuma posição' : 'não acende em nenhuma posição')
      : vezes === acesa.length ? (plural ? 'acendem, mas nenhum interruptor apaga' : 'acende, mas nenhum interruptor apaga')
        : `${plural ? 'só acendem' : 'só acende'} em ${vezes} das ${acesa.length} posições dos interruptores (${lista([...new Set(cam.teclas.map(nomeTecla))])})`;
    if (conserto) {
      add(`${nomes}: ${quando}. ${conserto.map(({ t, par: [a, b] }) => `No ${nomeTecla(t)}, troque de lugar os fios dos bornes ${rotulo(t, a)} e ${rotulo(t, b)}`).join('. ')}. ${conserto.some((c) => c.t.parte.tipo === 'intermediario') ? 'No intermediário, A1 e A2 recebem os dois fios de um paralelo; B1 e B2, os do outro.' : 'No paralelo, o C recebe a fase ou o fio da luz; 1 e 2 vão para o outro interruptor.'}`);
      continue;
    }
    // Pontas sem contato e bornes vazios no caminho.
    const motivos = [...cam.trechos].flatMap((g) => falhas.get(g) ?? []);
    const comFio = new Set(Object.values(m.caixas).flatMap((c) => c.ligacoes.map((l) => l.borne)));
    /** Fio de fase ou retorno sobrando solto na mesma caixa do borne vazio: e ele que falta ligar. */
    const sobrando = (cx) => {
      const f = fios.find((k) => !k.rabicho && (k.de === cx || k.ate === cx) && funcaoDaCor(k.cor) === 'fase' && !m.caixas[cx].ligacoes.some((l) => l.fio === `${k.id}@${cx}`));
      return f ? ` e o fio ${f.id} (${f.cor}) está solto ao lado` : '';
    };
    const vazios = cam.teclas.flatMap((t) => Object.entries(t.nos).filter(([, b]) => !comFio.has(b)).map(([local]) => `o borne ${rotulo(t, local)} do ${nomeTecla(t)} está sem fio${sobrando(idCaixa(t.pontoId))}`));
    if (!comFio.has(bornes[0])) vazios.unshift(`o borne do centro ${plural ? 'dos bocais' : 'do bocal'} está sem fio${sobrando(idCaixa(ids[0]))}`);
    // Falta so o neutro: a Inspecao ja diz onde ele esta solto (terraENeutro).
    if (!vezes && testar(base, cam.teclas, [bornes[0], 'REDE:N']).some(Boolean)) continue;
    const causas = [...new Set([...motivos, ...vazios])].slice(0, 3);
    const series = n > 1 && cam.teclas.every((t) => t.parte.tipo === 'simples' || t.parte.tipo === 'bipolar');
    const porQue = causas.length ? `${lista(causas).replace(/^./, (x) => x.toUpperCase())}.`
      : series ? 'Os interruptores simples estão um depois do outro. Para comandar de dois lugares, use dois paralelos.'
        : n ? 'Confira os bornes: no paralelo, o C recebe a fase ou o fio da luz; no intermediário, A1 e A2 vão para um paralelo e B1 e B2 para o outro.'
          : 'A fase não chega no bocal: siga o retorno até o interruptor e a fase até o quadro.';
    add(`${nomes}: ${n ? quando : plural ? 'não acendem' : 'não acende'}. ${porQue}`);
  }

  // ---------- certas, mas apagadas agora por uma protecao ----------
  const en = estado.livre.energia;
  const apagadas = new Map(); // protecao -> Set de luzes
  for (const p of rede.protecoes) {
    const s = estadoComponente(estado, p.id);
    if (s === 'ligado' || modoDaProtecao(estado, p.id)) continue; // danificada: ja sai nos danos
    const sem = baseDe(rede, [p.id]);
    for (const l of certas) if (!testar(sem, l.teclas, l.bornes).some(Boolean)) apagadas.set(p.id, [...(apagadas.get(p.id) ?? []), ...l.ids]);
  }
  const nomeProt = (id) => (id === PADRAO_LIVRE ? 'disjuntor do padrão' : id === geralDoQuadro(estado) ? `geral ${id}` : { dr: `DR ${id}`, idr: `DDR ${id}` }[m.quadro.trilho.find((t) => t.componente.id === id)?.componente.tipo] ?? `disjuntor ${id}`);
  const ate = (ids) => (ids.length > 4 ? `${ids.length} luzes não acendem` : `${lista(ids.map(nomeDe))} ${ids.length > 1 ? 'não acendem' : 'não acende'}`);
  const desligados = [];
  for (const [id, ids] of apagadas) {
    if (estadoComponente(estado, id) !== 'desarmado') {
      desligados.push([id, ids]);
      continue;
    }
    const porque = { fuga: ' por fuga: tem neutro ou terra passando por fora dele', curto: ' por curto', sobrecarga: ' por sobrecarga' }[en.motivos?.[id]?.motivo] ?? '';
    r.push({ pontoIds: ids, tipo: 'agora', componenteId: id === PADRAO_LIVRE ? undefined : id, texto: `O ${nomeProt(id)} desarmou${porque}. Até rearmar, ${ate(ids)}.` });
  }
  if (desligados.length) {
    const ids = [...new Set(desligados.flatMap(([, v]) => v))];
    r.push({ pontoIds: ids, tipo: 'agora', texto: `${desligados.length > 1 ? 'Estão desligados' : 'Está desligado'}: ${lista(desligados.map(([id]) => nomeProt(id)))}. Até ligar, ${ate(ids)}.` });
  }
  return r;
}
