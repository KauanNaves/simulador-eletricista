// Escalonamento dinamico de resolucao (puro, testavel): decide o fator de pixelRatio a partir dos intervalos
// entre quadros renderizados. Janela de ~1 s; histerese: desce rapido quando fica abaixo do alvo, sobe devagar
// (3 janelas boas seguidas) e nao volta a tentar logo o degrau que acabou de falhar.
//
// O navegador limita o quadro a taxa da tela (vsync): rodando a 60 com alvo 60 nao ha como medir a folga, entao
// a subida e "tentativa": sobe um degrau; se o quadro piorar, desce e marca aquele degrau como teto por 20 s.

export function criarEscalonador({ min = 0.6, max = 1, alvoFps = 60, inicial = max, passoDesce = 0.1, passoSobe = 0.05, janelaS = 1, tetoS = 20 } = {}) {
  let escala = Math.min(max, Math.max(min, inicial));
  let soma = 0;
  let n = 0;
  let tempoJanela = 0;
  let boas = 0;
  let teto = Infinity;
  let tetoExpira = 0;
  let relogio = 0;
  let espera = 0; // janelas ignoradas depois de mudar (o primeiro quadro na resolucao nova custa mais)
  const alvoMs = 1000 / alvoFps;

  /** Um quadro renderizado logo depois de outro (intervalo em ms). Devolve a escala nova ou null. */
  function amostra(ms) {
    if (!(ms > 0) || ms > 1000) return null; // aba em segundo plano, pausa: ignora
    relogio += ms / 1000;
    if (relogio > tetoExpira) teto = Infinity;
    soma += ms;
    n++;
    tempoJanela += ms / 1000;
    if (tempoJanela < janelaS) return null;
    const media = soma / n;
    soma = 0;
    n = 0;
    tempoJanela = 0;
    if (espera > 0) {
      espera--;
      return null;
    }
    const antes = escala;
    if (media > alvoMs * 1.2) {
      // Abaixo do alvo: desce proporcional ao quanto falta (pixels ~ escala^2), no minimo um passo.
      const ideal = escala * Math.sqrt(alvoMs / media);
      escala = Math.max(min, Math.min(escala - passoDesce, ideal));
      teto = antes - 0.001;
      tetoExpira = relogio + tetoS;
      boas = 0;
    } else if (media < alvoMs * 1.08) {
      boas++;
      // Muita folga (ex.: alvo 30 rodando a 60): sobe ja; no limite do vsync, sobe a cada 3 janelas boas.
      const folga = media < alvoMs * 0.7;
      if ((folga || boas >= 3) && escala < max) {
        const nova = Math.min(max, escala + (folga ? passoSobe * 2 : passoSobe));
        if (nova < teto) escala = nova;
        boas = 0;
      }
    } else {
      boas = 0;
    }
    escala = Math.round(escala * 1000) / 1000;
    if (escala !== antes) {
      espera = 1;
      return escala;
    }
    return null;
  }

  return {
    amostra,
    get escala() {
      return escala;
    },
    /** Muda os limites (ex.: devicePixelRatio mudou) e reinicia a medicao. */
    limites(novoMin, novoMax) {
      min = novoMin;
      max = novoMax;
      escala = Math.min(max, Math.max(min, escala));
      soma = n = tempoJanela = boas = 0;
      return escala;
    },
    reiniciar() {
      soma = n = tempoJanela = boas = 0;
    },
  };
}
