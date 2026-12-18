// Teste de ponta a ponta do close (fora do `npm test`: precisa de Chrome e de um servidor).
// Uso: npx vite build && npx vite preview --port 4173 &  node testes/e2e/close.e2e.mjs [url] [pasta-capturas]
// PC (1366x768, mouse): entra no demo do quadro, clica num parafuso (aperta), orbita, roda o zoom, Esc sai e a
// camera volta exatamente. Celular (844x390, toque pelo CDP): demo da caixa, arrasto orbita, pinca de dois dedos
// aproxima, botao Voltar sai.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const URL_JOGO = process.argv[2] || 'http://localhost:4173/?dev=1';
const PASTA = process.argv[3] || null;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const espera = (page, ms) => page.waitForTimeout(ms);

// ---------- PC ----------
{
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(URL_JOGO);
  await page.waitForFunction(() => window.sim);
  await page.evaluate(() => { window.sim.iniciar(); });
  await espera(page, 300);
  await page.evaluate(() => { window.sim.fecharPedido(); window.sim.posicionar(100, 320, 180, 0); });
  await espera(page, 200);
  const antes = await page.evaluate(() => ({ p: window.sim.cena.camera.position.toArray(), q: window.sim.cena.camera.quaternion.toArray() }));
  await page.evaluate(() => window.sim.close.demo('quadro'));
  await espera(page, 1200);
  let e = await page.evaluate(() => window.sim.close.estado());
  ok(e.ativo && !e.transicao, `entrou no close do quadro (${e.distM.toFixed(2)} m)`);
  ok(await page.evaluate(() => window.sim.cena.mirar() === null), 'mira do jogo desligada no close');
  // Parafuso do borne de saida do LIGHT (C10) na tela: clica e confere que desceu.
  const alvo = await page.evaluate(() => {
    const THREE_ = window.sim.cena.camera.position.constructor;
    let achado = null;
    window.sim.close.extras.traverse((o) => { if (!achado && o.name === 'parafuso:out' && o.parent?.userData?.params?.correnteA === 10) achado = o; });
    const v = achado.getWorldPosition(new THREE_()).project(window.sim.cena.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, z0: achado.position.z, apertado: !!achado.userData.apertado };
  });
  await page.mouse.move(alvo.x, alvo.y);
  await page.mouse.down();
  await page.mouse.up();
  await espera(page, 600);
  const depois = await page.evaluate(() => {
    let achado = null;
    window.sim.close.extras.traverse((o) => { if (!achado && o.name === 'parafuso:out' && o.parent?.userData?.params?.correnteA === 10) achado = o; });
    return { z: achado.position.z, apertado: !!achado.userData.apertado };
  });
  ok(depois.apertado !== alvo.apertado, `clique no parafuso alterna o aperto (${alvo.apertado} -> ${depois.apertado})`);
  // Orbita: arrasta 300 px para a direita: fica no limite de 25 graus.
  await page.mouse.move(683, 384);
  await page.mouse.down();
  await page.mouse.move(1000, 384, { steps: 8 });
  await page.mouse.up();
  await espera(page, 500);
  e = await page.evaluate(() => window.sim.close.estado());
  ok(Math.abs(e.yawGraus) <= 25.01 && Math.abs(e.yawGraus) > 10, `orbita limitada (${e.yawGraus.toFixed(1)} graus)`);
  if (PASTA) await page.screenshot({ path: `${PASTA}/close-quadro-orbita-1366.png` });
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -400);
  await espera(page, 500);
  e = await page.evaluate(() => window.sim.close.estado());
  ok(e.distM >= e.minM - 1e-6 && e.distM < 0.3, `zoom pela roda respeita o minimo (${e.distM.toFixed(3)} >= ${e.minM.toFixed(3)})`);
  await page.keyboard.press('Escape');
  await espera(page, 900);
  const volta = await page.evaluate(() => ({ p: window.sim.cena.camera.position.toArray(), q: window.sim.cena.camera.quaternion.toArray(), ativo: window.sim.close.ativo }));
  const dif = Math.max(...antes.p.map((v, i) => Math.abs(v - volta.p[i])), ...antes.q.map((v, i) => Math.abs(v - volta.q[i])));
  ok(!volta.ativo && dif < 1e-6, `Esc sai e a camera volta exatamente (diferenca ${dif.toExponential(1)})`);
  ok(await page.evaluate(() => !window.sim.cena.cena3d.getObjectByName('demo-close') && window.sim.cena.cena3d.getObjectByName('obra').getObjectByName('quadro').visible), 'demo removido e quadro original de volta');
  ok(!erros.length, `sem erros na pagina (${erros.slice(0, 2).join(' | ')})`);
  await page.close();
}

// ---------- celular deitado (toque) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  const toque = (type, pontos = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 })) });
  await page.goto(URL_JOGO);
  await page.waitForFunction(() => window.sim && window.sim.toque());
  await page.tap('#botao-iniciar');
  await espera(page, 400);
  await page.evaluate(() => { window.sim.fecharPedido(); window.sim.exemplo('caixinhas'); window.sim.etapa('caixinhas'); window.sim.posicionar(100, 170, -90, 0); });
  await espera(page, 300);
  await page.evaluate(() => window.sim.close.demo('caixa'));
  await espera(page, 1200);
  let e = await page.evaluate(() => window.sim.close.estado());
  ok(e.ativo, 'toque: entrou no close da caixa');
  await toque('touchStart', [[1, { x: 420, y: 200 }]]);
  for (let i = 1; i <= 6; i++) await toque('touchMove', [[1, { x: 420 - i * 25, y: 200 + i * 6 }]]);
  await toque('touchEnd');
  await espera(page, 400);
  e = await page.evaluate(() => window.sim.close.estado());
  ok(Math.abs(e.yawGraus) > 3, `toque: um dedo orbita (${e.yawGraus.toFixed(1)} graus)`);
  const d0 = e.distM;
  await toque('touchStart', [[1, { x: 380, y: 200 }], [2, { x: 460, y: 200 }]]);
  for (let i = 1; i <= 6; i++) await toque('touchMove', [[1, { x: 380 - i * 20, y: 200 }], [2, { x: 460 + i * 20, y: 200 }]]);
  await toque('touchEnd');
  await espera(page, 500);
  e = await page.evaluate(() => window.sim.close.estado());
  ok(e.distM < d0 * 0.8, `toque: pinca aproxima (${d0.toFixed(3)} -> ${e.distM.toFixed(3)})`);
  if (PASTA) await page.screenshot({ path: `${PASTA}/close-caixa-844.png` });
  ok(await page.evaluate(() => window.sim.toqueEstado().olhar === null), 'toque: arrasto no close nao vira "olhar" do jogo');
  await page.tap('.close-voltar');
  await espera(page, 900);
  ok(await page.evaluate(() => !window.sim.close.ativo), 'toque: botao Voltar sai do close');
  ok(!erros.length, `toque: sem erros na pagina (${erros.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

await browser.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
