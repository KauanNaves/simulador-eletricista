// Portas que abrem e fecham no 3D (rodada 22, modo Livre). A folha de cada porta gira na dobradica (~0,4 s), a colisao
// acompanha (src/jogo/portas.js) e a mira da Mao enxerga a folha num alvo proprio (o raycast principal nao: a mira
// atravessa a porta aberta e a parede atras continua acessivel). O batente fica na obra (construir.js, semFolha).
import * as THREE from 'three';
import { folhaPorta, colocar } from './moveis.js';
import { portasDaFase, dobradicaNoMundo, giroFolha, obstaculosDasPortas, portaAberta, folhaBateNoJogador } from '../jogo/portas.js';

const CM = 0.01;

const ALCANCE_M = 3;

/**
 * fase; obstaculos: o array de colisao dos controles (as folhas entram e saem dele no lugar); abertaPadrao; duracaoS.
 * Devolve { grupo, portas, estados, mirar(camera) → { id, distanciaM } | null, alternar(id, posJogadorCm, raioCm) →
 * { ok, aberta, motivo? }, definir(estados), atualizar(dt) → bool (mexeu), aberta(id), info() }.
 */
export function criarPortas3d({ fase, obstaculos, abertaPadrao = true, duracaoS = 0.4 }) {
  const portas = portasDaFase(fase);
  const grupo = new THREE.Group();
  grupo.name = 'portas';
  let estados = {};
  const folhas = new Map(); // id -> { porta, pivo, angulo, alvo }
  const alvos = [];
  for (const p of portas) {
    const pivo = new THREE.Group();
    pivo.name = `porta-${p.id}`;
    const d = dobradicaNoMundo(p);
    const folha = colocar(folhaPorta({ vaoCm: p.vaoCm, alturaCm: p.alturaCm }), {});
    folha.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.portaId = p.id;
      alvos.push(o);
    });
    pivo.add(folha);
    pivo.position.set(d.x * CM, 0, d.z * CM);
    grupo.add(pivo);
    const ang = portaAberta(estados, p.id, abertaPadrao) ? p.abreGraus : 0;
    folhas.set(p.id, { porta: p, pivo, angulo: ang, alvo: ang });
    girar(p.id);
  }
  function girar(id) {
    const f = folhas.get(id);
    f.pivo.rotation.y = THREE.MathUtils.degToRad(f.porta.girarGraus + giroFolha(f.porta, f.angulo));
    f.pivo.updateMatrixWorld(true);
  }
  function aplicarColisao() {
    for (let i = obstaculos.length - 1; i >= 0; i--) if (String(obstaculos[i].id ?? '').startsWith('porta:')) obstaculos.splice(i, 1);
    obstaculos.push(...obstaculosDasPortas(portas, estados, abertaPadrao));
  }
  aplicarColisao();

  const ray = new THREE.Raycaster();
  ray.far = ALCANCE_M;
  const centro = new THREE.Vector2(0, 0);
  return {
    grupo,
    portas,
    get estados() {
      return estados;
    },
    aberta: (id) => portaAberta(estados, id, abertaPadrao),
    /** Folha no centro da tela (so a Mao/E usam). */
    mirar(camera) {
      if (!alvos.length) return null;
      ray.setFromCamera(centro, camera);
      const h = ray.intersectObjects(alvos, false)[0];
      return h ? { id: h.object.userData.portaId, distanciaM: h.distance } : null;
    },
    /** Abre/fecha (animado). Recusa se a folha fosse bater no jogador. */
    alternar(id, pos = null, raioCm = 20) {
      const f = folhas.get(id);
      if (!f) return { ok: false, motivo: 'sem porta' };
      const aberta = !portaAberta(estados, id, abertaPadrao);
      if (pos && folhaBateNoJogador(f.porta, aberta, pos, raioCm)) return { ok: false, aberta: !aberta, motivo: 'jogador' };
      estados = { ...estados, [id]: aberta };
      f.alvo = aberta ? f.porta.abreGraus : 0;
      aplicarColisao();
      return { ok: true, aberta };
    },
    /** Estados do save (sem animar). */
    definir(novos) {
      estados = { ...(novos ?? {}) };
      for (const [id, f] of folhas) {
        f.angulo = f.alvo = portaAberta(estados, id, abertaPadrao) ? f.porta.abreGraus : 0;
        girar(id);
      }
      aplicarColisao();
    },
    /** Anima as folhas; devolve true se alguma mexeu (a cena redesenha e refaz a sombra no fim). */
    atualizar(dt) {
      let mexeu = false;
      for (const [id, f] of folhas) {
        if (f.angulo === f.alvo) continue;
        const passo = (f.porta.abreGraus / Math.max(0.05, duracaoS)) * dt;
        f.angulo = Math.abs(f.alvo - f.angulo) <= passo ? f.alvo : f.angulo + Math.sign(f.alvo - f.angulo) * passo;
        girar(id);
        mexeu = true;
      }
      return mexeu;
    },
    info: () => portas.map((p) => ({ id: p.id, aberta: portaAberta(estados, p.id, abertaPadrao), angulo: Math.round(folhas.get(p.id).angulo), x: p.x, z: p.z })),
  };
}
