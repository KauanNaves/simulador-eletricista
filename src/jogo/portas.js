// Portas que abrem e fecham (rodada 22, modo Livre). Puro (sem three.js): onde fica cada porta da fase, o retangulo
// de colisao da folha (aberta ou fechada) e o estado aberta/fechada de cada uma (salvo junto da casa).
// O 3D (src/cena/portas3d.js) usa as mesmas medidas: batente no vao e a folha girando na dobradica.
//
// Referencial da porta (cm), o mesmo de `porta()` em src/cena/moveis.js: origem no meio do vao, x ao longo da parede,
// z atravessando a parede (+z = lado para onde a folha abre), girada `girarGraus` em y (convencao do three.js) e
// levada a (x, z) do mundo. A folha fechada fica no vao; aberta (90 graus) fica de pe, encostada na parede de dentro.

const B = 3; // batente (cm)
/** Medidas da folha: comprimento, dobradica (local) e espessura (as de `porta()` em moveis.js). */
export function medidasFolha(p) {
  const V = p.vaoCm;
  const e = p.espessuraCm;
  const esq = p.dobradica === 'esquerda';
  return { comprimentoCm: V - 2 * B - 0.6, alturaCm: p.alturaCm - B - 1, xh: esq ? -V / 2 + B : V / 2 - B, zh: e / 2 - 2.2, esq };
}

/**
 * Portas da fase: [{ id, x, z, girarGraus, vaoCm, alturaCm, espessuraCm, dobradica, abreGraus }].
 * Banheiro pronto: fase.porta (xInicio/xFim na parede). Casa do editor: geometria.aberturas do tipo porta.
 */
export function portasDaFase(fase) {
  const geo = fase.geometria ?? {};
  const r = [];
  if (fase.tipo === 'casa') {
    for (const a of geo.aberturas ?? []) {
      if (a.tipo !== 'porta') continue;
      const meio = (a.inicio + a.fim) / 2;
      const giro = a.eixo === 'x' ? (a.lado > 0 ? 0 : 180) : a.lado > 0 ? 90 : -90;
      r.push({ id: String(a.id), ...(a.eixo === 'x' ? { x: meio, z: a.linha } : { x: a.linha, z: meio }), girarGraus: giro, vaoCm: a.fim - a.inicio, alturaCm: a.alturaCm, espessuraCm: a.espessuraCm ?? geo.espessuraParedeCm ?? 15, dobradica: a.dobradica ?? 'esquerda', abreGraus: 90 });
    }
    return r;
  }
  [].concat(fase.porta || []).forEach((v, i) => {
    const parede = (geo.paredes ?? []).find((p) => p.id === v.paredeId);
    const area = (geo.areas ?? []).find((a) => a.comodo === v.comodo);
    if (!parede || !area) return;
    const emX = parede.x2 - parede.x1 >= parede.z2 - parede.z1;
    const ini = emX ? v.xInicio : v.zInicio, fim = emX ? v.xFim : v.zFim;
    const meioParede = emX ? (parede.z1 + parede.z2) / 2 : (parede.x1 + parede.x2) / 2;
    const meioArea = emX ? area.z + area.profundidadeCm / 2 : area.x + area.larguraCm / 2;
    const paraMais = meioArea > meioParede;
    const girar = emX ? (paraMais ? 0 : 180) : paraMais ? 90 : -90;
    const esp = emX ? parede.z2 - parede.z1 : parede.x2 - parede.x1;
    r.push({ id: String(v.id ?? `porta-${i + 1}`), ...(emX ? { x: (ini + fim) / 2, z: meioParede } : { x: meioParede, z: (ini + fim) / 2 }), girarGraus: girar, vaoCm: fim - ini, alturaCm: v.alturaCm, espessuraCm: esp, dobradica: v.dobradica ?? 'direita', abreGraus: 90 });
  });
  return r;
}

/** Giro da folha em torno da dobradica (graus, convencao do three.js) para a abertura `graus` (0 = fechada). */
export const giroFolha = (p, graus) => (p.dobradica === 'esquerda' ? -graus : graus + 180);

const rad = (g) => (g * Math.PI) / 180;
/** Ponto local da porta (cm) -> mundo (cm): giro em y e translacao (como `colocar` em moveis.js). */
function noMundo(p, x, z) {
  const a = rad(p.girarGraus);
  return { x: p.x + x * Math.cos(a) + z * Math.sin(a), z: p.z - x * Math.sin(a) + z * Math.cos(a) };
}
/** Dobradica no mundo (cm). */
export function dobradicaNoMundo(p) {
  const f = medidasFolha(p);
  return noMundo(p, f.xh, f.zh);
}

/** Retangulo de colisao (cm, eixo-alinhado) da folha aberta `graus` (0 = fechada). */
export function folhaNoMundo(p, graus) {
  const f = medidasFolha(p);
  const t = rad(giroFolha(p, graus));
  const cantos = [[0.3, -2], [f.comprimentoCm + 0.3, -2], [f.comprimentoCm + 0.3, 2], [0.3, 2]].map(([x, z]) => {
    const lx = f.xh + x * Math.cos(t) + z * Math.sin(t);
    const lz = f.zh - x * Math.sin(t) + z * Math.cos(t);
    return noMundo(p, lx, lz);
  });
  const xs = cantos.map((c) => c.x), zs = cantos.map((c) => c.z);
  return { x1: Math.min(...xs), z1: Math.min(...zs), x2: Math.max(...xs), z2: Math.max(...zs) };
}

/** Estado aberta/fechada: { [id]: true (aberta) | false }. Sem a porta no objeto = `abertaPadrao`. */
export const portaAberta = (estados, id, abertaPadrao = true) => (typeof estados?.[id] === 'boolean' ? estados[id] : abertaPadrao);
/** Abre ou fecha a porta (devolve o objeto novo). */
export const alternarPorta = (estados, id, abertaPadrao = true) => ({ ...(estados ?? {}), [id]: !portaAberta(estados, id, abertaPadrao) });

/** Obstaculos (cm) das folhas no estado atual: [{ id: 'porta:<id>', x1, z1, x2, z2 }]. */
export function obstaculosDasPortas(portas, estados, abertaPadrao = true) {
  return portas.map((p) => ({ id: `porta:${p.id}`, ...folhaNoMundo(p, portaAberta(estados, p.id, abertaPadrao) ? p.abreGraus : 0) }));
}

/** A folha na posicao nova encostaria no jogador (circulo raioCm em pos)? Entao nao mexe (ele ficaria preso). */
export function folhaBateNoJogador(p, aberta, pos, raioCm) {
  const r = folhaNoMundo(p, aberta ? p.abreGraus : 0);
  const px = Math.max(r.x1, Math.min(pos.x, r.x2)), pz = Math.max(r.z1, Math.min(pos.z, r.z2));
  return (pos.x - px) ** 2 + (pos.z - pz) ** 2 < raioCm * raioCm;
}

/** Estados validos vindos do save (so booleanos de portas que existem). */
export function portasDoSave(v, portas) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const ids = new Set(portas.map((p) => p.id));
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => ids.has(k) && typeof x === 'boolean'));
}
