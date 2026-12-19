// Liga mouse/teclado (e os controles de toque) as acoes das etapas. Le a mira da cena, chama as funcoes
// puras de src/jogo e entrega ao HUD um resumo do que mostrar. Sem three.js aqui.
// As acoes nomeadas (usar, segurarInicio/Fim, remover, desfazer, cancelar, ajustarAltura, ferramenta,
// concluir, voltar) sao as mesmas para mouse, teclado e toque. Etapas 7 e 8: Usar numa caixa com fios ou no
// quadro entra no close da montagem (src/montagemClose.js); a montagem automatica so existe no modo dev.
import { etapaAtual, progressoEtapa, concluirEtapa, voltarEtapa } from './jogo/estado.js';
import {
  FERRAMENTAS_PONTO, TIPOS_CAIXA, NOME_PONTO, validarMarcacao, marcarPonto, ajustarAltura, removerPonto,
  pontoProximo, chumbarCaixa, removerCaixa, idCaixa, rotuloPonto, superficieEm,
} from './jogo/obra.js';
import {
  DIAMETROS, QUADRO_ID, iniciarTracado, adicionarPassagem, previaTracado, concluirTracado, removerEletroduto, resumoTracado, textoResumo, curvasDoEletroduto,
  noProximo, comprimentoCm, comprimentoM,
} from './jogo/tracado.js';
import { NOME_TIPO_CIRCUITO } from './jogo/circuitos.js';
import { erroPuxar, puxarFios, fiosPuxados } from './jogo/fios.js';
import { resultadoDoTeste, efeitosDoTeste, alternarDisjuntor, alternarInterruptor, pendenciasTeste, GERAL } from './jogo/teste.js';
import { modoAcao, botoesContextuais } from './ui/toqueLogica.js';
import { modulosExemplo, quadroExemplo } from './jogo/exemplo.js';
import { caixasComFios, pendenciasModulos, QUADRO } from './jogo/montagem.js';
import { etiquetaDe, etiquetarItem, dicaComEtiqueta, nomeItem, sugestoesEtiqueta, contextoEtiqueta } from './jogo/etiquetas.js';
import { etiquetasRecentes } from './ui/etiquetaUi.js';

const TEMPO_CHUMBAR_S = 1;
const TEMPO_PUXAR_S = 1.5;
const ETAPAS_PAINEL = { dimensionar: 'prancheta', fios: 'bancada' };
// Etapas 7 e 8: montagem em close. So no modo dev (?dev=1) a tecla 0 / botao do painel monta tudo certo (QA).
const MONTAGEM_AUTOMATICA = { modulos: modulosExemplo, quadro: quadroExemplo };
const ETAPAS_MONTAGEM = new Set(['modulos', 'quadro']);

/**
 * montagem(): o controlador do close da montagem ({ entrar(onde), onde }) ou null. dev: liga a montagem automatica.
 */
export function criarInteracao({ jogo, cena, hud, fase, regras, pronto, paineis = {}, aoFinalizar = () => {}, aoPainel = () => {}, montagem = () => null, dev = false, etiquetas = null }) {
  const ui = {
    ferramenta: 'tomada',
    caixa: '4x2',
    diametro: 20,
    selecionadoId: null,
    tracado: null,
    historico: [], // tracados anteriores, para desfazer o ultimo ponto de passagem
    segurar: null, // { pontoId, t }
    circuitoSel: 0, // etapa 6: indice do circuito escolhido no quadro
    puxar: null, // etapa 6: { circuitoId, t }
    mostrarPendencias: false,
    mensagem: null,
    mensagemAte: 0,
    forcarMira: false, // modo dev: mira sem travar o mouse (capturas)
    toque: false, // modo toque: sem pointer lock, a mira fica no centro e os botoes de toque agem
  };
  const ouvintesVm = [];
  // Texto da instrucao conforme o modo (mouse/teclado ou toque).
  const tx = (pc, toque) => (ui.toque ? toque : pc);
  let alvo = null;
  let etapaAnterior = jogo.estado.etapa;
  let cacheResultado = { instalacao: null, resultado: null };

  const estado = () => jogo.estado;
  const etapaId = () => etapaAtual(estado()).id;
  const painelAberto = () => Object.values(paineis).some((p) => p?.aberto);
  const ativo = () => pronto() && estado().vista === 'primeira-pessoa' && !hud.pedidoAberto && !painelAberto()
    && (ui.forcarMira || ui.toque || cena.controles.pointer.isLocked);

  /** Resultado do motor para a instalacao atual (recalcula so quando ela muda). */
  function resultado() {
    if (cacheResultado.instalacao !== estado().instalacao || cacheResultado.montagem !== estado().montagem) {
      cacheResultado = { instalacao: estado().instalacao, montagem: estado().montagem, resultado: resultadoDoTeste(estado(), fase, regras) };
    }
    return cacheResultado.resultado;
  }

  /** Abre (true), fecha (false) ou alterna (undefined) o painel da etapa atual (prancheta/bancada). */
  function painelDaEtapa(abrir) {
    const nome = ETAPAS_PAINEL[etapaId()];
    const p = nome && paineis[nome];
    if (!p) return false;
    const v = abrir ?? !p.aberto;
    if (v === p.aberto) return true;
    if (v) {
      cena.controles.soltar();
      p.abrir();
    } else p.fechar();
    aoPainel(v);
    return true;
  }
  function fecharPaineis() {
    let mudou = false;
    for (const p of Object.values(paineis)) {
      if (p?.aberto) {
        p.fechar();
        mudou = true;
      }
    }
    if (mudou) aoPainel(false);
  }

  function avisar(texto, ms = 2400) {
    ui.mensagem = texto;
    ui.mensagemAte = performance.now() + ms;
  }

  function destacados() {
    if (!ui.mostrarPendencias) return new Set();
    return new Set(progressoEtapa(estado(), fase).pendencias.map((p) => p.id));
  }

  const circuitoSelecionado = () => estado().instalacao.circuitos[ui.circuitoSel]?.id ?? null;

  function redesenhar() {
    const id = etapaId();
    const efeitos = id === 'testar' ? efeitosDoTeste(estado(), fase, resultado()) : null;
    cena.desenharEletrica(estado(), { selecionadoId: ui.selecionadoId, destacados: destacados(), tracado: ui.tracado, aquecidos: new Set(efeitos?.aquecidos ?? []) });
    // Etapas 7 e 8: caixas e quadro da montagem derivados de estado.montagem (o teste3d nao desenha nada).
    const montando = ETAPAS_MONTAGEM.has(id);
    cena.desenharTeste({ estado: estado(), etapaId: id, efeitos, circuitoSelecionado: montando ? null : circuitoSelecionado() });
    cena.desenharMontagem?.(estado(), { ativo: montando, foco: montagem()?.onde ?? null });
  }

  jogo.assinar((novo) => {
    if (novo.etapa !== etapaAnterior) {
      etapaAnterior = novo.etapa;
      ui.tracado = null;
      ui.historico = [];
      ui.segurar = null;
      ui.mostrarPendencias = false;
      ui.selecionadoId = null;
      ui.puxar = null;
      fecharPaineis();
      if (pronto()) painelDaEtapa(true);
    }
    if (ui.circuitoSel >= novo.instalacao.circuitos.length) ui.circuitoSel = 0;
    if (ui.selecionadoId && !novo.instalacao.pontos.some((p) => p.id === ui.selecionadoId)) ui.selecionadoId = null;
    redesenhar();
  });

  // ---------- o que esta sob a mira ----------
  // ---------- etiquetas (rodada 11): T etiqueta o item mirado ----------
  function itemMirado() {
    if (!alvo) return null;
    if (alvo.fioPonta) return { tipo: 'fio', id: alvo.fioPonta };
    if (alvo.tipo === 'eletroduto') return { tipo: 'eletroduto', id: alvo.id };
    const no = noMirado();
    if (no === QUADRO_ID) return { tipo: 'quadro' };
    if (no) return { tipo: 'caixa', id: no };
    return null;
  }
  function abrirEtiqueta(item = itemMirado()) {
    if (!etiquetas) return false;
    if (!item) return avisar('Etiqueta (T): mire numa caixa, num conduíte, num fio ou no quadro.', 2000);
    const nome = nomeItem(estado(), item);
    etiquetas.abrir({
      titulo: `Etiqueta · ${nome}`,
      valor: etiquetaDe(estado(), item),
      sugestoes: sugestoesEtiqueta(estado(), item, { ...contextoEtiqueta(estado(), fase, item), recentes: etiquetasRecentes() }),
      toque: ui.toque,
    }, (texto) => {
      jogo.aplicar(etiquetarItem, item, texto);
      avisar(texto ? `${nome} · ${texto}` : `Etiqueta tirada: ${nome}.`, 1600);
    }, () => {
      if (!ui.toque && !cena.close.ativo) cena.controles.travar?.();
    });
    return true;
  }

  function pontoMirado() {
    if (!alvo) return null;
    if (alvo.tipo === 'ponto' || alvo.tipo === 'caixa') return alvo.pontoId ?? alvo.id;
    return pontoProximo(estado(), alvo.pos, 12)?.id ?? null;
  }
  function noMirado() {
    if (!alvo) return null;
    if (alvo.tipo === 'quadro') return QUADRO_ID;
    if (alvo.tipo === 'caixa') return alvo.id;
    if (alvo.tipo === 'ponto') {
      const id = idCaixa(alvo.id);
      return (estado().instalacao.caixas || []).some((c) => c.id === id) ? id : null;
    }
    return noProximo(estado(), fase, alvo.pos, 12);
  }
  const ponto = (id) => estado().instalacao.pontos.find((p) => p.id === id);
  const naSuperficie = () => alvo && (alvo.tipo === 'superficie' || alvo.tipo === 'eletroduto') && superficieEm(fase, alvo.pos);

  // ---------- acoes ----------
  function primaria() {
    const id = etapaId();
    if (id === 'marcar-pontos') {
      const pid = alvo?.tipo === 'ponto' ? alvo.id : alvo?.tipo === 'caixa' ? alvo.pontoId : null;
      if (pid) {
        ui.selecionadoId = pid;
        redesenhar();
        return;
      }
      if (!alvo) return avisar('Chegue mais perto da parede.');
      const erro = alvo.tipo === 'superficie' ? validarMarcacao(fase, ui.ferramenta, alvo.pos) : 'Mire numa parede ou na laje.';
      if (erro) return avisar(erro);
      const antes = estado().instalacao.pontos.length;
      jogo.aplicar(marcarPonto, fase, ui.ferramenta, alvo.pos);
      const novo = estado().instalacao.pontos[antes];
      if (novo) {
        ui.selecionadoId = novo.id;
        redesenhar();
      }
    } else if (id === 'testar') {
      if (alvo?.tipo === 'disjuntor') {
        const antes = estado();
        jogo.aplicar(alternarDisjuntor, alvo.id, resultado());
        const s = alvo.id === GERAL ? estado().teste.geral : estado().teste.disjuntores[alvo.id];
        const nome = alvo.id === GERAL ? 'Geral' : alvo.id;
        if (s === 'desarmado') avisar(`${nome} desarmou!`, 2000);
        else if (antes !== estado()) avisar(`${nome} ${s === 'ligado' ? 'ligado' : 'desligado'}.`, 1200);
        return;
      }
      const pid = alvo?.tipo === 'interruptor' ? alvo.id : pontoMirado();
      if (pid && ponto(pid)?.tipo === 'interruptor') return void jogo.aplicar(alternarInterruptor, pid);
      return avisar(tx('Clique num disjuntor do quadro ou no interruptor.', 'Mire num disjuntor do quadro ou no interruptor e toque em Usar.'), 1600);
    } else if (id === 'fios') {
      if (alvo?.tipo === 'disjuntor' && alvo.id !== GERAL) {
        const i = estado().instalacao.circuitos.findIndex((c) => c.id === alvo.id);
        if (i >= 0) {
          ui.circuitoSel = i;
          redesenhar();
        }
      }
    } else if (ETAPAS_MONTAGEM.has(id)) {
      const onde = lugarDeMontagem();
      if (!onde) return avisar(tx('Mire numa caixa com fios ou no quadro e clique.', 'Mire numa caixa com fios ou no quadro e toque em Usar.'), 1800);
      if (onde.erro) return avisar(onde.erro, 2200);
      montagem()?.entrar(onde.id);
    } else if (id === 'eletrodutos') {
      const no = noMirado();
      if (!ui.tracado) {
        if (!no) return avisar('Comece no quadro (QD) ou numa caixa.');
        ui.tracado = iniciarTracado(estado(), fase, no, ui.diametro);
        ui.historico = [];
        redesenhar();
        return;
      }
      if (no && no !== ui.tracado.de) {
        const antes = estado();
        jogo.aplicar(concluirTracado, fase, ui.tracado, no);
        const novoEl = estado() !== antes ? estado().instalacao.eletrodutos.at(-1) : null;
        if (novoEl && curvasDoEletroduto(novoEl).excede) avisar(`Eletroduto ${novoEl.id}: ${textoResumo(resumoTracado({ caminho: novoEl.caminho }))}.`, 3600);
        ui.tracado = null;
        ui.historico = [];
        redesenhar();
        return;
      }
      if (no === ui.tracado.de) return avisar('Termine em outra caixa ou no quadro.');
      if (!naSuperficie()) return avisar('Ponto de passagem vai na parede, na laje ou no piso.');
      const novo = adicionarPassagem(ui.tracado, fase, alvo.pos);
      if (novo !== ui.tracado) {
        ui.historico.push(ui.tracado);
        ui.tracado = novo;
        redesenhar();
      }
    }
  }

  function remover() {
    const id = etapaId();
    if (id === 'marcar-pontos') {
      const pid = alvo?.tipo === 'ponto' ? alvo.id : pontoMirado();
      if (pid) {
        jogo.aplicar(removerPonto, pid);
        avisar(`${NOME_PONTO[pid.split('-')[0]] ?? 'Ponto'} apagado.`, 1400);
      }
    } else if (id === 'caixinhas') {
      const pid = pontoMirado();
      if (pid) jogo.aplicar(removerCaixa, idCaixa(pid));
    } else if (id === 'eletrodutos') {
      if (ui.tracado) desfazer();
      else if (alvo?.tipo === 'eletroduto') {
        jogo.aplicar(removerEletroduto, alvo.id);
        avisar(`Eletroduto ${alvo.id} removido.`, 1400);
      }
    }
  }

  // Previa do proximo trecho ate a mira (cache por tracado + no/ponto mirado: roda a cada quadro).
  let cachePrevia = null;
  function previaAgora() {
    if (!ui.tracado || !alvo) return null;
    const no = noMirado();
    const opc = no && no !== ui.tracado.de ? { noId: no } : naSuperficie() ? { pos: alvo.pos } : null;
    if (!opc) return null;
    const chave = opc.noId ?? `${Math.round(opc.pos.x)},${Math.round(opc.pos.y)},${Math.round(opc.pos.z)}`;
    if (cachePrevia?.t !== ui.tracado || cachePrevia.chave !== chave || cachePrevia.e !== estado()) cachePrevia = { t: ui.tracado, chave, e: estado(), v: previaTracado(ui.tracado, estado(), fase, opc) };
    return cachePrevia.v;
  }

  /** Etapa 4: desfaz o ultimo ponto de passagem (sem passagem, desiste do tracado). */
  function desfazer() {
    if (!ui.tracado) return false;
    if (ui.historico.length) ui.tracado = ui.historico.pop();
    else ui.tracado = null;
    redesenhar();
    return true;
  }

  /** Etapa 2: sobe (+) ou desce (-) o ponto selecionado, em cm. */
  function ajustarAlturaSelecionado(deltaCm) {
    if (etapaId() !== 'marcar-pontos' || !ui.selecionadoId || !deltaCm) return;
    if ((estado().instalacao.caixas || []).some((c) => c.pontoId === ui.selecionadoId)) {
      return avisar('Este ponto já tem caixa chumbada: tire a caixa (etapa 3) para mudar a altura.');
    }
    jogo.aplicar(ajustarAltura, fase, ui.selecionadoId, deltaCm);
  }

  function rolar(deltaY, rapido) {
    ajustarAlturaSelecionado((rapido ? 5 : 1) * (deltaY < 0 ? 1 : -1));
  }

  /** Comeca a segurar (tecla E ou botao de acao): chumbar caixa (etapa 3) ou puxar fios (etapa 6). */
  function segurarInicio() {
    if (!ativo()) return;
    if (etapaId() === 'caixinhas') ui.segurar = { pontoId: pontoMirado(), t: 0 };
    else if (etapaId() === 'fios') ui.puxar = { circuitoId: circuitoSelecionado(), t: 0 };
  }
  function segurarFim() {
    ui.segurar = ui.puxar = null;
  }

  /** Etapas 7 e 8: o lugar mirado para montar em close: { id: 'cx-...' | 'quadro' } | { erro } | null. */
  function lugarDeMontagem() {
    if (!alvo) return null;
    const id = etapaId();
    if (alvo.tipo === 'quadro') return id === 'quadro' ? { id: QUADRO } : { erro: 'O quadro se monta na etapa 8: primeiro ligue os módulos das caixas.' };
    const no = noMirado();
    if (!no || no === QUADRO_ID) return null;
    if (!caixasComFios(estado(), fase).includes(no)) return { erro: 'Essa caixa não tem fios para ligar.' };
    return { id: no };
  }

  /** So no modo dev (QA): aplica a montagem correta da etapa 7 ou 8. */
  function montagemAutomatica() {
    const fn = dev && MONTAGEM_AUTOMATICA[etapaId()];
    if (!fn) return false;
    jogo.aplicar((e) => fn(e, fase));
    avisar(etapaId() === 'modulos' ? 'Módulos montados (atalho de QA).' : 'Quadro montado (atalho de QA).', 2200);
    return true;
  }

  function escolher(n) {
    const id = etapaId();
    if (ETAPAS_MONTAGEM.has(id)) {
      if (n === 0) montagemAutomatica(); // so no modo dev
    } else if (id === 'marcar-pontos') {
      const f = FERRAMENTAS_PONTO[n - 1];
      if (f) ui.ferramenta = f.tipo;
    } else if (id === 'caixinhas') {
      const c = TIPOS_CAIXA[n - 1];
      if (c) ui.caixa = c.tipo;
    } else if (id === 'fios') {
      if (estado().instalacao.circuitos[n - 1]) {
        ui.circuitoSel = n - 1;
        ui.puxar = null;
        redesenhar();
      }
    } else if (id === 'eletrodutos') {
      const d = DIAMETROS[n - 1];
      if (d) {
        ui.diametro = d.diametroMm;
        if (ui.tracado) {
          ui.tracado = { ...ui.tracado, diametroMm: d.diametroMm };
          redesenhar();
        }
      }
    }
  }

  function cancelarTracado() {
    if (!ui.tracado) return false;
    ui.tracado = null;
    ui.historico = [];
    redesenhar();
    avisar('Traçado cancelado.', 1400);
    return true;
  }

  function concluir() {
    if (etapaId() === 'pedido') return;
    if (ui.tracado) return avisar(tx('Termine ou cancele (Esc) o eletroduto antes.', 'Termine ou cancele o eletroduto antes.'));
    if (etapaId() === 'testar') {
      const n = pendenciasTeste(estado()).length;
      if (!n) return aoFinalizar();
      ui.mostrarPendencias = true;
      return avisar('Ligue o geral e todos os disjuntores antes de ver o resultado.');
    }
    const antes = estado();
    jogo.aplicar(concluirEtapa, fase);
    if (estado() === antes) {
      ui.mostrarPendencias = true;
      for (const p of Object.values(paineis)) if (p?.aberto) p.mostrarPendencias?.();
      redesenhar();
      const n = progressoEtapa(estado(), fase).pendencias.length;
      if (!n) return;
      avisar(`Ainda falta${n > 1 ? 'm' : ''} ${n} ${n > 1 ? 'itens' : 'item'}: veja o painel.`);
    }
  }

  function voltar() {
    if (estado().etapa <= 1) return;
    jogo.aplicar(voltarEtapa);
  }

  // ---------- eventos ----------
  document.addEventListener('mousedown', (e) => {
    if (!ativo() || !cena.controles.pointer.isLocked) return;
    if (e.button === 0) primaria();
    else if (e.button === 2) remover();
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('wheel', (e) => {
    if (ativo()) rolar(e.deltaY, e.shiftKey);
  });
  const emCampo = (e) => e.target?.closest?.('input, select, textarea');
  document.addEventListener('keydown', (e) => {
    if (!pronto() || hud.pedidoAberto || paineis.resultado?.aberto) return;
    if (emCampo(e)) return;
    if ((e.code === 'Enter' || e.code === 'Space') && e.target?.closest?.('button')) return; // o botao focado ja age
    if (e.code === 'KeyE' && !e.repeat) {
      if (ETAPAS_MONTAGEM.has(etapaId()) && ativo()) primaria();
      else segurarInicio();
    }
    if (e.repeat) return;
    if (e.code === 'KeyQ') {
      if (painelDaEtapa()) e.preventDefault();
      return;
    }
    if (e.code === 'KeyT' && ativo() && !cena.close.ativo) {
      e.preventDefault();
      abrirEtiqueta();
      return;
    }
    if (painelAberto() && /^(Digit|Numpad)/.test(e.code)) return;
    const m = e.code.match(/^(?:Digit|Numpad)([0-9])$/);
    if (m) escolher(Number(m[1]));
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') concluir();
    else if (e.code === 'Backspace') voltar();
    else if (e.code === 'Delete' && ativo()) remover();
    else if (e.code === 'Escape') cancelarTracado();
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'KeyE') segurarFim();
  });
  // Esc com o mouse travado so solta o mouse (o navegador engole a tecla): cancela o tracado tambem.
  cena.controles.pointer.addEventListener('unlock', () => cancelarTracado());

  // ---------- a cada quadro ----------
  function painelEtapa() {
    const id = etapaId();
    const prog = progressoEtapa(estado(), fase);
    const vm = { etapaId: id, ferramentas: [], instrucoes: [], contador: null, alvo: null, fita: null, progresso: null, mira: 'neutra' };
    vm.pendencias = ui.mostrarPendencias ? prog.pendencias.map((p) => p.texto) : [];
    if (id === 'marcar-pontos') {
      vm.ferramentas = FERRAMENTAS_PONTO.map((f) => ({ tecla: f.tecla, nome: f.nome, ativa: f.tipo === ui.ferramenta }));
      vm.titulo = `Marcar: ${NOME_PONTO[ui.ferramenta]}`;
      vm.instrucoes = [
        [tx('Clique', 'Usar'), ui.ferramenta === 'luz' ? 'marca o ponto na laje' : ui.ferramenta === 'chuveiro' ? 'marca na parede do box' : 'marca o ponto na parede'],
        tx(['Roda', 'sobe/desce o ponto selecionado (Shift: 5 cm)'], ['±1 ±5', 'sobe/desce o ponto selecionado']),
        [tx('Clique dir.', 'Remover'), 'apaga o ponto mirado'],
      ];
      vm.contador = `Pedido com ponto: ${prog.feitos}/${prog.total} · ${estado().instalacao.pontos.length} marcado(s)`;
      if (alvo?.tipo === 'ponto') {
        const p = ponto(alvo.id);
        vm.fita = { valor: p.tipo === 'luz' ? 'laje' : `${p.alturaCm} cm`, rotulo: NOME_PONTO[p.tipo], ok: true };
        vm.mira = 'ok';
      } else if (alvo?.tipo === 'superficie') {
        const erro = validarMarcacao(fase, ui.ferramenta, alvo.pos);
        const laje = superficieEm(fase, alvo.pos)?.tipo === 'laje';
        vm.fita = { valor: laje ? `laje ${fase.peDireitoCm} cm` : `${Math.round(alvo.pos.y)} cm`, rotulo: erro || 'altura do piso', ok: !erro };
        vm.mira = erro ? 'erro' : 'ok';
      }
      const sel = ui.selecionadoId && ponto(ui.selecionadoId);
      if (sel) vm.alvo = `Selecionado: ${rotuloPonto(sel)}`;
    } else if (id === 'caixinhas') {
      vm.ferramentas = TIPOS_CAIXA.map((c) => ({ tecla: c.tecla, nome: c.nome, ativa: c.tipo === ui.caixa }));
      vm.titulo = `Caixa: ${TIPOS_CAIXA.find((c) => c.tipo === ui.caixa).nome}`;
      vm.instrucoes = [[tx('Segure E', 'Segure'), tx('mirando no ponto: rasga e chumba', 'o botão mirando no ponto: rasga e chumba')], [tx('Delete', 'Remover'), 'tira a caixa mirada']];
      vm.contador = `Caixas chumbadas: ${prog.feitos}/${prog.total}`;
      const pid = pontoMirado();
      if (pid) {
        const c = (estado().instalacao.caixas || []).find((k) => k.pontoId === pid);
        vm.alvo = `Mirando: ${rotuloPonto(ponto(pid))}${c ? ` · caixa ${c.tipo}` : ' · sem caixa'}`;
        vm.mira = 'ok';
      }
      if (ui.segurar?.pontoId) vm.progresso = Math.min(1, ui.segurar.t / TEMPO_CHUMBAR_S);
    } else if (id === 'eletrodutos') {
      vm.ferramentas = DIAMETROS.map((d) => ({ tecla: d.tecla, nome: `Ø ${d.diametroMm} mm`, ativa: d.diametroMm === ui.diametro }));
      vm.titulo = `Eletroduto corrugado Ø ${ui.diametro} mm`;
      const usar = tx('Clique', 'Usar');
      vm.instrucoes = ui.tracado
        ? [[usar, 'na parede/laje/piso: ponto de passagem'], [usar, 'noutra caixa ou no QD: termina'], [tx('Clique dir.', 'Desfazer'), 'desfaz o último ponto'], [tx('Esc', 'Cancelar'), 'cancela o traçado']]
        : [[usar, 'no quadro (QD) ou numa caixa: começa'], [tx('Delete', 'Remover'), 'remove o eletroduto mirado']];
      vm.contador = `Caixas ligadas ao quadro: ${prog.feitos}/${prog.total}`;
      const no = noMirado();
      if (ui.tracado) {
        // Previa ao vivo: o eletroduto inteiro ate a mira (comprimento e curvas).
        const r = resumoTracado(ui.tracado, previaAgora());
        vm.alvo = `Traçando desde ${ui.tracado.de === QUADRO_ID ? 'o quadro' : rotuloPonto(ponto(ui.tracado.de.slice(3)))} · ${textoResumo(r)}`;
        if (r.excede) vm.mira = 'erro';
      } else if (no) vm.alvo = `Mirando: ${no === QUADRO_ID ? 'quadro (QD)' : rotuloPonto(ponto(no.slice(3)))}`;
      else if (alvo?.tipo === 'eletroduto') vm.alvo = `Mirando: eletroduto ${alvo.id}`;
      if (vm.mira !== 'erro') vm.mira = no || (ui.tracado && naSuperficie()) ? 'ok' : 'neutra';
    } else if (id === 'dimensionar') {
      vm.titulo = 'Prancheta: dimensionar circuitos';
      vm.instrucoes = [[tx('Q', 'Prancheta'), 'abre a prancheta'], [tx('M', 'Planta'), 'planta baixa para conferir os trajetos']];
      vm.contador = `Pontos em circuito: ${prog.feitos}/${prog.total}`;
    } else if (id === 'fios') {
      const circs = estado().instalacao.circuitos;
      vm.ferramentas = circs.slice(0, 9).map((c, i) => ({ tecla: String(i + 1), nome: `${c.id} · ${NOME_TIPO_CIRCUITO[c.tipo]}${fiosPuxados(estado(), fase, c.id) ? ' ✓' : ''}`, ativa: i === ui.circuitoSel }));
      const sel = circs[ui.circuitoSel];
      vm.titulo = sel ? `Puxar fios: ${sel.id} · ${NOME_TIPO_CIRCUITO[sel.tipo]}` : 'Puxar fios';
      vm.instrucoes = [[tx('Segure E', 'Segure'), tx('mirando no quadro: puxa os fios do circuito', 'o botão mirando no quadro: puxa os fios do circuito')], [tx('1–9', 'C1, C2…'), 'escolhe o circuito'], [tx('Q', 'Bancada'), 'bancada de carretéis']];
      vm.contador = `Circuitos com fios: ${prog.feitos}/${prog.total}`;
      if (alvo?.tipo === 'quadro' || alvo?.tipo === 'disjuntor') {
        vm.alvo = 'Mirando: quadro (QD)';
        vm.mira = 'ok';
      }
      if (ui.puxar && (alvo?.tipo === 'quadro' || alvo?.tipo === 'disjuntor')) vm.progresso = Math.min(1, ui.puxar.t / TEMPO_PUXAR_S);
    } else if (ETAPAS_MONTAGEM.has(id)) {
      const modulos = id === 'modulos';
      vm.titulo = modulos ? 'Ligar módulos (tomadas, interruptor, luz, chuveiro)' : 'Montar quadro (disjuntores, DR, barras)';
      vm.instrucoes = [
        [tx('Clique / E', 'Usar'), modulos ? 'numa caixa com fios: monta de perto' : 'no quadro: monta de perto'],
        [tx('Esc', 'Voltar'), 'sai do close'],
        [tx('Enter', 'Concluir'), 'passa para a próxima etapa'],
      ];
      if (dev) vm.instrucoes.push([tx('0', 'dev'), 'montagem automática (só QA)']);
      vm.contador = modulos ? `Caixas prontas: ${prog.feitos}/${prog.total}` : `Circuitos ligados no quadro: ${prog.feitos}/${prog.total}`;
      vm.pendencias = prog.pendencias.slice(0, 6).map((p) => p.texto);
      if (prog.pendencias.length > 6) vm.pendencias.push(`… e mais ${prog.pendencias.length - 6}`);
      vm.montagemAuto = dev;
      const lugar = lugarDeMontagem();
      if (lugar?.id) {
        const p = lugar.id === QUADRO ? null : estado().instalacao.pontos.find((k) => idCaixa(k.id) === lugar.id);
        const n = p ? pendenciasModulos(estado(), fase).filter((k) => k.id === p.id).length : prog.pendencias.length;
        vm.alvo = `Mirando: ${p ? rotuloPonto(p) : 'quadro (QD)'}${n ? ` · ${n} pendência${n > 1 ? 's' : ''}` : ' · pronto ✓'}`;
        vm.mira = 'ok';
      }
    } else if (id === 'testar') {
      vm.titulo = 'Ligar e testar';
      vm.instrucoes = [[tx('Clique', 'Usar'), 'no geral e em cada disjuntor do quadro'], [tx('Clique', 'Usar'), 'no interruptor: liga/desliga a luz'], [tx('Enter', 'Concluir'), 'vê o resultado da obra']];
      const t = estado().teste;
      vm.contador = `Geral ${t?.geral === 'ligado' ? 'ligado' : 'desligado'} · disjuntores testados: ${prog.feitos}/${prog.total}`;
      if (alvo?.tipo === 'disjuntor') {
        const s = alvo.id === GERAL ? t?.geral : t?.disjuntores?.[alvo.id];
        vm.alvo = `Mirando: ${alvo.id === GERAL ? (alvo.dr ? 'DR geral (acompanha o geral)' : 'disjuntor geral') : `${alvo.dr ? 'DR de ' : 'disjuntor '}${alvo.id}`} · ${s ?? 'desligado'}`;
        vm.mira = 'ok';
      } else if (alvo?.tipo === 'interruptor' || (pontoMirado() && ponto(pontoMirado())?.tipo === 'interruptor')) {
        vm.alvo = 'Mirando: interruptor';
        vm.mira = 'ok';
      }
    }
    // Etiqueta do item mirado (fio, caixa, conduite, quadro) junto do que a mira mostra.
    const item = itemMirado();
    if (item) {
      const t = etiquetaDe(estado(), item);
      if (item.tipo === 'fio') vm.alvo = dicaComEtiqueta(estado(), item);
      else if (t) vm.alvo = `${vm.alvo ?? nomeItem(estado(), item)} · ${t}`;
    }
    vm.completo = prog.total > 0 && !prog.pendencias.length;
    // Lista para conferir na planta baixa: id, diametro, comprimento e de onde a onde.
    const nomeNo = (no) => (no === QUADRO_ID ? 'QD' : NOME_PONTO[ponto(no.slice(3))?.tipo] ?? no);
    vm.eletrodutos = estado().instalacao.eletrodutos.map(
      (e) => `${e.id} · Ø${e.diametroMm} mm · ${comprimentoM(e).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} m · ${nomeNo(e.de)} → ${nomeNo(e.ate)}`,
    );
    if (ui.mensagem && performance.now() < ui.mensagemAte) vm.mensagem = ui.mensagem;
    if (ui.toque) {
      vm.toque = {
        ativo: ativo(),
        acao: modoAcao(id),
        segurando: !!(ui.segurar || ui.puxar),
        botoes: botoesContextuais({ etapaId: id, tracando: !!ui.tracado, podeDesfazer: ui.historico.length > 0, selecionado: !!ui.selecionadoId, dev }),
      };
    }
    return vm;
  }

  function aCadaQuadro(dt) {
    alvo = ativo() ? cena.mirar() : null;
    const id = etapaId();
    // Fita metrica 3D so na marcacao, mirando parede.
    if (id === 'marcar-pontos' && alvo && alvo.tipo !== 'outro') {
      const p = alvo.tipo === 'ponto' ? ponto(alvo.id) : null;
      const sup = p ? { normal: p.normal } : superficieEm(fase, alvo.pos);
      cena.definirFita(p ? p.posicao : alvo.pos, sup?.normal);
    } else cena.definirFita(null);
    // Previa do proximo trecho do eletroduto.
    if (id === 'eletrodutos' && ui.tracado && alvo) cena.definirPrevia(previaAgora());
    else cena.definirPrevia(null);
    // Segurar E para chumbar.
    if (ui.segurar && id === 'caixinhas') {
      const pid = pontoMirado();
      if (pid !== ui.segurar.pontoId) ui.segurar = { pontoId: pid, t: 0 };
      else if (pid) {
        ui.segurar.t += dt;
        if (ui.segurar.t >= TEMPO_CHUMBAR_S) {
          jogo.aplicar(chumbarCaixa, pid, ui.caixa);
          avisar(`Caixa ${ui.caixa} chumbada: ${rotuloPonto(ponto(pid))}.`, 1600);
          ui.segurar = null;
        }
      }
    }
    // Segurar E no quadro para puxar os fios do circuito escolhido.
    if (ui.puxar && id === 'fios') {
      const noQuadro = alvo && (alvo.tipo === 'quadro' || alvo.tipo === 'disjuntor');
      if (!noQuadro) ui.puxar.t = 0;
      else {
        const cid = ui.puxar.circuitoId;
        const erro = erroPuxar(estado(), fase, cid);
        if (erro) {
          avisar(erro, 2600);
          ui.puxar = null;
        } else {
          ui.puxar.t += dt;
          if (ui.puxar.t >= TEMPO_PUXAR_S) {
            jogo.aplicar(puxarFios, fase, cid);
            avisar(`Fios de ${cid} puxados do quadro até os pontos.`, 1800);
            ui.puxar = null;
            const prox = estado().instalacao.circuitos.findIndex((c) => !fiosPuxados(estado(), fase, c.id));
            if (prox >= 0) ui.circuitoSel = prox;
            redesenhar();
          }
        }
      }
    }
    const vm = painelEtapa();
    hud.renderObra(vm);
    for (const fn of ouvintesVm) fn(vm);
  }
  cena.aoQuadro(aCadaQuadro);
  redesenhar();

  // Para o modo dev (window.sim).
  return {
    ui,
    get alvo() {
      return alvo;
    },
    painelAberto,
    painelDaEtapa,
    abrirEtiqueta: (item) => abrirEtiqueta(item ?? itemMirado()),
    itemMirado: () => itemMirado(),
    fecharPaineis,
    resultado,
    primaria,
    remover,
    rolar,
    escolher,
    concluir,
    voltar,
    cancelarTracado,
    // Acoes nomeadas (mouse, teclado e toque chamam as mesmas).
    usar: primaria,
    segurarInicio,
    segurarFim,
    desfazer,
    cancelar: cancelarTracado,
    ajustarAltura: ajustarAlturaSelecionado,
    ferramenta: escolher,
    montagemAutomatica, // so no modo dev (QA)
    lugarDeMontagem,
    /** Recebe a cada quadro o resumo da etapa (o mesmo que vai ao HUD). */
    aoVm: (fn) => ouvintesVm.push(fn),
    redesenhar,
    avisar,
    definirTracado(t) {
      ui.tracado = t;
      redesenhar();
    },
  };
}
