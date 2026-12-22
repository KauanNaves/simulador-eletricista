// Marcador 3D do tutorial (rodada 22, "Mostrar onde"): anel amarelo pulsando sobre o alvo (parede, laje, quadro) e uma
// seta apontando para ele. Sempre por cima (sem teste de profundidade), fora da mira (nao entra no raycast).
// direcaoNaTela: onde o alvo cai na tela, ou a direcao da borda quando esta fora de vista (atras ou de lado).
import * as THREE from 'three';

const CM = 0.01;

export function criarMarcador(cena3d) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
  const g = new THREE.Group();
  g.name = 'marcador-tutorial';
  const anel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 40), mat);
  const seta = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 16), mat);
  seta.rotation.x = -Math.PI / 2; // ponta para -z local: do lado de fora, apontando para a superficie
  seta.position.z = 0.16;
  g.add(anel, seta);
  g.traverse((o) => (o.renderOrder = 999));
  g.visible = false;
  cena3d.add(g);
  let t = 0;
  const alvo = new THREE.Vector3();
  return {
    grupo: g,
    get visivel() {
      return g.visible;
    },
    /** pos (cm, mundo) e normal (para fora da superficie). null esconde. */
    mostrar(pos, normal) {
      if (!pos) return void (g.visible = false);
      const n = new THREE.Vector3(normal?.x ?? 0, normal?.y ?? 0, normal?.z ?? 1).normalize();
      g.position.set(pos.x * CM, pos.y * CM, pos.z * CM).addScaledVector(n, 0.03);
      alvo.copy(g.position).add(n);
      g.lookAt(alvo); // +z local = a normal (o anel fica deitado na superficie, a seta do lado de fora)
      g.visible = true;
    },
    esconder: () => (g.visible = false),
    /** Pulsa (chamar a cada quadro). Devolve true se esta visivel (a cena redesenha). */
    atualizar(dt) {
      if (!g.visible) return false;
      t += dt;
      const k = 1 + 0.18 * Math.sin(t * 6);
      anel.scale.setScalar(k);
      seta.position.z = 0.16 + 0.03 * Math.sin(t * 6);
      mat.opacity = 0.65 + 0.3 * (0.5 + 0.5 * Math.sin(t * 6));
      return true;
    },
  };
}

const v = new THREE.Vector3();
/**
 * Onde o ponto (cm) cai na tela: { dentro, x, y, angulo } (px; angulo da seta, 0 = direita). Fora de vista (ou atras
 * da camera): x/y na borda (margem m) na direcao do alvo.
 */
export function direcaoNaTela(camera, pos, largura, altura, m = 36) {
  camera.updateMatrixWorld();
  v.set(pos.x * CM, pos.y * CM, pos.z * CM).applyMatrix4(camera.matrixWorldInverse);
  const atras = v.z > 0;
  const p = v.clone().applyMatrix4(camera.projectionMatrix);
  let x = (p.x + 1) / 2 * largura, y = (1 - p.y) / 2 * altura;
  const dentro = !atras && x >= m && x <= largura - m && y >= m && y <= altura - m;
  if (dentro) return { dentro, x, y, angulo: 0 };
  // Direcao no plano da tela (camera space: x direita, y cima). Atras: usa a direcao lateral invertida.
  let dx = v.x, dy = -v.y;
  if (atras) [dx, dy] = [v.x === 0 ? 1 : v.x, -v.y * 0.2];
  const ang = Math.atan2(dy, dx);
  const cx = largura / 2, cy = altura / 2;
  const s = Math.min((cx - m) / Math.max(1e-6, Math.abs(Math.cos(ang))), (cy - m) / Math.max(1e-6, Math.abs(Math.sin(ang))));
  x = cx + Math.cos(ang) * s;
  y = cy + Math.sin(ang) * s;
  return { dentro: false, x, y, angulo: ang };
}
