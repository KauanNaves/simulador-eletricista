// E2E do modo Livre (sandbox, rodada 6). Fora do `npm test`: precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/livre.e2e.mjs pc|toque [url] [pasta-capturas|-]
//   pc    1366x768: abre o Livre no banheiro pronto; tela limpa (conta o HUD visivel); coloca interruptor e lampada
//         no teto pela mira; conduite do quadro ate a luz e ate o interruptor; escolhe o fio no menu de equipamentos;
//         passa fase, retorno e neutro; encaixa o disjuntor; liga as pontas no close (soltar modulo, descascar,
//         ligar, apertar, parafusar); liga o geral, o disjuntor e o interruptor pela mira: a lampada acende.
//         Depois um curto de proposito (fase no neutro do bocal): o disjuntor desarma, com faisca.
//   toque 844x390: o mesmo, resumido (botoes da barra, Material e Usar pelo toque; o resto por sim).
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

async function abrirContexto(toque) {
  const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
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
    const el = await page.waitForSelector(seletor, { state: 'visible', timeout });
    if (toque) await el.tap(); else await el.click();
    await espera(250);
  };
  g.ferramenta = (id) => g.botao(`.close-ui [data-ferramenta="${id}"]`);
  g.estadoClose = () => sim(() => window.sim.montagemClose.estado());
  g.alvo = async (tipo, id) => {
    for (let i = 0; i < 8; i++) {
      const a = (await g.estadoClose()).alvos.find((k) => k.tipo === tipo && k.id === id);
      if (a) return { x: a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y: a.y1 != null ? (a.y1 + a.y2) / 2 : a.y };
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
    const f = window.sim.fase.geometria.quadro;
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
    const onde = fio.split('@')[1];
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
  /** Mira na alavanca do componente do quadro ('GERAL' | 'Q1'). */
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
  return g;
}

async function abrirLivre(g) {
  const { page, sim, espera } = g;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
  await page.reload();
  await g.esperarSim();
  const primeiro = await sim(() => document.querySelector('#tela-inicial .inicial-modo h2')?.textContent);
  ok(primeiro === 'Livre', `tela inicial: Livre é a primeira opção (${primeiro})`);
  await g.botao('#botao-livre');
  const abriu = await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 }).then(() => true, () => false);
  ok(abriu, 'Livre abriu no banheiro pronto');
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
  await abrirLivre(g);
  await conferirTelaLimpa(g, tag);
  await g.foto('livre-pc-limpo');

  // Interruptor e lampada pela mira (teclas reais escolhem a barra).
  await page.keyboard.press('Digit3');
  await g.olharPara(INT.pos, INT.normal);
  const dica = await sim(() => document.querySelector('.livre-dica')?.textContent ?? '');
  ok(/colocar/i.test(dica), `${tag}: dica contextual perto da mira (${dica})`);
  ok(await sim(() => window.sim.livre3d.info().fantasma), `${tag}: prévia fantasma na mira`);
  await g.clicar();
  await page.keyboard.press('Digit4');
  await g.olharPara(LUZ.pos, LUZ.normal);
  await g.clicar();
  const pts = await sim(() => window.sim.estado().instalacao.pontos.map((p) => `${p.id}:${p.tipo}`));
  ok(pts.includes('interruptor-1:interruptor') && pts.includes('luz-1:luz'), `${tag}: interruptor e lâmpada colocados (${pts.join(', ')})`);
  ok(await sim(() => window.sim.estado().montagem.caixas['cx-luz-1']?.modulo?.tipo === 'bocal'), `${tag}: caixa chumbada com o bocal`);

  // Conduite: quadro -> luz -> interruptor.
  const q = await g.quadro();
  await page.keyboard.press('Digit5');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  await g.olharPara(LUZ.pos, LUZ.normal);
  await g.clicar();
  await g.clicar(); // comeca na mesma luz
  await g.olharPara(INT.pos, INT.normal);
  await g.clicar();
  const els = await sim(() => window.sim.estado().instalacao.eletrodutos.map((e) => `${e.id}:${e.de}>${e.ate}`));
  ok(els.length === 2, `${tag}: dois conduítes traçados pela mira (${els.join(', ')})`);

  // Fio escolhido no menu de equipamentos (Tab).
  await page.keyboard.press('Digit6');
  await page.keyboard.press('Tab');
  await espera(300);
  ok(await sim(() => window.sim.hud.materialAberto), `${tag}: Tab abre o menu de equipamentos`);
  await g.botao('.livre-material [data-categoria="fios"]');
  await g.foto('livre-pc-material');
  await g.botao('.livre-material [data-item="fio:1.5:preto"]');
  const barra = await sim(() => window.sim.barra());
  ok(barra.barra[5] === 'fio:1.5:preto' && !(await sim(() => window.sim.hud.materialAberto)), `${tag}: item do menu foi para a posição 6 da barra (${barra.barra[5]})`);
  const passar = async (de, ate) => {
    await g.olharPara(de.pos, de.normal, de.dist ?? 75);
    await g.clicar();
    await g.olharPara(ate.pos, ate.normal, ate.dist ?? 75);
    await g.clicar();
  };
  const QD = { ...q, dist: 70 };
  await passar(QD, INT); // fase
  await sim(() => window.sim.item('fio:1.5:branco', 6));
  await page.keyboard.press('Digit7');
  await passar(INT, LUZ); // retorno
  await sim(() => window.sim.item('fio:1.5:azul-claro', 6));
  await passar(QD, LUZ); // neutro
  const fios = await sim(() => window.sim.estado().livre.fios.map((f) => `${f.id}:${f.cor}:${f.de}>${f.ate}[${f.eletrodutos}]`));
  ok(fios.length === 3, `${tag}: três fios passados pelos conduítes (${fios.join(' ')})`);

  // Disjuntor no quadro.
  await page.keyboard.press('Digit8');
  await g.olharPara(q.pos, q.normal, 70);
  await g.clicar();
  ok(await sim(() => window.sim.estado().montagem.quadro.trilho.some((t) => t.componente.id === 'Q1' && t.componente.correnteA === 10)), `${tag}: disjuntor C10 encaixado (Q1)`);

  // Close: interruptor, luz e quadro (como na obra guiada).
  await g.abrirClose(INT.pos, INT.normal);
  ok((await g.estadoClose()).onde === 'cx-interruptor-1', `${tag}: E entrou no close do interruptor`);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(tag, 'F1@cx-interruptor-1', 'mod:cx-interruptor-1:L');
  await g.ligarFio(tag, 'F2@cx-interruptor-1', 'mod:cx-interruptor-1:R');
  await g.botao('.close-ui [data-acao="fixar"]');
  await espera(400);
  if (await page.$('.close-ui [data-acao="espelho"]:not([disabled])')) await g.botao('.close-ui [data-acao="espelho"]');
  await g.sairDoClose();
  await g.abrirClose(LUZ.pos, LUZ.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(tag, 'F2@cx-luz-1', 'mod:cx-luz-1:F');
  await g.ligarFio(tag, 'F3@cx-luz-1', 'mod:cx-luz-1:N');
  await g.botao('.close-ui [data-acao="fixar"]');
  await g.sairDoClose();
  await g.abrirClose(q.pos, q.normal);
  await g.ligarFio(tag, 'F1@quadro', 'dj:Q1:out');
  await g.ligarFio(tag, 'F3@quadro', 'barra-neutro:1');
  await g.sairDoClose();

  // Energia ao vivo: geral, Q1 e interruptor pela mira com a Mao.
  await page.keyboard.press('Digit1');
  ok(await g.mirarAcionavel('GERAL'), `${tag}: mira no disjuntor geral`);
  await g.clicar();
  ok(await g.mirarAcionavel('Q1'), `${tag}: mira no Q1`);
  await g.clicar();
  await g.olharPara(INT.pos, INT.normal);
  await g.clicar();
  await espera(400);
  const en = await sim(() => window.sim.energia());
  ok(en.componentes.GERAL === 'ligado' && en.componentes.Q1 === 'ligado', `${tag}: geral e Q1 ligados (${JSON.stringify(en.componentes)})`);
  ok(en.luzes.includes('luz-1'), `${tag}: a lâmpada acendeu (luzes: ${en.luzes.join(',') || 'nenhuma'}; avisos: ${en.avisos.map((a) => a.texto).join(' | ')})`);
  ok(await sim(() => window.sim.livre3d.info().luzes.some((i) => i > 0)), `${tag}: luz de verdade acesa na cena`);
  await g.olharPara({ x: 100, y: 150, z: 250 }, { x: 0, y: 0, z: -1 }, 210);
  await sim(() => window.sim.posicionar(150, 230, -150, 28));
  await g.foto('livre-pc-lampada-acesa');
  const insp = await sim(() => window.sim.inspecao().map((i) => i.texto));
  ok(insp.some((t) => /DR/.test(t)), `${tag}: inspeção acusa banheiro sem DR (${insp.length} itens)`);
  await page.keyboard.press('KeyF');
  await espera(300);
  ok(await sim(() => window.sim.hud.inspecaoAberta), `${tag}: F abre a inspeção`);
  await page.keyboard.press('Escape');
  await espera(200);
  ok(await sim(() => !window.sim.hud.inspecaoAberta), `${tag}: Esc fecha a inspeção`);

  // Curto de proposito: fio preto do Q1 ate o neutro do bocal.
  await sim(() => window.sim.item('fio:1.5:preto', 6));
  await page.keyboard.press('Digit7');
  await passar(QD, LUZ);
  await g.abrirClose(LUZ.pos, LUZ.normal);
  await g.botao('.close-ui [data-acao="soltar-modulo"]');
  await g.ligarFio(`${tag} curto`, 'F4@cx-luz-1', 'mod:cx-luz-1:N');
  await g.sairDoClose();
  const ev0 = await sim(() => window.sim.energia().eventos);
  await g.abrirClose(q.pos, q.normal);
  await g.ligarFio(`${tag} curto`, 'F4@quadro', 'dj:Q1:out');
  await g.sairDoClose();
  const depois = await sim(() => ({ en: window.sim.energia(), faiscas: window.sim.livre3d.info().faiscas }));
  ok(depois.en.componentes.Q1 === 'desarmado', `${tag}: curto de propósito desarmou o Q1 (${JSON.stringify(depois.en.componentes)})`);
  ok(depois.en.eventos > ev0 && depois.en.ultimo?.motivo === 'curto', `${tag}: o desarme foi por curto (${JSON.stringify(depois.en.ultimo)})`);
  ok(!depois.en.luzes.length, `${tag}: a lâmpada apagou`);
  // Ctrl+Z desfaz o ultimo fio; rearmar o Q1 volta a acender.
  await sim(() => window.sim.removerFio('F4'));
  await page.keyboard.press('Digit1');
  await g.mirarAcionavel('Q1');
  await g.clicar();
  ok((await sim(() => window.sim.energia().luzes)).includes('luz-1'), `${tag}: tirando o curto e rearmando, a lâmpada acende de novo`);
  // Save: recarregar volta igual.
  await sim(() => window.sim.salvarAgora());
  const antes = await sim(() => JSON.stringify(window.sim.estado().livre.fios));
  await page.reload();
  await g.esperarSim();
  ok(await sim(() => document.querySelector('#botao-livre')?.textContent.includes('Continuar')), `${tag}: tela inicial oferece continuar o Livre`);
  await g.botao('#botao-livre');
  await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
  ok((await sim(() => JSON.stringify(window.sim.estado().livre.fios))) === antes, `${tag}: o save do Livre volta igual`);
}

// ---------------------------------------------------------------- toque (844x390, resumido)
async function cenarioToque(g) {
  const { page, sim, espera } = g;
  const tag = 'toque';
  const W = 844, H = 390;
  await abrirLivre(g);
  ok(await sim(() => window.sim.toque()), `${tag}: modo toque ligado`);
  await conferirTelaLimpa(g, tag, ['toque-camada']);
  const botoes = await sim(({ W, H }) => [...document.querySelectorAll('#hud button')]
    .filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && !b.closest('[hidden]') && r.width > 0; })
    .map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 18), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1 || b.w < 44 || b.h < 44), { W, H });
  ok(!botoes.length, `${tag}: botões dentro da tela e ≥ 44 px (${JSON.stringify(botoes)})`);
  await g.foto('livre-toque');
  // Interruptor pela barra (toque) e Usar.
  await g.botao('.livre-slot[data-slot="2"]');
  await g.olharPara(INT.pos, INT.normal);
  await g.usar();
  ok(await sim(() => window.sim.estado().instalacao.pontos.some((p) => p.id === 'interruptor-1')), `${tag}: interruptor colocado com o botão Usar`);
  // Material pelo toque.
  await g.botao('.toque-contexto .tq-material');
  ok(await sim(() => window.sim.hud.materialAberto), `${tag}: botão Material abre o menu`);
  await g.botao('.livre-material [data-categoria="quadro"]');
  await g.botao('.livre-material [data-item="dj:1:C:10"]');
  ok((await sim(() => window.sim.barra())).barra[2] === 'dj:1:C:10', `${tag}: disjuntor escolhido no menu foi para a barra`);
  // O resto por codigo (mesmas funcoes da interface).
  await sim(() => {
    const s = window.sim;
    s.colocar('luz-teto', 100, 270, 125);
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 });
    s.conduite('QD', [], 'cx-luz-1');
    s.conduite('cx-luz-1', [], 'cx-interruptor-1');
    s.fio(1.5, 'preto', 'quadro', 'cx-interruptor-1');
    s.fio(1.5, 'branco', 'cx-interruptor-1', 'cx-luz-1');
    s.fio(1.5, 'azul-claro', 'quadro', 'cx-luz-1');
    s.ligarPonta('F1@quadro', 'dj:Q1:out');
    s.ligarPonta('F1@cx-interruptor-1', 'mod:cx-interruptor-1:L');
    s.ligarPonta('F2@cx-interruptor-1', 'mod:cx-interruptor-1:R');
    s.ligarPonta('F2@cx-luz-1', 'mod:cx-luz-1:F');
    s.ligarPonta('F3@quadro', 'barra-neutro:1');
    s.ligarPonta('F3@cx-luz-1', 'mod:cx-luz-1:N');
    s.acionar('Q1');
  });
  await espera(400);
  await g.botao('.livre-slot[data-slot="0"]'); // Mao
  ok(await g.mirarAcionavel('GERAL'), `${tag}: mira no geral`);
  await g.usar();
  await g.olharPara(INT.pos, INT.normal);
  await g.usar();
  await espera(300);
  const en = await sim(() => window.sim.energia());
  ok(en.luzes.includes('luz-1'), `${tag}: geral e interruptor pelo Usar acendem a lâmpada (${JSON.stringify(en.componentes)})`);
  // Curto pelo codigo: desarma.
  await sim(() => { window.sim.fio(1.5, 'preto', 'quadro', 'cx-luz-1'); window.sim.ligarPonta('F4@cx-luz-1', 'mod:cx-luz-1:N'); window.sim.ligarPonta('F4@quadro', 'dj:Q1:out'); });
  await espera(300);
  ok((await sim(() => window.sim.energia().componentes.Q1)) === 'desarmado', `${tag}: curto desarma o Q1`);
}

try {
  const g = await abrirContexto(CENARIO === 'toque');
  try {
    if (CENARIO === 'pc') await cenarioPc(g).catch((e) => ok(false, `pc: exceção ${e.message.split('\n')[0]}`));
    else await cenarioToque(g).catch((e) => ok(false, `toque: exceção ${e.message.split('\n')[0]}`));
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
