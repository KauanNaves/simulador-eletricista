// Teste de ponta a ponta do app instalavel: serve dist/ numa subpasta (como no GitHub Pages),
// confere o manifest, o service worker e a abertura sem internet.
// Uso: npx vite build && node testes/e2e/pwa.e2e.mjs [pasta-das-capturas]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const DIST = new URL('../../dist/', import.meta.url).pathname;
const SUB = '/simulador-eletricista/';
const CAPTURAS = process.argv[2];
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

let versaoNova = false; // simula um deploy novo: o sw.js muda
const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!caminho.startsWith(SUB)) return res.writeHead(404).end();
  let arquivo = normalize(join(DIST, caminho.slice(SUB.length) || 'index.html'));
  if (!arquivo.startsWith(DIST)) return res.writeHead(403).end();
  try {
    let corpo = await readFile(arquivo);
    if (versaoNova && arquivo.endsWith('sw.js')) corpo = Buffer.concat([corpo, Buffer.from('\n// versao nova\n')]);
    res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] || 'application/octet-stream' }).end(corpo);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const URL_APP = `http://localhost:${servidor.address().port}${SUB}`;

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
await page.goto(URL_APP);

// manifest
const href = await page.getAttribute('link[rel="manifest"]', 'href');
const resp = await page.request.get(new URL(href, URL_APP).href);
const m = await resp.json();
ok(resp.ok() && /manifest\+json/.test(resp.headers()['content-type']), `manifest servido (${href})`);
ok(m.name === 'Simulador de Eletricista' && m.short_name === 'Eletricista' && m.lang === 'pt-BR', 'manifest: nome, nome curto e idioma');
ok(m.display === 'fullscreen' && JSON.stringify(m.display_override) === '["fullscreen","standalone"]' && m.orientation === 'landscape', 'manifest: tela cheia e paisagem');
ok(m.start_url === './' && m.scope === './' && m.background_color === '#15171b' && m.theme_color === '#15171b', 'manifest: start_url/scope relativos e cores');
for (const [tam, prop] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
  const ic = m.icons.find((i) => i.sizes === tam && i.purpose === prop);
  const r = ic && (await page.request.get(new URL(ic.src, new URL(href, URL_APP)).href));
  ok(ic && r.ok() && r.headers()['content-type'] === 'image/png', `icone ${tam} ${prop}`);
}

// service worker registrado e controlando a pagina
const escopo = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
ok(escopo === URL_APP, `service worker registrado no escopo da subpasta (${escopo})`);
await page.reload();
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
ok(true, 'service worker controla a pagina');
if (CAPTURAS) {
  // A tela inicial com o botao de instalar (o Chrome de teste nao dispara beforeinstallprompt sozinho).
  await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(e); });
  await page.waitForTimeout(300);
  ok(await page.isVisible('#botao-instalar'), 'botao "Instalar app" aparece com beforeinstallprompt');
  await page.screenshot({ path: `${CAPTURAS}/r4-03-tela-inicial-instalar.png` });
}

// offline: recarrega sem internet e o jogo abre
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('#botao-iniciar', { timeout: 15000 });
await page.tap('#botao-iniciar');
await page.waitForTimeout(800);
const canvas = await page.evaluate(() => !!document.querySelector('#cena canvas') && !document.querySelector('#hud').hidden);
ok(canvas, 'offline: recarregou, iniciou a obra e a cena 3D esta na tela');
await ctx.setOffline(false);

// versao nova publicada: aparece o aviso discreto e "atualizar" recarrega com ela
versaoNova = true;
await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
await page.waitForSelector('.pwa-aviso', { timeout: 15000 }).catch(() => {});
const textoAviso = await page.textContent('.pwa-aviso .pwa-atualizar').catch(() => '');
ok(textoAviso === 'Nova versão disponível — atualizar', `aviso de versao nova ("${textoAviso}")`);
if (CAPTURAS && textoAviso) await page.screenshot({ path: `${CAPTURAS}/r4-04-aviso-versao-nova.png` });
if (textoAviso) {
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.tap('.pwa-atualizar')]).catch(() => {});
  await page.waitForSelector('#botao-iniciar', { timeout: 15000 });
  ok(!(await page.$('.pwa-aviso')), 'atualizou e recarregou sem o aviso');
}

// sem service worker (como no visualizador do app): a pagina abre do mesmo jeito
const ctx2 = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
const p2 = await ctx2.newPage();
const erros2 = [];
p2.on('pageerror', (e) => erros2.push(e.message));
await p2.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get() { throw new DOMException('bloqueado', 'SecurityError'); } }); });
await p2.goto(URL_APP);
await p2.tap('#botao-iniciar');
await p2.waitForTimeout(800);
ok(!(await p2.evaluate(() => document.querySelector('#hud').hidden)) && !erros2.length, `sem service worker (acesso lanca erro): jogo abre sem erro ${erros2.join(' | ')}`);

ok(!erros.length, `sem erros na pagina ${erros.join(' | ')}`);
await browser.close();
servidor.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
