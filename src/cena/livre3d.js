// Modo Livre no 3D: energia ao vivo por cima da montagem (src/cena/montagem3d.js, sempre ativa no Livre):
// padrao de entrada da concessionaria (caixa de medicao na fachada, haste de terra e a entrada do cabo na parede),
// alavanca de cada componente do trilho, lampada acesa (bocal + luz de verdade, quente), tecla do interruptor,
// chuveiro (agua quando liga, brasa quando o fio esquenta), faisca e clarao no desarme, LED da tomada mirada, a
// previa fantasma do ponto e do quadro na mira e a lanterna do eletricista (SpotLight que segue a camera).
// Luzes de verdade: qualidade.luzesCasa para as lampadas acesas (as mais perto) + a lanterna (sem sombra) + o clarao.
// A contagem nao muda durante o jogo (nao recompila shader). So desenha o que recebe (estado e energiaLivre).
import * as THREE from 'three';
import { ligarDisjuntor, acenderLampada, ligarInterruptor, queimarLampada, manchaFuligem } from './pecas.js';
import { eletrodutosQueimados } from '../jogo/danos.js';
import { idCaixa } from '../jogo/obra.js';
import { pontoDaChave } from '../jogo/aparelhos.js';
import { teclasDe, teclaAcionada } from '../jogo/conjuntos.js';

const CM = 0.01;
const v3 = (p, n = { x: 0, y: 0, z: 0 }, d = 0) => new THREE.Vector3((p.x + n.x * d) * CM, (p.y + n.y * d) * CM, (p.z + n.z * d) * CM);
function orientar(obj, n) {
  if (n.y === -1) obj.rotation.set(Math.PI / 2, 0, 0);
  else obj.rotation.set(0, Math.atan2(n.x, n.z), 0);
}
function texturaBrilho(interno, externo) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, interno);
  r.addColorStop(0.35, externo);
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * cena: o que criarCena devolve (cena3d, montagem3d, camera). fase: a fase do Livre (geometria.padrao);
 * faseAgora(): a fase com o quadro do jogador (faseDoLivre).
 */
export function criarLivre3d({ cena, fase, faseAgora = () => fase }) {
  const grupo = new THREE.Group();
  grupo.name = 'livre';
  cena.cena3d.add(grupo);
  const m3d = cena.montagem3d;

  // ---------- padrao de entrada (concessionaria) ----------
  const padrao = criarPadrao(fase);
  if (padrao) {
    grupo.add(padrao.g);
    cena.adicionarAlvos?.(padrao.alvos);
  }

  // ---------- previa fantasma do quadro ----------
  const fantQ = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.4, depthWrite: false }));
  fantQ.visible = false;
  fantQ.renderOrder = 4;
  grupo.add(fantQ);
  /** { posicao (cm, centro na face), normal, larguraCm, alturaCm, profundidadeCm, valido } ou null. */
  function definirFantasmaQuadro(f) {
    if (!f) {
      fantQ.visible = false;
      return;
    }
    fantQ.scale.set(f.larguraCm * CM, f.alturaCm * CM, (f.profundidadeCm + 1) * CM);
    fantQ.position.copy(v3(f.posicao, f.normal, f.profundidadeCm / 2));
    orientar(fantQ, f.normal);
    fantQ.material.color.set(f.valido ? 0xffd34d : 0xff5a4e);
    fantQ.visible = true;
  }

  // ---------- previa fantasma ----------
  const matOk = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.55, depthWrite: false });
  const matErro = new THREE.MeshBasicMaterial({ color: 0xff5a4e, transparent: true, opacity: 0.5, depthWrite: false });
  const geoFant = {
    '4x2': new THREE.BoxGeometry(5.6, 10.2, 1.4),
    '4x4': new THREE.BoxGeometry(10.2, 10.2, 1.4),
    '20x20': new THREE.BoxGeometry(20.7, 20.7, 1.4),
    octogonal: new THREE.CylinderGeometry(5.2, 5.2, 1.4, 8).rotateX(Math.PI / 2),
  };
  const fant = new THREE.Mesh(geoFant['4x2'], matOk);
  fant.scale.setScalar(CM);
  fant.visible = false;
  fant.renderOrder = 4;
  grupo.add(fant);
  /** { tipoCaixa, pos (cm, ja encaixada), normal, valido } ou null. */
  function definirFantasma(f) {
    if (!f?.pos || !f.normal) {
      fant.visible = false;
      return;
    }
    fant.geometry = geoFant[f.tipoCaixa] ?? geoFant['4x2'];
    fant.material = f.valido ? matOk : matErro;
    fant.position.copy(v3(f.pos, f.normal, 0.8));
    orientar(fant, f.normal);
    fant.visible = true;
  }

  // ---------- luzes (contagem fixa: nao recompila shader) ----------
  // Lampadas acesas: qualidade.luzesCasa luzes de verdade (baixa: 2), quentes, nas acesas mais perto da camera.
  const nLuzes = Math.max(1, cena.desempenho?.qualidade?.luzesCasa ?? 2);
  const luzes = Array.from({ length: nLuzes }, () => new THREE.PointLight(COR_LAMPADA, 0, 7, 2));
  const clarao = new THREE.PointLight(0xbfe0ff, 0, 3, 1.6);
  grupo.add(...luzes, clarao);
  // Lanterna do eletricista: SpotLight sem sombra que acompanha a camera (L no PC, botao no toque/menu).
  const lanterna = new THREE.SpotLight(0xf4f7ff, 0, 9, 0.42, 0.55, 1.6);
  grupo.add(lanterna, lanterna.target);
  let lanternaLigada = false;
  const definirLanterna = (v) => (lanternaLigada = !!v);

  // ---------- LED da tomada mirada ----------
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3fe06a }));
  led.scale.setScalar(CM);
  led.visible = false;
  grupo.add(led);
  /** LED ao lado da tomada: { ponto, ligado } ou null. */
  function definirLed(x) {
    if (!x) {
      led.visible = false;
      return;
    }
    const p = x.ponto;
    const lado = p.normal.y === -1 ? { x: 1, y: 0, z: 0 } : { x: p.normal.z, y: 0, z: -p.normal.x };
    led.position.copy(v3(p.posicao, p.normal, 1.2)).add(new THREE.Vector3(lado.x * 0.045, 0.045, lado.z * 0.045));
    led.material.color.set(x.ligado ? 0x3fe06a : 0xd9302c);
    led.visible = true;
  }

  // ---------- chuveiro (corpo e agua) ----------
  const matChuveiro = new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.35 });
  const matQuente = new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.35, emissive: 0xff5a1a, emissiveIntensity: 0.8 });
  const matChQueimado = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.95 }); // rodada 23
  const matAgua = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false });
  const geoCorpo = new THREE.CylinderGeometry(8, 9, 6, 18);
  const geoBraco = new THREE.CylinderGeometry(1.1, 1.1, 30, 10).rotateX(Math.PI / 2).translate(0, 0, 15);
  const geoAgua = new THREE.CylinderGeometry(7, 18, 120, 16, 1, true).translate(0, -60, 0);
  const chuveiros = new Map(); // pontoId -> { g, corpo, agua }
  function chuveiro(p, s) {
    let c = chuveiros.get(p.id);
    if (!c) {
      const g = new THREE.Group();
      const braco = new THREE.Mesh(geoBraco, matChuveiro);
      const corpo = new THREE.Mesh(geoCorpo, matChuveiro);
      corpo.position.set(0, -4, 30);
      const agua = new THREE.Mesh(geoAgua, matAgua);
      agua.position.set(0, -7, 30);
      g.add(braco, corpo, agua);
      g.scale.setScalar(CM);
      grupo.add(g);
      c = { g, corpo, agua };
      chuveiros.set(p.id, c);
    }
    c.g.position.copy(v3(p.posicao));
    c.g.rotation.set(0, Math.atan2(p.normal.x, p.normal.z), 0);
    c.agua.visible = !!s?.ligado;
    c.corpo.material = s?.queimado ? matChQueimado : s?.aquecendo ? matQuente : matChuveiro;
  }

  // ---------- energia ----------
  let ultimo = { estado: null, energia: null };
  /** Aplica a energia (energiaLivre) nas pecas da montagem; chamar depois de cada cena.desenharMontagem. */
  function aplicar(estado, energia) {
    ultimo = { estado, energia };
    marcarConduites(estado);
    if (!m3d) return;
    const comp = energia.componentes;
    const q = m3d.estacao('quadro');
    padrao?.definir(comp.PADRAO ?? 'ligado');
    for (const [id, reg] of q?.componentes ?? []) {
      // Rodada 32: bornes e repartidor nao ligam nem desligam (a mira ainda sabe qual e: componenteId).
      reg.peca.userData.acionar = reg.bloco ? undefined : id;
      if (reg.peca.userData.partes?.alavanca) ligarDisjuntor(reg.peca, comp[id] === 'ligado');
    }
    const acesas = new Set(energia.luzes);
    const fracas = new Set(energia.luzesFracas ?? []); // rodada 17: 220 V em 127 V (~33 %): vidro aceso, sem halo
    const ativos = new Set();
    for (const p of estado.instalacao.pontos) {
      const est = m3d.estacao(idCaixa(p.id));
      const tipo = estado.montagem.caixas[idCaixa(p.id)]?.modulo?.tipo;
      if (est?.modulo && (tipo === 'bocal' || tipo === 'plafon')) {
        acenderLampada(est.modulo, acesas.has(p.id) || fracas.has(p.id));
        if (fracas.has(p.id) && est.modulo.userData.partes?.halo) est.modulo.userData.partes.halo.visible = false;
        if (estado.livre?.energia?.queimados?.[p.id]) queimarLampada(est.modulo);
      }
      const mod = estado.montagem.caixas[idCaixa(p.id)]?.modulo;
      if (est?.modulo) for (const q of teclasDe(mod)) ligarInterruptor(est.modulo, teclaAcionada(mod, energia.interruptores[p.id], q.tecla), { tecla: q.tecla });
      if (tipo === 'chuveiro') {
        chuveiro(p, energia.chuveiros[p.id]);
        ativos.add(p.id);
      }
    }
    for (const [id, c] of chuveiros) {
      if (ativos.has(id)) continue;
      grupo.remove(c.g);
      chuveiros.delete(id);
    }
  }

  // ---------- rodada 23: marca do fio queimado no eletroduto e fumaca ----------
  let manchas = new THREE.Group();
  let chaveManchas = '';
  /** Fuligem na parede no meio de cada conduite com fio queimado dentro (so refaz quando muda). */
  function marcarConduites(estado) {
    const ids = eletrodutosQueimados(estado);
    const k = ids.join();
    if (k === chaveManchas) return;
    chaveManchas = k;
    grupo.remove(manchas);
    manchas.traverse((o) => o.geometry?.dispose());
    manchas = new THREE.Group();
    for (const id of ids) {
      const cam = estado.instalacao.eletrodutos.find((e) => e.id === id)?.caminho ?? [];
      // O trecho mais comprido de parede ou laje, no meio.
      const trecho = cam.slice(1).map((b, i) => ({ a: cam[i], b, n: b.normal ?? cam[i].normal, d: Math.hypot(b.x - cam[i].x, b.y - cam[i].y, b.z - cam[i].z) })).sort((x, y) => y.d - x.d)[0];
      if (!trecho?.n) continue;
      const m = manchaFuligem(0.2, 0.26);
      m.position.copy(v3({ x: (trecho.a.x + trecho.b.x) / 2, y: (trecho.a.y + trecho.b.y) / 2, z: (trecho.a.z + trecho.b.z) / 2 }, trecho.n, 3));
      orientar(m, trecho.n);
      if (trecho.n.y === 1) m.rotation.set(-Math.PI / 2, 0, 0);
      m.renderOrder = 3;
      manchas.add(m);
    }
    grupo.add(manchas);
  }
  let texFumaca = null;
  let fumacas = []; // { mat, sprites, t, dur }
  /** Fumaca curta nos lugares do dano: 4 sprites com um material so; some sozinha. */
  function fumaca(estado, lugares, dur = 2.5) {
    texFumaca ??= texturaBrilho('rgba(120,116,112,0.9)', 'rgba(96,92,88,0.45)');
    for (const onde of (lugares ?? []).slice(0, 3)) {
      const pos = posDoLugar(estado, onde);
      if (!pos) continue;
      const mat = new THREE.SpriteMaterial({ map: texFumaca, transparent: true, depthWrite: false, opacity: 0 });
      const sprites = [0, 1, 2, 3].map((i) => {
        const s = new THREE.Sprite(mat);
        s.userData = { pos: pos.clone(), i };
        grupo.add(s);
        return s;
      });
      fumacas.push({ mat, sprites, t: 0, dur });
    }
  }
  function animarFumaca(dt) {
    if (!fumacas.length) return;
    for (const f of fumacas) {
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      f.mat.opacity = 0.55 * Math.min(1, u * 6) * (1 - u);
      for (const s of f.sprites) {
        const { pos, i } = s.userData;
        s.position.set(pos.x + Math.sin(i * 2.1 + u * 3) * 0.025, pos.y + 0.03 * i + u * (0.18 + 0.05 * i), pos.z + Math.cos(i * 1.7) * 0.02);
        s.scale.setScalar(0.07 + 0.03 * i + u * 0.16);
      }
      if (u >= 1) {
        for (const s of f.sprites) grupo.remove(s);
        f.mat.dispose();
      }
    }
    fumacas = fumacas.filter((f) => f.t < f.dur);
  }

  // ---------- faisca do desarme ----------
  const texFaisca = texturaBrilho('rgba(255,255,255,1)', 'rgba(140,200,255,0.85)');
  let faiscas = []; // { s, t, pos }
  function posDoLugar(estado, onde) {
    if (onde === 'padrao') return padrao ? padrao.pos.clone() : null;
    if (onde === 'quadro') {
      const fq = faseAgora().geometria.quadro;
      if (!fq) return null;
      const n = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] }[fq.voltadoPara] ?? [0, 1];
      return new THREE.Vector3((fq.x + n[0] * 12) * CM, fq.yCentroCm * CM, (fq.z + n[1] * 12) * CM);
    }
    const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === pontoDaChave(onde)); // 'cx-p3#2' (2a tomada, benjamim) = a caixa do ponto
    return p ? v3(p.posicao, p.normal, 5) : null;
  }
  /** Faisca e clarao nos lugares do desarme (['quadro' | 'cx-...']). */
  function faisca(estado, lugares) {
    for (const onde of lugares ?? []) {
      const pos = posDoLugar(estado, onde);
      if (!pos) continue;
      const sm = new THREE.SpriteMaterial({ map: texFaisca, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(sm);
      s.position.copy(pos);
      s.scale.setScalar(0.25);
      grupo.add(s);
      faiscas.push({ s, t: 0, pos });
    }
  }

  let tempo = 0;
  const cam = new THREE.Vector3();
  const dirCam = new THREE.Vector3();
  function animar(dt) {
    tempo += dt;
    animarFumaca(dt);
    // Luz de verdade nas lampadas acesas mais perto da camera.
    const { estado, energia } = ultimo;
    if (estado && energia) {
      cena.camera.getWorldPosition(cam);
      const comLuz = new Set([...energia.luzes, ...(energia.luzesFracas ?? [])]);
      const acesas = estado.instalacao.pontos.filter((p) => comLuz.has(p.id)).map((p) => ({ p, pos: v3(p.posicao, p.normal, 14) }))
        .sort((a, b) => a.pos.distanceToSquared(cam) - b.pos.distanceToSquared(cam));
      luzes.forEach((l, i) => {
        const a = acesas[i];
        l.intensity = a ? INTENSIDADE_LAMPADA * (energia.brilhos?.[a.p.id] ?? 1) : 0;
        if (a) l.position.copy(a.pos);
      });
    }
    // Lanterna: na camera, apontando para onde ela olha.
    lanterna.intensity = lanternaLigada ? 14 : 0;
    if (lanternaLigada) {
      cena.camera.getWorldPosition(lanterna.position);
      cena.camera.getWorldDirection(dirCam);
      lanterna.position.y -= 0.12;
      lanterna.target.position.copy(lanterna.position).addScaledVector(dirCam, 3);
      lanterna.target.updateMatrixWorld();
    }
    let brilho = 0;
    for (const f of faiscas) {
      f.t += dt;
      const pisca = f.t < 0.9 ? 0.35 + Math.random() * 0.65 : 0;
      f.s.visible = pisca > 0.05;
      f.s.material.opacity = pisca;
      f.s.scale.setScalar(0.1 + pisca * 0.25);
      f.s.material.rotation = Math.random() * Math.PI;
      if (pisca > brilho) {
        brilho = pisca;
        clarao.position.copy(f.pos);
      }
    }
    clarao.intensity = brilho * 3;
    faiscas = faiscas.filter((f) => {
      if (f.t < 0.9) return true;
      grupo.remove(f.s);
      f.s.material.dispose();
      return false;
    });
    void tempo;
  }
  cena.aoQuadro(animar);

  return {
    grupo, definirFantasma, definirFantasmaQuadro, definirLed, aplicar, faisca, fumaca, definirLanterna,
    get lanterna() {
      return lanternaLigada;
    },
    info: () => ({
      luzes: luzes.map((l) => l.intensity), nLuzes, lanterna: lanternaLigada, luzesReais: nLuzes + 2, faiscas: faiscas.length, fumacas: fumacas.length, manchas: manchas.children.length, chuveiros: chuveiros.size,
      fantasma: fant.visible, fantasmaQuadro: fantQ.visible, padrao: padrao ? { estado: padrao.estado(), pos: { x: padrao.pos.x / CM, y: padrao.pos.y / CM, z: padrao.pos.z / CM } } : null,
    }),
  };
}

// Lampada instalada: luz quente e mais forte que o ambiente (o comodo fica visivelmente mais claro e amarelado).
const COR_LAMPADA = 0xffc27a;
const INTENSIDADE_LAMPADA = 10;

/**
 * Padrao de entrada na fachada (fase.geometria.padrao): caixa de medicao com visor e medidor, disjuntor do padrao
 * (indicador verde/vermelho), eletroduto que sobe ate a entrada e atravessa a parede, haste de terra no chao e a
 * boca do eletroduto do lado de dentro. Alvos da mira: { tipo: 'padrao', id: 'PD' } (a caixa tambem aciona o disjuntor).
 */
function criarPadrao(fase) {
  const pd = fase.geometria.padrao;
  if (!pd) return null;
  const g = new THREE.Group();
  g.name = 'padrao';
  const esp = fase.geometria.espessuraParedeCm ?? 15;
  const fora = pd.fora;
  const nf = fora.normal;
  const mat = {
    caixa: new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.7 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x2a3640, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }),
    medidor: new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.5 }),
    tubo: new THREE.MeshStandardMaterial({ color: 0x8d9196, roughness: 0.5, metalness: 0.3 }),
    haste: new THREE.MeshStandardMaterial({ color: 0xb8733e, roughness: 0.4, metalness: 0.6 }),
    ligado: new THREE.MeshBasicMaterial({ color: 0x3fe06a }),
    desligado: new THREE.MeshBasicMaterial({ color: 0xd9302c }),
  };
  // Referencial: origem na face externa, +z para fora da parede (cm).
  const ref = new THREE.Group();
  ref.position.set(fora.x * CM, 0, fora.z * CM);
  ref.rotation.y = Math.atan2(nf.x, nf.z);
  ref.scale.setScalar(CM);
  g.add(ref);
  const caixa = (l, a, p, x, y, z, m) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(l, a, p), m);
    o.position.set(x, y, z);
    ref.add(o);
    return o;
  };
  const yC = 150;
  const corpo = caixa(34, 48, 18, 0, yC, 9, mat.caixa);
  const visor = caixa(18, 14, 0.6, 0, yC + 8, 18.3, mat.visor);
  const med = caixa(14, 10, 0.4, 0, yC + 8, 17.6, mat.medidor);
  const ind = caixa(3, 4, 0.8, 9, yC - 12, 18.4, mat.ligado);
  // Eletroduto: do alto da caixa ate a altura da entrada, e atravessa a parede.
  const subir = pd.y - (yC + 24);
  const tuboV = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, Math.max(4, subir), 12), mat.tubo);
  tuboV.position.set(0, yC + 24 + subir / 2, 6);
  const tuboH = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, esp + 8, 12).rotateX(Math.PI / 2), mat.tubo);
  tuboH.position.set(0, pd.y, 6 - (esp + 8) / 2 + 2);
  // Pontalete (ramal da concessionaria) acima da laje.
  const mastro = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 90, 12), mat.tubo);
  mastro.position.set(14, fase.peDireitoCm + 25, 4);
  // Haste de terra (cobreada) saindo do chao com a caixa de inspecao.
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 18, 8), mat.haste);
  haste.position.set(-26, 9, 22);
  const inspecao = caixa(20, 2, 20, -26, 1, 22, mat.caixa);
  ref.add(tuboV, tuboH, mastro, haste);
  // Boca do eletroduto do lado de dentro (onde o jogador comeca o conduite do cabo de entrada).
  const boca = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 14).rotateX(Math.PI / 2), mat.tubo);
  boca.position.set(0, pd.y, -esp - 1.5);
  ref.add(boca);
  const alvos = [corpo, visor, med, ind, tuboV, tuboH, haste, inspecao, boca];
  for (const o of alvos) o.userData.alvo = { tipo: 'padrao', id: 'PD' };
  for (const o of [corpo, visor, med, ind]) o.userData.acionar = 'PADRAO';
  g.updateMatrixWorld(true);
  let atual = 'ligado';
  return {
    g,
    alvos,
    pos: corpo.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(nf.x * 0.12, 0, nf.z * 0.12)),
    definir(s) {
      atual = s;
      ind.material = s === 'ligado' ? mat.ligado : mat.desligado;
    },
    estado: () => atual,
  };
}
