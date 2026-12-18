// Worker das texturas procedurais: gera os bytes fora da thread principal (o jogo nao trava no carregamento).
import { gerarDadosTextura } from './texturasGerar.js';

self.onmessage = (e) => {
  const { tipo, opcoes } = e.data;
  try {
    const d = gerarDadosTextura(tipo, opcoes);
    const transferir = [d.cor.buffer, d.normal?.buffer, d.orm?.buffer].filter(Boolean);
    self.postMessage(d, transferir);
  } catch (erro) {
    self.postMessage({ tipo, erro: String(erro?.message || erro) });
  }
};
