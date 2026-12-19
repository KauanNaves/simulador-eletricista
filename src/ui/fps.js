// Contador de FPS discreto (modo dev). Atualiza o texto a cada meio segundo.
// Com render sob demanda conta so os quadros desenhados; parado (nada mudou na cena) mostra "parado".

export function criarContadorFps(el) {
  let quadros = 0;
  let tempo = 0;
  el.hidden = false;
  return (dt, info) => {
    if (!info || info.renderizou) quadros++;
    tempo += dt;
    if (tempo >= 0.5) {
      el.textContent = quadros ? `${Math.round(quadros / tempo)} FPS` : 'parado';
      quadros = 0;
      tempo = 0;
    }
  };
}
