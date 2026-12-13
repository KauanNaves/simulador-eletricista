// Liga renderer, luzes, obra, cameras e controles. Unico ponto de entrada do three.js.
import * as THREE from 'three';
import { construirObra, CM } from './construir.js';
import { criarControles } from './controles.js';
import { ALTURA_OLHOS_CM, fovVertical, fovHorizontal } from './camera.js';
import { criarVistaPlanta } from './vistaPlanta.js';
import { obstaculosDaFase, posicaoInicial } from './planta.js';
import { criarEletrica } from './eletrica.js';
import { criarTeste3d } from './teste3d.js';

export function criarCena({ container, camadaRotulos, fase }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1)); // leve para video integrado
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0x1b1d21);

  // Luz: ambiente de ceu/chao + uma pontual (lampada de obra) no meio do banheiro. Sem sombras.
  cena.add(new THREE.HemisphereLight(0xf2f2ee, 0x86837c, 1.5));
  const lampada = new THREE.PointLight(0xfff4e6, 2.2, 0, 1.1);
  lampada.position.set(1.0, 2.35, 1.25);
  cena.add(lampada);

  const { obra, teto } = construirObra(fase);
  cena.add(obra);

  // FOV vertical sai da proporcao (horizontal ~80°, vertical entre 50° e 70°): ver camera.js.
  const camFP = new THREE.PerspectiveCamera(fovVertical(16 / 9), 16 / 9, 0.05, 50);
  const controles = criarControles(camFP, renderer.domElement, obstaculosDaFase(fase));
  const ini = posicaoInicial(fase);
  controles.posicionar(ini.x, ini.z, ini.yawGraus);

  const planta = criarVistaPlanta(fase, camadaRotulos);
  cena.add(planta.extras);

  // Pontos, caixas e eletrodutos do jogador (3D) e o mesmo tracado projetado na planta.
  const eletrica = criarEletrica(fase, obra);
  cena.add(eletrica.grupo);
  eletrica.grupoPlanta.position.y = planta.Y_PLANTA - 0.02;
  // Etapas 6 e 7: disjuntores, pontas de fio, espelhos, lampada e efeitos do teste.
  const teste3d = criarTeste3d(fase);
  cena.add(teste3d.grupo);
  planta.extras.add(eletrica.grupoPlanta);

  let vista = 'primeira-pessoa';
  let largura = 1;
  let altura = 1;

  function redimensionar() {
    largura = container.clientWidth || window.innerWidth;
    altura = container.clientHeight || window.innerHeight;
    renderer.setSize(largura, altura);
    camFP.aspect = largura / altura;
    camFP.fov = fovVertical(camFP.aspect);
    camFP.updateProjectionMatrix();
    planta.ajustar(largura / altura);
  }
  window.addEventListener('resize', redimensionar);
  window.addEventListener('orientationchange', () => setTimeout(redimensionar, 250)); // iOS mede tarde
  if (window.ResizeObserver) new ResizeObserver(redimensionar).observe(container);
  redimensionar();

  function definirVista(nova) {
    vista = nova;
    const emPlanta = vista === 'planta';
    teto.visible = !emPlanta;
    cena.background.set(emPlanta ? 0xe9e7e1 : 0x1b1d21); // planta 'no papel'
    planta.extras.visible = emPlanta;
    eletrica.grupo.visible = !emPlanta;
    teste3d.grupo.visible = !emPlanta;
    camadaRotulos.hidden = !emPlanta;
    controles.ativo = !emPlanta;
    if (emPlanta) controles.soltar();
  }

  const relogio = new THREE.Timer();
  const aoQuadro = [];
  function quadro() {
    relogio.update();
    const dt = relogio.getDelta();
    controles.atualizar(dt);
    eletrica.animar(dt);
    teste3d.animar(dt);
    if (vista === 'planta') {
      planta.atualizar(camFP.position, controles.yaw(), largura, altura);
      renderer.render(cena, planta.camera);
    } else {
      renderer.render(cena, camFP);
    }
    for (const fn of aoQuadro) fn(dt);
  }
  renderer.setAnimationLoop(quadro);

  return {
    renderer,
    controles,
    definirVista,
    get vista() {
      return vista;
    },
    /** Registra uma funcao chamada a cada quadro com o dt (FPS, mira, progresso). */
    aoQuadro: (fn) => aoQuadro.push(fn),
    /** O que esta sob a mira (centro da tela), em cm. */
    mirar: () => (vista === 'primeira-pessoa' ? eletrica.mirar(camFP, teste3d.alvos) : null),
    /** Redesenha pontos, caixas e eletrodutos a partir do estado (e os rotulos da planta). */
    desenharEletrica(estado, opcoes) {
      planta.definirRotulos(eletrica.desenhar(estado, opcoes));
    },
    /** Etapas 6 e 7: { estado, etapaId, efeitos, circuitoSelecionado }. */
    desenharTeste: (opcoes) => teste3d.desenhar(opcoes),
    definirPrevia: (pontos) => eletrica.definirPrevia(pontos),
    definirFita: (pos, normal) => eletrica.definirFita(pos, normal),
    /** Debug: ponto do mundo (cm) → pixel na tela (primeira pessoa). */
    projetar(xCm, yCm, zCm) {
      camFP.updateMatrixWorld();
      const v = new THREE.Vector3(xCm * CM, yCm * CM, zCm * CM).project(camFP);
      return { x: ((v.x + 1) / 2) * largura, y: ((1 - v.y) / 2) * altura, visivel: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    /** Debug: posiciona o jogador (cm) e o olhar (graus). */
    posicionar: (x, z, yawGraus, pitchGraus) => controles.posicionar(x, z, yawGraus, pitchGraus),
    infoDebug: () => ({
      posicaoCm: { x: camFP.position.x / CM, y: camFP.position.y / CM, z: camFP.position.z / CM },
      alturaOlhosCm: ALTURA_OLHOS_CM,
      fovVerticalGraus: camFP.fov,
      fovHorizontalGraus: fovHorizontal(camFP.fov, camFP.aspect),
      yawGraus: THREE.MathUtils.radToDeg(controles.yaw()),
      chamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
    }),
  };
}
