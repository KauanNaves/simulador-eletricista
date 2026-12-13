// Teste de ponta a ponta dos controles de toque (fora do `npm test`: precisa de Chrome e de um servidor).
// Uso: npx vite build && npx vite preview --port 4173 &  node testes/e2e/toque.e2e.mjs [url]
// touchEnd com pontos levanta so esses dedos. pointerId e do navegador (nao e o id do CDP): os testes comparam papeis, nao numeros.
// Celular deitado 844×390 (hasTouch/isMobile); toques pelo CDP Input.dispatchTouchEvent.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const URL_JOGO = process.argv[2] || 'http://localhost:4173/?dev=1';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

const JOY = { x: 74, y: 318 }; // centro do joystick (124 px, 12 px da esquerda, 10 px de baixo)
const ACAO = { x: 788, y: 336 }; // botao Usar/Segurar
const LIVRE = { x: 560, y: 190 }; // meio da cena
const SOBRE_HUD = { x: 60, y: 22 }; // caixa da etapa (HUD que nao e botao): tambem olha

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
const cdp = await ctx.newCDPSession(page);
const toque = (type, pontos = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 })) });
const espera = (ms) => page.waitForTimeout(ms);
const ev = (fn, arg) => page.evaluate(fn, arg);
const mais = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

await page.goto(URL_JOGO);
await page.waitForFunction(() => window.sim && window.sim.toque());
await page.tap('#botao-iniciar');
await espera(400);
await ev(() => { window.sim.fecharPedido(); window.sim.etapa('marcar-pontos'); });
await espera(300);

async function solto(nome) {
  await espera(120);
  const t = await ev(() => window.sim.toqueEstado());
  ok(t.joystick === null && t.olhar === null && t.acao === null && !t.segurando, `${nome}: nada preso (${JSON.stringify(t)})`);
  ok(t.pino === '' || /translate\(0px, 0px\)/.test(t.pino), `${nome}: joystick no centro`);
}
async function andaEOlha(nome) {
  await ev(() => window.sim.posicionar(135, 330, 0, 0));
  await espera(100);
  const z0 = (await ev(() => window.sim.info())).posicaoCm.z;
  await toque('touchStart', [[1, JOY]]);
  await toque('touchMove', [[1, mais(JOY, 0, -40)]]);
  await espera(450);
  const z1 = (await ev(() => window.sim.info())).posicaoCm.z;
  await toque('touchEnd');
  await espera(200);
  const z2 = (await ev(() => window.sim.info())).posicaoCm.z;
  await espera(250);
  const z3 = (await ev(() => window.sim.info())).posicaoCm.z;
  ok(z0 - z1 > 15, `${nome}: joystick anda (${(z0 - z1).toFixed(0)} cm)`);
  ok(Math.abs(z3 - z2) < 0.5, `${nome}: soltou, parou`);
  const y0 = (await ev(() => window.sim.info())).yawGraus;
  await toque('touchStart', [[2, LIVRE]]);
  for (let i = 1; i <= 5; i++) await toque('touchMove', [[2, mais(LIVRE, -20 * i, 0)]]);
  await toque('touchEnd');
  const y1 = (await ev(() => window.sim.info())).yawGraus;
  ok(Math.abs(y1 - y0) > 10, `${nome}: olhar gira (${(y1 - y0).toFixed(1)}°)`);
  await solto(nome);
}

await andaEOlha('inicio');

// olhar comecando por cima de um painel do HUD (nao precisa de area "livre")
{
  const y0 = (await ev(() => window.sim.info())).yawGraus;
  await toque('touchStart', [[3, SOBRE_HUD]]);
  for (let i = 1; i <= 5; i++) await toque('touchMove', [[3, mais(SOBRE_HUD, 20 * i, 10)]]);
  await toque('touchEnd');
  const y1 = (await ev(() => window.sim.info())).yawGraus;
  ok(Math.abs(y1 - y0) > 10, `olhar comecando sobre o HUD gira (${(y1 - y0).toFixed(1)}°)`);
}

// 1. dedo sai da tela (touchcancel) com joystick e olhar seguros
await toque('touchStart', [[10, JOY]]);
await toque('touchMove', [[10, mais(JOY, 30, -50)]]);
await toque('touchStart', [[10, mais(JOY, 30, -50)], [11, LIVRE]]);
await toque('touchMove', [[10, mais(JOY, 30, -50)], [11, mais(LIVRE, 40, 0)]]);
await toque('touchCancel');
await solto('1 touchcancel');
await andaEOlha('1 touchcancel');

// 2. dois dedos alternando: joystick + olhar, solta um, outro dedo assume o joystick, Usar com joystick seguro
{
  const antes = (await ev(() => window.sim.jogo.estado.instalacao.pontos.length));
  await toque('touchStart', [[20, JOY]]);
  await toque('touchMove', [[20, mais(JOY, 0, -45)]]);
  await toque('touchStart', [[20, mais(JOY, 0, -45)], [21, LIVRE]]);
  await toque('touchMove', [[20, mais(JOY, 0, -45)], [21, mais(LIVRE, 30, 0)]]);
  await toque('touchEnd', [[20, mais(JOY, 0, -45)]]); // levanta so o 20 (joystick)
  let t = await ev(() => window.sim.toqueEstado());
  const olhar21 = t.olhar;
  ok(t.joystick === null && t.olhar !== null, `2: soltou o joystick e o olhar segue no outro dedo (${JSON.stringify(t)})`);
  await toque('touchStart', [[21, mais(LIVRE, 60, 0)], [22, JOY]]); // novo dedo no joystick
  await toque('touchMove', [[21, mais(LIVRE, 80, 0)], [22, mais(JOY, -30, -30)]]);
  t = await ev(() => window.sim.toqueEstado());
  const joy22 = t.joystick;
  ok(t.joystick !== null && t.olhar === olhar21, `2: dedo novo no joystick com o olhar seguro (${JSON.stringify(t)})`);
  await toque('touchEnd', [[21, mais(LIVRE, 80, 0)]]); // levanta o olhar
  // joystick seguro + toque no Usar com outro dedo
  await ev(() => window.sim.posicionar(60, 120, -90, -10)); // mirando a parede do banheiro
  await toque('touchStart', [[22, mais(JOY, -1, -1)], [23, ACAO]]);
  await toque('touchEnd', [[23, ACAO]]); // levanta o Usar
  await espera(100);
  const depois = (await ev(() => window.sim.jogo.estado.instalacao.pontos.length));
  ok(depois === antes + 1, `2: Usar com o joystick seguro marca 1 ponto (${antes} → ${depois})`);
  // troca rapida de dedo no joystick sem levantar o primeiro (dedo "perdido")
  await toque('touchStart', [[22, mais(JOY, -1, -1)], [24, JOY]]);
  t = await ev(() => window.sim.toqueEstado());
  const joy24 = t.joystick;
  ok(t.joystick !== null && t.joystick !== joy22, `2: dedo novo assume o joystick do dedo antigo (${JSON.stringify(t)})`);
  await toque('touchEnd', [[22, mais(JOY, -1, -1)]]); // levanta o 22: nao solta o 24
  t = await ev(() => window.sim.toqueEstado());
  ok(t.joystick === joy24, `2: o fim do dedo antigo nao solta o novo (${JSON.stringify(t)})`);
  await toque('touchEnd');
  await solto('2 dois dedos');
  await andaEOlha('2 dois dedos');
}

// 2b. Segurar (etapa 3) com o joystick seguro
{
  await ev(() => window.sim.etapa('caixinhas'));
  await espera(200);
  await toque('touchStart', [[30, JOY]]);
  await toque('touchStart', [[30, JOY], [31, ACAO]]);
  await espera(150);
  let t = await ev(() => window.sim.toqueEstado());
  ok(t.segurando && t.acao !== null && t.joystick !== null, `2b: Segurar com o joystick seguro (${JSON.stringify(t)})`);
  await toque('touchEnd', [[30, JOY]]); // levanta o joystick, Segurar continua
  t = await ev(() => window.sim.toqueEstado());
  ok(t.segurando && t.joystick === null, `2b: soltar o joystick nao solta o Segurar (${JSON.stringify(t)})`);
  await toque('touchEnd');
  await solto('2b segurar');
  await ev(() => window.sim.etapa('marcar-pontos'));
  await espera(200);
}

// 2c. botao do HUD (ferramenta) tocado com o joystick seguro: o navegador nao gera clique sozinho
{
  const caixa = await page.locator('.hud-ferramentas .ferramenta').nth(1).boundingBox();
  const centro = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
  await toque('touchStart', [[35, JOY]]);
  await toque('touchMove', [[35, mais(JOY, 0, -30)]]);
  await toque('touchStart', [[35, mais(JOY, 0, -30)], [36, centro]]);
  await toque('touchEnd', [[36, centro]]);
  await espera(100);
  const ativa = await ev(() => [...document.querySelectorAll('.hud-ferramentas .ferramenta')].findIndex((b) => b.classList.contains('ativa')));
  ok(ativa === 1, `2c: ferramenta tocada com o joystick seguro (ativa: ${ativa})`);
  await toque('touchEnd');
  await page.locator('.hud-ferramentas .ferramenta').nth(0).tap();
  await espera(100);
  const ativa0 = await ev(() => [...document.querySelectorAll('.hud-ferramentas .ferramenta')].findIndex((b) => b.classList.contains('ativa')));
  ok(ativa0 === 0, `2c: toque simples numa ferramenta (ativa: ${ativa0})`);
  await solto('2c botao do HUD');
}

// 3. toque longo (sem menu, sem selecao), na cena e no joystick
{
  let menus = 0;
  await ev(() => { window.__menus = 0; document.addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) window.__menus++; }, false); });
  await toque('touchStart', [[40, LIVRE]]);
  await espera(1300);
  await toque('touchEnd');
  await toque('touchStart', [[41, JOY]]);
  await espera(1300);
  await toque('touchEnd');
  menus = await ev(() => window.__menus);
  const sel = await ev(() => String(window.getSelection()));
  ok(menus === 0 && sel === '', `3: toque longo sem menu (${menus}) nem selecao ("${sel}")`);
  await solto('3 toque longo');
  await andaEOlha('3 toque longo');
}

// 4. perda de foco (blur) e aba escondida no meio do arrasto
{
  await toque('touchStart', [[50, JOY]]);
  await toque('touchMove', [[50, mais(JOY, 0, -50)]]);
  await toque('touchStart', [[50, mais(JOY, 0, -50)], [51, LIVRE]]);
  await toque('touchStart', [[50, mais(JOY, 0, -50)], [51, LIVRE], [52, ACAO]]);
  await ev(() => window.dispatchEvent(new Event('blur')));
  await solto('4 blur (dedos ainda na tela)');
  await toque('touchMove', [[50, mais(JOY, 10, -60)], [51, mais(LIVRE, 50, 0)], [52, ACAO]]); // dedos velhos nao fazem nada
  let t = await ev(() => window.sim.toqueEstado());
  ok(t.joystick === null && t.olhar === null, '4: depois do blur os dedos antigos nao mandam mais');
  await toque('touchEnd');
  await toque('touchStart', [[53, JOY]]);
  await toque('touchMove', [[53, mais(JOY, 0, -50)]]);
  await ev(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await solto('4 aba escondida');
  await toque('touchEnd');
  await andaEOlha('4 foco');
}

// 5. rotacao de tela no meio do arrasto
{
  await toque('touchStart', [[60, JOY]]);
  await toque('touchMove', [[60, mais(JOY, 0, -50)]]);
  await toque('touchStart', [[60, mais(JOY, 0, -50)], [61, LIVRE]]);
  await page.setViewportSize({ width: 390, height: 844 });
  await ev(() => window.dispatchEvent(new Event('orientationchange')));
  await solto('5 rotacao (dedos ainda na tela)');
  await toque('touchEnd');
  const fov = (await ev(() => window.sim.info())).fovVerticalGraus;
  ok(Math.abs(fov - 70) < 0.01, `5: em pe o FOV vertical fica em 70° (${fov.toFixed(1)}°)`);
  await page.setViewportSize({ width: 844, height: 390 });
  await ev(() => window.dispatchEvent(new Event('orientationchange')));
  await espera(400);
  await andaEOlha('5 rotacao');
}

ok(!erros.length, `sem erros na pagina ${erros.join(' | ')}`);
await browser.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
