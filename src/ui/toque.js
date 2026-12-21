// Controles de toque (celular/tablet): joystick, olhar por arrasto, botao de acao (Usar / Segurar),
// botoes contextuais da etapa, Planta/Pedido no topo e a dica de girar o celular.
// So DOM: chama as mesmas acoes de src/interacao.js e os controles da cena; nao conhece three.js.
//
// Pointer Events com captura por controle, cada dedo rastreado pelo pointerId (criarDedos). Tudo zera em
// pointercancel, lostpointercapture, blur, aba escondida, rotacao e no primeiro dedo de um toque novo
// (isPrimary: nenhum outro dedo na tela), entao um dedo "perdido" nunca deixa nada preso.
import { eixoJoystick, pinoJoystick, deltaOlhar, DELTA_ALTURA, criarDedos } from './toqueLogica.js';

const ROTULOS = {
  remover: ['Remover', 'Remover o que está na mira'],
  desfazer: ['Desfazer', 'Desfazer o último ponto de passagem'],
  cancelar: ['Cancelar', 'Cancelar o traçado'],
  'alt-5': ['−5', 'Descer 5 cm'],
  'alt-1': ['−1', 'Descer 1 cm'],
  'alt+1': ['+1', 'Subir 1 cm'],
  'alt+5': ['+5', 'Subir 5 cm'],
  prancheta: ['Prancheta', 'Abrir a prancheta'],
  bancada: ['Bancada', 'Abrir a bancada de carretéis'],
  montagem: ['Montar (dev)', 'Montagem automática da etapa (só modo dev)'],
  material: ['Material', 'Abrir o menu de equipamentos'],
  abrir: ['Abrir', 'Montar de perto a caixa ou o quadro'],
};
const SENSIBILIDADE_OLHAR = 1.1;
// Onde o arrasto NAO vira olhar: controles, campos e areas que rolam. Todo o resto da tela olha
// (inclusive por cima de paineis do HUD que nao sao botao), sem depender de area "livre".
const NAO_OLHA = 'button, a, input, select, textarea, label, summary, .toque-joystick, .faixa-meio, .hud-ferramentas, .painel-cheio, .modal, .close-ui, .livre-barra, .livre-material, .livre-inspecao, .hud-menu, .hud-ajuda';
const ATIVO = { passive: false };
const ehDedo = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';

const el = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};

function capturar(alvo, id) {
  try {
    alvo.setPointerCapture(id);
  } catch {
    /* dedo ja saiu ou navegador sem captura: os ouvintes na janela seguem pelo pointerId */
  }
}
function liberar(alvo, id) {
  try {
    if (id != null && alvo.hasPointerCapture?.(id)) alvo.releasePointerCapture(id);
  } catch {
    /* nada */
  }
}

/** Botao que age no pointerdown do dedo (funciona com outro dedo no joystick); clique de mouse tambem. */
function aoTocar(alvo, fn) {
  let ultimoDedo = -Infinity;
  alvo.addEventListener('pointerdown', (e) => {
    if (!ehDedo(e)) return;
    e.preventDefault();
    ultimoDedo = performance.now();
    fn(e);
  }, ATIVO);
  alvo.addEventListener('click', (e) => {
    if (performance.now() - ultimoDedo < 800) return; // clique gerado pelo mesmo toque
    fn(e);
  });
}

/**
 * raiz: #hud. canvas: o canvas da cena. controles: criarControles.
 * acoes: { usar, segurarInicio, segurarFim, remover, desfazer, cancelar, ajustarAltura, painelDaEtapa,
 *          alternarPlanta, alternarPedido }. contexto(): { iniciado, vista, pedidoAberto, painel }.
 */
const SEGURAR_MS = 600;
const SEGURAR_PX = 12;
export function criarToque(raiz, { canvas, controles, acoes, contexto, semPedido = false, semTopo = false, rotuloPedido = 'Pedido', atrasoMiraMs = 220 }) {
  const dedos = criarDedos();
  let naObra = false; // atualizado no render: jogando em primeira pessoa, sem painel nem pedido

  // ---------- topo: Planta e Pedido ----------
  const botaoPlanta = el('button', 'toque-botao', 'Planta');
  const botaoPedido = el('button', 'toque-botao', rotuloPedido);
  for (const b of [botaoPlanta, botaoPedido]) b.type = 'button';
  aoTocar(botaoPlanta, () => acoes.alternarPlanta());
  aoTocar(botaoPedido, () => acoes.alternarPedido());
  const topo = el('div', 'toque-topo');
  topo.append(botaoPlanta);
  if (!semPedido) topo.append(botaoPedido);

  // ---------- joystick (anda; deflexao total corre) ----------
  const pino = el('div', 'toque-pino');
  const joystick = el('div', 'toque-joystick');
  joystick.setAttribute('aria-label', 'Joystick: arraste para andar');
  joystick.append(pino);
  let joy = null; // { cx, cy, raio }
  function moverJoystick(x, y) {
    const dx = x - joy.cx;
    const dy = y - joy.cy;
    const p = pinoJoystick(dx, dy, joy.raio);
    pino.style.transform = `translate(${p.x}px, ${p.y}px)`;
    const e = eixoJoystick(dx, dy, joy.raio);
    controles.definirAnalogico(e);
    joystick.classList.toggle('correndo', e.correr);
  }
  function soltarJoystick() {
    joy = null;
    pino.style.transform = '';
    joystick.classList.remove('correndo', 'ativo');
    controles.definirAnalogico();
  }
  joystick.addEventListener('pointerdown', (e) => {
    if (!ehDedo(e) || !naObra) return;
    e.preventDefault();
    const antigo = dedos.tomar('joystick', e.pointerId); // dedo novo assume (troca rapida de dedo)
    liberar(joystick, antigo);
    capturar(joystick, e.pointerId);
    const r = joystick.getBoundingClientRect();
    joy = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, raio: r.width / 2 };
    joystick.classList.add('ativo');
    moverJoystick(e.clientX, e.clientY);
  }, ATIVO);

  // ---------- olhar: arrastar em qualquer parte da cena que nao seja controle ----------
  let olhar = null; // { x, y }
  document.addEventListener('pointerdown', (e) => {
    if (!ehDedo(e) || !naObra || e.defaultPrevented) return;
    if (e.target?.closest?.(NAO_OLHA)) return;
    e.preventDefault();
    dedos.tomar('olhar', e.pointerId);
    capturar(canvas, e.pointerId); // o canvas nunca e recriado
    olhar = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    // Rodada 18: segurar o dedo parado na cena = ajuda do que esta na mira (acoes.ajuda).
    clearTimeout(tSegurar);
    if (acoes.ajuda) tSegurar = setTimeout(() => olhar && Math.hypot(olhar.x - olhar.x0, olhar.y - olhar.y0) < SEGURAR_PX && acoes.ajuda(), SEGURAR_MS);
  }, ATIVO);
  let tSegurar = null;
  function soltarOlhar() {
    clearTimeout(tSegurar);
    olhar = null;
  }

  // ---------- botao de acao: Usar (toque) ou Segurar (segura o dedo) ----------
  const acao = el('button', 'toque-acao', 'Usar');
  acao.type = 'button';
  let modo = null;
  let segurando = false;
  let ultimoUsarDedo = -Infinity;
  acao.addEventListener('pointerdown', (e) => {
    if (!ehDedo(e)) return;
    e.preventDefault();
    ultimoUsarDedo = performance.now();
    if (modo === 'usar') {
      acao.classList.add('apertado');
      dedos.tomar('acao', e.pointerId);
      acoes.usar();
      // Rodada 20: continuar segurando o Usar = zoom de mira (o FOV estreita; soltar volta).
      clearTimeout(tMira);
      if (acoes.mirarZoom) tMira = setTimeout(() => dedos.dedo('acao') != null && (mirando = true, acoes.mirarZoom(true)), atrasoMiraMs);
    } else if (modo === 'segurar') {
      liberar(acao, dedos.tomar('acao', e.pointerId));
      acao.classList.add('apertado');
      if (!segurando) {
        segurando = true;
        acoes.segurarInicio();
      }
    }
    capturar(acao, e.pointerId);
  }, ATIVO);
  let tMira = null;
  let mirando = false;
  function soltarAcao() {
    acao.classList.remove('apertado');
    clearTimeout(tMira);
    if (mirando) {
      mirando = false;
      acoes.mirarZoom?.(false);
    }
    if (segurando) {
      segurando = false;
      acoes.segurarFim();
    }
  }
  acao.addEventListener('click', () => {
    if (modo === 'usar' && performance.now() - ultimoUsarDedo > 800) acoes.usar(); // mouse (depuracao)
  });

  // ---------- movimento e fim de cada dedo (na janela: chega mesmo se a captura falhar) ----------
  window.addEventListener('pointermove', (e) => {
    const papel = dedos.papelDe(e.pointerId);
    if (!papel) return;
    if (e.cancelable) e.preventDefault();
    if (papel === 'joystick' && joy) moverJoystick(e.clientX, e.clientY);
    else if (papel === 'olhar' && olhar) {
      const d = deltaOlhar(e.clientX - olhar.x, e.clientY - olhar.y, window.innerWidth, SENSIBILIDADE_OLHAR);
      olhar.x = e.clientX;
      olhar.y = e.clientY;
      controles.olhar(d.yaw, d.pitch);
    }
  }, ATIVO);
  const fimDedo = (e) => {
    const papel = dedos.soltar(e.pointerId);
    if (papel === 'joystick') soltarJoystick();
    else if (papel === 'olhar') soltarOlhar();
    else if (papel === 'acao') soltarAcao();
  };
  for (const tipo of ['pointerup', 'pointercancel']) window.addEventListener(tipo, fimDedo);
  for (const alvo of [joystick, canvas, acao]) alvo.addEventListener('lostpointercapture', fimDedo);

  /** Solta tudo: joystick ao centro, olhar livre, Segurar solto. */
  function zerar() {
    for (const id of [dedos.dedo('joystick'), dedos.dedo('olhar'), dedos.dedo('acao')]) {
      for (const alvo of [joystick, canvas, acao]) liberar(alvo, id);
    }
    dedos.zerar();
    soltarJoystick();
    soltarOlhar();
    soltarAcao();
  }
  // Primeiro dedo de um toque novo: nenhum outro dedo esta na tela, qualquer estado antigo e lixo.
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && e.isPrimary && dedos.quantos) zerar();
  }, { capture: true });
  window.addEventListener('blur', zerar);
  window.addEventListener('pagehide', zerar);
  document.addEventListener('visibilitychange', () => document.hidden && zerar());
  window.addEventListener('orientationchange', zerar);
  try {
    screen.orientation?.addEventListener('change', zerar);
  } catch {
    /* sem screen.orientation */
  }

  // ---------- botoes contextuais da etapa ----------
  const contextoBotoes = el('div', 'toque-contexto');
  const botoes = {};
  for (const [id, [texto, rotulo]] of Object.entries(ROTULOS)) {
    const b = el('button', `toque-botao tq-${id.startsWith('alt') ? 'alt' : id}`, texto);
    b.type = 'button';
    b.setAttribute('aria-label', rotulo);
    b.hidden = true;
    aoTocar(b, () => {
      if (id in DELTA_ALTURA) acoes.ajustarAltura(DELTA_ALTURA[id]);
      else if (id === 'prancheta' || id === 'bancada') acoes.painelDaEtapa(true);
      else if (id === 'montagem') acoes.montagemAutomatica(); // so no modo dev
      else acoes[id]();
    });
    botoes[id] = b;
    contextoBotoes.append(b);
  }

  // ---------- dica: girar o celular ----------
  const girar = el('div', 'toque-girar');
  girar.setAttribute('role', 'status');
  const fecharGirar = el('button', 'toque-girar-fechar', '×');
  fecharGirar.type = 'button';
  fecharGirar.setAttribute('aria-label', 'Dispensar dica');
  girar.append(el('span', '', 'Gire o celular para jogar melhor'), fecharGirar);
  let girarDispensado = false;
  aoTocar(fecharGirar, () => {
    girarDispensado = true;
    girar.hidden = true;
  });
  const emPe = matchMedia('(orientation: portrait)');

  const camada = el('div', 'toque-camada');
  camada.append(topo, joystick, contextoBotoes, acao, girar);
  raiz.append(camada);

  // Sem clique sintetico, menu de toque longo, selecao nem rolagem saindo dos controles e da cena.
  for (const alvo of [camada, canvas]) {
    alvo.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), ATIVO);
    alvo.addEventListener('touchmove', (e) => e.cancelable && e.preventDefault(), ATIVO);
  }
  document.addEventListener('contextmenu', (e) => {
    if (!e.target?.closest?.('input, textarea, select')) e.preventDefault();
  });

  // Dois dedos: com o joystick (ou o olhar) seguro, o navegador nao gera "click" no toque de outro
  // dedo num botao do HUD (Concluir, ferramentas...). Aqui o toque vira clique ao levantar o dedo.
  const tapsHud = new Map(); // pointerId -> botao
  let cliqueProprio = null;
  document.addEventListener('pointerdown', (e) => {
    if (!ehDedo(e) || e.isPrimary || !dedos.quantos) return;
    const b = e.target?.closest?.('#hud button, #hud .titulo, #hud .hud-pedido h2');
    if (b && !camada.contains(b)) tapsHud.set(e.pointerId, b);
  });
  document.addEventListener('pointerup', (e) => {
    const b = tapsHud.get(e.pointerId);
    tapsHud.delete(e.pointerId);
    if (!b || !b.isConnected) return;
    const sob = document.elementFromPoint(e.clientX, e.clientY);
    if (!sob || !b.contains(sob)) return;
    cliqueProprio = { b, ate: performance.now() + 600 };
    b.click();
  });
  document.addEventListener('pointercancel', (e) => tapsHud.delete(e.pointerId));
  document.addEventListener('click', (e) => {
    // o clique nativo que por acaso venha depois do nosso nao conta duas vezes
    if (e.isTrusted && cliqueProprio && performance.now() < cliqueProprio.ate && cliqueProprio.b.contains(e.target)) {
      e.stopImmediatePropagation();
      e.preventDefault();
      cliqueProprio = null;
    }
  }, true);

  // ---------- a cada quadro: so mexe no DOM quando muda ----------
  let chave = '';
  function render(vm) {
    const ctx = contexto();
    const jogando = ctx.iniciado && !ctx.painel && !ctx.pedidoAberto && !ctx.close;
    naObra = jogando && ctx.vista === 'primeira-pessoa';
    const t = vm.toque ?? { acao: null, botoes: [] };
    const novaChave = [jogando, naObra, ctx.vista, t.acao, t.botoes.join(','), emPe.matches, girarDispensado, ctx.iniciado].join('|');
    if (novaChave === chave) return;
    chave = novaChave;
    topo.hidden = !jogando || semTopo;
    botaoPlanta.textContent = ctx.vista === 'planta' ? 'Obra' : 'Planta';
    joystick.hidden = !naObra;
    if (!naObra) zerar();
    modo = naObra ? t.acao : null;
    acao.hidden = !modo;
    acao.textContent = modo === 'segurar' ? 'Segurar' : 'Usar';
    acao.classList.toggle('segurar', modo === 'segurar');
    if (modo !== 'segurar') soltarAcao();
    const visiveis = new Set(naObra ? t.botoes : []);
    for (const [id, b] of Object.entries(botoes)) b.hidden = !visiveis.has(id);
    contextoBotoes.hidden = !visiveis.size;
    contextoBotoes.classList.toggle('com-altura', visiveis.has('alt+1'));
    girar.hidden = !jogando || !emPe.matches || girarDispensado; // nunca sobre o pedido ou os paineis
  }

  /** Debug/testes: o que esta preso agora. */
  const estadoDebug = () => ({ joystick: dedos.dedo('joystick'), olhar: dedos.dedo('olhar'), acao: dedos.dedo('acao'), segurando, pino: pino.style.transform || '' });

  return { render, elemento: camada, zerar, estadoDebug };
}
