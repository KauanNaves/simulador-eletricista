// "Juice": poeira e caquinhos de bloco saindo da parede ao rasgar/chumbar uma caixa. Um so THREE.Points
// (uma chamada de desenho), particulas recicladas num anel fixo: nada e criado durante o jogo.
import * as THREE from 'three';

const N = 160;
const CM = 0.01;

function texturaPonto() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function criarPoeira() {
  const pos = new Float32Array(N * 3).fill(-99);
  const cor = new Float32Array(N * 4);
  const vel = new Float32Array(N * 3);
  const vida = new Float32Array(N); // segundos restantes
  const total = new Float32Array(N);
  const pesado = new Uint8Array(N); // caquinho (cai rapido) ou poeira (flutua)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cor, 4));
  const mat = new THREE.PointsMaterial({ size: 0.014, map: texturaPonto(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  const objeto = new THREE.Points(geo, mat);
  objeto.name = 'poeira';
  objeto.frustumCulled = false;
  objeto.renderOrder = 7;
  let prox = 0;
  let vivas = 0;

  /** Solta uma nuvem na parede: posCm {x,y,z} (cm, na face) e normal {x,y,z} (para fora). */
  function emitir(posCm, normal, { quantidade = 46 } = {}) {
    const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
    const lado = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(n.z, 0, -n.x);
    const cima = new THREE.Vector3().crossVectors(n, lado).normalize();
    for (let k = 0; k < quantidade; k++) {
      const i = prox;
      prox = (prox + 1) % N;
      const caco = k % 3 === 0;
      pesado[i] = caco ? 1 : 0;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 4.5;
      const p = new THREE.Vector3(posCm.x, posCm.y, posCm.z).multiplyScalar(CM).addScaledVector(lado, Math.cos(a) * r * CM).addScaledVector(cima, Math.sin(a) * r * CM).addScaledVector(n, 0.004);
      pos.set([p.x, p.y, p.z], i * 3);
      const v = n.clone().multiplyScalar(0.25 + Math.random() * (caco ? 0.6 : 0.35)).addScaledVector(lado, (Math.random() - 0.5) * 0.5).addScaledVector(cima, (Math.random() - 0.3) * 0.45);
      vel.set([v.x, v.y, v.z], i * 3);
      total[i] = vida[i] = caco ? 0.5 + Math.random() * 0.4 : 0.9 + Math.random() * 0.9;
      // Caco: laranja do bloco; poeira: cinza-claro da argamassa.
      const c = caco ? [0.72, 0.4, 0.26] : [0.78, 0.76, 0.72];
      cor.set([c[0], c[1], c[2], 1], i * 4);
    }
    vivas = N;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  function atualizar(dt) {
    if (!vivas) return;
    dt = Math.min(dt, 0.05);
    let alguma = 0;
    for (let i = 0; i < N; i++) {
      if (vida[i] <= 0) continue;
      vida[i] -= dt;
      alguma++;
      const j = i * 3;
      const arrasto = pesado[i] ? 0.6 : 3.2;
      const g = pesado[i] ? 9.8 : 0.9;
      vel[j] -= vel[j] * arrasto * dt;
      vel[j + 2] -= vel[j + 2] * arrasto * dt;
      vel[j + 1] = vel[j + 1] - g * dt - vel[j + 1] * arrasto * 0.5 * dt;
      pos[j] += vel[j] * dt;
      pos[j + 1] = Math.max(0.003, pos[j + 1] + vel[j + 1] * dt);
      pos[j + 2] += vel[j + 2] * dt;
      const t = Math.max(0, vida[i] / total[i]);
      cor[i * 4 + 3] = pesado[i] ? Math.min(1, t * 3) : t * 0.55;
      if (vida[i] <= 0) pos[j + 1] = -99;
    }
    vivas = alguma;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  return { objeto, emitir, atualizar, get vivas() { return vivas; } };
}
