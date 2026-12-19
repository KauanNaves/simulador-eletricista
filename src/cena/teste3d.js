// Etapas 6 e 7 no 3D: disjuntores no quadro, pontas de fio nas caixas, espelhos (tomada/interruptor),
// lampada e os efeitos do teste (desarme, faisca, marcadores, luz acesa). So desenha o que recebe.
import * as THREE from 'three';
import { CM } from './construir.js';
import regras from '../../regras/regras.json';
import { CORES_FIO } from '../jogo/fios.js';
import { rotaCircuito } from '../jogo/circuitos.js';
import { distanciasAoQuadro } from '../jogo/tracado.js';
import { fiosPuxados } from '../jogo/fios.js';
import { idCaixa } from '../jogo/obra.js';
import { bocalLampada, moduloTomada, moduloInterruptor, espelho as espelhoPeca, suporte, ligarInterruptor } from './pecas.js';
import { protecaoDosCircuitos, montagemDe } from '../jogo/montagem.js';
import { textoEtiqueta, larguraComponente } from '../jogo/montagemVista.js';

const GERAL = 'geral';
const W_MOD = 1.8; // largura de um modulo DIN (cm)
const H_MOD = 8;
const PROF_MOD = 2.2;

function texturaCanvas(w, h, desenhar) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  desenhar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Marcadores flutuantes: circulo com simbolo.
function texturaMarcador(fundo, simbolo, corSimbolo = '#16140c') {
  return texturaCanvas(128, 128, (ctx) => {
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.fillStyle = fundo;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.fillStyle = corSimbolo;
    ctx.font = '800 76px system-ui, "Segoe UI", Ubuntu, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(simbolo, 64, 70);
  });
}

function texturaBrilho(interno, externo) {
  return texturaCanvas(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, interno);
    g.addColorStop(0.25, externo);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

// Etiqueta do modulo (duas linhas), na proporcao do modulo para o texto nao achatar.
function texturaRotulo(linhas, largura, destaque) {
  return texturaCanvas(72 * largura, 80, (ctx, w, h) => {
    ctx.fillStyle = destaque ? '#f2b705' : '#f4f4f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1b1d21';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${linhas.length > 1 ? 30 : 34}px ui-monospace, "DejaVu Sans Mono", monospace`;
    linhas.forEach((t, i) => ctx.fillText(t, w / 2, linhas.length > 1 ? 22 + i * 36 : h / 2 + 2));
  });
}

// Tomada 2P+T (NBR 14136) desenhada no modulo do espelho.
// Agua do chuveiro: filetes verticais tracejados (transparente), repetidos no cone e rolando para baixo.
function texturaAgua() {
  const t = texturaCanvas(64, 256, (ctx) => {
    ctx.clearRect(0, 0, 64, 256);
    for (let i = 0; i < 9; i++) {
      const x = 3 + i * 7 + (i % 3);
      ctx.fillStyle = `rgba(225, 245, 255, ${0.45 + (i % 4) * 0.12})`;
      for (let y = (i * 37) % 40; y < 256; y += 26 + (i % 5) * 6) ctx.fillRect(x, y, 2, 14 + (i % 3) * 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
}

function texturaTomada() {
  return texturaCanvas(96, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f3f2ee';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#e4e2dc';
    ctx.fill();
    ctx.strokeStyle = '#c9c6bd';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#2a2a2a';
    for (const [x, y] of [[-12, 6], [12, 6], [0, -12]]) {
      ctx.beginPath();
      ctx.arc(w / 2 + x, h / 2 + y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function criarTeste3d(fase) {
  const grupo = new THREE.Group();
  grupo.name = 'teste';
  const alvos = [];
  const descartaveis = [];
  const q = fase.geometria.quadro;
  // Livre do zero: sem quadro na planta (o jogador instala; a energia ao vivo fica em livre3d.js).
  if (!q) return { grupo, alvos, desenhar() {}, animar() {}, redesenhar() {} };
  const sinalQ = q.voltadoPara === '-z' ? -1 : 1;
  const zFrenteQ = q.z + sinalQ * (q.profundidadeCm + 1);

  const mat = {
    corpo: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.45 }),
    frente: new THREE.MeshStandardMaterial({ color: 0xdedcd5, roughness: 0.5 }),
    alavanca: new THREE.MeshStandardMaterial({ color: 0x202124, roughness: 0.5 }),
    alavancaDR: new THREE.MeshStandardMaterial({ color: 0x2c5fa8, roughness: 0.5 }),
    botaoTeste: new THREE.MeshStandardMaterial({ color: 0xf2c11a, roughness: 0.5 }),
    janelaOn: new THREE.MeshBasicMaterial({ color: 0xd8302a }),
    janelaOff: new THREE.MeshBasicMaterial({ color: 0x1f9a49 }),
    trilho: new THREE.MeshStandardMaterial({ color: 0x2d3035, roughness: 0.7, metalness: 0.2 }),
    selecao: new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.95 }),
    espelho: new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.35 }),
    tecla: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
    tomada: new THREE.MeshStandardMaterial({ map: texturaTomada(), roughness: 0.35 }),
    bocal: new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.5 }),
    lampadaOff: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.2, transparent: true, opacity: 0.92 }),
    lampadaOn: new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffd98a, emissiveIntensity: 2.2, roughness: 0.2 }),
  };
  // Chuveiro eletrico (etapa 7): corpo e braco de plastico branco, crivo cinza; agua so quando funciona.
  const texAgua = texturaAgua();
  Object.assign(mat, {
    chuveiro: new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.35 }),
    chuveiroBraco: new THREE.MeshStandardMaterial({ color: 0xe6e5df, roughness: 0.4 }),
    crivo: new THREE.MeshStandardMaterial({ color: 0xa9adb4, roughness: 0.45, metalness: 0.3 }),
    crivoQuente: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.4, metalness: 0.3, emissive: 0xff9a4a, emissiveIntensity: 0.35 }),
    seletor: new THREE.MeshStandardMaterial({ color: 0x2c5fa8, roughness: 0.5 }),
    agua: new THREE.MeshBasicMaterial({ map: texAgua, color: 0xbfe4ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  });
  const fios = new Map();
  const matFio = (cor) => {
    if (!fios.has(cor)) {
      const c = CORES_FIO.find((k) => k.cor === cor) ?? { hex: '#888888' };
      let m;
      if (c.listra) {
        const t = texturaCanvas(16, 64, (ctx) => {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 ? c.listra : c.hex;
            ctx.fillRect(0, i * 8, 16, 8);
          }
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
      } else m = new THREE.MeshStandardMaterial({ color: c.hex, roughness: 0.45 });
      fios.set(cor, m);
    }
    return fios.get(cor);
  };
  const sprites = {
    desarme: new THREE.SpriteMaterial({ map: texturaMarcador('#9b7bff', '!', '#ffffff'), depthWrite: false }),
    alerta: new THREE.SpriteMaterial({ map: texturaMarcador('#f2c11a', '!'), depthWrite: false }),
    choque: new THREE.SpriteMaterial({ map: texturaMarcador('#e5484d', '!', '#ffffff'), depthWrite: false }),
    aquecimento: new THREE.SpriteMaterial({ map: texturaMarcador('#f07d1a', '!', '#ffffff'), depthWrite: false }),
    ok: new THREE.SpriteMaterial({ map: texturaMarcador('#3fbf63', '✓', '#ffffff'), depthWrite: false }),
  };
  const texFaisca = texturaBrilho('rgba(255,255,255,1)', 'rgba(140,200,255,0.85)');
  const texEstalo = texturaBrilho('rgba(255,255,240,1)', 'rgba(255,210,90,0.8)');
  const halo = new THREE.SpriteMaterial({ map: texturaBrilho('rgba(255,250,235,1)', 'rgba(255,214,140,0.55)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const geo = {
    corpo1: new THREE.BoxGeometry(W_MOD - 0.08, H_MOD, PROF_MOD),
    corpo2: new THREE.BoxGeometry(W_MOD * 2 - 0.08, H_MOD, PROF_MOD),
    frente1: new THREE.BoxGeometry(W_MOD - 0.3, 3.4, 0.6),
    frente2: new THREE.BoxGeometry(W_MOD * 2 - 0.3, 3.4, 0.6),
    alavanca1: new THREE.BoxGeometry(0.75, 1.5, 1.1),
    alavanca2: new THREE.BoxGeometry(2.6, 1.5, 1.1),
    janela: new THREE.PlaneGeometry(0.5, 0.35),
    botao: new THREE.CylinderGeometry(0.35, 0.35, 0.5, 12).rotateX(Math.PI / 2),
    rotulo: new THREE.PlaneGeometry(1, 0.6),
    moldura: new THREE.PlaneGeometry(1, 1),
    espelho: new THREE.BoxGeometry(7.6, 12, 0.6),
    modulo: new THREE.PlaneGeometry(4, 7),
    tecla: new THREE.BoxGeometry(3.4, 5.6, 0.7),
    bocal: new THREE.CylinderGeometry(2, 2.3, 4.5, 20).rotateX(Math.PI / 2),
    lampada: new THREE.SphereGeometry(3.3, 24, 16),
    // Chuveiro (cm, eixo z saindo da parede, y para cima).
    canopla: new THREE.CylinderGeometry(3.4, 3.4, 0.8, 16).rotateX(Math.PI / 2),
    braco: new THREE.CylinderGeometry(1.1, 1.1, 30, 10).rotateX(Math.PI / 2),
    cotovelo: new THREE.SphereGeometry(1.25, 10, 8),
    tampa: new THREE.SphereGeometry(8.6, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    corpo: new THREE.CylinderGeometry(8.6, 9.4, 6.5, 20),
    crivo: new THREE.CylinderGeometry(8.2, 8.2, 0.7, 20),
    seletor: new THREE.CylinderGeometry(1.1, 1.1, 1.6, 8).rotateZ(Math.PI / 2),
    agua: new THREE.CylinderGeometry(7.2, 21, 1, 18, 1, true).translate(0, -0.5, 0),
  };

  // Luzes fixas (contagem constante: ligar/desligar nao recompila shader).
  const luzTeto = new THREE.PointLight(0xffe2b0, 0, 0, 2);
  const clarao = new THREE.PointLight(0xbfe0ff, 0, 3, 1.6);
  grupo.add(luzTeto, clarao);

  // Animacoes que sobrevivem ao redesenho.
  const alavancas = new Map(); // id -> { y, alvoY, malha }
  const estalos = new Map(); // id -> t0
  const vistas = new Map(); // id -> tentativas ja vistas
  let faiscas = [];
  let estalosSprites = [];
  let brasas = []; // materiais do corpo do chuveiro pulsando (aquecimento)
  let tempo = 0;
  let ultimo = null;

  function limpar() {
    for (const o of [...grupo.children]) if (o !== luzTeto && o !== clarao) grupo.remove(o);
    for (const d of descartaveis.splice(0)) d.dispose();
    alvos.length = 0;
    faiscas = [];
    estalosSprites = [];
    brasas = [];
  }
  const malha = (g, m, alvo) => {
    const o = new THREE.Mesh(g, m);
    if (alvo) {
      o.userData.alvo = alvo;
      alvos.push(o);
    }
    return o;
  };

  // ---------- quadro ----------
  /**
   * Etapa 9: o que esta INSTALADO no trilho (estado.montagem.quadro), na ordem do trilho. Disjuntor/DDR com a fase de
   * um circuito vira o alvo daquele circuito; DR que protege varios circuitos acompanha o geral; DPS e componente
   * sem circuito so aparecem. Circuito sem disjuntor instalado fica no fim ("sem DJ") para o teste poder terminar
   * (a falha sai em montagem_disjuntor). Sem nada no trilho: os dimensionados (saves antigos).
   */
  function modulosInstalados(estado, circuitos) {
    const trilho = [...(montagemDe(estado).quadro?.trilho ?? [])].sort((a, b) => a.posicao - b.posicao);
    if (!trilho.length) return null;
    const etq = montagemDe(estado).quadro.etiquetas ?? {};
    const prot = protecaoDosCircuitos(estado, fase);
    const deComp = (id) => circuitos.filter((c) => prot.get(c.id)?.protecao?.id === id).map((c) => c.id);
    const doDr = (id) => circuitos.filter((c) => prot.get(c.id)?.dr?.id === id).map((c) => c.id);
    const lista = [{ id: GERAL, largura: 2, rotulo: ['GERAL'], dr: false }];
    const comDj = new Set();
    for (const t of trilho) {
      const c = t.componente;
      const largura = larguraComponente(c);
      const texto = etq[c.id] ? textoEtiqueta(estado, etq[c.id]) : '';
      if (c.tipo === 'disjuntor' || c.tipo === 'idr') {
        const cids = deComp(c.id);
        cids.forEach((k) => comDj.add(k));
        lista.push({ id: cids[0] ?? null, largura, rotulo: [texto || cids[0] || c.id, `${c.curva}${c.correnteA}`], dr: c.tipo === 'idr' });
      } else if (c.tipo === 'dr') {
        const cids = doDr(c.id);
        lista.push({ id: cids.length > 1 ? GERAL : cids[0] ?? null, largura, rotulo: [texto || 'DR', `${c.correnteA}A`], dr: true, parte: 'dr' });
      } else lista.push({ id: null, largura, rotulo: ['DPS'], dr: false });
    }
    for (const c of circuitos) if (!comDj.has(c.id)) lista.push({ id: c.id, largura: 1, rotulo: [c.id, 'sem DJ'], dr: false });
    return lista;
  }

  function modulos(circuitos) {
    const lista = [{ id: GERAL, largura: 2, rotulo: ['GERAL'], dr: false }];
    // DR geral (um so, logo depois do geral, acompanha o geral); DR proprio fica junto do disjuntor do circuito.
    if (circuitos.some((c) => c.temDR && c.drGeral)) lista.push({ id: GERAL, largura: 2, rotulo: ['DR', 'geral'], dr: true, parte: 'dr' });
    for (const c of circuitos) {
      if (c.temDR && !c.drGeral) lista.push({ id: c.id, largura: 2, rotulo: ['DR', c.id], dr: true, parte: 'dr' });
      lista.push({ id: c.id, largura: 1, rotulo: [c.id, `${c.disjuntorA ?? '?'}A`], dr: false });
    }
    return lista;
  }

  function desenharQuadro(circuitos, efeitos, selecionado, puxados, instalados = null) {
    const painel = new THREE.Group();
    painel.position.set(q.x * CM, q.yCentroCm * CM, zFrenteQ * CM);
    if (sinalQ < 0) painel.rotation.y = Math.PI;
    painel.scale.setScalar(CM);
    grupo.add(painel);
    const lista = instalados ?? modulos(circuitos);
    const gap = 0.25;
    const total = lista.reduce((s, m) => s + m.largura * W_MOD + gap, -gap);
    const escala = Math.min(1, 24 / total);
    const conteudo = new THREE.Group();
    conteudo.scale.setScalar(escala);
    painel.add(conteudo);
    // Espelho escuro com o trilho DIN.
    const fundo = malha(new THREE.BoxGeometry(total + 2.4, H_MOD + 10, 0.3), mat.trilho);
    descartaveis.push(fundo.geometry);
    fundo.position.set(0, 2, 0.15);
    conteudo.add(fundo);
    let x = -total / 2;
    const estados = efeitos?.estados ?? {};
    for (const m of lista) {
      const w = m.largura * W_MOD;
      const cx = x + w / 2;
      x += w + gap;
      const alvo = m.id == null ? null : m.parte === 'dr' ? { tipo: 'disjuntor', id: m.id, dr: true } : { tipo: 'disjuntor', id: m.id };
      const g = new THREE.Group();
      g.position.set(cx, 3, PROF_MOD / 2 + 0.3);
      conteudo.add(g);
      g.add(malha(m.largura === 2 ? geo.corpo2 : geo.corpo1, mat.corpo, alvo));
      const fr = malha(m.largura === 2 ? geo.frente2 : geo.frente1, mat.frente, alvo);
      fr.position.z = PROF_MOD / 2;
      g.add(fr);
      // Alavanca: em cima = ligado. O DR acompanha o disjuntor do circuito.
      const chave = m.id == null ? `decor:${cx}` : m.parte === 'dr' ? `${m.id}:dr` : m.id;
      const s = estados[m.id] ?? 'desligado';
      const alvoY = s === 'ligado' ? 0.9 : -0.9;
      const anim = alavancas.get(chave) ?? { y: alvoY };
      anim.alvoY = alvoY;
      const lev = malha(m.largura === 2 ? geo.alavanca2 : geo.alavanca1, m.dr ? mat.alavancaDR : mat.alavanca, alvo);
      lev.position.set(0, anim.y, PROF_MOD / 2 + 0.6);
      anim.malha = lev;
      alavancas.set(chave, anim);
      g.add(lev);
      const jan = new THREE.Mesh(geo.janela, s === 'ligado' ? mat.janelaOn : mat.janelaOff);
      jan.position.set(m.largura === 2 ? -1.2 : 0, 2.6, PROF_MOD / 2 + 0.01);
      g.add(jan);
      if (m.dr) {
        const b = new THREE.Mesh(geo.botao, mat.botaoTeste);
        b.position.set(1.1, -2.6, PROF_MOD / 2 + 0.2);
        g.add(b);
      }
      const sel = selecionado && m.id === selecionado;
      const t = texturaRotulo(m.rotulo, m.largura, sel);
      const mr = new THREE.MeshBasicMaterial({ map: t });
      descartaveis.push(t, mr);
      const rot = new THREE.Mesh(geo.rotulo, mr);
      rot.scale.set(w - 0.15, (w - 0.15) * (80 / (72 * m.largura)) / 0.6, 1);
      rot.position.set(cx, -3.4, 0.31); // abaixo do modulo: visto de cima, o corpo nao cobre a 1a linha
      conteudo.add(rot);
      if (sel) {
        const mo = new THREE.Mesh(geo.moldura, mat.selecao);
        mo.scale.set(w + 0.2, 0.35, 1);
        mo.position.set(cx, -5, 0.32);
        conteudo.add(mo);
      }
      // Fios entrando por cima do disjuntor do circuito.
      const c = circuitos.find((k) => k.id === m.id);
      if (c && m.parte !== 'dr' && puxados.has(c.id)) {
        const n = c.condutores.length;
        c.condutores.forEach((k, i) => {
          const dx = (i - (n - 1) / 2) * Math.min(0.42, 1.5 / Math.max(1, n - 1));
          const curva = new THREE.QuadraticBezierCurve3(new THREE.Vector3(cx + dx * 2.2, H_MOD + 4.5, 0.8), new THREE.Vector3(cx + dx * 1.6, H_MOD + 2, 1.6), new THREE.Vector3(cx + dx, 3 + H_MOD / 2, PROF_MOD / 2 + 0.3));
          const tg = new THREE.TubeGeometry(curva, 8, raioFio(k.secaoMm2), 6, false);
          descartaveis.push(tg);
          conteudo.add(new THREE.Mesh(tg, matFio(k.cor)));
        });
      }
      // Disjuntor desarmado: marcador roxo acima do modulo (a alavanca ja caiu).
      if (m.parte !== 'dr' && s === 'desarmado') {
        const sp = new THREE.Sprite(sprites.desarme);
        sp.scale.setScalar(3.2);
        sp.position.set(cx, H_MOD + 3.2, PROF_MOD + 1);
        conteudo.add(sp);
      }
      // Estalo do desarme.
      const tent = efeitos?.tentativas?.[m.id] ?? 0;
      if (m.parte !== 'dr' && tent > (vistas.get(m.id) ?? 0)) {
        vistas.set(m.id, tent);
        estalos.set(m.id, tempo);
        const a = alavancas.get(m.id);
        if (a) a.y = 0.9; // sobe e cai
      }
      if (m.parte !== 'dr' && estalos.has(m.id) && tempo - estalos.get(m.id) < 0.6) {
        const sm = new THREE.SpriteMaterial({ map: texEstalo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        descartaveis.push(sm);
        const sp = new THREE.Sprite(sm);
        sp.scale.setScalar(10);
        sp.position.set(cx, 4, PROF_MOD + 2.5);
        conteudo.add(sp);
        estalosSprites.push({ sp, id: m.id });
      }
    }
  }

  const raioFio = (s) => (regras.diametroExternoCaboMm[String(s)] ?? 3.4) / 20; // cm

  // ---------- caixas: pontas de fio, espelhos, lampada ----------
  function orientar(obj, n) {
    if (n.y === -1) obj.rotation.set(Math.PI / 2, 0, 0);
    else obj.rotation.set(0, Math.atan2(n.x, n.z), 0);
  }
  function grupoNoPonto(p) {
    const g = new THREE.Group();
    g.position.set(p.posicao.x * CM, p.posicao.y * CM, p.posicao.z * CM);
    orientar(g, p.normal);
    g.scale.setScalar(CM);
    grupo.add(g);
    return g;
  }

  function pontasDeFio(g, condutores, laje) {
    const n = condutores.length;
    const passo = Math.min(0.75, 4.2 / Math.max(1, n - 1));
    condutores.forEach((k, i) => {
      const sx = (i - (n - 1) / 2) * passo;
      const sy = (i % 2 ? 0.6 : -0.4) + (laje ? 0 : 1.2);
      const ini = new THREE.Vector3(sx, sy, -0.5);
      const meio = new THREE.Vector3(sx * 1.1, sy, laje ? 8 : 9);
      const fim = laje ? new THREE.Vector3(sx * 2.2, sy * 1.8 - 1, 17) : new THREE.Vector3(sx * 1.8, sy - 13, 11);
      // Um pouco mais grosso que o real (x1,4) para ler de longe.
      const tg = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(ini, meio, fim), 12, raioFio(k.secaoMm2) * 1.4, 6, false);
      descartaveis.push(tg);
      g.add(new THREE.Mesh(tg, matFio(k.cor)));
    });
  }

  // Tomada/interruptor montados (pecas.js): suporte + modulo + espelho, no tamanho da caixa chumbada.
  // g esta em cm (escala CM): as pecas, em metros, entram com escala 1/CM.
  function emCm(obj) {
    obj.scale.setScalar(1 / CM);
    return obj;
  }
  function espelho(g, p, interruptorLigado, tipoCaixa = '4x2', modulo = null) {
    const alvo = p.tipo === 'interruptor' ? { tipo: 'interruptor', id: p.id } : null;
    const tipo = tipoCaixa === '4x4' ? '4x4' : '4x2';
    const sup = emCm(suporte({ tipo }));
    g.add(sup);
    const pos = sup.userData.posicoes;
    let mod;
    if (p.tipo === 'tomada') {
      mod = moduloTomada({ correnteA: modulo?.correnteA === 20 ? 20 : 10 });
      mod.position.copy(pos[0]).add(pos[1]).multiplyScalar(0.5);
    } else {
      mod = moduloInterruptor({ tipo: modulo?.tipo === 'interruptor-paralelo' ? 'paralelo' : 'simples' });
      mod.position.copy(pos[1]);
      ligarInterruptor(mod, interruptorLigado, { imediato: true });
    }
    g.add(emCm(mod));
    const esp = emCm(espelhoPeca({ tipo }));
    g.add(esp);
    for (const o of [sup, mod, esp]) {
      o.traverse((k) => {
        if (!k.isMesh || !alvo) return;
        k.userData.alvo = alvo;
        alvos.push(k);
      });
    }
  }

  function lampada(g, acesa) {
    const b = emCm(bocalLampada({ acesa }));
    g.add(b);
    return b;
  }

  /** Chuveiro no ponto (no lugar das pontas de fio). s = efeitos.chuveiros[pontoId] (agua, aquecendo, choque). */
  function chuveiro(g, p, s = {}) {
    const add = (geometria, material, x, y, z) => {
      const m = new THREE.Mesh(geometria, material);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    let corpoMat = mat.chuveiro;
    if (s.aquecendo) {
      corpoMat = mat.chuveiro.clone();
      corpoMat.emissive = new THREE.Color(0xff4410);
      descartaveis.push(corpoMat);
      brasas.push(corpoMat);
    }
    add(geo.canopla, mat.chuveiroBraco, 0, 0, 0.4);
    add(geo.braco, mat.chuveiroBraco, 0, 0, 15);
    add(geo.cotovelo, mat.chuveiroBraco, 0, 0, 30);
    const tampa = add(geo.tampa, corpoMat, 0, -1.2, 30);
    tampa.scale.y = 0.32;
    add(geo.corpo, corpoMat, 0, -4.45, 30);
    add(geo.crivo, s.agua ? mat.crivoQuente : mat.crivo, 0, -8, 30);
    add(geo.seletor, mat.seletor, 9.4, -4.2, 30);
    if (s.agua) {
      // Agua ate o piso (o grupo esta na altura do ponto).
      const altura = Math.max(40, p.posicao.y - 8.5);
      const a = add(geo.agua, mat.agua, 0, -8.4, 30);
      a.scale.y = altura;
      a.renderOrder = 3;
    }
    if (s.choque) {
      // Faiscas no corpo do chuveiro (alem da do ponto).
      const pos = (dx, dy) => frente(p, 30).add(new THREE.Vector3(dx, dy, 0));
      [[-0.09, -0.06], [0.08, -0.08]].forEach(([dx, dy], i) => {
        const sm = new THREE.SpriteMaterial({ map: texFaisca, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        descartaveis.push(sm);
        faiscas.push({ s: sprite(sm, pos(dx, dy), 0.15), fase: 0.6 + i * 0.5, pos: pos(0, -0.05) });
      });
    }
  }

  function sprite(materialSprite, pos, escalaM) {
    const s = new THREE.Sprite(materialSprite);
    s.position.copy(pos);
    s.scale.setScalar(escalaM);
    s.renderOrder = 8;
    grupo.add(s);
    return s;
  }
  const frente = (p, cm) => {
    const n = p.normal;
    return new THREE.Vector3((p.posicao.x + n.x * cm) * CM, (p.posicao.y + n.y * cm) * CM, (p.posicao.z + n.z * cm) * CM);
  };

  /**
   * opcoes: { estado, etapaId, efeitos (de src/jogo/teste.js ou null), circuitoSelecionado }.
   */
  function desenhar({ estado, etapaId, efeitos = null, circuitoSelecionado = null }) {
    ultimo = { estado, etapaId, efeitos, circuitoSelecionado };
    limpar();
    luzTeto.intensity = 0;
    clarao.intensity = 0;
    if (etapaId !== 'fios' && etapaId !== 'testar') return;
    const inst = estado.instalacao;
    const dist = distanciasAoQuadro(estado, fase);
    const puxados = new Set(inst.circuitos.filter((c) => fiosPuxados(estado, fase, c.id, dist)).map((c) => c.id));
    desenharQuadro(inst.circuitos, etapaId === 'testar' ? efeitos : null, etapaId === 'fios' ? circuitoSelecionado : null, puxados, etapaId === 'testar' ? modulosInstalados(estado, inst.circuitos) : null);

    // Condutores que chegam a cada caixa (todos os circuitos puxados que passam por ela).
    const naCaixa = new Map();
    for (const c of inst.circuitos) {
      if (!puxados.has(c.id)) continue;
      for (const cx of rotaCircuito(estado, fase, c.id, dist).caixas) {
        if (!naCaixa.has(cx)) naCaixa.set(cx, []);
        naCaixa.get(cx).push(...c.condutores);
      }
    }
    const testar = etapaId === 'testar';
    const acesas = new Set(efeitos?.luzesAcesas ?? []);
    for (const p of inst.pontos) {
      const conds = naCaixa.get(idCaixa(p.id));
      if (!conds && !testar) continue;
      const g = grupoNoPonto(p);
      const laje = p.normal.y === -1;
      if (testar && (p.tipo === 'tomada' || p.tipo === 'interruptor')) espelho(g, p, efeitos?.interruptores?.[p.id] !== false, (inst.caixas || []).find((c) => c.pontoId === p.id)?.tipo, estado.montagem?.caixas?.[idCaixa(p.id)]?.modulo);
      else if (testar && p.tipo === 'luz') {
        lampada(g, acesas.has(p.id));
        if (acesas.has(p.id)) {
          // A luz do comodo acende de verdade (o halo e o vidro emissivo vem do bocal).
          luzTeto.position.copy(frente(p, 13));
          luzTeto.intensity = 6;
        }
      } else if (testar && p.tipo === 'chuveiro') chuveiro(g, p, efeitos?.chuveiros?.[p.id]);
      else if (conds) pontasDeFio(g, conds, laje);
    }
    if (!testar || !efeitos) return;

    // Marcadores e faiscas.
    const porId = new Map(inst.pontos.map((p) => [p.id, p]));
    for (const m of efeitos.marcadores) {
      if (m.pontoId) {
        const p = porId.get(m.pontoId);
        if (!p) continue;
        const pos = frente(p, p.tipo === 'luz' ? 22 : 13);
        if (p.normal.y !== -1) pos.y += 0.1;
        sprite(sprites[m.tipo] ?? sprites.alerta, pos, m.tipo === 'ok' ? 0.055 : 0.075);
        // Outros problemas do mesmo ponto: marcadores menores ao lado (ex.: choque + cor errada).
        const lado = p.normal.y === -1 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(p.normal.z, 0, -p.normal.x);
        (m.tipos ?? []).slice(1).forEach((t, i) => sprite(sprites[t] ?? sprites.alerta, pos.clone().addScaledVector(lado, 0.07 * (i + 1)).setY(pos.y - 0.012), 0.05));
      } else if (m.eletrodutoId) {
        const e = inst.eletrodutos.find((x) => x.id === m.eletrodutoId);
        if (!e?.caminho?.length) continue;
        let melhor = null;
        for (let i = 1; i < e.caminho.length; i++) {
          const a = e.caminho[i - 1];
          const b = e.caminho[i];
          const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          if (!melhor || len > melhor.len) melhor = { len, p: { posicao: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, normal: b.normal } };
        }
        sprite(sprites.alerta, frente(melhor.p, 9), 0.07);
      }
    }
    efeitos.faiscas.forEach((id, i) => {
      const p = porId.get(id);
      if (!p) return;
      const sm = new THREE.SpriteMaterial({ map: texFaisca, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      descartaveis.push(sm);
      const s = sprite(sm, frente(p, 4), 0.2);
      faiscas.push({ s, fase: i * 0.37, pos: frente(p, 10) });
    });
  }

  /** A cada quadro: alavancas, estalo, faiscas piscando. */
  function animar(dt) {
    tempo += dt;
    for (const a of alavancas.values()) {
      if (!a.malha) continue;
      a.y += (a.alvoY - a.y) * Math.min(1, dt * 22);
      a.malha.position.y = a.y;
    }
    for (const { sp, id } of estalosSprites) {
      const t = tempo - (estalos.get(id) ?? -9);
      sp.visible = t < 0.6;
      sp.material.opacity = Math.max(0, 1 - t / 0.6);
      sp.scale.setScalar(8 + t * 22);
    }
    let brilho = 0;
    for (const f of faiscas) {
      const ciclo = (tempo + f.fase) % 2;
      const ativa = ciclo < 1.5;
      const pisca = ativa ? 0.35 + Math.random() * 0.65 : 0;
      f.s.visible = pisca > 0.05;
      f.s.material.opacity = pisca;
      f.s.scale.setScalar(0.08 + pisca * 0.2);
      f.s.material.rotation = Math.random() * Math.PI;
      if (pisca > brilho) {
        brilho = pisca;
        clarao.position.copy(f.pos);
      }
    }
    clarao.intensity = brilho * 2.5;
    texAgua.offset.y = (texAgua.offset.y + dt * 1.6) % 1;
    const pulso = 0.8 + 0.5 * Math.sin(tempo * 5.5);
    for (const m of brasas) m.emissiveIntensity = pulso;
  }

  return {
    grupo,
    alvos,
    desenhar,
    animar,
    redesenhar: () => ultimo && desenhar(ultimo),
  };
}
