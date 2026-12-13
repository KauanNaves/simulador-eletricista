// Primeira pessoa: PointerLockControls (mouse olha) + WASD (anda) com colisao em cm.
// Modo toque: sem pointer lock; o joystick entra por definirAnalogico e o arrasto por olhar(dYaw, dPitch).
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CM } from './construir.js';
import { moverComColisao } from './colisao.js';

export const ALTURA_OLHOS_CM = 165;
export const RAIO_JOGADOR_CM = 20;
const VELOCIDADE_CM_S = 140; // passo de obra, sem pressa
const CORRENDO = 1.8; // Shift

const TECLAS = {
  KeyW: 'frente', ArrowUp: 'frente',
  KeyS: 'tras', ArrowDown: 'tras',
  KeyA: 'esquerda', ArrowLeft: 'esquerda',
  KeyD: 'direita', ArrowRight: 'direita',
  ShiftLeft: 'correr', ShiftRight: 'correr',
};

export function criarControles(camera, elemento, obstaculos) {
  const pointer = new PointerLockControls(camera, elemento);
  pointer.pointerSpeed = 0.8;
  const apertadas = { frente: false, tras: false, esquerda: false, direita: false, correr: false };
  let ativo = true; // falso na planta baixa ou com painel aberto
  let toque = false;
  const analogico = { frente: 0, lado: 0, correr: false }; // joystick: frente/lado em -1..1
  const LIMITE_PITCH = Math.PI / 2 - 0.01;

  function tecla(e, valor) {
    const acao = TECLAS[e.code];
    if (!acao) return;
    apertadas[acao] = valor;
  }
  const baixo = (e) => tecla(e, true);
  const cima = (e) => tecla(e, false);
  document.addEventListener('keydown', baixo);
  document.addEventListener('keyup', cima);
  window.addEventListener('blur', () => Object.keys(apertadas).forEach((k) => (apertadas[k] = false)));

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function yaw() {
    euler.setFromQuaternion(camera.quaternion);
    return euler.y;
  }

  /** Posiciona o jogador (cm) e a direcao do olhar (graus). yaw 0 = olhando para -z. */
  function posicionar(xCm, zCm, yawGraus = 0, pitchGraus = 0) {
    camera.position.set(xCm * CM, ALTURA_OLHOS_CM * CM, zCm * CM);
    euler.set(THREE.MathUtils.degToRad(pitchGraus), THREE.MathUtils.degToRad(yawGraus), 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  function atualizar(dt) {
    if (!ativo || !(pointer.isLocked || toque)) return;
    let f = (apertadas.frente ? 1 : 0) - (apertadas.tras ? 1 : 0);
    let l = (apertadas.direita ? 1 : 0) - (apertadas.esquerda ? 1 : 0);
    let correr = apertadas.correr;
    let forca = 1; // teclado: sempre passo cheio
    if (toque && !f && !l && (analogico.frente || analogico.lado)) {
      f = analogico.frente;
      l = analogico.lado;
      correr = analogico.correr;
      forca = Math.min(1, Math.hypot(f, l));
    }
    if (!f && !l) return;
    const y = yaw();
    const norma = Math.hypot(f, l);
    const passo = (VELOCIDADE_CM_S * (correr ? CORRENDO : 1) * Math.min(dt, 0.1) * forca) / norma;
    // Frente = (-sen y, -cos y); direita = (cos y, -sen y) no plano x/z.
    const dx = (-Math.sin(y) * f + Math.cos(y) * l) * passo;
    const dz = (-Math.cos(y) * f - Math.sin(y) * l) * passo;
    const atual = { x: camera.position.x / CM, z: camera.position.z / CM };
    const novo = moverComColisao(atual, { x: dx, z: dz }, RAIO_JOGADOR_CM, obstaculos);
    camera.position.x = novo.x * CM;
    camera.position.z = novo.z * CM;
  }

  /** Toque: gira o olhar (radianos somados ao yaw e ao pitch). */
  function olhar(dYaw, dPitch) {
    if (!ativo) return;
    euler.setFromQuaternion(camera.quaternion);
    euler.y += dYaw;
    euler.x = Math.max(-LIMITE_PITCH, Math.min(LIMITE_PITCH, euler.x + dPitch));
    camera.quaternion.setFromEuler(euler);
  }

  return {
    pointer,
    posicionar,
    atualizar,
    yaw,
    olhar,
    /** Joystick: { frente, lado } em -1..1 e correr (deflexao total). */
    definirAnalogico({ frente = 0, lado = 0, correr = false } = {}) {
      Object.assign(analogico, { frente, lado, correr });
    },
    set modoToque(v) {
      toque = v;
      if (v) pointer.unlock();
    },
    get modoToque() {
      return toque;
    },
    travar: () => ativo && !toque && pointer.lock(),
    soltar: () => pointer.unlock(),
    set ativo(v) {
      ativo = v;
      if (!v) {
        Object.keys(apertadas).forEach((k) => (apertadas[k] = false));
        Object.assign(analogico, { frente: 0, lado: 0, correr: false });
      }
    },
    get ativo() {
      return ativo;
    },
    posicaoCm: () => ({ x: camera.position.x / CM, z: camera.position.z / CM }),
  };
}
