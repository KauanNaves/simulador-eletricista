// Modo "Construir casa": lista de projetos -> editor de planta -> casa em 3D com a eletrica em MODO LIVRE
// (as 9 etapas do banheiro, sem pedido do cliente) e de volta. O banheiro de treino (main.js) para e libera o 3D
// antes de chamar abrirModoCasa. A partida da casa (partida.js) salva a eletrica por casa; a planta o editor salva.
import { criarListaProjetos } from '../editor/listaProjetos.js';
import { criarEditor } from '../editor/editor.js';
import { projetoParaFase } from '../jogo/planta/fase.js';
import { carregar } from '../jogo/salvamento.js';
import { criarPartida } from '../partida.js';
import { criarPartidaLivre } from '../partidaLivre.js';
import { carregarLivre } from '../jogo/livre.js';

/**
 * app: #app. storage: o do navegador ou null. regras: regras.json. raizHud: #hud. aoInicio(): volta para a tela
 * inicial (recarrega). aoPartida(partida | null): avisa quando a casa 3D entra ou sai (window.sim no modo dev).
 * Devolve a API de debug (window.sim.casa).
 */
export function abrirModoCasa({ app, storage, regras, raizHud, dev = false, fps = false, livre = false, aoInicio, ehToque, aoPartida = () => {} }) {
  const raiz = document.createElement('div');
  raiz.id = 'casa';
  app.append(raiz);
  const container = document.querySelector('#cena');
  const rotulos = document.querySelector('#rotulos');
  let atual = null; // { partida, projeto, fase }
  let projetoAtual = null;

  const lista = criarListaProjetos(raiz, {
    storage,
    aoAbrir: (p, aviso) => {
      abrirEditor(p);
      if (aviso) editor.avisar(aviso);
    },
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
    atual.partida.destruir(); // salva a eletrica antes
    atual = null;
    aoPartida(null);
  }

  function construir(projeto) {
    projetoAtual = projeto;
    const { fase, pendencias } = projetoParaFase(projeto);
    if (pendencias.length) return; // o editor ja nao deixa
    editor.fechar();
    raiz.classList.add('jogando');
    const opcoes = {
      fase, regras, storage, raizHud, container, rotulos, dev, fps, telaDeToque: !!ehToque?.(),
      casa: {
        projeto,
        aoEditarPlanta: () => {
          sair3d();
          abrirEditor(projeto, true);
        },
      },
    };
    // Livre (sandbox): a casa vira uma partida sem etapas (save proprio por casa); senao, a Obra guiada.
    const partida = livre ? criarPartidaLivre({ ...opcoes, aoSair: () => aoInicio?.() }) : criarPartida(opcoes);
    rotulos.hidden = true;
    atual = { partida, projeto, fase };
    // Continua a eletrica salva desta casa (se a planta mudou, a partida confere os pontos) ou comeca do zero.
    partida.iniciar(livre ? carregarLivre(storage, fase.id) : carregar(storage, fase.id));
    aoPartida(partida);
  }

  lista.abrir();

  return {
    lista,
    editor,
    estado: () => ({ tela: atual ? 'casa' : projetoAtual ? 'editor' : 'lista' }),
    construir: () => editor.construir(),
    fase: () => atual?.fase ?? null,
    cena: () => atual?.partida.cena ?? null,
    partida: () => atual?.partida ?? null,
    info: () => (atual ? { ...atual.partida.cena.infoDebug(), comodo: atual.partida.cena.comodoAtual(), lampadas: atual.partida.cena.lampadasAcesas() } : null),
    posicionar: (x, z, yaw = 0, pitch = 0) => atual?.partida.cena.posicionar(x, z, yaw, pitch),
    vista: (v) => atual?.partida.sim.vista(v),
    editarPlanta: () => raizHud.querySelector('[data-acao="editar-planta"]')?.click(),
  };
}
