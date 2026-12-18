// Botao de som/mudo do HUD (isolado: nao mexe no resto do HUD). So DOM; o estado vem de som.js
// (salvo em localStorage). Fica no topo, a esquerda do pedido (PC) ou dos botoes Planta/Pedido (toque).
const ICONE_SOM = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const ICONE_MUDO = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/** som: o objeto de src/cena/som.js. Devolve o botao. */
export function criarBotaoMudo(raiz, som) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'hud-mudo';
  const pintar = (mudo) => {
    b.innerHTML = mudo ? ICONE_MUDO : ICONE_SOM;
    b.setAttribute('aria-label', mudo ? 'Ligar o som' : 'Desligar o som');
    b.title = mudo ? 'Som desligado (clique para ligar)' : 'Som ligado (clique para desligar)';
    b.classList.toggle('mudo', mudo);
  };
  pintar(som.mudo);
  som.aoMudar(pintar);
  let ultimoDedo = -Infinity;
  const alternar = () => {
    som.iniciar();
    som.alternarMudo();
    if (!som.mudo) som.tocar('interruptor');
  };
  // Dedo: age no pointerdown (funciona com outro dedo no joystick); mouse: clique.
  b.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    ultimoDedo = performance.now();
    alternar();
  }, { passive: false });
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (performance.now() - ultimoDedo < 800) return;
    alternar();
  });
  raiz.append(b);
  return b;
}
