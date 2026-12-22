// Tutorial no modo Livre (rodada 22): liga o roteiro puro (src/jogo/tutorial.js) a partida do Livre. A cada mudanca do
// estado reavalia o passo (avanca sozinho quando o estado mostra que foi feito), registra os eventos que nao sao estado
// (testador "correta" na tomada, multimetro 127 V no close da tomada, Inspecao aberta), conta o tempo, desenha o
// cartao, o marcador 3D, a seta na borda e as marcas no close, e destaca o material do passo. Salvo com a casa.
import {
  contextoTutorial, avancar, estadoDoTutorial, registrarEvento, pularPasso, normalizarProgresso, criarProgresso, resumoConclusao, EVENTOS, textos,
} from './jogo/tutorial.js';
import { criarTutorialUi } from './ui/tutorialUi.js';
import { criarMarcador, direcaoNaTela } from './cena/marcadorTutorial.js';
import { QUADRO } from './jogo/montagem.js';

/**
 * { jogo, fase, regras, cena, interacao, hud, raizHud, montagem() (o close), toque() → bool, progresso (do save),
 *   som, aoMudar() (salvar), aoRecomecar(), aoAtivo(ativo) (menu) }.
 * Devolve { progresso, ativo, registrar(ev), dica(), pular(), sair(), retomar(), recomecar(novo), tecla(e), sim }.
 */
export function criarTutorialLivre({ jogo, fase, regras, cena, interacao, hud, raizHud, montagem, toque, progresso, som, aoMudar, aoRecomecar, aoAtivo = () => {} }) {
  let prog = progresso ? normalizarProgresso(progresso, regras) : criarProgresso();
  let est = null;
  let sujo = true;
  let fimMostrado = prog.concluido;
  const tx = textos(regras);
  const ui = criarTutorialUi(raizHud, {
    aoMostrarOnde: (v) => {
      if (v) interacao.avisar(est?.alvo?.abrir ?? 'O marcador amarelo pisca no lugar (ou a seta aponta para ele).', 2600);
      desenharMarcador();
    },
    aoLivre: () => {
      ui.fecharFim();
      mudar({ ...prog, ativo: false });
      interacao.avisar('Livre nesta casa: o tutorial acabou. ☰ → Recomeçar tutorial começa de novo.', 3600);
    },
    aoRecomecar: () => {
      ui.fecharFim();
      aoRecomecar();
    },
    aoAbrir: (aberto) => {
      if (aberto && !toque()) cena.controles.soltar(); // para clicar em "Mostrar onde"
    },
  });
  const marcador = criarMarcador(cena.cena3d);
  // Mouse travado de novo (clique no canvas): o painel recolhe.
  cena.controles.pointer.addEventListener('lock', () => ui.aberto && ui.abrir(false));

  function mudar(novo) {
    const antes = prog;
    prog = novo;
    sujo = true;
    if (antes.ativo !== prog.ativo) aoAtivo(prog.ativo);
    aoMudar();
  }
  const ctx = () => contextoTutorial(jogo.estado, fase, regras, prog);
  function reavaliar() {
    sujo = false;
    if (!prog.ativo) {
      ui.esconder();
      marcador.esconder();
      hud.destacarMaterial([]);
      est = null;
      return;
    }
    const c = ctx();
    const novo = avancar(prog, c);
    if (novo !== prog) {
      const feito = tx.passos[prog.passo];
      prog = novo;
      aoMudar();
      som?.tocar('encaixe', { volume: 0.5 });
      if (!prog.concluido) interacao.avisar(`✓ ${feito.titulo} · Passo ${prog.passo + 1}: ${tx.passos[prog.passo].curto}`, 3600);
      ui.definirOnde(false);
    }
    est = estadoDoTutorial(ctx(), prog);
    ui.render(est, { toque: toque(), close: cena.close.ativo });
    hud.destacarMaterial(est.material);
    if (prog.concluido && !fimMostrado) {
      fimMostrado = true;
      ui.mostrarFim(resumoConclusao(ctx(), prog));
    }
    desenharMarcador();
  }
  function desenharMarcador() {
    const m = est?.alvo?.mundo;
    if (!ui.mostrandoOnde || !m || cena.close.ativo || cena.close.emTransicao) marcador.esconder();
    else marcador.mostrar(m.pos, m.normal);
  }
  jogo.assinar(() => (sujo = true));

  // Eventos que nao sao estado: testador "correta" (no mundo), multimetro 127 V no close da tomada, Inspecao aberta.
  function registrar(ev) {
    if (!prog.ativo || prog.eventos.includes(ev)) return;
    mudar(registrarEvento(prog, ev));
  }
  function olharEventos() {
    const id = est?.id;
    if (id !== 'testar') return;
    const mw = interacao.medicaoMundo?.();
    if (mw?.ferramenta === 'testador' && mw.diagnostico === 'correta') registrar(EVENTOS.testador);
    const mc = montagem();
    const T = regras.livre.tutorial;
    const cxT = ctx().p.cxT;
    if (cena.close.ativo && mc && cxT && mc.onde === cxT) {
      const l = mc.leitura?.();
      const v = l?.ferramenta === 'multimetro' && l.modo === 'V' ? parseFloat(String(l.leitura).replace(',', '.')) : NaN;
      if (v >= T.medicaoV.min && v <= T.medicaoV.max) registrar(EVENTOS.multimetro);
    }
  }

  // ---------- a cada quadro ----------
  let tEventos = 0, tMarcas = 0;
  cena.aoQuadro((dt) => {
    if (!prog.ativo) {
      if (sujo) reavaliar();
      return;
    }
    if (!prog.concluido && document.visibilityState !== 'hidden') prog.tempoS += Math.min(dt, 0.5);
    tEventos += dt;
    if (tEventos > 0.25) {
      tEventos = 0;
      olharEventos();
    }
    if (sujo) reavaliar();
    // Close: o marcador some; no lugar, as marcas no borne/ponta certos.
    const noClose = cena.close.ativo && !cena.close.emTransicao;
    if (marcador.atualizar(dt)) cena.desempenho.redesenhar();
    if (noClose !== marcasNoClose) {
      marcasNoClose = noClose;
      desenharMarcador();
      ui.render(est ?? estadoDoTutorial(ctx(), prog), { toque: toque(), close: noClose });
    }
    tMarcas += dt;
    if (tMarcas > 0.2) {
      tMarcas = 0;
      desenharMarcas(noClose);
    }
  });
  let marcasNoClose = false;
  function desenharMarcas(noClose) {
    const alvo = est?.alvo;
    // Seta na borda (mundo, com "Mostrar onde" ligado e o alvo fora de vista).
    if (!noClose && ui.mostrandoOnde && alvo?.mundo && jogo.estado.vista === 'primeira-pessoa') {
      const d = direcaoNaTela(cena.camera, alvo.mundo.pos, innerWidth, innerHeight);
      ui.seta(d.dentro ? null : d);
    } else ui.seta(null);
    // Marcas no close: os alvos do item que falta, se for neste lugar.
    const mc = montagem();
    const c = alvo?.close;
    if (!noClose || !mc || !c || (c.onde !== mc.onde && !(c.onde === QUADRO && mc.onde === QUADRO))) return void ui.marcas([]);
    const naTela = mc.estadoDebug?.().alvos ?? [];
    const lista = [];
    for (const a of c.ids) {
      const k = naTela.find((x) => x.tipo === a.tipo && x.id === a.id) ?? (a.tipo === 'componente' ? naTela.find((x) => x.id === a.id) : null);
      if (!k) continue;
      const x = k.x1 != null ? (k.x1 + k.x2) / 2 : k.x, y = k.y1 != null ? (k.y1 + k.y2) / 2 : k.y;
      const r = k.x1 != null ? Math.max(14, Math.min(60, Math.max(k.x2 - k.x1, k.y2 - k.y1) / 2 + 6)) : Math.max(14, (k.r ?? 12) + 6);
      lista.push({ x, y, r });
    }
    ui.marcas(lista.slice(0, 4));
  }

  function dica() {
    if (!est) return;
    interacao.avisar(est.dica || est.texto, 5200);
    ui.definirOnde(true);
  }
  function pular() {
    if (!prog.ativo || prog.concluido) return;
    ui.confirmar(tx.pular, () => {
      const t = tx.passos[prog.passo].titulo;
      mudar(pularPasso(prog, regras));
      interacao.avisar(`Passo pulado: ${t}.`, 2400);
    });
  }
  function sair() {
    mudar({ ...prog, ativo: false });
    interacao.avisar(tx.sair, 4200);
  }
  function retomar() {
    mudar({ ...prog, ativo: true });
    interacao.avisar(tx.retomar(prog.passo + 1, tx.passos.length, tx.passos[prog.passo].titulo), 3000);
  }
  function recomecar() {
    prog = criarProgresso();
    fimMostrado = false;
    ui.fecharFim();
    ui.definirOnde(false);
    sujo = true;
    aoAtivo(true);
  }
  // T: abre/fecha o cartao do passo (no PC o mouse solta para clicar em "Mostrar onde").
  function tecla(e) {
    if (!prog.ativo || e.code !== 'KeyT' || e.repeat) return false;
    ui.abrir(!ui.aberto);
    return true;
  }
  aoAtivo(prog.ativo);
  return {
    get progresso() {
      return prog;
    },
    get ativo() {
      return prog.ativo;
    },
    get estado() {
      return est;
    },
    ui,
    registrar,
    dica,
    pular,
    sair,
    retomar,
    recomecar,
    tecla,
    fecharFim: () => ui.fecharFim(),
    sim: {
      estado: () => est,
      progresso: () => prog,
      ctx: () => ctx(),
      registrar,
      pular: () => {
        mudar(pularPasso(prog, regras));
      },
      dica,
      sair,
      retomar,
      mostrarOnde: (v = true) => ui.definirOnde(v),
      abrir: (v = true) => ui.abrir(v),
      marcador: () => ({ visivel: marcador.visivel, pos: marcador.grupo.position.clone().multiplyScalar(100) }),
      fimAberto: () => ui.fimAberto,
      reavaliar,
    },
  };
}
