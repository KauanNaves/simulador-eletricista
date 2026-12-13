// Controles de toque (celular/tablet): joystick, olhar por arrasto na metade direita, botao de acao
// (Usar / Segurar), botoes contextuais da etapa, Planta/Pedido no topo e a dica de girar o celular.
// So DOM: chama as mesmas acoes de src/interacao.js e os controles da cena; nao conhece three.js.
import { eixoJoystick, pinoJoystick, deltaOlhar, DELTA_ALTURA } from './toqueLogica.js';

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
};
const SENSIBILIDADE_OLHAR = 1.1;

const el = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};

/** Toque age no touchstart (funciona com outro dedo no joystick); clique de mouse tambem serve. */
function aoTocar(alvo, fn) {
  alvo.addEventListener('touchstart', (e) => {
    e.preventDefault();
    fn(e);
  }, { passive: false });
  alvo.addEventListener('click', fn);
}

const acharToque = (lista, id) => [...lista].find((t) => t.identifier === id);

/**
 * raiz: #hud. canvas: o canvas da cena (recebe o arrasto do olhar). controles: criarControles.
 * acoes: { usar, segurarInicio, segurarFim, remover, desfazer, cancelar, ajustarAltura, painelDaEtapa,
 *          alternarPlanta, alternarPedido }. contexto(): { iniciado, vista, pedidoAberto, painel }.
 */
export function criarToque(raiz, { canvas, controles, acoes, contexto }) {
  // ---------- topo: Planta e Pedido ----------
  const botaoPlanta = el('button', 'toque-botao', 'Planta');
  const botaoPedido = el('button', 'toque-botao', 'Pedido');
  for (const b of [botaoPlanta, botaoPedido]) b.type = 'button';
  aoTocar(botaoPlanta, () => acoes.alternarPlanta());
  aoTocar(botaoPedido, () => acoes.alternarPedido());
  const topo = el('div', 'toque-topo');
  topo.append(botaoPlanta, botaoPedido);

  // ---------- joystick (anda; deflexao total corre) ----------
  const pino = el('div', 'toque-pino');
  const joystick = el('div', 'toque-joystick');
  joystick.setAttribute('aria-label', 'Joystick: arraste para andar');
  joystick.append(pino);
  let joy = null; // { id, cx, cy, raio }
  function moverJoystick(t) {
    const dx = t.clientX - joy.cx;
    const dy = t.clientY - joy.cy;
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
  joystick.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (joy) return;
    const t = e.changedTouches[0];
    const r = joystick.getBoundingClientRect();
    joy = { id: t.identifier, cx: r.left + r.width / 2, cy: r.top + r.height / 2, raio: r.width / 2 };
    joystick.classList.add('ativo');
    moverJoystick(t);
  }, { passive: false });
  joystick.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = joy && acharToque(e.changedTouches, joy.id);
    if (t) moverJoystick(t);
  }, { passive: false });
  const fimJoystick = (e) => {
    if (joy && acharToque(e.changedTouches, joy.id)) soltarJoystick();
  };
  joystick.addEventListener('touchend', fimJoystick);
  joystick.addEventListener('touchcancel', fimJoystick);

  // ---------- olhar: arrastar na metade direita da cena ----------
  let olhar = null; // { id, x, y }
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault(); // toque simples na cena nao age nem vira clique de mouse
    if (olhar) return;
    const t = [...e.changedTouches].find((k) => k.clientX >= window.innerWidth / 2);
    if (t) olhar = { id: t.identifier, x: t.clientX, y: t.clientY };
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = olhar && acharToque(e.changedTouches, olhar.id);
    if (!t) return;
    const d = deltaOlhar(t.clientX - olhar.x, t.clientY - olhar.y, window.innerWidth, SENSIBILIDADE_OLHAR);
    olhar.x = t.clientX;
    olhar.y = t.clientY;
    controles.olhar(d.yaw, d.pitch);
  }, { passive: false });
  const fimOlhar = (e) => {
    if (olhar && acharToque(e.changedTouches, olhar.id)) olhar = null;
  };
  canvas.addEventListener('touchend', fimOlhar);
  canvas.addEventListener('touchcancel', fimOlhar);

  // ---------- botao de acao: Usar (toque) ou Segurar (segura o dedo) ----------
  const acao = el('button', 'toque-acao', 'Usar');
  acao.type = 'button';
  let modo = null;
  let segurandoId = null;
  acao.addEventListener('touchstart', (e) => {
    e.preventDefault();
    acao.classList.add('apertado');
    if (modo === 'segurar') {
      if (segurandoId != null) return;
      segurandoId = e.changedTouches[0].identifier;
      acoes.segurarInicio();
    } else if (modo === 'usar') acoes.usar();
  }, { passive: false });
  const fimAcao = (e) => {
    if (modo === 'segurar' && segurandoId != null && !acharToque(e.changedTouches, segurandoId)) return;
    acao.classList.remove('apertado');
    if (segurandoId != null) {
      segurandoId = null;
      acoes.segurarFim();
    }
  };
  acao.addEventListener('touchend', fimAcao);
  acao.addEventListener('touchcancel', fimAcao);
  acao.addEventListener('click', () => modo === 'usar' && acoes.usar()); // mouse (depuracao)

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

  // ---------- a cada quadro: so mexe no DOM quando muda ----------
  let chave = '';
  function render(vm) {
    const ctx = contexto();
    const jogando = ctx.iniciado && !ctx.painel && !ctx.pedidoAberto;
    const naObra = jogando && ctx.vista === 'primeira-pessoa';
    const t = vm.toque ?? { acao: null, botoes: [] };
    const novaChave = [jogando, naObra, ctx.vista, t.acao, t.botoes.join(','), emPe.matches, girarDispensado, ctx.iniciado].join('|');
    if (novaChave === chave) return;
    chave = novaChave;
    topo.hidden = !jogando;
    botaoPlanta.textContent = ctx.vista === 'planta' ? 'Obra' : 'Planta';
    joystick.hidden = !naObra;
    if (!naObra && joy) soltarJoystick();
    if (!naObra) olhar = null;
    modo = naObra ? t.acao : null;
    acao.hidden = !modo;
    acao.textContent = modo === 'segurar' ? 'Segurar' : 'Usar';
    acao.classList.toggle('segurar', modo === 'segurar');
    if (!modo && segurandoId != null) {
      segurandoId = null;
      acoes.segurarFim();
    }
    const visiveis = new Set(naObra ? t.botoes : []);
    for (const [id, b] of Object.entries(botoes)) b.hidden = !visiveis.has(id);
    contextoBotoes.hidden = !visiveis.size;
    contextoBotoes.classList.toggle('com-altura', visiveis.has('alt+1'));
    girar.hidden = !jogando || !emPe.matches || girarDispensado; // nunca sobre o pedido ou os paineis
  }

  return { render, elemento: camada };
}
