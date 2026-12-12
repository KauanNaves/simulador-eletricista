// Tela inicial: titulo, botao "Iniciar obra" e resumo dos controles.

export function criarTelaInicial(raiz, fase, aoIniciar) {
  const banho = fase.comodos.find((c) => c.id === 'banheiro') ?? fase.comodos[0];
  const m = (cm) => (cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 1 });
  raiz.innerHTML = `
    <div class="inicial-caixa">
      <div class="inicial-selo">Obra 1 · ${fase.nome}</div>
      <h1>Simulador de Eletricista</h1>
      <p class="sub">Banheiro de ${m(banho.larguraCm)} × ${m(banho.profundidadeCm)} m, ainda no reboco. Leia o pedido do cliente,
        confira a obra e prepare a instalação elétrica dentro da norma.</p>
      <button class="botao" type="button" id="botao-iniciar">Iniciar obra</button>
      <dl class="inicial-controles">
        <dt>Clique na tela</dt><dd>trava o mouse para olhar em volta</dd>
        <dt><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dt><dd>andar (segure <kbd>Shift</kbd> para ir mais rápido)</dd>
        <dt><kbd>M</kbd></dt><dd>alterna entre a obra e a planta baixa</dd>
        <dt><kbd>P</kbd></dt><dd>abre o pedido do cliente</dd>
        <dt><kbd>Esc</kbd></dt><dd>solta o mouse</dd>
      </dl>
    </div>`;
  const botao = raiz.querySelector('#botao-iniciar');
  botao.addEventListener('click', () => {
    raiz.hidden = true;
    aoIniciar();
  });
  setTimeout(() => botao.focus(), 0);
}
