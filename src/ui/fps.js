// Contador de FPS discreto (modo dev). Atualiza o texto a cada meio segundo.

export function criarContadorFps(el) {
  let quadros = 0;
  let tempo = 0;
  el.hidden = false;
  return (dt) => {
    quadros++;
    tempo += dt;
    if (tempo >= 0.5) {
      el.textContent = `${Math.round(quadros / tempo)} FPS`;
      quadros = 0;
      tempo = 0;
    }
  };
}
