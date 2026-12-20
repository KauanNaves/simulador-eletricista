// QA independente (rodada 4): joga como um jogador e confere pelo estado (?dev=1) e pelo DOM.
// Fora do `npm test`: precisa de Chrome e de um servidor.
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/qa.e2e.mjs pc|toque|pwa [url] [pasta-capturas|-] [secoes]
//   pc    1366x768, mouse e teclado: banheiro inteiro (etapas 1-9, sem sim.exemplo e sem montagem automatica;
//         prancheta e bancada pelo DOM, close com cliques reais), recarregar no meio, erros de proposito,
//         perfil de desempenho; casa nova desenhada no editor (sala em L + banheiro com box, porta, janela,
//         quadro), eletrica (luz+interruptor em 2 comodos, 3 TUG, chuveiro com circuito proprio, DR), teste,
//         recarregar no meio e editar a planta depois. secoes: banheiro,casa (padrao: as duas)
//   toque 844x390, toque pelo CDP: HUD de cada etapa ao alcance, prancheta/bancada, close com pinca e arraste,
//         quadro, editor.
//   pwa   build servido pelo `vite preview`: service worker, offline (CDP), manifest.
// Mira: o Playwright nao trava o ponteiro, entao a mira e forcada (sim.forcarMira) e o "clique com o mouse
// travado" e sim.clicar() (a mesma acao interacao.primaria() do mousedown); teclas (digitos, E, Q, Enter) sao reais.
import { createRequire } from 'node:module';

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
const SECOES = (process.argv[5] || 'banheiro,casa').split(',');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

let falhas = 0;
const lista = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FALHA'} ${msg}`);
  if (!cond) { falhas++; lista.push(msg); }
  return cond;
};
const nota = (msg) => console.log(`  .. ${msg}`);

const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// ---------------------------------------------------------------- utilidades de pagina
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
  // Decape segurando, com timestamp do CDP (o jogo mede pelo timeStamp; no software um quadro leva ~0,5 s).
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
  g.arrastar = async (de, ate) => {
    if (toque) {
      await dedo('touchStart', de);
      for (let i = 1; i <= 10; i++) await dedo('touchMove', { x: de.x + ((ate.x - de.x) * i) / 10, y: de.y + ((ate.y - de.y) * i) / 10 });
      await espera(60); await dedo('touchEnd');
    } else {
      await page.mouse.move(de.x, de.y); await page.mouse.down(); await page.mouse.move(ate.x, ate.y, { steps: 10 }); await espera(60); await page.mouse.up();
    }
    await espera(300);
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
  g.etapa = () => sim(() => window.sim.jogo.estado.etapa);
  /** Fica de frente para o ponto (cm): parede (normal horizontal) ou laje (normal y -1). */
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
  g.usar = async () => {
    if (toque) await g.botao('.toque-acao'); else await page.keyboard.press('KeyE');
  };
  g.irEUsar = async (pos, normal, distCm = 75) => {
    await g.olharPara(pos, normal, distCm);
    await g.usar();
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
    ok(dec >= 10 && dec <= 12, `${tag}: ${fio} descascado ${dec} mm (ideal 10-12)`);
    await g.ferramenta('mao');
    await g.tocar(await g.alvo('borne', borne));
    await g.ferramenta('chave');
    await g.segurar(await g.alvo('parafuso', borne), 850);
    const m = await g.montagem();
    const l = (onde === 'quadro' ? m.quadro : m.caixas[onde]).ligacoes.find((k) => k.fio === fio);
    return ok(l?.borne === borne && l.apertado, `${tag}: ${fio} ligado e apertado em ${borne}`);
  };
  /** Segura E (tecla real) ate cond() ou o tempo acabar. */
  g.segurarEAte = async (cond, arg, maxMs = 12000) => {
    await page.keyboard.down('KeyE');
    const t0 = Date.now();
    let feito = false;
    while (Date.now() - t0 < maxMs && !(feito = await sim(cond, arg))) await espera(250);
    await page.keyboard.up('KeyE');
    await espera(200);
    return feito;
  };
  g.quadro = () => sim(() => {
    const f = window.sim.jogo.fase.geometria.quadro;
    const n = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] }[f.voltadoPara];
    return { pos: { x: f.x + n[0] * f.profundidadeCm, y: f.yCentroCm, z: f.z + n[2] * f.profundidadeCm }, normal: { x: n[0], y: 0, z: n[2] } };
  });
  g.esperarSim = () => page.waitForFunction(() => window.sim && (!matchMedia('(pointer: coarse)').matches || window.sim.toque()), null, { timeout: 20000 });
  return g;
}

// ---------------------------------------------------------------- banheiro (PC, como jogador)
const PONTOS_BANHEIRO = [ // tecla da ferramenta, alvo (cm) e normal da superficie
  { tipo: 'chuveiro', tecla: 'Digit4', pos: { x: 45, y: 220, z: 0 }, normal: { x: 0, y: 0, z: 1 }, caixa: 'Digit2' },
  { tipo: 'tomada', tecla: 'Digit1', pos: { x: 200, y: 120, z: 170 }, normal: { x: -1, y: 0, z: 0 }, caixa: 'Digit1' },
  { tipo: 'luz', tecla: 'Digit3', pos: { x: 100, y: 270, z: 125 }, normal: { x: 0, y: -1, z: 0 }, caixa: 'Digit3' },
  { tipo: 'interruptor', tecla: 'Digit2', pos: { x: 185, y: 120, z: 250 }, normal: { x: 0, y: 0, z: -1 }, caixa: 'Digit1' },
];
const CAIXAS_BANHEIRO = [
  { cx: 'cx-tomada-1', item: 'tomada-20', tipo: 'tomada', fios: [['C2:fase:0', 'F'], ['C2:neutro:0', 'N'], ['C2:terra:0', 'PE']] },
  { cx: 'cx-interruptor-1', item: 'interruptor-simples', tipo: 'interruptor-simples', fios: [['C1:fase:0', 'L'], ['C1:retorno:0', 'R']] },
  { cx: 'cx-luz-1', item: 'bocal', tipo: 'bocal', fios: [['C1:retorno:0', 'F'], ['C1:neutro:0', 'N']] },
  { cx: 'cx-chuveiro-1', item: 'chuveiro', tipo: 'chuveiro', fios: [['C3:fase:0', 'F'], ['C3:neutro:0', 'N'], ['C3:terra:0', 'PE']] },
];
const TRILHO_BANHEIRO = [
  { categoria: 'dr', item: 'dr-40', pos: 0, largura: 2 },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-10', pos: 2, largura: 1, circuito: 'C1' },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-16', pos: 3, largura: 1, circuito: 'C2' },
  { categoria: 'disjuntor', item: 'disjuntor-1-C-32', pos: 4, largura: 1, circuito: 'C3' },
];

async function banheiroPc(g) {
  const { page, sim, espera } = g;
  const tag = 'banheiro';
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-iniciar');
  await espera(800);
  // Desempenho: perfil escolhido no Chrome de software.
  const d = await sim(() => window.sim.cena.desempenho.info());
  ok(d.perfil === 'baixa', `desempenho: perfil em software = ${d.perfil} (motivo: ${d.motivo}; gpu: ${d.gpu}; pixelRatio ${d.pixelRatio})`);
  // Etapa 1: pedido -> Comecar a marcar pontos (botao real).
  ok(await sim(() => !document.querySelector('#hud .modal').hidden), `${tag}: pedido do cliente aberto ao iniciar`);
  await g.botao('#hud .modal .modal-rodape .botao:not(.secundario)');
  ok((await g.etapa()) === 1, `${tag}: etapa 2 (Marcar pontos) depois do pedido`);
  await sim(() => window.sim.forcarMira(true));

  // Etapa 2: tecla da ferramenta + mira + clique.
  for (const p of PONTOS_BANHEIRO) {
    await page.keyboard.press(p.tecla);
    await g.olharPara(p.pos, p.normal, 80);
    const alvo = await sim(() => { const a = window.sim.alvo(); return a ? { tipo: a.tipo, ok: a.valido ?? a.ok, motivo: a.motivo ?? a.erro } : null; });
    await sim(() => window.sim.clicar());
    await espera(200);
    const pt = await sim((t) => window.sim.jogo.estado.instalacao.pontos.find((k) => k.tipo === t), p.tipo);
    const dist = pt ? Math.hypot(pt.posicao.x - p.pos.x, pt.posicao.y - p.pos.y, pt.posicao.z - p.pos.z) : null;
    ok(pt && dist < 3, `${tag}: ${p.tipo} marcado pela mira (${pt ? `${pt.id} a ${dist.toFixed(1)} cm do alvo, ${pt.alturaCm} cm` : `nada; alvo ${JSON.stringify(alvo)}`})`);
  }
  await page.keyboard.press('Enter');
  await espera(300);
  ok((await g.etapa()) === 2, `${tag}: Enter concluiu Marcar pontos`);

  // Etapa 3: tecla da caixa + mira + segurar E.
  for (const p of PONTOS_BANHEIRO) {
    await page.keyboard.press(p.caixa);
    await g.olharPara(p.pos, p.normal, 80);
    const pid = await sim((t) => window.sim.jogo.estado.instalacao.pontos.find((k) => k.tipo === t)?.id, p.tipo);
    const feito = await g.segurarEAte((id) => !!window.sim.jogo.estado.instalacao.caixas?.find?.((c) => c.pontoId === id) || !!window.sim.jogo.estado.instalacao.pontos.find((k) => k.id === id)?.caixa, pid);
    ok(feito, `${tag}: caixa chumbada em ${pid} segurando E`);
  }
  await page.keyboard.press('Enter');
  await espera(300);
  ok((await g.etapa()) === 3, `${tag}: Enter concluiu Caixinhas`);

  // Etapa 4: eletrodutos pela mira (clique no QD/caixa, passagem na laje).
  const q = await g.quadro();
  const pontoDe = (t) => PONTOS_BANHEIRO.find((k) => k.tipo === t);
  const nEl = () => sim(() => window.sim.jogo.estado.instalacao.eletrodutos.length);
  const clicarEm = async (pos, normal, dist = 80) => {
    await g.olharPara(pos, normal, dist);
    const a = await sim(() => window.sim.alvo()?.tipo ?? null);
    await sim(() => window.sim.clicar());
    await espera(250);
    return a;
  };
  const rotas = [
    { tecla: 'Digit2', nos: [['qd'], ['luz']] },
    { tecla: 'Digit1', nos: [['luz'], ['interruptor']] },
    { tecla: 'Digit1', nos: [['luz'], ['tomada']] },
    { tecla: 'Digit2', nos: [['qd'], ['laje', { x: 45, y: 270, z: 60 }], ['chuveiro']] },
  ];
  for (const r of rotas) {
    const antes = await nEl();
    await page.keyboard.press(r.tecla);
    const alvos = [];
    for (const [no, pos] of r.nos) {
      if (no === 'qd') alvos.push(await clicarEm(q.pos, q.normal, 90));
      else if (no === 'laje') alvos.push(await clicarEm(pos, { x: 0, y: -1, z: 0 }));
      else alvos.push(await clicarEm(pontoDe(no).pos, pontoDe(no).normal));
    }
    ok((await nEl()) === antes + 1, `${tag}: eletroduto ${r.nos.map((n) => n[0]).join(' → ')} traçado pela mira (alvos: ${alvos.join(', ')})`);
  }
  await page.keyboard.press('Enter');
  await espera(300);
  ok((await g.etapa()) === 4, `${tag}: Enter concluiu Eletrodutos (pendências: ${await sim(() => JSON.stringify(window.sim.hud?.pendencias?.() ?? ''))})`);

  // Etapa 5: prancheta pelo DOM.
  if (!(await sim(() => !!document.querySelector('.prancheta:not([hidden])')))) await page.keyboard.press('KeyQ');
  await espera(300);
  ok(await sim(() => !!document.querySelector('.prancheta:not([hidden])')), `${tag}: prancheta aberta na etapa 5`);
  for (const t of ['iluminacao', 'tug', 'tue']) await g.botao(`.prancheta [data-chave="novo-${t}"]`);
  const ids = await sim(() => Object.fromEntries(window.sim.jogo.estado.instalacao.pontos.map((p) => [p.tipo, p.id])));
  const preencher = async (chave, v) => {
    const el = await page.waitForSelector(`.prancheta [data-chave="${chave}"]`);
    await el.fill(String(v));
    await el.press('Enter');
    await espera(150);
  };
  const escolherOp = async (chave, v) => { await page.selectOption(`.prancheta [data-chave="${chave}"]`, String(v)); await espera(150); };
  await preencher(`pot-${ids.luz}`, 100);
  await preencher(`pot-${ids.tomada}`, 600);
  await preencher(`pot-${ids.chuveiro}`, 5500);
  await escolherOp(`circ-${ids.luz}`, 'C1');
  await escolherOp(`circ-${ids.interruptor}`, 'C1');
  await escolherOp(`circ-${ids.tomada}`, 'C2');
  await escolherOp(`circ-${ids.chuveiro}`, 'C3');
  await escolherOp(`cmd-${ids.interruptor}`, ids.luz);
  for (const [c, s, a] of [['C1', '1.5', 10], ['C2', '2.5', 16], ['C3', '4', 32]]) {
    await escolherOp(`secao-${c}`, s);
    await escolherOp(`disj-${c}`, a);
    await g.botao(`.prancheta [data-chave="dr-${c}-geral"]`);
  }
  const circ = await sim(() => window.sim.jogo.estado.instalacao.circuitos.map((c) => `${c.id}:${c.tipo}:${c.secaoMm2}mm2:${c.disjuntorA}A:dr=${c.temDR}/${c.drGeral}`));
  nota(`circuitos: ${circ.join(' ')}`);
  await page.click('.prancheta .pc-rodape .acoes .botao:not(.secundario)');
  await espera(400);
  ok((await g.etapa()) === 5, `${tag}: prancheta concluída pelo botão (circuitos ${circ.join(' ')}; pendências: ${await sim(() => [...document.querySelectorAll('.prancheta .pendencias li')].map((l) => l.textContent).join(' | '))})`);

  // Etapa 6: bancada pelo DOM, puxar segurando E no quadro.
  if (!(await sim(() => !!document.querySelector('.bancada:not([hidden])')))) await page.keyboard.press('KeyQ');
  await espera(300);
  const bancadaAberta = await sim(() => !!document.querySelector('.bancada:not([hidden]), [aria-label*="ancada"]:not([hidden])'));
  ok(bancadaAberta, `${tag}: bancada aberta na etapa 6`);
  const CONDUTORES = { C1: [['fase', 'preto'], ['neutro', 'azul-claro'], ['retorno', 'branco'], ['terra', 'verde-amarelo']], C2: [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']], C3: [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']] };
  const SEC = { C1: '1.5', C2: '2.5', C3: '4' };
  for (const [c, lista] of Object.entries(CONDUTORES)) {
    for (const [i, [f, cor]] of lista.entries()) {
      await g.botao(`[data-chave="add-${c}-${f}"]`);
      await g.botao(`[data-chave="cor-${c}-${i}-${cor}"]`);
      const sel = await page.$(`[data-chave="sec-${c}-${i}"]`);
      if (sel && (await sel.inputValue()) !== SEC[c]) { await sel.selectOption(SEC[c]); await espera(120); }
    }
  }
  const cond = await sim(() => window.sim.jogo.estado.instalacao.circuitos.map((c) => `${c.id}[${c.condutores.map((k) => `${k.funcao}/${k.cor}/${k.secaoMm2}`).join(',')}]`));
  nota(`condutores: ${cond.join(' ')}`);
  await page.keyboard.press('KeyQ'); // ver a obra
  await espera(300);
  for (const [i, c] of ['C1', 'C2', 'C3'].entries()) {
    await page.keyboard.press(`Digit${i + 1}`);
    await g.olharPara(q.pos, q.normal, 90);
    const feito = await g.segurarEAte((cid) => !!window.sim.jogo.estado.instalacao.circuitos.find((k) => k.id === cid)?.puxado, c);
    ok(feito, `${tag}: fios de ${c} puxados segurando E no quadro`);
  }
  await page.keyboard.press('Enter');
  await espera(400);
  ok((await g.etapa()) === 6, `${tag}: Enter concluiu Passar fios`);

  // Etapa 7: close de verdade em cada caixa. Recarrega a pagina no meio (depois da 1a caixa).
  const pontos = await sim(() => Object.fromEntries(window.sim.jogo.estado.instalacao.pontos.map((p) => [`cx-${p.id}`, { pos: p.posicao, normal: p.normal }])));
  let recarregou = false;
  for (const c of CAIXAS_BANHEIRO) {
    const ja = (await g.montagem()).caixas[c.cx];
    if (ja?.fixado) continue;
    await g.irEUsar(pontos[c.cx].pos, pontos[c.cx].normal);
    ok((await g.estadoClose()).onde === c.cx, `${tag}: Usar (E) entrou no close de ${c.cx}`);
    await g.botao(`.close-ui [data-item="${c.item}"]`);
    ok((await g.montagem()).caixas[c.cx]?.modulo?.tipo === c.tipo, `${tag}: módulo ${c.item} na mão`);
    for (const [fio, b] of c.fios) await g.ligarFio(tag, `${fio}@${c.cx}`, `mod:${c.cx}:${b}`);
    await g.botao('.close-ui [data-acao="fixar"]');
    await espera(500);
    if (await page.$('.close-ui [data-acao="espelho"]:not([disabled])')) await g.botao('.close-ui [data-acao="espelho"]');
    const cx = (await g.montagem()).caixas[c.cx];
    ok(cx.fixado && (cx.espelho || c.item === 'bocal'), `${tag}: ${c.cx} parafusada${c.item === 'bocal' ? '' : ' e com espelho'}`);
    await g.sairDoClose();
    if (!recarregou) {
      recarregou = true;
      const antes = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, caixas: JSON.stringify(window.sim.jogo.estado.montagem.caixas) }));
      await espera(1000);
      await page.reload();
      await g.esperarSim();
      const temContinuar = await sim(() => !!document.querySelector('#botao-continuar'));
      ok(temContinuar, `${tag}: depois de recarregar a tela inicial oferece "Continuar obra"`);
      if (temContinuar) await g.botao('#botao-continuar');
      await espera(800);
      await sim(() => window.sim.forcarMira(true));
      const depois = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, caixas: JSON.stringify(window.sim.jogo.estado.montagem.caixas) }));
      ok(depois.etapa === antes.etapa, `${tag}: recarregar no meio da etapa 7 volta na mesma etapa (${depois.etapa})`);
      ok(depois.caixas === antes.caixas, `${tag}: recarregar no meio da etapa 7 mantém a caixa já montada (${c.cx}: antes ${antes.caixas.length} chars, depois ${depois.caixas.length})`);
      if (depois.caixas !== antes.caixas) { // mostra o que se perdeu e refaz a caixa
        const a = JSON.parse(antes.caixas)[c.cx], d = JSON.parse(depois.caixas)[c.cx];
        nota(`perdido no reload: ${JSON.stringify(Object.fromEntries(Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d?.[k])).map((k) => [k, [a[k], d?.[k]]])))}`);
        CAIXAS_BANHEIRO.push(c);
      }
    }
  }
  await page.keyboard.press('Enter');
  await espera(400);
  ok((await g.etapa()) === 7, `${tag}: Enter concluiu Ligar módulos (pendências ${await sim(() => JSON.stringify(window.sim.montagem.pendencias().modulos.map((p) => p.texto)))})`);

  // Etapa 8: quadro em close: arrastar DR e disjuntores, ligar 9 fios, etiquetar, tampa.
  await g.irEUsar(q.pos, q.normal, 70);
  ok((await g.estadoClose()).onde === 'quadro', `${tag}: Usar entrou no close do quadro`);
  for (const t of TRILHO_BANHEIRO) {
    await g.botao(`.close-ui [data-categoria="${t.categoria}"]`);
    const el = await page.waitForSelector(`.close-ui [data-item="${t.item}"]`);
    const r = await el.boundingBox();
    const centros = (await g.estadoClose()).trilho;
    const a = centros[t.pos], b = centros[t.pos + t.largura - 1];
    await g.arrastar({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    ok((await g.montagem()).quadro.trilho.some((k) => k.posicao === t.pos), `${tag}: ${t.item} arrastado até a posição ${t.pos}`);
  }
  const idEm = async (p) => (await g.montagem()).quadro.trilho.find((k) => k.posicao === p)?.componente.id;
  let furo = 0;
  for (const t of TRILHO_BANHEIRO.filter((k) => k.circuito)) {
    furo++;
    const id = await idEm(t.pos);
    await g.ligarFio(tag, `${t.circuito}:fase:0@quadro`, `dj:${id}:out`);
    await g.ligarFio(tag, `${t.circuito}:neutro:0@quadro`, `barra-neutro:${furo}`);
    await g.ligarFio(tag, `${t.circuito}:terra:0@quadro`, `barra-terra:${furo}`);
  }
  await g.ferramenta('etiqueta');
  for (const t of TRILHO_BANHEIRO) {
    await g.tocar(await g.alvo('componente', await idEm(t.pos)));
    // Rodada 11 C: a etiqueta virou campo de texto com sugestoes (.etq-editor); o circuito (C1...) ou GERAL vale.
    const campo = await page.waitForSelector('.etq-editor .etq-campo', { state: 'visible', timeout: 5000 });
    await campo.fill(t.circuito ?? 'GERAL');
    await g.botao('.etq-editor .etq-botoes .botao:not(.secundario)');
  }
  ok(Object.keys((await g.montagem()).quadro.etiquetas).length === 4, `${tag}: 4 etiquetas`);
  await g.botao('.close-ui [data-acao="fechar-tampa"]');
  await espera(600);
  ok((await g.montagem()).quadro.tampa, `${tag}: tampa fechada`);
  await g.sairDoClose();
  await page.keyboard.press('Enter');
  await espera(400);
  ok((await g.etapa()) === 8, `${tag}: Enter concluiu Montar quadro (pendências ${await sim(() => JSON.stringify(window.sim.montagem.pendencias().quadro.map((p) => p.texto)))})`);

  // Etapa 9: liga o geral e os disjuntores (o mesmo que clicar neles no quadro do teste).
  await sim(() => window.sim.ligarTudo());
  await espera(500);
  const r = await sim(() => ({ aprovado: window.sim.resultado().aprovado, falhas: window.sim.resultado().falhas.map((f) => `${f.regra}:${f.mensagem}`), avisos: window.sim.resultado().avisos.map((a) => a.regra), luzes: window.sim.efeitos().luzesAcesas }));
  ok(r.aprovado, `${tag}: teste aprovado jogando tudo (falhas: ${r.falhas.join(' | ')})`);
  ok(r.luzes.includes('luz-1'), `${tag}: lâmpada acesa`);
  nota(`avisos: ${[...new Set(r.avisos)].join(', ')}`);
  await page.keyboard.press('Enter');
  await espera(600);
  const res = await sim(() => ({ aberto: !!document.querySelector('.resultado:not([hidden])'), texto: document.querySelector('.resultado')?.textContent.slice(0, 160) }));
  ok(res.aberto, `${tag}: Enter abre o resultado (${res.texto})`);

  // ---------- erros de proposito (a partir da obra aprovada) ----------
  await sim(() => { window.__base = structuredClone(window.sim.jogo.estado); });
  const erro = async (nome, regraEsperada, fn) => {
    const out = await sim(async ({ src }) => {
      const s = window.sim;
      s.jogo.aplicar(() => structuredClone(window.__base));
      const m = s.montagem;
      const ret = new Function('s', 'm', src)(s, m);
      const res = s.resultado();
      return { ret, aprovado: res.aprovado, regras: [...new Set(res.falhas.map((f) => f.regra))], msgs: res.falhas.map((f) => f.mensagem).slice(0, 3) };
    }, { src: fn });
    ok(!out.aprovado && out.regras.includes(regraEsperada), `erro de propósito "${nome}": teste acusa ${regraEsperada} (falhas: ${out.regras.join(', ') || 'nenhuma'}${out.ret ? `; ${out.ret}` : ''})`);
    return out;
  };
  // refaz uma caixa do zero com as ligacoes dadas: [fio, borne, mm, apertar]
  const refazer = `
    const refazer = (cx, modulo, ligs) => {
      m.removerModulo(cx); m.colocarModulo(cx, modulo);
      for (const [f, b, mm, ap] of ligs) { m.decapar(f + '@' + cx, mm); m.ligar(f + '@' + cx, 'mod:' + cx + ':' + b); if (ap) m.apertar('mod:' + cx + ':' + b); }
      m.fixar(cx); m.espelho(cx);
      return JSON.stringify(s.jogo.estado.montagem.caixas[cx].ligacoes.map((l) => l.fio.split('@')[0] + '>' + l.borne.split(':').pop() + (l.apertado ? '' : '(solto)')));
    };`;
  await erro('fio mal descascado (3 mm)', 'montagem_decape', `${refazer} return refazer('cx-tomada-1', { tipo: 'tomada', correnteA: 20 }, [['C2:fase:0','F',3,true],['C2:neutro:0','N',11,true],['C2:terra:0','PE',11,true]]);`);
  await erro('borne frouxo', 'montagem_aperto', `${refazer} return refazer('cx-tomada-1', { tipo: 'tomada', correnteA: 20 }, [['C2:fase:0','F',11,true],['C2:neutro:0','N',11,false],['C2:terra:0','PE',11,true]]);`);
  await erro('neutro no interruptor', 'montagem_interruptor', `${refazer} return refazer('cx-interruptor-1', { tipo: 'interruptor-simples' }, [['C1:fase:0','L',11,true],['C1:neutro:0','R',11,true]]);`);
  const dj = await erro('disjuntor de 32 A no fio de 1,5 mm² (C1)', 'fio_aquecimento', `
    m.tampa(false);
    const q = s.jogo.estado.montagem.quadro;
    const id = Object.entries(q.etiquetas).find(([, c]) => c === 'C1')[0];
    const pos = q.trilho.find((k) => k.componente.id === id).posicao;
    m.removerComponente(id);
    m.encaixar({ tipo: 'disjuntor', polos: 1, correnteA: 32, curva: 'C' }, pos);
    const novo = s.jogo.estado.montagem.quadro.trilho.find((k) => k.posicao === pos).componente;
    m.decapar('C1:fase:0@quadro', 11); m.ligar('C1:fase:0@quadro', 'dj:' + novo.id + ':out'); m.apertar('dj:' + novo.id + ':out');
    m.etiquetar(novo.id, 'C1'); m.tampa(true);
    return 'instalado ' + JSON.stringify(m.instalacao().instalacao?.circuitos?.find?.((c) => c.id === 'C1')?.disjuntorA ?? s.montagem.instalacao().circuitos?.find?.((c) => c.id === 'C1')?.disjuntorA);`);
  nota(`disjuntor maior: mensagens ${JSON.stringify(dj.msgs)}`);
  await erro('sem DR (banheiro)', 'dr_area_molhada', `
    m.tampa(false);
    const dr = s.jogo.estado.montagem.quadro.trilho.find((k) => k.componente.tipo === 'dr').componente.id;
    m.removerComponente(dr); m.tampa(true);
    return 'trilho ' + s.jogo.estado.montagem.quadro.trilho.map((k) => k.componente.tipo + (k.componente.correnteA ?? '')).join(',');`);
  await sim(() => window.sim.jogo.aplicar(() => structuredClone(window.__base)));
  ok(await sim(() => window.sim.resultado().aprovado), `${tag}: obra volta aprovada depois dos erros`);
}

// ---------------------------------------------------------------- casa (PC): editor -> eletrica -> teste -> editar
async function desenharPlanta(g, tag) {
  const { page, sim, espera } = g;
  const tela = (x, z) => sim(({ x, z }) => window.sim.casa.editor.telaDe(x, z), { x, z });
  const clique = async (x, z) => { const p = await tela(x, z); await g.tocar(p); };
  const ferr = (id) => g.botao(`.ed-ferramentas [data-ferramenta="${id}"]`);
  const chip = async (texto, raiz = '.ed-opcoes') => {
    const el = page.locator(`${raiz} .ed-chip`, { hasText: texto }).first();
    if (g.toque) await el.tap(); else await el.click();
    await espera(200);
  };
  await ferr('parede');
  await chip('Externa 15');
  for (const [x, z] of [[0, 0], [600, 0], [600, 300], [200, 300], [200, 500], [0, 500], [0, 0]]) await clique(x, z);
  await chip('Interna 12');
  await clique(400, 0);
  await clique(400, 300);
  await clique(400, 300); // toca de novo no ultimo ponto: termina
  const paredes = await sim(() => window.sim.casa.editor.projeto().paredes.map((p) => `${p.x1},${p.z1}-${p.x2},${p.z2}/${p.espessuraCm ?? 'v'}`));
  ok(paredes.length >= 7, `${tag}: paredes desenhadas ponto a ponto (${paredes.join(' ')})`);
  // vista enquadrada de novo (as paredes podem ter mudado o enquadramento)
  await g.botao('.ed-topo [data-acao="enquadrar"]');
  await ferr('porta');
  await chip('Porta 80');
  await clique(100, 500);
  await clique(400, 150);
  await ferr('janela');
  await chip('Basculante');
  await clique(600, 200);
  await ferr('janela');
  await chip('Correr 120');
  await clique(0, 150);
  await ferr('quadro');
  await clique(0, 400);
  await ferr('comodo');
  for (const [x, z, tipo] of [[100, 400, 'Sala'], [500, 150, 'Banheiro']]) {
    await clique(x, z);
    const el = page.locator('.ed-popup .ed-chip', { hasText: tipo }).first();
    if (g.toque) await el.tap(); else await el.click();
    await espera(250);
  }
  await ferr('box');
  await clique(560, 40);
  const an = await sim(() => {
    const a = window.sim.casa.editor.analise();
    return {
      comodos: a.comodos.map((c) => `${c.tipo}:${c.areaM2?.toFixed?.(1)}m2:${c.regiao.interior.length}ret${c.box ? ':box' : ''}`),
      aberturas: a.aberturas.map((x) => `${x.tipo}/${x.modelo}`),
      pend: a.pendencias.map((p) => p.mensagem),
    };
  });
  ok(an.comodos.some((c) => c.startsWith('sala') && /:[2-9]ret/.test(c)) && an.comodos.some((c) => c.startsWith('banheiro') && c.endsWith(':box')),
    `${tag}: sala em L e banheiro com box (${an.comodos.join(' ')})`);
  ok(an.aberturas.filter((x) => x.startsWith('porta')).length === 2 && an.aberturas.some((x) => x.startsWith('janela')) && an.aberturas.some((x) => x.startsWith('quadro')),
    `${tag}: 2 portas, janelas e quadro (${an.aberturas.join(' ')})`);
  ok(an.pend.length === 0, `${tag}: planta sem pendências (${an.pend.join(' | ')})`);
  return an;
}

const PONTOS_CASA = [ // id esperado, tecla, alvo, normal, comodo
  { id: 'luz-1', tecla: 'Digit3', pos: { x: 200, y: 270, z: 150 }, normal: { x: 0, y: -1, z: 0 }, comodo: 'sala' },
  { id: 'interruptor-1', tecla: 'Digit2', pos: { x: 192.5, y: 120, z: 350 }, normal: { x: -1, y: 0, z: 0 }, comodo: 'sala' },
  { id: 'luz-2', tecla: 'Digit3', pos: { x: 500, y: 270, z: 190 }, normal: { x: 0, y: -1, z: 0 }, comodo: 'banheiro' },
  { id: 'interruptor-2', tecla: 'Digit2', pos: { x: 440, y: 120, z: 292.5 }, normal: { x: 0, y: 0, z: -1 }, comodo: 'banheiro' },
  // atras do rack da TV (mobilia automatica): a mira atravessa o movel ate a parede (bug 2 do docs/QA.md)
  { id: 'tomada-1', tecla: 'Digit1', pos: { x: 100, y: 30, z: 7.5 }, normal: { x: 0, y: 0, z: 1 }, comodo: 'sala', atras: 'rackTv' },
  { id: 'tomada-2', tecla: 'Digit1', pos: { x: 7.5, y: 30, z: 250 }, normal: { x: 1, y: 0, z: 0 }, comodo: 'sala' },
  { id: 'tomada-3', tecla: 'Digit1', pos: { x: 592.5, y: 120, z: 260 }, normal: { x: -1, y: 0, z: 0 }, comodo: 'banheiro' },
  // no meio da parede do box, onde fica a ducha da mobilia automatica
  { id: 'chuveiro-1', tecla: 'Digit4', pos: { x: 592.5, y: 220, z: 52.5 }, normal: { x: -1, y: 0, z: 0 }, comodo: 'banheiro', atras: 'chuveiro' },
];

async function marcarCasa(g, tag, pontos) {
  const { page, sim } = g;
  await sim(() => window.sim.forcarMira(true));
  for (const p of pontos) {
    await page.keyboard.press(p.tecla);
    let alvo;
    for (const [pos, normal] of [[p.pos, p.normal], ...(p.alternativas ?? [])]) {
      await g.olharPara(pos, normal, 80);
      alvo = await sim(() => { const a = window.sim.alvo(); return a ? JSON.stringify({ t: a.tipo, v: a.valido, m: a.motivo ?? a.erro }) : 'null'; });
      if (!alvo.includes('"outro"')) break;
      const bloqueio = await sim(({ pos }) => (window.sim.jogo.fase.geometria.moveis ?? []).filter((m) => Math.hypot(m.x - pos.x, m.z - pos.z) < 120).map((m) => `${m.tipo}@${Math.round(m.x)},${Math.round(m.z)} h${m.alturaCm}`), { pos });
      await sim(() => window.sim.clicar());
      await g.espera(200);
      const msg = await sim(() => document.querySelector('#hud .hud-mensagem, #hud [class*="mensagem"]')?.textContent ?? '');
      nota(`${p.id}: mira em ${JSON.stringify(pos)} bate num móvel (${alvo}); móveis perto: ${bloqueio.join(', ')}; clique: "${msg}"`);
      ok(false, `${tag}: ${p.id} não dá para marcar na parede atrás de ${bloqueio[0] ?? 'um móvel'} (mira em "outro")`);
    }
    if (p.atras) {
      const movel = await sim(({ pos, tipo }) => (window.sim.jogo.fase.geometria.moveis ?? []).find((m) => m.tipo === tipo && Math.hypot(m.x - pos.x, m.z - pos.z) < 120), { pos: p.pos, tipo: p.atras });
      ok(!!movel, `${tag}: ${p.id}: há um ${p.atras} da mobília automática na frente da mira (${movel ? `${Math.round(movel.x)},${Math.round(movel.z)}` : 'nenhum'})`);
    }
    await sim(() => window.sim.clicar());
    await g.espera(200);
    const pt = await sim((id) => window.sim.jogo.estado.instalacao.pontos.find((k) => k.id === id), p.id);
    ok(pt && pt.comodo === p.comodo, `${tag}: ${p.id} marcado pela mira em ${pt?.comodo ?? `nada (alvo ${alvo})`}`);
    if (p.atras && pt) {
      const d = Math.hypot(pt.posicao.x - p.pos.x, pt.posicao.y - p.pos.y, pt.posicao.z - p.pos.z);
      ok(d < 2, `${tag}: ${p.id} ficou na parede atrás do ${p.atras}, no ponto mirado (${d.toFixed(1)} cm)`);
    }
  }
}

async function casaPc(g) {
  const { page, sim, espera } = g;
  const tag = 'casa';
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-casa');
  await page.waitForFunction(() => window.sim.casa?.estado().tela === 'lista', null, { timeout: 10000 });
  await g.botao('.projetos [data-acao="nova"]');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await espera(400);
  await desenharPlanta(g, tag);
  if (PASTA) await page.screenshot({ path: `${PASTA}/qa-editor-planta-1366.png` });
  await g.botao('.ed-construir');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'casa' && window.sim.jogo?.fase?.tipo === 'casa', null, { timeout: 20000 });
  await espera(800);
  const faseId = await sim(() => window.sim.jogo.fase.id);
  ok(await sim(() => document.querySelector('#titulo-pedido')?.textContent === 'Modo livre'), `${tag}: Construir abre o Modo livre (${faseId})`);
  await g.botao('#hud .modal .modal-rodape .botao:not(.secundario)');
  ok((await g.etapa()) === 1, `${tag}: etapa 2 (Marcar pontos)`);

  // Marcar metade, recarregar no meio, voltar pela lista de projetos.
  await marcarCasa(g, tag, PONTOS_CASA.slice(0, 4));
  await espera(1000);
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-casa');
  await page.waitForFunction(() => window.sim.casa?.estado().tela === 'lista', null, { timeout: 10000 });
  const nProj = await sim(() => document.querySelectorAll('.projetos .projeto').length);
  ok(nProj === 1, `${tag}: projeto novo salvo na lista (${nProj})`);
  await g.botao('.projetos .projeto [data-acao="abrir"]');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await g.botao('.ed-construir');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'casa' && window.sim.jogo?.fase?.tipo === 'casa', null, { timeout: 20000 });
  await espera(800);
  const volta = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, pontos: window.sim.jogo.estado.instalacao.pontos.map((p) => p.id), modal: !document.querySelector('#hud .modal').hidden }));
  ok(volta.etapa === 1 && volta.pontos.length === 4, `${tag}: recarregar no meio de Marcar pontos volta com os 4 pontos (${JSON.stringify(volta)})`);
  if (volta.modal) await g.botao('#hud .modal .modal-rodape .botao:not(.secundario)');
  if (volta.etapa !== 1) await sim(() => window.sim.etapa('marcar-pontos'));
  await marcarCasa(g, tag, volta.pontos.length === 4 ? PONTOS_CASA.slice(4) : PONTOS_CASA.filter((p) => !volta.pontos.includes(p.id)));
  const resumo = await sim(() => [...document.querySelectorAll('.hud-pedido .lista-livre li')].map((li) => li.textContent));
  nota(`resumo do modo livre: ${resumo.join(' | ')}`);
  await page.keyboard.press('Enter');
  await espera(300);
  ok((await g.etapa()) === 2, `${tag}: Marcar pontos concluída`);

  // Etapas 3-6 por codigo (o banheiro ja jogou essas etapas pela interface).
  const e36 = await sim(() => {
    const s = window.sim;
    const P = s.jogo.estado.instalacao.pontos;
    for (const p of P) s.chumbarCaixa(p.id, p.tipo === 'luz' ? 'octogonal' : p.tipo === 'chuveiro' ? '4x4' : '4x2');
    s.concluir();
    const t = (de, ate, d = 20) => s.tracarEletroduto(de, [], ate, d);
    t('QD', 'cx-luz-1'); t('cx-luz-1', 'cx-interruptor-1');
    t('QD', 'cx-luz-2'); t('cx-luz-2', 'cx-interruptor-2');
    t('QD', 'cx-tomada-1'); t('QD', 'cx-tomada-2'); t('QD', 'cx-tomada-3');
    t('QD', 'cx-chuveiro-1', 25);
    const nE = s.jogo.estado.instalacao.eletrodutos.length;
    s.concluir();
    const e4 = s.jogo.estado.etapa;
    for (const [id, va] of [['luz-1', 100], ['luz-2', 100], ['tomada-1', 100], ['tomada-2', 100], ['tomada-3', 600], ['chuveiro-1', 5500]]) s.potencia(id, va);
    for (const t2 of ['iluminacao', 'iluminacao', 'tug', 'tue']) s.criarCircuito(t2);
    const cfg = { C1: [1.5, 10], C2: [1.5, 10], C3: [2.5, 16], C4: [4, 32] };
    for (const [c, [sec, a]] of Object.entries(cfg)) s.atualizarCircuito(c, { secaoMm2: sec, disjuntorA: a, temDR: true, drGeral: true });
    for (const [id, c] of [['luz-1', 'C1'], ['interruptor-1', 'C1'], ['luz-2', 'C2'], ['interruptor-2', 'C2'], ['tomada-1', 'C3'], ['tomada-2', 'C3'], ['tomada-3', 'C3'], ['chuveiro-1', 'C4']]) s.atribuir(id, c);
    s.comando('interruptor-1', 'luz-1');
    s.comando('interruptor-2', 'luz-2');
    s.concluir();
    const e5 = s.jogo.estado.etapa;
    for (const c of ['C1', 'C2', 'C3', 'C4']) {
      const f = c === 'C1' || c === 'C2' ? [['fase', 'preto'], ['neutro', 'azul-claro'], ['retorno', 'branco'], ['terra', 'verde-amarelo']] : [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']];
      for (const [fn, cor] of f) s.condutor(c, fn, cor, cfg[c][0]);
      s.puxar(c);
    }
    s.painel(false);
    s.concluir();
    return { nE, e4, e5, e6: s.jogo.estado.etapa, puxados: s.jogo.estado.instalacao.circuitos.map((c) => !!c.puxado) };
  });
  ok(e36.nE === 8 && e36.e6 === 6, `${tag}: caixas, 8 eletrodutos, 4 circuitos e fios (${JSON.stringify(e36)})`);

  // Etapa 7 pela API (modulo certo em cada caixa); etapa 8: DR + 4 disjuntores.
  const montar = await sim(() => {
    const s = window.sim, m = s.montagem;
    const P = s.jogo.estado.instalacao.pontos;
    const fios = m.fios();
    const MOD = { tomada: 'tomada', interruptor: 'interruptor-simples', luz: 'bocal', chuveiro: 'chuveiro' };
    for (const p of P) {
      const cx = `cx-${p.id}`;
      const aqui = fios.filter((f) => f.onde === cx);
      if (!aqui.length) continue;
      const tipo = MOD[p.tipo];
      m.colocarModulo(cx, tipo === 'tomada' ? { tipo, correnteA: 20 } : { tipo });
      const de = (fn) => aqui.find((k) => k.funcao === fn && k.indice === 0);
      const comandada = P.some((k) => k.tipo === 'interruptor' && k.comandaId === p.id);
      for (const b of m.bornesDaCaixa(cx)) {
        let fio = null;
        if (['fase', 'neutro', 'terra'].includes(b.papel)) fio = de(b.papel);
        else if (b.papel === 'carga') fio = (comandada && de('retorno')) || de('fase');
        else if (b.papel === 'chave') fio = b.nome === 'L' || b.nome === 'C' ? de('fase') : b.nome === 'R' || b.nome === 'R1' ? de('retorno') : null;
        if (fio) { m.decapar(fio.id, 11); m.ligar(fio.id, b.id); m.apertar(b.id); }
      }
      m.fixar(cx); m.espelho(cx);
    }
    const pm = m.pendencias().modulos.map((p) => p.texto);
    s.concluir();
    const e7 = s.jogo.estado.etapa;
    const comp = (c, pos) => { m.encaixar(c, pos); return s.jogo.estado.montagem.quadro.trilho.find((k) => k.posicao === pos)?.componente.id; };
    const dr = comp({ tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }, 0);
    m.etiquetar(dr, 'geral');
    const cfg = [['C1', 10], ['C2', 10], ['C3', 16], ['C4', 32]];
    cfg.forEach(([c, a], i) => {
      const id = comp({ tipo: 'disjuntor', polos: 1, correnteA: a, curva: 'C' }, 2 + i);
      m.etiquetar(id, c);
      for (const [fn, borne] of [['fase', `dj:${id}:out`], ['neutro', `barra-neutro:${i + 1}`], ['terra', `barra-terra:${i + 1}`]]) {
        const f = `${c}:${fn}:0@quadro`; m.decapar(f, 11); m.ligar(f, borne); m.apertar(borne);
      }
    });
    m.tampa(true);
    const pq = m.pendencias().quadro.map((p) => p.texto);
    s.concluir();
    return { pm, pq, e7, e8: s.jogo.estado.etapa, trilho: s.jogo.estado.montagem.quadro.trilho.map((k) => `${k.posicao}:${k.componente.tipo}${k.componente.correnteA}`) };
  });
  ok(montar.e7 === 7 && montar.e8 === 8, `${tag}: módulos e quadro com DR montados (${JSON.stringify(montar)})`);
  // uma caixa do banheiro da casa no close de verdade, so para conferir que entra e mostra os fios
  const cxT = PONTOS_CASA.find((p) => p.id === 'tomada-3');
  await sim(() => window.sim.etapa('modulos'));
  await espera(300);
  await g.irEUsar(cxT.pos, cxT.normal);
  const ec = await g.estadoClose();
  ok(ec.onde === 'cx-tomada-3', `${tag}: Usar entra no close da tomada do banheiro da casa já montada (${ec.alvos.length} alvos)`);
  await g.sairDoClose();
  await sim(() => window.sim.etapa('testar'));
  await sim(() => window.sim.ligarTudo());
  await espera(500);
  const res = await sim(() => ({ aprovado: window.sim.resultado().aprovado, falhas: window.sim.resultado().falhas.map((f) => `${f.regra}:${f.mensagem}`), avisos: [...new Set(window.sim.resultado().avisos.map((a) => a.regra))], luzes: window.sim.efeitos().luzesAcesas }));
  ok(res.aprovado, `${tag}: teste aprovado (falhas: ${res.falhas.join(' | ')})`);
  ok(res.luzes.includes('luz-1') && res.luzes.includes('luz-2'), `${tag}: as 2 lâmpadas acendem (${res.luzes.join(',')})`);
  nota(`avisos casa: ${res.avisos.join(', ')}`);
  // erro: tirar o DR -> banheiro sem DR
  const semDr = await sim(() => {
    const s = window.sim, m = s.montagem;
    const base = structuredClone(s.jogo.estado);
    m.tampa(false);
    m.removerComponente(s.jogo.estado.montagem.quadro.trilho.find((k) => k.componente.tipo === 'dr').componente.id);
    m.tampa(true);
    const r = s.resultado();
    const out = { aprovado: r.aprovado, regras: [...new Set(r.falhas.map((f) => `${f.regra}@${f.circuitoId ?? f.pontoId ?? ''}`))] };
    s.jogo.aplicar(() => base);
    return out;
  });
  ok(!semDr.aprovado && semDr.regras.some((r) => r.startsWith('dr_area_molhada')), `${tag}: sem DR o teste acusa o banheiro da casa (${semDr.regras.join(', ')})`);
  await sim(() => window.sim.salvarAgora());

  // ---------- editar a planta: (a) janela nova na sala -> eletrica intacta ----------
  const antesEd = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, pontos: window.sim.jogo.estado.instalacao.pontos.length, el: window.sim.jogo.estado.instalacao.eletrodutos.length, trilho: window.sim.jogo.estado.montagem.quadro.trilho.length }));
  await sim(() => window.sim.casa.editarPlanta());
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await espera(400);
  await g.botao('.ed-ferramentas [data-ferramenta="janela"]');
  await page.locator('.ed-opcoes .ed-chip', { hasText: 'Basculante' }).first().click();
  const pj = await sim(() => window.sim.casa.editor.telaDe(300, 0));
  await g.tocar(pj);
  await g.botao('.ed-construir');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'casa' && window.sim.jogo?.fase?.tipo === 'casa', null, { timeout: 20000 });
  await espera(800);
  const aposA = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, pontos: window.sim.jogo.estado.instalacao.pontos.length, el: window.sim.jogo.estado.instalacao.eletrodutos.length, trilho: window.sim.jogo.estado.montagem.quadro.trilho.length, janelas: window.sim.jogo.fase.geometria.aberturas.filter((a) => a.tipo === 'janela').length, aviso: document.querySelector('#hud .hud-aviso, #hud [role="status"]')?.textContent ?? '' }));
  ok(aposA.janelas === 3 && aposA.pontos === antesEd.pontos && aposA.el === antesEd.el && aposA.trilho === antesEd.trilho && aposA.etapa === antesEd.etapa,
    `${tag}: janela nova na sala não mexe na elétrica (antes ${JSON.stringify(antesEd)}, depois ${JSON.stringify(aposA)})`);

  // ---------- (b) parede leste do banheiro empurrada 20 cm: pontos dela saem com aviso ----------
  await sim(() => window.sim.casa.editarPlanta());
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await espera(400);
  await g.botao('.ed-ferramentas [data-ferramenta="selecionar"]');
  const v1 = await sim(() => window.sim.casa.editor.telaDe(600, 0));
  const v2 = await sim(() => window.sim.casa.editor.telaDe(640, 0));
  await g.arrastar(v1, v2);
  const pb = await sim(() => ({ paredes: window.sim.casa.editor.projeto().paredes.filter((p) => p.x1 >= 600 || p.x2 >= 600).map((p) => `${p.x1},${p.z1}-${p.x2},${p.z2}`), pend: window.sim.casa.editor.estado().pendencias.map((p) => p.mensagem) }));
  nota(`parede leste depois do arraste: ${pb.paredes.join(' ')}; pendências: ${pb.pend.join(' | ')}`);
  await g.botao('.ed-construir');
  const construiu = await page.waitForFunction(() => window.sim.casa.estado().tela === 'casa' && window.sim.jogo?.fase?.tipo === 'casa', null, { timeout: 20000 }).then(() => true, () => false);
  await espera(800);
  if (construiu) {
    const aposB = await sim(() => ({
      etapa: window.sim.jogo.estado.etapa, el: window.sim.jogo.estado.instalacao.eletrodutos.length, pontos: window.sim.jogo.estado.instalacao.pontos.map((p) => p.id),
      texto: [...document.querySelectorAll('#hud *')].filter((e) => e.children.length === 0 && /planta|mudou|tirad|removid|saíram|fora/i.test(e.textContent)).map((e) => e.textContent.trim()).slice(0, 3),
    }));
    const sairam = PONTOS_CASA.filter((p) => !aposB.pontos.includes(p.id)).map((p) => p.id);
    ok(sairam.includes('tomada-3') && sairam.includes('chuveiro-1') && aposB.etapa === 1,
      `${tag}: parede movida tira os pontos dela e volta para Marcar pontos (saíram ${sairam.join(',') || 'nenhum'}; etapa ${aposB.etapa})`);
    const nAviso = Number(aposB.texto.join(' ').match(/(\d+) eletroduto/)?.[1]);
    ok(nAviso === antesEd.el - aposB.el, `${tag}: o aviso conta os eletrodutos que saíram (aviso ${nAviso}; de fato ${antesEd.el - aposB.el})`);
    ok(aposB.texto.length > 0, `${tag}: aviso da planta editada na tela (${aposB.texto.join(' | ')})`);
  } else ok(false, `${tag}: Construir depois de mover a parede (pendências: ${pb.pend.join(' | ')})`);
}

// ---------------------------------------------------------------- toque (844x390)
async function cenarioToque(g) {
  const { page, sim, espera, cdp } = g;
  const tag = 'toque';
  const W = 844, H = 390;
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await g.esperarSim();
  // tela inicial: botoes cabem
  const ini = await sim(() => [...document.querySelectorAll('#tela-inicial button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height }; }));
  const foraIni = ini.filter((b) => b.y + b.h > H || b.x + b.w > W || b.h < 44);
  ok(!foraIni.length, `${tag}: botões da tela inicial dentro da tela e ≥ 44 px (${JSON.stringify(foraIni)})`);
  await g.botao('#botao-iniciar');
  await espera(800);
  ok(await sim(() => window.sim.toque()), `${tag}: modo toque ligado`);
  // pedido: rodape alcancavel
  const ped = await sim(() => { const b = document.querySelector('#hud .modal .modal-rodape .botao:not(.secundario)'); const r = b.getBoundingClientRect(); return { y2: r.bottom, x2: r.right, h: r.height }; });
  ok(ped.y2 <= H && ped.x2 <= W, `${tag}: botão "Começar" do pedido visível (${JSON.stringify(ped)})`);
  await g.botao('#hud .modal .modal-rodape .botao:not(.secundario)');
  // sim.exemplo() sempre parte de uma obra limpa (aplicado um por cima do outro aqui); sem exemplo, volta ao estado inicial
  await sim(() => { window.__s0 = structuredClone(window.sim.jogo.estado); window.__ex = (ex, et) => { if (ex) window.sim.exemplo(ex); else window.sim.jogo.aplicar(() => structuredClone(window.__s0)); window.sim.etapa(et); }; });

  const botoesHud = () => sim(({ W, H }) => [...document.querySelectorAll('#hud button, #hud [role="button"]')]
    .filter((b) => { const s = getComputedStyle(b); const r = b.getBoundingClientRect(); return b.offsetParent && s.visibility !== 'hidden' && r.width > 0 && !b.closest('[hidden]'); })
    .map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 24), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1 || b.w < 44 || b.h < 44), { W, H });
  const sobrepostos = () => sim(() => {
    const bs = [...document.querySelectorAll('#hud button')].filter((b) => b.offsetParent && !b.closest('[hidden]') && !b.closest('.close-ui .cl-inventario, .close-ui .cl-itens'));
    const rs = bs.map((b) => [b, b.getBoundingClientRect()]);
    const out = [];
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const [a, ra] = rs[i], [b, rb] = rs[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ix > 4 && iy > 4) out.push(`${(a.getAttribute('aria-label') || a.textContent).trim().slice(0, 16)} × ${(b.getAttribute('aria-label') || b.textContent).trim().slice(0, 16)}`);
    }
    return out;
  });
  const ETAPAS = [['marcar-pontos', null], ['caixinhas', 'marcar-pontos'], ['eletrodutos', 'caixinhas'], ['dimensionar', 'eletrodutos'], ['fios', 'dimensionar'], ['modulos', 'fios'], ['quadro', 'modulos'], ['testar', 'quadro']];
  for (const [et, ex] of ETAPAS) {
    await sim(({ et, ex }) => { window.__ex(ex, et); window.sim.painel?.(false); }, { et, ex });
    await espera(400);
    const ruins = await botoesHud();
    const sob = await sobrepostos();
    ok(!ruins.length, `${tag}: HUD de ${et}: botões dentro da tela e ≥ 44 px (${JSON.stringify(ruins)})`);
    ok(!sob.length, `${tag}: HUD de ${et}: sem botões sobrepostos (${sob.join('; ')})`);
    if (et === 'dimensionar' || et === 'fios') {
      await sim(() => window.sim.painel(true));
      await espera(400);
      const p = await sim(({ W, H }) => {
        const pn = document.querySelector('.painel-cheio:not([hidden])');
        if (!pn) return null;
        const acoes = [...pn.querySelectorAll('.pc-rodape button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), y2: Math.round(r.bottom), x2: Math.round(r.right), h: Math.round(r.height) }; });
        const sel = [...pn.querySelectorAll('select, input, button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 36; }).length;
        const rolagens = [...pn.querySelectorAll('[data-rolagem]')].map((r) => `${r.dataset.rolagem}:${r.scrollHeight > r.clientHeight ? 'rola' : 'cabe'}(${r.clientHeight}px)`);
        return { acoes, foraRodape: acoes.filter((a) => a.y2 > H || a.x2 > W), pequenos: sel, rolagens, scrollPagina: document.scrollingElement.scrollWidth > W };
      }, { W, H });
      ok(p && !p.foraRodape.length && !p.scrollPagina, `${tag}: ${et === 'dimensionar' ? 'prancheta' : 'bancada'} com o rodapé (Concluir) alcançável (${JSON.stringify(p?.foraRodape)}; rolagens ${p?.rolagens?.join(' ')})`);
      ok(p && p.pequenos === 0, `${tag}: ${et === 'dimensionar' ? 'prancheta' : 'bancada'}: controles com altura ≥ 36 px (${p?.pequenos} menores)`);
      if (et === 'dimensionar') {
        // "+ Iluminação / + TUG / + TUE" sempre na tela: ao abrir e com a lista rolada até o fim
        const novos = () => sim(({ W, H }) => [...document.querySelectorAll('.prancheta [data-chave^="novo-"]')].map((b) => {
          const r = b.getBoundingClientRect();
          const topo = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { t: b.textContent.trim(), y: Math.round(r.y), y2: Math.round(r.bottom), dentro: r.y >= 0 && r.bottom <= H && r.x >= 0 && r.right <= W && r.height >= 44, visivel: b === topo || b.contains(topo) };
        }), { W, H });
        const n0 = await novos();
        await sim(() => { const c = document.querySelector('.prancheta .pc-corpo'); c.scrollTop = c.scrollHeight; });
        await espera(150);
        const n1 = await novos();
        const ruim = [...n0, ...n1].filter((b) => !b.dentro || !b.visivel);
        ok(n0.length === 3 && !ruim.length, `${tag}: prancheta: botões "+ Iluminação/TUG/TUE" na tela ao abrir e com a lista rolada (${JSON.stringify(n0.map((b) => b.y))} → ${JSON.stringify(n1.map((b) => b.y))}; ${JSON.stringify(ruim)})`);
        await sim(() => { document.querySelector('.prancheta .pc-corpo').scrollTop = 0; });
        if (PASTA) await page.screenshot({ path: `${PASTA}/prancheta-844.png` });
      }
      await sim(() => window.sim.painel(false));
    }
  }

  // ---------- close no toque: caixa da tomada ----------
  await sim(() => window.__ex('fios', 'modulos'));
  await espera(300);
  const pts = await sim(() => Object.fromEntries(window.sim.jogo.estado.instalacao.pontos.map((p) => [`cx-${p.id}`, { pos: p.posicao, normal: p.normal }])));
  await g.irEUsar(pts['cx-tomada-1'].pos, pts['cx-tomada-1'].normal);
  ok((await g.estadoClose()).onde === 'cx-tomada-1', `${tag}: botão Usar entra no close da tomada`);
  const barra = await sim(({ W, H }) => [...document.querySelectorAll('.close-ui button')].filter((b) => b.offsetParent && !b.closest('[hidden]'))
    .map((b) => { const r = b.getBoundingClientRect(); const sc = b.closest('.cl-itens, .cl-inventario, [class*="rolagem"], [class*="itens"]'); return { t: (b.dataset.item || b.dataset.ferramenta || b.dataset.acao || b.textContent).trim().slice(0, 20), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), rola: !!sc && sc.scrollWidth > sc.clientWidth }; })
    .filter((b) => (b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1) && !b.rola || b.h < 44 || b.w < 44), { W, H });
  ok(!barra.length, `${tag}: botões do close da caixa dentro da tela e ≥ 44 px (${JSON.stringify(barra)})`);
  const vaza = await sim(() => [...document.querySelectorAll('.close-ui .cl-ferramenta')].map((b) => { const r = b.getBoundingClientRect(), t = b.querySelector('span').getBoundingClientRect(); return { f: b.dataset.ferramenta, fora: Math.round(Math.max(r.left - t.left, t.right - r.right, r.top - t.top, t.bottom - r.bottom)) }; }).filter((k) => k.fora > 0));
  ok(!vaza.length, `${tag}: rótulos das ferramentas cabem nos botões (${JSON.stringify(vaza)})`);
  await g.botao('.close-ui [data-item="tomada-20"]');
  // pinca (zoom) com dois dedos e arraste de um dedo no vazio (orbita)
  const c0 = await sim(() => window.sim.close.estado());
  const two = (type, a, b) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: a.x, y: a.y, radiusX: 4, radiusY: 4, force: 1 }, { id: 2, x: b.x, y: b.y, radiusX: 4, radiusY: 4, force: 1 }] });
  const cx0 = 422, cy0 = 160;
  await two('touchStart', { x: cx0 - 40, y: cy0 }, { x: cx0 + 40, y: cy0 });
  for (let i = 1; i <= 8; i++) await two('touchMove', { x: cx0 - 40 - i * 15, y: cy0 }, { x: cx0 + 40 + i * 15, y: cy0 });
  await two('touchEnd');
  await espera(500);
  const c1 = await sim(() => window.sim.close.estado());
  ok(c1.distM < c0.distM - 0.01, `${tag}: pinça aproxima no close (dist ${c0.distM.toFixed(3)} → ${c1.distM.toFixed(3)} m, mín ${c1.minM})`);
  await g.ferramenta('mao');
  await g.arrastar({ x: 120, y: 120 }, { x: 260, y: 140 });
  const c2 = await sim(() => window.sim.close.estado());
  ok(Math.abs(c2.yawGraus - c1.yawGraus) > 1 && Math.abs(c2.yawGraus) <= 25.5, `${tag}: arrastar no vazio orbita, limitado a ±25° (yaw ${c1.yawGraus.toFixed(1)} → ${c2.yawGraus.toFixed(1)})`);
  // arrastar a ponta descascada ate o borne (com a vista de volta ao enquadramento inicial: no zoom maximo
  // a ponta e o borne nao cabem juntos na tela)
  await g.sairDoClose();
  await g.irEUsar(pts['cx-tomada-1'].pos, pts['cx-tomada-1'].normal);
  await g.ferramenta('mao');
  await g.tocar(await g.alvo('ponta', 'C2:fase:0@cx-tomada-1'));
  await g.ferramenta('desencapador');
  await g.decaparAte(await g.alvo('ponta', 'C2:fase:0@cx-tomada-1'));
  await g.ferramenta('mao');
  await g.arrastar(await g.alvo('ponta', 'C2:fase:0@cx-tomada-1'), await g.alvo('borne', 'mod:cx-tomada-1:F'));
  const lig = (await g.montagem()).caixas['cx-tomada-1'].ligacoes.find((l) => l.fio === 'C2:fase:0@cx-tomada-1');
  ok(lig?.borne === 'mod:cx-tomada-1:F', `${tag}: arrastar a ponta até o borne F liga o fio (${JSON.stringify(lig)})`);
  await g.ferramenta('chave');
  await g.segurar(await g.alvo('parafuso', 'mod:cx-tomada-1:F'), 900);
  ok((await g.montagem()).caixas['cx-tomada-1'].ligacoes.find((l) => l.fio === 'C2:fase:0@cx-tomada-1')?.apertado, `${tag}: segurar a chave aperta o borne no toque`);
  if (PASTA) await page.screenshot({ path: `${PASTA}/qa-close-caixa-844.png` });
  await g.sairDoClose();

  // ---------- quadro no toque ----------
  await sim(() => window.__ex('modulos', 'quadro'));
  const q = await g.quadro();
  await g.irEUsar(q.pos, q.normal, 70);
  ok((await g.estadoClose()).onde === 'quadro', `${tag}: Usar entra no close do quadro`);
  const tr = await g.estadoClose();
  // pontas soltas espalhadas: >= 44 px CSS entre elas, dentro da tela e acima da barra, rotulos sem se encostar
  const pq = await sim(() => {
    const pts = window.sim.montagemClose.estado().alvos.filter((a) => a.tipo === 'ponta');
    let min = Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    const base = document.querySelector('.close-ui .cl-barra').getBoundingClientRect().top;
    const rot = [...document.querySelectorAll('.cl-marca:not([hidden]) > span')].filter((e) => e.textContent && getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect());
    const sob = [];
    for (let i = 0; i < rot.length; i++) for (let j = i + 1; j < rot.length; j++) {
      const a = rot[i], b = rot[j];
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) sob.push(`${i}x${j}`);
    }
    return { n: pts.length, min: Math.round(min), fora: pts.filter((p) => p.x < 22 || p.x > innerWidth - 22 || p.y < 22 || p.y > base - 22).length, rotulos: rot.length, rotBase: Math.round(Math.max(...rot.map((r) => r.bottom))), base: Math.round(base), sob };
  });
  ok(pq.n === 9 && pq.min >= 44 && !pq.fora, `${tag}: as 9 pontas soltas do quadro a ≥ 44 px umas das outras, na tela (${pq.n} pontas, mín ${pq.min} px, ${pq.fora} fora)`);
  ok(!pq.sob.length && pq.rotBase <= pq.base, `${tag}: rótulos das pontas sem sobreposição e acima da barra (${pq.rotulos} rótulos, ${pq.sob.length} pares sobrepostos, fundo ${pq.rotBase}/${pq.base})`);
  const trFora = tr.trilho.filter((p) => p.x < 0 || p.x > W || p.y < 0 || p.y > H);
  ok(tr.trilho.length === 12 && !trFora.length, `${tag}: as 12 posições do trilho na tela (${trFora.length} fora)`);
  await g.botao('.close-ui [data-categoria="disjuntor"]');
  const it = await page.waitForSelector('.close-ui [data-item="disjuntor-1-C-10"]');
  const ri = await it.boundingBox();
  await g.arrastar({ x: ri.x + ri.width / 2, y: ri.y + ri.height / 2 }, tr.trilho[5]);
  ok((await g.montagem()).quadro.trilho.some((k) => k.posicao === 5), `${tag}: arrastar disjuntor até o trilho no toque`);
  const ocupacao = await sim(({ W, H }) => {
    const ui = document.querySelector('.close-ui');
    const rs = [...ui.querySelectorAll(':scope > *')].filter((e) => e.offsetParent && !e.hidden).map((e) => { const r = e.getBoundingClientRect(); return { c: e.className, y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width) }; });
    return rs;
  }, { W, H });
  nota(`blocos do close-ui no quadro: ${JSON.stringify(ocupacao)}`);
  // inventario que nao cabe: a lista mostra que rola (classe/seta) e, rolada ate o fim, o ultimo item aparece inteiro
  const inv0 = await sim(() => { const l = document.querySelector('.close-ui .cl-itens'); return { rola: l.scrollWidth > l.clientWidth + 2, seta: l.parentElement.classList.contains('mais-dir') }; });
  await sim(() => { const l = document.querySelector('.close-ui .cl-itens'); l.scrollLeft = l.scrollWidth; });
  await espera(200);
  const inv1 = await sim(() => {
    const l = document.querySelector('.close-ui .cl-itens'), rl = l.getBoundingClientRect();
    const u = [...l.querySelectorAll('.cl-item')].pop().getBoundingClientRect();
    const ac = document.querySelector('.close-ui .cl-acoes').getBoundingClientRect();
    return { inteiro: u.left >= rl.left - 1 && u.right <= rl.right + 1 && u.right <= ac.left, seta: l.parentElement.classList.contains('mais-dir') };
  });
  await sim(() => { document.querySelector('.close-ui .cl-itens').scrollLeft = 0; });
  ok(!inv0.rola || (inv0.seta && inv1.inteiro && !inv1.seta), `${tag}: inventário do quadro indica que rola e o último item aparece inteiro no fim (${JSON.stringify({ inv0, inv1 })})`);
  if (PASTA) await page.screenshot({ path: `${PASTA}/close-quadro-844.png` });
  await g.sairDoClose();

  // ---------- editor no toque ----------
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await g.esperarSim();
  await g.botao('#botao-casa');
  await page.waitForFunction(() => window.sim.casa?.estado().tela === 'lista', null, { timeout: 10000 });
  await g.botao('.projetos [data-acao="nova"]');
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await espera(400);
  const ed = await sim(({ W, H }) => [...document.querySelectorAll('.editor button')].filter((b) => b.offsetParent && !b.closest('[hidden]'))
    .map((b) => { const r = b.getBoundingClientRect(); return { t: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 18), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1 || b.h < 44 || b.w < 44), { W, H });
  ok(!ed.length, `${tag}: botões do editor dentro da tela e ≥ 44 px (${JSON.stringify(ed)})`);
  await desenharPlanta(g, `${tag} editor`);
  if (PASTA) await page.screenshot({ path: `${PASTA}/qa-editor-844.png` });
  ok(await sim(() => document.scrollingElement.scrollWidth <= innerWidth && document.scrollingElement.scrollHeight <= innerHeight + 1), `${tag}: editor sem rolagem da página`);
}

// ---------------------------------------------------------------- PWA
async function cenarioPwa() {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(BASE);
  const href = await page.getAttribute('link[rel="manifest"]', 'href');
  const man = await (await page.request.get(new URL(href, page.url()).href)).json();
  ok(man.orientation === 'landscape', `pwa: manifest orientation ${man.orientation}`);
  ok(man.icons?.length >= 2 && man.icons.some((i) => i.sizes === '192x192') && man.icons.some((i) => i.sizes === '512x512') && man.icons.some((i) => i.purpose?.includes('maskable')), `pwa: ícones 192, 512 e maskable (${man.icons?.map((i) => `${i.sizes}/${i.purpose}`).join(' ')})`);
  for (const i of man.icons ?? []) {
    const r = await page.request.get(new URL(i.src, new URL(href, page.url())).href);
    ok(r.ok() && /image\/png/.test(r.headers()['content-type']), `pwa: ícone ${i.src} servido (${r.status()})`);
  }
  const sw = await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    return reg?.active?.state === 'activated' ? reg.active.scriptURL : false;
  }, null, { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
  ok(!!sw, `pwa: service worker registrado e ativo (${sw})`);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'pwa: página controlada pelo service worker');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.reload();
  await page.waitForSelector('#botao-iniciar', { timeout: 15000 }).catch(() => {});
  ok(await page.evaluate(() => !!document.querySelector('#botao-iniciar')), 'pwa: offline a tela inicial abre');
  await page.tap('#botao-iniciar').catch(() => {});
  const jogou = await page.waitForFunction(() => document.querySelector('#cena canvas') && !document.querySelector('#tela-inicial:not([hidden])'), null, { timeout: 15000 }).then(() => true, () => false);
  ok(jogou, 'pwa: offline o banheiro inicia (canvas 3D)');
  // offline: o modo casa e carregado sob demanda (import dinamico): precisa estar no precache
  await page.goto(`${BASE}${BASE.includes('?') ? '&' : '?'}dev=1`).catch(() => {});
  await page.waitForFunction(() => window.sim, null, { timeout: 15000 }).catch(() => {});
  const casa = await page.evaluate(async () => { try { await window.sim.abrirCasa(); return window.sim.casa?.estado().tela; } catch (e) { return `erro: ${e.message}`; } });
  ok(casa === 'lista', `pwa: offline "Construir casa" abre (${casa})`);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok(!erros.length, `pwa: sem erros na página (${erros.slice(0, 2).join(' | ')})`);
  await ctx.close();
}

// ---------------------------------------------------------------- principal
try {
  if (CENARIO === 'pwa') await cenarioPwa();
  else {
    const g = await abrirContexto(CENARIO === 'toque');
    try {
      if (CENARIO === 'pc') {
        if (SECOES.includes('banheiro')) await banheiroPc(g).catch((e) => ok(false, `banheiro: exceção ${e.message.split('\n')[0]}`));
        if (SECOES.includes('casa')) await casaPc(g).catch((e) => ok(false, `casa: exceção ${e.message.split('\n')[0]}`));
      } else await cenarioToque(g).catch((e) => ok(false, `toque: exceção ${e.message.split('\n')[0]}`));
      ok(!g.erros.length, `${CENARIO}: sem erros na página (${g.erros.slice(0, 3).join(' | ')})`);
    } finally {
      await g.ctx.close();
    }
  }
} catch (e) {
  ok(false, `exceção: ${e.message.split('\n')[0]}`);
}
await browser.close();
console.log(falhas ? `${falhas} falha(s):\n - ${lista.join('\n - ')}` : 'tudo ok');
process.exit(falhas ? 1 : 0);
