// E2E de levar choque (rodada 35). Fora do `npm test`: precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/choque.e2e.mjs pc|toque [url] [pasta-capturas]
// Casa pequena em 127/220 V com duas tomadas: uma num C20 (sem DR) e outra num DDR. Pelo Material: descalço na primeira a
// mao trava e a tela apaga com o porque (Levantar volta ao jogo); na segunda o DDR cai; de bota so formiga; no espelho do
// padrao desligado nada acontece.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/npm-tools/node_modules/playwright'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const toque = process.argv[2] === 'toque';
const BASE = process.argv[3] || 'http://localhost:4173/';
const PASTA = process.argv[4] || null;
if (PASTA) mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`); if (!cond) falhas++; };

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
const sim = (fn, a) => page.evaluate(fn, a);
const espera = (ms) => page.waitForTimeout(ms);
const apertar = (s) => (toque ? page.tap(s) : page.click(s));
const foto = async (nome) => PASTA && page.screenshot({ path: `${PASTA}/${nome}.png` });
const dica = () => sim(() => document.querySelector('.livre-dica')?.textContent ?? '');

await page.goto(`${BASE}?dev=1`);
await page.waitForFunction(() => window.sim);
await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
await page.reload();
await page.waitForFunction(() => window.sim);
await apertar('#botao-livre-pequena');
await page.waitForFunction(() => window.sim?.modo === 'livre');
await apertar('.livre-fornecimento [data-fornecimento="bi127"]');
await sim(() => window.sim.forcarMira(true));
const { semDr, comDr } = await sim(() => {
  const s = window.sim;
  s.quadro(12, 200, 150, 326);
  s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
  s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 });
  s.componente({ tipo: 'idr', correnteA: 20, curva: 'C', sensibilidadeMa: 30 });
  s.barramento('neutro', 8, 64, -110);
  s.conduite('PD', [], 'QD', 32);
  const f = s.fio(10, 'preto', 'padrao', 'quadro'), n = s.fio(10, 'azul-claro', 'padrao', 'quadro');
  const B = s.estado().montagem.quadro.barramentos[0].id;
  s.ligarPonta(`${f}@padrao`, 'mod:padrao:F'); s.ligarPonta(`${f}@quadro`, 'dj:Q1:in:1');
  s.ligarPonta(`${n}@padrao`, 'mod:padrao:N'); s.ligarPonta(`${n}@quadro`, `barra-neutro-${B}:1`);
  s.rabicho(10, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in');
  s.rabicho(10, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q3:in:1');
  s.rabicho(10, 'azul-claro', 'quadro', `barra-neutro-${B}:2`, 'dj:Q3:in:2');
  const tomada = (z, sF, sN) => {
    s.colocar('tomada-10', 7.5, 110, z);
    const id = s.estado().instalacao.pontos.at(-1).id, c = `cx-${id}`;
    s.conduite('QD', [], c, 25);
    const a = s.fio(2.5, 'preto', 'quadro', c), b = s.fio(2.5, 'azul-claro', 'quadro', c);
    s.ligarPonta(`${a}@quadro`, sF); s.ligarPonta(`${a}@${c}`, `mod:${c}:F`);
    s.ligarPonta(`${b}@quadro`, sN); s.ligarPonta(`${b}@${c}`, `mod:${c}:N`);
    return { id, z };
  };
  const r = { semDr: tomada(415, 'dj:Q2:out', `barra-neutro-${B}:3`), comDr: tomada(460, 'dj:Q3:out:1', 'dj:Q3:out:2') };
  for (const q of ['Q1', 'Q2', 'Q3']) s.acionar(q);
  return r;
});
const tensoes = await sim(([a, b]) => [a, b].map((id) => Math.round(window.sim.energia().tomadas[id]?.tensaoV ?? 0)), [semDr.id, comDr.id]);
ok(tensoes.every((v) => v > 120 && v < 130), `as duas tomadas com 127 V (${tensoes})`);
const mirar = async (t) => {
  await sim((z) => window.sim.posicionar(7.5 + 80, z, 90, (Math.atan2(110 - window.sim.info().alturaOlhosCm, 80) * 180) / Math.PI), t.z);
  await espera(450);
};
/** Pega a ferramenta pelo Material, como o jogador. */
async function pegar(condicao) {
  await sim(() => window.sim.hud.abrirMaterial(true));
  await apertar('.livre-aba[data-categoria="ferramentas"]');
  await page.locator(`[data-item="ferr:encostar-${condicao}"]`).scrollIntoViewIfNeeded();
  await espera(200);
  if (condicao === 'descalco') await foto(`1-material-${toque ? 'celular' : 'pc'}`);
  await apertar(`[data-item="ferr:encostar-${condicao}"]`);
  await espera(250);
}
const usar = async () => { if (toque) await apertar('.toque-acao'); else await sim(() => window.sim.clicar()); };

await pegar('descalco');
await mirar(semDr);
ok(/encosta a mão, descalço/.test(await dica()), `dica da mira ("${await dica()}")`);
await usar();
await espera(350);
ok(await sim(() => window.sim.choque.ocupado() && !window.sim.choque.apagado()), 'sem DR: a mão trava primeiro');
ok(await sim(() => !window.sim.cena.controles.ativo), 'mão presa: não dá para andar');
await foto(`2-mao-presa-${toque ? 'celular' : 'pc'}`);
await page.waitForFunction(() => window.sim.choque.apagado(), null, { timeout: 5000 });
await espera(700);
const txt = await sim(() => window.sim.choque.texto());
ok(/Passaram \d\d mA da mão ao pé.*127 V/.test(txt) && /DR do quadro não viu/.test(txt) && /disjuntor não desarma/.test(txt), `apagou com o porquê ("${txt}")`);
const caixa = await sim(() => { const r = document.querySelector('.choque-apagao .botao').getBoundingClientRect(); return { h: r.height, dentro: r.top >= 0 && r.bottom <= innerHeight, foco: document.activeElement?.textContent }; });
ok(caixa.h >= 44 && caixa.dentro && caixa.foco === 'Levantar', `botão Levantar cabe na tela, ${caixa.h} px e com foco`);
await foto(`3-apagou-${toque ? 'celular' : 'pc'}`);
ok((await sim(() => window.sim.energia().componentes.Q2)) === 'ligado', 'o C20 continua ligado');
await apertar('.choque-apagao .botao');
await espera(300);
ok(await sim(() => !window.sim.choque.ocupado() && window.sim.cena.controles.ativo), 'Levantar volta ao jogo');

await mirar(comDr);
await usar();
await espera(120);
await foto(`4-ddr-${toque ? 'celular' : 'pc'}`);
await espera(300);
ok(/Choque! Passaram \d\d mA.*Q3 \(DR\) desarmou/.test(await dica()), `com DDR ("${await dica()}")`);
ok((await sim(() => window.sim.energia().componentes.Q3)) === 'desarmado' && !(await sim(() => window.sim.choque.ocupado())), 'o DDR desarmou e o jogo segue');
await espera(700);
await foto(`5-ddr-aviso-${toque ? 'celular' : 'pc'}`);
await usar();
await espera(250);
ok(/sem tensão, não aconteceu nada/.test(await dica()), `DDR caído: sem tensão ("${await dica()}")`);

await pegar('bota');
await mirar(semDr);
await usar();
await espera(250);
ok(/Formigou! .*A bota segurou/.test(await dica()), `de bota ("${await dica()}")`);
await sim(() => window.sim.padrao());
await pegar('molhado');
await mirar(semDr);
await usar();
await espera(250);
ok(/sem tensão/.test(await dica()), `padrão desligado: nada ("${await dica()}")`);
ok(!erros.length, `sem erros na página (${erros.slice(0, 3).join(' | ')})`);
await browser.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
