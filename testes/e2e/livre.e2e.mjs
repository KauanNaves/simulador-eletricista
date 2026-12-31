// E2E do modo Livre (sandbox; rodada 7: a casa comeca do zero). Fora do `npm test`: precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/livre.e2e.mjs pc|toque [url] [pasta-capturas|-]
//   pc    1366x768: save antigo (v1) vira "casa reiniciada do zero"; a casa vem sem nada eletrico (sem quadro, sem
//         lampada de obra), so o padrao de entrada; luz ambiente; lanterna (L). Pela mira: embute o quadro, encaixa
//         o geral 2P e um C10, coloca lampada e interruptor, traca os conduites (padrao -> quadro, quadro -> luz ->
//         interruptor), passa os fios (Material), liga as pontas no close e aciona tudo: ANTES do cabo de entrada
//         nada acende; ligando o cabo de entrada no geral e o terra na barra, a lampada acende. Depois um curto
//         de proposito desarma o C10, e o save volta igual.
//         Rodada 11: a rota do conduite (sobe vertical da caixa/quadro, reta na laje, no maximo 3 curvas; previa com
//         comprimento e curvas) e a etiqueta "FAS" na fase do circuito (ferramenta Etiqueta pela mira; a dica mostra
//         FAS mirando a ponta no quadro e, no close, nas pontas do quadro e da caixa).
//   toque 844x390: o mesmo, resumido (barra, Material e Usar pelo toque; o resto por sim). Etiqueta pelo campo grande.
// Rodada 16 (pc): o quadro e todo manual. No close do quadro: barramento de neutro e de terra (Material do close ->
//         toque no fundo), pente de 4 polos no trilho, rabicho preto do geral ao pente, rabicho azul do geral a barra de
//         neutro, terra da haste na barra de terra e, no close do padrao (caixa de medicao), fase no F, neutro no N e terra
//         na haste. Antes do padrao ligado nada acende. Mais 1 tomada dupla. CAPTURAS16=pasta: 1 captura (o quadro montado).
// Rodada 17 (pc): a casa nova abre a tela "Tipo de fornecimento" (o roteiro escolhe 220 V monofasico, o de antes). No
//         fim, pelo menu ☰, troca para 127/220 V bifasico: a lampada bivolt acende em 127 V e o multimetro no close do
//         quadro mede 127 V (F-N) e 220 V (F1-F2, com a F2 do padrao num disjuntor novo). CAPTURAS17=pasta: 1 captura.
// Rodada 12 (pc): conector 3 vias na octogonal de passagem derivando fase e neutro para duas lampadas (Material +
//         mira, close com alavanca, dica com a etiqueta na mira e no close). CAPTURAS12=pasta: 1 captura.
// Rodada 20 (pc e toque, depois do roteiro; SO_R20=1 roda so ela, SEM_R20=1 pula): "Casa pequena" no Livre (6 comodos,
//         padrao na fachada), close do quadro: tocar no furo enquadra, Ver tudo (tecla 0 / Mais), roda (pc) e pinca
//         (toque) no ponto, furo de barra >= 44 px no zoom maximo (toque 844x390), seta na borda e mira (Z / segurar
//         Usar). CAPTURAS20=pasta: no maximo 2 (a casa em 3D no pc; o close com zoom num furo no toque).
// Rodada 21 (pc e toque, depois da rodada 20; SO_R21=1 roda so ela, SEM_R21=1 pula): octogonal com 3 conectores de 5
//         vias e 10 pontas abre puxada (bancada); Guardar/Puxar; vias >= 44 px (toque) / 28 px (pc) e pontas >= 44 px
//         no enquadramento padrao; foco num conector com os chips dos fios; 2 pontas pelos chips; Guardar na caixa; a
//         lampada acende. CAPTURAS21=pasta: no maximo 2 (bancada no pc; foco num conector no toque).
// Rodada 23 (pc e toque, por ultimo; SO_R23=1 roda so ela, SEM_R23=1 pula): menu da tomada na Casa pequena (127/220 V):
//         a Mao abre o menu, busca e liga a geladeira, plugue de 20 A recusado na tomada de 10 A, tomada dupla com um em
//         cada, desligar, tirar, Esc / tocar fora. CAPTURAS23=pasta: 2 (menu no pc; aparelhos no comodo).
// Rodada 23, danos (pc e toque; SO_DANOS=1 roda so ele, SEM_R23=1 pula): chuveiro com fio de 1,5 mm² num C40: o tempo
//         adiantado (sim.fisica.avancar) derrete os fios, sai o aviso com o porque, o Ctrl+Z nao conserta, Remover tira so
//         o queimado, fio de 6 mm² novo e volta a funcionar. CAPTURAS_DANOS=pasta: 2 (fio derretido e disjuntor queimado).
// Capturas da rodada 11 (no maximo 3): CAPTURAS11=docs/capturas/rodada11 node testes/e2e/livre.e2e.mjs pc ...
// Mira: o Playwright nao trava o ponteiro; a mira e forcada (sim.forcarMira) e o clique e sim.clicar()
// (a mesma acao do mousedown com o mouse travado). Teclas (1-9, Tab, E, Esc) sao reais.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const CENARIO = process.argv[2] || 'pc';
const BASE = process.argv[3] || 'http://localhost:4173/';
const URL_JOGO = `${BASE}${BASE.includes('?') ? '&' : '?'}dev=1`;
const PASTA = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : null;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const CAPTURAS11 = process.env.CAPTURAS11 || null;
if (CAPTURAS11) mkdirSync(CAPTURAS11, { recursive: true });
const CAPTURAS12 = process.env.CAPTURAS12 || null; // rodada 12: no maximo 1 (o conector no close)
if (CAPTURAS12) mkdirSync(CAPTURAS12, { recursive: true });
const CAPTURAS13 = process.env.CAPTURAS13 || null; // rodada 13: no maximo 1 (o rabicho no close)
if (CAPTURAS13) mkdirSync(CAPTURAS13, { recursive: true });
const CAPTURAS15 = process.env.CAPTURAS15 || null; // rodada 15: no maximo 1 (o multimetro medindo no close)
if (CAPTURAS15) mkdirSync(CAPTURAS15, { recursive: true });
const CAPTURAS16 = process.env.CAPTURAS16 || null; // rodada 16: no maximo 1 (o quadro montado a mao)
if (CAPTURAS16) mkdirSync(CAPTURAS16, { recursive: true });
const CAPTURAS17 = process.env.CAPTURAS17 || null; // rodada 17: no maximo 1 (o multimetro medindo 127 V no quadro)
if (CAPTURAS17) mkdirSync(CAPTURAS17, { recursive: true });
const CAPTURAS18 = process.env.CAPTURAS18 || null; // rodada 18: no maximo 2 (o cartao H do disjuntor e a calculadora)
if (CAPTURAS18) mkdirSync(CAPTURAS18, { recursive: true });
const CAPTURAS19 = process.env.CAPTURAS19 || null; // rodada 19: no maximo 3 (quadro com canaleta no pc; close com lupa e mundo limpo no toque)
if (CAPTURAS19) mkdirSync(CAPTURAS19, { recursive: true });
const foto19 = async (page, nome) => {
  if (!CAPTURAS19) return;
  await page.screenshot({ path: `${CAPTURAS19}/${nome}.png` });
  console.log(`  .. captura ${CAPTURAS19}/${nome}.png`);
};
const CAPTURAS20 = process.env.CAPTURAS20 || null; // rodada 20: no maximo 2 (casa pequena em 3D no pc; close com zoom num furo no toque)
if (CAPTURAS20) mkdirSync(CAPTURAS20, { recursive: true });
const foto20 = async (page, nome) => {
  if (!CAPTURAS20) return;
  await page.screenshot({ path: `${CAPTURAS20}/${nome}.png` });
  console.log(`  .. captura ${CAPTURAS20}/${nome}.png`);
};
const CAPTURAS21 = process.env.CAPTURAS21 || null; // rodada 21: no maximo 2 (bancada no pc; foco num conector no toque)
if (CAPTURAS21) mkdirSync(CAPTURAS21, { recursive: true });
const foto21 = async (page, nome) => {
  if (!CAPTURAS21) return;
  await page.screenshot({ path: `${CAPTURAS21}/${nome}.png` });
  console.log(`  .. captura ${CAPTURAS21}/${nome}.png`);
};
const CAPTURAS23 = process.env.CAPTURAS23 || null; // rodada 23: no maximo 2 (menu da tomada e aparelhos no comodo, no pc)
if (CAPTURAS23) mkdirSync(CAPTURAS23, { recursive: true });
const foto23 = async (page, nome) => {
  if (!CAPTURAS23) return;
  await page.screenshot({ path: `${CAPTURAS23}/${nome}.png` });
  console.log(`  .. captura ${CAPTURAS23}/${nome}.png`);
};
const CAPTURAS_DANOS = process.env.CAPTURAS_DANOS || null; // rodada 23: no maximo 2 (fio derretido e disjuntor queimado, no close)
if (CAPTURAS_DANOS) mkdirSync(CAPTURAS_DANOS, { recursive: true });
const MAX_CURVAS = 3;
if (PASTA) mkdirSync(PASTA, { recursive: true });

let falhas = 0;
const lista = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) { falhas++; lista.push(msg); }
  return cond;
};
const nota = (msg) => console.log(`  .. ${msg}`);

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const INT = { pos: { x: 185, y: 120, z: 250 }, normal: { x: 0, y: 0, z: -1 } };
const LUZ = { pos: { x: 100, y: 270, z: 125 }, normal: { x: 0, y: -1, z: 0 } };
const PAREDE_QD = { pos: { x: 120, y: 150, z: 365 }, normal: { x: 0, y: 0, z: -1 } };

async function abrirContexto(toque) {
  const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => (erros.push(e.message), process.env.PILHA && console.log('PILHA', e.stack)));
  const cdp = await ctx.newCDPSession(page);
  const espera = (ms) => page.waitForTimeout(ms);
  const sim = (fn, arg) => page.evaluate(fn, arg);
  const dedo = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] : [] });
  const g = { ctx, page, erros, cdp, espera, sim, toque };
  g.tocar = async (p) => {
    if (toque) { await dedo('touchStart', p); await espera(40); await dedo('touchEnd'); } else await page.mouse.click(p.x, p.y);
    await espera(220);
  };
  g.segurar = async (p, ms) => {
    if (toque) { await dedo('touchStart', p); await espera(ms); await dedo('touchEnd'); } else {
      await page.mouse.move(p.x, p.y); await page.mouse.down(); await espera(ms); await page.mouse.up();
    }
    await espera(250);
  };
  g.decaparAte = async (p, seg = 1.25) => {
    const t = Date.now() / 1000;
    if (toque) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t, touchPoints: [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] });
    else {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, timestamp: t - 0.01 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1, timestamp: t });
    }
    await espera(seg * 1000 + 100);
    if (toque) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + seg, touchPoints: [] });
    else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1, timestamp: t + seg });
    await espera(250);
  };
  g.botao = async (seletor, timeout = 5000) => {
    for (let i = 0; ; i++) {
      const el = await page.waitForSelector(seletor, { state: 'visible', timeout });
      try {
        if (toque) await el.tap(); else await el.click();
        break;
      } catch (e) {
        if (i >= 3 || !/not attached/.test(e.message)) throw e; // a barra do close re-renderizou: tenta de novo
        await espera(120);
      }
    }
    await espera(250);
  };
  g.ferramenta = (id) => g.botao(`.close-ui [data-ferramenta="${id}"]`);
  /** Rodada 19: no celular a barra fica recolhida atras do item atual: abre e escolhe a posicao n (0 a 8). */
  g.slot = async (n) => {
    if (toque && !(await sim(() => window.sim.hud.barraAberta))) await g.botao('.livre-slot.ativo');
    await g.botao(`.livre-slot[data-slot="${n}"]`);
  };
  /** Rodada 19: seletor do rabicho (bitola, cor) e Criar. No celular, o botao Rabicho fica no "Mais". */
  g.rabicho = async (secao, cor) => {
    if (toque && !(await sim(() => !!document.querySelector('.close-ui .cl-mais:not([hidden])')))) await g.botao('.close-ui [data-acao="mais"]');
    await g.botao('.close-ui .cl-acoes [data-acao="rabicho"]');
    await g.botao(`.close-ui .cl-rabicho [data-bitola="${secao}"]`);
    await g.botao(`.close-ui .cl-rabicho [data-cor="${cor}"]`);
    await g.botao('.close-ui .cl-rabicho [data-rabicho="criar"]');
  };
  /** Rodada 21: botao de acao do close (no celular fica no "Mais"). */
  g.acao = async (id) => {
    if (toque && !(await sim(() => !!document.querySelector('.close-ui .cl-mais:not([hidden])')))) await g.botao('.close-ui [data-acao="mais"]');
    await g.botao(`.close-ui .cl-acoes [data-acao="${id}"]`);
  };
  g.estadoClose = () => sim(() => window.sim.montagemClose.estado());
  g.alvo = async (tipo, id) => {
    const vp = page.viewportSize();
    for (let i = 0; i < 8; i++) {
      const a = (await g.estadoClose()).alvos.find((k) => k.tipo === tipo && k.id === id);
      const p = a && { x: a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y: a.y1 != null ? (a.y1 + a.y2) / 2 : a.y };
      // Rodada 20: o toque num borne enquadra a regiao dele (zoom); alvo fora da tela = "Ver tudo", como o jogador faria.
      if (p && (p.x < 8 || p.y < 8 || p.x > vp.width - 8 || p.y > vp.height - 8) && i < 7) {
        await sim(() => window.sim.close.verTudo?.());
        await espera(400);
        continue;
      }
      if (p) return p;
      await espera(200);
    }
    throw new Error(`alvo ${tipo} ${id} nao esta na tela`);
  };
  g.montagem = () => sim(() => window.sim.jogo.estado.montagem);
  g.olharPara = async (pos, normal, distCm = 75) => {
    await sim(({ pos, normal, distCm }) => {
      const olho = window.sim.info().alturaOlhosCm;
      let x, z, yaw, pitch;
      if (normal.y === -1) { x = pos.x; z = pos.z + 45; yaw = 0; pitch = (Math.atan2(pos.y - olho, 45) * 180) / Math.PI; } else {
        x = pos.x + normal.x * distCm; z = pos.z + normal.z * distCm;
        yaw = (Math.atan2(normal.x, normal.z) * 180) / Math.PI;
        pitch = (Math.atan2(pos.y - olho, distCm) * 180) / Math.PI;
      }
      window.sim.posicionar(x, z, yaw, pitch);
    }, { pos, normal, distCm });
    await espera(450);
  };
  g.quadro = () => sim(() => {
    const f = window.sim.faseAgora().geometria.quadro;
    const n = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] }[f.voltadoPara];
    return { pos: { x: f.x + n[0] * f.profundidadeCm, y: f.yCentroCm, z: f.z + n[2] * f.profundidadeCm }, normal: { x: n[0], y: 0, z: n[2] } };
  });
  g.clicar = async () => {
    await sim(() => window.sim.clicar());
    await espera(250);
  };
  g.usar = async () => {
    if (toque) await g.botao('.toque-acao'); else await sim(() => window.sim.clicar());
    await espera(250);
  };
  g.abrirClose = async (pos, normal, distCm = 75) => {
    await g.olharPara(pos, normal, distCm);
    if (toque) await g.botao('.toque-contexto .tq-abrir'); else await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
    await espera(400);
  };
  g.sairDoClose = async () => {
    if (toque) await g.botao('.close-ui .cl-voltar'); else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.sim.close.ativo, null, { timeout: 5000 });
    await espera(300);
  };
  g.ligarFio = async (tag, fio, borne) => {
    await g.ferramenta('mao');
    await g.tocar(await g.alvo('ponta', fio));
    if (!ok((await g.estadoClose()).selecionado === fio, `${tag}: ponta ${fio} na mão`)) return false;
    await g.ferramenta('desencapador');
    await g.decaparAte(await g.alvo('ponta', fio));
    const onde = fio.split('@')[1].split('#')[0];
    const mm = await g.montagem();
    const dec = (onde === 'quadro' ? mm.quadro : mm.caixas[onde]).decapados[fio];
    ok(dec >= 9 && dec <= 13, `${tag}: ${fio} descascado ${dec} mm`);
    await g.ferramenta('mao');
    await g.tocar(await g.alvo('borne', borne));
    await g.ferramenta('chave');
    await g.segurar(await g.alvo('parafuso', borne), 850);
    const m = await g.montagem();
    const l = (onde === 'quadro' ? m.quadro : m.caixas[onde]).ligacoes.find((k) => k.fio === fio);
    return ok(l?.borne === borne && l.apertado, `${tag}: ${fio} ligado e apertado em ${borne}`);
  };
  /** Mira na alavanca do componente do quadro ('Q1'...). */
  g.mirarAcionavel = async (id) => {
    const q = await g.quadro();
    const p = await sim((i) => window.sim.posAcionavel(i), id);
    if (!p) return false;
    await g.olharPara(p, q.normal, 45);
    for (let i = 0; i < 6; i++) {
      if ((await sim(() => window.sim.alvo()?.acionar)) === id) return true;
      await espera(200);
    }
    return false;
  };
  g.foto = async (nome) => {
    if (!PASTA) return;
    await espera(500);
    await page.screenshot({ path: `${PASTA}/${nome}.png` });
    nota(`captura ${PASTA}/${nome}.png`);
  };
  g.esperarSim = () => page.waitForFunction(() => window.sim, null, { timeout: 20000 });
  g.foto11 = async (nome) => {
    if (!CAPTURAS11) return;
    await espera(450);
    await page.screenshot({ path: `${CAPTURAS11}/${nome}.png` });
    nota(`captura ${CAPTURAS11}/${nome}.png`);
  };
  /** Mira na ponta de fio desenhada ('F4@quadro'): olha para ela de frente (normal do quadro/caixa). */
  g.mirarPonta = async (id, normal) => {
    for (const d of [40, 32, 50, 26]) {
      const p = await sim((i) => window.sim.posPonta(i), id);
      if (!p) return false;
      await g.olharPara(p, normal, d);
      for (let i = 0; i < 3; i++) {
        const it = await sim(() => window.sim.itemMirado());
        if (it?.tipo === 'fio' && it.id === id) return true;
        await espera(150);
      }
    }
    return false;
  };
  /** Rota boa de obra: trecho vertical saindo/chegando na parede, sem diagonal na parede, curvas <= MAX_CURVAS. */
  g.conferirRota = async (tag, id) => {
    const r = await sim((i) => window.sim.rota(i), id);
    if (!ok(!!r, `${tag}: ${id} existe`)) return;
    const pe = await sim(() => window.sim.fase.peDireitoCm);
    const c = r.caminho;
    let vertical = false, diagonalParede = false;
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1], b = c[i];
      const naParede = !(a.y >= pe - 0.5 && b.y >= pe - 0.5) && !(a.y < 0 && b.y < 0);
      const h = Math.hypot(b.x - a.x, b.z - a.z), v = Math.abs(b.y - a.y);
      if (naParede && h < 0.5 && v > 5) vertical = true;
      if (naParede && h > 0.5 && v > 5) diagonalParede = true;
    }
    ok(vertical && !diagonalParede && r.curvas.curvas <= MAX_CURVAS && !r.curvas.excede,
      `${tag}: ${id} sobe/desce vertical na parede, sem diagonal na parede, ${r.curvas.curvas} curvas (${r.curvas.graus}°) ≤ ${MAX_CURVAS} · ${r.comprimentoM} m`);
  };
  return g;
}

async function abrirLivre(g, { saveAntigo = false } = {}) {
  const { page, sim, espera } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim((v1) => {
    localStorage.clear();
    localStorage.setItem('simulador-eletricista:dicas-vistas', '1');
    // Save da rodada 6 (quadro e geral automaticos): deve ser descartado com aviso.
    if (v1) localStorage.setItem('simulador-eletricista:livre:banheiro', JSON.stringify({ versao: 1, faseId: 'banheiro', estado: { modo: 'livre' } }));
  }, saveAntigo);
  await page.reload();
  await g.esperarSim();
  const primeiro = await sim(() => document.querySelector('#tela-inicial .inicial-modo h2')?.textContent);
  ok(primeiro === 'Livre', `tela inicial: Livre é a primeira opção (${primeiro})`);
  await g.botao('#botao-livre');
  const abriu = await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 }).then(() => true, () => false);
  ok(abriu, 'Livre abriu no banheiro pronto');
  // Rodada 17: casa nova = escolher o fornecimento (o roteiro segue em 220 V monofasico).
  const tela = await page.waitForSelector('.livre-fornecimento:not([hidden]) [data-fornecimento="bi127"]', { timeout: 5000 }).then(() => true, () => false);
  const opcoes = await sim(() => [...document.querySelectorAll('.livre-fornecimento [data-fornecimento]')].map((b) => b.dataset.fornecimento).join(','));
  ok(tela && opcoes === 'bi127,mono127,mono220', `casa nova: tela "Tipo de fornecimento" com 127/220 V primeiro (${opcoes})`);
  await g.botao('.livre-fornecimento [data-fornecimento="mono220"]');
  ok((await sim(() => window.sim.fornecimento())) === 'mono220' && !(await sim(() => window.sim.escolhaFornecimento.aberta())), 'casa nova: escolheu 220 V monofásico e a tela fechou');
  await sim(() => window.sim.forcarMira(true));
  await espera(600);
}

/** Tela padrao: so mira, barra e menu (as dicas e o nome do item somem sozinhos). */
async function conferirTelaLimpa(g, tag, extras = []) {
  await g.olharPara({ x: 100, y: 120, z: 0 }, { x: 0, y: 0, z: 1 }, 150); // parede vazia
  await g.espera(5200); // a mensagem de boas-vindas (4,2 s) e a dica (2,6 s) somem
  const vis = await g.sim(() => window.sim.hudVisivel());
  // hud-fps: so existe com ?dev=1 (o e2e roda em modo dev); nao conta.
  const vis2 = vis.filter((c) => !String(c).includes('hud-fps'));
  const permitidos = ['livre-mira', 'livre-barra', 'hud-menu-botao', ...extras];
  const fora = vis2.filter((c) => !permitidos.some((p) => String(c).includes(p)));
  ok(!fora.length && vis2.length <= 3 + extras.length, `${tag}: tela padrão só com mira, barra e menu (${vis2.length} visíveis: ${vis2.join(' | ')})`);
  return vis;
}

// ---------------------------------------------------------------- PC
async function cenarioPc(g) {
  const { page, sim, espera } = g;
  const tag = 'pc';
  await abrirLivre(g, { saveAntigo: true });
  const msg = await sim(() => document.querySelector('.livre-mensagem, .livre-dica')?.textContent ?? '');
  ok(/reiniciada do zero/.test(msg), `${tag}: save antigo (v1) → aviso "a casa foi reiniciada do zero" (${msg.slice(0, 80)})`);
  ok(await sim(() => !localStorage.getItem('simulador-eletricista:livre:banheiro') || JSON.parse(localStorage.getItem('simulador-eletricista:livre:banheiro')).versao >= 2), `${tag}: o save v1 foi apagado`);

  // Do zero: sem quadro, sem caixas, sem lampada de obra; so o padrao de entrada.
  const zero = await sim(() => {
    const s = window.sim;
    const c = s.cena.cena3d;
    return { quadro: s.estado().livre.quadro, pontos: s.estado().instalacao.pontos.length, trilho: s.estado().montagem.quadro.trilho.length, faseQuadro: s.fase.geometria.quadro, padrao: s.livre3d.info().padrao, obra: !!c.getObjectByName('iluminacao-obra'), lampadas: !!c.getObjectByName('lampadas'), luzes: s.livre3d.info().luzes, quadro3d: !!s.cena.montagem3d.estacao('quadro'), energia: s.energia() };
  });
  ok(zero.quadro === null && zero.pontos === 0 && zero.trilho === 0 && zero.faseQuadro === null && !zero.quadro3d, `${tag}: a casa começa sem quadro, sem caixas e sem trilho`);
  ok(!zero.obra && !zero.lampadas && zero.luzes.every((i) => i === 0), `${tag}: nenhuma lâmpada de obra; nenhuma luz de lâmpada acesa (${zero.luzes.length} reservadas)`);
  ok(zero.padrao?.estado === 'ligado', `${tag}: padrão de entrada na fachada (${JSON.stringify(zero.padrao)})`);
  ok(zero.energia.luzes.length === 0 && zero.energia.entrada.quadro === false, `${tag}: energia: nada ligado`);
  await conferirTelaLimpa(g, tag);
  // Luz ambiente para trabalhar; lanterna (L) liga e desliga.
  await sim(() => window.sim.posicionar(100, 40, 180, -8));
  await page.keyboard.press('KeyL');
  await espera(300);
  ok(await sim(() => window.sim.livre3d.info().lanterna), `${tag}: L liga a lanterna`);
  await g.foto('1-comodo-do-zero');
  await page.keyboard.press('KeyL');
  await espera(200);
  ok(await sim(() => !window.sim.livre3d.info().lanterna), `${tag}: L desliga a lanterna`);

  // Quadro (posicao 2 da barra: QDC 12) embutido na parede pela mira.
  await page.keyboard.press('Digit2');
  await g.olharPara(PAREDE_QD.pos, PAREDE_QD.normal, 90);
  ok(await sim(() => window.sim.livre3d.info().fantasmaQuadro), `${tag}: prévia fantasma do quadro na parede`);
  await g.clicar();
  ok(await sim(() => window.sim.estado().livre.quadro?.modulos === 12), `${tag}: quadro de 12 módulos embutido`);
  const q = await g.quadro();
  // Geral 2P (posicao 3) e C10 (posicao 6) no trilho.
  await page.keyboard.press('Digit3');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  await page.keyboard.press('Digit6');
  await g.clicar();
  const trilho = await sim(() => window.sim.estado().montagem.quadro.trilho.map((t) => `${t.componente.id}@${t.posicao}:${t.componente.polos}P${t.componente.correnteA}`));
  ok(trilho.join(',') === 'Q1@0:2P40,Q2@2:1P10', `${tag}: geral 2P (Q1) e C10 (Q2) encaixados (${trilho.join(', ')})`);
  ok((await sim(() => window.sim.energia().geral)) === 'Q1', `${tag}: o 2P mais à esquerda é o geral`);

  // Lampada (7) e interruptor (8).
  await page.keyboard.press('Digit7');
  await g.olharPara(LUZ.pos, LUZ.normal);
  await g.clicar();
  await page.keyboard.press('Digit8');
  await g.olharPara(INT.pos, INT.normal);
  await g.clicar();
  const pts = await sim(() => window.sim.estado().instalacao.pontos.map((p) => `${p.id}:${p.tipo}`));
  ok(pts.includes('interruptor-1:interruptor') && pts.includes('luz-1:luz'), `${tag}: lâmpada e interruptor colocados (${pts.join(', ')})`);

  // Conduites: padrao -> quadro (1", cabo de entrada), quadro -> luz -> interruptor (3/4").
  const pd = await sim(() => window.sim.fase.geometria.padrao);
  const PD = { pos: { x: pd.x, y: pd.y, z: pd.z }, normal: pd.normal, dist: 70 };
  await sim(() => window.sim.item('eletroduto:32', 3));
  await page.keyboard.press('Digit4');
  await g.olharPara(PD.pos, PD.normal, 70);
  const apd = await sim(() => window.sim.alvo());
  ok(apd?.tipo === 'padrao', `${tag}: a mira reconhece a entrada do padrão (${JSON.stringify(apd && { tipo: apd.tipo, id: apd.id })})`);
  await g.clicar();
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  await sim(() => window.sim.item('eletroduto:25', 3));
  await page.keyboard.press('Digit4');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  await g.olharPara(LUZ.pos, LUZ.normal);
  await g.clicar();
  await g.clicar(); // comeca na mesma luz
  await g.olharPara(INT.pos, INT.normal);
  const previa = await sim(() => window.sim.dica());
  ok(/termina .* · [\d,]+ m · \d+ curvas?/.test(previa), `${tag}: prévia ao vivo com comprimento e curvas (${previa})`);
  await g.clicar();
  const els = await sim(() => window.sim.estado().instalacao.eletrodutos.map((e) => `${e.id}:${e.de}>${e.ate}`));
  ok(els.join(',') === 'E1:PD>QD,E2:QD>cx-luz-1,E3:cx-luz-1>cx-interruptor-1', `${tag}: três conduítes pela mira (${els.join(', ')})`);
  // Rodada 11 (a): rota como na obra.
  await g.conferirRota(tag, 'E2'); // quadro -> laje -> luz
  await g.conferirRota(tag, 'E3'); // luz -> laje -> desce na caixa do interruptor
  await g.conferirRota(tag, 'E1'); // padrao -> quadro
  await g.olharPara({ x: INT.pos.x - 20, y: 215, z: INT.pos.z }, INT.normal, 110);
  await g.foto11('1-conduite-sobe-da-caixa');

  const passar = async (de, ate) => {
    await g.olharPara(de.pos, de.normal, de.dist ?? 75);
    await g.clicar();
    await g.olharPara(ate.pos, ate.normal, ate.dist ?? 75);
    await g.clicar();
  };
  const QD = { ...q, dist: 70 };
  // Cabo de entrada (10 mm2): preto (posicao 5), azul-claro e verde-amarelo.
  await page.keyboard.press('Digit5');
  await passar(PD, QD);
  await sim(() => window.sim.item('fio:10:azul-claro', 4));
  await page.keyboard.press('Digit5');
  await passar(PD, QD);
  await sim(() => window.sim.item('fio:10:verde-amarelo', 4));
  await page.keyboard.press('Digit5');
  await passar(PD, QD);
  // Fios do circuito: 1,5 mm2 escolhido no menu (Tab).
  await page.keyboard.press('Digit9');
  await page.keyboard.press('Tab');
  await espera(300);
  ok(await sim(() => window.sim.hud.materialAberto), `${tag}: Tab abre o menu de equipamentos`);
  await g.botao('.livre-material [data-categoria="fios"]');
  const icones = await sim(() => {
    const cards = [...document.querySelectorAll('.livre-material .livre-card')];
    const barra = [...document.querySelectorAll('.livre-slot:not(.vazio) .livre-slot-icone')];
    const tam = (e) => Math.round(e?.getBoundingClientRect().width ?? 0);
    return { cards: cards.length, comSvg: cards.filter((c) => c.querySelector('.livre-card-icone svg[viewBox]')).length, barra: barra.length, barraSvg: barra.filter((e) => e.querySelector('svg')).length,
      card: tam(cards[0]?.querySelector('.livre-card-icone')), slot: tam(barra[0]) };
  });
  ok(icones.cards > 0 && icones.comSvg === icones.cards && icones.barraSvg === icones.barra && icones.card >= 48 && icones.slot >= 28,
    `${tag}: ícones SVG no menu e na barra (${JSON.stringify(icones)})`);
  await g.botao('.livre-material [data-item="fio:1.5:preto"]');
  ok((await sim(() => window.sim.barra())).barra[8] === 'fio:1.5:preto', `${tag}: item do menu foi para a posição 9 da barra`);
  await passar(QD, INT); // fase
  await sim(() => window.sim.item('fio:1.5:branco', 8));
  await page.keyboard.press('Digit9');
  await passar(INT, LUZ); // retorno
  await sim(() => window.sim.item('fio:1.5:azul-claro', 8));
  await page.keyboard.press('Digit9');
  await passar(QD, LUZ); // neutro
  const fios = await sim(() => window.sim.estado().livre.fios.map((f) => `${f.id}:${f.secaoMm2}:${f.cor}:${f.de}>${f.ate}`));
  ok(fios.length === 6 && fios.slice(0, 3).every((f) => f.includes('padrao>quadro')), `${tag}: cabo de entrada (3) e circuito (3) passados (${fios.join(' ')})`);

  // Close: interruptor, luz e as saidas no quadro (o cabo de entrada ainda solto).
  await g.abrirClose(INT.pos, INT.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(tag, 'F4@cx-interruptor-1', 'mod:cx-interruptor-1:L');
  await g.ligarFio(tag, 'F5@cx-interruptor-1', 'mod:cx-interruptor-1:R');
  await g.botao('.close-ui [data-acao="fixar"]');
  await espera(400);
  await g.sairDoClose();
  await g.abrirClose(LUZ.pos, LUZ.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(tag, 'F5@cx-luz-1', 'mod:cx-luz-1:F');
  await g.ligarFio(tag, 'F6@cx-luz-1', 'mod:cx-luz-1:N');
  await g.botao('.close-ui [data-acao="fixar"]');
  await g.sairDoClose();
  await g.abrirClose(q.pos, q.normal);
  await quadroManual(g, tag);
  await g.ligarFio(tag, 'F4@quadro', 'dj:Q2:out');
  await g.ligarFio(tag, 'F6@quadro', 'barra-neutro-B1:1');
  await g.sairDoClose();

  // Liga geral, C10 e interruptor pela mira: SEM o cabo de entrada ligado, nada acende.
  await page.keyboard.press('Digit1');
  ok(await g.mirarAcionavel('Q1'), `${tag}: mira no geral (Q1)`);
  await g.clicar();
  ok(await g.mirarAcionavel('Q2'), `${tag}: mira no Q2`);
  await g.clicar();
  await g.olharPara(INT.pos, INT.normal);
  await g.clicar();
  await espera(300);
  const antesCabo = await sim(() => window.sim.energia());
  ok(antesCabo.componentes.Q1 === 'ligado' && antesCabo.componentes.Q2 === 'ligado', `${tag}: geral e Q2 ligados (${JSON.stringify(antesCabo.componentes)})`);
  ok(!antesCabo.luzes.length && antesCabo.entrada.tensaoQuadroV === 0, `${tag}: antes do cabo de entrada nada acende (quadro com ${antesCabo.entrada.tensaoQuadroV} V)`);

  // Cabo de entrada no geral (fase e neutro) e o terra da haste na barra de terra.
  await g.abrirClose(q.pos, q.normal);
  await g.ligarFio(tag, 'F1@quadro', 'dj:Q1:in:1');
  await g.ligarFio(tag, 'F2@quadro', 'dj:Q1:in:2');
  await g.ligarFio(tag, 'F3@quadro', 'barra-terra-B2:8');
  await g.foto('2-quadro-do-jogador');
  if (CAPTURAS16) {
    await g.ferramenta('mao');
    await page.mouse.move(5, 5);
    await espera(500);
    await page.screenshot({ path: `${CAPTURAS16}/quadro-montado-a-mao.png` });
    nota(`captura ${CAPTURAS16}/quadro-montado-a-mao.png`);
  }
  await g.sairDoClose();
  await espera(400);
  const semPadrao = await sim(() => window.sim.energia());
  ok(!semPadrao.luzes.length && semPadrao.entrada.tensaoQuadroV === 0, `${tag}: cabo ligado no quadro mas solto no padrão: nada acende (rodada 16: nada liga sozinho pela cor)`);
  ok((await sim(() => window.sim.inspecao().map((i) => i.texto))).some((t) => /^Padrão: a ponta do fio F1 está solta/.test(t)), `${tag}: inspeção avisa a ponta solta no padrão`);
  // Close do padrao (caixa de medicao na fachada): F, N e haste.
  const pdc = await sim(() => { const p = window.sim.fase.geometria.padrao; const n = p.fora.normal; return { pos: { x: p.fora.x + n.x * 18, y: 150, z: p.fora.z + n.z * 18 }, normal: n }; });
  await g.abrirClose(pdc.pos, pdc.normal, 70);
  ok((await g.estadoClose()).onde === 'padrao', `${tag}: E no padrão abre o close da caixa de medição`);
  await g.ligarFio(tag, 'F1@padrao', 'mod:padrao:F');
  await g.ligarFio(tag, 'F2@padrao', 'mod:padrao:N');
  await g.ligarFio(tag, 'F3@padrao', 'mod:padrao:PE');
  await g.sairDoClose();
  await espera(400);
  const en = await sim(() => window.sim.energia());
  ok(en.entrada.tensaoQuadroV === 220, `${tag}: com o cabo de entrada o quadro tem 220 V`);
  ok(en.luzes.includes('luz-1'), `${tag}: a lâmpada acendeu (luzes: ${en.luzes.join(',') || 'nenhuma'}; avisos: ${en.avisos.map((a) => a.texto).join(' | ')})`);
  ok(await sim(() => window.sim.livre3d.info().luzes.some((i) => i > 0)), `${tag}: luz de verdade (quente) acesa na cena`);
  await sim(() => window.sim.posicionar(175, 225, 36, 24)); // dentro do banheiro, olhando a lampada do teto
  await g.foto('3-comodo-aceso');
  const insp = await sim(() => window.sim.inspecao().map((i) => i.texto));
  ok(insp.some((t) => /DR/.test(t)) && !insp.some((t) => /cabo de entrada|Falta o quadro|Sem terra/.test(t)), `${tag}: inspeção: banheiro sem DR, mas quadro, cabo de entrada e terra ok (${insp.length} itens)`);

  // Rodada 11 (b): etiqueta "FAS" na fase do circuito (F4: quadro -> interruptor) pela mira, com a ferramenta Etiqueta.
  await sim(() => window.sim.item('ferr:etiqueta', 8));
  await page.keyboard.press('Digit9');
  ok(await g.mirarPonta('F4@quadro', q.normal), `${tag}: mira na ponta F4 no quadro`);
  await g.clicar();
  ok(await sim(() => window.sim.editorEtiqueta.aberto()), `${tag}: Etiqueta + clique no fio abre o campo de texto`);
  await espera(200);
  await page.keyboard.type('fas');
  await page.keyboard.press('Enter');
  await espera(250);
  const etq = await sim(() => [window.sim.etiqueta({ tipo: 'fio', id: 'F4@quadro' }), window.sim.etiqueta({ tipo: 'fio', id: 'F4@cx-interruptor-1' })]);
  ok(etq.join(',') === 'FAS,FAS', `${tag}: as duas pontas do F4 com a etiqueta FAS (${etq.join(',')})`);
  await page.keyboard.press('Digit1'); // Mao: a dica da mira mostra a etiqueta
  ok(await g.mirarPonta('F4@quadro', q.normal), `${tag}: mira de novo na ponta F4 no quadro (na anilha)`);
  await espera(150);
  const dicaQ = await sim(() => window.sim.dica());
  ok(/Fio 1,5 mm² preto · FAS/.test(dicaQ), `${tag}: mirando a ponta no quadro, a dica mostra "FAS" (${dicaQ})`);
  await g.foto11('2-dica-fas-na-mira');
  // Close: passar o mouse na ponta, no quadro e na caixa do interruptor.
  const dicaNoClose = async (fioId) => {
    const a = (await g.estadoClose()).alvos.find((k) => k.id === fioId && (k.tipo === 'ponta' || k.tipo === 'fio'));
    if (!a) return `(sem alvo ${fioId})`;
    const x = a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y = a.y1 != null ? (a.y1 + a.y2) / 2 : a.y;
    await page.mouse.move(x - 3, y - 3);
    await page.mouse.move(x, y);
    await espera(250);
    return (await g.estadoClose()).dica ?? '';
  };
  await g.abrirClose(q.pos, q.normal);
  const dq = await dicaNoClose('F4@quadro');
  ok(/FAS/.test(dq), `${tag}: no close do quadro, o mouse na ponta mostra "FAS" (${dq})`);
  await g.foto11('3-anilha-no-quadro');
  await g.sairDoClose();
  await g.abrirClose(INT.pos, INT.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  const dc = await dicaNoClose('F4@cx-interruptor-1');
  ok(/FAS/.test(dc), `${tag}: no close da caixa do interruptor, a mesma ponta mostra "FAS" (${dc})`);
  await g.botao('.close-ui [data-acao="fixar"]');
  await espera(300);
  await g.sairDoClose();
  // Ctrl+Z desfaz a etiqueta; Ctrl+Z de novo nao (refaz pelo codigo para seguir).
  await page.keyboard.press('Control+KeyZ');
  await espera(200);
  const desfeita = await sim(() => window.sim.etiqueta({ tipo: 'fio', id: 'F4' }));
  ok(desfeita === '', `${tag}: Ctrl+Z desfaz a etiqueta (${desfeita || 'vazia'})`);
  await sim(() => window.sim.etiquetar({ tipo: 'fio', id: 'F4' }, 'FAS'));
  const inspAcab = await sim(() => window.sim.inspecao().filter((i) => i.tipo === 'acabamento').map((i) => i.texto));
  ok(inspAcab.some((t) => /Q2 ficou sem etiqueta/.test(t)), `${tag}: inspeção: Q2 sem etiqueta é acabamento (${inspAcab.length})`);

  // Curto de proposito: fio preto do Q2 ate o neutro do bocal.
  await sim(() => window.sim.item('fio:1.5:preto', 8));
  await page.keyboard.press('Digit9');
  await passar(QD, LUZ);
  await g.abrirClose(LUZ.pos, LUZ.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(`${tag} curto`, 'F9@cx-luz-1', 'mod:cx-luz-1:N');
  await g.sairDoClose();
  await g.abrirClose(q.pos, q.normal);
  await g.ligarFio(`${tag} curto`, 'F9@quadro', 'dj:Q2:out');
  await g.sairDoClose();
  const depois = await sim(() => window.sim.energia());
  ok(depois.componentes.Q2 === 'desarmado' && depois.ultimo?.motivo === 'curto' && !depois.luzes.length, `${tag}: curto de propósito desarmou o Q2 e a lâmpada apagou (${JSON.stringify(depois.componentes)})`);
  await sim(() => window.sim.removerFio('F9'));
  // Rodada 23: curto perto do quadro passa do magnetico do geral e do padrao: caem juntos e o jogador rearma os tres.
  await sim(() => { const s = window.sim; if (s.energia().componentes.PADRAO === 'desarmado') s.padrao(); if (s.energia().componentes.Q1 === 'desarmado') s.acionar('Q1'); });
  await page.keyboard.press('Digit1');
  await g.mirarAcionavel('Q2');
  await g.clicar();
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag}: tirando o curto e rearmando, a lâmpada acende de novo`);
  // Rodada 19: organizar o quadro (mover o disjuntor ligado, organizar trilho, canaleta + pentear, rabicho 2,5 vermelho).
  await organizarNoQuadro(g, tag, q);
  // Rodada 12: derivacao com conector de alavanca na octogonal de passagem (fase e neutro) para duas lampadas.
  await emendaNaOctogonal(g, tag, q);
  // Rodada 13: rabicho do conector ate o bocal na octogonal; Remover tira um fio sozinho.
  await rabichoNoBocal(g, tag);
  // Rodada 15: testador de tomada, multimetro no quadro e diagnostico do neutro tirado (detector no bocal).
  await medicaoNoLivre(g, tag, q);
  // Rodada 16: tomada dupla (modulo combinado) ligada no Q2: as duas tomadas com 220 V (a de baixo por rabichos).
  const td = await sim(() => {
    const s = window.sim;
    const n = s.estado().instalacao.pontos.length;
    for (const [x, z] of [[150, 250], [100, 250], [60, 250]]) { s.colocar('tomada-dupla', x, 40, z); if (s.estado().instalacao.pontos.length > n) break; }
    const p = s.estado().instalacao.pontos.at(-1);
    if (s.estado().instalacao.pontos.length === n) return { erro: 'sem lugar' };
    const cx = `cx-${p.id}`;
    s.conduite('QD', [], cx);
    const f = s.fio(2.5, 'preto', 'quadro', cx), nn = s.fio(2.5, 'azul-claro', 'quadro', cx);
    s.ligarPonta(`${f}@quadro`, 'dj:Q2:out'); s.ligarPonta(`${nn}@quadro`, 'barra-neutro-B1:5');
    s.ligarPonta(`${f}@${cx}`, `mod:${cx}:F1`); s.ligarPonta(`${nn}@${cx}`, `mod:${cx}:N1`);
    s.rabicho(2.5, 'preto', cx, `mod:${cx}:F1`, `mod:${cx}:F2`); s.rabicho(2.5, 'azul-claro', cx, `mod:${cx}:N1`, `mod:${cx}:N2`);
    const t = s.energia().tomadas[p.id];
    return { tipo: p.tipo, modulo: s.estado().montagem.caixas[cx].modulo.tipo, v1: Math.round(t?.tensaoV ?? 0), v2: Math.round(t?.tensao2V ?? 0) };
  });
  ok(td.modulo === 'tomada-dupla' && td.v1 === 220 && td.v2 === 220, `${tag}: tomada dupla com as duas tomadas energizadas (${JSON.stringify(td)})`);
  // Rodada 18: caderno do eletricista (H no disjuntor, C abre, calculadora, importar do quadro, Esc fecha).
  const linhasCaderno = await trechoCaderno(g, tag);
  // Save: recarregar volta igual (com o quadro do jogador).
  await sim(() => window.sim.salvarAgora());
  const antes = await sim(() => JSON.stringify([window.sim.estado().livre.fios, window.sim.estado().livre.quadro]));
  await page.reload();
  await g.esperarSim();
  ok(await sim(() => document.querySelector('#botao-livre')?.textContent.includes('Continuar')), `${tag}: tela inicial oferece continuar o Livre`);
  await g.botao('#botao-livre');
  await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
  ok((await sim(() => JSON.stringify([window.sim.estado().livre.fios, window.sim.estado().livre.quadro]))) === antes, `${tag}: o save do Livre volta igual`);
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag}: depois de recarregar a lâmpada continua acesa`);
  ok((await sim(() => window.sim.etiqueta({ tipo: 'fio', id: 'F4@cx-interruptor-1' }))) === 'FAS', `${tag}: a etiqueta FAS volta com o save`);
  ok((await sim(() => window.sim.caderno.dados().linhas.length)) === linhasCaderno, `${tag}: o caderno volta com o save (${linhasCaderno} linhas)`);
  await trecho127(g, tag);
}

/** Rodada 18: H no disjuntor (curva e IB <= In <= Iz), C abre o caderno, 2 linhas com 1 marcada, importar, Esc fecha. */
async function trechoCaderno(g, tag) {
  const { page, sim, espera } = g;
  await page.keyboard.press('Digit1'); // Mao
  ok(await g.mirarAcionavel('Q2'), `${tag} caderno: mira no Q2`);
  await page.keyboard.press('KeyH');
  await espera(250);
  const card = await sim(() => window.sim.ajuda.texto());
  ok(/Disjuntor 1P C10/.test(card) && /Curva C:/.test(card) && card.includes('IB ≤ In ≤ Iz') && /Fio mínimo: 1,5 mm²/.test(card), `${tag} caderno: H no disjuntor mostra a curva e IB ≤ In ≤ Iz (${card.replace(/\n/g, ' / ').slice(0, 160)})`);
  if (CAPTURAS18) {
    await page.screenshot({ path: `${CAPTURAS18}/ajuda-disjuntor.png` });
    nota(`captura ${CAPTURAS18}/ajuda-disjuntor.png`);
  }
  await page.keyboard.press('KeyC'); // com o cartao aberto, C abre o caderno na pagina do item
  await espera(250);
  ok((await sim(() => window.sim.caderno.aberto())) && (await sim(() => window.sim.caderno.pagina())) === 'disjuntores' && !(await sim(() => window.sim.ajuda.aberta())), `${tag} caderno: C abre o caderno (na página Disjuntores)`);
  await g.botao('.cad-painel [data-aba="calculadora"]');
  await g.botao('.cad-novo');
  await g.botao('.cad-novo');
  const ids = await sim(() => window.sim.caderno.dados().linhas.map((l) => l.id));
  ok(ids.length === 2, `${tag} caderno: + Circuito criou 2 linhas (${ids.join(',')})`);
  // Linha 2: 5 lampadas (qtd) e fora do total.
  const qtd = `.cad-linha[data-linha="${ids[1]}"] .cad-qtd`;
  await page.fill(qtd, '5');
  await page.dispatchEvent(qtd, 'change');
  await g.botao(`.cad-linha[data-linha="${ids[1]}"] .cad-somar`);
  await espera(150);
  const t = await sim(() => ({ t: window.sim.caderno.total(), txt: document.querySelector('.cad-total [data-total]')?.textContent ?? '' }));
  const w = await sim(() => window.sim.caderno.dados().linhas.map((l) => l.itens.reduce((s, i) => s + i.qtd * i.potenciaW, 0)));
  ok(w[1] === 5 * w[0] && t.t.linhas === 1 && t.t.potenciaW === w[0] && t.txt.includes(`Marcadas: 1 · ${w[0]} W`), `${tag} caderno: só a linha marcada entra no total (${t.txt})`);
  await g.botao('.cad-importar');
  await espera(150);
  const imp = await sim(() => window.sim.caderno.dados().linhas.filter((l) => l.origem).map((l) => `${l.origem.componenteId}:${l.tipo}`));
  ok(imp.includes('Q2:iluminacao') || imp.some((k) => k.startsWith('Q2:')), `${tag} caderno: Importar do quadro criou linhas (${imp.join(', ')})`);
  ok(await sim(() => /Instalado: 1P C10/.test(document.querySelector('.cad-painel .cad-inst')?.textContent ?? '')), `${tag} caderno: a linha importada mostra o disjuntor instalado`);
  if (CAPTURAS18) {
    await page.screenshot({ path: `${CAPTURAS18}/calculadora.png` });
    nota(`captura ${CAPTURAS18}/calculadora.png`);
  }
  const n = await sim(() => window.sim.caderno.dados().linhas.length);
  await page.keyboard.press('Escape');
  await espera(200);
  ok(!(await sim(() => window.sim.caderno.aberto())), `${tag} caderno: Esc fecha`);
  await sim(() => window.sim.forcarMira(true));
  await conferirTelaLimpa(g, `${tag} caderno`);
  return n;
}

/** Rodada 17: troca para 127/220 V pelo menu; lampada bivolt em 127 V; multimetro 127 V (F-N) e 220 V (F1-F2) no quadro. */
async function trecho127(g, tag) {
  const { page, sim, espera } = g;
  await sim(() => window.sim.forcarMira(true)); // o reload do save tirou a mira forcada
  await g.botao('.hud-menu-botao');
  await g.botao('.hud-menu-item[data-menu="fornecimento"]');
  const aviso = await sim(() => document.querySelector('.livre-fornecimento .livre-forn-texto')?.textContent ?? '');
  ok(/reinicia a energia/.test(aviso), `${tag} 127/220: o menu ☰ abre a troca com o aviso de que reinicia a energia`);
  await g.botao('.livre-fornecimento [data-fornecimento="bi127"]');
  ok((await sim(() => window.sim.fornecimento())) === 'bi127', `${tag} 127/220: fornecimento bifásico`);
  // F2 do padrao num disjuntor novo (so para medir F1-F2); liga o geral e o circuito da lampada.
  const r = await sim(() => {
    const s = window.sim;
    let f2 = null;
    for (const sec of [10, 6, 4, 2.5]) {
      f2 = s.fio(sec, 'vermelho', 'padrao', 'quadro');
      if (/^F\d+$/.test(f2)) break;
    }
    if (!/^F\d+$/.test(f2)) return { erro: f2 };
    s.ligarPonta(`${f2}@padrao`, 'mod:padrao:F2');
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    const qF2 = s.estado().montagem.quadro.trilho.at(-1).componente.id;
    s.ligarPonta(`${f2}@quadro`, `dj:${qF2}:in`);
    for (const t of s.estado().montagem.quadro.trilho) if (t.componente.tipo !== 'dps' && s.energia().componentes[t.componente.id] !== 'ligado') s.acionar(t.componente.id);
    if (!s.energia().luzes.includes('luz-1')) s.interruptor('interruptor-1');
    const en = s.energia();
    return { f2, qF2, luzes: en.luzes, comp: en.componentes, tensao: s.energia().entrada.tensaoQuadroV };
  });
  if (!ok(!r.erro, `${tag} 127/220: fio da F2 do padrão ao quadro (${r.erro ?? r.f2} → ${r.qF2})`)) return;
  ok(r.luzes.includes('luz-1'), `${tag} 127/220: a lâmpada bivolt acende em 127 V (${JSON.stringify(r.comp)})`);
  const q = await g.quadro();
  await sim(() => { window.sim.item('ferr:multimetro', 8); window.sim.medicao.modo('V'); });
  await page.keyboard.press('Digit9');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  const abriu = await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 }).then(() => true, () => false);
  await espera(400);
  ok(abriu, `${tag} 127/220: multímetro abre o close do quadro`);
  const medir = async (a, b) => {
    for (const id of [a, b]) {
      const al = (await g.estadoClose()).alvos.find((k) => k.tipo === 'borne' && k.id === id);
      if (al && al.x > 0 && al.y > 0) await g.tocar(al); else await sim((x) => window.sim.montagemClose.medirEm(x), id);
      await espera(150);
    }
    return sim(() => ({ l: window.sim.montagemClose.leitura(), painel: window.sim.medicao.texto() }));
  };
  const v220 = await medir('dj:Q2:out', `dj:${r.qF2}:out`);
  ok(v220.l?.leitura === '220 V', `${tag} 127/220: multímetro entre F1 (saída do Q2) e F2 (saída do ${r.qF2}) = ${v220.l?.leitura}`);
  const v127 = await medir('dj:Q2:out', 'barra-neutro-B1:1');
  ok(v127.l?.leitura === '127 V' && /127 V/.test(v127.painel), `${tag} 127/220: multímetro entre F (saída do Q2) e N (barra) = ${v127.l?.leitura}`);
  if (CAPTURAS17) {
    await espera(300);
    await page.screenshot({ path: `${CAPTURAS17}/multimetro-127v.png` });
    nota(`captura ${CAPTURAS17}/multimetro-127v.png`);
  }
  await g.sairDoClose();
}

/**
 * Rodada 16: no close do quadro (vazio), o jogador prende o barramento de neutro e o de terra (toque no fundo, com a
 * previa fantasma), encaixa um pente de 4 polos nas entradas (Q2 + 3 vagos para os proximos) e liga dois rabichos:
 * preto da saida 1 do geral a entrada do Q2 (alimenta o pente) e azul da saida 2 do geral a barra de neutro.
 */
async function quadroManual(g, tag) {
  const { page, sim, espera } = g;
  const est = () => sim(() => window.sim.estado().montagem.quadro);
  ok((await est()).barramentos?.length === 0, `${tag}: o QDC chega vazio (sem barramentos)`);
  await g.botao('.close-ui [data-categoria="barramento"]');
  for (const [tipo, y, id] of [['neutro', -110, 'B1'], ['terra', -140, 'B2']]) {
    await g.botao(`.close-ui [data-item="barramento-${tipo}-8"]`);
    const p = await sim(({ y }) => window.sim.cena.montagem3d.telaDoQuadro(64, y), { y });
    await page.mouse.move(p.x + 4, p.y + 4);
    await page.mouse.move(p.x, p.y);
    await espera(150);
    const fantasma = await sim(() => !!window.sim.cena.montagem3d.estacao('quadro')?.fantasmaPeca);
    await g.tocar(p);
    const b = (await est()).barramentos.find((k) => k.id === id);
    ok(b?.tipo === tipo && fantasma, `${tag}: barramento ${id} de ${tipo} preso no fundo com prévia fantasma (${JSON.stringify(b)})`);
  }
  await g.botao('.close-ui [data-categoria="pente"]');
  await g.botao('.close-ui [data-item="pente-1-4"]');
  const tr = (await g.estadoClose()).trilho;
  const a = tr.find((k) => k.posicao === 2), z = tr.find((k) => k.posicao === 5);
  await g.tocar({ x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 });
  const pe = (await est()).pentes?.[0];
  ok(pe?.posicao === 2 && pe.polos === 4 && pe.fases === 1, `${tag}: pente monofásico de 4 polos encaixado em cima das entradas (${JSON.stringify(pe)})`);
  await g.rabicho('6', 'preto');
  await g.ligarFio(tag, 'F7@quadro#1', 'dj:Q1:out:1');
  await g.ligarFio(tag, 'F7@quadro#2', 'dj:Q2:in');
  await g.rabicho('6', 'azul-claro');
  await g.ligarFio(tag, 'F8@quadro#1', 'dj:Q1:out:2');
  await g.ligarFio(tag, 'F8@quadro#2', 'barra-neutro-B1:8');
  await sim(() => window.sim.item('fio:1.5:azul-claro', 8));
  await espera(200);
}

/**
 * Rodada 19 (pc): no close do quadro, arrasta o C10 ligado (Q2) para outro lugar do trilho: os fios vao junto e a
 * lampada continua acesa (o pente avisa o polo sem disjuntor). "Organizar trilho" junta tudo de novo a esquerda.
 * Canaleta (Organizar) + "Pentear fios" (captura). Rabicho 2,5 mm² vermelho pelo seletor (e tira de novo).
 */
async function organizarNoQuadro(g, tag, q) {
  const { page, sim, espera } = g;
  const est = () => sim(() => window.sim.estado().montagem.quadro);
  await g.abrirClose(q.pos, q.normal);
  await g.ferramenta('mao');
  const q0 = await est();
  const ligsQ2 = JSON.stringify(q0.ligacoes.filter((l) => l.borne.startsWith('dj:Q2:')));
  const ocupado = new Set(q0.trilho.flatMap((t) => Array.from({ length: t.componente.tipo === 'disjuntor' ? t.componente.polos : t.componente.tipo === 'dps' ? 1 : 2 }, (_, k) => t.posicao + k)));
  const destino = [8, 9, 10, 7, 6].find((p) => !ocupado.has(p));
  const a = await g.alvo('componente', 'Q2');
  const centro = (await g.estadoClose()).trilho.find((k) => k.posicao === destino);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(a.x + ((centro.x - a.x) * i) / 8, a.y + ((centro.y - a.y) * i) / 8);
    await espera(40);
  }
  const destaque = await sim(() => !!window.sim.cena.montagem3d.estacao('quadro')?.destaque?.visible);
  await page.mouse.up();
  await espera(500);
  const q1 = await est();
  const pos = q1.trilho.find((t) => t.componente.id === 'Q2')?.posicao;
  ok(pos === destino && JSON.stringify(q1.ligacoes.filter((l) => l.borne.startsWith('dj:Q2:'))) === ligsQ2 && destaque,
    `${tag} organizar: o C10 ligado mudou de lugar no trilho (${pos}) com destaque verde e as ligações iguais`);
  const msg = await sim(() => document.querySelector('.close-ui .cl-mensagem')?.textContent ?? '');
  ok(/Pente P1: o polo 1 ficou sem disjuntor/.test(msg), `${tag} organizar: aviso do pente sem encaixe (${msg.slice(0, 90)})`);
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag} organizar: a lâmpada continua acesa depois de mover o disjuntor`);
  await g.botao('.close-ui [data-acao="organizar-trilho"]');
  const q2 = await est();
  ok(q2.trilho.find((t) => t.componente.id === 'Q2')?.posicao === 2 && q2.pentes[0].posicao === 2 && JSON.stringify(q2.ligacoes) === JSON.stringify(q1.ligacoes),
    `${tag} organizar: "Organizar trilho" junta o C10 de novo ao lado do geral, com o pente e os fios`);
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag} organizar: a lâmpada acesa depois de organizar o trilho`);
  ok(!(await sim(() => !!document.querySelector('.close-ui [data-acao="organizar-trilho"]'))), `${tag} organizar: sem buraco, o botão "Organizar trilho" some`);
  // Canaleta (Organizar) e Pentear.
  ok((await sim(() => window.sim.inspecao().some((i) => /organize os fios/.test(i.texto)))), `${tag} organizar: a Inspeção dá a dica "organize os fios" (só boa prática)`);
  await g.botao('.close-ui [data-categoria="organizar"]');
  await g.botao('.close-ui [data-item="canaleta"]');
  await g.botao('.close-ui [data-acao="pentear"]');
  const q3 = await est();
  const extras = await sim(() => { const e = window.sim.cena.montagem3d.estacao('quadro'); let c = 0, ab = 0; e.raiz.traverse((o) => { if (o.name === 'canaleta') c++; }); return { canaletas: c, extras: e.extras.length }; });
  ok(q3.canaleta && q3.penteado && extras.canaletas === 3, `${tag} organizar: canaleta instalada e fios penteados (${JSON.stringify(extras)})`);
  ok(!(await sim(() => window.sim.inspecao().some((i) => /organize os fios|Pentear fios/.test(i.texto)))), `${tag} organizar: com canaleta e penteado a dica some`);
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag} organizar: penteado, a lâmpada continua acesa`);
  await sim(() => window.sim.close.orbitar(0, 0, 0.42));
  await espera(700);
  await foto19(page, 'quadro-organizado-canaleta-pc');
  // Rabicho 2,5 mm² vermelho pelo seletor.
  await g.rabicho('2.5', 'vermelho');
  const rab = await sim(() => window.sim.estado().livre.fios.at(-1));
  ok(rab?.rabicho && rab.secaoMm2 === 2.5 && rab.cor === 'vermelho' && rab.de === 'quadro', `${tag} organizar: rabicho 2,5 mm² vermelho criado pelo seletor (${JSON.stringify(rab)})`);
  await g.botao('.close-ui [data-acao="remover-rabicho"]');
  ok(!(await sim((id) => window.sim.estado().livre.fios.some((f) => f.id === id), rab?.id)), `${tag} organizar: "Tirar rabicho" tira o vermelho de novo`);
  await g.sairDoClose();
}

/** Rodada 12: conector 3 vias (Material + mira) numa octogonal de passagem, ligado no close, derivando para 2 lampadas. */
async function emendaNaOctogonal(g, tag, q) {
  const { page, sim, espera } = g;
  const O = { pos: { x: 60, y: 270, z: 200 }, normal: { x: 0, y: -1, z: 0 } };
  const ids = await sim(() => {
    const s = window.sim;
    const novo = (chave, x, z) => { s.colocar(chave, x, 270, z); return 'cx-' + s.estado().instalacao.pontos.at(-1).id; };
    const cxO = novo('caixa-octogonal', 60, 200), cxA = novo('luz-teto', 40, 60), cxB = novo('luz-teto', 160, 60);
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    const qn = s.estado().montagem.quadro.trilho.at(-1).componente.id;
    s.conduite('QD', [], cxO); s.conduite(cxO, [], cxA); s.conduite(cxO, [], cxB);
    const f = { F: s.fio(1.5, 'preto', 'quadro', cxO), N: s.fio(1.5, 'azul-claro', 'quadro', cxO), FA: s.fio(1.5, 'preto', cxO, cxA), NA: s.fio(1.5, 'azul-claro', cxO, cxA), FB: s.fio(1.5, 'preto', cxO, cxB), NB: s.fio(1.5, 'azul-claro', cxO, cxB) };
    s.ligarPonta(`${f.F}@quadro`, `dj:${qn}:out`); s.ligarPonta(`${f.N}@quadro`, 'barra-neutro-B1:3');
    s.ligarPonta(`${f.FA}@${cxA}`, `mod:${cxA}:F`); s.ligarPonta(`${f.NA}@${cxA}`, `mod:${cxA}:N`);
    s.ligarPonta(`${f.FB}@${cxB}`, `mod:${cxB}:F`); s.ligarPonta(`${f.NB}@${cxB}`, `mod:${cxB}:N`);
    s.acionar(qn);
    return { cxO, cxA, cxB, qn, f };
  });
  const { cxO, f } = ids;
  ok(!(await sim(() => window.sim.energia().luzes)).some((l) => `cx-${l}` === ids.cxA || `cx-${l}` === ids.cxB), `${tag} emenda: sem emenda na octogonal as duas lâmpadas ficam apagadas`);
  // Material: conector 3 vias na barra, mira na octogonal: a dica diz que a emenda vai dentro da caixa; clicar solta e abre o close.
  await sim(() => window.sim.item('emenda:conector:3', 8));
  await page.keyboard.press('Digit9');
  await g.olharPara(q.pos, q.normal, 70);
  const fora = await sim(() => window.sim.dica());
  ok(/abre o quadro para prender o conector/.test(fora), `${tag} emenda: mirando o quadro, o conector abre o quadro (rodada 32) (${fora})`);
  await g.olharPara(O.pos, O.normal);
  const dentro = await sim(() => window.sim.dica());
  ok(/dentro da caixa/.test(dentro), `${tag} emenda: mirando a octogonal, solta o conector dentro da caixa (${dentro})`);
  await g.clicar();
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(400);
  ok((await g.montagem()).caixas[cxO]?.emendas?.[0]?.vias === 3, `${tag} emenda: conector 3 vias na octogonal, close aberto`);
  // Segundo conector pelo inventario do close (neutro).
  await g.botao('.close-ui [data-item="emenda:conector:3"]');
  ok((await g.montagem()).caixas[cxO].emendas.length === 2, `${tag} emenda: segundo conector pela barra do close`);
  // Fase do quadro na via 1 pelo close de verdade: pega, descasca ~11 mm, leva na via, toca na alavanca (clique).
  const ponta = `${f.F}@${cxO}`, via = `em:${cxO}:EM1:1`;
  await g.ferramenta('mao');
  await g.tocar(await g.alvo('ponta', ponta));
  await g.ferramenta('desencapador');
  await g.decaparAte(await g.alvo('ponta', ponta));
  const dec = (await g.montagem()).caixas[cxO].decapados[ponta];
  ok(dec >= 9 && dec <= 13, `${tag} emenda: ponta descascada ${dec} mm`);
  await g.ferramenta('mao');
  await g.tocar(await g.alvo('borne', via));
  await g.tocar(await g.alvo('alavanca', via));
  const l1 = (await g.montagem()).caixas[cxO].ligacoes.find((k) => k.fio === ponta);
  ok(l1?.borne === via && l1.apertado, `${tag} emenda: fase na via 1 com a alavanca fechada (${JSON.stringify(l1)})`);
  // O resto pelas mesmas funcoes (sim): fase para A e B no EM1, neutros no EM2.
  await sim(({ cxO, f }) => {
    const s = window.sim;
    s.ligarPonta(`${f.FA}@${cxO}`, `em:${cxO}:EM1:2`); s.ligarPonta(`${f.FB}@${cxO}`, `em:${cxO}:EM1:3`);
    s.ligarPonta(`${f.N}@${cxO}`, `em:${cxO}:EM2:1`); s.ligarPonta(`${f.NA}@${cxO}`, `em:${cxO}:EM2:2`); s.ligarPonta(`${f.NB}@${cxO}`, `em:${cxO}:EM2:3`);
  }, { cxO, f });
  await sim(({ cxO }) => window.sim.etiquetar({ tipo: 'emenda', id: `${cxO}/EM1` }, 'FAS'), { cxO });
  await espera(400);
  const a = (await g.estadoClose()).alvos.find((k) => k.tipo === 'emenda' && k.id === `${cxO}/EM1`);
  if (a) { await page.mouse.move(a.x - 3, a.y - 3); await page.mouse.move(a.x, a.y); await espera(250); }
  const dicaClose = (await g.estadoClose()).dica ?? '';
  ok(/Conector 3 vias · FAS \+ 3 fios/.test(dicaClose), `${tag} emenda: no close, o mouse no conector mostra "${dicaClose}"`);
  if (CAPTURAS12) {
    await espera(400);
    await page.screenshot({ path: `${CAPTURAS12}/conector-no-close.png` });
    nota(`captura ${CAPTURAS12}/conector-no-close.png`);
  }
  // Rodada 21: com 2 conectores a caixa abre puxada (bancada); o eletricista empurra as emendas de volta.
  await g.acao('guardar-caixa');
  await g.sairDoClose();
  const luzes = await sim(() => window.sim.energia().luzes);
  ok([ids.cxA, ids.cxB].every((cx) => luzes.includes(cx.slice(3))), `${tag} emenda: com os conectores, as duas lâmpadas acendem (${luzes.join(', ')})`);
  // Mira no conector (de baixo): "Conector 3 vias · FAS + 3 fios".
  const pc = await sim(({ cxO }) => {
    const p = window.sim.cena.montagem3d.estacao(cxO)?.emendas?.get('EM1')?.peca;
    if (!p) return null;
    p.updateMatrixWorld(true);
    const v = p.localToWorld(p.position.clone().set(0, 0, 0.004));
    return { x: v.x * 100, y: v.y * 100, z: v.z * 100 };
  }, { cxO });
  let dicaMira = '';
  if (pc) {
    await page.keyboard.press('Digit1');
    for (const d of [30, 45, 20]) {
      await g.olharPara(pc, O.normal, d);
      dicaMira = await sim(() => window.sim.dica());
      if (/Conector/.test(dicaMira)) break;
    }
  }
  ok(/Conector 3 vias · FAS \+ 3 fios/.test(dicaMira), `${tag} emenda: mirando o conector, a dica mostra "${dicaMira}"`);
  const insp = await sim(() => window.sim.inspecao().filter((i) => /conector|emenda|caixa cheia/i.test(i.texto)).map((i) => i.texto));
  ok(!insp.length, `${tag} emenda: inspeção sem problema de emenda (${insp.join(' | ')})`);
}

/** Rodada 13: conectores 5 e 3 vias numa octogonal com bocal; rabichos (botao do close) ate o bocal; Remover um fio. */
async function rabichoNoBocal(g, tag) {
  const { page, sim, espera } = g;
  const L = { pos: { x: 150, y: 270, z: 220 }, normal: { x: 0, y: -1, z: 0 } };
  const ids = await sim(() => {
    const s = window.sim;
    s.colocar('luz-teto', 150, 270, 220);
    const cxL = 'cx-' + s.estado().instalacao.pontos.at(-1).id;
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    const qn = s.estado().montagem.quadro.trilho.at(-1).componente.id;
    s.conduite('QD', [], cxL);
    const f = { F: s.fio(1.5, 'preto', 'quadro', cxL), N: s.fio(1.5, 'azul-claro', 'quadro', cxL) };
    s.ligarPonta(`${f.F}@quadro`, `dj:${qn}:out`); s.ligarPonta(`${f.N}@quadro`, 'barra-neutro-B1:4');
    s.acionar(qn);
    return { cxL, qn, f };
  });
  const { cxL, f } = ids;
  // Conector 5 vias pela mira (abre o close), conector 3 vias pela barra do close.
  await sim(() => window.sim.item('emenda:conector:5', 8));
  await page.keyboard.press('Digit9');
  await g.olharPara(L.pos, L.normal);
  await g.clicar();
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(400);
  // O bocal vem parafusado: solta o modulo para mexer nos fios (como nas emendas da rodada 12).
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.botao('.close-ui [data-item="emenda:conector:3"]');
  ok((await g.montagem()).caixas[cxL]?.emendas?.map((e) => e.vias).join() === '5,3', `${tag} rabicho: conectores 5 e 3 vias na octogonal da luz`);
  await sim(({ cxL, f }) => { window.sim.ligarPonta(`${f.F}@${cxL}`, `em:${cxL}:EM1:1`); window.sim.ligarPonta(`${f.N}@${cxL}`, `em:${cxL}:EM2:1`); }, { cxL, f });
  // Rabicho da fase: 1,5 mm2 preto, 20 cm. Rabicho do neutro: 1,5 azul-claro (rodada 19: escolhidos no seletor).
  await g.rabicho('1.5', 'preto');
  await g.rabicho('1.5', 'azul-claro');
  const rab = await sim((cx) => window.sim.estado().livre.fios.filter((k) => k.rabicho && k.de === cx), cxL); // rodada 16: o quadro tem os rabichos dele
  ok(rab.length === 2 && rab.every((k) => k.de === cxL && k.ate === cxL && k.comprimentoCm === 20) && rab[0].cor === 'preto' && rab[1].cor === 'azul-claro',
    `${tag} rabicho: dois rabichos de 20 cm na mesma caixa (${rab.map((k) => `${k.id} ${k.cor}`).join(', ')})`);
  const [rF, rN] = rab.map((k) => k.id);
  await sim(({ cxL, rF, rN }) => {
    const s = window.sim;
    s.ligarPonta(`${rF}@${cxL}#1`, `em:${cxL}:EM1:2`); s.ligarPonta(`${rF}@${cxL}#2`, `mod:${cxL}:F`);
    s.ligarPonta(`${rN}@${cxL}#1`, `em:${cxL}:EM2:2`); s.ligarPonta(`${rN}@${cxL}#2`, `mod:${cxL}:N`);
  }, { cxL, rF, rN });
  // Disjuntor desligado so para a captura (a lampada acesa ofusca o close); a Mao mostra a dica no mouse.
  await sim((q) => window.sim.acionar(q), ids.qn);
  await g.ferramenta('mao');
  await espera(400);
  const alvos = (await g.estadoClose()).alvos.filter((k) => (k.tipo === 'fio' || k.tipo === 'ponta') && k.id.startsWith(`${rF}@`));
  const a = alvos.find((k) => k.id.endsWith('#2')) ?? alvos[0];
  if (a) { await page.mouse.move(a.x - 3, a.y - 3); await page.mouse.move(a.x, a.y); await espera(250); }
  const dicaClose = (await g.estadoClose()).dica ?? '';
  ok(/Rabicho 1,5 mm² preto · 20 cm/.test(dicaClose), `${tag} rabicho: no close, o mouse na ponta mostra "${dicaClose}"`);
  if (CAPTURAS13) {
    await espera(400);
    await page.screenshot({ path: `${CAPTURAS13}/rabicho-no-close.png` });
    nota(`captura ${CAPTURAS13}/rabicho-no-close.png`);
  }
  await g.sairDoClose();
  await sim((q) => window.sim.acionar(q), ids.qn);
  ok((await sim(() => window.sim.energia().luzes)).includes(cxL.slice(3)), `${tag} rabicho: conector 5 vias → rabicho → bocal, a lâmpada acende`);
  // Remover: mirando a ponta de um fio, tira o fio inteiro (Ctrl+Z volta).
  const extra = await sim(({ cxL }) => { const id = window.sim.fio(2.5, 'preto', 'quadro', cxL); window.sim.etiquetar({ tipo: 'fio', id }, 'TESTE'); return id; }, { cxL });
  await sim(() => window.sim.item('ferr:remover', 8));
  await page.keyboard.press('Digit9');
  const mirou = await g.mirarPonta(`${extra}@${cxL}`, L.normal);
  const dicaRem = await sim(() => window.sim.dica());
  ok(mirou && /^Remover: Fio 2,5 mm² preto · TESTE/.test(dicaRem), `${tag} remover fio: a dica mostra "${dicaRem}"`);
  await g.clicar();
  const tem = () => sim((id) => window.sim.estado().livre.fios.some((k) => k.id === id), extra);
  ok(!(await tem()) && (await sim((id) => window.sim.etiqueta({ tipo: 'fio', id }), extra)) === '', `${tag} remover fio: o fio ${extra} saiu inteiro (com a etiqueta)`);
  await page.keyboard.press('Control+z');
  ok(await tem(), `${tag} remover fio: Ctrl+Z devolve o fio`);
  await sim((id) => window.sim.removerFio(id), extra);
  ok((await sim(() => window.sim.energia().luzes)).includes(cxL.slice(3)), `${tag} rabicho: a lâmpada continua acesa`);
  // Rodada 24: Remover tira so o item apontado. Bocal na mira: sai o bocal; caixa, conduites, fios e emendas ficam.
  const conta = () => sim((cx) => { const e = window.sim.estado(); const c = e.montagem.caixas[cx]; return { modulo: !!c?.modulo, emendas: c?.emendas?.length ?? 0, fios: e.livre.fios.length, conduites: e.instalacao.eletrodutos.length, caixa: e.instalacao.caixas.some((k) => k.id === cx) }; }, cxL);
  const c0 = await conta();
  const mira = async () => { await g.olharPara(L.pos, L.normal, 90); return sim(() => window.sim.dica()); };
  const dMod = await mira();
  await g.clicar();
  const c1 = await conta();
  ok(c0.modulo && !c1.modulo && c1.caixa && c1.fios === c0.fios && c1.conduites === c0.conduites && c1.emendas === c0.emendas, `${tag} remover: "${dMod}" tira só a peça (${JSON.stringify(c1)})`);
  // Apontando o conduite com fio dentro (pelo estado: so o plano e a confirmacao): o 1o clique avisa e nao tira nada.
  const el = await sim((cx) => { const k = window.sim.estado().instalacao.eletrodutos.find((x) => x.de === cx || x.ate === cx); return { id: k.id, caminho: k.caminho }; }, cxL);
  const naParede = el.caminho.map((p, i) => [p, el.caminho[i + 1]]).find(([p, q]) => q && Math.abs(p.y - q.y) > 40 && p.normal);
  if (naParede) {
    const [p, q] = naParede;
    await g.olharPara({ x: (p.x + q.x) / 2, y: 170, z: (p.z + q.z) / 2 }, p.normal, 90);
    const alvoEl = await sim(() => window.sim.alvo());
    if (alvoEl?.tipo === 'eletroduto') {
      const antes = await conta();
      await g.clicar();
      ok(JSON.stringify(await conta()) === JSON.stringify(antes) && /sai junto com .*de novo para tirar tudo/.test(await sim(() => document.querySelector('.livre-dica')?.textContent ?? '')), `${tag} remover: conduíte com fio pede confirmação`);
      await g.clicar();
      ok((await conta()).conduites === antes.conduites - 1, `${tag} remover: o 2º clique tira o conduíte e os fios dele`);
      await page.keyboard.press('Control+z');
    } else nota(`remover: conduíte fora da mira (${JSON.stringify(alvoEl?.tipo)}); confirmação coberta em testes/remover.test.js`);
  }
  await page.keyboard.press('Control+z');
  ok((await conta()).modulo, `${tag} remover: Ctrl+Z devolve a peça`);
  ok((await sim(() => window.sim.energia().luzes)).includes(cxL.slice(3)), `${tag} remover: e a lâmpada volta a acender`);
}

/** Rodada 15: testador (correta / sem neutro), multimetro V~ e continuidade no close do quadro, detector no bocal. */
async function medicaoNoLivre(g, tag, q) {
  const { page, sim, espera } = g;
  const NZ = { x: 0, y: 0, z: -1 };
  const NL = { x: 0, y: -1, z: 0 };
  const ids = await sim(() => {
    const s = window.sim;
    const n0 = s.estado().instalacao.pontos.length;
    const tentar = (chave, lista) => {
      for (const [x, y, z] of lista) {
        const n = s.estado().instalacao.pontos.length;
        s.colocar(chave, x, y, z);
        if (s.estado().instalacao.pontos.length > n) return { id: s.estado().instalacao.pontos.at(-1).id, pos: { x, y, z } };
      }
      return null;
    };
    const T = tentar('tomada-10', [[215, 30, 250], [140, 30, 250], [120, 30, 250], [60, 30, 250]]);
    const L = tentar('luz-teto', [[60, 270, 60], [200, 270, 60], [60, 270, 200], [100, 270, 60]]);
    if (!T || !L) return { erro: `sem lugar (${n0}) T=${!!T} L=${!!L}` };
    const cxT = 'cx-' + T.id, cxL = 'cx-' + L.id;
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 16 });
    const qn = s.estado().montagem.quadro.trilho.at(-1).componente.id;
    s.conduite('QD', [], cxT);
    s.conduite('QD', [], cxL);
    const f = { TF: s.fio(2.5, 'preto', 'quadro', cxT), TN: s.fio(2.5, 'azul-claro', 'quadro', cxT), TT: s.fio(2.5, 'verde-amarelo', 'quadro', cxT),
      LF: s.fio(1.5, 'preto', 'quadro', cxL), LN: s.fio(1.5, 'azul-claro', 'quadro', cxL) };
    s.ligarPonta(`${f.TF}@quadro`, `dj:${qn}:out`); s.ligarPonta(`${f.LF}@quadro`, `dj:${qn}:out`);
    s.ligarPonta(`${f.TN}@quadro`, 'barra-neutro-B1:6'); s.ligarPonta(`${f.LN}@quadro`, 'barra-neutro-B1:7'); s.ligarPonta(`${f.TT}@quadro`, 'barra-terra-B2:6');
    s.ligarPonta(`${f.TF}@${cxT}`, `mod:${cxT}:F`); s.ligarPonta(`${f.TN}@${cxT}`, `mod:${cxT}:N`); s.ligarPonta(`${f.TT}@${cxT}`, `mod:${cxT}:PE`);
    s.ligarPonta(`${f.LF}@${cxL}`, `mod:${cxL}:F`); s.ligarPonta(`${f.LN}@${cxL}`, `mod:${cxL}:N`);
    s.acionar(qn);
    return { T, L, cxT, cxL, qn, f };
  });
  if (!ok(!ids.erro, `${tag} medição: tomada e lâmpada novas no circuito ${ids.qn ?? '?'} (${ids.erro ?? `${ids.cxT}, ${ids.cxL}`})`)) return;
  const { T, L, cxL, qn, f } = ids;
  ok((await sim(() => window.sim.energia().luzes)).includes(L.id), `${tag} medição: a lâmpada nova acende`);
  // Testador de tomada (posicao 9) mirando a tomada: "correta".
  await sim(() => window.sim.item('ferr:testador', 8));
  await page.keyboard.press('Digit9');
  await g.olharPara(T.pos, NZ, 60);
  await espera(300);
  const t1 = await sim(() => ({ m: window.sim.medicao.mundo(), painel: window.sim.medicao.texto(), visivel: window.sim.medicao.visivel() }));
  ok(t1.visivel && t1.m?.leitura === 'correta' && /correta/.test(t1.painel), `${tag} medição: testador na tomada mostra "correta" (${t1.m?.leitura}; LEDs ${JSON.stringify(t1.m?.leds)})`);
  // Multimetro V~ no quadro: ponta vermelha na saida do disjuntor, preta no barramento de neutro = 220 V.
  await sim(() => { window.sim.item('ferr:multimetro', 8); window.sim.medicao.modo('V'); });
  await page.keyboard.press('Digit9');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  const abriu = await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 }).then(() => true, () => false);
  await espera(400);
  ok(abriu && (await sim(() => window.sim.montagemClose.estado().onde)) === 'quadro', `${tag} medição: clique com o multímetro no quadro abre o close`);
  const tocarBorne = async (id) => {
    const a = (await g.estadoClose()).alvos.find((k) => k.tipo === 'borne' && k.id === id);
    if (a && a.x > 0 && a.y > 0) await g.tocar(a); else await sim((x) => window.sim.montagemClose.medirEm(x), id);
    await espera(150);
  };
  await tocarBorne(`dj:${qn}:out`);
  await tocarBorne('barra-neutro-B1:6');
  const v = await sim(() => ({ l: window.sim.montagemClose.leitura(), painel: window.sim.medicao.texto() }));
  ok(v.l?.leitura === '220 V' && /220 V/.test(v.painel), `${tag} medição: multímetro V~ entre F (saída do ${qn}) e N (barra) = ${v.l?.leitura}`);
  if (CAPTURAS15) {
    await espera(300);
    await page.screenshot({ path: `${CAPTURAS15}/multimetro-no-quadro.png` });
    nota(`captura ${CAPTURAS15}/multimetro-no-quadro.png`);
  }
  // Continuidade com o disjuntor ligado: aviso para desligar.
  await sim(() => window.sim.medicao.modo('ohm'));
  await tocarBorne(`dj:${qn}:out`);
  await tocarBorne('barra-neutro-B1:6');
  const c = await sim(() => window.sim.montagemClose.leitura());
  ok(c?.alerta && /Desligue o disjuntor/.test(c.sub), `${tag} medição: continuidade com o disjuntor ligado avisa "${c?.sub}"`);
  await sim(() => window.sim.medicao.modo('V'));
  await g.sairDoClose();
  // Neutro tirado: a lampada apaga, o testador acusa "sem neutro" e o detector acusa fase no bocal.
  await sim(({ f }) => { window.sim.removerFio(f.TN); window.sim.removerFio(f.LN); }, { f });
  ok(!(await sim(() => window.sim.energia().luzes)).includes(L.id), `${tag} medição: sem o neutro a lâmpada não acende`);
  await sim(() => window.sim.item('ferr:testador', 8));
  await g.olharPara(T.pos, NZ, 60);
  await espera(300);
  const t2 = await sim(() => window.sim.medicao.mundo());
  ok(t2?.leitura === 'sem neutro', `${tag} medição: testador mostra "${t2?.leitura}" (LEDs ${JSON.stringify(t2?.leds)})`);
  await sim(() => window.sim.item('ferr:detector', 8));
  await g.olharPara(L.pos, NL, 70);
  await espera(300);
  const d = await sim(() => ({ m: window.sim.medicao.mundo(), painel: window.sim.medicao.texto() }));
  ok(d.m?.aceso && d.m.alvo === cxL && /TENSÃO/.test(d.painel), `${tag} medição: detector no bocal acusa fase com a lâmpada apagada (${d.m?.sub}: ${d.m?.leitura})`);
  // Volta como estava (as outras checagens do cenario nao contam com este circuito).
  await sim(({ T, L, qn }) => { const s = window.sim; s.acionar(qn); s.removerPonto(T.id); s.removerPonto(L.id); s.item('ferr:remover', 8); }, { T, L, qn });
}

// ---------------------------------------------------------------- toque (844x390, resumido)
async function cenarioToque(g) {
  const { page, sim, espera } = g;
  const tag = 'toque';
  const W = 844, H = 390;
  await abrirLivre(g);
  ok(await sim(() => window.sim.toque()), `${tag}: modo toque ligado`);
  ok(await sim(() => window.sim.estado().livre.quadro === null && !window.sim.cena.cena3d.getObjectByName('iluminacao-obra')), `${tag}: casa do zero (sem quadro, sem lâmpada de obra)`);
  await conferirTelaLimpa(g, tag, ['toque-camada']);
  // Rodada 19: mundo limpo no celular: joystick, Usar, o botao Material/Barra (item atual) e o ☰ (meta <= 5).
  const ctlMundo = await sim(() => window.sim.controlesVisiveis());
  ok(ctlMundo.length <= 5 && ctlMundo.some((t) => /Usar/.test(t)) && ctlMundo.some((t) => /Joystick/.test(t)), `${tag}: mundo no celular com ${ctlMundo.length} controles fixos (meta ≤ 5; antes 14): ${ctlMundo.join(' | ')}`);
  await foto19(page, 'mundo-celular-limpo');
  const botoes = await sim(({ W, H }) => [...document.querySelectorAll('#hud button')]
    .filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && !b.closest('[hidden]') && r.width > 0; })
    .map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 18), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1 || b.w < 44 || b.h < 44), { W, H });
  ok(!botoes.length, `${tag}: botões dentro da tela e ≥ 44 px (${JSON.stringify(botoes)})`);
  // Lanterna pelo menu ☰.
  await g.botao('.hud-menu-botao');
  await g.botao('[data-menu="lanterna"], .hud-menu [data-id="lanterna"]');
  ok(await sim(() => window.sim.livre3d.info().lanterna), `${tag}: ☰ → Lanterna liga a lanterna`);
  await sim(() => window.sim.lanterna(false));
  // Quadro pela barra (posicao 2) e Usar.
  await g.slot(1);
  await g.olharPara(PAREDE_QD.pos, PAREDE_QD.normal, 90);
  await g.usar();
  ok(await sim(() => !!window.sim.estado().livre.quadro), `${tag}: quadro embutido com o botão Usar`);
  // Interruptor: Material pelo toque (rodada 19: o item atual abre a barra; o Material fica no comeco dela).
  await g.botao('.livre-slot.ativo');
  ok(await sim(() => window.sim.hud.barraAberta), `${tag}: tocar no item atual abre a barra recolhida`);
  await g.botao('.livre-barra .livre-botao-material');
  ok(await sim(() => window.sim.hud.materialAberto), `${tag}: botão Material abre o menu`);
  await g.botao('.livre-material [data-categoria="pontos"]');
  await g.botao('.livre-material [data-item="ponto:interruptor-simples"]');
  await g.olharPara(INT.pos, INT.normal);
  await g.usar();
  ok(await sim(() => window.sim.estado().instalacao.pontos.some((p) => p.id === 'interruptor-1')), `${tag}: interruptor colocado pelo Material + Usar`);
  // O resto por codigo (mesmas funcoes da interface): geral, C10, luz, conduites, fios e pontas.
  await sim(() => {
    const s = window.sim;
    s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    s.colocar('luz-teto', 100, 270, 125);
    s.conduite('PD', [], 'QD', 32);
    s.conduite('QD', [], 'cx-luz-1');
    s.conduite('cx-luz-1', [], 'cx-interruptor-1');
    s.fio(10, 'preto', 'padrao', 'quadro');
    s.fio(10, 'azul-claro', 'padrao', 'quadro');
    s.fio(10, 'verde-amarelo', 'padrao', 'quadro');
    s.fio(1.5, 'preto', 'quadro', 'cx-interruptor-1');
    s.fio(1.5, 'branco', 'cx-interruptor-1', 'cx-luz-1');
    s.fio(1.5, 'azul-claro', 'quadro', 'cx-luz-1');
    s.ligarPonta('F4@quadro', 'dj:Q2:out');
    s.ligarPonta('F4@cx-interruptor-1', 'mod:cx-interruptor-1:L');
    s.ligarPonta('F5@cx-interruptor-1', 'mod:cx-interruptor-1:R');
    s.ligarPonta('F5@cx-luz-1', 'mod:cx-luz-1:F');
    // Rodada 16: quadro manual (barramentos, pente, rabichos) e o padrao ligado a mao.
    s.barramento('neutro', 8, 64, -110); s.barramento('terra', 8, 64, -140); s.pente(1, 4, 2);
    s.rabicho(6, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in'); s.rabicho(6, 'azul-claro', 'quadro', 'dj:Q1:out:2', 'barra-neutro-B1:8');
    s.ligarPonta('F1@padrao', 'mod:padrao:F'); s.ligarPonta('F2@padrao', 'mod:padrao:N'); s.ligarPonta('F3@padrao', 'mod:padrao:PE');
    s.ligarPonta('F6@quadro', 'barra-neutro-B1:1');
    s.ligarPonta('F6@cx-luz-1', 'mod:cx-luz-1:N');
    s.acionar('Q2');
  });
  await espera(400);
  await g.slot(0); // Mao
  ok(await g.mirarAcionavel('Q1'), `${tag}: mira no geral`);
  await g.usar();
  await g.olharPara(INT.pos, INT.normal);
  await g.usar();
  await espera(300);
  const antes = await sim(() => window.sim.energia());
  ok(antes.componentes.Q1 === 'ligado' && !antes.luzes.length, `${tag}: antes do cabo de entrada nada acende (${JSON.stringify(antes.componentes)})`);
  await sim(() => { const s = window.sim; s.ligarPonta('F1@quadro', 'dj:Q1:in:1'); s.ligarPonta('F2@quadro', 'dj:Q1:in:2'); s.ligarPonta('F3@quadro', 'barra-terra-B2:8'); });
  await espera(300);
  const en = await sim(() => window.sim.energia());
  ok(en.luzes.includes('luz-1'), `${tag}: com o cabo de entrada no geral a lâmpada acende (${JSON.stringify(en.componentes)})`);
  // Curto pelo codigo: desarma.
  await sim(() => { window.sim.fio(1.5, 'preto', 'quadro', 'cx-luz-1'); window.sim.ligarPonta('F9@cx-luz-1', 'mod:cx-luz-1:N'); window.sim.ligarPonta('F9@quadro', 'dj:Q2:out'); });
  await espera(300);
  ok((await sim(() => window.sim.energia().componentes.Q2)) === 'desarmado', `${tag}: curto desarma o Q2`);
  await sim(() => { const s = window.sim; if (s.energia().componentes.PADRAO === 'desarmado') s.padrao(); if (s.energia().componentes.Q1 === 'desarmado') s.acionar('Q1'); }); // rodada 23: o geral e o padrao podem cair junto
  // Rodada 11: rota e etiqueta pelo toque (campo grande).
  await g.conferirRota(tag, 'E2');
  await g.conferirRota(tag, 'E3');
  const q = await g.quadro();
  await sim(() => window.sim.item('ferr:etiqueta', 8));
  await g.slot(8);
  ok(await g.mirarPonta('F4@quadro', q.normal), `${tag}: mira na ponta F4 no quadro`);
  await g.usar();
  const grande = await sim(() => window.sim.editorEtiqueta.aberto() && document.querySelector('.etq-editor').classList.contains('grande'));
  ok(grande, `${tag}: Etiqueta + Usar no fio abre o campo grande`);
  await espera(200);
  await page.keyboard.type('fas');
  await g.botao('.etq-editor .etq-botoes .botao:not(.secundario)');
  const etq = await sim(() => [window.sim.etiqueta({ tipo: 'fio', id: 'F4@quadro' }), window.sim.etiqueta({ tipo: 'fio', id: 'F4@cx-interruptor-1' })]);
  ok(etq.join(',') === 'FAS,FAS', `${tag}: as duas pontas do F4 com FAS pelo toque (${etq.join(',')})`);
  ok(await g.mirarPonta('F4@quadro', q.normal), `${tag}: mira de novo na ponta (anilha)`);
  const dica = await sim(() => window.sim.dica());
  ok(/FAS/.test(dica), `${tag}: a dica da mira mostra "FAS" (${dica})`);
  await closeNoCelular(g, tag);
}

/**
 * Rodada 19 (toque 844x390): close do quadro com no maximo 8 controles sem abrir o "Mais" (coluna fina de ferramentas,
 * principal + Mais), rabicho pelo seletor, a lupa aparecendo ao arrastar a ponta perto dos furos, toque duplo, pinca e
 * arraste com dois dedos.
 */
async function closeNoCelular(g, tag) {
  const { page, sim, espera, cdp } = g;
  await sim(() => window.sim.montagemClose.entrar('quadro'));
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(600);
  const ctl = await sim(() => window.sim.controlesVisiveis());
  ok(ctl.length <= 8 && ctl.includes('Mais'), `${tag} close: ${ctl.length} controles sem abrir o "Mais" (meta ≤ 8; antes 22): ${ctl.join(' | ')}`);
  const pequenos = await sim(() => [...document.querySelectorAll('.close-ui button')].filter((b) => { const r = b.getBoundingClientRect(); return !b.closest('[hidden]') && r.width > 0 && (r.width < 44 || r.height < 44); }).map((b) => b.textContent.trim().slice(0, 12)));
  ok(!pequenos.length, `${tag} close: botões do close com 44 px ou mais (${pequenos.join(', ')})`);
  await g.rabicho('2.5', 'vermelho');
  const rab = await sim(() => window.sim.estado().livre.fios.at(-1));
  ok(rab?.rabicho && rab.secaoMm2 === 2.5 && rab.cor === 'vermelho', `${tag} close: rabicho 2,5 mm² vermelho pelo seletor (botões de 44 px)`);
  await g.ferramenta('mao');
  // Arrasta a ponta ate um furo livre da barra de neutro: perto dos furos a lupa aparece acima do dedo.
  const ponta = await g.alvo('ponta', `${rab.id}@quadro#1`);
  const furo = await g.alvo('borne', 'barra-neutro-B1:6');
  const t0 = Date.now() / 1000;
  const toque = (type, p, dt) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: t0 + dt, touchPoints: p ? [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] : [] });
  await toque('touchStart', ponta, 0);
  let lupa = null;
  const N = 14;
  for (let i = 1; i <= N; i++) {
    const p = { x: ponta.x + ((furo.x - ponta.x) * i) / N, y: ponta.y + ((furo.y - ponta.y) * i) / N };
    await toque('touchMove', p, i * 0.05);
    await espera(60);
    if (i >= N - 1) lupa = (await sim(() => window.sim.montagemClose.lupa())) ?? lupa;
  }
  await espera(150);
  lupa = (await sim(() => window.sim.montagemClose.lupa())) ?? lupa;
  const lupaVisivel = await sim(() => !document.querySelector('.close-ui .cl-lupa')?.hidden);
  ok(!!lupa && lupaVisivel, `${tag} close: a lupa aparece acima do dedo perto dos furos (${JSON.stringify(lupa && { zoom: lupa.zoom, snap: lupa.snap })})`);
  await foto19(page, 'close-celular-lupa');
  await toque('touchEnd', null, N * 0.05 + 0.1);
  await espera(400);
  ok(!(await sim(() => window.sim.montagemClose.lupa())), `${tag} close: a lupa some ao soltar o dedo`);
  const lig = await sim((id) => window.sim.estado().montagem.quadro.ligacoes.find((l) => l.fio === `${id}@quadro#1`), rab.id);
  ok(lig?.borne?.startsWith('barra-neutro-B1:'), `${tag} close: soltou a ponta no furo da barra (${lig?.borne})`);
  // Toque duplo num ponto vazio: aproxima; de novo: volta ao enquadramento.
  const vazio = { x: 844 * 0.62, y: 390 * 0.5 };
  const duplo = async (p) => {
    const t = Date.now() / 1000;
    for (let i = 0; i < 2; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t + i * 0.12, touchPoints: [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + i * 0.12 + 0.04, touchPoints: [] });
      await espera(60);
    }
  };
  // Ponto da tela longe de qualquer alvo do close (em cima de uma peca, o toque age na peca).
  const pontoLivre = async () => {
    const alvos = (await g.estadoClose()).alvos;
    for (const [fx, fy] of [[0.62, 0.5], [0.9, 0.3], [0.88, 0.6], [0.75, 0.25], [0.5, 0.3], [0.3, 0.6]]) {
      const p = { x: 844 * fx, y: 390 * fy };
      const longe = alvos.every((a) => (a.x1 != null ? Math.hypot(Math.max(a.x1 - p.x, 0, p.x - a.x2), Math.max(a.y1 - p.y, 0, p.y - a.y2)) : Math.hypot(a.x - p.x, a.y - p.y)) > 60);
      if (longe) return p;
    }
    return vazio;
  };
  const d0 = (await sim(() => window.sim.close.estado())).distAlvoM;
  await duplo(await pontoLivre());
  await espera(400);
  const d1 = (await sim(() => window.sim.close.estado())).distAlvoM;
  await espera(300);
  await duplo(await pontoLivre());
  await espera(500);
  const d2 = (await sim(() => window.sim.close.estado())).distAlvoM;
  ok(d1 < d0 * 0.8 && Math.abs(d2 - d0) < d0 * 0.1, `${tag} close: toque duplo aproxima no ponto e o segundo volta (${d0.toFixed(2)} → ${d1.toFixed(2)} → ${d2.toFixed(2)} m)`);
  // Pinca (dois dedos abrindo) aproxima; os dois dedos andando arrastam o alvo.
  const dois = (type, a, b, dt) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: Date.now() / 1000 + dt, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: a.x, y: a.y, radiusX: 4, radiusY: 4, force: 1 }, { id: 2, x: b.x, y: b.y, radiusX: 4, radiusY: 4, force: 1 }] });
  const c = { x: 844 * 0.6, y: 390 * 0.5 };
  const p0 = await sim(() => window.sim.close.estado());
  await dois('touchStart', { x: c.x - 40, y: c.y }, { x: c.x + 40, y: c.y }, 0);
  for (let i = 1; i <= 8; i++) {
    await dois('touchMove', { x: c.x - 40 - i * 12 + i * 6, y: c.y + i * 4 }, { x: c.x + 40 + i * 12 + i * 6, y: c.y + i * 4 }, i * 0.04);
    await espera(40);
  }
  await dois('touchEnd', null, null, 0.4);
  await espera(500);
  const p1 = await sim(() => window.sim.close.estado());
  ok(p1.distAlvoM < p0.distAlvoM * 0.85 && Math.hypot(p1.panM.x - p0.panM.x, p1.panM.y - p0.panM.y) > 0.002, `${tag} close: pinça aproxima (${p0.distAlvoM.toFixed(2)} → ${p1.distAlvoM.toFixed(2)} m) e dois dedos arrastam o alvo`);
  await g.sairDoClose();
}

/**
 * Rodada 20: "Casa pequena" no Livre (tela inicial: Banheiro pronto · Casa pequena · Minhas casas; 6 comodos; padrao
 * na fachada) e o zoom do close do quadro: tocar num borne enquadra, pinca (toque) / roda (pc) mantem o ponto sob os
 * dedos/cursor, "Ver tudo" (botao; tecla 0 no pc), furo de barra com >= 44 px no zoom maximo (toque, 844x390), seta na
 * borda para o borne provavel da ponta na mao. Celular: o close continua com <= 8 controles.
 */
async function casaPequenaEZoom(g, tag) {
  const { page, sim, espera, cdp, toque } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => {
    localStorage.clear();
    localStorage.setItem('simulador-eletricista:dicas-vistas', '1');
  });
  await page.reload();
  await g.esperarSim();
  const opcoes = await sim(() => [...document.querySelectorAll('#tela-inicial .inicial-livre .inicial-botoes button')].map((b) => b.textContent.trim()).join(' · '));
  // Rodada 22: o tutorial do banheiro e o primeiro botao do Livre.
  ok(opcoes === 'Tutorial · Banheiro · Banheiro pronto · Casa pequena · Minhas casas', `${tag} r20: Livre oferece "${opcoes}"`);
  await g.botao('#botao-livre-pequena');
  const abriu = await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 }).then(() => true, () => false);
  ok(abriu, `${tag} r20: Livre abriu na Casa pequena`);
  const forn = await page.waitForSelector('.livre-fornecimento:not([hidden]) [data-fornecimento="bi127"]', { timeout: 5000 }).then(() => true, () => false);
  ok(forn, `${tag} r20: casa pequena nova pede o tipo de fornecimento`);
  await g.botao('.livre-fornecimento [data-fornecimento="bi127"]');
  const casa = await sim(() => {
    const s = window.sim;
    const f = s.faseAgora();
    return { id: f.id, comodos: f.comodos.map((c) => `${c.nome} ${c.areaM2}`), area: f.comodos.reduce((t, c) => t + c.areaM2, 0), quadro: s.estado().livre.quadro, pontos: s.estado().instalacao.pontos.length, padrao: s.livre3d.info().padrao, forn: s.fornecimento(), tampos: f.geometria.tampos.length, moveis: (s.cena.cena3d.getObjectByName('moveis')?.children ?? []).filter((m) => m.userData?.tipo && !/escada|saco|balde|ralo/.test(m.userData.tipo)).length };
  });
  const nomes = casa.comodos.map((c) => c.replace(/ [\d.]+$/, '')).sort().join(', ');
  ok(casa.id === 'casa-casa-pequena' && nomes === 'Banheiro, Cozinha, Quarto 1, Quarto 2, Sala, Área de serviço', `${tag} r20: 6 cômodos (${casa.comodos.join(' · ')}; ${casa.area.toFixed(1)} m²)`);
  ok(casa.quadro === null && casa.pontos === 0 && casa.padrao?.estado === 'ligado' && casa.padrao.pos.z > 640 && casa.forn === 'bi127' && casa.tampos === 1, `${tag} r20: do zero (sem quadro nem pontos), padrão na fachada (z ${casa.padrao?.pos.z?.toFixed(0)}), 127/220 V, balcão com tampo`);
  await sim(() => window.sim.forcarMira(true));
  // A casa em 3D: da sala, olhando o balcao, a cozinha e o hall dos quartos.
  await sim(() => window.sim.posicionar(30, 440, -82, -7));
  await espera(toque ? 1500 : 4800); // a mensagem de boas-vindas some
  if (!toque) await foto20(page, 'casa-pequena-3d');
  // Quadro na parede da sala (face do quadro 1) com barramento e um geral; close do quadro.
  const rq = await sim(() => window.sim.quadro(12, 200, 150, 326));
  ok(rq === 'ok', `${tag} r20: quadro embutido na sala (${rq})`);
  await sim(() => {
    const s = window.sim;
    s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.barramento('neutro', 8, 64, -110);
    s.barramento('terra', 8, 64, -140);
    s.rabicho(1.5, 'azul-claro', 'quadro');
  });
  await sim(() => window.sim.montagemClose.entrar('quadro'));
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(700);
  const e0 = await sim(() => window.sim.close.estado());
  if (toque) {
    const ctl = await sim(() => window.sim.controlesVisiveis());
    ok(ctl.length <= 8, `${tag} r20: close com ${ctl.length} controles visíveis (≤ 8; o zoom fica no "Mais")`);
  } else ok(await sim(() => !!document.querySelector('.close-ui .cl-zoom [data-zoom="tudo"]')?.offsetParent), `${tag} r20: botões + − e Ver tudo no canto do close`);
  // Tocar num furo de barra (camera longe) enquadra a regiao dele em ~250 ms.
  await g.ferramenta('mao');
  const furo = await g.alvo('borne', 'barra-neutro-B1:4');
  await g.tocar(furo);
  await espera(250);
  const e1 = await sim(() => window.sim.close.estado());
  const furo1 = await g.alvo('borne', 'barra-neutro-B1:4');
  const meio = await sim(() => { const r = window.sim.cena.renderer.domElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(e1.distAlvoM < e0.distAlvoM * 0.8 && !e1.foco && Math.hypot(furo1.x - meio.x, furo1.y - meio.y) < 40, `${tag} r20: tocar no furo enquadra a região (${e0.distAlvoM.toFixed(3)} → ${e1.distAlvoM.toFixed(3)} m; furo a ${Math.hypot(furo1.x - meio.x, furo1.y - meio.y).toFixed(0)} px do meio)`);
  // Ver tudo volta ao enquadramento geral.
  const verTudo = async () => {
    if (toque) {
      await g.botao('.close-ui [data-acao="mais"]');
      await g.botao('.close-ui .cl-mais [data-zoom="tudo"]');
      await g.botao('.close-ui .cl-mais-fechar');
    } else await page.keyboard.press('Digit0');
    await espera(500);
    return sim(() => window.sim.close.estado());
  };
  const e2 = await verTudo();
  ok(Math.abs(e2.distAlvoM - e0.d0M) < 0.005 && Math.hypot(e2.panM.x, e2.panM.y) < 0.002, `${tag} r20: "Ver tudo"${toque ? ' (no Mais)' : ' (tecla 0)'} volta ao enquadramento (${e2.distAlvoM.toFixed(3)} m, pan ${Math.hypot(e2.panM.x, e2.panM.y).toFixed(4)})`);
  // Zoom no ponto: pinca (toque) ou roda (pc) com o ponto sob os dedos/cursor parado.
  const alvoZ = await g.alvo('borne', 'barra-terra-B2:6');
  const mundo = await sim((p) => window.sim.close.pontoSob(p.x, p.y), alvoZ);
  if (toque) {
    const dois = (type, a, b, dt) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: Date.now() / 1000 + dt, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: a.x, y: a.y, radiusX: 4, radiusY: 4, force: 1 }, { id: 2, x: b.x, y: b.y, radiusX: 4, radiusY: 4, force: 1 }] });
    await dois('touchStart', { x: alvoZ.x - 30, y: alvoZ.y - 20 }, { x: alvoZ.x + 30, y: alvoZ.y + 20 }, 0);
    for (let i = 1; i <= 10; i++) {
      await dois('touchMove', { x: alvoZ.x - 30 - i * 9, y: alvoZ.y - 20 - i * 6 }, { x: alvoZ.x + 30 + i * 9, y: alvoZ.y + 20 + i * 6 }, i * 0.03);
      await espera(35);
    }
    await espera(80);
    await dois('touchEnd', null, null, 0.4);
  } else {
    await page.mouse.move(alvoZ.x, alvoZ.y);
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, -260);
      await espera(60);
    }
  }
  await espera(700);
  const e3 = await sim(() => window.sim.close.estado());
  const agora = await sim((m) => window.sim.close.projetar(m), mundo);
  const desvio = Math.hypot(agora.x - alvoZ.x, agora.y - alvoZ.y);
  ok(e3.distAlvoM < e2.distAlvoM * 0.6 && desvio < 8, `${tag} r20: ${toque ? 'pinça' : 'roda'} aproxima o ponto sob ${toque ? 'os dedos' : 'o cursor'} (${e2.distAlvoM.toFixed(3)} → ${e3.distAlvoM.toFixed(3)} m; o ponto andou ${desvio.toFixed(1)} px)`);
  // Zoom maximo no furo: >= 44 px (meta em 844x390). O furo vai para o meio (foco) e a camera chega o mais perto.
  const furoC = await g.alvo('borne', 'barra-terra-B2:6');
  await sim((p) => window.sim.close.focar(p.x, p.y, { tipo: 'borne', forcar: true }), furoC);
  await espera(450);
  await sim(() => window.sim.close.orbitar(0, 0, 0));
  await espera(800);
  const e4 = await sim(() => window.sim.close.estado());
  // Tamanho na tela pelo passo entre dois furos vizinhos (14 mm entre centros): 8 mm = distancia x 8/14.
  const fa = await g.alvo('borne', 'barra-terra-B2:6'), fb = await g.alvo('borne', 'barra-terra-B2:7');
  const px = (Math.hypot(fb.x - fa.x, fb.y - fa.y) * 8) / 14;
  ok(px >= 44 && e4.distAlvoM >= e4.minM - 1e-6 && e4.distAlvoM - e4.superficieM >= 0.02 - 1e-6, `${tag} r20: zoom máximo: furo de barra (8 mm) com ${px?.toFixed(0)} px (≥ 44) e a câmera ${(100 * (e4.distAlvoM - e4.superficieM)).toFixed(1)} cm à frente da peça`);
  if (toque) await foto20(page, 'close-celular-zoom-furo');
  // Ponta na mao com o destino fora da tela: seta na borda.
  await verTudo();
  const rab = await sim(() => window.sim.estado().livre.fios.at(-1).id);
  await g.tocar(await g.alvo('ponta', `${rab}@quadro#1`));
  const sel = (await g.estadoClose()).selecionado;
  await sim(() => { const e = window.sim.close.estado(); window.sim.close.deslocar(-e.panMaxM, e.panMaxM); window.sim.close.orbitar(0, 0, 0); });
  await espera(900);
  const seta = await sim(() => window.sim.montagemClose.seta());
  const setaVis = await sim(() => !document.querySelector('.close-ui .cl-seta')?.hidden);
  ok(sel === `${rab}@quadro#1` && !!seta && setaVis && /^barra-neutro/.test(seta.borne), `${tag} r20: ponta azul na mão e a barra de neutro fora da tela → seta na borda (${JSON.stringify(seta && { borne: seta.borne, x: Math.round(seta.x), y: Math.round(seta.y), ang: Math.round(seta.anguloGraus) })})`);
  await verTudo();
  ok(!(await sim(() => window.sim.montagemClose.seta())), `${tag} r20: com o borne na tela a seta some`);
  await g.sairDoClose();
  // Mira no mundo: Z (pc) / segurar Usar (toque) estreita o FOV e volta ao soltar.
  const fov0 = await sim(() => window.sim.cena.camera.fov);
  if (toque) {
    const b = await page.waitForSelector('.toque-acao', { state: 'visible', timeout: 3000 }).catch(() => null);
    const r = b && (await b.boundingBox());
    if (r) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2, radiusX: 4, radiusY: 4, force: 1 }] });
      await espera(700);
    }
  } else {
    await page.keyboard.down('KeyZ');
    await espera(600);
  }
  const fov1 = await sim(() => window.sim.cena.camera.fov);
  if (toque) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.keyboard.up('KeyZ');
  await espera(700);
  const fov2 = await sim(() => window.sim.cena.camera.fov);
  ok(fov1 < fov0 * 0.85 && Math.abs(fov2 - fov0) < 0.2, `${tag} r20: ${toque ? 'segurar Usar' : 'segurar Z'} aproxima a mira (FOV ${fov0.toFixed(1)}° → ${fov1.toFixed(1)}° → ${fov2.toFixed(1)}°)`);
}

/**
 * Rodada 21 (pc e toque, depois da rodada 20; SO_R21=1 roda so ela, SEM_R21=1 pula): octogonal de passagem com 3
 * conectores de 5 vias e 10 pontas. Abre puxada (bancada); Guardar e Puxar para fora; vias e pontas com o tamanho
 * minimo; foco num conector (chips dos fios); 2 pontas pelos chips; Guardar na caixa; a lampada acende.
 */
async function bancadaNaOctogonal(g, tag) {
  const { page, sim, espera, toque } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-livre');
  await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
  await g.botao('.livre-fornecimento [data-fornecimento="mono220"]');
  await sim(() => window.sim.forcarMira(true));
  const ids = await sim(({ PQ }) => {
    const s = window.sim;
    s.quadro(12, PQ.x, PQ.y, PQ.z);
    s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    s.barramento('neutro', 8, 64, -110); s.barramento('terra', 8, 64, -140);
    s.conduite('PD', [], 'QD', 32);
    const e = [s.fio(10, 'preto', 'padrao', 'quadro'), s.fio(10, 'azul-claro', 'padrao', 'quadro'), s.fio(10, 'verde-amarelo', 'padrao', 'quadro')];
    s.ligarPonta(`${e[0]}@padrao`, 'mod:padrao:F'); s.ligarPonta(`${e[1]}@padrao`, 'mod:padrao:N'); s.ligarPonta(`${e[2]}@padrao`, 'mod:padrao:PE');
    s.ligarPonta(`${e[0]}@quadro`, 'dj:Q1:in:1'); s.ligarPonta(`${e[1]}@quadro`, 'dj:Q1:in:2'); s.ligarPonta(`${e[2]}@quadro`, 'barra-terra-B2:8');
    s.rabicho(6, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in'); s.rabicho(6, 'azul-claro', 'quadro', 'dj:Q1:out:2', 'barra-neutro-B1:8');
    const novo = (chave, x, z) => { s.colocar(chave, x, 270, z); return 'cx-' + s.estado().instalacao.pontos.at(-1).id; };
    const cxO = novo('caixa-octogonal', 60, 200), cxL = novo('luz-teto', 160, 60);
    s.conduite('QD', [], cxO); s.conduite(cxO, [], cxL);
    const f = { F: s.fio(1.5, 'preto', 'quadro', cxO), N: s.fio(1.5, 'azul-claro', 'quadro', cxO), FL: s.fio(1.5, 'preto', cxO, cxL), NL: s.fio(1.5, 'azul-claro', cxO, cxL) };
    s.ligarPonta(`${f.F}@quadro`, 'dj:Q2:out'); s.ligarPonta(`${f.N}@quadro`, 'barra-neutro-B1:2');
    s.ligarPonta(`${f.FL}@${cxL}`, `mod:${cxL}:F`); s.ligarPonta(`${f.NL}@${cxL}`, `mod:${cxL}:N`);
    for (const c of ['preto', 'vermelho', 'branco']) s.rabicho(1.5, c, cxO); // 6 pontas soltas a mais (10 no total)
    for (let i = 0; i < 3; i++) s.emenda(cxO, 'conector', 5);
    s.acionar('Q1'); s.acionar('Q2');
    return { cxO, cxL, f };
  }, { PQ: PAREDE_QD.pos });
  const { cxO, cxL, f } = ids;
  const pontas0 = await sim((cx) => window.sim.montagem.fios(cx).length, cxO);
  ok(pontas0 === 10, `${tag} r21: octogonal com 3 conectores de 5 vias e ${pontas0} pontas`);
  await sim((cx) => window.sim.montagemClose.entrar(cx), cxO);
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(600);
  const banc = () => sim(() => window.sim.montagemClose.bancada());
  const b0 = await banc();
  ok(b0.ativa && !!b0.layout, `${tag} r21: com 3 emendas a caixa abre puxada para fora (bancada: ${b0.layout?.arranjo}, ${b0.layout?.colunas} colunas)`);
  // Guardar e puxar de novo pelos botoes.
  await g.acao('guardar-caixa');
  await espera(700);
  const b1 = await banc();
  ok(!b1.ativa && !b1.layout && (await g.montagem()).caixas[cxO].bancada === false, `${tag} r21: "Guardar na caixa" leva as emendas para dentro`);
  await g.acao('puxar-caixa');
  await page.waitForFunction(() => !window.sim.close.estado().transicao, null, { timeout: 4000 });
  await espera(700);
  const b2 = await banc();
  ok(b2.ativa && !!b2.layout, `${tag} r21: "Puxar para fora" abre a bancada de novo`);
  // Tamanhos na tela (enquadramento padrao): vias e pontas.
  const medir = async (filtroEm = null) => {
    const al = (await g.estadoClose()).alvos;
    const vias = al.filter((k) => k.tipo === 'borne' && k.id.startsWith(`em:${cxO}:`) && (!filtroEm || k.id.split(':')[2] === filtroEm));
    const pts = al.filter((k) => k.tipo === 'ponta');
    const dmin = (l) => { let d = Infinity; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) d = Math.min(d, Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y)); return d; };
    const vp = page.viewportSize();
    const fora = [...vias, ...pts].filter((k) => k.x < 0 || k.y < 0 || k.x > vp.width || k.y > vp.height).length;
    return { via: dmin(vias), ponta: dmin(pts), nVias: vias.length, nPontas: pts.length, fora };
  };
  const m0 = await medir();
  const minVia = toque ? 44 : 28;
  nota(`${tag} r21: area util ${JSON.stringify(b2.area)}; alturas ${JSON.stringify(b2.alturas)}`);
  ok(m0.nVias === 15 && m0.nPontas === 10 && m0.fora === 0, `${tag} r21: as 15 vias e as 10 pontas na tela (${m0.nVias}, ${m0.nPontas}, ${m0.fora} fora)`);
  ok(m0.via >= minVia && m0.ponta >= 44, `${tag} r21: enquadramento padrão — vias a ${m0.via.toFixed(1)} px (meta ≥ ${minVia}), pontas a ${m0.ponta.toFixed(1)} px (meta ≥ 44)`);
  if (!toque && CAPTURAS21) {
    await espera(2600); // o aviso de baixo some (ele cobre a segunda fileira de pontas)
    await foto21(page, 'bancada-pc');
  }
  // Foco no conector 1: os outros esmaecem e aparecem os chips dos fios.
  await g.ferramenta('mao');
  const pEm = await g.alvo('emenda', `${cxO}/EM1`);
  await g.tocar(pEm);
  await espera(500);
  const b3 = await banc();
  const chips = await sim(() => [...document.querySelectorAll('.close-ui .cl-foco:not([hidden]) [data-chip]')].map((b) => ({ id: b.dataset.chip, t: b.textContent, h: b.getBoundingClientRect().height })));
  ok(b3.foco === 'EM1' && chips.length === 10 && chips.every((c) => c.h >= 44), `${tag} r21: foco no EM1 com ${chips.length} chips de fio (${chips.slice(0, 3).map((c) => c.t).join(' | ')})`);
  const m1 = await medir('EM1');
  ok(m1.via >= (toque ? 44 : 40), `${tag} r21: no foco as vias do EM1 ficam a ${m1.via.toFixed(1)} px`);
  // Chip sem decape: avisa e pega a ponta.
  await g.botao(`.close-ui [data-chip="${f.NL}@${cxO}"]`);
  const e1 = await g.estadoClose();
  const msg1 = await sim(() => document.querySelector('.close-ui .cl-mensagem')?.textContent ?? '');
  ok(e1.selecionado === `${f.NL}@${cxO}` && /Descasque primeiro/.test(msg1), `${tag} r21: chip de ponta sem decape → "${msg1.slice(0, 40)}" e a ponta na mão`);
  // Duas pontas descascadas pelos chips: entram nas vias 1 e 2.
  await sim(({ cxO, f }) => { window.sim.decapar(`${f.F}@${cxO}`, 11); window.sim.decapar(`${f.FL}@${cxO}`, 11); }, { cxO, f });
  await g.botao(`.close-ui [data-chip="${f.F}@${cxO}"]`);
  await g.botao(`.close-ui [data-chip="${f.FL}@${cxO}"]`);
  const ligs = (await g.montagem()).caixas[cxO].ligacoes;
  const via = (n) => `em:${cxO}:EM1:${n}`;
  ok(ligs.find((k) => k.fio === `${f.F}@${cxO}`)?.borne === via(1) && ligs.find((k) => k.fio === `${f.FL}@${cxO}`)?.borne === via(2), `${tag} r21: 2 pontas pelos chips nas vias 1 e 2 do EM1`);
  if (toque) await foto21(page, 'foco-celular');
  // Alavancas (toque de verdade) e neutros por codigo.
  await g.tocar(await g.alvo('alavanca', via(1)));
  await g.tocar(await g.alvo('alavanca', via(2)));
  await sim(({ cxO, f }) => { window.sim.ligarPonta(`${f.N}@${cxO}`, `em:${cxO}:EM2:1`); window.sim.ligarPonta(`${f.NL}@${cxO}`, `em:${cxO}:EM2:2`); }, { cxO, f });
  const ligs2 = (await g.montagem()).caixas[cxO].ligacoes;
  ok([via(1), via(2)].every((v) => ligs2.find((k) => k.borne === v)?.apertado), `${tag} r21: alavancas das vias 1 e 2 fechadas`);
  const insp0 = await sim(() => window.sim.inspecao().filter((i) => /fora da caixa/.test(i.texto)).length);
  ok(insp0 === 1, `${tag} r21: com as emendas fora, a Inspeção avisa "emendas fora da caixa"`);
  // Sai do foco (Voltar do painel) e guarda na caixa: as ligacoes ficam.
  await g.botao('.close-ui [data-foco="voltar"]');
  ok(!(await banc()).foco, `${tag} r21: "Voltar" sai do foco`);
  const antes = JSON.stringify((await g.montagem()).caixas[cxO].ligacoes);
  await g.acao('guardar-caixa');
  await espera(600);
  const depois = JSON.stringify((await g.montagem()).caixas[cxO].ligacoes);
  ok(!(await banc()).ativa && antes === depois, `${tag} r21: "Guardar na caixa" com as ligações iguais`);
  await g.sairDoClose();
  const luzes = await sim(() => window.sim.energia().luzes);
  ok(luzes.includes(cxL.slice(3)), `${tag} r21: a lâmpada acende (${luzes.join(', ')})`);
  const insp1 = await sim(() => window.sim.inspecao().filter((i) => /fora da caixa/.test(i.texto)).length);
  ok(insp1 === 0, `${tag} r21: emendas guardadas → sem o aviso na Inspeção`);
}

/** Rodada 23: menu da tomada (aparelhos). */
async function menuDaTomada(g, tag) {
  const { page, sim, espera, toque } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-livre-pequena');
  await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
  await g.botao('.livre-fornecimento [data-fornecimento="bi127"]');
  await sim(() => window.sim.forcarMira(true));
  const { p10, pD } = await sim(() => {
    const s = window.sim;
    s.quadro(12, 200, 150, 326);
    s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 });
    s.barramento('neutro', 8, 64, -110); s.barramento('terra', 8, 64, -140);
    s.conduite('PD', [], 'QD', 32);
    const e = ['preto', 'vermelho', 'azul-claro', 'verde-amarelo'].map((c) => s.fio(10, c, 'padrao', 'quadro'));
    ['F', 'F2', 'N', 'PE'].forEach((b, i) => s.ligarPonta(`${e[i]}@padrao`, `mod:padrao:${b}`));
    ['dj:Q1:in:1', 'dj:Q1:in:2', 'barra-neutro-B1:8', 'barra-terra-B2:8'].forEach((b, i) => s.ligarPonta(`${e[i]}@quadro`, b));
    s.rabicho(6, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in');
    let via = 1;
    const nova = (chave, z, sufixos) => {
      s.colocar(chave, 7.5, 60, z);
      const id = s.estado().instalacao.pontos.at(-1).id, cx = `cx-${id}`;
      s.conduite('QD', [], cx);
      const f = s.fio(2.5, 'preto', 'quadro', cx), k = s.fio(2.5, 'azul-claro', 'quadro', cx);
      s.ligarPonta(`${f}@quadro`, 'dj:Q2:out'); s.ligarPonta(`${k}@quadro`, `barra-neutro-B1:${via++}`);
      s.ligarPonta(`${f}@${cx}`, `mod:${cx}:F${sufixos[0]}`); s.ligarPonta(`${k}@${cx}`, `mod:${cx}:N${sufixos[0]}`);
      // Dupla: rabichos da tomada de cima para a de baixo (no maximo 2 fios por borne).
      if (sufixos[1]) for (const [b, cor] of [['F', 'preto'], ['N', 'azul-claro']]) s.rabicho(2.5, cor, cx, `mod:${cx}:${b}1`, `mod:${cx}:${b}2`);
      return id;
    };
    const r = { p10: nova('tomada-10', 415, ['']), pD: nova('tomada-dupla', 540, ['1', '2']) };
    s.acionar('Q1'); s.acionar('Q2');
    s.item('ferr:mao', 0); s.ferramenta(1);
    return r;
  });
  const NX = { x: 1, y: 0, z: 0 };
  const aberto = () => sim(() => window.sim.aparelhos.aberto());
  const itens = (id) => sim((i) => window.sim.energia().tomadas[i].itens, id);
  const mirar = (z, y = 60) => g.olharPara({ x: 7.5, y, z }, NX, 75);
  await mirar(415);
  const dica = await sim(() => window.sim.dica());
  ok(/Tomada 127 V · 127 V ✓ — .*escolhe um aparelho/.test(dica), `${tag} r23: dica da tomada vazia ("${dica}")`);
  await g.usar();
  const n = await sim(() => document.querySelectorAll('.apar-menu [data-aparelho]').length);
  ok((await aberto()) && n >= 27, `${tag} r23: Mão na tomada abre o menu com ${n} opções`);
  if (toque) {
    const baixos = await sim(() => [...document.querySelectorAll('.apar-menu button, .apar-menu input')].map((b) => [b.textContent, b.getBoundingClientRect()]).filter(([, q]) => q.height > 0 && (q.height < 43.5 || q.width < 43.5)).map(([t, q]) => `${t} ${q.width.toFixed(0)}x${q.height.toFixed(0)}`));
    ok(!baixos.length, `${tag} r23: alvos do menu com pelo menos 44 px (${baixos.join(' | ')})`);
  }
  // Plugue de 20 A na tomada de 10 A: nao entra e o jogo diz por que.
  await page.fill('.apar-busca', 'secador');
  await g.botao('.apar-menu [data-aparelho="secador"]');
  const erro = await sim(() => document.querySelector('.apar-erro')?.textContent ?? '');
  ok(/plugue de 20 A/.test(erro) && (await aberto()) && !(await itens(p10))[0].aparelho, `${tag} r23: plugue de 20 A recusado ("${erro}")`);
  await page.fill('.apar-busca', 'gelad');
  await g.botao('.apar-menu [data-aparelho="geladeira"]');
  let t = (await itens(p10))[0];
  ok(!(await aberto()) && t.aparelho?.id === 'geladeira' && t.aparelho.ligada, `${tag} r23: geladeira ligada (${t.aparelho?.correnteA?.toFixed(2)} A) e o menu fechou`);
  await mirar(415);
  ok((await sim(() => window.sim.alvo()?.id ?? '')).includes(p10), `${tag} r23: com a geladeira ao lado, a mira continua na tomada`);
  // Ocupada: desligar, ligar, trocar.
  await g.usar();
  await g.botao(`.apar-menu [data-chave="ligar-${p10}"]`);
  t = (await itens(p10))[0];
  ok(t.aparelho && !t.aparelho.botao && !t.aparelho.ligada, `${tag} r23: "Desligar" para a geladeira sem tirar da tomada`);
  await g.botao(`.apar-menu [data-chave="ligar-${p10}"]`);
  if (toque) await g.tocar({ x: 3, y: 200 }); else await page.keyboard.press('Escape');
  ok(!(await aberto()), `${tag} r23: ${toque ? 'tocar fora' : 'Esc'} fecha o menu`);
  // Dupla: a de cima e a de baixo, cada uma com o seu.
  await mirar(540, 62.4);
  await g.usar();
  if (!toque) {
    await espera(300);
    await foto23(page, 'menu-pc');
  }
  await g.botao('.apar-menu [data-aparelho="tv"]');
  await mirar(540, 57.6);
  await g.usar();
  await g.botao('.apar-menu [data-categoria="sala"]');
  await g.botao('.apar-menu [data-aparelho="ventilador"]');
  const d = await itens(pD);
  ok(d[0].aparelho?.ligada && d[0].aparelho.id === 'tv' && d[1].aparelho?.id === 'ventilador' && d[1].aparelho.ligada, `${tag} r23: tomada dupla com ${d.map((k) => k.aparelho?.id).join(' e ')}`);
  // Tirar.
  await mirar(415);
  await g.usar();
  await g.botao(`.apar-menu [data-chave="tirar-${p10}"]`);
  ok(!(await itens(p10))[0].aparelho, `${tag} r23: "Tirar" esvazia a tomada`);
  await g.botao('.apar-menu .apar-fechar');
  ok(!(await aberto()), `${tag} r23: ✕ fecha o menu`);
}

/** Rodada 23: danos (fio fino com disjuntor grande derrete; trocar). */
async function danosNoFio(g, tag) {
  const { page, sim, espera, toque } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-livre-pequena');
  await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
  await g.botao('.livre-fornecimento [data-fornecimento="bi127"]');
  await sim(() => window.sim.forcarMira(true));
  const { p, cx, f1, f2 } = await sim(() => {
    const s = window.sim;
    s.quadro(12, 200, 150, 326);
    for (let i = 0; i < 2; i++) s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.conduite('PD', [], 'QD', 32);
    const e = ['preto', 'vermelho'].map((c) => s.fio(10, c, 'padrao', 'quadro'));
    ['F', 'F2'].forEach((b, i) => { s.ligarPonta(`${e[i]}@padrao`, `mod:padrao:${b}`); s.ligarPonta(`${e[i]}@quadro`, `dj:Q1:in:${i + 1}`); });
    s.rabicho(10, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in:1');
    s.rabicho(10, 'vermelho', 'quadro', 'dj:Q1:out:2', 'dj:Q2:in:2');
    s.colocar('chuveiro', 7.5, 120, 415);
    const id = s.estado().instalacao.pontos.at(-1).id, c = `cx-${id}`;
    s.conduite('QD', [], c, 32);
    const f = [s.fio(1.5, 'preto', 'quadro', c), s.fio(1.5, 'vermelho', 'quadro', c)];
    ['F', 'N'].forEach((b, i) => { s.ligarPonta(`${f[i]}@quadro`, `dj:Q2:out:${i + 1}`); s.ligarPonta(`${f[i]}@${c}`, `mod:${c}:${b}`); });
    s.acionar('Q1'); s.acionar('Q2');
    s.item('ferr:mao', 0); s.item('ferr:remover', 1); s.ferramenta(1);
    return { p: id, cx: c, f1: f[0], f2: f[1] };
  });
  const ligado = () => sim((id) => !!window.sim.energia().chuveiros[id]?.ligado, p);
  const danos = () => sim(() => Object.keys(window.sim.danos.lista()));
  const mirar = () => g.olharPara({ x: 7.5, y: 120, z: 415 }, { x: 1, y: 0, z: 0 }, 90);
  ok(await ligado(), `${tag} danos: chuveiro ligado com fio de 1,5 mm² no C40`);
  await mirar();
  // O laco normal avisa o cheiro quando passa de 100 °C; a gente adianta o tempo ate queimar.
  await sim(() => window.sim.fisica.avancar(18));
  await espera(900);
  const cheiro = await sim(() => document.querySelector('.livre-dica')?.textContent ?? '');
  ok(/Cheiro de queimado .*Desligue o disjuntor/.test(cheiro), `${tag} danos: aviso antes ("${cheiro}")`);
  await sim(() => { for (let i = 0; i < 90 && !Object.keys(window.sim.danos.lista()).length; i++) window.sim.fisica.avancar(1); });
  await espera(400);
  const aviso = await sim(() => document.querySelector('.livre-dica')?.textContent ?? '');
  ok(/1,5 mm² com 2\d.* A .*não protege esse fio/.test(aviso), `${tag} danos: aviso com o porquê ("${aviso}")`);
  const d1 = await danos();
  ok(d1.includes(f1) && d1.includes(f2) && !(await ligado()), `${tag} danos: os dois fios derreteram e o circuito caiu (${d1.join(', ')})`);
  ok((await sim(() => window.sim.info().livre3d)).manchas === 1, `${tag} danos: marca de fuligem no conduíte`);
  if (CAPTURAS_DANOS && !toque) {
    await sim(() => { window.sim.padrao(); if (window.sim.energia().componentes.PADRAO === 'ligado') window.sim.padrao(); });
    await sim((c) => window.sim.montagemClose.entrar(c), cx);
    await espera(1200);
    await sim(() => document.querySelector('[data-acao="soltar-modulo"], [data-botao="soltar-modulo"]')?.click());
    await espera(1400);
    const perto = async (id, vezes = 1) => {
      const a = await sim((i) => window.sim.montagemClose.estado().alvos.find((k) => k.id === i), id);
      if (a) await page.mouse.click(a.x ?? (a.x1 + a.x2) / 2, a.y ?? (a.y1 + a.y2) / 2);
      await espera(700);
      for (let i = 0; i < vezes; i++) { await page.mouse.wheel(0, -240); await espera(250); }
      await espera(700);
    };
    await perto(`mod:${cx}:F`, 1);
    await page.screenshot({ path: `${CAPTURAS_DANOS}/fio-derretido.png` });
    await sim(() => window.sim.montagemClose.sair());
    await espera(900);
    await sim(() => window.sim.danos.eventos([{ tipo: 'borne-queimado', alvo: 'dj:Q2:out:1', causa: 'mau-contato', dados: { correnteA: 25, tempC: 150 } }]));
    await sim(() => window.sim.montagemClose.entrar('quadro'));
    await espera(3200);
    await perto('dj:Q2:out:1', 0);
    await page.screenshot({ path: `${CAPTURAS_DANOS}/disjuntor-queimado.png` });
    await sim(() => window.sim.montagemClose.sair());
    await espera(900);
    nota(`capturas em ${CAPTURAS_DANOS}`);
    return;
  }
  await sim(() => window.sim.ferramenta(2));
  await mirar();
  await espera(300);
  const dica = await sim(() => window.sim.dica());
  ok(/capa derretida|rompido/.test(dica) && /tira só essa peça/.test(dica), `${tag} danos: a dica aponta o fio ("${dica}")`);
  await sim(() => window.sim.ajuda.mostrar());
  ok(/não protege esse fio/.test(await sim(() => window.sim.ajuda.texto())), `${tag} danos: ajuda (H) explica`);
  await sim(() => window.sim.ajuda.fechar());
  for (let i = 0; i < d1.length; i++) {
    await g.usar();
    await mirar();
    if (i) continue;
    // Ctrl+Z traz o fio velho de volta, queimado.
    await sim(() => window.sim.desfazer());
    ok((await danos()).length === d1.length, `${tag} danos: desfazer traz o fio de volta queimado`);
    await g.usar();
    await mirar();
  }
  const resta = await sim((c) => ({ fios: window.sim.estado().livre.fios.filter((f) => f.ate === c).length, chuveiro: !!window.sim.estado().montagem.caixas[c]?.modulo }), cx);
  ok(!(await danos()).length && resta.fios === 0 && resta.chuveiro, `${tag} danos: Remover tirou só os fios queimados`);
  await sim((c) => {
    const s = window.sim;
    ['preto', 'vermelho'].forEach((cor, i) => { const f = s.fio(6, cor, 'quadro', c); s.ligarPonta(`${f}@quadro`, `dj:Q2:out:${i + 1}`); s.ligarPonta(`${f}@${c}`, `mod:${c}:${i ? 'N' : 'F'}`); });
    const e = () => s.energia().componentes;
    if (e().PADRAO !== 'ligado') s.padrao();
    for (const q of ['Q1', 'Q2']) if (e()[q] !== 'ligado') s.acionar(q);
    s.fisica.avancar(60);
  }, cx);
  const prej = await sim(() => window.sim.danos.prejuizo());
  ok((await ligado()) && !(await danos()).length && prej.material > 0, `${tag} danos: com 6 mm² o chuveiro volta e não queima mais (prejuízo R$ ${prej?.material})`);
}

try {
  const g = await abrirContexto(CENARIO === 'toque');
  try {
    if (process.env.SO_DANOS) nota('SO_DANOS: so os danos');
    else if (process.env.SO_R23) nota('SO_R23: so a rodada 23');
    else if (process.env.SO_R20 || process.env.SO_R21) nota(process.env.SO_R21 ? 'SO_R21: so a rodada 21' : 'SO_R20: so a rodada 20');
    else if (CENARIO === 'pc') await cenarioPc(g).catch((e) => ok(false, `pc: exceção ${e.message.split('\n')[0]}`));
    else await cenarioToque(g).catch((e) => ok(false, `toque: exceção ${e.message.split('\n')[0]}`));
    const so = process.env.SO_DANOS;
    if (!so && !process.env.SEM_R20 && !process.env.SO_R21 && !process.env.SO_R23) await casaPequenaEZoom(g, CENARIO).catch((e) => ok(false, `${CENARIO} r20: exceção ${e.message.split('\n')[0]}`));
    if (!so && !process.env.SEM_R21 && !process.env.SO_R20 && !process.env.SO_R23) await bancadaNaOctogonal(g, CENARIO).catch((e) => ok(false, `${CENARIO} r21: exceção ${e.message.split('\n')[0]}`));
    if (!process.env.SEM_R23 && !process.env.SO_R20 && !process.env.SO_R21) await danosNoFio(g, CENARIO).catch((e) => ok(false, `${CENARIO} danos: exceção ${e.message.split('\n')[0]}`));
    if (!so && !process.env.SEM_R23 && !process.env.SO_R20 && !process.env.SO_R21) await menuDaTomada(g, CENARIO).catch((e) => ok(false, `${CENARIO} r23: exceção ${e.message.split('\n')[0]}`));
    ok(!g.erros.length, `${CENARIO}: sem erros na página (${g.erros.slice(0, 3).join(' | ')})`);
  } finally {
    await g.ctx.close();
  }
} catch (e) {
  ok(false, `exceção: ${e.message.split('\n')[0]}`);
}
await browser.close();
console.log(falhas ? `${falhas} falha(s):\n - ${lista.join('\n - ')}` : 'tudo ok');
process.exit(falhas ? 1 : 0);
