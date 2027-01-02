// Danos no jogo (rodada 23, agente B): ouve a fisica, grava o dano (src/jogo/danos.js) e mostra: aviso de cheiro antes,
// estalo, fumaca curta e a frase do porque; e o choque de quem encosta em cobre energizado (clarao curto, sem fim de jogo).
// Nada fixo na tela.
import { h } from './ui/dom.js';
import { aplicarEventos, danosDe, sinaisDePerigo, lugaresDoAlvo, nomeDoLugar, nomeDaPeca, fraseDano, choqueNaPonta, choqueNaPeca } from './jogo/danos.js';

/** { jogo, fase, regras, som, livre3d, avisar(texto, ms), ouvintes (Set da fisica), raiz } → { conferir(), choque, ... }. */
export function criarDanosLivre({ jogo, fase, regras, som, livre3d, avisar, ouvintes, raiz }) {
  const D = regras.livre.danos;
  const clarao = h('div', { class: 'livre-choque', role: 'alert', hidden: true });
  raiz.append(clarao);
  const avisados = new Set(); // pecas que ja cheiraram (esfriou: pode avisar de novo)
  let ultimoChoque = -Infinity;
  let tChoque = null;

  function aoEventos(eventos) {
    const antes = danosDe(jogo.estado);
    const ev0 = jogo.estado.livre?.energia?.eventos ?? 0;
    jogo.aplicar(aplicarEventos, eventos, fase, regras);
    const estado = jogo.estado;
    const novos = Object.entries(danosDe(estado)).filter(([k, d]) => antes[k]?.tipo !== d.tipo).map(([k]) => k);
    if (!novos.length) return;
    novos.forEach((k) => avisados.delete(k));
    livre3d.fumaca(estado, [...new Set(novos.flatMap((k) => lugaresDoAlvo(estado, k)))], D.fumacaS);
    som?.tocar('faisca');
    // Tensao errada: o aviso de quem queimou ja saiu (interacaoLivre).
    const meus = novos.filter((k) => !/^(ap|carga):/.test(k));
    if (!meus.length) return;
    const mais = meus.slice(1).map((k) => nomeDaPeca(estado, k, regras)).join(', ');
    const curto = (estado.livre.energia.eventos ?? 0) > ev0 && estado.livre.energia.ultimo?.motivo === 'curto' && meus.some((k) => danosDe(estado)[k].tipo === 'fio-isolacao');
    avisar(`${fraseDano(estado, meus[0], regras)}${mais ? ` Queimou junto: ${mais}.` : ''}${curto ? ' Os fios se encostaram: deu curto.' : ''}`, 7500);
  }
  ouvintes.add(aoEventos);

  /** A cada tique da fisica com algo quente: cheiro de queimado uma vez por peca. */
  function conferir() {
    const sinais = sinaisDePerigo(jogo.estado, fase, regras);
    for (const k of [...avisados]) if (!sinais.some((s) => s.alvo === k)) avisados.delete(k);
    const s = sinais.find((x) => !avisados.has(x.alvo));
    if (!s) return;
    sinais.forEach((x) => avisados.add(x.alvo));
    som?.tocar('faisca', { dur: 0.12, volume: 0.3 });
    livre3d.fumaca(jogo.estado, s.lugares.slice(-1), 1.2);
    avisar(`Cheiro de queimado (${nomeDoLugar(jogo.estado, s.lugares.at(-1))}): ${nomeDaPeca(jogo.estado, s.alvo, regras)} a ${Math.round(s.tempC)} °C. Desligue o disjuntor!`, 5000);
  }

  function choque(v) {
    const agora = performance.now();
    if (!(v > 0) || agora - ultimoChoque < D.choqueIntervaloS * 1000) return false;
    ultimoChoque = agora;
    som?.tocar('faisca', { dur: 0.2, volume: 0.5 });
    clarao.textContent = `Choque! ${Math.round(v)} V no cobre: a bota segurou. Desligue o disjuntor antes de mexer.`;
    clarao.hidden = false;
    clearTimeout(tChoque);
    tChoque = setTimeout(() => (clarao.hidden = true), 2200);
    return true;
  }
  return {
    conferir,
    choque,
    choqueNaPonta: (ponta) => choque(choqueNaPonta(jogo.estado, fase, regras, ponta)),
    choqueNaPeca: (alvo) => choque(choqueNaPeca(jogo.estado, fase, regras, alvo)),
    destruir() {
      ouvintes.delete(aoEventos);
      clearTimeout(tChoque);
    },
    info: () => ({ choque: clarao.hidden ? '' : clarao.textContent, avisados: [...avisados] }),
  };
}
