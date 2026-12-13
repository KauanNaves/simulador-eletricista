// Liga renderer, luzes, obra, cameras e controles. Unico ponto de entrada do three.js.
import * as THREE from 'three';
import { construirObra, CM } from './construir.js';
import { criarControles } from './controles.js';
import { ALTURA_OLHOS_CM, fovVertical, fovHorizontal } from './camera.js';
import { criarVistaPlanta } from './vistaPlanta.js';
import { obstaculosDaFase, posicaoInicial } from './planta.js';
import { criarEletrica } from './eletrica.js';
import { criarTeste3d } from './teste3d.js';
import { escolherQualidade } from './qualidade.js';
import { criarMateriais, definirAmbiente } from './materiais.js';
import { lampadaPendente, colocar } from './moveis.js';

// Lampadas de obra (cm): gancho no teto e comprimento do fio. A primeira e a principal (com sombra).
const LAMPADAS_OBRA = [
  { x: 130, z: 170, fio: 42, intensidade: 5 },
  { x: 95, z: 318, fio: 36, intensidade: 2.6, alcance: 3.2 },
];

/** Lampadas penduradas, gambiarra de fio pelo teto e as luzes. */
function iluminacaoObra(fase, qualidade) {
  const g = new THREE.Group();
  g.name = 'iluminacao-obra';
  const pe = fase.peDireitoCm;
  const luzes = [];
  LAMPADAS_OBRA.forEach((l, i) => {
    const lamp = colocar(lampadaPendente({ fioCm: l.fio }), { x: l.x, z: l.z, y: pe });
    lamp.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });
    g.add(lamp);
    const luz = new THREE.PointLight(0xfff0dc, l.intensidade, l.alcance ?? 0, 2);
    luz.position.set(l.x * CM, (pe - l.fio - 13) * CM, l.z * CM);
    if (i === 0 && qualidade.sombras) {
      luz.castShadow = true;
      luz.shadow.mapSize.set(qualidade.tamSombra, qualidade.tamSombra);
      luz.shadow.camera.near = 0.05;
      luz.shadow.camera.far = 8;
      luz.shadow.bias = -0.002;
      luz.shadow.normalBias = 0.03;
      luz.shadow.radius = 3;
    }
    g.add(luz);
    luzes.push(luz);
  });
  // Fio da gambiarra: do gancho do banheiro, por baixo da verga da porta, ate o gancho do corredor e a parede.
  const porta = [].concat(fase.porta || [])[0];
  const [a, b] = LAMPADAS_OBRA;
  const y = (pe - 1.5) * CM;
  const pts = [[a.x, y, a.z], [a.x + 3, y - 0.03, a.z + 40]];
  if (porta) {
    const xp = porta.xFim - 8;
    const vY = (porta.alturaCm - 4) * CM;
    pts.push([xp, y - 0.05, 236], [xp, vY, 252], [xp, vY, 264], [xp, y - 0.05, 280]);
  }
  pts.push([b.x + 10, y - 0.02, b.z - 8], [b.x, y, b.z], [b.x - 40, y, b.z + 4], [3, y, b.z + 6], [1.5, y - 0.6, b.z + 6]);
  const curva = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(px * CM, py, pz * CM)));
  const fio = new THREE.Mesh(new THREE.TubeGeometry(curva, 70, 0.003, 5), criarMateriais().fio);
  g.add(fio);
  return { grupo: g, luzes };
}

export function criarCena({ container, camadaRotulos, fase, qualidade: qualidadePedida }) {
  const qualidade = escolherQualidade(qualidadePedida);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1)); // leve para video integrado
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = qualidade.exposicao;
  // Sombras so na qualidade alta, so da lampada principal, e so recalculadas quando a obra muda
  // (a obra e estatica; pontos, caixas e eletrodutos nao projetam sombra).
  renderer.shadowMap.enabled = qualidade.sombras;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  container.appendChild(renderer.domElement);
  definirAmbiente(renderer);

  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0x1b1d21);

  // Luz: ambiente suave de ceu/chao + lampadas de obra penduradas (fio e bulbo visiveis).
  cena.add(new THREE.HemisphereLight(0xeef1f5, 0x7a746c, 2.0));
  const { obra, teto, obstaculos } = construirObra(fase);
  cena.add(obra);
  // Fora de `obra`: a mira (raycast) nao enxerga a lampada nem o fio.
  const ilum = iluminacaoObra(fase, qualidade);
  cena.add(ilum.grupo);

  // FOV vertical sai da proporcao (horizontal ~80°, vertical entre 50° e 70°): ver camera.js.
  const camFP = new THREE.PerspectiveCamera(fovVertical(16 / 9), 16 / 9, 0.05, 50);
  const controles = criarControles(camFP, renderer.domElement, [...obstaculosDaFase(fase), ...obstaculos]);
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
    ilum.grupo.children.forEach((o) => !o.isLight && (o.visible = !emPlanta));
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
      qualidade: qualidade.nome,
      chamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
    }),
  };
}
