// Escalonamento dinamico de resolucao (puro, testavel): decide o fator de pixelRatio a partir dos intervalos
// entre quadros renderizados.
//
// Rodada 10 (fluidez): cada mudanca de pixelRatio realoca o drawing buffer do canvas (o quadro e limpo, a tela
// pisca e a nitidez "pula"). Por isso a escala muda RARAMENTE:
//   - janela de medida de 2 s, e a decisao precisa de `confirmar` janelas seguidas concordando;
//   - no maximo uma mudanca a cada `intervaloS` (subir espera 1,5x isso);
//   - degraus de 0,05 (a descida pode pular varios degraus de uma vez, para nao descer em escadinha);
//   - histerese: abaixo de 1,2x o tempo alvo desce; abaixo de 1,08x conta como boa; no meio nao faz nada;
//   - um degrau que falhou vira teto por `tetoS`;
//   - `ocupado` (jogador andando/olhando): a decisao fica pendente e so e aplicada quando ele para (tomar()).
//
// O navegador limita o quadro a taxa da tela (vsync): rodando a 60 com alvo 60 nao ha como medir a folga, entao
// a subida e "tentativa": sobe um degrau; se o quadro piorar, desce e marca aquele degrau como teto.

const DEGRAU = 0.05;
const arred = (v) => Math.round(v * 1000) / 1000;
const abaixo = (v) => arred(Math.floor(v / DEGRAU + 1e-6) * DEGRAU);

export function criarEscalonador({
  min = 0.6, max = 1, alvoFps = 60, inicial = max, passo = 0.1, janelaS = 2, intervaloS = 10, tetoS = 60, confirmar = 2,
} = {}) {
  let escala = Math.min(max, Math.max(min, inicial));
  let soma = 0;
  let n = 0;
  let tempoJanela = 0;
  let boas = 0;
  let ruins = 0;
  let teto = Infinity;
  let tetoExpira = 0;
  let relogio = 0;
  let desdeMudanca = Infinity; // a primeira mudanca (calibrar no inicio) nao espera o intervalo
  let espera = 0; // janelas ignoradas depois de mudar (o primeiro quadro na resolucao nova custa mais)
  let pendente = null;
  let mudancas = 0;
  const alvoMs = 1000 / alvoFps;

  function zerarMedida() {
    soma = n = tempoJanela = boas = ruins = 0;
  }

  /** Aplica a escala pendente, se o jogador nao estiver ocupado. Devolve a escala nova ou null. */
  function tomar(ocupado = false) {
    if (pendente == null || ocupado) return null;
    const nova = pendente;
    pendente = null;
    if (nova === escala) return null;
    escala = nova;
    desdeMudanca = 0;
    espera = 1;
    mudancas++;
    zerarMedida();
    return escala;
  }

  /**
   * Um quadro renderizado logo depois de outro (intervalo em ms). ocupado: adia a mudanca (fica pendente).
   * Devolve a escala nova (se aplicou agora) ou null.
   */
  function amostra(ms, ocupado = false) {
    if (!(ms > 0) || ms > 1000) return tomar(ocupado); // aba em segundo plano, pausa: ignora
    relogio += ms / 1000;
    desdeMudanca += ms / 1000;
    if (relogio > tetoExpira) teto = Infinity;
    soma += ms;
    n++;
    tempoJanela += ms / 1000;
    if (tempoJanela < janelaS) return tomar(ocupado);
    const media = soma / n;
    soma = 0;
    n = 0;
    tempoJanela = 0;
    if (espera > 0) {
      espera--;
      return tomar(ocupado);
    }
    if (media > alvoMs * 1.2) {
      boas = 0;
      ruins++;
      if (ruins >= confirmar && desdeMudanca >= intervaloS && escala > min) {
        // Abaixo do alvo: desce proporcional ao quanto falta (pixels ~ escala^2), no minimo um passo.
        const ideal = abaixo(escala * Math.sqrt(alvoMs / media));
        pendente = Math.max(min, Math.min(arred(escala - passo), ideal));
        teto = escala - 0.001;
        tetoExpira = relogio + tetoS;
        ruins = 0;
      }
    } else if (media < alvoMs * 1.08) {
      ruins = 0;
      boas++;
      // Muita folga (ex.: alvo 30 rodando a 60): sobe com `confirmar` janelas; no limite do vsync, com 4.
      const folga = media < alvoMs * 0.7;
      if (boas >= (folga ? confirmar : 4) && desdeMudanca >= intervaloS * 1.5 && escala < max) {
        const nova = arred(Math.min(max, escala + passo));
        if (nova < teto) pendente = nova;
        boas = 0;
      }
    } else {
      boas = 0;
      ruins = 0;
    }
    return tomar(ocupado);
  }

  return {
    amostra,
    tomar,
    get escala() {
      return escala;
    },
    /** Quantas vezes a escala mudou desde o inicio. */
    get mudancas() {
      return mudancas;
    },
    get pendente() {
      return pendente;
    },
    /** Muda os limites (ex.: devicePixelRatio mudou) e reinicia a medicao. */
    limites(novoMin, novoMax) {
      min = novoMin;
      max = novoMax;
      escala = Math.min(max, Math.max(min, escala));
      pendente = null;
      zerarMedida();
      return escala;
    },
    reiniciar() {
      pendente = null;
      zerarMedida();
    },
  };
}
