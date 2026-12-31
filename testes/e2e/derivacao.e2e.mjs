// E2E da rodada 32 (derivar dentro do quadro). Fora do `npm test`: precisa de navegador e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/derivacao.e2e.mjs pc|toque [url] [pasta-capturas|-]
// Banheiro pronto em 127/220 V, quadro de 24 modulos, 5 luzes, cada uma com o conduite dela saindo do quadro (a "luz social"
// da casa real). Pela tela: prende o trilho curto, encaixa os bornes com ponte, liga o rabicho e confere que um fio so no
// disjuntor acende as 5. Depois o mesmo com dois conectores presos no fundo, e arrasta o trilho (as pecas vao junto).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const CENARIO = process.argv[2] || 'pc';
const BASE = process.argv[3] || 'http://localhost:4173/';
const PASTA = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : null;
if (PASTA) mkdirSync(PASTA, { recursive: true });
const toque = CENARIO === 'toque';
let falhas = 0;
const ok = (v, t) => { console.log(`${v ? 'ok  ' : 'FALHOU'} ${t}`); if (!v) falhas++; };

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
const sim = (fn, a) => page.evaluate(fn, a);
const espera = (ms) => page.waitForTimeout(ms);
const foto = async (n) => PASTA && page.screenshot({ path: `${PASTA}/${CENARIO}-${n}.png` });
const tocar = async (x, y) => { if (toque) await page.touchscreen.tap(x, y); else { await page.mouse.move(x, y); await page.mouse.click(x, y); } await espera(450); };
const botao = async (sel) => { const el = await page.waitForSelector(sel, { state: 'visible', timeout: 8000 }); if (toque) await el.tap(); else await el.click(); await espera(300); };
const peca = async (aba, chave) => {
  if (toque) await botao('.close-ui [data-acao="mais"]');
  await botao(`.close-ui [data-categoria="${aba}"]`);
  const el = await page.waitForSelector(`.close-ui [data-item="${chave}"]`, { state: 'visible', timeout: 8000 });
  await el.scrollIntoViewIfNeeded();
  if (toque) await el.tap(); else await el.click();
  await espera(300);
};
const noQuadro = (x, y, centro = true) => sim(([a, b, c]) => window.sim.cena.montagem3d.telaDoQuadro(a, b, { centro: c }), [x, y, centro]);
const quadro = () => sim(() => window.sim.estado().montagem.quadro);
const verTudo = async () => { await sim(() => window.sim.close.verTudo?.()); await espera(700); };

const url = `${BASE}${BASE.includes('?') ? '&' : '?'}dev=1`;
await page.goto(url);
await page.waitForFunction(() => !!window.sim, null, { timeout: 60000 });
await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
await page.reload();
await page.waitForSelector('#botao-livre', { timeout: 60000 });
await botao('#botao-livre');
await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 60000 });
await botao('.livre-fornecimento [data-fornecimento="bi127"]');

// ---------- a obra, por codigo: 5 luzes, cada uma com o conduite dela ----------
const obra = await sim(() => {
  const s = window.sim;
  const erros = [];
  const ok = (r) => (typeof r === 'string' && !/^(ok|[A-Z]+\d+)$/.test(r) ? (erros.push(r), r) : r);
  ok(s.quadro(24, 120, 150, 365));
  s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
  s.componente({ tipo: 'disjuntor', polos: 1, curva: 'B', correnteA: 10 });
  ok(s.barramento('neutro', 16, 130, -110));
  ok(s.barramento('terra', 12, 130, -140));
  s.conduite('PD', [], 'QD', 32);
  const cabo = [['preto', 'mod:padrao:F', 'dj:Q1:in:1'], ['vermelho', 'mod:padrao:F2', 'dj:Q1:in:2'], ['azul-claro', 'mod:padrao:N', 'barra-neutro-B1:16'], ['verde-amarelo', 'mod:padrao:PE', 'barra-terra-B2:12']];
  for (const [cor, a, b] of cabo) { const f = ok(s.fio(10, cor, 'padrao', 'quadro')); s.ligarPonta(`${f}@padrao`, a); s.ligarPonta(`${f}@quadro`, b); }
  ok(s.rabicho(10, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in'));
  const fases = [];
  [[50, 60], [150, 60], [100, 125], [50, 190], [150, 190]].forEach(([x, z], k) => {
    s.colocar('luz-teto', x, 270, z);
    const p = s.estado().instalacao.pontos.at(-1).id, cx = `cx-${p}`;
    s.conduite('QD', [], cx, 25);
    const f = ok(s.fio(1.5, 'preto', 'quadro', cx)), n = ok(s.fio(1.5, 'azul-claro', 'quadro', cx));
    s.ligarPonta(`${f}@${cx}`, `mod:${cx}:F`);
    s.ligarPonta(`${n}@${cx}`, `mod:${cx}:N`);
    s.ligarPonta(`${n}@quadro`, `barra-neutro-B1:${k + 1}`);
    fases.push(f);
  });
  return { erros, fases };
});
ok(!obra.erros.length, `obra pronta: 5 luzes, 5 conduítes, 5 fases soltas no quadro ${obra.erros.join(' | ')}`);
await espera(500);
await sim(() => window.sim.montagemClose.entrar('quadro'));
await page.waitForSelector('.close-ui', { state: 'visible' });
await espera(1600);
await foto('0-antes');

// ---------- trilho curto pela tela ----------
await peca('trilho', 'trilho-curto');
let p = await noQuadro(330, -195);
await tocar(p.x, p.y);
let q = await quadro();
ok(q.trilhos?.[0]?.curto === true, `trilho curto preso com um toque (${JSON.stringify(q.trilhos)})`);

// ---------- bornes com ponte ----------
await peca('derivar', 'bornes:cinza:3');
const t = q.trilhos[0];
p = await noQuadro(t.x + 18, t.y);
await tocar(p.x, p.y);
q = await quadro();
const b = q.trilho.find((k) => k.componente.tipo === 'bornes');
ok(b && Math.floor(b.posicao / 100) === 1, `3 bornes com ponte no trilho curto (posição ${b?.posicao})`);
// Um disjuntor nao entra no trilho curto.
await verTudo();
await foto('1-trilho-e-bornes');

// ---------- ligacoes: um rabicho do disjuntor e as 5 fases nos bornes ----------
const id = b.componente.id;
await sim(({ id, fases }) => {
  const s = window.sim;
  s.rabicho(1.5, 'preto', 'quadro', 'dj:Q2:out', `dj:${id}:c1`);
  ['c2', 'c3', 'b1', 'b2'].forEach((n, k) => s.ligarPonta(`${fases[k]}@quadro`, `dj:${id}:${n}`));
}, { id, fases: obra.fases });
await espera(600);
// A ultima fase pela tela: descasca por codigo, pega a ponta com a Mao e toca no ponto do borne.
const ultima = `${obra.fases[4]}@quadro`;
await sim((f) => window.sim.decapar(f, 11), ultima);
await botao('.close-ui [data-ferramenta="mao"]');
const alvo = async (tipo, qual) => {
  for (let i = 0; i < 6; i++) {
    const c = (await sim(() => window.sim.montagemClose.estado())).alvos.find((k) => k.tipo === tipo && k.id === qual);
    const vp = page.viewportSize();
    if (c && c.x > 6 && c.y > 6 && c.x < vp.width - 6 && c.y < vp.height - 6) return c;
    await verTudo();
  }
  throw new Error(`alvo ${tipo} ${qual} fora da tela`);
};
let a = await alvo('ponta', ultima);
await tocar(a.x, a.y);
a = await alvo('borne', `dj:${id}:b3`);
await foto('2-ponta-na-mao');
await tocar(a.x, a.y);
q = await quadro();
ok(q.ligacoes.some((l) => l.fio === ultima && l.borne === `dj:${id}:b3`), 'a última fase entrou no ponto do borne pela tela');
await sim((bn) => window.sim.jogo.aplicar((e) => { const m = e.montagem; return { ...e, montagem: { ...m, quadro: { ...m.quadro, ligacoes: m.quadro.ligacoes.map((l) => (l.borne === bn ? { ...l, apertado: true } : l)) } } }; }), `dj:${id}:b3`);
await sim(() => ['Q1', 'Q2'].forEach((k) => window.sim.acionar(k)));
await espera(600);
let en = await sim(() => window.sim.energia());
ok(en.luzes.length === 5, `um fio no disjuntor, bornes com ponte: ${en.luzes.length} de 5 luzes acesas`);
ok((await quadro()).ligacoes.filter((l) => l.borne === 'dj:Q2:out').length === 1, 'só 1 fio na saída do disjuntor');
let insp = (await sim(() => window.sim.inspecao())).map((i) => i.texto);
ok(!insp.some((x) => /não chega fio|bornes Q|papel de neutro|leva fase/.test(x)), `inspeção não reclama da derivação (${insp.filter((x) => /born|fio/i.test(x)).slice(0, 3).join(' | ')})`);
await verTudo();
await foto('3-luz-social-derivada');
if (PASTA) {
  // De perto: o conjunto de bornes.
  await botao('.close-ui [data-ferramenta="mao"]');
  a = await alvo('componente', id);
  await tocar(a.x, a.y);
  await espera(900);
  await foto('3b-bornes-de-perto');
  await verTudo();
}

// ---------- arrastar o trilho: as pecas e os fios vao junto ----------
const antes = (await quadro()).trilhos[0];
await sim(() => window.sim.jogo.estado);
const mexer = await sim(({ y }) => window.sim.cena.montagem3d.naTela('quadro').find((k) => k.tipo === 'trilho'), antes);
if (!toque && mexer) {
  await botao('.close-ui [data-ferramenta="mao"]');
  await verTudo();
  const de = await noQuadro(antes.x + 95, antes.y), ate = await noQuadro(antes.x + 95 - 60, antes.y - 15);
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  await page.mouse.move((de.x + ate.x) / 2, (de.y + ate.y) / 2, { steps: 4 });
  await page.mouse.move(ate.x, ate.y, { steps: 6 });
  await page.mouse.up();
  await espera(600);
  const depois = (await quadro()).trilhos[0];
  ok(depois.x < antes.x - 30 && depois.y < antes.y, `trilho arrastado: ${antes.x},${antes.y} → ${depois.x},${depois.y}`);
  en = await sim(() => window.sim.energia());
  ok(en.luzes.length === 5, 'com o trilho em outro lugar, tudo continua ligado');
}

// ---------- o mesmo com conectores no fundo do quadro ----------
await peca('derivar', 'conector-5');
p = await noQuadro(40, -200);
await tocar(p.x, p.y);
q = await quadro();
ok(q.emendas?.length === 1, `conector de 5 vias preso no fundo (${JSON.stringify(q.emendas)})`);
const r2 = await sim(() => window.sim.conectorQuadro(5, 120, -200));
ok(/^EM/.test(r2), `segundo conector ao lado (${r2})`);
await sim(({ fases }) => {
  const s = window.sim;
  s.estado().livre.fios.filter((f) => f.rabicho && f.secaoMm2 === 1.5).forEach((f) => s.removerFio(f.id));
  s.rabicho(1.5, 'preto', 'quadro', 'dj:Q2:out', 'em:quadro:EM1:1');
  s.rabicho(1.5, 'preto', 'quadro', 'em:quadro:EM1:5', 'em:quadro:EM2:1');
  ['em:quadro:EM1:2', 'em:quadro:EM1:3', 'em:quadro:EM1:4', 'em:quadro:EM2:2', 'em:quadro:EM2:3'].forEach((n, k) => s.ligarPonta(`${fases[k]}@quadro`, n));
}, { fases: obra.fases });
await espera(700);
en = await sim(() => window.sim.energia());
ok(en.luzes.length === 5, `dois conectores ligados entre si: ${en.luzes.length} de 5 luzes acesas`);
await verTudo();
await foto('4-conectores');

// ---------- tampa fechada e volta ----------
await sim(() => window.sim.montagemClose.sair?.());
ok(!erros.length, `sem erros no console ${erros.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
