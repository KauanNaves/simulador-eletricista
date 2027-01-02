// Modo Livre: mouse/teclado (e toque) -> acoes do sandbox. Le a mira da cena, chama as funcoes puras de
// src/jogo/livre.js e entrega ao HUD (src/ui/hudLivre.js) um resumo a cada quadro. Sem three.js aqui.
// Barra de 9 posicoes (teclas 1-9 e roda); o item da posicao atual diz o que o clique faz:
//   quadro -> embute o QDC na parede | ponto -> coloca (caixa chumbada + modulo) | componente -> encaixa no quadro |
//   eletroduto -> traca (QD/padrao/caixa ->
//   parede/laje -> caixa) | fio -> origem e destino | mao -> aciona (disjuntor, interruptor, tomada) ou monta de
//   perto (close) | desencapador/chave/etiqueta -> close com a ferramenta | marreta -> abre a parede (caixa 4x2) |
//   remover -> tira o que esta na mira | encostar -> poe a mao e leva choque (rodada 35). E = montar de perto. Ctrl+Z desfaz. Tab/I material, F inspecao.
import {
  catalogoLivre, colocarPonto, colocarComponente, passarFio,
  alternarComponente, alternarInterruptorLivre, alternarAparelho, energiaLivre, orcamentoLivre, validarColocacao, PONTOS_LIVRES,
  BARRA_PADRAO, PADRAO_LIVRE, LUGAR_PADRAO, estadoComponente, lugar, colocarQuadro, previaQuadro, validarQuadro, geralDoQuadro, resolverLivre, pressionarPulsador, removerTrilho,
} from './jogo/livre.js';
import { medirCorrente, testarTomada, tomadaCorreta, detectar, opcoesMedicao, fioDaPontaId } from './jogo/medicao.js';
import { tomadasDoModulo } from './jogo/aparelhos.js';
import { parteMirada, teclasDe, temTecla, teclaAcionada, trocaPosicao } from './jogo/conjuntos.js';
import { inspecionarLivre } from './jogo/inspecaoLivre.js';
import { superficieEm, encaixar, idCaixa, NOME_PONTO } from './jogo/obra.js';
import { QUADRO_ID, PADRAO_ID, iniciarTracado, adicionarPassagem, previaTracado, concluirTracado, noProximo, posicaoNo, resumoTracado, textoResumo } from './jogo/tracado.js';
import { montagemDe, QUADRO, colocarEmenda } from './jogo/montagem.js';
import { nomeComponente } from './ui/closeLogica.js';
import { etiquetaDe, etiquetarItem, dicaComEtiqueta, nomeItem, sugestoesEtiqueta, contextoEtiqueta, dicaEmenda } from './jogo/etiquetas.js';
import { etiquetasRecentes } from './ui/etiquetaUi.js';
import { alvosDoItem, tirarDanificado, reporDanos, nomeDaPeca, textoDano, fraseDano, danoDe, precoDaPeca } from './jogo/danos.js';
import { planoDeRemocao } from './jogo/remover.js';
import { levarChoque } from './jogo/choque.js';
import { RAIO_JOGADOR_CM } from './cena/controles.js';

const LIMITE_DESFAZER = 60;
const CONFIRMA_MS = 4000; // Remover: tempo para o 2o clique quando sai mais de uma coisa
const FERR_CLOSE = { desencapador: 'desencapador', chave: 'chave', etiqueta: 'etiqueta', multimetro: 'multimetro', detector: 'detector' };
const SEM_EDITOR = { aberto: false, abrir() {}, fechar() {} };
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

export function criarInteracaoLivre({ jogo, cena, hud, livre3d, fase, faseAgora = () => fase, regras, som, pronto, painelAberto = () => false, montagem = () => null, barraInicial = null, dev = false, etiquetas = SEM_EDITOR, medicao = null, aoPorta = () => {}, aoTomada = null, danos = null, choque = null }) {
  const catalogo = catalogoLivre(regras);
  const porId = new Map(catalogo.map((i) => [i.id, i]));
  const ui = {
    barra: barraInicial && barraInicial.length === 9 ? [...barraInicial] : [...BARRA_PADRAO],
    slot: 0,
    tracado: null,
    historicoTracado: [],
    fioOrigem: null, // 'quadro' | 'cx-...'
    mensagem: null,
    mensagemAte: 0,
    forcarMira: false,
    toque: false,
  };
  const historico = []; // estados antes de cada acao de obra (Ctrl+Z)
  let alvo = null;
  let porta = null; // rodada 22: folha de porta na mira (alvo proprio: so a Mao e o E usam) { id, distanciaM }
  const ouvintesVm = [];
  let ultimoVm = null;
  const estado = () => jogo.estado;
  const item = () => porId.get(ui.barra[ui.slot]) ?? null;
  const tx = (pc, toque) => (ui.toque ? toque : pc);
  const ativo = () => pronto() && estado().vista === 'primeira-pessoa' && !painelAberto() && !hud.painelAberto && !etiquetas.aberto && !cena.close.ativo && !cena.close.emTransicao
    && (ui.forcarMira || ui.toque || cena.controles.pointer.isLocked);

  function avisar(texto, ms = 2400) {
    ui.mensagem = texto;
    ui.mensagemAte = performance.now() + ms;
  }

  /** Aplica uma acao de obra guardando o estado de antes (desfazer). fn devolve estado ou { estado, erro }. */
  function obra(fn, ...args) {
    const antes = estado();
    let erro = null;
    let extra = null;
    jogo.aplicar((e) => {
      const r = fn(e, ...args);
      if (r && r.estado) {
        erro = r.erro ?? null;
        extra = r;
        return r.estado;
      }
      return r;
    });
    if (erro) {
      avisar(erro, 3200);
      som?.tocar('encaixe', { volume: 0.2 });
      return null;
    }
    if (estado() !== antes) {
      historico.push(antes);
      if (historico.length > LIMITE_DESFAZER) historico.shift();
    }
    return extra ?? estado();
  }

  function desfazer() {
    if (ui.tracado) {
      ui.tracado = ui.historicoTracado.pop() ?? null;
      if (!ui.tracado) ui.historicoTracado = [];
      redesenhar();
      return true;
    }
    if (ui.fioOrigem) {
      ui.fioOrigem = null;
      return true;
    }
    const e = historico.pop();
    if (!e) {
      avisar('Nada para desfazer.', 1200);
      return false;
    }
    // A energia (geral, disjuntores, interruptores) fica como esta: so a obra volta.
    // Rodada 23: o que queimou continua queimado (e o prejuizo tambem).
    jogo.aplicar((atual) => reporDanos({ ...e, livre: { ...e.livre, energia: atual.livre.energia } }, atual));
    avisar('Desfeito.', 1000);
    return true;
  }

  // ---------- o que esta na mira ----------
  /** No do grafo (QD ou caixa) mirado. */
  function noMirado() {
    if (!alvo) return null;
    if (alvo.tipo === 'padrao' || alvo.acionar === PADRAO_LIVRE) return PADRAO_ID;
    if (alvo.tipo === 'quadro' || alvo.acionar) return QUADRO_ID;
    if (alvo.tipo === 'caixa') return alvo.id;
    if (alvo.tipo === 'ponto') {
      const id = idCaixa(alvo.id);
      return (estado().instalacao.caixas || []).some((c) => c.id === id) ? id : null;
    }
    return alvo.pos ? noProximo(estado(), faseAgora(), alvo.pos, 12) : null;
  }
  const pontoDaCaixa = (cx) => estado().instalacao.pontos.find((p) => idCaixa(p.id) === cx) ?? null;
  const moduloDe = (cx) => montagemDe(estado()).caixas[cx]?.modulo ?? null;
  const naSuperficie = () => alvo && (alvo.tipo === 'superficie' || alvo.tipo === 'eletroduto') && alvo.pos && superficieEm(fase, alvo.pos);
  const nomeLugar = (onde) => (onde === QUADRO || onde === QUADRO_ID ? 'quadro' : onde === LUGAR_PADRAO || onde === PADRAO_ID ? 'padrão de entrada' : (NOME_PONTO[pontoDaCaixa(onde)?.tipo] ?? 'caixa').toLowerCase());

  function nomeAcionavel(id) {
    if (id === PADRAO_LIVRE) return 'Disjuntor do padrão';
    const t = montagemDe(estado()).quadro.trilho.find((k) => k.componente.id === id);
    return t ? `${id} · ${nomeComponente(t.componente)}${geralDoQuadro(estado()) === id ? ' (geral)' : ''}` : id;
  }

  /** Item mirado que leva etiqueta: fio (ponta no quadro/caixa), disjuntor, conduite, caixa ou quadro. */
  function itemMirado() {
    if (!alvo) return null;
    if (alvo.fioPonta) return { tipo: 'fio', id: alvo.fioPonta };
    if (alvo.emenda) return { tipo: 'emenda', id: alvo.emenda };
    if (alvo.acionar && alvo.acionar !== PADRAO_LIVRE) return { tipo: 'componente', id: alvo.acionar };
    if (alvo.peca?.tipo === 'componente') return { ...alvo.peca }; // rodada 32: bornes e repartidor (sem alavanca)
    if (alvo.tipo === 'eletroduto') return { tipo: 'eletroduto', id: alvo.id };
    const no = noMirado();
    if (no === QUADRO_ID) return estado().livre?.quadro ? { tipo: 'quadro' } : null;
    if (no && no !== PADRAO_ID) return { tipo: 'caixa', id: no };
    return null;
  }
  /** Ferramenta Etiqueta: campo de texto curto com sugestoes (comodo + funcao, circuitos, ultimas usadas). */
  function abrirEtiqueta(item = itemMirado()) {
    if (!item) return avisar('Etiqueta: mire num fio, caixa, disjuntor, conduíte ou no quadro.', 1800);
    const nome = nomeItem(estado(), item);
    etiquetas.abrir({
      titulo: `Etiqueta · ${nome}`,
      valor: etiquetaDe(estado(), item),
      sugestoes: sugestoesEtiqueta(estado(), item, { ...contextoEtiqueta(estado(), faseAgora(), item), recentes: etiquetasRecentes() }),
      toque: ui.toque,
    }, (texto) => {
      const antes = estado();
      obra(etiquetarItem, item, texto);
      if (estado() === antes && texto !== etiquetaDe(estado(), item)) return avisar('Essa etiqueta não vale aqui.', 1800);
      som?.tocar('encaixe', { volume: 0.35 });
      avisar(texto ? `${nome} · ${texto}` : `Etiqueta tirada: ${nome}.`, 1600);
    }, () => {
      if (!ui.toque && !cena.close.ativo) cena.controles.travar?.();
    });
    return true;
  }

  // ---------- medicao (rodada 15) ----------
  const opcMed = opcoesMedicao(regras);
  const NOME_MODO = { V: 'V~ (tensão)', ohm: 'Ω (continuidade)', A: 'A (alicate)' };
  /** Leitura no mundo: testador na tomada mirada, detector no que esta na mira, alicate no fio mirado. */
  function medirNoMundo(f) {
    const med = resolverLivre(estado(), fase, regras);
    const no = noMirado();
    if (f === 'testador') {
      const mod = no && no !== QUADRO_ID && no !== PADRAO_ID ? moduloDe(no) : null;
      const p = mod ? pontoDaCaixa(no) : null;
      const tom = p && tomadaMirada(no, mod, p);
      if (!tom) return { ferramenta: 'testador', leds: [false, false, false], leitura: '', sub: 'Mire numa tomada' };
      const t = testarTomada(med, p.id, opcMed, tomadasDoModulo(p.id, mod).find((k) => k.chave === tom.chave));
      return { ferramenta: 'testador', leds: t.leds, leitura: t.texto, tensaoV: t.tensaoV, tensaoTexto: t.tensaoTexto, alerta: !tomadaCorreta(t), sub: `${danoDe(estado(), no) ? 'Borne queimado · ' : ''}${t.tensaoTexto ? `${t.tensaoTexto} · ` : ''}Legenda: F–N · F–T · N–T`, diagnostico: t.id };
    }
    if (f === 'detector') {
      let alvoDet = null;
      let nome = '';
      if (alvo?.fioPonta) [alvoDet, nome] = [fioDaPontaId(alvo.fioPonta), `fio ${fioDaPontaId(alvo.fioPonta)}`];
      else if (alvo?.tipo === 'eletroduto' && !(no && no !== QUADRO_ID && no !== PADRAO_ID)) [alvoDet, nome] = [estado().livre.fios.filter((k) => k.eletrodutos.includes(alvo.id)).map((k) => k.id), `conduíte ${alvo.id}`];
      else if (no === PADRAO_ID) [alvoDet, nome] = ['PADRAO:F', 'padrão'];
      else if (no === QUADRO_ID && estado().livre?.quadro) [alvoDet, nome] = [QUADRO, 'quadro'];
      else if (no && no !== QUADRO_ID) [alvoDet, nome] = [no, nomeLugar(no)];
      if (!alvoDet) return { ferramenta: 'detector', aceso: false, leitura: '', sub: 'Aponte para um fio, caixa ou quadro' };
      const aceso = [].concat(alvoDet).some((k) => detectar(med, k, opcMed).energizado);
      return { ferramenta: 'detector', aceso, leitura: aceso ? 'TENSÃO' : 'sem tensão', alerta: aceso, sub: nome, alvo: [].concat(alvoDet).join(',') };
    }
    const modo = medicao?.modo ?? 'V';
    if (modo === 'A') {
      if (!alvo?.fioPonta) return { ferramenta: 'multimetro', modo, leitura: '', sub: 'Alicate: mire num fio' };
      const fio = fioDaPontaId(alvo.fioPonta);
      return { ferramenta: 'multimetro', modo, leitura: medirCorrente(med, fio).texto, sub: `Fio ${fio}${danoDe(estado(), fio) ? ' (queimado)' : ''}` };
    }
    return { ferramenta: 'multimetro', modo, leitura: '', sub: tx('Clique numa caixa ou no quadro para medir de perto · R troca o modo', 'Usar numa caixa ou no quadro: mede de perto') };
  }
  let ultimoBipDetector = 0;
  let vmMedicaoMundo = null;

  // ---------- acoes ----------
  function entrarClose(onde, ferramenta = null) {
    const mc = montagem();
    if (!mc) return false;
    if (!mc.entrar(onde)) return false;
    if (ferramenta) mc.ferramenta(ferramenta);
    return true;
  }

  /** Rodada 22: abre/fecha a porta mirada (animada, com som). Nao fecha em cima do jogador. */
  function alternarPortaMirada() {
    const c = cena.camera.position;
    const r = cena.portas.alternar(porta.id, { x: c.x * 100, z: c.z * 100 }, RAIO_JOGADOR_CM);
    if (!r.ok) return void avisar('Saia da frente da porta para ela fechar.', 1500);
    som?.tocar(r.aberta ? 'portaAbre' : 'portaFecha');
    aoPorta(cena.portas.estados);
    avisar(r.aberta ? 'Porta aberta.' : 'Porta fechada.', 900);
  }

  /** Rodada 27: a peca do modulo na mira (tecla ou tomada do conjunto, conjuntos.js) ou null. */
  function pecaMirada(mod, p) {
    if (!p || !mod) return null;
    const c = p.posicao, n = p.normal, a = alvo?.pos;
    if (!a || n.y || !Number.isFinite(a.y)) return parteMirada(mod, 0, 0);
    return parteMirada(mod, (a.x - c.x) * n.z - (a.z - c.z) * n.x, a.y - c.y);
  }
  /** Rodada 23: a tomada na mira ({ ponto, chave }) ou null (o padrao de entrada tem no, mas nao e um ponto). */
  function tomadaMirada(no, mod, p) {
    const q = pecaMirada(mod, p);
    return q?.tomada ? { ponto: p, chave: tomadasDoModulo(p.id, mod)[q.tomada - 1].chave } : null;
  }

  /** Mao: aciona disjuntor / interruptor, abre o menu de aparelhos da tomada; senao entra no close da caixa ou do quadro. */
  function usarMao() {
    if (porta) return alternarPortaMirada();
    if (alvo?.acionar) {
      const id = alvo.acionar;
      if (danoDe(estado(), id)) return void (som?.tocar('encaixe', { volume: 0.3 }), avisar(fraseDano(estado(), id, regras, { conserto: true }), 6000));
      const antes = estadoComponente(estado(), id);
      jogo.aplicar(alternarComponente, id);
      const s = estadoComponente(estado(), id);
      if (s === 'desarmado') avisar(`${nomeAcionavel(id)} desarmou!`, 2600);
      else if (antes !== s) {
        som?.tocar('disjuntorLiga');
        avisar(`${nomeAcionavel(id)} ${s === 'ligado' ? 'ligado' : 'desligado'}.`, 1300);
      }
      return;
    }
    const no = noMirado();
    if (no && no !== QUADRO_ID) {
      const mod = moduloDe(no);
      const p = pontoDaCaixa(no);
      if (mod?.tipo === 'pulsador') {
        // Rodada 16: aperta o botao da campainha e solta sozinho.
        jogo.aplicar(pressionarPulsador, p.id, true);
        som?.tocar('interruptor');
        setTimeout(() => jogo.aplicar(pressionarPulsador, p.id, false), 1200);
        return;
      }
      const tomada = aoTomada && tomadaMirada(no, mod, p);
      if (tomada) return void aoTomada(tomada.ponto.id, tomada.chave);
      if (mod?.tipo === 'campainha') return avisar('Campainha: toca quando recebe tensão — aperte o botão de campainha.', 1800);
      const peca = pecaMirada(mod, p);
      if (peca?.tecla) {
        jogo.aplicar(alternarInterruptorLivre, p.id, peca.tecla);
        som?.tocar('interruptor');
        return;
      }
      if (mod?.tipo === 'chuveiro') {
        if (estado().livre?.energia?.queimados?.[p.id]) return avisar('A resistência do chuveiro queimou (tensão errada). Mire com Remover para trocar.', 3600);
        const ev0 = estado().livre?.energia?.eventos ?? 0;
        jogo.aplicar(alternarAparelho, p.id);
        const en = energiaLivre(estado(), fase, regras);
        if ((estado().livre?.energia?.eventos ?? 0) > ev0) return void som?.tocar('interruptor'); // queimou/desarmou: o aviso do evento fica
        const c = en.chuveiros[p.id];
        som?.tocar('interruptor');
        avisar(c?.aparelho ? (c.morno ? 'Chuveiro ligado, mas morno (tensão abaixo da dele).' : 'Chuveiro ligado.') : 'Chuveiro desligado.', 1600);
        return;
      }
      entrarClose(no);
      return;
    }
    if (no === QUADRO_ID) return void entrarClose(QUADRO);
    if (no === PADRAO_ID) return void entrarClose(LUGAR_PADRAO); // rodada 16: as pontas do cabo de entrada ligam a mao aqui
    avisar(tx('Mire num disjuntor, interruptor, tomada ou caixa e clique.', 'Mire num disjuntor, interruptor, tomada ou caixa e toque em Usar.'), 1800);
  }

  /** Rodada 23: a peca queimada na mira (sai antes de qualquer outra coisa) ou null. */
  const danoMirado = () => alvosDoItem(estado(), itemMirado() ?? (noMirado() === PADRAO_ID ? { tipo: 'padrao' } : null))[0] ?? null;
  const trocaNoLugar = (k) => k === PADRAO_LIVRE || k.startsWith('carga:');
  function removerQueimado(k) {
    const nome = nomeDaPeca(estado(), k, regras);
    const preco = trocaNoLugar(k) ? precoDaPeca(estado(), k, regras) : 0;
    danos?.choqueNaPeca(k);
    if (!obra(tirarDanificado, k)) return;
    som?.tocar('encaixe');
    avisar(preco ? `${nome}: peça nova no lugar (R$ ${preco}).` : `Saiu: ${nome}. ${k.startsWith('cx-') ? 'A caixa e os fios ficaram: escolha a peça nova no Material e mire na caixa.' : 'Agora ponha outro.'}`, 4200);
  }

  /** Rodada 24: o item exato na mira do Remover (barramento, pente e tampa cega inclusive). */
  const itemARemover = () => (alvo?.peca && !alvo.fioPonta ? { ...alvo.peca } : itemMirado());
  const NOMES_PECA = { barramento: 'Barramento', pente: 'Pente', cega: 'Tampa cega', trilho: 'Trilho' };
  function nomeARemover(item, plano) {
    if (NOMES_PECA[item.tipo]) return `${NOMES_PECA[item.tipo]} ${item.id}`;
    if (item.tipo === 'componente') return nomeDaPeca(estado(), item.id, regras);
    if (item.tipo === 'caixa' && plano.tipo === 'caixa') return 'Caixa vazia';
    if (item.tipo === 'caixa') return nomeItem(estado(), item).split(' · ')[0];
    return dicaComEtiqueta(estado(), item);
  }
  const confirmando = (plano) => ui.confirmaRemocao?.chave === plano.chave && performance.now() < ui.confirmaRemocao.ate;
  function removerMirado() {
    if (!alvo) return avisar('Mire no que quer tirar.', 1400);
    const queimada = danoMirado();
    if (queimada) return removerQueimado(queimada);
    if (alvo.acionar === PADRAO_LIVRE || alvo.tipo === 'padrao') return avisar('O padrão de entrada é da concessionária: não sai.', 1600);
    // Rodada 24 (pedido do Kauan): sai SO o item apontado. O que leva outras coisas junto pede um 2o clique no mesmo item.
    const item = itemARemover();
    const plano = planoDeRemocao(estado(), item);
    if (!plano && item?.tipo === 'trilho') return avisar(removerTrilho(estado(), item.id).erro ?? 'Esse trilho não sai.', 2200);
    if (!plano) return avisar('Aqui não tem o que tirar.', 1200);
    const nome = nomeARemover(item, plano);
    if (plano.leva && !confirmando(plano)) {
      ui.confirmaRemocao = { chave: plano.chave, ate: performance.now() + CONFIRMA_MS };
      som?.tocar('encaixe', { volume: 0.2 });
      return avisar(`${nome}: sai junto com ${plano.leva}. ${tx('Clique', 'Toque')} de novo para tirar tudo.`, CONFIRMA_MS);
    }
    ui.confirmaRemocao = null;
    if (!obra(plano.aplicar)) return;
    som?.tocar('encaixe');
    avisar(`Saiu: ${nome}${plano.leva ? ` (com ${plano.leva})` : ''}.${plano.fica ? ` ${plano.fica[0].toUpperCase()}${plano.fica.slice(1)}.` : ''} Ctrl+Z desfaz.`, 2400);
  }

  // ---------- levar choque (rodada 35) ----------
  /** O que a mao encosta: a peca exata do quadro (barramento, pente), o fio, a caixa ou o padrao. */
  const alvoDoToque = () => itemARemover() ?? (noMirado() === PADRAO_ID ? { tipo: 'padrao' } : null);
  function encostar(condicao) {
    const item = alvoDoToque();
    if (!item) return avisar('Encostar: mire numa tomada, lâmpada, chuveiro, fio, no quadro ou no padrão.', 2200);
    const onde = item.tipo === 'padrao' ? LUGAR_PADRAO : noMirado() === QUADRO_ID ? QUADRO : noMirado();
    let r = null;
    jogo.aplicar((e) => {
      const k = levarChoque(e, fase, regras, item, condicao);
      r = k.resultado;
      return k.estado;
    });
    if (onde && !['isolado', 'nada'].includes(r.nivel)) livre3d.faisca(estado(), [onde]);
    choque?.levar(r);
  }

  function colocarItemPonto(it) {
    const no = noMirado();
    const chave = it.dados.chave;
    // Mirando uma caixa sem modulo: o modulo vai nela.
    if (no && no !== QUADRO_ID && it.dados.modulo && !moduloDe(no)) {
      if (obra(colocarPonto, fase, chave, null, { caixaId: no })) {
        som?.tocar('encaixe');
        avisar(`${it.nome} na caixa.`, 1300);
      }
      return;
    }
    if (!alvo?.pos || alvo.tipo === 'quadro') return avisar('Mire numa parede ou na laje.', 1400);
    const r = obra(colocarPonto, fase, chave, alvo.pos);
    if (r) avisar(`${it.nome} colocad${it.dados.tipo === 'luz' ? 'a' : it.nome.startsWith('Caixa') || it.nome.startsWith('Tomada') || it.nome.startsWith('Octo') || it.nome.startsWith('Arand') ? 'a' : 'o'}.`, 1200);
  }

  function usarEletroduto(it) {
    const no = noMirado();
    if (!ui.tracado) {
      if (!no) return avisar('Comece o conduíte no quadro, numa caixa ou na entrada do padrão.', 1800);
      ui.tracado = iniciarTracado(estado(), faseAgora(), no, it.dados.diametroMm);
      ui.historicoTracado = [];
      return;
    }
    if (no && no !== ui.tracado.de) {
      const antes = estado();
      if (obra(concluirTracado, faseAgora(), ui.tracado, no) && estado() !== antes) {
        const el = estado().instalacao.eletrodutos.at(-1);
        const r = resumoTracado({ caminho: el.caminho });
        avisar(r.excede ? `Conduíte ${el.id}: ${textoResumo(r)}.` : `Conduíte passado: ${textoResumo(r)}.`, r.excede ? 3600 : 1600);
      }
      ui.tracado = null;
      ui.historicoTracado = [];
      return;
    }
    if (no === ui.tracado.de) return avisar('Termine em outra caixa ou no quadro.', 1500);
    if (!naSuperficie()) return avisar('O conduíte passa pela parede, pela laje ou pelo piso.', 1500);
    const novo = adicionarPassagem(ui.tracado, faseAgora(), alvo.pos);
    if (novo !== ui.tracado) {
      ui.historicoTracado.push(ui.tracado);
      ui.tracado = novo;
    }
  }

  function usarFio(it) {
    const no = noMirado();
    if (!no) return avisar(ui.fioOrigem ? 'Mire na caixa (ou no quadro) do fim do fio.' : 'Mire no quadro, numa caixa ou no padrão: é a origem do fio.', 1800);
    const onde = lugar(no);
    if (!ui.fioOrigem) {
      ui.fioOrigem = onde;
      som?.tocar('encaixe', { volume: 0.4 });
      return;
    }
    if (onde === ui.fioOrigem) return avisar('Escolha outra caixa (ou o quadro) para o fim do fio.', 1500);
    const r = obra(passarFio, fase, regras, it.dados, ui.fioOrigem, onde);
    if (r) {
      som?.tocar('encaixe');
      avisar(`Fio ${r.fioId} (${mm2(it.dados.secaoMm2)} ${it.dados.cor}) passado: ${nomeLugar(ui.fioOrigem)} → ${nomeLugar(onde)}. Ligue as pontas de perto (E).`, 2600);
      ui.fioOrigem = null;
    }
  }

  function primaria() {
    if (!ativo()) return;
    const it = item();
    if (!it) return avisar(tx('Posição vazia: abra o Material (Tab) e escolha um item.', 'Posição vazia: toque em Material e escolha um item.'), 2200);
    if (it.tipo === 'ferramenta') {
      const f = it.dados.ferramenta;
      if (f === 'mao') return usarMao();
      if (f === 'remover') return removerMirado();
      if (f === 'encostar') return encostar(it.dados.condicao);
      if (f === 'marreta') {
        const sup = alvo?.pos && superficieEm(fase, alvo.pos);
        const chave = sup?.tipo === 'laje' ? 'caixa-octogonal' : 'caixa-4x2';
        if (!alvo?.pos) return avisar('Mire numa parede ou na laje.', 1400);
        som?.tocar('rasgar');
        if (obra(colocarPonto, fase, chave, alvo.pos)) avisar('Parede aberta: caixa chumbada.', 1300);
        return;
      }
      if (f === 'etiqueta') return void abrirEtiqueta();
      if (f === 'testador') {
        const r = medirNoMundo('testador');
        if (!r.diagnostico) return avisar('Testador: mire numa tomada e clique (ele vai na tomada).', 1800);
        som?.tocar('encaixe');
        return avisar(`Testador de tomada: ${r.leitura} (${['F–N', 'F–T', 'N–T'].filter((_, i) => r.leds[i]).join(', ') || 'nenhum LED'}).`, 3000);
      }
      if (f === 'multimetro' && (medicao?.modo ?? 'V') === 'A') {
        const r = medirNoMundo('multimetro');
        return avisar(r.leitura ? `Alicate no ${r.sub.toLowerCase()}: ${r.leitura}.` : 'Alicate: mire num fio (ponta no quadro ou na caixa).', 2200);
      }
      const no = noMirado();
      if (!no) return avisar('Mire numa caixa ou no quadro.', 1500);
      entrarClose(no === QUADRO_ID ? QUADRO : no === PADRAO_ID ? LUGAR_PADRAO : no, FERR_CLOSE[f]);
      return;
    }
    if (it.tipo === 'ponto') return colocarItemPonto(it);
    if (it.tipo === 'quadro') {
      if (!alvo?.pos) return avisar('Mire numa parede para embutir o quadro.', 1500);
      if (obra(colocarQuadro, fase, regras, it.dados.modulos, alvo.pos)) {
        som?.tocar('rasgar');
        avisar(`${it.nome} embutido. Agora o geral (disjuntor 2P) e o cabo de entrada do padrão.`, 2600);
      }
      return;
    }
    if (it.tipo === 'pecaQuadro') {
      // Rodada 16: barramento ou pente: abre o close do quadro com a peca na mao (o jogador escolhe onde).
      if (!estado().livre?.quadro) return avisar('Ainda não tem quadro: escolha um QDC no Material e embuta numa parede.', 2200);
      if (noMirado() !== QUADRO_ID) return avisar(`Mire no quadro para montar: ${it.nome.toLowerCase()}.`, 1800);
      if (entrarClose(QUADRO, 'mao')) montagem()?.armar(it.dados);
      return;
    }
    if (it.tipo === 'componente') {
      if (!estado().livre?.quadro) return avisar('Ainda não tem quadro: escolha um QDC no Material e embuta numa parede.', 2200);
      if (noMirado() !== QUADRO_ID) return avisar(`Mire no quadro para encaixar ${it.nome}.`, 1800);
      const r = obra(colocarComponente, it.dados);
      if (r) {
        som?.tocar('disjuntorLiga');
        avisar(`${it.nome} encaixado no trilho (${r.componenteId}).`, 1500);
      }
      return;
    }
    if (it.tipo === 'eletroduto') return usarEletroduto(it);
    if (it.tipo === 'fio') return usarFio(it);
    if (it.tipo === 'emenda') {
      // Rodada 12: emenda so dentro de caixa: solta na caixa mirada e ja abre o close para ligar as pontas.
      const no = noMirado();
      // Rodada 32: conector tambem no quadro (o jogador escolhe onde prender).
      if (no === QUADRO_ID && it.dados.tipo === 'conector' && estado().livre?.quadro) {
        if (entrarClose(QUADRO, 'mao')) montagem()?.armar({ conector: it.dados.vias });
        return;
      }
      if (!no || no === QUADRO_ID || no === PADRAO_ID) return avisar(`Emenda só dentro de caixa${it.dados.tipo === 'conector' ? ' ou do quadro' : ''}: mire numa caixa (4×2, 4×4, octogonal ou de passagem).`, 2200);
      const antes = estado();
      obra(colocarEmenda, no, it.dados.tipo, it.dados.vias);
      if (estado() === antes) return avisar('Não cabe mais emenda nesta caixa.', 1800);
      som?.tocar('encaixe');
      entrarClose(no, 'mao');
    }
  }

  /** E: monta de perto a caixa ou o quadro mirado (qualquer ferramenta). */
  function abrir() {
    if (!ativo()) return;
    if (porta) return alternarPortaMirada(); // rodada 22: E na porta abre/fecha
    const no = noMirado();
    if (!no) return avisar('Mire numa caixa ou no quadro.', 1400);
    entrarClose(no === QUADRO_ID ? QUADRO : no === PADRAO_ID ? LUGAR_PADRAO : no);
  }

  /** Clique direito / Delete: desfaz o passo do tracado, cancela o fio ou tira o mirado. */
  function remover() {
    if (!ativo()) return;
    if (ui.tracado || ui.fioOrigem) return void desfazer();
    removerMirado();
  }
  function cancelar() {
    if (ui.tracado) {
      ui.tracado = null;
      ui.historicoTracado = [];
      avisar('Conduíte cancelado.', 1200);
      return true;
    }
    if (ui.fioOrigem) {
      ui.fioOrigem = null;
      avisar('Fio cancelado.', 1200);
      return true;
    }
    return false;
  }

  function escolher(n) {
    if (n < 1 || n > 9) return;
    if (ui.slot !== n - 1) cancelar();
    ui.slot = n - 1;
  }
  function rolar(deltaY) {
    cancelar();
    ui.slot = (ui.slot + (deltaY > 0 ? 1 : 8)) % 9;
  }
  /** Menu de equipamentos: o item vai para a posicao atual da barra. */
  function definirItem(id, slot = ui.slot) {
    if (!porId.has(id)) return false;
    cancelar();
    ui.barra[slot] = id;
    ui.slot = slot;
    return true;
  }

  // ---------- desenho ----------
  let energiaCache = null;
  function energia() {
    if (!energiaCache || energiaCache.e !== estado()) energiaCache = { e: estado(), v: energiaLivre(estado(), fase, regras) };
    return energiaCache.v;
  }
  let campainhasAntes = new Set();
  function redesenhar() {
    const en = energia();
    // Rodada 16: a cigarra toca quando passa a ter tensao.
    const agora = new Set(en.campainhas ?? []);
    if ([...agora].some((id) => !campainhasAntes.has(id))) som?.tocar('campainha');
    campainhasAntes = agora;
    cena.desenharEletrica(estado(), { tracado: ui.tracado, aquecidos: new Set(en.eletrodutosQuentes) });
    cena.desenharMontagem(estado(), { ativo: true, foco: montagem()?.onde ?? null, fase: faseAgora() });
    livre3d.aplicar(estado(), en);
  }
  let eventosVistos = estado().livre?.energia?.eventos ?? 0;
  jogo.assinar((novo) => {
    const ev = novo.livre?.energia?.eventos ?? 0;
    if (ev > eventosVistos) {
      const u = novo.livre.energia.ultimo;
      if (!u?.pessoa) livre3d.faisca(novo, u?.lugares);
      if (u?.pessoa) som?.tocar('disjuntorDesarma'); // rodada 35: o aviso do choque conta a historia
      else if (u?.motivo === 'queima') {
        // Rodada 17: tensao errada (127 V ligado em 220 V): faisca, estalo e o aparelho para.
        som?.tocar('faisca');
        const q = energiaLivre(novo, fase, regras).avisos.find((a) => a.tipo === 'queima' && a.chave === u.pontoId);
        avisar(q?.texto ?? `Queimou: ligado em ${u.tensaoV} V (ele é de ${u.nominalV} V).`, 4200);
      } else {
        som?.tocar('disjuntorDesarma');
        if (u?.motivo === 'curto') som?.tocar('faisca');
        const porque = { curto: `curto-circuito (${u.entre === 'fases' ? 'fase com fase: F1 com F2' : `fase com ${u.entre === 'terra' ? 'o terra' : 'o neutro'}`})`, sobrecarga: 'sobrecarga', fuga: 'fuga de corrente (o neutro ou a fase saiu do DR)' }[u?.motivo] ?? 'desarme';
        const nomes = [u?.protecaoId, ...(u?.outros ?? [])].map(nomeAcionavel);
        avisar(`${nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} desarmaram` : `${nomes[0]} desarmou`}: ${porque}.`, 3600);
      }
    }
    eventosVistos = ev;
    redesenhar();
  });

  // ---------- eventos ----------
  const emCampo = (e) => e.target?.closest?.('input, select, textarea');
  const aoMouse = (e) => {
    if (!ativo() || !cena.controles.pointer.isLocked) return;
    if (e.button === 0) primaria();
    else if (e.button === 2) remover();
  };
  const aoRoda = (e) => {
    if (ativo()) rolar(e.deltaY);
  };
  const aoTecla = (e) => {
    if (!pronto() || emCampo(e)) return;
    if (cena.close.ativo || cena.close.emTransicao) return;
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (!painelAberto() && !hud.painelAberto) desfazer();
      return;
    }
    // Rodada 20: Z segurado = zoom de mira (o botao direito ja remove). Solta: volta.
    if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat && ativo()) mirarZoom(true);
      return;
    }
    if (e.repeat || painelAberto() || hud.painelAberto) return;
    if ((e.code === 'Enter' || e.code === 'Space') && e.target?.closest?.('button')) return;
    const m = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
    if (m) escolher(Number(m[1]));
    else if (e.code === 'KeyE') abrir();
    else if (e.code === 'KeyR' && item()?.dados?.ferramenta === 'multimetro' && medicao) avisar(`Multímetro: ${NOME_MODO[medicao.proximoModo()]}.`, 1300);
    else if (e.code === 'Delete') remover();
    else if (e.code === 'Escape') cancelar();
  };
  const ZM = regras.livre?.zoom ?? {};
  let mirando = false;
  function mirarZoom(v) {
    if (v === mirando) return;
    mirando = v;
    cena.mirar3d?.(v, { fator: ZM.miraFator ?? 0.7, s: ZM.miraS ?? 0.18 });
  }
  const aoSoltarTecla = (e) => e.code === 'KeyZ' && mirarZoom(false);
  const aoPerderFoco = () => mirarZoom(false);
  document.addEventListener('mousedown', aoMouse);
  document.addEventListener('wheel', aoRoda);
  document.addEventListener('keydown', aoTecla);
  document.addEventListener('keyup', aoSoltarTecla);
  window.addEventListener('blur', aoPerderFoco);
  cena.controles.pointer.addEventListener('unlock', () => cancelar());

  // Previa do proximo trecho do conduite ate a mira (cache: roda a cada quadro).
  let cachePrevia = null;
  function previaAgora() {
    if (!ui.tracado || !alvo) return null;
    const no = noMirado();
    const opc = no && no !== ui.tracado.de ? { noId: no } : naSuperficie() ? { pos: alvo.pos } : null;
    if (!opc) return null;
    const chave = opc.noId ?? `${Math.round(opc.pos.x)},${Math.round(opc.pos.y)},${Math.round(opc.pos.z)}`;
    if (cachePrevia?.t !== ui.tracado || cachePrevia.chave !== chave || cachePrevia.e !== estado()) cachePrevia = { t: ui.tracado, chave, e: estado(), v: previaTracado(ui.tracado, estado(), faseAgora(), opc) };
    return cachePrevia.v;
  }

  // ---------- a cada quadro ----------
  const validarQuadroTexto = (it) => validarQuadro(estado(), fase, regras, it.dados.modulos, alvo.pos) ?? '';
  function dicaBase(it, en) {
    if (!it) return { texto: tx('Posição vazia · Tab abre o Material', 'Posição vazia · toque em Material') };
    const clique = tx('Clique', 'Usar');
    if (it.tipo === 'ponto') {
      const no = noMirado();
      if (no && no !== QUADRO_ID && it.dados.modulo && !moduloDe(no)) return { texto: `${clique}: ${it.nome.toLowerCase()} nesta caixa` };
      if (!alvo?.pos || alvo.tipo === 'quadro') return { texto: `${it.nome}: mire na ${it.dados.onde === 'laje' ? 'laje' : 'parede'}` };
      const erro = validarColocacao(estado(), fase, it.dados.chave, alvo.pos);
      return erro ? { texto: erro, erro: true } : { texto: `${clique} para colocar: ${it.nome.toLowerCase()}` };
    }
    if (it.tipo === 'quadro') {
      if (estado().livre?.quadro) return { texto: 'Já tem um quadro: Remover tira o atual', erro: true };
      if (!alvo?.pos) return { texto: `${it.nome}: mire numa parede` };
      const pq = previaQuadro(estado(), fase, regras, it.dados.modulos, alvo.pos);
      if (!pq) return { texto: `${it.nome}: vai embutido numa parede`, erro: true };
      return pq.valido ? { texto: `${clique} para embutir o ${it.nome}` } : { texto: validarQuadroTexto(it), erro: true };
    }
    if (it.tipo === 'pecaQuadro') {
      if (!estado().livre?.quadro) return { texto: 'Sem quadro ainda: escolha um QDC no Material', erro: true };
      return noMirado() === QUADRO_ID ? { texto: `${clique}: abre o quadro para montar ${it.nome.toLowerCase()}` } : { texto: `${it.nome}: mire no quadro` };
    }
    if (it.tipo === 'componente') {
      if (!estado().livre?.quadro) return { texto: 'Sem quadro ainda: escolha um QDC no Material', erro: true };
      return noMirado() === QUADRO_ID ? { texto: `${clique} para encaixar ${it.nome} no trilho` } : { texto: `${it.nome}: mire no quadro` };
    }
    if (it.tipo === 'eletroduto') {
      const no = noMirado();
      if (!ui.tracado) return no ? { texto: `${clique}: começa o conduíte no ${nomeLugar(no)}` } : { texto: 'Conduíte: mire no quadro ou numa caixa para começar' };
      const r = resumoTracado(ui.tracado, previaAgora());
      if (no && no !== ui.tracado.de) return { texto: `${clique}: termina no ${nomeLugar(no)} · ${textoResumo(r)}`, erro: r.excede };
      if (naSuperficie()) return { texto: `${clique}: passa aqui · ${textoResumo(r)}`, erro: r.excede };
      return { texto: tx('Clique na parede/laje/piso: passa · noutra caixa: termina · Esc cancela', 'Usar na parede/laje/piso: passa · noutra caixa: termina') };
    }
    if (it.tipo === 'fio') {
      const no = noMirado();
      const nome = `${mm2(it.dados.secaoMm2)} ${it.dados.cor}`;
      if (!ui.fioOrigem) return no ? { texto: `${clique}: fio ${nome} sai do ${nomeLugar(no)}` } : { texto: `Fio ${nome}: mire no quadro ou numa caixa (origem)` };
      return no && lugar(no === QUADRO_ID ? QUADRO : no) !== ui.fioOrigem ? { texto: `${clique}: fio vai até o ${nomeLugar(no)}` } : { texto: `Fio saindo do ${nomeLugar(ui.fioOrigem)}: mire na caixa de destino` };
    }
    if (it.tipo === 'emenda') {
      const no = noMirado();
      const noQuadro = it.dados.tipo === 'conector'; // rodada 32
      if (noQuadro && no === QUADRO_ID) return { texto: `${clique}: abre o quadro para prender o ${it.nome.toLowerCase()}` };
      return no && no !== QUADRO_ID && no !== PADRAO_ID ? { texto: `${clique}: solta ${it.nome.toLowerCase()} dentro da caixa e monta de perto` } : { texto: `${it.nome}: emenda só dentro de caixa${noQuadro ? ' ou do quadro' : ''} — mire ${noQuadro ? 'num deles' : 'numa caixa'}`, erro: !!no };
    }
    const f = it.dados.ferramenta;
    if (porta) {
      const aberta = cena.portas.aberta(porta.id);
      return f === 'mao' ? { texto: `Porta ${aberta ? 'aberta' : 'fechada'} — ${clique.toLowerCase()} ${aberta ? 'fecha' : 'abre'}` } : { texto: `Porta — ${tx('E', 'Abrir')} ${aberta ? 'fecha' : 'abre'}` };
    }
    if (f === 'mao') {
      if (noMirado() === PADRAO_ID && !alvo?.acionar) return { texto: `Padrão de entrada — ${clique.toLowerCase()} ou ${tx('E', 'Abrir')}: ligar os fios do cabo de entrada (${estado().livre?.fornecimento === 'bi127' ? 'F1, F2' : 'F'}, N e haste)` };
      if (alvo?.acionar) {
        const s = en.componentes[alvo.acionar] ?? 'desligado';
        return { texto: `${nomeAcionavel(alvo.acionar)} · ${s} — ${clique.toLowerCase()} ${s === 'ligado' ? 'desliga' : s === 'desarmado' ? 'rearma' : 'liga'}` };
      }
      const no = noMirado();
      if (no && no !== QUADRO_ID) {
        const mod = moduloDe(no);
        const p = pontoDaCaixa(no);
        const tomada = tomadaMirada(no, mod, p);
        if (tomada) {
          // Rodada 17: marcacao da tensao do circuito (127 V / 220 V). Rodada 23: o que esta na tomada mirada.
          const t = (en.tomadas[p.id]?.itens ?? []).find((k) => k.chave === tomada.chave);
          const a = t?.aparelho;
          const ap = !a ? '' : ` · ${a.nome}${a.adaptador ? ` (${t.bocas.filter((k) => k.aparelho).length} de ${a.bocas})` : a.queimado ? ' queimado' : !a.botao ? ' desligado' : a.fraco ? ' (fraco)' : a.ligada ? ' ligado' : ''}`;
          const qual = (en.tomadas[p.id]?.itens ?? []).length > 1 ? ` ${t?.nome.toLowerCase()}` : '';
          return { texto: `Tomada${qual}${t?.marcacaoV ? ` ${t.marcacaoV} V` : ''} · ${t?.tensaoV > 60 ? `${Math.round(t.tensaoV)} V ✓` : 'sem energia'}${ap} — ${clique.toLowerCase()} ${a ? 'mostra o aparelho' : 'escolhe um aparelho'}`, led: { ponto: p, ligado: t?.tensaoV > 60 } };
        }
        if (temTecla(mod)) {
          const q = pecaMirada(mod, p);
          const onde = trocaPosicao(q) ? `posição ${teclaAcionada(mod, en.interruptores[p.id], q.tecla) ? 2 : 1}` : teclaAcionada(mod, en.interruptores[p.id], q.tecla) ? 'ligado' : 'desligado';
          const nome = teclasDe(mod).length > 1 ? `Tecla ${q.posicao} (${q.nome.toLowerCase()})` : q.tipo === 'simples' ? 'Interruptor' : `Interruptor ${q.nome.toLowerCase()}`;
          return { texto: `${nome} · ${onde} — ${clique.toLowerCase()} aciona · ${tx('E', 'Abrir')}: ligar fios` };
        }
        if (mod?.tipo === 'chuveiro') {
          const c = en.chuveiros[p.id];
          return { texto: `Chuveiro ${c?.tensaoV ?? 220} V ${c?.queimado ? 'queimado (tensão errada)' : c?.ligado ? 'funcionando' : c?.morno ? 'morno (tensão baixa)' : 'sem energia'} — ${clique.toLowerCase()} liga/desliga` };
        }
        return { texto: `${clique}: montar de perto (${nomeLugar(no)})` };
      }
      if (no === QUADRO_ID) return { texto: `${clique}: montar o quadro de perto · mire num disjuntor para ligar` };
      return { texto: '' };
    }
    if (f === 'remover') {
      if (alvo?.acionar === PADRAO_LIVRE || alvo?.tipo === 'padrao') return { texto: 'O padrão de entrada é da concessionária' };
      const item = itemARemover();
      const plano = planoDeRemocao(estado(), item);
      if (plano) return { texto: `Remover: ${nomeARemover(item, plano)}${plano.leva ? ` — leva junto ${plano.leva}` : plano.fica ? ` — ${plano.fica}` : ''}`, erro: true };
      return { texto: 'Remover: mire no que quer tirar' };
    }
    if (f === 'encostar') {
      const k = alvoDoToque();
      return k ? { texto: `${clique}: encosta a mão, ${it.dados.curto.toLowerCase()}`, erro: true } : { texto: 'Encostar: mire numa tomada, lâmpada, chuveiro, fio ou no quadro' };
    }
    if (f === 'marreta') return { texto: alvo?.pos ? `${clique}: abre a parede e chumba uma caixa` : 'Marreta: mire numa parede' };
    if (f === 'multimetro' || f === 'detector' || f === 'testador') {
      const v = vmMedicaoMundo ?? {};
      if (f === 'testador') return { texto: v.diagnostico ? `Testador: ${v.tensaoTexto ? `${v.tensaoTexto} · ` : ''}${v.leitura} — ${clique.toLowerCase()} para ver a legenda` : 'Testador de tomada: mire numa tomada' };
      if (f === 'detector') return { texto: v.alvo ? `Detector ${v.aceso ? '● TENSÃO' : '○ sem tensão'} · ${v.sub}${noMirado() && noMirado() !== PADRAO_ID ? ` — ${clique.toLowerCase()}: medir de perto` : ''}` : 'Detector: aponte para um fio, caixa ou quadro' };
      if ((medicao?.modo ?? 'V') === 'A') return { texto: v.leitura ? `Alicate ${v.sub}: ${v.leitura}` : 'Alicate: mire num fio' };
      const no = noMirado();
      return { texto: no && no !== PADRAO_ID ? `${clique}: medir de perto (${nomeLugar(no)}) · ${NOME_MODO[medicao?.modo ?? 'V']}` : `Multímetro ${NOME_MODO[medicao?.modo ?? 'V']}: mire numa caixa ou no quadro` };
    }
    if (f === 'etiqueta') {
      const item = itemMirado();
      return item ? { texto: `${dicaComEtiqueta(estado(), item)} — ${clique.toLowerCase()}: etiquetar` } : { texto: 'Etiqueta: mire num fio, caixa, disjuntor, conduíte ou no quadro' };
    }
    return { texto: noMirado() ? `${clique}: montar de perto com ${it.nome.toLowerCase()}` : `${it.nome}: mire numa caixa ou no quadro` };
  }

  /** Dica da mira com a etiqueta do item mirado (ex.: "Fio 2,5 mm² preto · FAS"). */
  function dicaContextual(it, en) {
    const k = danoMirado();
    if (!k) return dicaDoItem(it, en);
    // Rodada 23: queimado na mira: o que foi e o que fazer.
    const t = `${alvo?.tipo === 'eletroduto' ? 'Cheiro de queimado aqui dentro: ' : ''}${nomeDaPeca(estado(), k, regras)}: ${textoDano(estado(), k, regras).curto}`;
    if (it?.dados?.ferramenta === 'remover') return { texto: `${t} — ${tx('clique', 'usar')}: ${trocaNoLugar(k) ? 'troca por peça nova' : 'tira só essa peça'}`, erro: true };
    const d = dicaDoItem(it, en);
    return { ...d, erro: true, texto: `⚠ ${t} · ${tx('H', 'segure')}: por quê${d.texto && it?.dados?.ferramenta !== 'mao' ? ` — ${d.texto}` : ''}` };
  }
  function dicaDoItem(it, en) {
    const d = dicaBase(it, en);
    const item = itemMirado();
    if (!item || it?.dados?.ferramenta === 'etiqueta') return d;
    if (d.texto.startsWith('Remover: ')) return d;
    if (item.tipo === 'fio') return { ...d, texto: `${dicaComEtiqueta(estado(), item)}${d.texto ? ` — ${d.texto}` : ''}` };
    if (item.tipo === 'emenda') return { ...d, texto: `${dicaEmenda(estado(), item.id, regras)}${d.texto ? ` — ${d.texto}` : ''}` };
    const t = etiquetaDe(estado(), item);
    return t && !d.texto.includes(t) ? { ...d, texto: d.texto ? `${d.texto} · ${t}` : `${nomeItem(estado(), item)} · ${t}` } : d;
  }

  function aCadaQuadro() {
    alvo = ativo() ? cena.mirar() : null;
    porta = ativo() ? cena.mirarPorta?.() ?? null : null;
    if (porta && alvo?.distanciaM != null && alvo.distanciaM < porta.distanciaM - 0.02) porta = null; // algo na frente da folha
    const it = item();
    const en = energia();
    // Medicao (rodada 15): o visor so aparece com a ferramenta de medicao na mao; no close quem desenha e o close.
    const fMed = it?.tipo === 'ferramenta' && ['multimetro', 'detector', 'testador'].includes(it.dados.ferramenta) ? it.dados.ferramenta : null;
    vmMedicaoMundo = fMed && pronto() && estado().vista === 'primeira-pessoa' ? medirNoMundo(fMed) : null;
    if (vmMedicaoMundo?.ferramenta === 'detector' && vmMedicaoMundo.aceso && ativo() && performance.now() - ultimoBipDetector > 650) {
      ultimoBipDetector = performance.now();
      som?.tocar('bipDetector');
    }
    if (!cena.close.ativo && !cena.close.emTransicao) medicao?.render(vmMedicaoMundo);
    // Previa fantasma do ponto e do conduite.
    if (it?.tipo === 'ponto' && alvo?.pos && alvo.tipo !== 'quadro' && !(noMirado() && it.dados.modulo && !moduloDe(noMirado()))) {
      const sup = superficieEm(fase, alvo.pos);
      livre3d.definirFantasma(sup ? { tipoCaixa: PONTOS_LIVRES[it.dados.chave].caixa, pos: encaixar(fase, alvo.pos, sup), normal: sup.normal, valido: !validarColocacao(estado(), fase, it.dados.chave, alvo.pos) } : null);
    } else livre3d.definirFantasma(null);
    livre3d.definirFantasmaQuadro(it?.tipo === 'quadro' && alvo?.pos && !estado().livre?.quadro ? previaQuadro(estado(), fase, regras, it.dados.modulos, alvo.pos) : null);
    if (ui.tracado && alvo) cena.definirPrevia(previaAgora());
    else if (ui.fioOrigem && alvo?.pos) {
      const de = posicaoNo(estado(), faseAgora(), ui.fioOrigem === QUADRO ? QUADRO_ID : ui.fioOrigem === LUGAR_PADRAO ? PADRAO_ID : ui.fioOrigem);
      cena.definirPrevia(de ? [de, { ...alvo.pos, normal: alvo.normal }] : null);
    } else cena.definirPrevia(null);
    const d = ativo() ? dicaContextual(it, en) : { texto: '' };
    livre3d.definirLed(d.led ?? null);
    const vm = {
      barra: ui.barra,
      slot: ui.slot,
      mira: ativo() ? (d.erro ? 'erro' : noMirado() || alvo?.acionar || porta ? 'ok' : 'neutra') : null,
      dica: d.texto,
      dicaErro: !!d.erro,
      orcamento: orcamentoLivre(estado(), fase, regras).texto,
      planta: estado().vista === 'planta',
      close: cena.close.ativo || cena.close.emTransicao,
      painel: painelAberto(),
      mensagem: ui.mensagem && performance.now() < ui.mensagemAte ? ui.mensagem : null,
      // Rodada 19: tela limpa no celular. Material fica na barra (botao Material/Barra) e no ☰; "Abrir" so mirando uma
      // caixa ou o quadro; Cancelar/Desfazer so enquanto traca o conduite ou passa o fio (o Desfazer geral fica no ☰).
      toque: ui.toque ? { acao: 'usar', botoes: [...(ativo() && (noMirado() || porta) ? ['abrir'] : []), ...(ui.tracado || ui.fioOrigem ? ['cancelar', ...(historico.length ? ['desfazer'] : [])] : [])] } : null,
    };
    ultimoVm = vm;
    hud.render(vm);
    for (const fn of ouvintesVm) fn(vm);
  }
  cena.aoQuadro(aCadaQuadro);
  redesenhar();

  return {
    ui,
    catalogo,
    get alvo() {
      return alvo;
    },
    /** Rodada 22: porta na mira ({ id, distanciaM }) ou null. */
    get porta() {
      return porta;
    },
    primaria,
    usar: primaria,
    abrir,
    remover,
    desfazer,
    cancelar,
    escolher,
    ferramenta: escolher,
    rolar,
    definirItem,
    redesenhar,
    avisar,
    energia,
    inspecionar: () => inspecionarLivre(estado(), fase, regras),
    historico: () => historico.length,
    aoVm: (fn) => ouvintesVm.push(fn),
    vm: () => ultimoVm,
    abrirEtiqueta: (item) => abrirEtiqueta(item ?? itemMirado()),
    /** Rodada 15: leitura da ferramenta de medicao da barra no mundo (null sem ferramenta de medicao). */
    medicaoMundo: () => vmMedicaoMundo,
    itemMirado: () => itemMirado(),
    /** Rodada 18: o item da ajuda H na mira (o mesmo da etiqueta, mais o padrao de entrada) ou null. */
    alvoAjuda: () => itemMirado() ?? (noMirado() === PADRAO_ID ? { tipo: 'padrao' } : null),
    itemDaBarra: () => item(),
    painelAberto,
    destruir() {
      document.removeEventListener('mousedown', aoMouse);
      document.removeEventListener('wheel', aoRoda);
      document.removeEventListener('keydown', aoTecla);
      document.removeEventListener('keyup', aoSoltarTecla);
      window.removeEventListener('blur', aoPerderFoco);
    },
    /** Rodada 20: zoom de mira (Z no PC; o toque chama ao segurar o Usar). */
    mirarZoom,
    dev,
  };
}
