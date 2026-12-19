// Perfis de qualidade grafica e a escolha automatica.
// Escolha: ?qualidade=alta|media|baixa na URL (sempre manda); senao `detectarPerfil` olha a GPU
// (WEBGL_debug_renderer_info), a memoria (navigator.deviceMemory), os nucleos (hardwareConcurrency) e se a tela e
// de toque. A resolucao (pixelRatio) ainda e ajustada em tempo real pelo tempo de quadro (resolucao.js), entre
// ESCALA_MIN e pixelRatioMax do perfil.
//
// Campos: sombras/tamSombra (so a lampada principal), exposicao, antialias (MSAA; 'movel' = so em GPU de celular,
// onde o MSAA e quase de graca), texturas (fator de resolucao das texturas grandes), anisotropia, mipmap
// ('trilinear' | 'bilinear'), mapasSimples (sem ORM/normal onde quase nao muda: ver materiais.js), pixelRatioMax,
// alvoFps (o escalonamento tenta manter), luzesCasa (luzes de verdade na casa; o numero nao muda durante o jogo),
// escalaIntervaloS (minimo de segundos entre duas mudancas de resolucao: cada mudanca realoca o canvas).
export const QUALIDADES = {
  alta: {
    nome: 'alta', sombras: true, tamSombra: 512, exposicao: 1.0, antialias: true, texturas: 1, anisotropia: 4, mipmap: 'trilinear',
    mapasSimples: false, pixelRatioMax: 1.5, alvoFps: 60, luzesCasa: 4, escalaIntervaloS: 10,
  },
  media: {
    nome: 'media', sombras: true, tamSombra: 256, exposicao: 1.0, antialias: true, texturas: 0.67, anisotropia: 2, mipmap: 'trilinear',
    mapasSimples: false, pixelRatioMax: 1, alvoFps: 45, luzesCasa: 3, escalaIntervaloS: 12,
  },
  baixa: {
    nome: 'baixa', sombras: false, tamSombra: 0, exposicao: 1.05, antialias: 'movel', texturas: 0.67, anisotropia: 1, mipmap: 'bilinear',
    mapasSimples: true, pixelRatioMax: 1, alvoFps: 30, luzesCasa: 2,
    // PC fraco: a escala calibra no comeco e depois quase nao muda (resolucao estavel em vez de oscilando).
    escalaIntervaloS: 20,
  },
};

/** Menor fator de resolucao do escalonamento dinamico (pixelRatio = fator, ate pixelRatioMax). */
export const ESCALA_MIN = 0.6;

// GPUs que nao dao conta do perfil alto. Ordem: a primeira regra que casar decide.
const REGRAS_GPU = [
  // Software (sem GPU, ou GPU na lista negra do navegador): o minimo.
  { re: /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i, perfil: 'baixa', motivo: 'renderizacao por software' },
  // Intel de 2a/3a geracao (Sandy/Ivy Bridge): HD 2000/2500/3000; Mesa antigo chama de "Ivybridge"/"Sandybridge".
  // (i3 de mesa Ivy Bridge quase sempre e HD 2500: "Ivybridge Desktop" sem GT vai para baixa.)
  { re: /HD Graphics (2000|2500|3000)\b|Sandy ?bridge|\bSNB\b|IVB GT1|Ivy ?bridge Desktop(?! GT2)/i, perfil: 'baixa', motivo: 'Intel HD 2000/2500/3000' },
  { re: /HD Graphics 4000|IVB GT2|Ivy ?bridge/i, perfil: 'media', motivo: 'Intel HD 4000' },
  { re: /HD Graphics (4[2-6]00|5[0-6]00|P?4[0-9]{3})|Haswell|\bHSW\b|Bay ?Trail|Cherry ?Trail|Atom|HD Graphics( \(|$)|GMA/i, perfil: 'media', motivo: 'Intel integrada antiga' },
  // Celular: Mali antigo/de entrada e Adreno 3xx-5xx, PowerVR antigo.
  { re: /Mali-(4\d\d|T\d+|G31|G51|G52)\b|Adreno \(TM\) ([345]\d\d|60\d|61[0-6])\b|PowerVR|SGX/i, perfil: 'baixa', motivo: 'GPU de celular de entrada' },
  { re: /Mali-G(5[3-9]|6\d|7[0-6])\b|Adreno \(TM\) (61[7-9]|6[23]\d)\b/i, perfil: 'media', motivo: 'GPU de celular intermediaria' },
];

/**
 * Perfil para um aparelho (puro, testavel). gpu: string do renderer (UNMASKED_RENDERER_WEBGL); memoriaGb:
 * navigator.deviceMemory; nucleos: hardwareConcurrency; toque: tela de toque; desempenhoRuim: o navegador
 * avisou "major performance caveat" (sem aceleracao).
 * Devolve { nome, motivo }.
 */
export function detectarPerfil({ gpu = '', memoriaGb = null, nucleos = null, toque = false, desempenhoRuim = false } = {}) {
  const ordem = { baixa: 0, media: 1, alta: 2 };
  let nome = 'alta';
  let motivo = 'GPU sem restricao conhecida';
  const rebaixar = (n, m) => {
    if (ordem[n] < ordem[nome]) {
      nome = n;
      motivo = m;
    }
  };
  if (desempenhoRuim) rebaixar('baixa', 'sem aceleracao de GPU');
  const regra = REGRAS_GPU.find((r) => r.re.test(gpu));
  if (regra) rebaixar(regra.perfil, regra.motivo);
  if (memoriaGb != null && memoriaGb <= 2) rebaixar('baixa', `${memoriaGb} GB de memoria`);
  else if (memoriaGb != null && memoriaGb <= 4) rebaixar('media', `${memoriaGb} GB de memoria`);
  if (nucleos != null && nucleos <= 2) rebaixar('baixa', `${nucleos} nucleos`);
  // Celular sem GPU conhecida como boa: comeca no medio (antes: toda tela de toque ia para baixa).
  if (toque && !regra && !/Adreno \(TM\) (6[4-9]\d|[7-9]\d\d)|Mali-G(7[7-9]|[89]\d|[1-9]\d\d)|Immortalis|Apple GPU|Xclipse/i.test(gpu)) rebaixar('baixa', 'tela de toque sem GPU conhecida');
  else if (toque) rebaixar('media', 'tela de toque');
  return { nome, motivo };
}

/** GPU e sinais do aparelho (uma vez por pagina): contexto WebGL descartavel. */
let sondagem = null;
export function sondarAparelho() {
  if (sondagem) return sondagem;
  sondagem = { gpu: '', memoriaGb: null, nucleos: null, toque: false, desempenhoRuim: false };
  try {
    sondagem.memoriaGb = navigator.deviceMemory ?? null;
    sondagem.nucleos = navigator.hardwareConcurrency ?? null;
    sondagem.toque = matchMedia('(pointer: coarse)').matches;
    const c = document.createElement('canvas');
    let gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) {
      sondagem.desempenhoRuim = true;
      gl = c.getContext('webgl2') || c.getContext('webgl');
    }
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const r = gl.getParameter(gl.RENDERER);
      sondagem.gpu = ext && (!r || /webkit|mozilla/i.test(r)) ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : r || '';
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // sem DOM/WebGL (testes): sinais vazios
  }
  return sondagem;
}

const GPU_MOVEL = /Mali|Adreno|PowerVR|Apple GPU|Immortalis|Xclipse|SGX|Tegra|Vivante/i;

/** Perfil escolhido (copia, com `motivo`, `gpu` e o antialias ja resolvido). */
function resolver(nome, motivo, aparelho) {
  const q = { ...QUALIDADES[nome], motivo, gpu: aparelho?.gpu ?? '' };
  if (q.antialias === 'movel') q.antialias = GPU_MOVEL.test(q.gpu) || !!aparelho?.toque;
  return q;
}

export function escolherQualidade(pedida) {
  if (pedida && typeof pedida === 'object' && pedida.nome && QUALIDADES[pedida.nome]) return pedida;
  if (pedida && QUALIDADES[pedida]) return resolver(pedida, 'pedida pelo jogo', sondarAparelho());
  try {
    const q = new URLSearchParams(location.search).get('qualidade');
    if (q && QUALIDADES[q]) return resolver(q, 'pedida na URL', sondarAparelho());
    const ap = sondarAparelho();
    const d = detectarPerfil(ap);
    return resolver(d.nome, d.motivo, ap);
  } catch {
    // sem window (testes): alta
  }
  return resolver('alta', 'padrao', null);
}
