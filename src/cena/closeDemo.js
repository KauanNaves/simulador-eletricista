// Demonstracao do close (so dev/QA): sim.close.demo('quadro' | 'caixa').
// 'quadro': troca o quadro fechado do banheiro por um quadro aberto montado (pecas.js), com fios, e entra em close.
// 'caixa': entra em close numa caixa ja chumbada (ou numa caixa de mentira na parede da pia), com as pontas de
// fio saindo e o modulo de tomada na frente. Tocar/clicar num parafuso aperta (catraca + chave girando); num
// disjuntor/DR liga e desliga (estalo); no interruptor alterna. Nada disso mexe no estado do jogo.
import * as THREE from 'three';
import {
  quadroDistribuicao, disjuntorDin, drBipolar, dps, posicaoNoTrilho, abrirPorta, definirTampa, ligarDisjuntor,
  definirEtiqueta, apertarBorne, apertarBotaoTeste, fioCurvo, bornesNoMundo, caixaEmbutir, moduloTomada,
  moduloInterruptor, suporte, pontaDeFio, ligarInterruptor,
} from './pecas.js';
import { som } from './som.js';
import { definirAberturas } from './materiais.js';

const CM = 0.01;
const GIRO = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };
const NORMAL = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] };

function quadroMontado() {
  const q = quadroDistribuicao({ modulos: 12 });
  abrirPorta(q, 105, { imediato: true });
  definirTampa(q, false, { imediato: true });
  q.userData.partes.tampa.visible = false;
  const trilho = q.userData.trilho;
  const itens = [
    { p: disjuntorDin({ polos: 2, correnteA: 40 }), pos: 0, larg: 2, etq: 'GERAL' },
    { p: drBipolar({ correnteA: 40 }), pos: 2, larg: 2, etq: 'DR' },
    { p: disjuntorDin({ polos: 1, correnteA: 10 }), pos: 5, larg: 1, etq: 'LIGHT' },
    { p: disjuntorDin({ polos: 1, correnteA: 20 }), pos: 6, larg: 1, etq: 'TUG' },
    { p: disjuntorDin({ polos: 2, correnteA: 32 }), pos: 7, larg: 2, etq: 'CHUV' },
    { p: dps(), pos: 10, larg: 1, etq: 'DPS' },
  ];
  for (const it of itens) {
    it.p.position.copy(posicaoNoTrilho(trilho, it.pos, it.larg));
    definirEtiqueta(it.p, it.etq);
    trilho.add(it.p);
  }
  ligarDisjuntor(itens[0].p, true, { imediato: true });
  ligarDisjuntor(itens[1].p, true, { imediato: true });
  // Fios: entram por baixo (eletroduto) e sobem ate os bornes de baixo; terra e neutro vao para as barras.
  q.updateMatrixWorld(true);
  const local = (v) => q.worldToLocal(v.clone());
  const entrada = (i) => q.userData.entradas[i].clone().add(new THREE.Vector3(0, 0.004, 0));
  const fio = (de, b, cor, secao = 2.5, decape = 10) => {
    const f = fioCurvo({ de, dirDe: new THREE.Vector3(0, 1, 0), ate: local(b.pos), dirAte: b.dir.clone(), cor, secaoMm2: secao, decapeMm: decape });
    q.add(f);
  };
  const bD = (k) => bornesNoMundo(itens[k].p);
  fio(entrada(1).add(new THREE.Vector3(-0.004, 0, 0.01)), bD(2).out, 'preto', 1.5);
  fio(entrada(1).add(new THREE.Vector3(0.004, 0, 0.005)), bD(3).out, 'preto', 2.5);
  fio(entrada(2).add(new THREE.Vector3(-0.004, 0, 0.012)), bD(4)['out:1'], 'preto', 6);
  fio(entrada(2).add(new THREE.Vector3(0.004, 0, 0.012)), bD(4)['out:2'], 'vermelho', 6);
  const bt = bornesNoMundo(q.userData.barraTerra), bn = bornesNoMundo(q.userData.barraNeutro);
  fio(entrada(3).add(new THREE.Vector3(0, 0, 0.012)), bt['2'], 'verde-amarelo', 2.5);
  fio(entrada(3).add(new THREE.Vector3(0.006, 0, 0.006)), bt['3'], 'verde-amarelo', 6);
  fio(entrada(0).add(new THREE.Vector3(0, 0, 0.012)), bn['2'], 'azul-claro', 1.5);
  fio(entrada(0).add(new THREE.Vector3(0.006, 0, 0.006)), bn['3'], 'azul-claro', 2.5);
  for (const n of ['2', '3']) {
    apertarBorne(q.userData.barraTerra, n, true, { imediato: true });
    apertarBorne(q.userData.barraNeutro, n, true, { imediato: true });
  }
  apertarBorne(itens[3].p, 'out', true, { imediato: true });
  return q;
}

/** cenaApi: o que criarCena devolve; obterEstado(): estado do jogo; fase: a fase do banheiro. */
export function criarDemoClose({ cenaApi, fase, obterEstado }) {
  const close = cenaApi.close;
  let atual = null; // { raiz, restaurar }
  let tirar = null;

  function limpar() {
    if (!atual) return;
    close.remover(atual.raiz);
    atual.restaurar?.();
    atual = null;
    tirar?.();
    tirar = null;
  }
  close.ao('saiu', limpar);

  function aoToque({ hit }) {
    if (!hit?.peca) return;
    const { peca, nomeParte } = hit;
    if (nomeParte?.startsWith('parafuso:')) {
      const nome = Object.values(peca.userData.bornes).find((b) => b.parafuso === nomeParte)?.nome ?? nomeParte.slice(9);
      const apertado = !hit.parte.userData.apertado;
      apertarBorne(peca, nome, apertado);
      close.animarFerramenta('apertar');
      som.tocar('catraca', { cliques: apertado ? 7 : 4 });
      return;
    }
    if (nomeParte === 'botao') {
      apertarBotaoTeste(peca);
      som.tocar('encaixe');
      setTimeout(() => {
        ligarDisjuntor(peca, false);
        som.tocar('disjuntorDesarma');
      }, 160);
      return;
    }
    if (peca.userData.partes.alavanca) {
      const liga = !peca.userData.estado?.ligado;
      ligarDisjuntor(peca, liga);
      som.tocar(liga ? 'disjuntorLiga' : 'disjuntorLiga');
      return;
    }
    if (peca.userData.partes.tecla) {
      ligarInterruptor(peca, !peca.userData.estado?.ligado);
      som.tocar('interruptor');
    }
  }

  function demo(tipo = 'quadro') {
    if (close.ativo) close.sair({ duracao: 0 });
    limpar();
    const raiz = new THREE.Group();
    raiz.name = 'demo-close';
    if (tipo === 'quadro') {
      const fq = fase.geometria.quadro;
      const original = cenaApi.cena3d.getObjectByName('obra')?.getObjectByName('quadro');
      const q = quadroMontado();
      raiz.position.set(fq.x * CM, fq.yCentroCm * CM, fq.z * CM);
      raiz.rotation.y = GIRO[fq.voltadoPara] ?? 0;
      raiz.add(q);
      if (original) original.visible = false;
      close.adicionar(raiz);
      raiz.updateMatrixWorld(true);
      atual = { raiz, restaurar: () => original && (original.visible = true) };
      tirar = close.ao('toque', aoToque);
      close.entrar(q, { normal: new THREE.Vector3(...NORMAL[fq.voltadoPara]), raioCm: 19, deslocarCm: { x: 0, y: 3, z: 0 }, ferramenta: 'chave', botaoVoltar: true });
      return 'quadro';
    }
    // Caixa: a primeira chumbada no estado, ou uma de mentira na parede da pia (x = 200).
    const inst = obterEstado()?.instalacao;
    const cx = inst?.caixas?.[0];
    const p = cx && inst.pontos.find((k) => k.id === cx.pontoId);
    const pos = p ? p.posicao : { x: 200, y: 112, z: 145 };
    const normal = p ? p.normal : { x: -1, y: 0, z: 0 };
    const tipoCaixa = cx?.tipo ?? '4x2';
    raiz.position.set(pos.x * CM, pos.y * CM, pos.z * CM);
    raiz.rotation.y = Math.atan2(normal.x, normal.z);
    if (normal.y === -1) raiz.rotation.set(Math.PI / 2, 0, 0);
    let restaurar = null;
    if (!p) {
      raiz.add(caixaEmbutir({ tipo: tipoCaixa }));
      raiz.updateMatrixWorld(true);
      const c = raiz.children[0].userData.abertura;
      definirAberturas([{ centro: raiz.position.clone(), eixo: 0, ...c }]);
      restaurar = () => definirAberturas([]);
    }
    // Pontas de fio saindo da caixa (fase, neutro, terra) e o modulo esperando na frente.
    const cores = p?.tipo === 'interruptor' ? ['preto', 'branco'] : ['preto', 'azul-claro', 'verde-amarelo'];
    cores.forEach((cor, i) => {
      const f = fioCurvo({ de: new THREE.Vector3((i - 1) * 0.009, 0.035, -0.035), dirDe: new THREE.Vector3(0, 0, 1), ate: new THREE.Vector3((i - 1) * 0.016 + 0.004, -0.02 - i * 0.008, 0.085), dirAte: new THREE.Vector3(0.1, -0.5, -1), cor, decapeMm: 11 });
      raiz.add(f);
    });
    const sup = suporte({ tipo: tipoCaixa === '4x4' ? '4x4' : '4x2' });
    sup.position.set(0.09, 0, 0.03);
    raiz.add(sup);
    const mod = p?.tipo === 'interruptor' ? moduloInterruptor() : moduloTomada({ correnteA: 10 });
    mod.position.set(0.09, 0.0115, 0.03);
    raiz.add(mod);
    const solta = pontaDeFio({ cor: 'verde-amarelo', decapeMm: 12 });
    solta.position.set(-0.07, -0.05, 0.02);
    solta.rotation.set(-0.4, 0.9, 0);
    raiz.add(solta);
    close.adicionar(raiz);
    raiz.updateMatrixWorld(true);
    atual = { raiz, restaurar };
    tirar = close.ao('toque', aoToque);
    close.entrar({ centro: raiz.position.clone(), normal }, { raioCm: 11, deslocarCm: { x: 0, y: -1, z: 0 }, ferramenta: 'desencapador', botaoVoltar: true });
    return 'caixa';
  }

  return { demo, limpar };
}
