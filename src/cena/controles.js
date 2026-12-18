// Primeira pessoa: PointerLockControls (mouse olha) + WASD (anda) com colisao em cm.
// Modo toque: sem pointer lock; o joystick entra por definirAnalogico e o arrasto por olhar(dYaw, dPitch).
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CM } from './construir.js';
import { moverComColisao } from './colisao.js';
import { ALTURA_OLHOS_CM, criarBalanco, avancarBalanco } from './camera.js';

export { ALTURA_OLHOS_CM };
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
  let bloqueado = false; // close (montagem): a camera e do close, nada de andar, olhar nem travar o mouse
  let toque = false;
  const analogico = { frente: 0, lado: 0, correr: false }; // joystick: frente/lado em -1..1
  const LIMITE_PITCH = Math.PI / 2 - 0.01;
  const balanco = criarBalanco();
  let balancoLigado = true;
  try {
    balancoLigado = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    /* sem matchMedia: fica ligado */
  }
  const aplicarAltura = (cm) => (camera.position.y = (ALTURA_OLHOS_CM + cm) * CM);

  function tecla(e, valor) {
    const acao = TECLAS[e.code];
    if (!acao) return;
    apertadas[acao] = valor;
  }
  const baixo = (e) => tecla(e, true);
  const cima = (e) => tecla(e, false);
  const soltarTudo = () => Object.keys(apertadas).forEach((k) => (apertadas[k] = false));
  document.addEventListener('keydown', baixo);
  document.addEventListener('keyup', cima);
  window.addEventListener('blur', soltarTudo);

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
    if (bloqueado) return;
    if (!ativo || !(pointer.isLocked || toque)) return aplicarAltura(avancarBalanco(balanco, 0, dt, balancoLigado));
    aplicarAltura(avancarBalanco(balanco, andar(dt), dt, balancoLigado));
  }

  /** Anda (com colisao) e devolve a distancia percorrida em cm. */
  function andar(dt) {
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
    if (!f && !l) return 0;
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
    return Math.hypot(novo.x - atual.x, novo.z - atual.z);
  }

  /** Toque: gira o olhar (radianos somados ao yaw e ao pitch). */
  function olhar(dYaw, dPitch) {
    if (!ativo || bloqueado) return;
    euler.setFromQuaternion(camera.quaternion);
    euler.y += dYaw;
    euler.x = Math.max(-LIMITE_PITCH, Math.min(LIMITE_PITCH, euler.x + dPitch));
    camera.quaternion.setFromEuler(euler);
  }

  return {
    pointer,
    /** Tira os ouvintes (a cena foi destruida). */
    destruir() {
      document.removeEventListener('keydown', baixo);
      document.removeEventListener('keyup', cima);
      window.removeEventListener('blur', soltarTudo);
      pointer.unlock();
      pointer.dispose();
    },
    posicionar,
    atualizar,
    yaw,
    olhar,
    /** Joystick: { frente, lado } em -1..1 e correr (deflexao total). */
    definirAnalogico({ frente = 0, lado = 0, correr = false } = {}) {
      Object.assign(analogico, { frente, lado, correr });
    },
    /** Balanco de caminhada (±1 cm); parado nao balanca. */
    set balanco(v) {
      balancoLigado = !!v;
    },
    get balanco() {
      return balancoLigado;
    },
    set modoToque(v) {
      toque = v;
      if (v) pointer.unlock();
    },
    get modoToque() {
      return toque;
    },
    travar: () => {
      if (!ativo || toque || bloqueado) return;
      try {
        // requestPointerLock devolve promessa no Chrome: sem gesto do usuario ela rejeita (nao vira erro solto).
        const r = pointer.domElement.requestPointerLock?.();
        r?.catch?.(() => {});
      } catch {
        /* navegador sem pointer lock */
      }
    },
    /** Close: enquanto true, atualizar/olhar/travar nao mexem na camera. */
    set bloqueado(v) {
      bloqueado = !!v;
      if (bloqueado) {
        soltarTudo();
        Object.assign(analogico, { frente: 0, lado: 0, correr: false });
      }
    },
    get bloqueado() {
      return bloqueado;
    },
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
