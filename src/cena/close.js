// Close (montagem): a camera sai da primeira pessoa e vai, numa transicao suave, enquadrar de frente uma caixa
// ou o quadro. Orbita limitada (±25° em volta da normal), zoom (roda / pinca de dois dedos) sem atravessar parede,
// raycast de pecas (escolher), arrastar com encaixe e um gizmo de ferramenta (chave de fenda, alicate) que segue
// o cursor/dedo em cima da peca. Ao sair, a camera volta exatamente para onde o jogador estava (e o mouse trava de
// novo no PC se estava travado). Mouse e toque com Pointer Events (touch-action: none no canvas).
//
// API: criarClose({ cena, camera, renderer, controles, obstaculos? }) →
//   entrar(alvo, opcoes) · sair(opcoes) · ativo · emTransicao · atualizar(dt)
//   escolher(xTela, yTela, objetos?) → { objeto, peca, parte, ponto, normal, distancia } | null
//   arrastar.{ iniciar(objeto, opcoes), mover(xTela, yTela), soltar(), ativo }
//   ferramenta(nome | null) ('chave' | 'desencapador' | 'mao') · animarFerramenta('apertar' | 'decapar')
//   definirAlvos(objetos) (o que escolher/gizmo enxergam) · adicionar(obj) / remover(obj) (extras so do close)
//   ao(evento, fn) → desinscrever. Eventos: 'entrou', 'saiu', 'pressionar' (dedo/botao desceu: { x, y, hit, botao }),
//   'toque' (toque/clique curto sem arrastar: { x, y, hit, botao }), 'soltar' ({ x, y, encaixe, evento, t }),
//   'cancelar' (o arrasto foi cancelado por um segundo dedo), 'tecla' (KeyboardEvent; o close segura o teclado
//   enquanto ativo: Esc sai). Dois dedos: pinca = zoom e o meio deles arrasta o alvo; no mouse, botao direito
//   ou do meio (ou Shift) arrasta o alvo.
import * as THREE from 'three';
import { chaveDeFenda, alicateDesencapador, animarPecas } from './pecas.js';
import { som } from './som.js';
import { limitesZoom, zoomAncorado, distFoco, precisaFocar, interpolarFoco, passoInercia, pxDoTamanho, verTudo as poseVerTudo } from './zoomLogica.js';

const GRAUS = Math.PI / 180;
const suaveIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const LIMIAR_ARRASTO_PX = 7;

function vec(v, escala = 1) {
  if (!v) return null;
  if (v.isVector3) return v.clone();
  return new THREE.Vector3(v.x * escala, v.y * escala, v.z * escala);
}

export function criarClose({ cena, camera, renderer, controles, obstaculos = null }) {
  const canvas = renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ouvintes = new Map();
  const emitir = (ev, dados) => {
    for (const fn of ouvintes.get(ev) ?? []) {
      try {
        fn(dados);
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Extras do close (pecas da montagem, demo): ficam num grupo proprio, animados aqui.
  const extras = new THREE.Group();
  extras.name = 'close-extras';
  cena.add(extras);

  let ativo = false;
  let transicao = null; // { de: {pos, quat}, para: {pos, quat}, t, dur, fim }
  let salvo = null; // { pos, quat, travado, near }
  let alvo = null; // { centro, normal, cima, lado, raio }
  const orb = { yaw: 0, pitch: 0, yawAlvo: 0, pitchAlvo: 0, dist: 0.4, distAlvo: 0.4, min: 0.15, max: 1, limite: 25 * GRAUS };
  // Arrasto lateral do alvo (m, nos eixos lado/cima): dois dedos ou botao direito/do meio. Limitado a +-panMax.
  const pan = { x: 0, y: 0, xAlvo: 0, yAlvo: 0, max: 0.1 };
  let opcoesAtuais = {};
  let alvosEscolha = null;
  let botaoVoltar = null;
  // Rodada 20: zoom para mexer nos equipamentos (regras.livre.zoom via configurarZoom). superficie: quanto a peca sob o
  // centro da tela fica a frente do plano do alvo (m; o zoom para antes dela). foco: animacao do enquadramento no item.
  const zoom = { furoM: 0.008, pxNoMaximo: 80, margemM: 0.02, maxFrac: 1.5, focoS: 0.25, raioFocoM: { borne: 0.035, componente: 0.05, emenda: 0.04 }, fracFoco: 0.55, passoBotao: 0.7, atritoPan: 7 };
  let superficie = { m: 0, x: NaN, y: NaN, yaw: NaN, pitch: NaN, t: -1 };
  let foco = null; // { de, para, t, dur }
  const inercia = { vx: 0, vy: 0, ativa: false, tUlt: 0 };
  let livreNormal = Infinity;

  // ---------- geometria do enquadramento ----------
  function poseOrbita(yaw, pitch, dist) {
    const { normal, cima, lado } = alvo;
    const centro = alvo.centro.clone().addScaledVector(lado, pan.x).addScaledVector(cima, pan.y);
    // Gira a normal: yaw em volta de "cima", pitch em volta de "lado".
    const dir = normal.clone().applyAxisAngle(cima, yaw).applyAxisAngle(lado.clone().applyAxisAngle(cima, yaw), -pitch).normalize();
    const pos = centro.clone().addScaledVector(dir, dist);
    // Olha sempre ao longo de -dir (rodada 20: com o zoom no fundo do quadro a camera pode passar do plano do alvo).
    const m = new THREE.Matrix4().lookAt(pos, pos.clone().sub(dir), cima);
    return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m), dir };
  }

  /** Maior distancia sem atravessar parede/objeto na direcao dir (raycast a partir do centro). */
  function distLivre(dir) {
    const alvos = obstaculos ?? [cena.getObjectByName('obra')].filter(Boolean);
    if (!alvos.length) return Infinity;
    ray.set(alvo.centro.clone().addScaledVector(dir, 0.03), dir);
    ray.near = 0;
    ray.far = 5;
    const h = ray.intersectObjects(alvos, true).find((x) => x.object.visible);
    return h ? h.distance + 0.03 - 0.06 : Infinity;
  }

  function distanciaParaRaio(raio, alturaUtil = 1) {
    const vfov = 2 * Math.atan(Math.tan((camera.fov * GRAUS) / 2) * alturaUtil);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    return (raio / Math.tan(Math.min(vfov, hfov) / 2)) * 1.12;
  }

  // ---------- entrar / sair ----------
  /**
   * alvo: Object3D (centro da caixa envolvente; normal = +z do objeto no mundo) ou
   *       { pos: {x,y,z} cm | centro: Vector3 m, normal: {x,y,z}, raioCm }.
   * opcoes: { normal, raioCm, distanciaM, duracao (s, 0,5), orbitaGraus (25), ferramenta, botaoVoltar, aoSair,
   *   alturaUtilFrac (fracao da altura da tela livre de UI), subirFrac (quanto o alvo sobe na tela), panMaxM }.
   */
  function entrar(objAlvo, opcoes = {}) {
    let centro, normal, raio;
    if (objAlvo?.isObject3D) {
      objAlvo.updateMatrixWorld(true);
      const caixa = new THREE.Box3().setFromObject(objAlvo);
      centro = caixa.getCenter(new THREE.Vector3());
      normal = vec(opcoes.normal) ?? new THREE.Vector3(0, 0, 1).transformDirection(objAlvo.matrixWorld);
      raio = opcoes.raioCm ? opcoes.raioCm / 100 : caixa.getSize(new THREE.Vector3()).length() / 2;
    } else {
      centro = objAlvo.centro ? vec(objAlvo.centro) : vec(objAlvo.pos, 0.01);
      normal = vec(opcoes.normal ?? objAlvo.normal);
      raio = (opcoes.raioCm ?? objAlvo.raioCm ?? 12) / 100;
    }
    normal.normalize();
    if (opcoes.deslocarCm) centro.add(vec(opcoes.deslocarCm, 0.01));
    // "Cima" da tela: y do mundo na parede; no teto, a frente horizontal do jogador.
    let cima = new THREE.Vector3(0, 1, 0);
    if (Math.abs(normal.y) > 0.9) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      f.y = 0;
      cima = f.lengthSq() > 1e-4 ? f.normalize() : new THREE.Vector3(0, 0, -1);
    }
    const lado = new THREE.Vector3().crossVectors(cima, normal).normalize();
    cima = new THREE.Vector3().crossVectors(normal, lado).normalize();
    if (!ativo) {
      salvo = { pos: camera.position.clone(), quat: camera.quaternion.clone(), travado: !!controles?.pointer?.isLocked, near: camera.near };
      controles?.soltar?.();
      if (controles) controles.bloqueado = true;
    }
    alvo = { centro, normal, cima, lado, raio };
    opcoesAtuais = opcoes;
    const d = opcoes.distanciaM ?? distanciaParaRaio(raio, opcoes.alturaUtilFrac ?? 1);
    // Barras da UI em cima/embaixo: o alvo sobe para o meio da area livre (subirFrac da altura da tela).
    if (opcoes.subirFrac) centro.addScaledVector(cima, -opcoes.subirFrac * 2 * d * Math.tan((camera.fov * GRAUS) / 2));
    orb.limite = (opcoes.orbitaGraus ?? 25) * GRAUS;
    // Rodada 20: limites pelo tamanho do furo de barra na tela (zoomLogica.limitesZoom) e pela peca sob o centro.
    livreNormal = distLivre(normal);
    orb.dist = orb.distAlvo = Math.min(d, livreNormal);
    orb.d0 = orb.dist; // rodada 19: distancia do enquadramento (o toque duplo volta para ela)
    superficie = { m: 0, x: NaN, y: NaN, yaw: NaN, pitch: NaN, t: -1 };
    foco = null;
    inercia.ativa = false;
    aplicarLimites();
    ultimoToque = null;
    orb.yaw = orb.pitch = orb.yawAlvo = orb.pitchAlvo = 0;
    pan.x = pan.y = pan.xAlvo = pan.yAlvo = 0;
    pan.max = opcoes.panMaxM ?? raio * 0.75;
    camera.near = 0.01;
    camera.updateProjectionMatrix();
    const para = poseOrbita(0, 0, orb.dist);
    transicao = { de: { pos: camera.position.clone(), quat: camera.quaternion.clone() }, para, t: 0, dur: opcoes.duracao ?? 0.5, fim: null };
    ativo = true;
    document.documentElement.classList.add('em-close');
    canvas.style.touchAction = 'none';
    ligarEventos(true);
    if (opcoes.ferramenta !== undefined) ferramenta(opcoes.ferramenta);
    if (opcoes.botaoVoltar) mostrarVoltar(true);
    emitir('entrou', { alvo });
  }

  /** Volta para a primeira pessoa (mesma posicao e orientacao de antes). opcoes: { duracao }. */
  function sair(opcoes = {}) {
    if (!ativo || !salvo) return;
    if (arrasto) soltarArrasto(true);
    ligarEventos(false);
    mostrarVoltar(false);
    ferramenta(null);
    const volta = salvo;
    transicao = {
      de: { pos: camera.position.clone(), quat: camera.quaternion.clone() },
      para: { pos: volta.pos.clone(), quat: volta.quat.clone() },
      t: 0,
      dur: opcoes.duracao ?? opcoesAtuais.duracao ?? 0.5,
      fim: () => {
        camera.position.copy(volta.pos);
        camera.quaternion.copy(volta.quat);
        camera.near = volta.near;
        camera.updateProjectionMatrix();
        ativo = false;
        alvo = null;
        salvo = null;
        document.documentElement.classList.remove('em-close');
        if (controles) {
          controles.bloqueado = false;
          // Devolve o mouse travado no PC (precisa de gesto recente; sem ele o clique no canvas trava como sempre).
          if (volta.travado && !controles.modoToque) controles.travar?.();
        }
        const fn = opcoesAtuais.aoSair;
        opcoesAtuais = {};
        fn?.();
        emitir('saiu', {});
      },
    };
  }

  // ---------- a cada quadro ----------
  function atualizar(dt) {
    animarPecas(extras, dt);
    if (transicao) {
      transicao.t = Math.min(1, transicao.t + dt / Math.max(0.001, transicao.dur));
      const k = suaveIO(transicao.t);
      camera.position.lerpVectors(transicao.de.pos, transicao.para.pos, k);
      camera.quaternion.slerpQuaternions(transicao.de.quat, transicao.para.quat, k);
      if (transicao.t >= 1) {
        const fim = transicao.fim;
        transicao = null;
        fim?.();
      }
      atualizarGizmo(dt);
      return;
    }
    if (!ativo || !alvo) return;
    if (foco) {
      // Rodada 20: foco no item / Ver tudo: zoom e pan animados (focoS), sem a suavizacao exponencial.
      foco.t = Math.min(1, foco.t + dt / foco.dur);
      const v = interpolarFoco(foco.de, foco.para, foco.t);
      orb.dist = orb.distAlvo = v.dist;
      pan.x = pan.xAlvo = v.panX;
      pan.y = pan.yAlvo = v.panY;
      if (foco.para.yaw != null) {
        const kk = foco.t >= 1 ? 1 : 1 - Math.exp(-dt * 18);
        orb.yaw = orb.yawAlvo = orb.yaw + (foco.para.yaw - orb.yaw) * kk;
        orb.pitch = orb.pitchAlvo = orb.pitch + (foco.para.pitch - orb.pitch) * kk;
      }
      if (foco.t >= 1) foco = null;
    } else if (inercia.ativa) {
      const r = passoInercia(inercia.vx, inercia.vy, dt, zoom.atritoPan);
      const nx = THREE.MathUtils.clamp(pan.xAlvo + r.dx, -pan.max, pan.max), ny = THREE.MathUtils.clamp(pan.yAlvo + r.dy, -pan.max, pan.max);
      // Bateu no limite do pan: para naquele eixo (sem quicar).
      inercia.vx = nx === pan.xAlvo + r.dx ? r.vx : 0;
      inercia.vy = ny === pan.yAlvo + r.dy ? r.vy : 0;
      pan.xAlvo = nx;
      pan.yAlvo = ny;
      inercia.ativa = !r.parado && (inercia.vx || inercia.vy);
    }
    atualizarSuperficie();
    const k = 1 - Math.exp(-dt * 14);
    orb.yaw += (orb.yawAlvo - orb.yaw) * k;
    orb.pitch += (orb.pitchAlvo - orb.pitch) * k;
    orb.dist += (orb.distAlvo - orb.dist) * k;
    pan.x += (pan.xAlvo - pan.x) * k;
    pan.y += (pan.yAlvo - pan.y) * k;
    // Quase parado: encosta no alvo (sem tremer em sub-pixel e o render sob demanda para de desenhar).
    if (Math.abs(orb.dist - orb.distAlvo) < 1e-5) orb.dist = orb.distAlvo;
    if (Math.abs(pan.x - pan.xAlvo) < 1e-5) pan.x = pan.xAlvo;
    if (Math.abs(pan.y - pan.yAlvo) < 1e-5) pan.y = pan.yAlvo;
    if (Math.abs(orb.yaw - orb.yawAlvo) < 1e-5) orb.yaw = orb.yawAlvo;
    if (Math.abs(orb.pitch - orb.pitchAlvo) < 1e-5) orb.pitch = orb.pitchAlvo;
    let pose = poseOrbita(orb.yaw, orb.pitch, orb.dist);
    // Nao atravessa parede: encurta a distancia se algo estiver no caminho.
    const livre = distLivre(pose.dir);
    if (livre < orb.dist) pose = poseOrbita(orb.yaw, orb.pitch, Math.max(0.06, livre));
    camera.position.copy(pose.pos);
    camera.quaternion.copy(pose.quat);
    atualizarGizmo(dt);
  }

  // ---------- escolher (raycast) ----------
  function paraNdc(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    return ndc;
  }
  /** O que esta sob o ponto da tela (px do cliente). objetos: lista (recursiva); padrao: definirAlvos ou extras + obra. */
  function escolher(x, y, objetos = null) {
    camera.updateMatrixWorld();
    ray.setFromCamera(paraNdc(x, y), camera);
    ray.near = 0;
    ray.far = 10;
    const lista = objetos ?? alvosEscolha ?? [extras, ...(obstaculos ?? [cena.getObjectByName('obra'), cena.getObjectByName('eletrica'), cena.getObjectByName('teste')].filter(Boolean))];
    const h = ray.intersectObjects(lista, true).find((i) => visivel(i.object) && i.object !== gizmo && !ehDoGizmo(i.object) && !i.object.isSprite && !i.object.isPoints);
    if (!h) return null;
    let parte = null, peca = null;
    for (let o = h.object; o; o = o.parent) {
      if (!parte && o.userData?.base) parte = o;
      if (o.userData?.tipo) {
        peca = o;
        break;
      }
    }
    const normal = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : alvo?.normal.clone() ?? new THREE.Vector3(0, 0, 1);
    return { objeto: h.object, peca, parte, nomeParte: parte?.name ?? null, ponto: h.point.clone(), normal, distancia: h.distance, alvo: h.object.userData.alvo ?? null };
  }
  const visivel = (o) => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };

  // ---------- arrastar com encaixe ----------
  let arrasto = null;
  /**
   * Comeca a arrastar `objeto` (que fica no plano da peca). opcoes: { plano: THREE.Plane (padrao: plano do alvo,
   * um pouco a frente), encaixes: [{ pos: Vector3 mundo, ...dados }], raioM (0,02), aoMover(pos, encaixe), som }.
   */
  function iniciarArrasto(objeto, opcoes = {}) {
    const plano = opcoes.plano ?? new THREE.Plane().setFromNormalAndCoplanarPoint(alvo.normal, objeto.getWorldPosition(new THREE.Vector3()));
    arrasto = { objeto, plano, encaixes: opcoes.encaixes ?? [], raio: opcoes.raioM ?? 0.02, aoMover: opcoes.aoMover, som: opcoes.som !== false, encaixe: null, voltaPos: objeto.position.clone() };
    return arrasto;
  }
  function moverArrasto(x, y) {
    if (!arrasto) return null;
    ray.setFromCamera(paraNdc(x, y), camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(arrasto.plano, p)) return null;
    let melhor = null, dmin = arrasto.raio;
    for (const e of arrasto.encaixes) {
      const d = e.pos.distanceTo(p);
      if (d < dmin) {
        dmin = d;
        melhor = e;
      }
    }
    const destino = melhor ? melhor.pos : p;
    const local = arrasto.objeto.parent ? arrasto.objeto.parent.worldToLocal(destino.clone()) : destino.clone();
    arrasto.objeto.position.copy(local);
    if (melhor && melhor !== arrasto.encaixe && arrasto.som) som.tocar('encaixe');
    arrasto.encaixe = melhor;
    arrasto.aoMover?.(destino, melhor);
    return { pos: destino, encaixe: melhor };
  }
  /** Solta: devolve o encaixe escolhido (o objeto fica nele) ou null (volta para onde estava, se cancelar). */
  function soltarArrasto(cancelar = false) {
    if (!arrasto) return null;
    const a = arrasto;
    arrasto = null;
    if (cancelar || !a.encaixe) {
      if (cancelar) a.objeto.position.copy(a.voltaPos);
      return null;
    }
    return a.encaixe;
  }
  const arrastar = {
    iniciar: iniciarArrasto,
    mover: moverArrasto,
    soltar: soltarArrasto,
    get ativo() {
      return !!arrasto;
    },
  };

  // ---------- gizmo de ferramenta ----------
  let gizmo = null;
  let nomeFerramenta = null;
  const ponteiro = { x: 0, y: 0, visto: false, tipo: 'mouse' };
  const gizmoAnim = { t: 0, tipo: null };
  const ehDoGizmo = (o) => {
    for (; o; o = o.parent) if (o === gizmo) return true;
    return false;
  };
  /** Ferramenta na mao: 'chave' (chave de fenda), 'desencapador', 'mao' ou null. */
  function ferramenta(nome) {
    if (gizmo) {
      cena.remove(gizmo);
      gizmo = null;
    }
    nomeFerramenta = nome ?? null;
    if (nome === 'chave') gizmo = chaveDeFenda();
    else if (nome === 'desencapador') gizmo = alicateDesencapador();
    if (gizmo) {
      gizmo.name = 'gizmo-' + nome;
      gizmo.visible = false;
      gizmo.renderOrder = 4;
      gizmo.traverse((o) => {
        o.castShadow = false;
        o.raycast = () => {};
      });
      cena.add(gizmo);
    }
    canvas.style.cursor = ativo ? (gizmo ? 'none' : nome === 'mao' ? 'grab' : 'pointer') : '';
    return nomeFerramenta;
  }
  /** Animacao curta do gizmo: 'apertar' (gira e afunda) ou 'decapar' (aperta e puxa). */
  function animarFerramenta(tipo = 'apertar') {
    gizmoAnim.tipo = tipo;
    gizmoAnim.t = 0;
  }
  const eixoZ = new THREE.Vector3(0, 0, 1);
  function atualizarGizmo(dt) {
    if (!gizmo) return;
    if (!ativo || transicao || !ponteiro.visto) {
      gizmo.visible = false;
      return;
    }
    const h = escolher(ponteiro.x, ponteiro.y);
    let ponto, normal;
    if (h) {
      ponto = h.ponto;
      normal = h.normal.dot(alvo.normal) > -0.2 ? h.normal : alvo.normal;
    } else {
      ray.setFromCamera(paraNdc(ponteiro.x, ponteiro.y), camera);
      ponto = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(alvo.normal, alvo.centro), ponto)) return;
      normal = alvo.normal;
    }
    // Cabo inclinado para baixo e para a direita da tela, como uma mao segurando (nao tampa a peca).
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const direita = new THREE.Vector3().crossVectors(camDir, camera.up).normalize();
    const baixo = new THREE.Vector3().crossVectors(direita, camDir).normalize().negate();
    const eixo = normal.clone().multiplyScalar(Math.cos(38 * GRAUS)).addScaledVector(direita.multiplyScalar(0.55).add(baixo.multiplyScalar(0.85)).normalize(), Math.sin(38 * GRAUS)).normalize();
    let afunda = 0, giro = 0;
    if (gizmoAnim.tipo) {
      gizmoAnim.t += dt;
      const t = Math.min(1, gizmoAnim.t / 0.45);
      afunda = Math.sin(t * Math.PI) * 0.003;
      giro = gizmoAnim.tipo === 'apertar' ? t * Math.PI * 3 : 0;
      if (gizmoAnim.tipo === 'decapar') afunda = -Math.sin(t * Math.PI) * 0.01;
      if (t >= 1) gizmoAnim.tipo = null;
    }
    gizmo.position.copy(ponto).addScaledVector(normal, 0.0015 - afunda);
    gizmo.quaternion.setFromUnitVectors(eixoZ, eixo);
    if (giro) gizmo.rotateZ(giro);
    // Zoom bem perto: a ferramenta encolhe um pouco para nao bater na camera.
    gizmo.scale.setScalar(THREE.MathUtils.clamp((orb.dist - superficie.m) / 0.32, 0.12, 1)); // rodada 20: zoom bem perto, ferramenta menor
    gizmo.visible = true;
  }

  // ---------- botao Voltar (demo/dev; a UI do close tem o seu) ----------
  function mostrarVoltar(v) {
    if (v && !botaoVoltar) {
      botaoVoltar = document.createElement('button');
      botaoVoltar.type = 'button';
      botaoVoltar.textContent = '← Voltar';
      botaoVoltar.className = 'close-voltar';
      Object.assign(botaoVoltar.style, { position: 'fixed', left: '16px', bottom: '16px', zIndex: 30, minWidth: '96px', minHeight: '48px', borderRadius: '10px', border: '0', background: '#f2b705', color: '#17140a', font: '700 1rem system-ui, sans-serif', cursor: 'pointer', touchAction: 'manipulation' });
      botaoVoltar.addEventListener('click', () => sair());
      document.body.append(botaoVoltar);
    } else if (!v && botaoVoltar) {
      botaoVoltar.remove();
      botaoVoltar = null;
    }
  }

  // ---------- eventos (so enquanto ativo) ----------
  const ponteiros = new Map(); // pointerId -> { x, y, x0, y0, t0, botao, arrastando }
  let pinca = null; // { d0, dist0 }
  let ultimoToque = null; // rodada 19: { x, y, t } do ultimo toque de dedo (toque duplo = zoom no ponto)
  const duplo = { ms: 320, px: 34, fator: 0.55 }; // rodada 19: regras.livre.organizar (configurarToqueDuplo)
  /** Ponto da tela no plano do alvo: deslocamento (m) nos eixos lado/cima do enquadramento, ou null. */
  function noPlanoDoAlvo(x, y) {
    if (!alvo) return null;
    ray.setFromCamera(paraNdc(x, y), camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(alvo.normal, alvo.centro), p)) return null;
    const d = p.sub(alvo.centro);
    return { x: d.dot(alvo.lado), y: d.dot(alvo.cima) };
  }
  /**
   * Rodada 19: aproxima a camera no ponto (x, y) da tela (zoom suave: o ponto vem para o meio). opcoes: { fator (0,55:
   * a distancia vezes isto), seAcimaDeFrac (so se a camera estiver mais longe que esta fracao do enquadramento) }.
   * Devolve se aproximou.
   */
  function aproximar(x, y, { fator = 0.55, seAcimaDeFrac = 0 } = {}) {
    if (!ativo || transicao || !alvo) return false;
    pararAnimacoes();
    if (seAcimaDeFrac && orb.distAlvo <= (orb.d0 ?? orb.dist) * seAcimaDeFrac) return false;
    const p = noPlanoDoAlvo(x, y);
    if (p) {
      pan.xAlvo = THREE.MathUtils.clamp(p.x, -pan.max, pan.max);
      pan.yAlvo = THREE.MathUtils.clamp(p.y, -pan.max, pan.max);
    }
    orb.distAlvo = THREE.MathUtils.clamp(superficie.m + efetiva() * fator, orb.min, orb.max);
    return true;
  }
  /** Toque duplo: perto do enquadramento aproxima no ponto; ja aproximado, volta ao enquadramento. */
  function toqueDuplo(x, y) {
    pararAnimacoes();
    if ((orb.distAlvo ?? 0) < (orb.d0 ?? orb.dist) * 0.7) {
      orb.distAlvo = THREE.MathUtils.clamp(orb.d0 ?? orb.dist, orb.min, orb.max);
      pan.xAlvo = pan.yAlvo = 0;
    } else aproximar(x, y, { fator: duplo.fator });
  }
  function aoDescer(e) {
    if (!ativo || transicao) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* sem captura */
    }
    ponteiro.x = e.clientX;
    ponteiro.y = e.clientY;
    ponteiro.visto = true;
    ponteiro.tipo = e.pointerType;
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), botao: e.button, arrastando: false });
    if (ponteiros.size === 2) {
      if (arrasto) {
        soltarArrasto(true);
        emitir('cancelar', {});
      }
      const [a, b] = [...ponteiros.values()];
      pararAnimacoes();
      pinca = { d0: Math.hypot(a.x - b.x, a.y - b.y), dist0: efetiva(), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    // Botao direito/do meio (ou Shift) arrasta o alvo para o lado em vez de orbitar.
    if (ponteiros.size === 1 && (e.button === 1 || e.button === 2 || e.shiftKey)) {
      pararAnimacoes();
      ponteiros.get(e.pointerId).pan = true;
      return;
    }
    if (ponteiros.size === 1) emitir('pressionar', { x: e.clientX, y: e.clientY, hit: escolher(e.clientX, e.clientY), botao: e.button, evento: e, t: e.timeStamp });
  }
  function aoMover(e) {
    if (!ativo) return;
    if (e.pointerType === 'mouse' || ponteiros.has(e.pointerId)) {
      ponteiro.x = e.clientX;
      ponteiro.y = e.clientY;
      ponteiro.visto = true;
      ponteiro.tipo = e.pointerType;
    }
    const p = ponteiros.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pinca && ponteiros.size >= 2) {
      const [a, b] = [...ponteiros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      // O meio dos dois dedos andando arrasta o alvo (ver outra parte da peca com zoom).
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      moverPan(mx - pinca.mx, my - pinca.my, e.timeStamp);
      pinca.mx = mx;
      pinca.my = my;
      // Rodada 20: a pinca aproxima o ponto entre os dedos (ele fica parado sob os dedos), nao o centro da tela.
      if (d > 10) zoomNoPonto(superficie.m + pinca.dist0 * (pinca.d0 / d), mx, my);
      return;
    }
    if (p.pan) {
      moverPan(dx, dy, e.timeStamp);
      return;
    }
    if (!p.arrastando && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > LIMIAR_ARRASTO_PX) p.arrastando = true;
    if (arrasto) {
      moverArrasto(e.clientX, e.clientY);
      return;
    }
    if (p.arrastando) {
      const k = (2.2 * Math.PI) / Math.max(400, canvas.clientWidth);
      orb.yawAlvo = THREE.MathUtils.clamp(orb.yawAlvo - dx * k, -orb.limite, orb.limite);
      orb.pitchAlvo = THREE.MathUtils.clamp(orb.pitchAlvo + dy * k, -orb.limite, orb.limite);
    }
  }
  function aoSubir(e) {
    const p = ponteiros.get(e.pointerId);
    if (!p) return;
    ponteiros.delete(e.pointerId);
    const eraPinca = !!pinca;
    if (ponteiros.size < 2) pinca = null;
    // Rodada 20: soltou o pan (dois dedos ou botao direito) ainda andando: inercia leve.
    if ((p.pan || eraPinca) && ponteiros.size === 0) soltarPan(e.timeStamp);
    if (e.type === 'pointercancel') {
      if (arrasto) {
        soltarArrasto(true);
        emitir('cancelar', {});
      }
      return;
    }
    if (arrasto) {
      const enc = soltarArrasto();
      emitir('soltar', { x: e.clientX, y: e.clientY, encaixe: enc, evento: e, t: e.timeStamp });
      return;
    }
    if (p.pan) return;
    const curto = performance.now() - p.t0 < 600;
    if (!p.arrastando && curto && ponteiros.size === 0) {
      // Rodada 19: dois toques rapidos no mesmo lugar (dedo) = zoom no ponto; o 2o toque nao vira acao.
      const agora = e.timeStamp || performance.now(); // hora do evento (o quadro lento nao separa os dois toques)
      const ehDuplo = e.pointerType !== 'mouse' && ultimoToque && agora - ultimoToque.t < duplo.ms && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < duplo.px;
      ultimoToque = ehDuplo ? null : { x: e.clientX, y: e.clientY, t: agora };
      if (ehDuplo) {
        toqueDuplo(e.clientX, e.clientY);
        emitir('toqueDuplo', { x: e.clientX, y: e.clientY, evento: e });
      } else emitir('toque', { x: e.clientX, y: e.clientY, hit: escolher(e.clientX, e.clientY), botao: p.botao, evento: e });
    }
    if (e.pointerType !== 'mouse' && ponteiros.size === 0 && !gizmoAnim.tipo) ponteiro.visto = gizmo ? ponteiro.visto : false;
  }
  /** Arrasta o alvo na tela (px): o ponto sob os dedos acompanha o movimento. t: hora do evento (inercia). */
  function moverPan(dxPx, dyPx, t = performance.now()) {
    const mPorPx = (2 * efetiva() * Math.tan((camera.fov * GRAUS) / 2)) / Math.max(1, canvas.clientHeight);
    const ax = pan.xAlvo, ay = pan.yAlvo;
    pan.xAlvo = THREE.MathUtils.clamp(pan.xAlvo - dxPx * mPorPx, -pan.max, pan.max);
    pan.yAlvo = THREE.MathUtils.clamp(pan.yAlvo + dyPx * mPorPx, -pan.max, pan.max);
    // Velocidade do pan (m/s, media curta) para a inercia ao soltar.
    const dt = Math.max(0.004, (t - inercia.tUlt) / 1000);
    if (dt < 0.25) {
      const a = Math.min(1, dt / 0.06);
      inercia.vx += ((pan.xAlvo - ax) / dt - inercia.vx) * a;
      inercia.vy += ((pan.yAlvo - ay) / dt - inercia.vy) * a;
    } else inercia.vx = inercia.vy = 0;
    inercia.tUlt = t;
  }
  function soltarPan(t = performance.now()) {
    const parado = (t - inercia.tUlt) / 1000 > 0.08; // dedo parou antes de soltar: sem inercia
    const v = Math.hypot(inercia.vx, inercia.vy);
    // Velocidade limitada (sem "voar" para fora) e so acima de um minimo (sem tremer).
    const vmax = (pan.max || 0.1) * 3;
    if (parado || v < 0.01) return void (inercia.vx = inercia.vy = 0, (inercia.ativa = false));
    if (v > vmax) (inercia.vx *= vmax / v), (inercia.vy *= vmax / v);
    inercia.ativa = true;
  }
  function pararAnimacoes() {
    foco = null;
    inercia.ativa = false;
    inercia.vx = inercia.vy = 0;
  }
  /** Rodada 20: zoom para novaDist mantendo parado o ponto da tela (x, y) (px do cliente). */
  function zoomNoPonto(novaDist, x, y) {
    const r = canvas.getBoundingClientRect();
    const alt = r.height || canvas.clientHeight;
    const nova = THREE.MathUtils.clamp(novaDist, orb.min, orb.max);
    const z = zoomAncorado({ panX: pan.xAlvo, panY: pan.yAlvo, dist: orb.distAlvo, novaDist: nova, sx: x - (r.left + r.width / 2), sy: y - (r.top + alt / 2), fovGraus: camera.fov, alturaPx: alt });
    orb.distAlvo = nova;
    pan.xAlvo = THREE.MathUtils.clamp(z.panX, -pan.max, pan.max);
    pan.yAlvo = THREE.MathUtils.clamp(z.panY, -pan.max, pan.max);
  }
  function aoRoda(e) {
    if (!ativo) return;
    e.preventDefault();
    e.stopPropagation();
    pararAnimacoes();
    // Rodada 20: a roda aproxima o ponto sob o cursor.
    zoomNoPonto(superficie.m + efetiva() * Math.exp(e.deltaY * 0.0012), e.clientX, e.clientY);
  }

  // ---------- rodada 20: limites, superficie, foco e Ver tudo ----------
  /** Distancia da camera ate a peca sob o centro da tela (o zoom e o pan contam a partir dela, nao do plano do alvo). */
  const efetiva = () => Math.max(0.005, orb.distAlvo - superficie.m);
  const alturaCanvas = () => canvas.getBoundingClientRect().height || canvas.clientHeight || 1;
  function aplicarLimites() {
    const l = limitesZoom({ d0: orb.d0 ?? orb.dist, superficieM: superficie.m, furoM: zoom.furoM, pxNoMaximo: zoom.pxNoMaximo, fovGraus: camera.fov, alturaPx: alturaCanvas(), margemM: zoom.margemM, maxFrac: zoom.maxFrac, livreM: livreNormal });
    orb.min = l.min;
    orb.max = l.max;
    if (!foco) orb.distAlvo = THREE.MathUtils.clamp(orb.distAlvo, orb.min, orb.max);
  }
  /**
   * Quanto a peca sob o centro da tela fica a frente do plano do alvo (raio de fora para dentro; negativo = atras).
   * So recalcula quando o pan/orbita andou, no maximo a cada 80 ms (um raio: custo baixo no perfil baixa).
   */
  function atualizarSuperficie() {
    const agora = performance.now();
    const mudou = Math.abs(pan.xAlvo - superficie.x) > 0.002 || Math.abs(pan.yAlvo - superficie.y) > 0.002 || Math.abs(orb.yawAlvo - superficie.yaw) > 0.01 || Math.abs(orb.pitchAlvo - superficie.pitch) > 0.01;
    if (!(mudou && agora - superficie.t > 80) && superficie.t >= 0) return;
    const pose = poseOrbita(orb.yawAlvo, orb.pitchAlvo, 1);
    const centro = alvo.centro.clone().addScaledVector(alvo.lado, pan.xAlvo).addScaledVector(alvo.cima, pan.yAlvo);
    const inicio = Math.min(orb.max, distLivre(pose.dir)) - 0.005;
    ray.set(centro.clone().addScaledVector(pose.dir, inicio), pose.dir.clone().negate());
    ray.camera = camera; // sprites (rotulos) pedem a camera no raycast
    ray.near = 0;
    ray.far = inicio + 0.2;
    const lista = alvosEscolha ?? [extras, ...(obstaculos ?? [cena.getObjectByName('obra')].filter(Boolean))];
    const h = ray.intersectObjects(lista, true).find((i) => visivel(i.object) && !ehDoGizmo(i.object) && !i.object.isSprite && !i.object.isPoints && !i.object.isLine);
    superficie = { m: h ? inicio - h.distance : 0, x: pan.xAlvo, y: pan.yAlvo, yaw: orb.yawAlvo, pitch: orb.pitchAlvo, t: agora };
    aplicarLimites();
  }
  function animar(para, dur = zoom.focoS) {
    inercia.ativa = false;
    foco = { de: { dist: orb.dist, panX: pan.x, panY: pan.y }, para, t: 0, dur: Math.max(0.01, dur) };
  }
  /**
   * Rodada 20: enquadra suavemente a regiao do item sob (x, y) (px do cliente): o ponto vai para o meio e a camera
   * chega a distancia que mostra raioM em volta dele. So mexe se precisar (camera longe ou item fora do miolo).
   * opcoes: { raioM | tipo ('borne' | 'componente' | 'emenda'), forcar }. Devolve se vai mexer.
   */
  function focar(x, y, { raioM, tipo, forcar = false } = {}) {
    if (!ativo || transicao || !alvo) return false;
    const r = canvas.getBoundingClientRect();
    const raio = raioM ?? zoom.raioFocoM[tipo] ?? 0.03;
    const h = escolher(x, y);
    let px, py, prof = 0;
    if (h) {
      const d = h.ponto.clone().sub(alvo.centro);
      px = d.dot(alvo.lado);
      py = d.dot(alvo.cima);
      prof = d.dot(alvo.normal); // pode ser negativo (peca no fundo, atras do plano do alvo)
    } else {
      const p = noPlanoDoAlvo(x, y);
      if (!p) return false;
      px = p.x;
      py = p.y;
    }
    const dist = THREE.MathUtils.clamp(prof + distFoco(raio, camera.fov, camera.aspect, zoom.fracFoco), orb.min, orb.max);
    if (!forcar && !precisaFocar({ dist: orb.distAlvo - prof, distAlvo: dist - prof, sx: x - (r.left + r.width / 2), sy: y - (r.top + r.height / 2), larg: r.width, alt: r.height })) return false;
    // Nunca afasta no foco (so aproxima ou centraliza).
    animar({ dist: Math.min(dist, orb.distAlvo), panX: THREE.MathUtils.clamp(px, -pan.max, pan.max), panY: THREE.MathUtils.clamp(py, -pan.max, pan.max) });
    return true;
  }
  /**
   * Rodada 21 (bancada): enquadra o ponto p (m, mundo) a distM do plano dele, com o ponto deslocado (dxPx, dyPx) do
   * meio da tela (positivo: para a esquerda/para cima, para sobrar lugar ao painel do lado). Animado; devolve se mexeu.
   */
  function focarPonto(p, { distM, dxPx = 0, dyPx = 0 } = {}) {
    if (!ativo || transicao || !alvo || !p) return false;
    const d = new THREE.Vector3(p.x, p.y, p.z).sub(alvo.centro);
    const prof = d.dot(alvo.normal);
    const dist = THREE.MathUtils.clamp(prof + distM, orb.min, orb.max);
    const m = ((2 * (dist - prof) * Math.tan((camera.fov * GRAUS) / 2)) / Math.max(1, alturaCanvas()));
    const lim = (k) => THREE.MathUtils.clamp(k, -pan.max, pan.max);
    animar({ dist, panX: lim(d.dot(alvo.lado) + dxPx * m), panY: lim(d.dot(alvo.cima) - dyPx * m) });
    orb.yawAlvo = orb.pitchAlvo = 0;
    return true;
  }
  /** Rodada 20: volta ao enquadramento geral (distancia do enquadramento, sem pan nem orbita), animado. */
  function verTudo() {
    if (!ativo || transicao || !alvo) return false;
    const v = poseVerTudo(THREE.MathUtils.clamp(orb.d0 ?? orb.dist, orb.min, orb.max));
    animar({ dist: v.dist, panX: v.panX, panY: v.panY, yaw: v.yaw, pitch: v.pitch });
    return true;
  }
  /** Rodada 20: botoes + e - (fator < 1 aproxima), no centro da tela. */
  function passoZoom(fator) {
    if (!ativo || transicao || !alvo) return false;
    const dist = THREE.MathUtils.clamp(superficie.m + efetiva() * fator, orb.min, orb.max);
    animar({ dist, panX: pan.xAlvo, panY: pan.yAlvo }, zoom.focoS * 0.8);
    return dist !== orb.distAlvo;
  }
  function aoSairCanvas(e) {
    if (e.pointerType === 'mouse') ponteiro.visto = false;
  }
  const semMenu = (e) => ativo && e.preventDefault();
  // Teclado: enquanto o close esta ativo ele e o dono das teclas (o jogo em primeira pessoa nao recebe).
  function aoTecla(e) {
    if (!ativo || e.target?.closest?.('input, select, textarea')) return;
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      // Rodada 18: o Esc fecha antes o que estiver aberto por cima (caderno, cartao da ajuda).
      if (api.interceptarEsc?.()) return;
      sair();
      return;
    }
    emitir('tecla', e);
  }
  let ligados = false;
  function ligarEventos(v) {
    if (v === ligados) return;
    ligados = v;
    const f = v ? 'addEventListener' : 'removeEventListener';
    canvas[f]('pointerdown', aoDescer, { passive: false });
    window[f]('pointermove', aoMover, { passive: false });
    window[f]('pointerup', aoSubir);
    window[f]('pointercancel', aoSubir);
    canvas[f]('pointerleave', aoSairCanvas);
    canvas[f]('wheel', aoRoda, { passive: false });
    canvas[f]('contextmenu', semMenu);
    window[f]('keydown', aoTecla, true);
    window[f]('keyup', aoTecla, true);
    if (!v) {
      ponteiros.clear();
      pinca = null;
    }
  }

  const api = {
    entrar,
    sair,
    atualizar,
    escolher,
    arrastar,
    ferramenta,
    animarFerramenta,
    get ativo() {
      return ativo;
    },
    get emTransicao() {
      return !!transicao;
    },
    get alvo() {
      return alvo;
    },
    get ferramentaAtual() {
      return nomeFerramenta;
    },
    /** Estado para debug/QA: distancia, orbita (graus), limites. */
    estado: () => ({ ativo, transicao: !!transicao, distM: orb.dist, distAlvoM: orb.distAlvo, d0M: orb.d0 ?? null, yawGraus: orb.yaw / GRAUS, pitchGraus: orb.pitch / GRAUS, minM: orb.min, maxM: orb.max, panM: { x: pan.x, y: pan.y }, panMaxM: pan.max, superficieM: superficie.m, foco: !!foco, inercia: !!inercia.ativa, ferramenta: nomeFerramenta }),
    /** Arrasta o alvo por codigo (m, ja limitado): { x, y } nos eixos lado/cima do enquadramento. */
    deslocar(xM = 0, yM = 0) {
      pan.xAlvo = THREE.MathUtils.clamp(xM, -pan.max, pan.max);
      pan.yAlvo = THREE.MathUtils.clamp(yM, -pan.max, pan.max);
    },
    aproximar,
    toqueDuplo,
    focar,
    focarPonto,
    verTudo,
    passoZoom,
    /** Rodada 20: numeros do zoom (regras.livre.zoom). */
    configurarZoom(cfg = {}) {
      if (cfg.furoBarraMm > 0) zoom.furoM = cfg.furoBarraMm / 1000;
      if (cfg.pxNoMaximo > 0) zoom.pxNoMaximo = cfg.pxNoMaximo;
      if (cfg.margemSuperficieCm >= 0) zoom.margemM = cfg.margemSuperficieCm / 100;
      if (cfg.maxFrac >= 1) zoom.maxFrac = cfg.maxFrac;
      if (cfg.focoMs > 0) zoom.focoS = cfg.focoMs / 1000;
      if (cfg.fracFoco > 0) zoom.fracFoco = cfg.fracFoco;
      if (cfg.passoBotao > 0 && cfg.passoBotao < 1) zoom.passoBotao = cfg.passoBotao;
      if (cfg.atritoPan > 0) zoom.atritoPan = cfg.atritoPan;
      if (cfg.raioFocoCm) for (const [k, v] of Object.entries(cfg.raioFocoCm)) if (v > 0) zoom.raioFocoM[k] = v / 100;
    },
    get passoBotao() {
      return zoom.passoBotao;
    },
    /** Rodada 20 (e2e): tamanho na tela (px CSS) de `tamanhoM` no ponto da peca sob (x, y). */
    medirPx(x, y, tamanhoM = zoom.furoM) {
      const h = escolher(x, y);
      if (!h) return null;
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      return pxDoTamanho(tamanhoM, h.ponto.clone().sub(camera.position).dot(dir), camera.fov, alturaCanvas());
    },
    /** Rodada 20 (e2e): ponto do mundo (m) -> px do cliente. */
    projetar(p) {
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    /** Rodada 20 (e2e): ponto do mundo (m) sob (x, y) na peca (ou no plano do alvo). */
    pontoSob(x, y) {
      const h = escolher(x, y);
      if (h) return { x: h.ponto.x, y: h.ponto.y, z: h.ponto.z };
      ray.setFromCamera(paraNdc(x, y), camera);
      const p = new THREE.Vector3();
      return alvo && ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(alvo.normal, alvo.centro), p) ? { x: p.x, y: p.y, z: p.z } : null;
    },
    /** Rodada 19: tempo (ms) e fator do toque duplo. */
    configurarToqueDuplo({ ms, fator } = {}) {
      if (ms > 0) duplo.ms = ms;
      if (fator > 0 && fator < 1) duplo.fator = fator;
    },
    /** Orbita/zoom por codigo (QA): graus e metros, ja limitados. */
    orbitar(yawGraus = 0, pitchGraus = 0, distM = null) {
      orb.yawAlvo = THREE.MathUtils.clamp(yawGraus * GRAUS, -orb.limite, orb.limite);
      orb.pitchAlvo = THREE.MathUtils.clamp(pitchGraus * GRAUS, -orb.limite, orb.limite);
      if (distM != null) orb.distAlvo = THREE.MathUtils.clamp(distM, orb.min, orb.max);
    },
    /** Gizmo seguindo um ponto da tela (QA sem mouse de verdade). */
    apontar(x, y) {
      ponteiro.x = x;
      ponteiro.y = y;
      ponteiro.visto = true;
    },
    definirAlvos(objs) {
      alvosEscolha = objs?.length ? objs : null;
    },
    adicionar: (o) => extras.add(o),
    remover: (o) => extras.remove(o),
    extras,
    ao(ev, fn) {
      if (!ouvintes.has(ev)) ouvintes.set(ev, new Set());
      ouvintes.get(ev).add(fn);
      return () => ouvintes.get(ev)?.delete(fn);
    },
    /** Rodada 18: () => bool. Com Esc no close, se devolver true o close fica (fechou o caderno/cartao). */
    interceptarEsc: null,
  };
  return api;
}
