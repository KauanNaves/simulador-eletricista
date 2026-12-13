// App instalavel (PWA): service worker (offline e aviso de versao nova), botao "Instalar app",
// dica do iOS e tela cheia + paisagem no celular. Tudo opcional: sem suporte (ou dentro de um iframe
// que ignora service worker e tela cheia) o jogo segue igual.

let pedidoInstalar = null; // evento beforeinstallprompt guardado
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((fn) => fn());

function casa(q) {
  try {
    return matchMedia(q).matches;
  } catch {
    return false;
  }
}

/** Ja aberto como app instalado (sem barra do navegador). */
export function instalado() {
  return casa('(display-mode: standalone)') || casa('(display-mode: fullscreen)') || navigator.standalone === true;
}

/** iPhone/iPad no Safari: nao tem beforeinstallprompt; a instalacao e pelo Compartilhar. */
export function ehIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** O que a tela inicial deve oferecer: 'instalar' (botao), 'ios' (dica) ou null. */
export function ofertaInstalacao() {
  if (instalado()) return null;
  if (pedidoInstalar) return 'instalar';
  if (ehIOS()) return 'ios';
  return null;
}

/** Abre o pedido de instalacao do navegador. Devolve true se a pessoa aceitou. */
export async function instalar() {
  const p = pedidoInstalar;
  if (!p) return false;
  pedidoInstalar = null;
  avisar();
  try {
    await p.prompt();
    const { outcome } = await p.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
}

/** Avisa quando a oferta muda (evento chegou, app instalado). Devolve a funcao para parar. */
export function aoMudarOferta(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

/**
 * Celular: tela cheia e paisagem ao comecar a obra. Precisa ser chamado dentro do toque (gesto).
 * No iframe do visualizador (ou no iOS) pode falhar: tudo em try/catch, o jogo segue.
 */
export function telaCheiaPaisagem() {
  const travar = () => {
    try {
      const p = screen.orientation?.lock?.('landscape');
      p?.catch?.(() => {});
    } catch {
      /* sem trava de orientacao */
    }
  };
  try {
    const raiz = document.documentElement;
    const pedir = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
    if (!document.fullscreenElement && pedir) {
      const p = pedir.call(raiz, { navigationUI: 'hide' });
      if (p?.then) p.then(travar, () => {});
      else travar();
    } else travar();
  } catch {
    /* sem tela cheia */
  }
}

// ---------- aviso de versao nova ----------
function mostrarAvisoAtualizar(atualizar) {
  if (document.querySelector('.pwa-aviso')) return;
  const caixa = document.createElement('div');
  caixa.className = 'pwa-aviso';
  caixa.setAttribute('role', 'status');
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'pwa-atualizar';
  botao.textContent = 'Nova versão disponível — atualizar';
  botao.addEventListener('click', () => {
    botao.disabled = true;
    Promise.resolve(atualizar()).catch(() => location.reload());
  });
  const fechar = document.createElement('button');
  fechar.type = 'button';
  fechar.className = 'pwa-fechar';
  fechar.setAttribute('aria-label', 'Depois');
  fechar.textContent = '×';
  fechar.addEventListener('click', () => caixa.remove());
  caixa.append(botao, fechar);
  document.body.append(caixa);
}

async function registrarServiceWorker() {
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    const { registerSW } = await import('virtual:pwa-register');
    const atualizar = registerSW({
      onNeedRefresh: () => mostrarAvisoAtualizar(() => atualizar(true)),
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        // Procura versao nova a cada hora e ao voltar para o jogo.
        const procurar = () => reg.update().catch(() => {});
        setInterval(procurar, 60 * 60 * 1000);
        document.addEventListener('visibilitychange', () => !document.hidden && procurar());
      },
      onRegisterError: () => {},
    });
  } catch {
    /* sem service worker (iframe, navegador antigo, modo privado): o jogo funciona online */
  }
}

/** Chamado uma vez, cedo (inicio.js): guarda o pedido de instalacao e registra o service worker. */
export function iniciarPwa() {
  try {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); // mostra o nosso botao em vez da barra do navegador
      pedidoInstalar = e;
      avisar();
    });
    window.addEventListener('appinstalled', () => {
      pedidoInstalar = null;
      avisar();
    });
  } catch {
    /* nada */
  }
  if (document.readyState === 'complete') registrarServiceWorker();
  else window.addEventListener('load', registrarServiceWorker, { once: true });
}
