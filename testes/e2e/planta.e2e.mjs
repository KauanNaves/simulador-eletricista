// E2E das pecas novas da planta e do conduite embutido na laje: fora do `npm test`, precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/planta.e2e.mjs [url] [pasta-capturas|-]
// No editor, pelo ponteiro: meia-parede, balcao, passagem, pilar e ilha; selecionar, arrastar, girar, apagar e desfazer.
// Construir: o 3D tem cada peca. Tomada na ilha (vai pelo
// piso), pilar recusa caixa, e conduites na laje embutidos (dorso a mostra), que a mira acerta. PC e celular 844x390.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/opt/npm-tools/node_modules/playwright', '/home/claude/.npm-global/lib/node_modules/playwright'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const BASE = process.argv[2] || 'http://localhost:4173/';
const PASTA = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
if (PASTA) mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
};
const W = (id, x1, z1, x2, z2, extra = { espessuraCm: 15 }) => ({ id, x1, z1, x2, z2, ...extra });
/** Casa 9 x 6: sala | cozinha (sem nada no meio ainda) e quarto embaixo a direita. */
const CASA = {
  versao: 2, id: 'casa-pecas', nome: 'Peças novas', peDireitoCm: 270, mobiliar: true,
  paredes: [W('a', 0, 0, 900, 0), W('b', 900, 0, 900, 600), W('c', 0, 600, 900, 600), W('d', 0, 0, 0, 600), W('e', 450, 350, 900, 350, { espessuraCm: 12 }), W('f', 450, 350, 450, 600, { espessuraCm: 12 })],
  aberturas: [{ id: 'porta1', tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 200, dobradica: 'esquerda', lado: -1 }, { id: 'qd1', tipo: 'quadro', modelo: 'qd', paredeId: 'd', centro: 300, lado: 1 }],
  comodos: [],
};

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function rodar(tag, viewport, toque) {
  const ctx = await browser.newContext({ viewport, hasTouch: toque, isMobile: toque });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const espera = (ms) => page.waitForTimeout(ms);
  const sim = (fn, arg) => page.evaluate(fn, arg);
  const foto = async (nome) => PASTA && (await espera(700), await page.screenshot({ path: `${PASTA}/${tag}-${nome}.png` }));
  const tocar = (x, y) => (toque ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  try {
    await page.goto(`${BASE}?dev=1`);
    await page.waitForFunction(() => window.sim, null, { timeout: 20000 });
    await sim(() => (localStorage.clear(), localStorage.setItem('simulador-eletricista:dicas-vistas', '1')));
    await page.reload();
    await page.waitForFunction(() => window.sim, null, { timeout: 20000 });
    await sim(async (c) => {
      const casa = await window.sim.abrirCasa({ livre: true });
      casa.lista.fechar();
      casa.editor.abrir(c);
    }, CASA);
    await espera(400);
    const tela = (x, z) => sim(([a, b]) => window.sim.casa.editor.telaDe(a, b), [x, z]);
    const clicar = async (x, z) => {
      const p = await tela(x, z);
      await tocar(p.x, p.y);
      await espera(130);
    };
    const ferr = async (id) => {
      const b = page.locator(`.ed-ferr[data-ferramenta="${id}"]`);
      await b.scrollIntoViewIfNeeded();
      await (toque ? b.tap() : b.click());
      await espera(120);
    };
    const chip = async (texto) => {
      const b = page.locator('.ed-opcoes .ed-chip, .ed-popup .ed-chip', { hasText: texto }).first();
      await (toque ? b.tap() : b.click());
      await espera(150);
    };
    const barra = await sim(() => {
      const n = document.querySelector('.ed-ferramentas');
      const bs = [...n.querySelectorAll('.ed-ferr')];
      return { n: bs.length, rola: n.scrollHeight - n.clientHeight, menor: Math.min(...bs.map((b) => b.getBoundingClientRect().height)), corta: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.dataset.ferramenta) };
    });
    ok(barra.n === 14 && barra.rola <= 1 && barra.menor >= 44 && !barra.corta.length, `${tag}: 14 ferramentas cabem na barra (${JSON.stringify(barra)})`);

    await ferr('meia');
    await clicar(450, 0); await clicar(450, 120); await clicar(450, 120);
    await ferr('balcao');
    await clicar(450, 120); await clicar(450, 260); await clicar(450, 260);
    await ferr('divisao');
    await clicar(450, 260); await clicar(450, 350); await clicar(450, 350);
    await ferr('vao');
    await chip('Passagem 120');
    await clicar(680, 350);
    await ferr('comodo');
    await clicar(220, 200); await chip('Sala');
    await clicar(560, 60); await chip('Cozinha');
    await clicar(700, 500); await chip('Quarto');
    await ferr('ilha');
    await chip('120×60');
    await clicar(700, 180);
    await ferr('pilar');
    await chip('30×30');
    await clicar(225, 330);
    const r = await sim(() => {
      const e = window.sim.casa.editor, p = e.projeto(), a = e.analise();
      return { paredes: p.paredes.filter((w) => w.balcao).map((w) => `${w.semTampo ? 'meia' : 'balcao'}${w.alturaCm}`), blocos: p.blocos, vaos: p.aberturas.filter((q) => q.tipo === 'vao').map((q) => q.modelo), comodos: a.comodos.map((c) => c.id).sort(), pend: a.pendencias.map((q) => q.mensagem) };
    });
    ok(r.paredes.join() === 'meia110,balcao110' && r.vaos.join() === 'v120', `${tag}: meia-parede, balcão e passagem desenhados (${r.paredes.join(' ')} ${r.vaos})`);
    ok(r.blocos.length === 2 && r.blocos.some((b) => b.tipo === 'ilha' && b.larguraCm === 120) && r.blocos.some((b) => b.tipo === 'pilar' && b.larguraCm === 30), `${tag}: ilha e pilar no lugar (${JSON.stringify(r.blocos)})`);
    ok(r.comodos.join() === 'cozinha,quarto,sala' && !r.pend.length, `${tag}: três cômodos sem pendência; o quarto entra pela passagem (${r.comodos} ${r.pend.join(' | ')})`);
    // Mover: arrasta o pilar; seleciona e gira a ilha; apaga e desfaz.
    await ferr('selecionar');
    if (!toque) {
      const a = await tela(225, 330), b = await tela(300, 330);
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
      await espera(150);
      ok((await sim(() => window.sim.casa.editor.projeto().blocos.find((q) => q.tipo === 'pilar').x)) === 300, `${tag}: arrastar move o pilar`);
    }
    await clicar(700, 180);
    await chip('Girar');
    ok((await sim(() => window.sim.casa.editor.projeto().blocos.find((q) => q.tipo === 'ilha').profundidadeCm)) === 120, `${tag}: Girar vira a ilha`);
    await chip('Girar');
    await chip('Apagar');
    const sem = await sim(() => window.sim.casa.editor.projeto().blocos.length);
    const desf = page.locator('.ed-topo [data-acao="desfazer"]');
    await (toque ? desf.tap() : desf.click());
    ok(sem === 1 && (await sim(() => window.sim.casa.editor.projeto().blocos.length)) === 2, `${tag}: apagar e desfazer a ilha`);
    await clicar(450, 60);
    ok((await sim(() => document.querySelector('.ed-opcoes [data-campo="altura-balcao"]')?.max)) === '180', `${tag}: meia-parede selecionada mostra a altura de 60 a 180`);
    await foto('1-editor');

    const bc = page.locator('.ed-construir');
    await (toque ? bc.tap() : bc.click());
    await page.waitForFunction(() => window.sim?.modo === 'livre' && window.sim.fase?.id === 'casa-casa-pecas', null, { timeout: 30000 });
    await espera(1500);
    const forn = page.getByText('127/220 V bifásico').first();
    if (await forn.isVisible().catch(() => false)) await (toque ? forn.tap() : forn.click());
    await espera(300);
    const g3 = await sim(() => {
      const c = window.sim.cena.cena3d, g = window.sim.fase.geometria;
      return { malhas: ['tampos', 'arremates', 'paredes-concreto'].filter((n) => c.getObjectByName(n)), tampos: g.tampos.length, janelas: g.aberturas.filter((a) => a.tipo === 'janela').length };
    });
    ok(g3.malhas.length === 3 && g3.tampos >= 2, `${tag}: 3D com tampos, arremate da meia-parede e pilar de concreto (${JSON.stringify(g3)})`);

    // Regras de colocar: ilha aceita tomada (pelo piso), pilar recusa.
    const px = await sim(() => window.sim.fase.geometria.paredes.find((p) => p.pilar).x1);
    const recusa = await sim((x) => (window.sim.colocar('tomada-20', x, 110, 330), window.sim.estado().instalacao.pontos.length), px);
    ok(recusa === 0, `${tag}: pilar recusa a caixa (${recusa} ponto)`);
    const f = await sim(() => {
      const s = window.sim;
      s.quadro(12, 7.5, 150, 200);
      s.colocar('tomada-20', 700, 50, 210);
      s.colocar('tomada-10', 892.5, 110, 200);
      s.colocar('tomada-10', 300, 110, 7.5);
      s.colocar('tomada-10', 300, 110, 592.5);
      s.colocar('luz-teto', 225, 270, 180);
      s.colocar('luz-teto', 560, 270, 60);
      const cx = s.estado().instalacao.caixas.map((c) => c.id);
      for (const c of cx) s.conduite('QD', [], c, 25);
      if (cx.length > 3) s.conduite(cx[2], [], cx[3], 25);
      const es = s.estado().instalacao.eletrodutos;
      return { cx, e: es.map((e) => `${e.de}>${e.ate}:${e.caminho.some((p) => p.y < 0) ? 'piso' : 'laje'}`), itens: s.estado().instalacao.pontos.map((p) => `${p.id}@${p.comodo}`) };
    });
    ok(f.e.some((k) => k.endsWith('piso')) && f.e.filter((k) => k.endsWith('laje')).length >= 3, `${tag}: conduíte da ilha pelo piso e os outros pela laje (${f.e.join(' ')} · ${f.itens.join(' ')})`);
    // Direto pela parede: prumo, nivel longe, L, por baixo do quadro e de costas; a porta no meio manda para a laje.
    const direto = await sim(() => {
      const s = window.sim;
      const n0 = s.estado().instalacao.caixas.length;
      const pos = [[7.5, 40, 200], [7.5, 40, 480], [7.5, 110, 480], [7.5, 200, 420], [444, 40, 450], [456, 40, 450], [120, 40, 592.5], [290, 40, 592.5]];
      for (const p of pos) s.colocar('tomada-10', ...p);
      const cx = s.estado().instalacao.caixas.slice(n0).map((c) => c.id);
      const liga = (de, ate) => {
        s.conduite(de, [], ate, 20);
        const e = s.estado().instalacao.eletrodutos.at(-1);
        return `${e.caminho.some((p) => p.y >= 269) ? 'laje' : e.caminho.some((p) => p.y < 0) ? 'piso' : 'parede'}:${e.caminho.length}`;
      };
      return { n: cx.length, r: [liga('QD', cx[0]), liga(cx[0], cx[1]), liga(cx[1], cx[2]), liga(cx[2], cx[3]), liga(cx[4], cx[5]), liga(cx[6], cx[7])] };
    });
    ok(direto.n === 8 && direto.r.join(' ') === 'parede:2 parede:2 parede:2 parede:3 parede:2 laje:4', `${tag}: conduíte direto pela parede (${direto.r.join(' ')})`);
    await sim(() => window.sim.posicionar(260, 330, 80, -14));
    await espera(400);
    await foto('7-direto-pela-parede');
    // Embutido: o tubo da laje atravessa a face; menos de 1 cm fica para fora.
    const dorso = await sim(() => {
      const c = window.sim.cena.cena3d.getObjectByName('eletrica');
      let min = 9, max = 0;
      c.traverse((o) => {
        if (!o.isMesh || o.material?.color?.getHex?.() !== 0xf07d1a) return;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) > 2.6 && Math.min(p.getX(i), 9 - p.getX(i), p.getZ(i), 6 - p.getZ(i)) > 0.25) (min = Math.min(min, p.getY(i)), max = Math.max(max, p.getY(i)));
      });
      return { min, max };
    });
    ok(dorso.max > 2.7 && dorso.min < 2.695 && dorso.min > 2.688, `${tag}: conduíte embutido na laje, com o dorso à mostra (${dorso.min.toFixed(4)} a ${dorso.max.toFixed(4)} m)`);
    await sim(() => window.sim.forcarMira(true));
    await sim(() => {
      const e = window.sim.estado().instalacao.eletrodutos.find((k) => k.caminho.filter((p) => p.y >= 269).length >= 2);
      const l = e.caminho.filter((p) => p.y >= 269);
      const m = { x: l[0].x + (l[1].x - l[0].x) * 0.45, z: l[0].z + (l[1].z - l[0].z) * 0.45 };
      window.sim.posicionar(m.x, m.z + 60, 0, (Math.atan2(270 - window.sim.info().alturaOlhosCm, 60) * 180) / Math.PI);
    });
    await espera(500);
    const alvo = await sim(() => window.sim.alvo());
    ok(alvo?.tipo === 'eletroduto', `${tag}: a mira acerta o conduíte na laje (${alvo?.tipo} ${alvo?.id})`);
    await foto('2-laje-perto');
    await sim(() => window.sim.posicionar(330, 470, 40, 28));
    await foto('3-laje-sala');
    await sim(() => window.sim.posicionar(250, 480, -48, -12));
    await foto('4-pecas');
    await sim(() => window.sim.posicionar(560, 300, -60, -22));
    await foto('5-ilha');
    await sim(() => window.sim.posicionar(690, 530, 0, -5));
    await foto('6-passagem');
    ok(!erros.length, `${tag}: sem erros de página (${erros.join(' | ')})`);
  } catch (e) {
    ok(false, `${tag}: exceção: ${e.stack ?? e}`);
    await foto('erro');
  }
  await ctx.close();
}
await rodar('pc', { width: 1366, height: 768 }, false);
await rodar('toque', { width: 844, height: 390 }, true);
await browser.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo ok');
process.exit(falhas ? 1 : 0);
