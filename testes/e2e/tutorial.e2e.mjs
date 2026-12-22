// E2E do tutorial "Primeira instalacao: banheiro" (rodada 22) e das portas que abrem e fecham. Fora do `npm test`.
// Uso: npx vite build && npx vite preview --port 4193 &
//      node testes/e2e/tutorial.e2e.mjs pc|toque [url] [pasta-capturas|-]
//   Tela inicial: "Tutorial · Banheiro" e o primeiro botao do Livre (destacado para quem nunca jogou). O tutorial abre
//   no banheiro pronto, do zero, em 127/220 V (sem a tela de fornecimento), com um cartao de 1 linha no topo (+1
//   controle na tela; no celular recolhido no numero do passo). "Mostrar onde" poe o marcador 3D e a seta na borda.
//   Porta: comeca aberta; a Mao (Usar) fecha e abre com animacao; fechada bloqueia o vao, aberta deixa passar.
//   Joga os 14 passos: a maior parte por window.sim (repetitivo), o quadro (Material + mira), a tomada pela mira, a
//   tomada e os fios dela no quadro com gestos reais no close (descascar, ligar, apertar), o interruptor pela Mao, o
//   testador e o multimetro de verdade; confere que cada passo avanca so pelo estado, a lampada acesa, a conclusao
//   (tempo e custo), "Jogar livre nesta casa" e (pc) o save: recarregar mostra a casa do tutorial e a porta salva.
//   Capturas (pc, pasta no 3o argumento): cartao com Mostrar onde, porta aberta, conclusao com a lampada acesa.
// Mira: o Playwright nao trava o ponteiro; a mira e forcada (sim.forcarMira) e o clique e sim.clicar().
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const CENARIO = process.argv[2] || 'pc';
const BASE = process.argv[3] || 'http://localhost:4193/';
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

async function abrirContexto(toque) {
  const ctx = await browser.newContext(toque ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => (erros.push(e.message), process.env.PILHA && console.log('PILHA', e.stack)));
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
    for (let i = 0; ; i++) {
      const el = await page.waitForSelector(seletor, { state: 'visible', timeout });
      try {
        if (toque) await el.tap(); else await el.click();
        break;
      } catch (e) {
        if (i >= 3 || !/not attached/.test(e.message)) throw e; // a barra do close re-renderizou: tenta de novo
        await espera(120);
      }
    }
    await espera(250);
  };
  g.ferramenta = (id) => g.botao(`.close-ui [data-ferramenta="${id}"]`);
  /** Rodada 19: no celular a barra fica recolhida atras do item atual: abre e escolhe a posicao n (0 a 8). */
  g.slot = async (n) => {
    if (toque && !(await sim(() => window.sim.hud.barraAberta))) await g.botao('.livre-slot.ativo');
    await g.botao(`.livre-slot[data-slot="${n}"]`);
  };
  /** Rodada 19: seletor do rabicho (bitola, cor) e Criar. No celular, o botao Rabicho fica no "Mais". */
  g.rabicho = async (secao, cor) => {
    if (toque && !(await sim(() => !!document.querySelector('.close-ui .cl-mais:not([hidden])')))) await g.botao('.close-ui [data-acao="mais"]');
    await g.botao('.close-ui .cl-acoes [data-acao="rabicho"]');
    await g.botao(`.close-ui .cl-rabicho [data-bitola="${secao}"]`);
    await g.botao(`.close-ui .cl-rabicho [data-cor="${cor}"]`);
    await g.botao('.close-ui .cl-rabicho [data-rabicho="criar"]');
  };
  /** Rodada 21: botao de acao do close (no celular fica no "Mais"). */
  g.acao = async (id) => {
    if (toque && !(await sim(() => !!document.querySelector('.close-ui .cl-mais:not([hidden])')))) await g.botao('.close-ui [data-acao="mais"]');
    await g.botao(`.close-ui .cl-acoes [data-acao="${id}"]`);
  };
  g.estadoClose = () => sim(() => window.sim.montagemClose.estado());
  g.alvo = async (tipo, id) => {
    const vp = page.viewportSize();
    for (let i = 0; i < 8; i++) {
      const a = (await g.estadoClose()).alvos.find((k) => k.tipo === tipo && k.id === id);
      const p = a && { x: a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y: a.y1 != null ? (a.y1 + a.y2) / 2 : a.y };
      // Rodada 20: o toque num borne enquadra a regiao dele (zoom); alvo fora da tela = "Ver tudo", como o jogador faria.
      if (p && (p.x < 8 || p.y < 8 || p.x > vp.width - 8 || p.y > vp.height - 8) && i < 7) {
        await sim(() => window.sim.close.verTudo?.());
        await espera(400);
        continue;
      }
      if (p) return p;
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
    const f = window.sim.faseAgora().geometria.quadro;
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
    const onde = fio.split('@')[1].split('#')[0];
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
  /** Mira na alavanca do componente do quadro ('Q1'...). */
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
  g.foto11 = async (nome) => {
    if (!CAPTURAS11) return;
    await espera(450);
    await page.screenshot({ path: `${CAPTURAS11}/${nome}.png` });
    nota(`captura ${CAPTURAS11}/${nome}.png`);
  };
  /** Mira na ponta de fio desenhada ('F4@quadro'): olha para ela de frente (normal do quadro/caixa). */
  g.mirarPonta = async (id, normal) => {
    for (const d of [40, 32, 50, 26]) {
      const p = await sim((i) => window.sim.posPonta(i), id);
      if (!p) return false;
      await g.olharPara(p, normal, d);
      for (let i = 0; i < 3; i++) {
        const it = await sim(() => window.sim.itemMirado());
        if (it?.tipo === 'fio' && it.id === id) return true;
        await espera(150);
      }
    }
    return false;
  };
  /** Rota boa de obra: trecho vertical saindo/chegando na parede, sem diagonal na parede, curvas <= MAX_CURVAS. */
  g.conferirRota = async (tag, id) => {
    const r = await sim((i) => window.sim.rota(i), id);
    if (!ok(!!r, `${tag}: ${id} existe`)) return;
    const pe = await sim(() => window.sim.fase.peDireitoCm);
    const c = r.caminho;
    let vertical = false, diagonalParede = false;
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1], b = c[i];
      const naParede = !(a.y >= pe - 0.5 && b.y >= pe - 0.5) && !(a.y < 0 && b.y < 0);
      const h = Math.hypot(b.x - a.x, b.z - a.z), v = Math.abs(b.y - a.y);
      if (naParede && h < 0.5 && v > 5) vertical = true;
      if (naParede && h > 0.5 && v > 5) diagonalParede = true;
    }
    ok(vertical && !diagonalParede && r.curvas.curvas <= MAX_CURVAS && !r.curvas.excede,
      `${tag}: ${id} sobe/desce vertical na parede, sem diagonal na parede, ${r.curvas.curvas} curvas (${r.curvas.graus}°) ≤ ${MAX_CURVAS} · ${r.comprimentoM} m`);
  };
  return g;
}

const ALVOS = { quadro: { pos: { x: 125, y: 150, z: 365 }, normal: { x: 0, y: 0, z: -1 } }, luz: { pos: { x: 100, y: 270, z: 125 }, normal: { x: 0, y: -1, z: 0 } }, int: { pos: { x: 185, y: 120, z: 250 }, normal: { x: 0, y: 0, z: -1 } }, tomada: { pos: { x: 200, y: 120, z: 170 }, normal: { x: -1, y: 0, z: 0 } } };

async function tutorial(g) {
  const { page, sim, espera, toque } = g;
  const tag = toque ? 'toque' : 'pc';
  const foto = async (nome) => {
    if (!PASTA || toque) return;
    await espera(500);
    await page.screenshot({ path: `${PASTA}/${nome}.png` });
    nota(`captura ${PASTA}/${nome}.png`);
  };
  const numero = () => sim(() => window.sim.tutorial.progresso().passo + 1);
  const esperarPasso = async (n, msg) => {
    const chegou = await page.waitForFunction((k) => window.sim.tutorial.progresso().passo + 1 >= k, n, { timeout: 6000 }).then(() => true, () => false);
    const e = await sim(() => window.sim.tutorial.estado());
    return ok(chegou && e.numero === n, `${tag}: ${msg} → passo ${e.numero}/${e.total} "${e.curto}"`);
  };
  const t0 = Date.now();
  // Acao do close: o botao visivel (acao principal ou barra) ou, no celular, dentro do "Mais".
  const acaoClose = async (id) => {
    const vis = await sim((k) => [...document.querySelectorAll(`.close-ui [data-acao="${k}"]`)].some((b) => b.offsetParent && !b.closest('[hidden]')), id);
    if (vis) return g.botao(`.close-ui [data-acao="${id}"]:visible`);
    return g.acao(id);
  };
  await page.goto(URL_JOGO);
  await g.esperarSim();
  await sim(() => { localStorage.clear(); localStorage.setItem('simulador-eletricista:dicas-vistas', '1'); });
  await page.reload();
  await g.esperarSim();
  // ---------- tela inicial ----------
  const ini = await sim(() => ({ h2: document.querySelector('#tela-inicial .inicial-modo h2')?.textContent, botoes: [...document.querySelectorAll('.inicial-livre .inicial-botoes button')].map((b) => `${b.id}${b.classList.contains('destaque') ? '*' : ''}`) }));
  ok(ini.h2 === 'Livre' && ini.botoes[0] === 'botao-tutorial*', `${tag}: "Tutorial · Banheiro" é o primeiro botão do Livre, destacado para quem nunca jogou (${ini.botoes.join(' ')})`);
  await g.botao('#botao-tutorial');
  await page.waitForFunction(() => window.sim?.modo === 'livre' && window.sim.tutorial, null, { timeout: 15000 });
  await sim(() => window.sim.forcarMira(true));
  await espera(700);
  const abre = await sim(() => ({ forn: window.sim.fornecimento(), escolha: window.sim.escolhaFornecimento.aberta(), fase: window.sim.fase.id, e: window.sim.tutorial.estado(), portas: window.sim.portas.info(), ctl: window.sim.controlesVisiveis(), cartao: (() => { const r = document.querySelector('.tut-cartao').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), texto: document.querySelector('.tut-cartao').textContent }; })() }));
  ok(abre.forn === 'bi127' && !abre.escolha && abre.fase === 'banheiro-tutorial' && abre.e.numero === 1 && abre.e.total === 14, `${tag}: abre do zero em 127/220 V (sem a tela de fornecimento), save próprio (${abre.fase}), passo 1/14`);
  ok(abre.portas.length === 1 && abre.portas[0].aberta, `${tag}: a porta do banheiro começa aberta (${JSON.stringify(abre.portas)})`);
  const tut = abre.ctl.filter((c) => /^Tutorial/.test(c));
  ok(tut.length === 1 && (toque ? abre.ctl.length <= 5 && abre.cartao.w <= 46 : abre.cartao.h <= 46), `${tag}: só +1 controle na tela (o cartão${toque ? ' recolhido no número do passo' : ' de 1 linha'}: ${abre.cartao.w}×${abre.cartao.h} "${abre.cartao.texto}"; ${abre.ctl.length} controles)`);
  // ---------- Mostrar onde: marcador 3D e seta na borda ----------
  await sim(() => window.sim.posicionar(125, 300, 0, 0)); // de costas para o fundo do corredor (a seta aparece)
  await g.tocar(await sim(() => { const r = document.querySelector('.tut-cartao').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  ok(await sim(() => !document.querySelector('.tut-painel').hidden), `${tag}: tocar no cartão abre a explicação do passo`);
  await g.botao('.tut-onde');
  await espera(500);
  const onde = await sim(() => ({ m: window.sim.tutorial.marcador(), seta: !document.querySelector('.tut-seta').hidden }));
  ok(onde.m.visivel && Math.abs(onde.m.pos.z - 362) < 2 && onde.seta, `${tag}: "Mostrar onde" põe o marcador no alvo (z ${onde.m.pos.z.toFixed(0)}) e, de costas, a seta na borda`);
  await g.olharPara(ALVOS.quadro.pos, ALVOS.quadro.normal, 70);
  await espera(400);
  ok(await sim(() => document.querySelector('.tut-seta').hidden), `${tag}: olhando para o alvo, a seta some`);
  await sim(() => window.sim.posicionar(160, 272, 200, -6));
  await espera(300);
  await foto('cartao-mostrar-onde');
  await g.tocar(await sim(() => { const r = document.querySelector('.tut-cartao').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));

  // ---------- porta: Mao fecha e abre (animada), colisao acompanha ----------
  await g.slot(0); // Mao
  await sim(() => window.sim.posicionar(150, 218, 90, -5)); // dentro do banheiro, olhando a folha aberta (x ~103)
  await espera(400);
  ok((await sim(() => window.sim.portas.mirada()))?.id === 'porta-1' && /Porta aberta/.test(await sim(() => window.sim.dica())), `${tag}: a Mão mirando a folha aberta: "${await sim(() => window.sim.dica())}"`);
  // A mesma acao do Usar/clique (primaria), com a amostra do angulo no meio da animacao (~0,4 s).
  // Amostra a cada quadro: com a maquina carregada, um instante fixo pode cair depois do fim da animacao.
  const meio = await sim(() => new Promise((r) => {
    window.sim.clicar();
    const t0 = performance.now();
    const olhar = () => {
      const p = window.sim.portas.info()[0];
      if ((p.angulo > 0 && p.angulo < 90) || performance.now() - t0 > 1500) r(p);
      else requestAnimationFrame(olhar);
    };
    olhar();
  }));
  await espera(600);
  const fechada = await sim(() => window.sim.portas.info()[0]);
  ok(!fechada.aberta && fechada.angulo === 0 && meio.angulo > 0 && meio.angulo < 90, `${tag}: Usar fecha a porta com animação (${meio.angulo}° no meio, ${fechada.angulo}° no fim)`);
  // Andar com W (no pc sem ponteiro travado o Playwright precisa do modo toque dos controles para o teclado andar).
  const andar = async (x, z, yaw, ms) => {
    await sim(({ x, z, yaw }) => { window.sim.posicionar(x, z, yaw, 0); window.sim.cena.controles.modoToque = true; }, { x, z, yaw });
    await page.keyboard.down('KeyW');
    await espera(ms);
    await page.keyboard.up('KeyW');
    await espera(300);
    return sim((t) => { window.sim.cena.controles.modoToque = t; return window.sim.info().posicaoCm; }, toque);
  };
  const p1 = await andar(135, 310, 0, 1400);
  ok(p1.z > 262, `${tag}: porta fechada bloqueia: andando do corredor para o banheiro parou em z ${p1.z.toFixed(0)}`);
  await sim(() => window.sim.posicionar(135, 300, 0, -3));
  await espera(350);
  ok((await sim(() => window.sim.portas.mirada()))?.id === 'porta-1', `${tag}: do corredor a Mão mira a porta fechada`);
  await g.usar();
  await espera(700);
  const p2 = await andar(135, 310, 0, 1400);
  ok((await sim(() => window.sim.portas.info()[0])).aberta && p2.z < 240, `${tag}: aberta de novo: entra no banheiro (z ${p2.z.toFixed(0)})`);
  // A mira atravessa a porta aberta: a parede atras da folha continua acessivel.
  await sim(() => window.sim.posicionar(135, 300, 0, -3));
  await espera(300);
  ok(!(await sim(() => window.sim.portas.mirada())), `${tag}: pelo vão aberto a mira não pega a folha`);
  await sim(() => window.sim.posicionar(160, 345, 15, -6));
  await foto('porta-aberta');

  // ---------- passo 1: QDC pela mira ----------
  await g.slot(1); // quadro:12 (barra padrao)
  await g.olharPara(ALVOS.quadro.pos, ALVOS.quadro.normal, 110);
  await g.usar();
  await esperarPasso(2, 'QDC 12 embutido pela mira');
  // ---------- passos 2-4 por sim (repetitivo) ----------
  await sim(() => { window.sim.barramento('neutro', 8, 64, -110); window.sim.barramento('terra', 8, 64, -140); });
  await esperarPasso(3, 'barras de neutro e terra');
  ok(await sim(() => window.sim.tutorial.estado().material.includes('dr:40')), `${tag}: o Material destaca as peças do passo (${await sim(() => window.sim.tutorial.estado().material.join(', '))})`);
  await sim(() => { for (const c of [{ tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 }, { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }, { tipo: 'disjuntor', polos: 1, curva: 'B', correnteA: 10 }]) window.sim.componente(c); });
  ok((await numero()) === 3, `${tag}: sem o C20 o passo 3 não termina (nada de "próximo")`);
  await sim(() => window.sim.componente({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 }));
  await esperarPasso(4, 'geral, DR, B10 e C20 no trilho');
  await sim(() => { window.sim.pente(1, 2, 4); window.sim.rabicho(10, 'preto', 'quadro', 'dj:Q1:out:1', 'dj:Q2:in:1'); window.sim.rabicho(10, 'preto', 'quadro', 'dj:Q2:out:1', 'dj:Q3:in'); window.sim.rabicho(10, 'azul-claro', 'quadro', 'dj:Q2:out:2', 'barra-neutro-B1:8'); });
  await esperarPasso(5, 'pente e rabichos do geral e do DR');
  // ---------- passo 5: tomada pela mira, luz e interruptor por sim ----------
  await sim(() => window.sim.item('ponto:tomada-20', 2));
  await g.slot(2);
  await g.olharPara(ALVOS.tomada.pos, ALVOS.tomada.normal, 70);
  await g.usar();
  await sim(() => { window.sim.colocar('luz-teto', 100, 270, 125); window.sim.colocar('interruptor-simples', 185, 120, 250); });
  await esperarPasso(6, 'lâmpada, interruptor e tomada 20 A');
  const cx = await sim(() => { const p = window.sim.estado().instalacao.pontos; const id = (t) => `cx-${p.find((k) => k.tipo === t).id}`; return { L: id('luz'), I: id('interruptor'), T: id('tomada') }; });
  await sim((c) => { window.sim.conduite('QD', [], c.L, 25); window.sim.conduite(c.L, [], c.I, 25); window.sim.conduite('QD', [], c.T, 25); }, cx);
  await esperarPasso(7, 'conduítes');
  const f = await sim((c) => ({ LF: window.sim.fio(1.5, 'preto', 'quadro', c.L), LN: window.sim.fio(1.5, 'azul-claro', 'quadro', c.L), IF: window.sim.fio(1.5, 'preto', c.L, c.I), IR: window.sim.fio(1.5, 'branco', c.I, c.L), TF: window.sim.fio(2.5, 'preto', 'quadro', c.T), TN: window.sim.fio(2.5, 'azul-claro', 'quadro', c.T), TT: window.sim.fio(2.5, 'verde-amarelo', 'quadro', c.T) }), cx);
  ok(Object.values(f).every((x) => /^F\d+$/.test(x)), `${tag}: fios passados (${Object.values(f).join(' ')})`);
  await esperarPasso(8, 'fios com as cores e bitolas certas');
  // ---------- passo 8: octogonal e interruptor por sim; a tomada com gestos reais no close ----------
  await sim(({ c, f }) => {
    window.sim.emenda(c.L, 'conector', 2);
    window.sim.ligarPonta(`${f.LF}@${c.L}`, `em:${c.L}:EM1:1`);
    window.sim.ligarPonta(`${f.IF}@${c.L}`, `em:${c.L}:EM1:2`);
    window.sim.ligarPonta(`${f.LN}@${c.L}`, `mod:${c.L}:N`);
    window.sim.ligarPonta(`${f.IR}@${c.L}`, `mod:${c.L}:F`);
    window.sim.ligarPonta(`${f.IF}@${c.I}`, `mod:${c.I}:L`);
    window.sim.ligarPonta(`${f.IR}@${c.I}`, `mod:${c.I}:R`);
  }, { c: cx, f });
  await g.slot(0);
  await g.abrirClose(ALVOS.tomada.pos, ALVOS.tomada.normal, 60);
  await acaoClose('soltar-modulo');
  await espera(600);
  const marcas = await sim(() => ({ n: document.querySelectorAll('.tut-marca').length, cartao: getComputedStyle(document.querySelector('.tut-cartao')).display }));
  ok(marcas.n >= 1 && marcas.cartao !== 'none', `${tag}: no close da tomada o cartão continua e a marca destaca a ponta certa (${marcas.n} marca)`);
  for (const [fio, borne] of [[f.TF, 'F'], [f.TN, 'N'], [f.TT, 'PE']]) await g.ligarFio(`${tag} tomada`, `${fio}@${cx.T}`, `mod:${cx.T}:${borne}`);
  await acaoClose('fixar');
  await espera(400);
  await g.sairDoClose();
  await esperarPasso(9, 'octogonal (conector), interruptor e tomada ligados');
  // ---------- passo 9: luz por sim; a tomada no quadro com gestos reais ----------
  await sim(({ f }) => { window.sim.ligarPonta(`${f.LF}@quadro`, 'dj:Q3:out'); window.sim.ligarPonta(`${f.LN}@quadro`, 'barra-neutro-B1:1'); }, { f });
  await g.abrirClose(...Object.values(await g.quadro()), 75);
  for (const [fio, borne] of [[f.TF, 'dj:Q4:out'], [f.TN, 'barra-neutro-B1:2'], [f.TT, 'barra-terra-B2:1']]) await g.ligarFio(`${tag} quadro`, `${fio}@quadro`, borne);
  await g.sairDoClose();
  await esperarPasso(10, 'circuitos ligados no quadro');
  // ---------- passo 10: cabo de entrada por sim ----------
  await sim(() => {
    const s = window.sim;
    s.conduite('PD', [], 'QD', 32);
    const e = [s.fio(10, 'preto', 'padrao', 'quadro'), s.fio(10, 'vermelho', 'padrao', 'quadro'), s.fio(10, 'azul-claro', 'padrao', 'quadro'), s.fio(10, 'verde-amarelo', 'padrao', 'quadro')];
    ['mod:padrao:F', 'mod:padrao:F2', 'mod:padrao:N', 'mod:padrao:PE'].forEach((b, i) => s.ligarPonta(`${e[i]}@padrao`, b));
    ['dj:Q1:in:1', 'dj:Q1:in:2', 'dj:Q2:in:2', 'barra-terra-B2:8'].forEach((b, i) => s.ligarPonta(`${e[i]}@quadro`, b));
  });
  await esperarPasso(11, 'cabo de entrada (F1, F2, N no DR, terra)');
  // ---------- passo 11: disjuntores por sim, o interruptor pela Mao ----------
  await sim(() => ['Q1', 'Q2', 'Q3', 'Q4'].forEach((id) => window.sim.acionar(id)));
  ok(!(await sim(() => window.sim.energia().luzes.length)), `${tag}: tudo ligado e o interruptor desligado: a lâmpada ainda apagada`);
  await g.slot(0);
  await g.olharPara(ALVOS.int.pos, ALVOS.int.normal, 55);
  await g.usar();
  const acesa = await sim(() => window.sim.energia().luzes);
  ok(acesa.length === 1, `${tag}: Mão no interruptor: a lâmpada acende (${acesa.join(',')})`);
  await esperarPasso(12, 'lâmpada acesa');
  // ---------- passo 12: testador e multimetro de verdade ----------
  await sim(() => window.sim.item('ferr:testador', 3));
  await g.slot(3);
  await g.olharPara(ALVOS.tomada.pos, ALVOS.tomada.normal, 60);
  await espera(700);
  ok((await sim(() => window.sim.medicao.mundo()))?.leitura === 'correta', `${tag}: testador na tomada: "correta"`);
  await sim(() => { window.sim.item('ferr:multimetro', 4); window.sim.medicao.modo('V'); });
  await g.slot(4);
  await g.usar();
  await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
  await espera(400);
  await acaoClose('soltar-modulo'); // os bornes do modulo ficam a mostra
  await espera(300);
  const tocarBorne = async (id) => {
    const a = (await g.estadoClose()).alvos.find((k) => k.tipo === 'borne' && k.id === id);
    if (a && a.x > 0 && a.y > 0) await g.tocar(a); else await sim((x) => window.sim.montagemClose.medirEm(x), id);
    await espera(150);
  };
  await tocarBorne(`mod:${cx.T}:F`);
  await tocarBorne(`mod:${cx.T}:N`);
  const v = await sim(() => window.sim.montagemClose.leitura());
  ok(v?.leitura === '127 V', `${tag}: multímetro V~ no close da tomada, L–N = ${v?.leitura}`);
  await espera(500);
  await sim(() => window.sim.montagemClose.ferramenta('mao'));
  await acaoClose('fixar');
  await espera(300);
  await g.sairDoClose();
  await esperarPasso(13, 'testador "correta" e 127 V no multímetro');
  // ---------- passo 13: etiquetas e Inspecao ----------
  await sim(() => { window.sim.etiquetar({ tipo: 'componente', id: 'Q3' }, 'LUZ'); window.sim.etiquetar({ tipo: 'componente', id: 'Q4' }, 'TUG'); });
  ok((await numero()) === 13, `${tag}: com as etiquetas e sem abrir a Inspeção o passo 13 espera`);
  await g.slot(0); // Mao (o visor do multimetro sai da tela)
  await sim(() => window.sim.posicionar(160, 190, 43, 30)); // a lampada acesa fica acima da tela de conclusao
  if (toque) await sim(() => window.sim.abrirInspecao()); else await page.keyboard.press('KeyF');
  await espera(400);
  await page.keyboard.press('Escape');
  await espera(600);
  // ---------- conclusao ----------
  const fim = await sim(() => ({ aberto: window.sim.tutorial.fimAberto(), texto: document.querySelector('.tut-fim')?.innerText ?? '', p: window.sim.tutorial.progresso() }));
  ok(fim.aberto && fim.p.concluido && /Tempo/.test(fim.texto) && /R\$/.test(fim.texto), `${tag}: conclusão com tempo e custo (${fim.texto.replace(/\s+/g, ' ').slice(0, 120)})`);
  await foto('conclusao-lampada-acesa');
  await g.botao('.tut-fim [data-tutorial="livre"]');
  const depois = await sim(() => ({ ativo: window.sim.tutorial.progresso().ativo, cartao: !document.querySelector('.tut-cartao') || document.querySelector('.tut-cartao').hidden, luzes: window.sim.energia().luzes }));
  ok(!depois.ativo && depois.cartao && depois.luzes.length === 1, `${tag}: "Jogar livre nesta casa": o cartão some e a casa continua (lâmpada acesa)`);
  nota(`${tag}: tutorial inteiro em ${Math.round((Date.now() - t0) / 1000)} s`);
  if (!toque) {
    // Save: a casa do tutorial volta (porta fechada salva).
    await g.slot(0);
    await sim(() => window.sim.posicionar(150, 218, 90, -5));
    await espera(300);
    await g.usar();
    await espera(700);
    await sim(() => window.sim.salvarAgora());
    await page.reload();
    await g.esperarSim();
    const b = await sim(() => document.querySelector('#botao-tutorial')?.textContent);
    ok(b === 'Casa do tutorial', `${tag}: recarregar: a tela inicial mostra "${b}"`);
    await g.botao('#botao-tutorial');
    await page.waitForFunction(() => window.sim?.modo === 'livre', null, { timeout: 15000 });
    await espera(600);
    const volta = await sim(() => ({ porta: window.sim.portas.info()[0], luzes: window.sim.energia().luzes, prog: window.sim.tutorial.progresso() }));
    ok(!volta.porta.aberta && volta.luzes.length === 1 && volta.prog.concluido && !volta.prog.ativo, `${tag}: a casa volta igual (porta fechada, lâmpada acesa, tutorial concluído)`);
  }
}

for (const c of CENARIO === 'ambos' ? ['pc', 'toque'] : [CENARIO]) {
  const g = await abrirContexto(c === 'toque');
  try {
    await tutorial(g);
  } catch (e) {
    ok(false, `${c}: exceção ${e.message.split('\n')[0]}`);
  }
  ok(!g.erros.length, `${c}: sem erro de página (${g.erros.slice(0, 2).join(' | ')})`);
  await g.ctx.close();
}
await browser.close();
console.log(falhas ? `\n${falhas} FALHA(S):\n- ${lista.join('\n- ')}` : '\nTUTORIAL OK');
process.exit(falhas ? 1 : 0);
