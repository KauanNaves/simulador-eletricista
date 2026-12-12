// Utilitarios de texto do motor: formatacao de numeros e nomes para as mensagens.

const ROTULO_PONTO = {
  tomada: 'tomada',
  interruptor: 'interruptor',
  luz: 'ponto de luz',
  chuveiro: 'chuveiro',
};

const ROTULO_CIRCUITO = {
  iluminacao: 'iluminação',
  tug: 'tomadas de uso geral (TUG)',
  tue: 'tomada de uso específico (TUE)',
};

const ARTIGO_CONDUTOR = {
  fase: 'a fase',
  neutro: 'o neutro',
  terra: 'o terra',
  retorno: 'o retorno',
};

// Numero no formato brasileiro (virgula decimal). Sem `casas`, mantem o valor como esta.
export function num(valor, casas) {
  const n = Number(valor);
  const texto = casas === undefined ? String(n) : n.toFixed(casas);
  return texto.replace('.', ',');
}

// "Verde/Amarelo", "verde amarelo", "Azul Claro" -> "verde-amarelo", "azul-claro".
export function normalizarCor(cor) {
  return String(cor ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s/_]+/g, '-');
}

export function rotuloPonto(tipo) {
  return ROTULO_PONTO[tipo] ?? tipo;
}

export function rotuloCircuito(tipo) {
  return ROTULO_CIRCUITO[tipo] ?? tipo;
}

export function artigoCondutor(funcao) {
  return ARTIGO_CONDUTOR[funcao] ?? `o condutor ${funcao}`;
}

export function nomeCircuito(circuito) {
  return circuito.nome ? circuito.nome : `Circuito ${circuito.id}`;
}

export function nomePonto(ponto) {
  const rotulo = rotuloPonto(ponto.tipo);
  return `${rotulo.charAt(0).toUpperCase()}${rotulo.slice(1)} "${ponto.id}"`;
}

// Cria um objeto de falha no formato padrao do resultado.
export function falha(tipo, alvo, regra, mensagem) {
  return { tipo, ...alvo, regra, mensagem };
}
