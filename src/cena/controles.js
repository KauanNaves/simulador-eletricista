// Primeira pessoa: PointerLockControls (mouse olha) + WASD (anda) com colisao em cm.
// Modo toque: sem pointer lock; o joystick entra por definirAnalogico e o arrasto por olhar(dYaw, dPitch).
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CM } from './construir.js';
import { moverComColisao } from './colisao.js';
import { ALTURA_OLHOS_CM, criarBalanco, avancarBalanco } from './camera.js';
import { criarMovimento, avancarMovimento, velocidadeAlvo } from './movimento.js';

export { ALTURA_OLHOS_CM };
export const RAIO_JOGADOR_CM = 20;
// Velocidade, correr e aceleracao: src/cena/movimento.js (movimento continuo por tempo, igual em qualquer FPS).
const VELOCIDADE_MOUSE = 0.8; // pointerSpeed do PointerLockControls com sensibilidade 1
const OLHOU_RECENTE_S = 0.25; // depois do ultimo movimento do mouse/dedo ainda conta como "olhando"

const TECLAS = {
  KeyW: 'frente', ArrowUp: 'frente',
  KeyS: 'tras', ArrowDown: 'tras',
  KeyA: 'esquerda', ArrowLeft: 'esquerda',
  KeyD: 'direita', ArrowRight: 'direita',
  ShiftLeft: 'correr', ShiftRight: 'correr',
};

export function criarControles(camera, elemento, obstaculos) {
  const pointer = new PointerLockControls(camera, elemento);
  let sensibilidade = 1;
  pointer.pointerSpeed = VELOCIDADE_MOUSE;
  // O mouse gira a camera no proprio evento (PointerLockControls): o proximo quadro ja sai com o olhar novo.
  let olhouEm = -Infinity;
  const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  const marcarOlhar = () => (olhouEm = agora());
  pointer.addEventListener('change', marcarOlhar);
  const mov = criarMovimento();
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
    mov.vx = mov.vz = 0;
    euler.set(THREE.MathUtils.degToRad(pitchGraus), THREE.MathUtils.degToRad(yawGraus), 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  function atualizar(dt) {
    if (bloqueado) return;
    if (!ativo || !(pointer.isLocked || toque)) {
      mov.vx = mov.vz = 0;
      return aplicarAltura(avancarBalanco(balanco, 0, dt, balancoLigado));
    }
    aplicarAltura(avancarBalanco(balanco, andar(dt), dt, balancoLigado));
  }

  /** Entrada de movimento agora: { f, l, correr, forca }. */
  function entrada() {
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
    return { f, l, correr, forca };
  }

  /** Anda (com colisao, acelerando e freando suave) e devolve a distancia percorrida em cm. */
  function andar(dt) {
    const { f, l, correr, forca } = entrada();
    const alvo = velocidadeAlvo(f, l, yaw(), { correr, forca });
    if (!alvo.x && !alvo.z && !mov.vx && !mov.vz) return 0;
    const { dx, dz } = avancarMovimento(mov, alvo.x, alvo.z, dt);
    const atual = { x: camera.position.x / CM, z: camera.position.z / CM };
    const novo = moverComColisao(atual, { x: dx, z: dz }, RAIO_JOGADOR_CM, obstaculos);
    // Bateu na parede: a velocidade naquele eixo cai na mesma proporcao (nao "gruda" nem dispara ao soltar).
    const fracao = (feito, pedido) => (Math.abs(pedido) > 1e-6 ? Math.max(0, Math.min(1, feito / pedido)) : 1);
    mov.vx *= fracao(novo.x - atual.x, dx);
    mov.vz *= fracao(novo.z - atual.z, dz);
    camera.position.x = novo.x * CM;
    camera.position.z = novo.z * CM;
    return Math.hypot(novo.x - atual.x, novo.z - atual.z);
  }

  /** Toque: gira o olhar (radianos somados ao yaw e ao pitch), ja com a sensibilidade escolhida. */
  function olhar(dYaw, dPitch) {
    if (!ativo || bloqueado) return;
    euler.setFromQuaternion(camera.quaternion);
    euler.y += dYaw * sensibilidade;
    euler.x = Math.max(-LIMITE_PITCH, Math.min(LIMITE_PITCH, euler.x + dPitch * sensibilidade));
    camera.quaternion.setFromEuler(euler);
    marcarOlhar();
  }

  /** Jogador mexendo (tecla, joystick, ainda deslizando ou olhou ha pouco): o laco desenha todo quadro. */
  function ocupado() {
    if (bloqueado || !ativo) return false;
    if (agora() - olhouEm < OLHOU_RECENTE_S) return true;
    if (!(pointer.isLocked || toque)) return false;
    const e = entrada();
    return !!(e.f || e.l || mov.vx || mov.vz);
  }

  return {
    pointer,
    /** Tira os ouvintes (a cena foi destruida). */
    destruir() {
      document.removeEventListener('keydown', baixo);
      document.removeEventListener('keyup', cima);
      window.removeEventListener('blur', soltarTudo);
      pointer.removeEventListener('change', marcarOlhar);
      pointer.unlock();
      pointer.dispose();
    },
    posicionar,
    atualizar,
    yaw,
    olhar,
    ocupado,
    /** Velocidade atual (cm/s) no plano. */
    velocidade: () => Math.hypot(mov.vx, mov.vz),
    /** Sensibilidade do olhar (mouse e arrasto no toque): 1 = padrao. */
    set sensibilidade(v) {
      sensibilidade = Number.isFinite(v) && v > 0 ? v : 1;
      pointer.pointerSpeed = VELOCIDADE_MOUSE * sensibilidade;
    },
    get sensibilidade() {
      return sensibilidade;
    },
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
