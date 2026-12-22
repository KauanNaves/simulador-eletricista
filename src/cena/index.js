// Liga renderer, luzes, obra, cameras e controles. Unico ponto de entrada do three.js.
import * as THREE from 'three';
import { construirObra, fundirPorMaterial, CM } from './construir.js';
import { criarControles } from './controles.js';
import { ALTURA_OLHOS_CM, fovVertical, fovHorizontal } from './camera.js';
import { criarVistaPlanta } from './vistaPlanta.js';
import { obstaculosDaFase, posicaoInicial } from './planta.js';
import { criarEletrica } from './eletrica.js';
import { criarTeste3d } from './teste3d.js';
import { escolherQualidade, ESCALA_MIN } from './qualidade.js';
import { criarMateriais, definirAmbiente, aplicarAberturas, versaoDasAberturas } from './materiais.js';
import { configurarTexturas, progressoTexturas, aoProgressoTexturas, segurarTrocasDeTextura } from './texturas.js';
import { criarEscalonador } from './resolucao.js';
import { assinaturaCena } from './sobDemanda.js';
import { lampadaPendente, colocar } from './moveis.js';
import { criarPortas3d } from './portas3d.js';
import { criarClose } from './close.js';
import { criarPoeira } from './poeira.js';
import { animarPecas } from './pecas.js';
import { criarMontagem3d } from './montagem3d.js';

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

// Casa: uma lampada de obra por comodo, mas so qualidade.luzesCasa luzes de verdade (as mais perto do jogador,
// o comodo atual primeiro). O numero de luzes nao muda: nada de recompilar shader quando o jogador anda.

function iluminacaoCasa(fase, qualidade, renderer) {
  const g = new THREE.Group();
  g.name = 'iluminacao-obra';
  const pe = fase.peDireitoCm;
  const FIO = 40;
  const lampadas = fase.geometria.lampadas.map((l) => ({
    ...l,
    pos: new THREE.Vector3(l.x * CM, (pe - FIO - 13) * CM, l.z * CM),
    // luz proporcional ao comodo (banheiro ~5, sala ~8)
    intensidade: Math.max(4, Math.min(9, 3 + l.areaM2 * 0.35)),
  }));
  const pendentes = new THREE.Group();
  for (const l of lampadas) pendentes.add(colocar(lampadaPendente({ fioCm: FIO }), { x: l.x, z: l.z, y: pe }));
  const malhas = fundirPorMaterial(pendentes, 'lampadas');
  malhas.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  g.add(malhas);
  const n = Math.min(lampadas.length, qualidade.luzesCasa ?? 2);
  const luzes = [];
  for (let i = 0; i < n; i++) {
    const luz = new THREE.PointLight(0xfff0dc, 0, 0, 2);
    if (i === 0 && qualidade.sombras) {
      luz.castShadow = true;
      luz.shadow.mapSize.set(qualidade.tamSombra, qualidade.tamSombra);
      luz.shadow.camera.near = 0.05;
      luz.shadow.camera.far = 9;
      luz.shadow.bias = -0.002;
      luz.shadow.normalBias = 0.03;
      luz.shadow.radius = 3;
    }
    g.add(luz);
    luzes.push(luz);
  }
  const areas = fase.geometria.areas;
  const comodoEm = (xCm, zCm) => areas.find((a) => xCm >= a.x && xCm <= a.x + a.larguraCm && zCm >= a.z && zCm <= a.z + a.profundidadeCm)?.comodo ?? null;
  let chave = '';
  let espera = 0;
  /** A cada 0,2 s: as n lampadas mais perto do jogador (a do comodo atual primeiro) acendem. */
  function atualizar(posCamera, dt, forcar = false) {
    espera -= dt;
    if (espera > 0 && !forcar) return;
    espera = 0.2;
    const aqui = comodoEm(posCamera.x / CM, posCamera.z / CM);
    const ordem = lampadas
      .map((l) => ({ l, d: (l.comodo === aqui ? -100 : 0) + l.pos.distanceTo(posCamera) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((o) => o.l);
    const nova = ordem.map((l) => l.comodo).join('|');
    if (nova === chave) return;
    const sombraMudou = ordem[0]?.comodo !== chave.split('|')[0];
    chave = nova;
    ordem.forEach((l, i) => {
      luzes[i].position.copy(l.pos);
      luzes[i].intensity = l.intensidade;
    });
    if (sombraMudou && qualidade.sombras) renderer.shadowMap.needsUpdate = true;
  }
  return { grupo: g, luzes, atualizar, comodoEm, acesas: () => chave.split('|') };
}

// Livre do zero (rodada 7): nenhuma lampada de obra (pareciam lampadas instaladas). So luz ambiente uniforme
// (hemisferica, sem luz por comodo), clara o bastante para trabalhar em qualquer comodo, com ou sem janela. A
// lampada que o jogador instala e acende (src/cena/livre3d.js) deixa o comodo mais claro e mais quente.
export const AMBIENTE_LIVRE = Object.freeze({ ceu: 0xf2f3f5, chao: 0x8a847b, intensidade: 2.3 });
function iluminacaoLivre(fase) {
  const g = new THREE.Group();
  g.name = 'iluminacao-ambiente';
  const areas = fase.geometria.areas;
  const comodoEm = (xCm, zCm) => areas.find((a) => xCm >= a.x && xCm <= a.x + a.larguraCm && zCm >= a.z && zCm <= a.z + a.profundidadeCm)?.comodo ?? null;
  return { grupo: g, luzes: [], comodoEm, acesas: () => [] };
}

/** iluminacao: 'obra' (lampadas de obra penduradas: Obra guiada) | 'livre' (so ambiente; Livre do zero). */
export function criarCena({ container, camadaRotulos, fase, qualidade: qualidadePedida, eletrica: comEletrica = true, iluminacao = 'obra', portas: opcoesPortas = null }) {
  const qualidade = escolherQualidade(qualidadePedida);
  // Texturas por perfil (so vale antes do 1o criarMateriais; o cache serve as cenas seguintes da pagina).
  configurarTexturas({ fator: qualidade.texturas, anisotropia: qualidade.anisotropia, mipmap: qualidade.mipmap, simples: qualidade.mapasSimples });
  const renderer = new THREE.WebGLRenderer({ antialias: !!qualidade.antialias, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  // Resolucao: pixelRatio entre ESCALA_MIN e o maximo do perfil, guiado pelo tempo de quadro (resolucao.js).
  const prMax = () => Math.max(ESCALA_MIN, Math.min(window.devicePixelRatio || 1, qualidade.pixelRatioMax ?? 1));
  // Muda raramente e nunca com o jogador andando/olhando (cada setPixelRatio realoca o canvas: ver resolucao.js).
  const escalonador = criarEscalonador({ min: ESCALA_MIN, max: prMax(), alvoFps: qualidade.alvoFps ?? 60, intervaloS: qualidade.escalaIntervaloS ?? 10 });
  renderer.setPixelRatio(escalonador.escala);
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
  const fundo = fase.tipo === 'casa' ? 0x39424d : 0x1b1d21; // casa: entardecer (o jogador nasce do lado de fora)
  cena.background = new THREE.Color(fundo);

  // Luz: ambiente suave de ceu/chao + lampadas de obra penduradas (fio e bulbo visiveis).
  const livre = iluminacao === 'livre';
  cena.add(livre ? new THREE.HemisphereLight(AMBIENTE_LIVRE.ceu, AMBIENTE_LIVRE.chao, AMBIENTE_LIVRE.intensidade) : new THREE.HemisphereLight(0xeef1f5, 0x7a746c, 2.0));
  // Rodada 22 (Livre): portas que abrem e fecham (a folha sai da obra e vai para src/cena/portas3d.js).
  const portasMoveis = livre && opcoesPortas !== false;
  const { obra, teto, obstaculos } = construirObra(fase, { portasMoveis });
  cena.add(obra);
  // A obra e estatica (so liga/desliga visible): matrizes calculadas uma vez.
  obra.updateMatrixWorld(true);
  obra.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
  });
  const terreno = obra.getObjectByName('terreno');
  // Fora de `obra`: a mira (raycast) nao enxerga a lampada nem o fio.
  const casa = fase.tipo === 'casa';
  const ilum = livre ? iluminacaoLivre(fase) : casa ? iluminacaoCasa(fase, qualidade, renderer) : iluminacaoObra(fase, qualidade);
  cena.add(ilum.grupo);

  // FOV vertical sai da proporcao (horizontal ~80°, vertical entre 50° e 70°): ver camera.js.
  const camFP = new THREE.PerspectiveCamera(fovVertical(16 / 9), 16 / 9, 0.05, 50);
  const obstControles = [...obstaculosDaFase(fase), ...obstaculos];
  const controles = criarControles(camFP, renderer.domElement, obstControles);
  const portas = portasMoveis ? criarPortas3d({ fase, obstaculos: obstControles, abertaPadrao: opcoesPortas?.abertaPadrao ?? true, duracaoS: opcoesPortas?.animacaoS ?? 0.4 }) : null;
  if (portas) cena.add(portas.grupo);
  const ini = posicaoInicial(fase);
  controles.posicionar(ini.x, ini.z, ini.yawGraus);

  const planta = criarVistaPlanta(fase, camadaRotulos);
  cena.add(planta.extras);

  // Pontos, caixas e eletrodutos do jogador (3D) e o mesmo tracado projetado na planta.
  // Casa (rodada do editor): sem eletrica ainda.
  const vazio = { grupo: new THREE.Group(), grupoPlanta: new THREE.Group(), animar() {}, mirar: () => null, desenhar: () => [], definirPrevia() {}, definirFita() {}, alvos: [] };
  const eletrica = comEletrica ? criarEletrica(fase, obra, { qualidade }) : vazio;
  cena.add(eletrica.grupo);
  eletrica.grupoPlanta.position.y = planta.Y_PLANTA - 0.02;
  // Etapas 6 e 7: disjuntores, pontas de fio, espelhos, lampada e efeitos do teste.
  const teste3d = comEletrica ? criarTeste3d(fase) : { ...vazio, desenhar() {} };
  cena.add(teste3d.grupo);
  planta.extras.add(eletrica.grupoPlanta);
  // Juice: poeira ao chumbar caixa.
  const poeira = criarPoeira();
  cena.add(poeira.objeto);
  // Close (montagem em close): a camera de primeira pessoa e emprestada enquanto ativo.
  const close = criarClose({ cena, camera: camFP, renderer, controles, obstaculos: [obra] });
  // Etapas 7 e 8: caixas e quadro da montagem, derivados de estado.montagem (src/cena/montagem3d.js).
  const montagem3d = comEletrica ? criarMontagem3d({ fase, obra, camera: camFP, canvas: renderer.domElement }) : null;
  if (montagem3d) cena.add(montagem3d.grupo);

  // Medicao (e2e de desempenho): fixo = desenha todo quadro na resolucao maxima do perfil.
  let fixo = false;
  let vista = 'primeira-pessoa';
  let largura = 1;
  let altura = 1;

  const mira = { fator: 1, alvo: 1, s: 0.18 }; // rodada 20: zoom de mira (FOV x fator)
  let forcarQuadro = true; // proximo quadro desenha mesmo sem mudanca (resize, sombra, textura)
  let rodando = false;
  const camAtual = () => (vista === 'planta' ? planta.camera : camFP);
  // Redimensionar o canvas limpa o quadro: so quando o tamanho (ou o dpr) mudou de verdade, e redesenha na hora
  // (o ResizeObserver roda antes da pintura: a tela nunca mostra o canvas limpo).
  let tamAplicado = '';
  function redimensionar() {
    largura = container.clientWidth || window.innerWidth;
    altura = container.clientHeight || window.innerHeight;
    const chave = `${largura}x${altura}@${prMax()}`;
    if (chave === tamAplicado) return;
    tamAplicado = chave;
    const pr = fixo ? prMax() : escalonador.limites(ESCALA_MIN, prMax());
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    renderer.setSize(largura, altura);
    forcarQuadro = true;
    camFP.aspect = largura / altura;
    camFP.fov = fovVertical(camFP.aspect) * (close.ativo || close.emTransicao ? 1 : mira.fator);
    camFP.updateProjectionMatrix();
    planta.ajustar(largura / altura);
    if (rodando) {
      if (vista === 'planta') planta.atualizar(camFP.position, controles.yaw(), largura, altura);
      renderer.render(cena, camAtual());
    }
  }
  const aoGirar = () => setTimeout(redimensionar, 250); // iOS mede tarde
  window.addEventListener('resize', redimensionar);
  window.addEventListener('orientationchange', aoGirar);
  const observador = window.ResizeObserver ? new ResizeObserver(redimensionar) : null;
  observador?.observe(container);
  redimensionar();

  function definirVista(nova) {
    vista = nova;
    const emPlanta = vista === 'planta';
    teto.visible = !emPlanta;
    if (terreno) terreno.visible = !emPlanta; // planta 'no papel'
    ilum.grupo.children.forEach((o) => !o.isLight && (o.visible = !emPlanta));
    cena.background.set(emPlanta ? 0xe9e7e1 : fundo); // planta 'no papel'
    planta.extras.visible = emPlanta;
    eletrica.grupo.visible = !emPlanta;
    if (montagem3d) montagem3d.grupo.visible = !emPlanta;
    teste3d.grupo.visible = !emPlanta;
    camadaRotulos.hidden = !emPlanta;
    controles.ativo = !emPlanta;
    if (emPlanta) controles.soltar();
  }

  // Progresso das texturas completas (geradas no worker): aviso discreto no canto ate terminar.
  const aviso = document.createElement('div');
  aviso.className = 'carregando-texturas';
  aviso.setAttribute('role', 'status');
  Object.assign(aviso.style, {
    position: 'absolute', right: '12px', bottom: '12px', padding: '6px 10px', borderRadius: '8px', font: '600 12px system-ui, sans-serif',
    color: '#f3f1ea', background: 'rgba(21,23,27,0.78)', pointerEvents: 'none', zIndex: 5, transition: 'opacity .4s',
  });
  const mostrarProgresso = (p) => {
    aviso.textContent = `Carregando texturas ${Math.round((100 * p.prontas) / Math.max(1, p.pedidas))}%`;
    if (p.completas) {
      aviso.style.opacity = '0';
      setTimeout(() => aviso.remove(), 450);
    }
  };
  let desligarProgresso = null;
  if (!progressoTexturas().completas) {
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.appendChild(aviso);
    mostrarProgresso(progressoTexturas());
    desligarProgresso = aoProgressoTexturas((p) => {
      mostrarProgresso(p);
      forcarQuadro = true;
      if (p.completas) desligarProgresso?.();
    });
  }

  // Rodada 20: zoom de mira no mundo (segurar Usar no celular / Z no PC): o FOV estreita um pouco e volta ao soltar.
  function atualizarMira(dt) {
    const alvoF = close.ativo || close.emTransicao || vista !== 'primeira-pessoa' ? 1 : mira.alvo;
    if (close.ativo || close.emTransicao) {
      if (mira.fator !== 1) {
        mira.fator = 1;
        camFP.fov = fovVertical(camFP.aspect);
        camFP.updateProjectionMatrix();
      }
      return;
    }
    if (mira.fator === alvoF) return;
    const k = 1 - Math.exp(-dt / Math.max(0.01, mira.s / 3));
    mira.fator += (alvoF - mira.fator) * k;
    if (Math.abs(mira.fator - alvoF) < 0.002) mira.fator = alvoF;
    camFP.fov = fovVertical(camFP.aspect) * mira.fator;
    camFP.updateProjectionMatrix();
    forcarQuadro = true;
  }
  // O close calcula o enquadramento com o FOV da camera: a mira volta ao normal antes de entrar.
  const entrarClose = close.entrar;
  close.entrar = (...args) => {
    mira.alvo = mira.fator = 1;
    camFP.fov = fovVertical(camFP.aspect);
    camFP.updateProjectionMatrix();
    return entrarClose(...args);
  };
  const relogio = new THREE.Timer();
  const aoQuadro = [];
  // Render sob demanda: so desenha quando a assinatura da cena muda (ou a cada BATIMENTO_S, por seguranca).
  const BATIMENTO_S = 2;
  let assinatura = [NaN, NaN];
  let semDesenhar = 0;
  let desenhouAntes = false;
  let versaoAbert = -1;
  const est = { desenhados: 0, pulados: 0 };
  const infoQuadro = { renderizou: false };
  const camAnterior = { p: new THREE.Vector3(NaN, 0, 0), q: new THREE.Quaternion() };
  let portaMexendo = false;
  function quadro(tempo) {
    // Hora do quadro de animacao (rAF), nao a hora em que o callback rodou: o dt segue o ritmo da tela e o
    // movimento nao "tropeca" quando uma tarefa atrasa o callback.
    relogio.update(tempo);
    const dt = relogio.getDelta();
    // Caixas mudaram: recorta a boca na malha da parede (e refaz a sombra).
    if (versaoDasAberturas() !== versaoAbert) {
      versaoAbert = versaoDasAberturas();
      if (aplicarAberturas(obra) && qualidade.sombras) renderer.shadowMap.needsUpdate = true;
    }
    atualizarMira(dt);
    if (close.ativo || close.emTransicao) close.atualizar(dt);
    else controles.atualizar(dt);
    poeira.atualizar(dt);
    // Rodada 22: folha da porta girando (redesenha; a sombra refaz quando para).
    if (portas?.atualizar(dt)) {
      forcarQuadro = true;
      portaMexendo = true;
    } else if (portaMexendo) {
      portaMexendo = false;
      if (qualidade.sombras) renderer.shadowMap.needsUpdate = true;
    }
    animarPecas(teste3d.grupo, dt);
    ilum.atualizar?.(camFP.position, dt);
    eletrica.animar(dt);
    teste3d.animar(dt);
    montagem3d?.animar(dt);
    const emPlanta = vista === 'planta';
    if (emPlanta) planta.atualizar(camFP.position, controles.yaw(), largura, altura);
    const cam = emPlanta ? planta.camera : camFP;
    // Jogador andando, olhando, camera se mexendo (close, debug) ou close em transicao: desenha todo quadro
    // (ritmo constante, sem quadro pulado) e a resolucao nao muda.
    const camMexeu = !camAnterior.p.equals(camFP.position) || !camAnterior.q.equals(camFP.quaternion);
    camAnterior.p.copy(camFP.position);
    camAnterior.q.copy(camFP.quaternion);
    const ocupado = controles.ocupado() || camMexeu || close.emTransicao;
    segurarTrocasDeTextura(ocupado); // textura completa entra com o jogador parado (sem "pulo" de nitidez andando)
    // Resolucao nova so com o jogador parado, ANTES de desenhar: o canvas realocado ja sai desenhado neste quadro.
    if (!fixo) {
      const pr = escalonador.tomar(ocupado);
      if (pr != null) {
        renderer.setPixelRatio(pr);
        forcarQuadro = true;
      }
    }
    const nova = assinaturaCena(cena, cam);
    semDesenhar += dt;
    const desenhar = fixo || ocupado || forcarQuadro || (renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate) || nova[0] !== assinatura[0] || nova[1] !== assinatura[1] || semDesenhar >= BATIMENTO_S;
    infoQuadro.renderizou = desenhar;
    if (desenhar) {
      renderer.render(cena, cam);
      assinatura = nova;
      forcarQuadro = false;
      semDesenhar = 0;
      est.desenhados++;
      // Tempo de quadro so entre dois quadros desenhados seguidos (parado nao conta). Nunca muda aqui (depois de
      // desenhar): a decisao fica pendente e entra no comeco de um quadro com o jogador parado.
      if (desenhouAntes && !fixo) escalonador.amostra(dt * 1000, true);
    } else est.pulados++;
    desenhouAntes = desenhar;
    for (const fn of aoQuadro) fn(dt, infoQuadro);
  }
  renderer.setAnimationLoop(quadro);
  rodando = true;
  ilum.atualizar?.(camFP.position, 0, true);

  /** Para o laco e libera a GPU (trocar de casa ou voltar ao editor). */
  function destruir() {
    renderer.setAnimationLoop(null);
    rodando = false;
    segurarTrocasDeTextura(false);
    desligarProgresso?.();
    aviso.remove();
    window.removeEventListener('resize', redimensionar);
    window.removeEventListener('orientationchange', aoGirar);
    observador?.disconnect();
    controles.soltar();
    controles.ativo = false;
    controles.destruir?.();
    cena.traverse((o) => {
      if (o.isMesh || o.isLine) o.geometry?.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss?.();
    renderer.domElement.remove();
    camadaRotulos.replaceChildren();
  }

  const extrasMira = [];
  return {
    destruir,
    fase,
    /** Casa: comodo em que o jogador esta (id) e quais lampadas estao acesas. */
    comodoAtual: () => ilum.comodoEm?.(camFP.position.x / CM, camFP.position.z / CM) ?? null,
    lampadasAcesas: () => ilum.acesas?.() ?? [],
    renderer,
    controles,
    definirVista,
    get vista() {
      return vista;
    },
    /** Qualidade escolhida (perfil, motivo, GPU), resolucao atual e medicao. */
    desempenho: {
      qualidade,
      /** fixar(true): desenha todo quadro na resolucao maxima (medir); fixar(false): sob demanda + escala dinamica. */
      fixar(v = true) {
        fixo = !!v;
        const pr = fixo ? prMax() : escalonador.limites(ESCALA_MIN, prMax());
        if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
        escalonador.reiniciar();
        forcarQuadro = true;
      },
      /** Pede um quadro novo (algo mudou fora do que a assinatura enxerga). */
      redesenhar: () => (forcarQuadro = true),
      info: () => ({
        perfil: qualidade.nome, motivo: qualidade.motivo, gpu: qualidade.gpu, pixelRatio: renderer.getPixelRatio(), escala: escalonador.escala,
        mudancasEscala: escalonador.mudancas,
        antialias: !!qualidade.antialias, fixo, ...est, texturas: progressoTexturas(),
      }),
    },
    /** Registra uma funcao chamada a cada quadro com (dt, { renderizou }) (FPS, mira, progresso). */
    aoQuadro: (fn) => aoQuadro.push(fn),
    /** Rodada 20: zoom de mira (true: o FOV vai a fator x o normal em ~s segundos; false: volta). */
    mirar3d(ativo, { fator = 0.7, s = 0.18 } = {}) {
      mira.alvo = ativo ? Math.min(1, Math.max(0.4, fator)) : 1;
      mira.s = s;
      forcarQuadro = true;
    },
    get fatorMira() {
      return mira.fator;
    },
    /** O que esta sob a mira (centro da tela), em cm. */
    mirar: () => (vista === 'primeira-pessoa' && !close.ativo && !close.emTransicao ? eletrica.mirar(camFP, [...(montagem3d?.ativo ? [...teste3d.alvos, ...montagem3d.alvos] : teste3d.alvos), ...extrasMira]) : null),
    /** Malhas extras que a mira enxerga (Livre: o padrao de entrada). */
    adicionarAlvos: (lista) => extrasMira.push(...lista),
    /** Livre: luz ambiente (hemisferica) e o perfil de qualidade (luzesCasa: quantas luzes de verdade). */
    iluminacao,
    /** Etapas 7 e 8: montagem 3D (caixas e quadro) derivada do estado. */
    montagem3d,
    /** Rodada 22 (Livre): portas que abrem e fecham (null fora do Livre). mirarPorta: a folha no centro da tela. */
    portas,
    mirarPorta: () => (portas && vista === 'primeira-pessoa' && !close.ativo && !close.emTransicao ? portas.mirar(camFP) : null),
    desenharMontagem: (estado, opcoes) => montagem3d?.desenhar(estado, opcoes),
    /** Montagem em close (src/cena/close.js). */
    close,
    /** Efeitos de "juice": poeira(posCm, normal) solta poeira e caquinhos da parede. */
    efeitos: { poeira: (posCm, normal, opcoes) => poeira.emitir(posCm, normal, opcoes) },
    camera: camFP,
    cena3d: cena,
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
      pixelRatio: renderer.getPixelRatio(),
      chamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
    }),
  };
}
