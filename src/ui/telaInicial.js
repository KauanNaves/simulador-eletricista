// Tela inicial: titulo, "Iniciar obra" (e "Continuar obra" se houver save) e resumo dos controles.
import { ETAPAS } from '../jogo/estado.js';
import { ofertaInstalacao, instalar, aoMudarOferta } from '../pwa.js';

/**
 * aoIniciar(continuar: boolean). save: { estado, salvoEm } ou null. aoCasa(): abre "Construir casa" (Obra guiada).
 * livre: { aoBanheiro(), aoCasaPequena(), aoCasas(), temSave, temSavePequena, aoTutorial(), tutorial: { passo, ativo,
 * concluido } | null } (modo Livre, a primeira opcao) ou null. Rodada 22: "Tutorial · Banheiro" e o primeiro botao do
 * Livre (destacado para quem nunca jogou o Livre).
 */
export function criarTelaInicial(raiz, fase, aoIniciar, save = null, aoCasa = null, livre = null) {
  const banho = fase.comodos.find((c) => c.id === 'banheiro') ?? fase.comodos[0];
  const m = (cm) => (cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 1 });
  const tut = livre?.tutorial ?? null;
  const novato = !!livre && !livre.temSave && !livre.temSavePequena && !tut;
  const textoTutorial = !tut ? 'Tutorial · Banheiro' : tut.ativo && !tut.concluido ? `Continuar tutorial (passo ${tut.passo + 1})` : 'Casa do tutorial';
  raiz.innerHTML = `
    <div class="inicial-caixa">
      <div class="inicial-selo">Simulador · eletricista residencial</div>
      <h1>Simulador de Eletricista</h1>
      ${livre ? `<section class="inicial-modo inicial-livre">
        <h2>Livre</h2>
        <p class="sub">Sem etapas: escolha disjuntores, tomadas, lâmpadas, conduítes e fios no menu e monte do seu jeito. A energia é ao vivo: ligue o geral e veja acender (ou desarmar).</p>
        <div class="inicial-botoes">
          ${livre.aoTutorial ? `<button class="botao${novato || (tut?.ativo && !tut.concluido) ? ' destaque' : ' secundario'}" type="button" id="botao-tutorial" title="Primeira instalação guiada: luz e tomada em circuitos separados, geral e DR (127/220 V)">${textoTutorial}</button>` : ''}
          <button class="botao${novato ? ' secundario' : ''}" type="button" id="botao-livre">${livre.temSave ? 'Continuar no banheiro' : 'Banheiro pronto'}</button>
          ${livre.aoCasaPequena ? `<button class="botao secundario" type="button" id="botao-livre-pequena">${livre.temSavePequena ? 'Continuar na casa pequena' : 'Casa pequena'}</button>` : ''}
          <button class="botao secundario" type="button" id="botao-livre-casa">Minhas casas</button>
        </div>
      </section>` : ''}
      <div class="inicial-modos">
        <section class="inicial-modo">
          <h2>Obra guiada: banheiro</h2>
          <p class="sub">Banheiro de ${m(banho.larguraCm)} × ${m(banho.profundidadeCm)} m, ainda no reboco. Leia o pedido do cliente,
            confira a obra e prepare a instalação elétrica dentro da norma.</p>
          <div class="inicial-botoes">
            ${save ? `<button class="botao" type="button" id="botao-continuar">Continuar obra</button>` : ''}
            <button class="botao${save ? ' secundario' : ''}" type="button" id="botao-iniciar">${save ? 'Nova obra' : 'Iniciar obra'}</button>
          </div>
        </section>
        ${aoCasa ? `<section class="inicial-modo">
          <h2>Obra guiada: casa</h2>
          <p class="sub">Desenhe a planta baixa (paredes, portas, janelas e cômodos), o jogo sobe as paredes e você faz a elétrica nas 9 etapas (a norma avaliada no teste).</p>
          <div class="inicial-botoes"><button class="botao secundario" type="button" id="botao-casa">Construir casa</button></div>
        </section>` : ''}
      </div>
      <div class="inicial-instalar" hidden>
        <button class="botao secundario" type="button" id="botao-instalar">Instalar app</button>
        <p class="inicial-ios" hidden>Para instalar no iPhone: <strong>Compartilhar → Adicionar à Tela de Início</strong></p>
      </div>
      ${save ? `<p class="inicial-save">Obra salva na etapa ${save.estado.etapa + 1} · ${ETAPAS[save.estado.etapa]?.nome ?? ''}${quando(save.salvoEm)}</p>` : ''}
      <dl class="inicial-controles so-pc">
        <dt>Clique na tela</dt><dd>trava o mouse para olhar em volta</dd>
        <dt><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dt><dd>andar (segure <kbd>Shift</kbd> para ir mais rápido)</dd>
        <dt><kbd>M</kbd></dt><dd>alterna entre a obra e a planta baixa</dd>
        <dt><kbd>P</kbd></dt><dd>abre o pedido do cliente</dd>
        <dt><kbd>Esc</kbd></dt><dd>solta o mouse</dd>
      </dl>
      <dl class="inicial-controles so-toque">
        <dt>Joystick</dt><dd>no canto esquerdo: anda (empurre até o fim para correr)</dd>
        <dt>Arrastar</dt><dd>em qualquer parte da tela fora dos botões: olha em volta</dd>
        <dt>Usar</dt><dd>age no que está na mira; nas etapas de segurar, segure o botão</dd>
        <dt>Planta · Pedido</dt><dd>botões no topo: planta baixa e pedido do cliente</dd>
      </dl>
    </div>`;
  const botao = raiz.querySelector('#botao-iniciar');
  const continuar = raiz.querySelector('#botao-continuar');
  botao.addEventListener('click', () => {
    raiz.hidden = true;
    aoIniciar(false);
  });
  raiz.querySelector('#botao-livre')?.addEventListener('click', () => {
    raiz.hidden = true;
    livre.aoBanheiro();
  });
  raiz.querySelector('#botao-tutorial')?.addEventListener('click', () => {
    raiz.hidden = true;
    livre.aoTutorial();
  });
  raiz.querySelector('#botao-livre-pequena')?.addEventListener('click', () => {
    raiz.hidden = true;
    livre.aoCasaPequena();
  });
  raiz.querySelector('#botao-livre-casa')?.addEventListener('click', () => {
    raiz.hidden = true;
    livre.aoCasas();
  });
  raiz.querySelector('#botao-casa')?.addEventListener('click', () => {
    raiz.hidden = true;
    aoCasa();
  });
  continuar?.addEventListener('click', () => {
    raiz.hidden = true;
    aoIniciar(true);
  });
  // App instalavel: botao quando o navegador oferece, dica no iOS, nada quando ja esta instalado.
  const areaInstalar = raiz.querySelector('.inicial-instalar');
  const botaoInstalar = raiz.querySelector('#botao-instalar');
  const dicaIos = raiz.querySelector('.inicial-ios');
  const mostrarOferta = () => {
    const o = ofertaInstalacao();
    areaInstalar.hidden = !o;
    botaoInstalar.hidden = o !== 'instalar';
    dicaIos.hidden = o !== 'ios';
  };
  botaoInstalar.addEventListener('click', () => instalar().finally(mostrarOferta));
  aoMudarOferta(mostrarOferta);
  mostrarOferta();
  setTimeout(() => ((novato ? raiz.querySelector('#botao-tutorial') : null) ?? raiz.querySelector('#botao-livre') ?? continuar ?? botao).focus(), 0);
}

function quando(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return ` · salva em ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}
