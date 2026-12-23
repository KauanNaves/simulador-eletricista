// E2E da rodada 9 (balcao): fora do `npm test`, precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/balcao.e2e.mjs [url] [pasta-capturas|-]
// No editor, pelo ponteiro: contorno 6 x 4 m, balcao de 110 cm no meio (ferramenta Balcao), porta,
// quadro e os tipos Sala e Cozinha -> sem pendencia (o balcao conta como divisao aberta por cima) -> Construir no
// Livre. Na casa: o balcao e baixo, com tampo de granito; pela mira, tomada na face da cozinha (fica na cozinha) e
// conduite do quadro ate ela (desce ao piso, anda no contrapiso, sobe no balcao: canaleta aberta no 3D); fios e
// cabo de entrada por sim; liga o geral e o disjuntor: a tomada fica energizada. PC 1366x768.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const BASE = process.argv[2] || 'http://localhost:4173/';
const URL_JOGO = `${BASE}${BASE.includes('?') ? '&' : '?'}dev=1`;
const PASTA = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
if (PASTA) mkdirSync(PASTA, { recursive: true });

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
  return cond;
};

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const erros = [];
page.on('pageerror', (e) => erros.push(e.message));
const espera = (ms) => page.waitForTimeout(ms);
const sim = (fn, arg) => page.evaluate(fn, arg);
const foto = async (nome) => {
  if (!PASTA) return;
  await espera(600);
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
  console.log(`  .. captura ${PASTA}/${nome}.png`);
};

try {
  // ---------- editor ----------
  await page.goto(URL_JOGO);
  await page.waitForFunction(() => window.sim, null, { timeout: 20000 });
  await sim(() => {
    localStorage.clear();
    localStorage.setItem('simulador-eletricista:dicas-vistas', '1');
  });
  await page.reload();
  await page.waitForFunction(() => window.sim, null, { timeout: 20000 });
  await sim(async () => {
    const casa = await window.sim.abrirCasa({ livre: true });
    casa.lista.fechar();
    casa.editor.abrir({ versao: 2, id: 'casa-balcao', nome: 'Cozinha e sala', peDireitoCm: 270, mobiliar: false, paredes: [], aberturas: [], comodos: [] });
    casa.editor.definirVista({ escala: 1, ox: 260, oy: 110 });
  });
  await espera(400);
  const tela = (x, z) => sim(([x, z]) => window.sim.casa.editor.telaDe(x, z), [x, z]);
  const clicarCm = async (x, z) => {
    const p = await tela(x, z);
    await page.mouse.click(p.x, p.y);
    await espera(120);
  };
  const chip = async (texto) => {
    const b = page.locator('.ed-opcoes .ed-chip, .ed-popup .ed-chip', { hasText: texto }).first();
    await b.click();
    await espera(150);
  };
  // Divisao virou ferramenta propria (com icone) na barra.
  const ferr = await sim(() => [...document.querySelectorAll('.ed-ferramentas .ed-ferr')].map((b) => `${b.dataset.ferramenta}:${!!b.querySelector('svg')}`));
  ok(ferr.includes('divisao:true'), `editor: ferramenta Divisão com ícone na barra (${ferr.join(' ')})`);

  await page.locator('.ed-ferr[data-ferramenta="parede"]').click();
  await chip('Externa 15');
  for (const [x, z] of [[0, 0], [600, 0], [600, 400], [0, 400], [0, 0]]) await clicarCm(x, z);
  await page.locator('.ed-ferr[data-ferramenta="balcao"]').click();
  const temAltura = await sim(() => !!document.querySelector('.ed-opcoes [data-campo="altura-balcao"]'));
  ok(temAltura, 'editor: ferramenta Balcão mostra o controle de altura');
  await clicarCm(300, 0);
  await clicarCm(300, 400);
  await clicarCm(300, 400); // termina
  await page.locator('.ed-ferr[data-ferramenta="porta"]').click();
  await clicarCm(150, 400);
  await page.locator('.ed-ferr[data-ferramenta="quadro"]').click();
  await clicarCm(0, 120);
  await page.locator('.ed-ferr[data-ferramenta="comodo"]').click();
  await clicarCm(150, 200);
  await chip('Sala');
  await clicarCm(450, 200);
  await chip('Cozinha');
  const ed = await sim(() => {
    const e = window.sim.casa.editor;
    const a = e.analise();
    return {
      paredes: e.projeto().paredes.map((p) => `${p.id}:${p.balcao ? `balcao${p.alturaCm}` : p.virtual ? 'divisao' : p.espessuraCm}`),
      comodos: a.comodos.map((c) => c.id).sort(), pend: a.pendencias.map((p) => p.mensagem),
    };
  });
  ok(ed.paredes.filter((p) => p.includes('balcao110')).length === 1, `editor: balcão de 110 cm desenhado pelo ponteiro (${ed.paredes.join(' ')})`);
  ok(ed.comodos.join(',') === 'cozinha,sala', `editor: balcão separa cozinha e sala (${ed.comodos.join(', ')})`);
  ok(ed.pend.length === 0, `editor: sem pendência de acesso (o balcão é aberto por cima) (${ed.pend.join(' | ')})`);
  // Seleciona o balcao: chips de tipo (Externa, Interna, Divisao, Balcao) e a altura.
  await page.locator('.ed-ferr[data-ferramenta="selecionar"]').click();
  await clicarCm(300, 300);
  const chips = await sim(() => [...document.querySelectorAll('.ed-opcoes .ed-chip')].map((c) => c.textContent));
  ok(['Externa 15', 'Interna 12', 'Divisão (sem parede)', 'Meia-parede', 'Balcão'].every((t) => chips.includes(t)), `editor: tipos de parede ao selecionar (${chips.join(', ')})`);
  await foto('1-editor-balcao');

  await page.locator('.ed-construir').click();
  const abriu = await page.waitForFunction(() => window.sim?.modo === 'livre' && window.sim.fase?.id === 'casa-casa-balcao', null, { timeout: 20000 }).then(() => true, () => false);
  ok(abriu, 'Construir: a casa abre no Livre');
  await espera(1500);
  // Rodada 17: a casa nova pergunta o fornecimento.
  const forn = page.getByText('220 V monofásico').first();
  if (await forn.isVisible().catch(() => false)) await forn.click();
  await espera(300);

  // ---------- 3D: balcao e tampo ----------
  const g3 = await sim(() => {
    const f = window.sim.fase;
    const c = window.sim.cena.cena3d;
    const par = f.geometria.paredes.find((p) => p.balcao && !p.canto);
    return { par, tampos: f.geometria.tampos.length, malha: !!c.getObjectByName('tampos') };
  });
  ok(g3.par?.alturaCm === 110 && g3.tampos >= 1 && g3.malha, `3D: balcão de 110 cm com tampo de granito (${JSON.stringify({ tampos: g3.tampos, malha: g3.malha })})`);
  const balcaoX = g3.par.x2; // face da cozinha
  await sim(() => window.sim.forcarMira(true));
  const olhar = async (pos, normal, dist = 75) => {
    await sim(({ pos, normal, dist }) => {
      const olho = window.sim.info().alturaOlhosCm;
      const x = pos.x + normal.x * dist, z = pos.z + normal.z * dist;
      window.sim.posicionar(x, z, (Math.atan2(normal.x, normal.z) * 180) / Math.PI, (Math.atan2(pos.y - olho, dist) * 180) / Math.PI);
    }, { pos, normal, dist });
    await espera(450);
  };
  const TOMADA = { pos: { x: balcaoX, y: 60, z: 200 }, normal: { x: 1, y: 0, z: 0 } };
  await olhar(TOMADA.pos, TOMADA.normal);
  const naCozinha = await sim(() => window.sim.info().comodo);
  ok(naCozinha === 'cozinha', `mira: em frente ao balcão o jogador está na cozinha (${naCozinha})`);
  const alvoB = await sim(() => window.sim.alvo());
  ok(alvoB?.tipo === 'superficie' && Math.abs(alvoB.pos.x - TOMADA.pos.x) < 1 && Math.abs(alvoB.pos.y - 60) < 3, `mira: acerta a face do balcão (${JSON.stringify(alvoB?.pos)})`);
  // Tomada 20 A na face da cozinha, pela mira.
  await sim(() => window.sim.item('ponto:tomada-20', 0));
  await page.keyboard.press('Digit1');
  await sim(() => window.sim.clicar());
  await espera(300);
  const tom = await sim(() => window.sim.estado().instalacao.pontos.find((p) => p.tipo === 'tomada'));
  ok(tom?.comodo === 'cozinha', `tomada no balcão pertence à cozinha (${tom && `${tom.id} ${tom.comodo} ${tom.alturaCm} cm`})`);
  const cx = `cx-${tom?.id}`;

  // Quadro (por sim, na parede da sala) e o conduite pela mira: quadro -> tomada do balcao (pelo piso).
  const pd = await sim(() => window.sim.fase.geometria.padrao);
  const rq = await sim(({ z }) => window.sim.quadro(12, 7.5, 150, z), { z: pd.z + 120 });
  ok(rq === 'ok', `quadro de 12 módulos na parede da sala (${rq})`);
  const q = await sim(() => {
    const f = window.sim.faseAgora().geometria.quadro;
    const n = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] }[f.voltadoPara];
    return { pos: { x: f.x + n[0] * f.profundidadeCm, y: f.yCentroCm, z: f.z + n[2] * f.profundidadeCm }, normal: { x: n[0], y: 0, z: n[2] } };
  });
  await sim(() => window.sim.item('eletroduto:25', 3));
  await page.keyboard.press('Digit4');
  await olhar(q.pos, q.normal, 70);
  await sim(() => window.sim.clicar());
  await olhar(TOMADA.pos, TOMADA.normal);
  await sim(() => window.sim.clicar());
  await espera(300);
  const el = await sim((cx) => window.sim.estado().instalacao.eletrodutos.find((e) => e.ate === cx || e.de === cx), cx);
  // Rodada 11 (VALIDACAO 99): no contrapiso o trecho e reto (diagonal); os pes guardam a normal da parede.
  const noPiso = el?.caminho.filter((p) => p.y < 0).length ?? 0;
  const naLaje = el?.caminho.some((p) => p.y >= 269) ?? true;
  ok(el && noPiso >= 1 && !naLaje, `conduíte quadro → tomada do balcão pelo contrapiso (${el?.id}: ${noPiso} ponto(s) no piso, laje ${naLaje})`);
  const canaletas = await sim(() => {
    let n = 0;
    window.sim.cena.cena3d.getObjectByName('eletrica')?.traverse((o) => { if (o.isMesh && o.material?.color?.getHex?.() === 0x2f2b27) n++; });
    return n;
  });
  ok(canaletas >= 1, `3D: canaleta aberta no contrapiso sob o conduíte (${canaletas})`);

  // Cabo de entrada, geral 2P, C20 e os fios da tomada (por sim) -> energiza.
  await sim(({ cx }) => {
    const s = window.sim;
    s.componente({ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 });
    s.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 });
    s.conduite('PD', [], 'QD', 32);
    const f = (sec, cor, de, ate) => s.fio(sec, cor, de, ate);
    const eF = f(10, 'preto', 'padrao', 'quadro'), eN = f(10, 'azul-claro', 'padrao', 'quadro'), eT = f(10, 'verde-amarelo', 'padrao', 'quadro');
    s.ligarPonta(`${eF}@quadro`, 'dj:Q1:in:1');
    s.ligarPonta(`${eN}@quadro`, 'dj:Q1:in:2');
    // Rodada 16: quadro todo manual (barramentos, padrao e rabichos do geral).
    s.barramento('neutro', 8, 64, -110); s.barramento('terra', 8, 64, -140);
    s.ligarPonta(`${eF}@padrao`, 'mod:padrao:F'); s.ligarPonta(`${eN}@padrao`, 'mod:padrao:N'); s.ligarPonta(`${eT}@padrao`, 'mod:padrao:PE');
    s.ligarPonta(`${eT}@quadro`, 'barra-terra-B2:8');
    s.rabicho(6, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in'); s.rabicho(6, 'azul-claro', 'quadro', 'dj:Q1:out:2', 'barra-neutro-B1:8');
    const tF = f(2.5, 'preto', 'quadro', cx), tN = f(2.5, 'azul-claro', 'quadro', cx);
    s.ligarPonta(`${tF}@quadro`, 'dj:Q2:out');
    s.ligarPonta(`${tF}@${cx}`, `mod:${cx}:F`);
    s.ligarPonta(`${tN}@quadro`, 'barra-neutro-B1:1');
    s.ligarPonta(`${tN}@${cx}`, `mod:${cx}:N`);
    s.acionar('Q1');
    s.acionar('Q2');
  }, { cx });
  await espera(400);
  const en = await sim((id) => window.sim.energia().tomadas[id], tom?.id);
  ok(en?.tensaoV > 150, `a tomada do balcão fica energizada (${Math.round(en?.tensaoV ?? 0)} V)`);

  // Capturas: o balcao com a tomada (da sala, olhando a cozinha) e o conduite no piso.
  // yaw 0 olha para -z, 90 para -x.
  await sim(() => window.sim.posicionar(430, 290, 54, -30));
  await foto('2-balcao-3d-tomada');
  const pe = el.caminho.find((p) => p.y < 0) ?? el.caminho[1];
  await sim(({ x, z }) => window.sim.posicionar(x + 150, z + 110, 54, -38), { x: pe.x, z: pe.z });
  await foto('3-eletroduto-no-piso');
  ok(!erros.length, `sem erros de página (${erros.join(' | ')})`);
} catch (e) {
  ok(false, `exceção: ${e.stack ?? e}`);
}
await browser.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo ok');
process.exit(falhas ? 1 : 0);
