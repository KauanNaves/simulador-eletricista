// Aparelhos ligados nas tomadas do Livre no 3D (rodada 23): forma simples e reconhecivel ao lado da tomada, com fio e
// plugue, e um LED no plugue (verde ligado, amarelo fraco, vermelho queimado, apagado sem energia); telas, resistencias
// e luzes do aparelho acendem quando ele funciona. Leve: cor por vertice, 2 materiais para tudo, geometria de cada
// aparelho em cache; por aparelho sao no maximo 4 malhas. Nao entram na mira (eletrica.mirar so ve os alvos dela) nem
// na colisao: a tomada continua acessivel e o jogador nao fica preso. Somem no close (a caixa fica livre).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CM = 0.01;
const BR = 0xeeebe3, PR = 0x33363d, CZ = 0x8f959d, MAD = 0xa9794a, VM = 0xc8372d, AZ = 0x2f6db5, VD = 0x2f7d5b, AM = 0xf2b705;
const TELA = 0x6db9ff, LED = 0x3fe06a, BRASA = 0xff6a2a;

const cor = new THREE.Color();
function pintar(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  cor.set(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([cor.r, cor.g, cor.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Junta as partes (cm) em duas geometrias (m): corpo e o que acende. Origem no chao, costas na parede (z = 0), frente +z. */
class Forma {
  corpo = [];
  luz = [];
  /** Caixa: centro x, base y, fundo z. */
  b(c, w, h, d, x = 0, y = 0, z = 0, acende = false) {
    (acende ? this.luz : this.corpo).push(pintar(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z + d / 2), c));
    return this;
  }
  /** Cilindro: centro (x, y, z), eixo 'x' | 'y' | 'z'. */
  c(c, r, h, x, y, z, eixo = 'y', acende = false, r2 = r) {
    const g = new THREE.CylinderGeometry(r2, r, h, 14);
    if (eixo === 'x') g.rotateZ(Math.PI / 2);
    if (eixo === 'z') g.rotateX(Math.PI / 2);
    (acende ? this.luz : this.corpo).push(pintar(g.translate(x, y, z), c));
    return this;
  }
  /** Mesinha de apoio (tampo em y = a): o que se usa em cima da mesa nao fica no ar. */
  mesa(w, a, d = 34) {
    this.b(MAD, w, 2.5, d, 0, a - 2.5, 2);
    for (const x of [-1, 1]) for (const z of [4, d - 3]) this.b(MAD, 2.5, a - 2.5, 2.5, x * (w / 2 - 2), 0, z);
    return this;
  }
}

const M = 72; // altura da mesinha
/** id -> [largura (cm), altura de saida do fio (cm), desenho]. */
const FORMAS = {
  geladeira: [60, 25, (f) => f.b(BR, 60, 112, 58, 0, 4, 2).b(BR, 60, 46, 58, 0, 117, 2).b(PR, 56, 4, 52, 0, 0, 4).b(CZ, 2.4, 30, 3, 24, 78, 60).b(CZ, 2.4, 20, 3, 24, 122, 60).b(LED, 5, 1.6, 0.6, -20, 156, 60, true)],
  tv: [104, 60, (f) => f.b(MAD, 104, 42, 34, 0, 0, 2).b(PR, 26, 3, 18, 0, 42, 10).b(PR, 6, 6, 4, 0, 44, 16).b(PR, 98, 56, 4, 0, 49, 16).b(TELA, 93, 51, 0.6, 0, 51.5, 20, true)],
  ferro: [40, M + 4, (f) => f.mesa(40, M).b(CZ, 13, 2, 24, 0, M, 6).b(AZ, 11, 6, 20, 0, M + 2, 7).b(PR, 3, 3, 16, 0, M + 11, 8).b(PR, 3, 4, 3, 0, M + 8, 8).b(PR, 3, 4, 3, 0, M + 8, 21).b(BRASA, 2, 1, 1, 0, M + 8, 25, true)],
  'micro-ondas': [54, M + 6, (f) => f.mesa(54, M, 40).b(BR, 48, 28, 34, 0, M, 5).b(PR, 31, 21, 0.6, -6, M + 3.5, 39).b(0xffd98a, 25, 15, 0.6, -6, M + 6.5, 39.5, true).b(LED, 9, 3.5, 0.6, 17, M + 21, 39, true).b(CZ, 8, 12, 0.6, 17, M + 5, 39)],
  ar: [84, 205, (f) => f.b(BR, 80, 28, 20, 0, 205, 0.5).b(CZ, 70, 3, 1, 0, 208, 20.2).b(LED, 6, 1.6, 0.6, 28, 218, 20.5, true)],
  'air-fryer': [36, M + 5, (f) => f.mesa(36, M).c(PR, 13, 30, 0, M + 15, 18, 'y', false, 11).b(0x24262b, 16, 12, 3, 0, M + 4, 28).b(CZ, 4, 4, 7, 0, M + 8, 30).b(LED, 8, 3, 1, 0, M + 21, 29.4, true)],
  'forno-eletrico': [58, M + 5, (f) => f.mesa(58, M, 42).b(PR, 52, 32, 36, 0, M, 5).b(0x4a2a18, 36, 23, 0.6, -6, M + 4, 41).b(BRASA, 32, 1.6, 0.6, -6, M + 8, 41.5, true).b(BRASA, 32, 1.6, 0.6, -6, M + 22, 41.5, true).b(CZ, 34, 2, 3, -6, M + 28, 41).b(BR, 4, 4, 2, 19, M + 6, 41).b(BR, 4, 4, 2, 19, M + 14, 41).b(BR, 4, 4, 2, 19, M + 22, 41)],
  inducao: [64, M + 2, (f) => f.mesa(64, M, 40).b(0x17181b, 58, 5, 34, 0, M, 5).c(BRASA, 10, 0.5, -15, M + 5.2, 22, 'y', true).c(BRASA, 10, 0.5, 15, M + 5.2, 22, 'y', true)],
  chaleira: [32, M + 2, (f) => f.mesa(32, M).c(PR, 9, 2.5, 0, M + 1.3, 17).c(CZ, 8, 20, 0, M + 12.5, 17, 'y', false, 6).b(PR, 3, 16, 3, 11, M + 5, 15.5).b(PR, 5, 3, 3, 8, M + 19, 15.5).b(TELA, 3, 2, 1, 0, M + 3, 25, true)],
  cafeteira: [34, M + 4, (f) => f.mesa(34, M).b(PR, 20, 4, 24, 0, M, 5).b(PR, 20, 30, 9, 0, M, 5).b(PR, 20, 7, 24, 0, M + 24, 5).c(0x5b3218, 6.5, 11, 0, M + 10, 21).c(0xcfe3ee, 6.6, 4, 0, M + 17.5, 21).b(BRASA, 3, 2, 0.8, 6, M + 26.5, 29, true)],
  liquidificador: [30, M + 4, (f) => f.mesa(30, M).c(VM, 9, 13, 0, M + 6.5, 17, 'y', false, 7).c(0xbfe0ee, 6, 20, 0, M + 23, 17, 'y', false, 8.5).c(PR, 8.8, 3, 0, M + 34.5, 17).b(LED, 3, 3, 1, 0, M + 4, 25, true)],
  sanduicheira: [36, M + 4, (f) => f.mesa(36, M).b(PR, 26, 5, 24, 0, M, 6).b(PR, 26, 5, 24, 0, M + 6, 6).b(0xd99b52, 24, 1, 22, 0, M + 5, 7).b(CZ, 8, 5, 3, 0, M + 3, 30).b(BRASA, 2.5, 0.8, 2, 7, M + 11, 23, true)],
  bebedouro: [32, 20, (f) => f.b(BR, 30, 92, 30, 0, 0, 3).b(CZ, 22, 20, 0.8, 0, 62, 33).b(AZ, 3, 5, 3, -5, 74, 33).b(VM, 3, 5, 3, 5, 74, 33).c(0x9fd4f5, 12, 32, 0, 108, 18).b(LED, 3, 1.5, 0.6, 0, 87, 33, true)],
  videogame: [56, 46, (f) => f.b(MAD, 56, 42, 34, 0, 0, 2).b(PR, 34, 7, 24, -8, 42, 6).b(BR, 14, 3, 9, 18, 42, 20).b(TELA, 8, 1, 0.6, -8, 45, 30, true)],
  som: [30, 20, (f) => f.b(PR, 26, 62, 26, 0, 0, 3).c(0x17181b, 10, 1, 0, 20, 29.4, 'z').c(CZ, 4, 1.2, 0, 20, 29.8, 'z').c(0x17181b, 6, 1, 0, 45, 29.4, 'z').b(TELA, 12, 1.6, 0.6, 0, 56, 29, true)],
  roteador: [30, M + 2, (f) => f.mesa(30, M, 26).b(BR, 22, 4, 15, 0, M, 6).b(PR, 1.4, 16, 1.4, -9, M + 4, 7).b(PR, 1.4, 16, 1.4, 9, M + 4, 7).b(LED, 1.4, 1, 0.6, -5, M + 1.5, 21, true).b(LED, 1.4, 1, 0.6, -1, M + 1.5, 21, true).b(LED, 1.4, 1, 0.6, 3, M + 1.5, 21, true)],
  ventilador: [48, 4, (f) => {
    f.c(PR, 19, 4, 0, 2, 26).c(CZ, 1.8, 96, 0, 50, 26).b(PR, 9, 9, 14, 0, 98, 17).c(0xdfe8ee, 22, 1, 0, 103, 33, 'z').c(PR, 4, 3, 0, 103, 36, 'z');
    for (const g of [0, 1, 2]) f.corpo.push(pintar(new THREE.BoxGeometry(9, 17, 1).translate(0, 11, 0).rotateZ((g * Math.PI * 2) / 3).translate(0, 103, 34.6), AZ));
    return f.b(LED, 3, 1, 3, 0, 4, 40, true);
  }],
  carregador: [26, M + 1, (f) => f.mesa(26, M, 26).b(PR, 8, 1, 16, 0, M, 7).b(TELA, 7, 0.3, 14, 0, M + 1, 8, true)],
  notebook: [46, M + 2, (f) => f.mesa(46, M, 38).b(CZ, 36, 2, 24, 0, M, 13).b(PR, 36, 24, 1.6, 0, M + 2, 11).b(TELA, 33, 20, 0.5, 0, M + 4, 12.6, true)],
  computador: [84, M + 8, (f) => f.mesa(84, M, 42).b(PR, 18, 40, 36, 30, M, 4).b(LED, 2, 2, 0.6, 30, M + 33, 40, true).b(PR, 20, 2, 16, -12, M, 8).b(PR, 4, 10, 3, -12, M, 12).b(PR, 52, 31, 3, -12, M + 9, 14).b(TELA, 49, 28, 0.5, -12, M + 10.5, 17, true).b(CZ, 40, 2, 11, -12, M, 28)],
  abajur: [30, M + 2, (f) => f.mesa(30, M, 30).c(PR, 7, 2, 0, M + 1, 16).c(CZ, 1.2, 22, 0, M + 12, 16).c(0xd9c08a, 12, 16, 0, M + 30, 16, 'y', false, 8).c(0xffe2a0, 12.3, 15, 0, M + 30, 16, 'y', true, 8.3)],
  aquecedor: [50, 8, (f) => f.b(BR, 46, 40, 14, 0, 4, 6).b(PR, 5, 4, 20, -16, 0, 3).b(PR, 5, 4, 20, 16, 0, 3).b(0x4a2018, 38, 27, 0.6, 0, 10, 20).b(BRASA, 34, 2, 0.8, 0, 14, 20.5, true).b(BRASA, 34, 2, 0.8, 0, 22, 20.5, true).b(BRASA, 34, 2, 0.8, 0, 30, 20.5, true)],
  secador: [34, M + 3, (f) => f.mesa(34, M).c(0xc04f8a, 4.5, 20, 0, M + 14, 16, 'x').c(PR, 3.6, 6, -12, M + 14, 16, 'x').b(0x8e3465, 4.5, 13, 5, 5, M, 13.5).b(BRASA, 1, 5, 5, -15.4, M + 11.5, 13.5, true)],
  prancha: [38, M + 2, (f) => f.mesa(38, M).b(PR, 28, 2.4, 3.4, 0, M, 16).b(0x8a4a9e, 28, 2.4, 3.4, 0, M + 4, 16).b(0xe0a45a, 12, 1.4, 3, -7, M + 2.5, 16.2).b(BRASA, 2, 0.6, 1.4, 9, M + 6.4, 17, true)],
  barbeador: [24, M + 1, (f) => f.mesa(24, M, 26).b(PR, 9, 3, 9, 0, M, 9).c(AZ, 3, 13, 0, M + 9, 13.5).b(PR, 8, 4, 5, 0, M + 15.5, 11).b(LED, 1.6, 1.6, 0.8, 0, M + 8, 16.2, true)],
  lavadora: [60, 90, (f) => f.b(BR, 58, 88, 56, 0, 2, 4).b(CZ, 54, 9, 0.6, 0, 78, 60).c(CZ, 19, 1.4, 0, 42, 60.4, 'z').c(0x33546b, 15, 1.6, 0, 42, 60.8, 'z').c(0x7cc4ff, 11, 1.8, 0, 42, 61, 'z', true).b(LED, 14, 3, 0.8, -12, 81, 60.4, true)],
  aspirador: [36, 12, (f) => f.c(VM, 14, 20, 0, 16, 22, 'y', false, 11).c(PR, 5, 30, 0, 5, 14, 'x').b(PR, 26, 3, 8, 0, 0, 48).b(CZ, 2.4, 70, 2.4, 0, 3, 50).b(PR, 3, 3, 28, 0, 70, 24).b(LED, 3, 1, 3, 0, 26, 26, true)],
  'lava-jato': [36, 20, (f) => f.b(AM, 28, 44, 26, 0, 6, 5).c(PR, 7, 30, 0, 7, 9, 'x').b(PR, 2.5, 30, 2.5, -11, 50, 7).b(PR, 2.5, 30, 2.5, 11, 50, 7).b(PR, 24, 2.5, 2.5, 0, 79, 7).b(PR, 3, 50, 3, 15, 10, 30).b(LED, 5, 3, 0.8, 0, 40, 31, true)],
  furadeira: [36, M + 3, (f) => f.mesa(36, M).c(VD, 4, 20, 2, M + 14, 16, 'x').c(CZ, 2.4, 5, -10.5, M + 14, 16, 'x').c(CZ, 0.6, 9, -17, M + 14, 16, 'x').b(VD, 5, 14, 5, 8, M, 13.5).b(LED, 1.6, 1.6, 1, 5, M + 17.6, 15.5, true)],
  esmerilhadeira: [42, M + 5, (f) => f.mesa(42, M).c(VD, 3.6, 24, 4, M + 6, 16, 'x').c(CZ, 4, 8, -10, M + 6, 16).c(0x5b5e66, 7.5, 0.8, -10, M + 1.5, 16).c(PR, 1.6, 12, -10, M + 6, 25, 'z').b(LED, 1.6, 0.8, 1.6, 9, M + 9.4, 15.2, true)],
  serra: [40, M + 8, (f) => f.mesa(40, M).b(CZ, 28, 1, 18, 0, M + 3, 8).c(CZ, 8, 0.8, -3, M + 6, 18, 'z').b(AZ, 17, 8, 5, -3, M + 7, 15).c(AZ, 4.5, 16, 5, M + 11, 12, 'x').b(PR, 14, 3, 3, 3, M + 18, 13).b(LED, 1.6, 1, 1.6, 9, M + 15, 11, true)],
  compressor: [66, 40, (f) => f.c(VM, 14, 58, 0, 22, 22, 'x').b(PR, 4, 10, 24, -22, 0, 10).b(PR, 4, 10, 24, 22, 0, 10).b(PR, 24, 18, 18, -8, 35, 13).c(CZ, 6, 14, 14, 42, 22, 'x').c(BR, 4, 1.6, 22, 40, 34, 'z').b(LED, 3, 3, 0.8, -8, 44, 31.2, true)],
  generico: [34, 12, (f) => f.b(CZ, 30, 30, 24, 0, 0, 5).b(PR, 24, 12, 0.6, 0, 14, 29).b(LED, 4, 4, 0.8, 8, 5, 29, true)],
};
const formas = new Map();
function formaDe(id) {
  if (!formas.has(id)) {
    const [largura, saida, desenhar] = FORMAS[id] ?? FORMAS.generico;
    const f = desenhar(new Forma()) ?? new Forma();
    const juntar = (l) => (l.length ? mergeGeometries(l).scale(CM, CM, CM) : null);
    formas.set(id, { largura, saida, corpo: juntar(f.corpo), luz: juntar(f.luz) });
  }
  return formas.get(id);
}
/** Ids com forma propria (teste: todo aparelho do catalogo tem a sua). */
export const FORMAS_3D = Object.freeze(Object.keys(FORMAS));

/**
 * Lugar de cada aparelho ao longo da parede: o mais perto da tomada sem cobri-la, sem sair do comodo e sem ficar em
 * cima do que ja ocupa a parede. larguras (cm); livre: { menos, mais } = espaco (cm) da tomada ate o canto de cada lado;
 * ocupados: [[de, ate]] (cm, a partir da tomada). Devolve o centro (cm) de cada um; sem espaco, encosta no canto do
 * lado maior (pode sobrepor outro aparelho, nunca atravessar a parede).
 */
export function lugaresNaParede(larguras, livre, ocupados = [], folga = 12) {
  const cheio = [[-folga, folga], ...ocupados];
  return larguras.map((w) => {
    const cabe = (c) => c + w / 2 <= livre.mais && c - w / 2 >= -livre.menos && cheio.every(([a, b]) => c + w / 2 <= a + 0.01 || c - w / 2 >= b - 0.01);
    const lados = cheio.flatMap(([a, b]) => [b + w / 2, a - w / 2]).filter(cabe).sort((a, b) => Math.abs(a) - Math.abs(b));
    const canto = livre.mais >= livre.menos ? Math.max(0, livre.mais - w / 2) : -Math.max(0, livre.menos - w / 2);
    const c = lados[0] ?? canto;
    cheio.push([c - w / 2 - 3, c + w / 2 + 3]);
    return c;
  });
}

/** Espaco (cm) da tomada ate o fim do comodo na direcao u (o comodo pode ter varios retangulos em geometria.areas). */
export function espacoNaParede(fase, p, u, maxCm = 400) {
  const areaEm = (d) => (fase.geometria.areas ?? []).filter((a) => {
    const x = p.posicao.x + p.normal.x * 5 + u.x * d, z = p.posicao.z + p.normal.z * 5 + u.z * d;
    return x >= a.x && x <= a.x + a.larguraCm && z >= a.z && z <= a.z + a.profundidadeCm;
  });
  const comodo = areaEm(0)[0]?.comodo;
  if (!comodo) return maxCm / 2;
  let d = 0;
  while (d < maxCm && areaEm(d + 2).some((a) => a.comodo === comodo)) d += 2;
  return d;
}

/** Desenha energia.tomadas[...].itens (src/jogo/livre.js). Devolve { grupo, aplicar(estado, energia), info() }. */
export function criarAparelhos3d({ cena, fase }) {
  const grupo = new THREE.Group();
  grupo.name = 'aparelhos';
  const matCorpo = new THREE.MeshLambertMaterial({ vertexColors: true });
  const matLuz = new THREE.MeshBasicMaterial({ vertexColors: true });
  const matLed = { ligado: new THREE.MeshBasicMaterial({ color: LED }), fraco: new THREE.MeshBasicMaterial({ color: AM }), queimado: new THREE.MeshBasicMaterial({ color: 0xff3b30 }), apagado: new THREE.MeshLambertMaterial({ color: 0x4a4d54 }) };
  const geoLed = new THREE.BoxGeometry(1.1 * CM, 1.1 * CM, 0.6 * CM);
  const pontos = new Map(); // pontoId -> { chave, g, itens: [{ luz, led }], fios: [geometrias proprias] }

  /** Fio (cm, no referencial da parede) do plugue ate o aparelho, caindo ate perto do chao. */
  function fio(partes, de, ate) {
    const baixo = Math.max(1.5, Math.min(de[1], ate[1]) - 14);
    const curva = new THREE.CatmullRomCurve3([de, [de[0] + (ate[0] - de[0]) * 0.15, Math.max(baixo, de[1] - 10), 3.5], [(de[0] + ate[0]) / 2, baixo, 3], ate].map((p) => new THREE.Vector3(...p)));
    partes.push(pintar(new THREE.TubeGeometry(curva, 14, 0.45, 5, false), 0x24262b));
  }
  const caixa = (partes, c, w, h, d, x, y, z) => partes.push(pintar(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c));

  function montar(p, itens, reg, estado) {
    const g = reg.g;
    const n = p.normal;
    const y0 = p.posicao.y;
    // Plano da parede na tomada: x ao longo dela, y do chao, z para dentro do comodo.
    g.position.set(p.posicao.x * CM, 0, p.posicao.z * CM);
    g.rotation.y = Math.atan2(n.x, n.z);
    const u = { x: n.z, z: -n.x };
    const livre = { mais: espacoNaParede(fase, p, u), menos: espacoNaParede(fase, p, { x: -u.x, z: -u.z }) };

    const lista = []; // { ap, x, y, z } = onde o plugue entra
    const partes = [];
    itens.forEach((t, i) => {
      if (!t.aparelho) return;
      const y = y0 + (itens.length > 1 ? (i ? -2.4 : 2.4) : 0);
      if (!t.bocas) return void lista.push({ ap: t.aparelho, x: 0, y, z: 2.6 });
      if (t.aparelho.id === 'extensao') {
        const comp = 7 * t.bocas.length + 4;
        caixa(partes, BR, comp, 4, 6, 0, 2, 12);
        caixa(partes, PR, 3.2, 3.2, 3, 0, y, 2.6);
        fio(partes, [0, y - 1.5, 3.5], [comp / 2 - 1, 3, 12]);
        t.bocas.forEach((b, k) => b.aparelho && lista.push({ ap: b.aparelho, x: -comp / 2 + 5.5 + 7 * k, y: 4.6, z: 12, deitado: true }));
      } else {
        caixa(partes, BR, 13, 4.6, 3.4, 0, y, 3);
        t.bocas.forEach((b, k) => b.aparelho && lista.push({ ap: b.aparelho, x: (k - 1) * 4.3, y, z: 6 }));
      }
    });
    // O que ja esta nesta parede: as outras tomadas/interruptores (para nao cobrir) e os aparelhos delas.
    const aoLongo = (q) => (q.x - p.posicao.x) * u.x + (q.z - p.posicao.z) * u.z;
    const mesmaParede = (q) => q.id !== p.id && Math.round(q.normal.x) === Math.round(n.x) && Math.round(q.normal.z) === Math.round(n.z)
      && Math.abs((q.posicao.x - p.posicao.x) * n.x + (q.posicao.z - p.posicao.z) * n.z) < 5;
    const ocupados = estado.instalacao.pontos.filter(mesmaParede).flatMap((q) => {
      const c = aoLongo(q.posicao);
      return [[c - 8, c + 8], ...(pontos.get(q.id)?.ocupa ?? []).map(([a, b]) => [c + a, c + b])];
    });
    const lugares = lugaresNaParede(lista.map((k) => formaDe(k.ap.id).largura), livre, ocupados);
    reg.ocupa = lista.map((k, i) => [lugares[i] - formaDe(k.ap.id).largura / 2, lugares[i] + formaDe(k.ap.id).largura / 2]);
    lista.forEach((k, i) => {
      const f = formaDe(k.ap.id);
      const x = lugares[i];
      const corpo = new THREE.Mesh(f.corpo, matCorpo);
      const luz = new THREE.Mesh(f.luz ?? f.corpo, matLuz);
      corpo.position.x = luz.position.x = x * CM;
      const led = new THREE.Mesh(geoLed, matLed.apagado);
      caixa(partes, PR, 3.2, k.deitado ? 3 : 3.2, k.deitado ? 3.2 : 3, k.x, k.y, k.z);
      led.position.set(k.x * CM, (k.y + (k.deitado ? 1.8 : 0.6)) * CM, (k.z + (k.deitado ? 0 : 1.7)) * CM);
      fio(partes, [k.x, k.y - (k.deitado ? 0 : 1.6), k.z + 1], [x - Math.sign(x) * (f.largura / 2 - 3), f.saida, 4]);
      g.add(corpo, luz, led);
      reg.itens.push({ luz, led });
    });
    if (partes.length) {
      const geo = mergeGeometries(partes.map((q) => (q.index ? q.toNonIndexed() : q))).scale(CM, CM, CM);
      partes.forEach((q) => q.dispose());
      reg.fios.push(geo);
      g.add(new THREE.Mesh(geo, matCorpo));
    }
  }
  function soltar(id) {
    const reg = pontos.get(id);
    if (!reg) return;
    reg.fios.forEach((x) => x.dispose());
    grupo.remove(reg.g);
    pontos.delete(id);
  }

  function aplicar(estado, energia) {
    const vivos = new Set();
    let mudou = false;
    for (const p of estado.instalacao.pontos) {
      const itens = energia.tomadas[p.id]?.itens;
      if (!itens?.some((t) => t.aparelho)) continue;
      vivos.add(p.id);
      const aps = itens.flatMap((t) => (t.bocas ? t.bocas.map((b) => b.aparelho) : [t.aparelho]));
      const chave = JSON.stringify([p.posicao, p.normal, itens.map((t) => t.aparelho?.id ?? null), aps.map((a) => a?.id ?? null)]);
      if (pontos.get(p.id)?.chave !== chave) {
        soltar(p.id);
        const reg = { chave, g: new THREE.Group(), itens: [], fios: [], sinais: '' };
        montar(p, itens, reg, estado);
        grupo.add(reg.g);
        pontos.set(p.id, reg);
        mudou = true;
      }
      const reg = pontos.get(p.id);
      const sinais = aps.filter(Boolean).map((a) => (a.queimado ? 'queimado' : a.ligada ? 'ligado' : a.fraco ? 'fraco' : 'apagado'));
      if (reg.sinais === sinais.join()) continue;
      reg.sinais = sinais.join();
      mudou = true;
      sinais.forEach((s, i) => {
        reg.itens[i].luz.visible = s === 'ligado';
        reg.itens[i].led.material = matLed[s];
      });
    }
    for (const id of [...pontos.keys()]) if (!vivos.has(id)) {
      soltar(id);
      mudou = true;
    }
    if (mudou) cena.desempenho?.redesenhar?.();
  }
  cena.aoQuadro?.(() => (grupo.visible = !(cena.close?.ativo || cena.close?.emTransicao)));

  return { grupo, aplicar, info: () => ({ aparelhos: [...pontos.values()].reduce((t, r) => t + r.itens.length, 0), acesos: [...pontos.values()].reduce((t, r) => t + r.itens.filter((k) => k.luz.visible).length, 0) }) };
}
