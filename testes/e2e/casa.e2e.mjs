// Ponta a ponta do MODO LIVRE da casa (fora do `npm test`: precisa de Chrome e de um servidor).
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/casa.e2e.mjs [url] [pasta-capturas|-] [pc|toque|ambos]
// Abre "Construir casa", poe no editor uma planta pequena (sala em L + quarto, testes/fixtures/casaL.js) e toca em
// Construir. Na casa: Modo livre (sem pedido), luz e interruptor marcados pela MIRA (raycast na casa de verdade),
// 2 TUG, caixas e eletrodutos por codigo, 1 circuito de luz e 1 de TUG na prancheta, fios puxados; no close joga de
// verdade a caixa do interruptor (modulo, decape segurando, borne, aperto) e o disjuntor da luz no quadro (arrastar
// ate o trilho e ligar a fase); o resto da montagem vai pela API (sim.montagem.*). Teste: aprovado e lampada acesa.
// Depois: Editar planta e Construir de novo -> a eletrica volta do save. PC 1366x768 (mouse) e celular 844x390 (toque).
import { createRequire } from 'node:module';
import { projetoCasaL } from '../fixtures/casaL.js';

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
  const tag = `casa ${modo}`;
  const sim = (fn, arg) => page.evaluate(fn, arg);

  // ---------- gestos reais (como em montagem.e2e.mjs) ----------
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
    const el = await page.waitForSelector(seletor, { state: 'visible', timeout: 5000 });
    if (toque) await el.tap();
    else await el.click();
    await espera(250);
  }
  const ferramenta = (id) => botao(`.close-ui [data-ferramenta="${id}"]`);
  const estadoClose = () => sim(() => window.sim.montagemClose.estado());
  async function alvo(tipo, id) {
    for (let i = 0; i < 6; i++) {
      const a = (await estadoClose()).alvos.find((k) => k.tipo === tipo && k.id === id);
      if (a) return { x: a.x1 != null ? (a.x1 + a.x2) / 2 : a.x, y: a.y1 != null ? (a.y1 + a.y2) / 2 : a.y };
      await espera(200);
    }
    throw new Error(`alvo ${tipo} ${id} nao esta na tela`);
  }
  const montagem = () => sim(() => window.sim.jogo.estado.montagem);
  const etapa = () => sim(() => window.sim.jogo.estado.etapa);
  /** Fica de frente para o ponto (cm): parede (normal horizontal) ou laje (normal y -1). */
  async function olharPara(pos, normal, distCm = 75) {
    await sim(({ pos, normal, distCm }) => {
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
  }
  async function irEUsar(pos, normal, distCm = 75) {
    await olharPara(pos, normal, distCm);
    if (toque) await botao('.toque-acao');
    else await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.sim.close.estado().ativo && !window.sim.close.estado().transicao, null, { timeout: 8000 });
    await espera(400);
  }
  async function sairDoClose() {
    if (toque) await botao('.close-ui .cl-voltar');
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.sim.close.ativo, null, { timeout: 5000 });
    await espera(300);
  }
  async function ligarFio(fio, borne) {
    await ferramenta('mao');
    await tocar(await alvo('ponta', fio));
    if (!ok((await estadoClose()).selecionado === fio, `${tag}: ponta ${fio} na mao`)) return;
    await ferramenta('desencapador');
    await decaparAte(await alvo('ponta', fio));
    const onde = fio.split('@')[1];
    const mm = await montagem();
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
  /** Liga pela API (decape no meio da faixa, aperta): para as partes repetidas. */
  const ligarApi = (fio, borne) => sim(({ fio, borne }) => {
    const m = window.sim.montagem;
    m.decapar(fio, 11);
    m.ligar(fio, borne);
    m.apertar(borne);
  }, { fio, borne });

  // ---------- editor: planta com sala em L e quarto -> Construir ----------
  await page.goto(URL_JOGO);
  await page.waitForFunction(() => window.sim && (!matchMedia('(pointer: coarse)').matches || window.sim.toque()));
  await sim(async (p) => {
    const casa = await window.sim.abrirCasa();
    casa.lista.fechar();
    casa.editor.abrir(p);
  }, projetoCasaL());
  await espera(400);
  ok(await sim(() => window.sim.casa.editor.estado().pendencias.length === 0), `${tag}: planta sem pendências no editor`);
  await botao('.ed-construir');
  await page.waitForFunction(() => window.sim.jogo?.fase?.id === 'casa-casa-l', null, { timeout: 15000 });
  await espera(600);
  const ini = await sim(() => ({
    nome: document.querySelector('.hud-etapa .nome').textContent,
    modal: !document.querySelector('#hud .modal').hidden,
    titulo: document.querySelector('#titulo-pedido').textContent,
    semAviso: !document.body.textContent.includes('próxima atualização'),
    areas: window.sim.jogo.fase.geometria.areas.filter((a) => a.comodo === 'sala').length,
    m3d: !!window.sim.cena.montagem3d,
  }));
  ok(ini.nome === 'Modo livre' && ini.modal && ini.titulo === 'Modo livre', `${tag}: casa abre no Modo livre (${JSON.stringify(ini)})`);
  ok(ini.semAviso, `${tag}: sem o aviso "Elétrica da casa: na próxima atualização"`);
  ok(ini.areas === 2 && ini.m3d, `${tag}: sala em L (2 retângulos) e montagem 3D criada na casa`);
  if (PASTA && !toque) await page.screenshot({ path: `${PASTA}/casa-modo-livre-1366.png` });
  await botao('#hud .modal .modal-rodape .botao:not(.secundario)'); // Começar a marcar pontos
  ok((await etapa()) === 1, `${tag}: etapa 2 (Marcar pontos)`);

  // ---------- etapa 2: luz e interruptor pela mira; 2 TUG por codigo ----------
  await sim(() => window.sim.forcarMira(true));
  await sim(() => window.sim.ferramenta(3)); // ponto de luz
  await olharPara({ x: 200, y: 270, z: 150 }, { x: 0, y: -1, z: 0 });
  await sim(() => window.sim.clicar());
  await sim(() => window.sim.ferramenta(2)); // interruptor
  await olharPara({ x: 192.5, y: 120, z: 350 }, { x: -1, y: 0, z: 0 }); // fora do giro da porta de entrada
  await sim(() => window.sim.clicar());
  await sim(() => {
    window.sim.marcarPonto('tomada', 192.5, 30, 470);
    window.sim.marcarPonto('tomada', 592.5, 30, 150);
  });
  const pts = await sim(() => window.sim.jogo.estado.instalacao.pontos.map((p) => ({ id: p.id, comodo: p.comodo, pos: p.posicao, normal: p.normal })));
  ok(pts.length === 4 && pts.find((p) => p.id === 'luz-1')?.comodo === 'sala' && pts.find((p) => p.id === 'interruptor-1')?.comodo === 'sala'
    && pts.find((p) => p.id === 'tomada-2')?.comodo === 'quarto', `${tag}: pontos pela mira na casa (${pts.map((p) => `${p.id}@${p.comodo}`).join(', ')})`);
  ok(Math.abs(pts.find((p) => p.id === 'interruptor-1')?.pos.x - 192.5) < 0.01, `${tag}: interruptor encaixado na parede da perna do L`);
  const resumo = await sim(() => [...document.querySelectorAll('.hud-pedido .lista-livre li')].map((li) => li.textContent));
  ok(resumo.some((t) => t.startsWith('Sala') && t.includes('luz 1/1') && t.includes('TUG 1/4')), `${tag}: mínimos da norma por cômodo no HUD (${resumo.join(' | ')})`);
  await sim(() => window.sim.concluir());
  ok((await etapa()) === 2, `${tag}: marcar pontos concluída sem pedido`);

  // ---------- etapas 3 e 4 por codigo ----------
  await sim(() => {
    for (const p of window.sim.jogo.estado.instalacao.pontos) window.sim.chumbarCaixa(p.id, p.tipo === 'luz' ? 'octogonal' : '4x2');
    window.sim.concluir();
    window.sim.tracarEletroduto('QD', [], 'cx-luz-1');
    window.sim.tracarEletroduto('cx-luz-1', [], 'cx-interruptor-1');
    window.sim.tracarEletroduto('QD', [], 'cx-tomada-1');
    window.sim.tracarEletroduto('QD', [], 'cx-tomada-2');
    window.sim.concluir();
  });
  ok((await etapa()) === 4, `${tag}: caixinhas e eletrodutos concluídos`);

  // ---------- etapa 5: 1 circuito de luz e 1 de TUG; etapa 6: fios ----------
  await sim(() => {
    const s = window.sim;
    s.potencia('luz-1', 100);
    s.potencia('tomada-1', 100);
    s.potencia('tomada-2', 100);
    s.criarCircuito('iluminacao');
    s.criarCircuito('tug');
    s.atualizarCircuito('C1', { secaoMm2: 1.5, disjuntorA: 10, temDR: false });
    s.atualizarCircuito('C2', { secaoMm2: 2.5, disjuntorA: 16, temDR: false });
    for (const id of ['luz-1', 'interruptor-1']) s.atribuir(id, 'C1');
    for (const id of ['tomada-1', 'tomada-2']) s.atribuir(id, 'C2');
    s.comando('interruptor-1', 'luz-1');
    s.concluir();
    for (const [c, sec, fios] of [['C1', 1.5, [['fase', 'preto'], ['neutro', 'azul-claro'], ['retorno', 'branco'], ['terra', 'verde-amarelo']]], ['C2', 2.5, [['fase', 'preto'], ['neutro', 'azul-claro'], ['terra', 'verde-amarelo']]]]) {
      for (const [f, cor] of fios) s.condutor(c, f, cor, sec);
      s.puxar(c);
    }
    s.painel(false);
    s.concluir();
  });
  ok((await etapa()) === 6, `${tag}: dimensionar e passar fios concluídos (etapa 7)`);

  // ---------- etapa 7: caixa do interruptor de verdade no close; o resto pela API ----------
  const cxI = pts.find((p) => p.id === 'interruptor-1');
  await irEUsar(cxI.pos, cxI.normal);
  ok((await estadoClose()).onde === 'cx-interruptor-1', `${tag}: Usar entrou no close da caixa do interruptor`);
  await botao('.close-ui [data-item="interruptor-simples"]');
  ok((await montagem()).caixas['cx-interruptor-1']?.modulo?.tipo === 'interruptor-simples', `${tag}: interruptor encaixado`);
  await ligarFio('C1:fase:0@cx-interruptor-1', 'mod:cx-interruptor-1:L');
  await ligarFio('C1:retorno:0@cx-interruptor-1', 'mod:cx-interruptor-1:R');
  if (PASTA && !toque) await page.screenshot({ path: `${PASTA}/casa-close-interruptor-1366.png` });
  await botao('.close-ui [data-acao="fixar"]');
  await espera(500);
  if (await page.$('.close-ui [data-acao="espelho"]:not([disabled])')) await botao('.close-ui [data-acao="espelho"]');
  const ci = (await montagem()).caixas['cx-interruptor-1'];
  ok(ci.fixado && ci.espelho, `${tag}: caixa do interruptor parafusada e com espelho`);
  await sairDoClose();
  await sim(() => window.sim.montagem.colocarModulo('cx-luz-1', { tipo: 'bocal' }));
  await ligarApi('C1:retorno:0@cx-luz-1', 'mod:cx-luz-1:F');
  await ligarApi('C1:neutro:0@cx-luz-1', 'mod:cx-luz-1:N');
  for (const t of ['tomada-1', 'tomada-2']) {
    const cx = `cx-${t}`;
    await sim((cx) => window.sim.montagem.colocarModulo(cx, { tipo: 'tomada', correnteA: 20 }), cx);
    for (const [f, b] of [['fase', 'F'], ['neutro', 'N'], ['terra', 'PE']]) await ligarApi(`C2:${f}:0@${cx}`, `mod:${cx}:${b}`);
  }
  await sim(() => {
    for (const cx of ['cx-luz-1', 'cx-tomada-1', 'cx-tomada-2']) {
      window.sim.montagem.fixar(cx);
      window.sim.montagem.espelho(cx);
    }
    window.sim.concluir();
  });
  ok((await etapa()) === 7, `${tag}: ligar módulos concluída (pendências: ${JSON.stringify(await sim(() => window.sim.montagem.pendencias().modulos.map((p) => p.texto)))})`);

  // ---------- etapa 8: disjuntor da luz de verdade (arrastar + fase); o resto pela API ----------
  const q = await sim(() => {
    const f = window.sim.jogo.fase.geometria.quadro;
    const n = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] }[f.voltadoPara];
    return { pos: { x: f.x + n[0] * f.profundidadeCm, y: f.yCentroCm, z: f.z + n[2] * f.profundidadeCm }, normal: { x: n[0], y: 0, z: n[2] } };
  });
  await irEUsar(q.pos, q.normal, 70);
  ok((await estadoClose()).onde === 'quadro', `${tag}: Usar entrou no close do quadro da casa`);
  await botao('.close-ui [data-categoria="disjuntor"]');
  const el = await page.waitForSelector('.close-ui [data-item="disjuntor-1-C-10"]');
  const r = await el.boundingBox();
  const centro = (await estadoClose()).trilho[0];
  await arrastar({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, centro);
  const dj = (await montagem()).quadro.trilho.find((k) => k.posicao === 0)?.componente;
  ok(dj?.correnteA === 10, `${tag}: disjuntor C10 arrastado até o trilho`);
  await ligarFio('C1:fase:0@quadro', `dj:${dj.id}:out`);
  await sim((dj) => {
    const m = window.sim.montagem;
    m.encaixar({ tipo: 'disjuntor', polos: 1, correnteA: 16, curva: 'C' }, 1);
    m.etiquetar(dj, 'C1');
    m.etiquetar('Q2', 'C2');
  }, dj.id);
  await ligarApi('C1:neutro:0@quadro', 'barra-neutro:1');
  await ligarApi('C1:terra:0@quadro', 'barra-terra:1');
  await ligarApi('C2:fase:0@quadro', 'dj:Q2:out');
  await ligarApi('C2:neutro:0@quadro', 'barra-neutro:2');
  await ligarApi('C2:terra:0@quadro', 'barra-terra:2');
  await sim(() => window.sim.montagem.tampa(true));
  await espera(500);
  if (PASTA && !toque) await page.screenshot({ path: `${PASTA}/casa-quadro-1366.png` });
  await sairDoClose();
  await sim(() => window.sim.concluir());
  ok((await etapa()) === 8, `${tag}: montar quadro concluída`);

  // ---------- etapa 9: teste ----------
  await sim(() => window.sim.ligarTudo());
  await espera(500);
  const res = await sim(() => ({ aprovado: window.sim.resultado().aprovado, falhas: window.sim.resultado().falhas.map((f) => f.regra), avisos: window.sim.resultado().avisos.map((a) => a.regra), luzes: window.sim.efeitos().luzesAcesas }));
  ok(res.aprovado, `${tag}: teste aprovado (${res.falhas.join(', ')})`);
  ok(res.luzes.includes('luz-1'), `${tag}: lâmpada da sala acesa`);
  ok(res.avisos.includes('minimo_tug_comodo') && res.avisos.includes('minimo_luz_comodo'), `${tag}: mínimos da norma por cômodo como aviso (${[...new Set(res.avisos)].join(', ')})`);
  if (PASTA && !toque) {
    await sim(() => window.sim.posicionar(120, 250, -39, 38));
    await espera(700);
    await page.screenshot({ path: `${PASTA}/casa-lampada-acesa-1366.png` });
  }
  const av = await sim(() => window.sim.finalizar());
  ok(av.pontuacao.modoLivre && av.pontuacao.final === av.pontuacao.seguranca, `${tag}: pontuação do modo livre (final ${av.pontuacao.final})`);

  // ---------- salvar: Editar planta e Construir de novo -> volta a eletrica ----------
  await sim(() => document.querySelector('.resultado [class*="fechar"], .resultado button')?.click());
  await sim(() => {
    window.sim.casa.editarPlanta();
  });
  await page.waitForFunction(() => window.sim.casa.estado().tela === 'editor', null, { timeout: 8000 });
  await botao('.ed-construir');
  await page.waitForFunction(() => window.sim.jogo?.fase?.id === 'casa-casa-l', null, { timeout: 15000 });
  await espera(500);
  const volta = await sim(() => ({ etapa: window.sim.jogo.estado.etapa, pontos: window.sim.jogo.estado.instalacao.pontos.length, trilho: window.sim.jogo.estado.montagem.quadro.trilho.length }));
  ok(volta.etapa === 8 && volta.pontos === 4 && volta.trilho === 2, `${tag}: eletrica da casa voltou do save (${JSON.stringify(volta)})`);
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
