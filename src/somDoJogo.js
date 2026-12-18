// Liga os sons (src/cena/som.js) e a poeira as mudancas do estado do jogo, sem mexer na logica:
// compara o estado novo com o anterior (jogo.assinar) e o que a interacao mostra (aoVm).
//   etapa 3: rasgar enquanto segura E no ponto; caixa nova = batida da argamassa + poeira
//   etapa de teste: geral/disjuntor ligando (estalo), desarmando (estalo forte + faisca se houver), luz acendendo,
//   interruptor. Passos (opcional, desligado): sons.passos = true.
import { som } from './cena/som.js';
import { efeitosDoTeste } from './jogo/teste.js';

export function ligarSonsDoJogo({ jogo, cena, interacao, fase }) {
  let rasgo = null;
  interacao.aoVm?.((vm) => {
    const segurando = vm.etapaId === 'caixinhas' && vm.progresso != null && vm.progresso > 0 && vm.progresso < 1;
    if (segurando && !rasgo) rasgo = som.loop('rasgar');
    else if (!segurando && rasgo) {
      rasgo.parar();
      rasgo = null;
    }
  });

  const efeitos = (estado) => {
    try {
      return efeitosDoTeste(estado, fase, interacao.resultado?.());
    } catch {
      return null;
    }
  };

  jogo.assinar((novo, ant) => {
    if (!ant || novo === ant) return;
    // ---- caixas chumbadas ----
    const antes = new Set((ant.instalacao?.caixas ?? []).map((c) => c.id));
    const novas = (novo.instalacao?.caixas ?? []).filter((c) => !antes.has(c.id));
    if (novas.length) {
      som.tocar('chumbar');
      // Exemplo/QA chumba varias de uma vez: poeira so nas primeiras.
      for (const c of novas.slice(0, 3)) {
        const p = novo.instalacao.pontos.find((k) => k.id === c.pontoId);
        if (p) cena.efeitos?.poeira(p.posicao, p.normal);
      }
    }
    // ---- teste ----
    const tN = novo.teste, tA = ant.teste;
    if (!tN) return;
    const estados = { geral: [tA?.geral, tN.geral] };
    for (const [id, s] of Object.entries(tN.disjuntores ?? {})) estados[id] = [tA?.disjuntores?.[id], s];
    let desarmou = false, ligou = false;
    for (const [a, n] of Object.values(estados)) {
      if (a === n) continue;
      if (n === 'desarmado') desarmou = true;
      else if (n === 'ligado' || (a && n === 'desligado')) ligou = true;
    }
    // Tentativa repetida de ligar um disjuntor que desarma de novo tambem estala.
    for (const [id, n] of Object.entries(tN.tentativas ?? {})) if (n > (tA?.tentativas?.[id] ?? 0)) desarmou = true;
    const intA = JSON.stringify(tA?.interruptores ?? {}), intN = JSON.stringify(tN.interruptores ?? {});
    if (intA !== intN) som.tocar('interruptor');
    if (desarmou) som.tocar('disjuntorDesarma');
    else if (ligou) som.tocar('disjuntorLiga');
    if (desarmou || ligou || intA !== intN) {
      const eN = efeitos(novo), eA = tA ? efeitos(ant) : null;
      if (eN && (eN.faiscas?.length ?? 0) > (eA?.faiscas?.length ?? 0)) som.tocar('faisca');
      if (eN && (eN.luzesAcesas?.length ?? 0) > (eA?.luzesAcesas?.length ?? 0)) setTimeout(() => som.tocar('lampada'), 60);
    }
  });

  // Passos (opcional): um a cada ~70 cm andados.
  const sons = { passos: false };
  let ultimo = null, andado = 0;
  cena.aoQuadro?.(() => {
    if (!sons.passos || cena.close?.ativo) return;
    const p = cena.camera?.position;
    if (!p) return;
    if (ultimo) andado += Math.hypot(p.x - ultimo.x, p.z - ultimo.z);
    ultimo = { x: p.x, z: p.z };
    if (andado > 0.7) {
      andado = 0;
      som.tocar('passo');
    }
  });
  return sons;
}
