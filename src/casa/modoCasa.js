// Modo "Construir casa": lista de projetos -> editor de planta -> casa em 3D (primeira pessoa) e de volta.
// O banheiro de treino (main.js) para e libera o 3D antes de chamar abrirModoCasa.
import { criarListaProjetos } from '../editor/listaProjetos.js';
import { criarEditor } from '../editor/editor.js';
import { projetoParaFase } from '../jogo/planta/fase.js';
import { criarCena } from '../cena/index.js';
import { criarToque } from '../ui/toque.js';
import { telaCheiaPaisagem } from '../pwa.js';

const m2 = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;

/** HUD da casa: onde o jogador esta, Planta, Editar planta e o aviso da eletrica. */
function criarHudCasa(raiz, { fase, aoPlanta, aoEditar }) {
  const hud = document.createElement('div');
  hud.id = 'hud-casa';
  hud.innerHTML = `
    <div class="casa-info"><div class="casa-nome"></div><div class="casa-onde">Do lado de fora</div></div>
    <div class="casa-botoes">
      <button type="button" class="botao secundario pequeno so-pc" data-acao="planta">Planta <kbd>M</kbd></button>
      <button type="button" class="botao" data-acao="editar">Editar planta</button>
    </div>
    <div class="casa-aviso">Elétrica da casa: na próxima atualização</div>
    <div class="casa-mira" aria-hidden="true"></div>
    <div class="casa-dica so-pc">Clique na tela para olhar · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> anda · <kbd>M</kbd> planta · <kbd>Esc</kbd> solta o mouse</div>`;
  hud.querySelector('.casa-nome').textContent = fase.nome;
  hud.querySelector('[data-acao="planta"]').addEventListener('click', aoPlanta);
  hud.querySelector('[data-acao="editar"]').addEventListener('click', aoEditar);
  raiz.append(hud);
  const onde = hud.querySelector('.casa-onde');
  let ultimo = undefined;
  return {
    elemento: hud,
    definirComodo(id) {
      if (id === ultimo) return;
      ultimo = id;
      const c = fase.comodos.find((k) => k.id === id);
      onde.textContent = c ? `${c.nome} · ${m2(c.areaM2)}` : 'Do lado de fora';
    },
    definirTravado: (v) => hud.classList.toggle('travado', v),
    definirVista: (v) => hud.classList.toggle('em-planta', v === 'planta'),
    remover: () => hud.remove(),
  };
}

/**
 * app: #app. storage: o do navegador ou null. aoInicio(): volta para a tela inicial (recarrega).
 * Devolve a API de debug (window.sim.casa).
 */
export function abrirModoCasa({ app, storage, aoInicio, ehToque }) {
  const raiz = document.createElement('div');
  raiz.id = 'casa';
  app.append(raiz);
  const container = document.querySelector('#cena');
  const rotulos = document.querySelector('#rotulos');
  let atual = null; // { cena, hud, toque, projeto, fase }
  let projetoAtual = null;

  const lista = criarListaProjetos(raiz, {
    storage,
    aoAbrir: (p) => abrirEditor(p),
    aoVoltar: () => aoInicio?.(),
  });
  const editor = criarEditor(raiz, {
    storage,
    aoVoltar: () => {
      editor.fechar();
      projetoAtual = null;
      lista.abrir();
    },
    aoConstruir: (p) => construir(p),
  });

  function abrirEditor(p, retomar = false) {
    lista.fechar();
    if (retomar && projetoAtual?.id === p.id) editor.retomar();
    else editor.abrir(p);
    projetoAtual = p;
    raiz.classList.remove('jogando');
  }

  function sair3d() {
    if (!atual) return;
    rotulos.hidden = true;
    atual.desligar();
    atual.cena.destruir();
    atual.hud.remover();
    atual.toque?.elemento.remove();
    atual = null;
  }

  function construir(projeto) {
    projetoAtual = projeto;
    const { fase, pendencias } = projetoParaFase(projeto);
    if (pendencias.length) return; // o editor ja nao deixa
    editor.fechar();
    raiz.classList.add('jogando');
    const cena = criarCena({ container, camadaRotulos: rotulos, fase, eletrica: false });
    rotulos.hidden = true;
    let vista = 'primeira-pessoa';
    const definirVista = (v) => {
      vista = v;
      cena.definirVista(v);
      hud.definirVista(v);
      toque?.render({ toque: { acao: null, botoes: [] } });
    };
    const alternarPlanta = () => {
      definirVista(vista === 'planta' ? 'primeira-pessoa' : 'planta');
      if (vista === 'primeira-pessoa') cena.controles.travar();
    };
    const hud = criarHudCasa(raiz, {
      fase,
      aoPlanta: alternarPlanta,
      aoEditar: () => {
        sair3d();
        abrirEditor(projeto, true);
      },
    });
    const travar = () => vista === 'primeira-pessoa' && cena.controles.travar();
    const canvas = cena.renderer.domElement;
    canvas.addEventListener('click', travar);
    const lock = () => hud.definirTravado(true);
    const unlock = () => hud.definirTravado(false);
    cena.controles.pointer.addEventListener('lock', lock);
    cena.controles.pointer.addEventListener('unlock', unlock);
    const tecla = (e) => {
      if (e.repeat || e.target?.closest?.('input, select, textarea')) return;
      if (e.code === 'KeyM') alternarPlanta();
    };
    document.addEventListener('keydown', tecla);
    let toque = null;
    let vivo = true; // falso depois de sair: os ouvintes globais do toque antigo param de agir
    const ligarToque = () => {
      if (toque) return;
      document.documentElement.classList.add('toque');
      cena.controles.modoToque = true;
      toque = criarToque(hud.elemento, {
        canvas, controles: cena.controles, semPedido: true,
        acoes: { alternarPlanta, alternarPedido() {}, usar() {}, segurarInicio() {}, segurarFim() {}, painelDaEtapa() {} },
        contexto: () => ({ iniciado: vivo, vista, pedidoAberto: false, painel: false }),
      });
      toque.render({ toque: { acao: null, botoes: [] } });
      if (atual) atual.toque = toque;
    };
    if (ehToque?.()) ligarToque();
    const aoPrimeiroToque = () => ligarToque();
    window.addEventListener('touchstart', aoPrimeiroToque, { once: true, capture: true, passive: true });
    let t = 0;
    cena.aoQuadro((dt) => {
      t -= dt;
      if (t > 0) return;
      t = 0.25;
      hud.definirComodo(cena.comodoAtual());
    });
    atual = {
      cena, hud, toque, fase, projeto,
      desligar() {
        vivo = false;
        toque?.zerar();
        toque?.render({ toque: { acao: null, botoes: [] } });
        document.removeEventListener('keydown', tecla);
        window.removeEventListener('touchstart', aoPrimeiroToque, { capture: true });
        canvas.removeEventListener('click', travar);
      },
      definirVista,
    };
    if (toque) {
      telaCheiaPaisagem();
      atual.toque = toque;
    }
  }

  lista.abrir();

  return {
    lista,
    editor,
    estado: () => ({ tela: atual ? 'casa' : projetoAtual ? 'editor' : 'lista' }),
    construir: () => editor.construir(),
    fase: () => atual?.fase ?? null,
    cena: () => atual?.cena ?? null,
    info: () => (atual ? { ...atual.cena.infoDebug(), comodo: atual.cena.comodoAtual(), lampadas: atual.cena.lampadasAcesas() } : null),
    posicionar: (x, z, yaw = 0, pitch = 0) => atual?.cena.posicionar(x, z, yaw, pitch),
    vista: (v) => atual?.definirVista(v),
    editarPlanta: () => atual?.hud.elemento.querySelector('[data-acao="editar"]').click(),
  };
}
