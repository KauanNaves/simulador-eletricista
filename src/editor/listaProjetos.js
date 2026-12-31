// Tela "Construir casa": projetos salvos (abrir, duplicar, apagar), nova planta, modelo pronto e importar.
import { listarProjetos, apagarProjeto, duplicarProjeto, salvarProjeto } from '../jogo/planta/armazenamento.js';
import { importarCasa } from '../jogo/importarEletrica.js';
import { criarProjeto } from '../jogo/planta/projeto.js';
import { modeloCasa2Quartos, copiaCasaPequena } from '../jogo/planta/modelos.js';
import { analisarProjeto } from '../jogo/planta/analise.js';
import { fmtM2 } from './desenho.js';

const quando = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** aoAbrir(projeto), aoVoltar(). */
export function criarListaProjetos(raiz, { storage, aoAbrir, aoVoltar }) {
  const caixa = document.createElement('div');
  caixa.className = 'projetos';
  caixa.hidden = true;
  raiz.append(caixa);
  const arquivo = document.createElement('input');
  arquivo.type = 'file';
  arquivo.accept = '.json,application/json';
  arquivo.hidden = true;
  let confirmando = null;
  let erro = '';

  function render() {
    const lista = listarProjetos(storage);
    caixa.innerHTML = `
      <div class="projetos-caixa">
        <div class="projetos-topo">
          <button type="button" class="ed-bt" data-acao="voltar" aria-label="Voltar ao início">‹</button>
          <div>
            <div class="inicial-selo">Construir casa</div>
            <h1>Planta baixa</h1>
          </div>
        </div>
        <p class="sub">Desenhe a planta (paredes, portas, janelas e cômodos), ponha o quadro e construa: a casa sobe em 3D e você entra nela.</p>
        <div class="projetos-novos">
          <button type="button" class="botao" data-acao="nova">Nova planta</button>
          <button type="button" class="botao secundario" data-acao="modelo-pequena">Abrir modelo → Casa pequena</button>
          <button type="button" class="botao secundario" data-acao="modelo">Modelo: casa 2 quartos</button>
          <button type="button" class="botao secundario" data-acao="importar">Importar .json</button>
        </div>
        ${erro ? `<p class="projetos-erro" role="alert">${erro}</p>` : ''}
        ${storage ? '' : '<p class="projetos-erro">Este navegador não deixa salvar: exporte o .json para não perder a planta.</p>'}
        <h2>${lista.length ? 'Projetos salvos' : 'Nenhum projeto salvo ainda'}</h2>
        <ul class="projetos-lista"></ul>
      </div>`;
    const ul = caixa.querySelector('.projetos-lista');
    for (const p of lista) {
      let info = '';
      try {
        const a = analisarProjeto({ ...p, mobiliar: false });
        info = `${a.comodos.length} cômodo(s) · ${fmtM2(a.areaTotalM2)}${a.pendencias.length ? ` · ${a.pendencias.length} pendência(s)` : ' · pronta'}`;
      } catch {
        info = 'planta com problema';
      }
      const li = document.createElement('li');
      li.className = 'projeto';
      li.innerHTML = `<div class="projeto-info"><strong></strong><span>${info}</span><small>${quando(p.alteradoEm)}</small></div>
        <div class="projeto-acoes">${
          confirmando === p.id
            ? '<span>Apagar?</span><button type="button" class="ed-chip perigo" data-acao="sim">Sim</button><button type="button" class="ed-chip" data-acao="nao">Não</button>'
            : '<button type="button" class="ed-chip forte" data-acao="abrir">Abrir</button><button type="button" class="ed-chip" data-acao="duplicar">Duplicar</button><button type="button" class="ed-chip perigo" data-acao="apagar">Apagar</button>'
        }</div>`;
      li.querySelector('strong').textContent = p.nome;
      li.dataset.id = p.id;
      ul.append(li);
    }
    caixa.append(arquivo);
  }

  caixa.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const id = b.closest('[data-id]')?.dataset.id;
    const acao = b.dataset.acao;
    erro = '';
    if (acao === 'voltar') return aoVoltar?.();
    if (acao === 'nova') {
      const p = criarProjeto({ nome: 'Nova planta' });
      salvarProjeto(storage, p);
      return aoAbrir(p);
    }
    if (acao === 'modelo') {
      const p = modeloCasa2Quartos();
      salvarProjeto(storage, p);
      return aoAbrir(p);
    }
    // Rodada 20: copia editavel da Casa pequena (o modelo do Livre nao muda).
    if (acao === 'modelo-pequena') {
      const p = copiaCasaPequena();
      salvarProjeto(storage, p);
      return aoAbrir(p);
    }
    if (acao === 'importar') return arquivo.click();
    if (acao === 'abrir') return aoAbrir(listarProjetos(storage).find((p) => p.id === id));
    if (acao === 'duplicar') duplicarProjeto(storage, id);
    if (acao === 'apagar') confirmando = id;
    if (acao === 'sim') {
      apagarProjeto(storage, id);
      confirmando = null;
    }
    if (acao === 'nao') confirmando = null;
    render();
  });
  arquivo.addEventListener('change', () => {
    const f = arquivo.files?.[0];
    if (!f) return;
    f.text().then((t) => {
      const r = importarCasa(t, storage); // rodada 31: com a eletrica, se o arquivo tiver
      arquivo.value = '';
      if (r.erro) {
        erro = r.erro;
        return render();
      }
      salvarProjeto(storage, r.projeto);
      aoAbrir(r.projeto, r.resumo);
    });
  });

  return {
    abrir() {
      confirmando = null;
      render();
      caixa.hidden = false;
    },
    fechar() {
      caixa.hidden = true;
    },
  };
}
