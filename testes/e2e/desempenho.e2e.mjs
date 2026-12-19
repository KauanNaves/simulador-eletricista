// Medicao de desempenho (fora do `npm test`: precisa de Chrome e de um servidor).
// Uso: npx vite build && npx vite preview --port 4173 &
//      node testes/e2e/desempenho.e2e.mjs [url] [saida.json] [pasta-capturas] [rotulo]
// Variaveis: MODOS=swiftshader,padrao  PERFIS=alta,baixa  TELAS=1366,844  SEGUNDOS=4  CENAS=parede,teste,close,casa
//           DINAMICA=0 (sem a medida com escala dinamica)  CAPTURAS=perfil-cena-tela,...
//           PISCA_S=20 (segundos da medida "pisca": casa, escala dinamica, andando; 0 desliga)
//
// Abre o banheiro em cenas fixas e mede, por perfil (?qualidade=alta|baixa) e tela (1366x768 mouse; 844x390 toque, dpr 2):
//   parede: etapa 3, olhando a parede com a caixa da tomada (caixas chumbadas)
//   teste:  etapa 9 com tudo ligado (luz acesa, chuveiro com agua)
//   close:  close do quadro (sim.close.demo('quadro'))
//   casa:   casa modelo 2 quartos, andando em circulo na sala
//   pisca:  (com casa) PISCA_S segundos andando com a escala dinamica: conta setPixelRatio/setSize (cada um
//           realoca o drawing buffer do canvas e pode piscar; o esperado e 0)
// Fluidez: variacao do tempo de quadro (p95 - mediana, ms) e mudancas de escala por minuto (setPixelRatio que
// mudou o valor), em toda medida.
// Numeros: quadros renderizados por segundo (renderer.render chamado), tempo de quadro (intervalo medio e p95),
// tempo de GPU (EXT_disjoint_timer_query_webgl2, quando existe), chamadas de desenho, triangulos, programas de
// shader, memoria de textura estimada (cor/normal/ORM/ambiente + sombra + framebuffer) e tempo ate o primeiro
// quadro (primeiro draw no framebuffer da tela, contado do inicio da navegacao) e maior tarefa longa no carregamento.
// Sem GPU (llvmpipe/SwiftShader) os numeros sao so RELATIVOS (antes x depois): nao representam hardware real.
// A versao nova (cena.desempenho) e medida com render continuo e resolucao fixa (pixelRatio maximo do perfil),
// para comparar custo por quadro; a coluna "dinamica" mede tambem com o escalonamento automatico ligado.
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(p); } catch { /* proximo */ }
  }
  throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
})();
const URL_JOGO = process.argv[2] || 'http://localhost:4173/?dev=1';
const SAIDA = process.argv[3] || null;
const PASTA = process.argv[4] || null;
const ROTULO = process.argv[5] || 'medida';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const lista = (v, pad) => (v || pad).split(',').map((s) => s.trim()).filter(Boolean);
const MODOS = lista(process.env.MODOS, 'swiftshader,padrao');
const PERFIS = lista(process.env.PERFIS, 'alta,baixa');
const TELAS = lista(process.env.TELAS, '1366,844');
const CENAS = lista(process.env.CENAS, 'parede,teste,close,casa');
const SEGUNDOS = Number(process.env.SEGUNDOS || 4);
const DINAMICA = process.env.DINAMICA !== '0';
const PISCA_S = Number(process.env.PISCA_S ?? 20);
// CAPTURAS=baixa-parede-1366,baixa-casa-1366: so essas capturas (perfil-cena-tela).
const SO_CAPTURAS = process.env.CAPTURAS ? lista(process.env.CAPTURAS, '') : null;
const ARGS = {
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  padrao: ['--ignore-gpu-blocklist'],
};
const TELA = {
  1366: { viewport: { width: 1366, height: 768 } },
  844: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};

// Antes de qualquer script da pagina: hora do primeiro draw na tela e tarefas longas.
const INIT = () => {
  window.__med = { primeiroDraw: null, contexto: null, longas: [] };
  const origCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (tipo, ...r) {
    const c = origCtx.call(this, tipo, ...r);
    if (/webgl/.test(tipo) && c && window.__med.contexto == null) window.__med.contexto = performance.now();
    return c;
  };
  for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext].filter(Boolean)) {
    for (const nome of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = P.prototype[nome];
      if (!orig) continue;
      P.prototype[nome] = function (...a) {
        if (window.__med.primeiroDraw == null && this.getParameter(this.FRAMEBUFFER_BINDING) === null && this.canvas?.isConnected) {
          window.__med.primeiroDraw = performance.now();
        }
        return orig.apply(this, a);
      };
    }
  }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__med.longas.push({ ini: e.startTime, ms: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  } catch { /* sem longtask */ }
};

// Mede no navegador por `seg` segundos: embrulha renderer.render da cena atual.
async function medir(page, seg, { andar = false } = {}) {
  return page.evaluate(async ({ seg, andar }) => {
    const api = window.sim.casa?.cena?.() ?? window.sim.cena;
    const r = api.renderer;
    const gl = r.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const orig = r.render;
    // Cada setPixelRatio/setSize realoca o drawing buffer (o canvas e limpo): conta, e conta as mudancas de escala.
    const origPr = r.setPixelRatio;
    const origTam = r.setSize;
    const contas = { setPixelRatio: 0, setSize: 0, mudancasEscala: 0 };
    r.setPixelRatio = function (v) {
      contas.setPixelRatio++;
      if (v !== this.getPixelRatio()) contas.mudancasEscala++;
      return origPr.call(this, v);
    };
    r.setSize = function (...a) {
      contas.setSize++;
      return origTam.apply(this, a);
    };
    const intervalos = [];
    const cpu = [];
    const gpu = [];
    const pend = [];
    let ult = null;
    let info = null;
    let consultando = false;
    r.render = function (s, c) {
      const t0 = performance.now();
      let q = null;
      if (ext && !consultando) {
        q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        consultando = true;
      }
      orig.call(this, s, c);
      if (q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        consultando = false;
        pend.push(q);
      }
      cpu.push(performance.now() - t0);
      if (ult != null) intervalos.push(t0 - ult);
      ult = t0;
      info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    };
    const lerGpu = () => {
      while (pend.length && gl.getQueryParameter(pend[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = pend.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
    };
    // Andar: circulo na maior area da casa (posicao a cada quadro de animacao).
    let parar = false;
    if (andar) {
      const casa = window.sim.casa;
      const areas = casa.fase().geometria.areas.filter((a) => a.comodo !== 'exterior');
      const a = areas.sort((p, q) => q.larguraCm * q.profundidadeCm - p.larguraCm * p.profundidadeCm)[0];
      const cx = a.x + a.larguraCm / 2;
      const cz = a.z + a.profundidadeCm / 2;
      const raio = Math.min(a.larguraCm, a.profundidadeCm) * 0.28;
      const t0 = performance.now();
      const passo = () => {
        if (parar) return;
        const t = (performance.now() - t0) / 1000;
        const ang = t * 0.6;
        casa.posicionar(cx + Math.cos(ang) * raio, cz + Math.sin(ang) * raio, (-ang * 180) / Math.PI, -4);
        requestAnimationFrame(passo);
      };
      passo();
    }
    await new Promise((res) => setTimeout(res, seg * 1000));
    parar = true;
    if (ext) {
      for (let i = 0; i < 30 && pend.length; i++) {
        await new Promise((res) => setTimeout(res, 50));
        lerGpu();
      }
      lerGpu();
    }
    r.render = orig;
    r.setPixelRatio = origPr;
    r.setSize = origTam;
    // Memoria de textura (estimada): texturas unicas dos materiais visiveis + sombras + framebuffer.
    const vistas = new Set();
    let bytes = 0;
    const cena = api.cena3d;
    const props = ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'envMap', 'bumpMap', 'lightMap'];
    cena.traverse((o) => {
      if (!o.material) return;
      for (const m of [].concat(o.material)) {
        for (const p of props) {
          const t = m[p];
          if (!t || vistas.has(t)) continue;
          vistas.add(t);
          const img = t.image;
          const w = img?.width ?? 0;
          const h = img?.height ?? 0;
          const bpp = t.type === 1016 /* HalfFloat */ ? 8 : t.type === 1015 ? 16 : 4;
          const mip = t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003 ? 4 / 3 : 1;
          bytes += w * h * bpp * mip;
        }
      }
    });
    let sombra = 0;
    cena.traverse((o) => {
      if (o.isLight && o.castShadow && o.shadow?.map) {
        const s = o.shadow.map.width * o.shadow.map.height;
        sombra += s * 4 * 2; // cor (distancia empacotada) + profundidade
      }
    });
    const canvas = r.domElement;
    const amostras = gl.getContextAttributes().antialias ? 4 : 1;
    const fb = canvas.width * canvas.height * 8 * amostras;
    const ordenar = (v) => [...v].sort((a, b) => a - b);
    const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
    const p95 = (v) => (v.length ? ordenar(v)[Math.floor(v.length * 0.95)] : null);
    const mediana = (v) => (v.length ? ordenar(v)[Math.floor(v.length / 2)] : null);
    const extra = api.desempenho?.info?.() ?? null;
    return {
      quadros: cpu.length,
      fps: intervalos.length ? 1000 / media(intervalos) : null,
      quadroMs: media(intervalos),
      quadroP95Ms: p95(intervalos),
      quadroMedianaMs: mediana(intervalos),
      variacaoMs: intervalos.length ? p95(intervalos) - mediana(intervalos) : null,
      ...contas,
      mudancasEscalaMin: (contas.mudancasEscala * 60) / seg,
      cpuRenderMs: media(cpu),
      gpuMs: media(gpu),
      gpuP95Ms: p95(gpu),
      chamadas: info?.calls ?? null,
      triangulos: info?.triangles ?? null,
      programas: r.info.programs?.length ?? null,
      texturasGl: r.info.memory.textures,
      geometrias: r.info.memory.geometries,
      texturaMB: bytes / 2 ** 20,
      sombraMB: sombra / 2 ** 20,
      framebufferMB: fb / 2 ** 20,
      canvas: [canvas.width, canvas.height],
      pixelRatio: r.getPixelRatio(),
      extra,
    };
  }, { seg, andar });
}

const resultados = [];
const espera = (page, ms) => page.waitForTimeout(ms);

async function rodar(modo, perfil, tela) {
  const browser = await chromium.launch({ executablePath: CHROME, args: ARGS[modo] });
  const ctx = await browser.newContext(TELA[tela]);
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const url = `${URL_JOGO}${URL_JOGO.includes('?') ? '&' : '?'}qualidade=${perfil}`;
  const linha = (cena, m) => {
    const r = { rotulo: ROTULO, modo, perfil, tela, cena, ...m };
    resultados.push(r);
    const f = (v, d = 1) => (v == null ? '-' : v.toFixed(d));
    console.log(`${modo} ${perfil} ${tela} ${cena.padEnd(16)} fps ${f(m.fps)} quadro ${f(m.quadroMs)} ms var ${f(m.variacaoMs)} ms gpu ${f(m.gpuMs)} ms draws ${m.chamadas} tri ${m.triangulos} prog ${m.programas} tex ${f(m.texturaMB)} MB pr ${f(m.pixelRatio, 2)} escala/min ${f(m.mudancasEscalaMin)} setPR ${m.setPixelRatio ?? '-'} setSize ${m.setSize ?? '-'}`);
  };
  try {
    await page.goto(url);
    await page.waitForFunction(() => window.sim && window.__med.primeiroDraw != null, null, { timeout: 120000 });
    const carga = await page.evaluate(() => ({
      primeiroQuadroMs: window.__med.primeiroDraw,
      contextoMs: window.__med.contexto,
      maiorTarefaMs: Math.max(0, ...window.__med.longas.filter((l) => l.ini < window.__med.primeiroDraw + 50).map((l) => l.ms)),
      tarefasLongasMs: window.__med.longas.filter((l) => l.ini < window.__med.primeiroDraw + 50).reduce((a, l) => a + l.ms, 0),
      gpu: (() => {
        const gl = window.sim.cena.renderer.getContext();
        const e = gl.getExtension('WEBGL_debug_renderer_info');
        return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      })(),
      qualidade: window.sim.cena.infoDebug().qualidade,
      texturas: window.sim.cena.desempenho?.info?.().texturas ?? null,
    }));
    linha('carregamento', carga);
    // Versao nova: render continuo e resolucao fixa para medir custo por quadro.
    const fixar = (v) => page.evaluate((v) => {
      const api = window.sim.casa?.cena?.() ?? window.sim.cena;
      api.desempenho?.fixar?.(v);
    }, v);
    if (TELA[tela].hasTouch) await page.tap('#botao-iniciar');
    else await page.evaluate(() => window.sim.iniciar());
    await espera(page, 400);
    await page.evaluate(() => window.sim.fecharPedido());
    await fixar(true);
    const cap = async (nome) => {
      if (PASTA && modo === MODOS[0] && (!SO_CAPTURAS || SO_CAPTURAS.includes(`${perfil}-${nome}-${tela}`))) await page.screenshot({ path: `${PASTA}/${ROTULO}-${perfil}-${nome}-${tela}.png` });
    };
    const dinamica = async (nome, opcoes) => {
      if (!DINAMICA) return;
      const tem = await page.evaluate(() => !!(window.sim.casa?.cena?.() ?? window.sim.cena).desempenho);
      if (!tem) return;
      await fixar(false);
      await espera(page, 2500); // escalonamento assenta
      linha(`${nome}+dinamica`, await medir(page, SEGUNDOS, opcoes));
      await fixar(true);
    };
    if (CENAS.includes('parede')) {
      await page.evaluate(() => {
        window.sim.exemplo('caixinhas');
        window.sim.etapa('caixinhas');
        window.sim.posicionar(45, 165, -90, -6);
      });
      await espera(page, 1500);
      await cap('parede');
      linha('parede', await medir(page, SEGUNDOS));
      await dinamica('parede');
    }
    if (CENAS.includes('teste')) {
      await page.evaluate(() => {
        window.sim.exemplo('quadro');
        window.sim.etapa('testar');
        window.sim.ligarTudo();
        window.sim.posicionar(165, 240, 25, 12);
      });
      await espera(page, 1500);
      await cap('teste');
      linha('teste', await medir(page, SEGUNDOS));
      await dinamica('teste');
    }
    if (CENAS.includes('close')) {
      await page.evaluate(() => {
        window.sim.etapa('quadro');
        window.sim.posicionar(100, 320, 180, 0);
      });
      await espera(page, 300);
      await page.evaluate(() => window.sim.close.demo('quadro'));
      await espera(page, 1800);
      await cap('close');
      linha('close', await medir(page, SEGUNDOS));
      await page.evaluate(() => window.sim.close.sair());
      await espera(page, 900);
    }
    if (CENAS.includes('casa')) {
      const t0 = Date.now();
      await page.evaluate(async () => {
        const casa = await window.sim.abrirCasa();
        document.querySelector('[data-acao="modelo"]').click();
        casa.construir();
      });
      await page.waitForFunction(() => window.sim.casa?.cena?.(), null, { timeout: 120000 });
      const montarMs = Date.now() - t0;
      await fixar(true);
      await espera(page, 1500);
      const m = await medir(page, SEGUNDOS, { andar: true });
      m.montarCasaMs = montarMs;
      await cap('casa');
      linha('casa', m);
      await dinamica('casa', { andar: true });
      if (PISCA_S > 0 && DINAMICA) {
        await fixar(false);
        await espera(page, 500);
        linha(`casa+pisca${PISCA_S}s`, await medir(page, PISCA_S, { andar: true }));
        await fixar(true);
      }
    }
  } catch (e) {
    console.log(`FALHA ${modo} ${perfil} ${tela}: ${e.message}`);
    resultados.push({ rotulo: ROTULO, modo, perfil, tela, cena: 'erro', erro: e.message });
  }
  if (erros.length) {
    console.log(`erros na pagina: ${erros.slice(0, 3).join(' | ')}`);
    resultados.push({ rotulo: ROTULO, modo, perfil, tela, cena: 'erros-pagina', erros: erros.slice(0, 5) });
  }
  await browser.close();
}

if (PASTA) await mkdir(PASTA, { recursive: true });
for (const modo of MODOS) for (const perfil of PERFIS) for (const tela of TELAS) await rodar(modo, perfil, tela);
if (SAIDA) await writeFile(SAIDA, JSON.stringify(resultados, null, 1));
const falhas = resultados.filter((r) => r.cena === 'erro' || r.cena === 'erros-pagina').length;
console.log(falhas ? `${falhas} problema(s)` : 'medicao completa');
process.exit(falhas ? 1 : 0);
