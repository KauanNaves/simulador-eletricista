// Ponta a ponta das etapas 7 e 8 em close, SEM exemplo nelas (fora do `npm test`: precisa de Chrome e de um servidor).
// OBSOLETO desde a rodada 6 (tela inicial com o Livre primeiro): a Obra guiada do banheiro e coberta por testes/e2e/qa.e2e.mjs pc <url> - banheiro.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/montagem.e2e.mjs [url] [pasta-capturas] [pc|toque|ambos]
// Chega na etapa 7 com sim.exemplo('fios') e dai em diante joga de verdade: anda ate cada caixa e o quadro, Usar
// (E no PC, botao Usar no toque) entra no close, e cada passo e clique/toque real na tela nas coordenadas que o
// close informa (sim.montagemClose.estado().alvos): escolher o modulo, pegar a ponta, segurar o desencapador,
// tocar no borne, segurar a chave no parafuso, parafusar, espelho; no quadro arrastar DR e disjuntores do
// inventario ate o trilho, ligar os 9 fios, etiquetar e fechar a tampa. Confere pelo estado (sim.jogo.estado,
// sim.resultado()) e termina com o teste aprovado e a lampada acesa. PC 1366x768 (mouse) e celular 844x390 (toque).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const URL_JOGO = process.argv[2] || 'http://localhost:4173/?dev=1';
const PASTA = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
const CENARIO = process.argv[4] || 'ambos';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) falhas++;
  return cond;
};

// Ligacoes certas do banheiro (o que o jogador escolhe).
const CAIXAS = [
  { cx: 'cx-tomada-1', item: 'tomada-20', fios: [['C2:fase:0', 'F'], ['C2:neutro:0', 'N'], ['C2:terra:0', 'PE']] },
  { cx: 'cx-interruptor-1', item: 'interruptor-simples', fios: [['C1:fase:0', 'L'], ['C1:retorno:0', 'R']] },
  { cx: 'cx-luz-1', item: 'bocal', fios: [['C1:retorno:0', 'F'], ['C1:neutro:0', 'N']] },
  { cx: 'cx-chuveiro-1', item: 'chuveiro', fios: [['C3:fase:0', 'F'], ['C3:neutro:0', 'N'], ['C3:terra:0', 'PE']] },
];
const TRILHO = [
  { categoria: 'dr', item: 'dr-40', pos: 0, largura: 2 },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-10', pos: 2, largura: 1, circuito: 'C1' },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-16', pos: 3, largura: 1, circuito: 'C2' },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-32', pos: 4, largura: 1, circuito: 'C3' },
];

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function jogar(modo) {
  const toque = modo === 'toque';
  const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const cdp = toque ? await ctx.newCDPSession(page) : null;
  const cdpPc = toque ? null : await ctx.newCDPSession(page);
  const espera = (ms) => page.waitForTimeout(ms);
  const dedo = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] : [] });
  const tag = toque ? 'toque' : 'pc';

  // ---------- gestos reais ----------
  async function tocar(p) {
    if (toque) {
      await dedo('touchStart', p);
      await espera(40);
      await dedo('touchEnd');
    } else await page.mouse.click(p.x, p.y);
    await espera(220);
  }
  async function segurar(p, ms) {
    if (toque) {
      await dedo('touchStart', p);
      await espera(ms);
      await dedo('touchEnd');
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await espera(ms);
      await page.mouse.up();
    }
    await espera(250);
  }
  /**
   * Segura na ponta com o desencapador 1,25 s (11 mm). Eventos reais no canvas, mas com o timestamp do CDP: no Chrome
   * de software (swiftshader) um quadro leva ~0,5 s e o atraso de entrega viraria mm a mais; o jogo mede pelo
   * timeStamp dos eventos.
   */
  async function decaparAte(p, seg = 1.25) {
    const t = Date.now() / 1000;
    if (toque) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: t, touchPoints: [{ id: 1, x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1 }] });
    else {
      await cdpPc.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, timestamp: t - 0.01 });
      await cdpPc.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1, timestamp: t });
    }
    await espera(seg * 1000 + 100);
    if (toque) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: t + seg, touchPoints: [] });
    else await cdpPc.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1, timestamp: t + seg });
    await espera(250);
  }
  async function arrastar(de, ate) {
    if (toque) {
      await dedo('touchStart', de);
      for (let i = 1; i <= 10; i++) await dedo('touchMove', { x: de.x + ((ate.x - de.x) * i) / 10, y: de.y + ((ate.y - de.y) * i) / 10 });
      await espera(60);
      await dedo('touchEnd');
    } else {
      await page.mouse.move(de.x, de.y);
      await page.mouse.down();
      await page.mouse.move(ate.x, ate.y, { steps: 10 });
      await espera(60);
      await page.mouse.up();
    }
    await espera(300);
  }
  async function botao(seletor) {
    const el = await page.waitForSelector(seletor, { state: 'visible', timeout: 4000 });
    if (toque) await el.tap();
    else await el.click();
    await espera(220);
  }
  const ferramenta = (id) => botao(`.close-ui [data-ferramenta="${id}"]`);
  const estadoClose = () => page.evaluate(() => window.sim.montagemClose.estado());
  async function alvo(tipo, id) {
    for (let i = 0; i < 6; i++) {
      const a = (await estadoClose()).alvos.find((k) => k.tipo === tipo && k.id === id);
      if (a) return { x: a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y: a.y1 != null ? (a.y1 + a.y2) / 2 : a.y };
      await espera(200);
    }
    throw new Error(`alvo ${tipo} ${id} nao esta na tela`);
  }
  const montagem = () => page.evaluate(() => window.sim.jogo.estado.montagem);

  /** Anda ate ficar de frente para o ponto (cm) e entra no close com Usar. */
  async function irEUsar(pos, normal, distCm = 75) {
    await page.evaluate(({ pos, normal, distCm }) => {
      const olho = window.sim.info().alturaOlhosCm;
      let x, z, yaw, pitch;
      if (normal.y === -1) {
        x = pos.x; z = pos.z + 45; yaw = 0;
        pitch = (Math.atan2(pos.y - olho, 45) * 180) / Math.PI;
      } else {
        x = pos.x + normal.x * distCm; z = pos.z + normal.z * distCm;
        yaw = (Math.atan2(normal.x, normal.z) * 180) / Math.PI;
        pitch = (Math.atan2(pos.y - olho, distCm) * 180) / Math.PI;
      }
      window.sim.posicionar(x, z, yaw, pitch);
    }, { pos, normal, distCm });
    await espera(400);
    if (toque) await botao('.toque-acao');
    else await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 6000 });
    await espera(400);
  }
  async function sairDoClose() {
    if (toque) await botao('.close-ui .cl-voltar');
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.sim.close.ativo, null, { timeout: 5000 });
    await espera(300);
  }
  /** Um fio: pega a ponta, descasca segurando, leva ao borne, aperta segurando a chave. */
  async function ligarFio(fio, borne) {
    await ferramenta('mao');
    await tocar(await alvo('ponta', fio));
    if (!ok((await estadoClose()).selecionado === fio, `${tag}: ponta ${fio} na mao`)) return;
    await ferramenta('desencapador');
    await decaparAte(await alvo('ponta', fio));
    const mm = (await montagem());
    const onde = fio.split('@')[1];
    const dec = (onde === 'quadro' ? mm.quadro : mm.caixas[onde]).decapados[fio];
    ok(dec >= 8 && dec <= 14, `${tag}: ${fio} descascado ${dec} mm`);
    await ferramenta('mao');
    await tocar(await alvo('borne', borne));
    await ferramenta('chave');
    await segurar(await alvo('parafuso', borne), 850);
    const m = await montagem();
    const l = (onde === 'quadro' ? m.quadro : m.caixas[onde]).ligacoes.find((k) => k.fio === fio);
    ok(l?.borne === borne && l.apertado, `${tag}: ${fio} ligado e apertado em ${borne}`);
  }

  // ---------- comeco: etapa 7 sem nada montado ----------
  await page.goto(URL_JOGO);
  await page.waitForFunction(() => window.sim && (!matchMedia('(pointer: coarse)').matches || window.sim.toque()));
  if (toque) await page.tap('#botao-iniciar');
  else await page.evaluate(() => window.sim.iniciar());
  await espera(400);
  await page.evaluate(() => {
    window.sim.fecharPedido();
    window.sim.exemplo('fios');
    window.sim.etapa('modulos');
    window.sim.forcarMira(true);
  });
  await espera(300);
  ok(await page.evaluate(() => Object.keys(window.sim.jogo.estado.montagem.caixas).length === 0 && !window.sim.jogo.estado.montagem.quadro.trilho.length), `${tag}: etapa 7 comeca sem montagem`);
  const pontos = await page.evaluate(() => Object.fromEntries(window.sim.jogo.estado.instalacao.pontos.map((p) => [`cx-${p.id}`, { pos: p.posicao, normal: p.normal }])));

  for (const c of CAIXAS) {
    await irEUsar(pontos[c.cx].pos, pontos[c.cx].normal);
    ok((await estadoClose()).onde === c.cx, `${tag}: Usar entrou no close de ${c.cx}`);
    ok(await page.evaluate(() => document.documentElement.classList.contains('em-close') && getComputedStyle(document.querySelector('.hud-faixa')).display === 'none'), `${tag}: HUD normal escondido no close`);
    await botao(`.close-ui [data-item="${c.item}"]`);
    ok((await montagem()).caixas[c.cx]?.modulo?.tipo === c.item.replace(/-\d+$/, '').replace(/^tomada$/, 'tomada'), `${tag}: módulo ${c.item} encaixado`);
    for (const [fio, b] of c.fios) await ligarFio(`${fio}@${c.cx}`, `mod:${c.cx}:${b}`);
    if (PASTA && !toque && c.cx === 'cx-tomada-1') await page.screenshot({ path: `${PASTA}/close-caixa-tomada-1366.png` });
    await botao('.close-ui [data-acao="fixar"]');
    await espera(500);
    if (await page.$('.close-ui [data-acao="espelho"]:not([disabled])')) await botao('.close-ui [data-acao="espelho"]');
    const cx = (await montagem()).caixas[c.cx];
    ok(cx.fixado && (cx.espelho || c.item === 'bocal'), `${tag}: ${c.cx} parafusado${c.item === 'bocal' ? '' : ' e com espelho'}`);
    await sairDoClose();
  }
  // Desfazer: uma acao a mais e o Ctrl+Z / botao volta.
  await page.evaluate(() => window.sim.concluir());
  await espera(300);
  ok(await page.evaluate(() => window.sim.jogo.estado.etapa === 7), `${tag}: etapa 7 concluida (pendências zeradas)`);

  // ---------- etapa 8: quadro ----------
  const q = await page.evaluate(() => {
    const f = window.sim.cena.fase.geometria.quadro;
    const n = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] }[f.voltadoPara];
    return { pos: { x: f.x + n[0] * f.profundidadeCm, y: f.yCentroCm, z: f.z + n[2] * f.profundidadeCm }, normal: { x: n[0], y: 0, z: n[2] } };
  });
  await irEUsar(q.pos, q.normal, 70);
  ok((await estadoClose()).onde === 'quadro', `${tag}: Usar entrou no close do quadro`);
  for (const t of TRILHO) {
    await botao(`.close-ui [data-categoria="${t.categoria}"]`);
    const el = await page.waitForSelector(`.close-ui [data-item="${t.item}"]`);
    const r = await el.boundingBox();
    const centros = (await estadoClose()).trilho;
    const a = centros[t.pos], b = centros[t.pos + t.largura - 1];
    await arrastar({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    ok((await montagem()).quadro.trilho.some((k) => k.posicao === t.pos), `${tag}: ${t.item} arrastado até a posição ${t.pos} do trilho`);
  }
  const idEm = async (p) => (await montagem()).quadro.trilho.find((k) => k.posicao === p).componente.id;
  let furo = 0;
  for (const t of TRILHO.filter((k) => k.circuito)) {
    furo++;
    const id = await idEm(t.pos);
    await ligarFio(`${t.circuito}:fase:0@quadro`, `dj:${id}:out`);
    await ligarFio(`${t.circuito}:neutro:0@quadro`, `barra-neutro:${furo}`);
    await ligarFio(`${t.circuito}:terra:0@quadro`, `barra-terra:${furo}`);
  }
  await ferramenta('etiqueta');
  for (const t of TRILHO) {
    await tocar(await alvo('componente', await idEm(t.pos)));
    // Rodada 11 C: a etiqueta virou campo de texto com sugestoes (.etq-editor); o circuito (C1...) ou GERAL vale.
    const campo = await page.waitForSelector('.etq-editor .etq-campo', { state: 'visible', timeout: 5000 });
    await campo.fill(t.circuito ?? 'GERAL');
    await botao('.etq-editor .etq-botoes .botao:not(.secundario)');
  }
  const et = (await montagem()).quadro.etiquetas;
  ok(Object.keys(et).length === 4 && Object.values(et).includes('geral'), `${tag}: 4 etiquetas (${JSON.stringify(et)})`);
  if (PASTA && !toque) await page.screenshot({ path: `${PASTA}/quadro-montado-1366.png` });
  await botao('.close-ui [data-acao="fechar-tampa"]');
  await espera(700);
  ok((await montagem()).quadro.tampa, `${tag}: tampa fechada`);
  if (PASTA && !toque) await page.screenshot({ path: `${PASTA}/quadro-tampa-1366.png` });
  // Desfazer pelo botao reabre a tampa; fecha de novo.
  await botao('.close-ui .cl-desfazer');
  ok(!(await montagem()).quadro.tampa, `${tag}: Desfazer reabre a tampa`);
  await botao('.close-ui [data-acao="fechar-tampa"]');
  await sairDoClose();
  await page.evaluate(() => window.sim.concluir());
  await espera(300);
  ok(await page.evaluate(() => window.sim.jogo.estado.etapa === 8), `${tag}: etapa 8 concluída`);

  // ---------- etapa 9: liga tudo, quadro do teste com o instalado, luz acende ----------
  await page.evaluate(() => window.sim.ligarTudo());
  await espera(500);
  const r = await page.evaluate(() => ({ aprovado: window.sim.resultado().aprovado, falhas: window.sim.resultado().falhas.map((f) => f.regra), luzes: window.sim.efeitos().luzesAcesas }));
  ok(r.aprovado, `${tag}: teste aprovado (${r.falhas.join(', ')})`);
  ok(r.luzes.includes('luz-1'), `${tag}: lâmpada acesa`);
  ok(await page.evaluate(() => {
    const alvos = new Set();
    window.sim.cena.cena3d.getObjectByName('teste').traverse((o) => o.userData.alvo?.tipo === 'disjuntor' && alvos.add(o.userData.alvo.id));
    return ['geral', 'C1', 'C2', 'C3'].every((k) => alvos.has(k));
  }), `${tag}: quadro do teste com os disjuntores instalados`);
  if (PASTA && !toque) {
    await page.evaluate(() => window.sim.posicionar(160, 200, 39, 36));
    await espera(600);
    await page.screenshot({ path: `${PASTA}/lampada-acesa-1366.png` });
  }
  ok(!erros.length, `${tag}: sem erros na página (${erros.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

try {
  if (CENARIO !== 'toque') await jogar('pc');
  if (CENARIO !== 'pc') await jogar('toque');
} catch (e) {
  console.log('FALHA', e.message);
  falhas++;
}
await browser.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok');
process.exit(falhas ? 1 : 0);
