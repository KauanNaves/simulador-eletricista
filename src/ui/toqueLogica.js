// Regras puras dos controles de toque (sem DOM e sem three.js): joystick, olhar e quais botoes
// aparecem em cada etapa. A parte de DOM fica em toque.js.

export const ZONA_MORTA = 0.15; // fracao do raio do joystick que nao anda (dedo tremendo)
export const LIMIAR_CORRER = 0.92; // deflexao (0..1) a partir da qual corre (no lugar do Shift)

/**
 * Deslocamento do dedo (px) a partir do centro do joystick → direcao e forca.
 * dy > 0 e dedo para baixo (tela). frente/lado em -1..1, com |(frente, lado)| = forca.
 */
export function eixoJoystick(dx, dy, raioPx) {
  const r = raioPx > 0 ? Math.hypot(dx, dy) / raioPx : 0;
  if (!(r > ZONA_MORTA)) return { frente: 0, lado: 0, forca: 0, correr: false };
  const m = Math.min(r, 1);
  const forca = (m - ZONA_MORTA) / (1 - ZONA_MORTA);
  const ang = Math.atan2(dy, dx);
  return { frente: -Math.sin(ang) * forca, lado: Math.cos(ang) * forca, forca, correr: m >= LIMIAR_CORRER };
}

/** Posicao do pino do joystick, presa dentro do raio. */
export function pinoJoystick(dx, dy, raioPx) {
  const r = Math.hypot(dx, dy);
  if (r <= raioPx || r === 0) return { x: dx, y: dy };
  return { x: (dx / r) * raioPx, y: (dy / r) * raioPx };
}

/**
 * Arrasto do dedo (px) → giro da camera (radianos, ja com o sinal para somar ao yaw/pitch).
 * Arrastar meia tela de largura gira 90°: o olhar nao depende do tamanho do celular.
 */
export function deltaOlhar(dxPx, dyPx, larguraPx, sensibilidade = 1) {
  const k = (Math.PI / Math.max(larguraPx || 0, 320)) * sensibilidade;
  return { yaw: -dxPx * k, pitch: -dyPx * k };
}

/**
 * O botao grande de acao: 'usar' (toque = clique), 'segurar' (segura = E) ou null (escondido).
 * Etapas 7 (modulos) e 8 (quadro): Usar mirando numa caixa com fios ou no quadro entra no close da montagem.
 */
export function modoAcao(etapaId) {
  if (etapaId === 'caixinhas' || etapaId === 'fios') return 'segurar';
  if (['marcar-pontos', 'eletrodutos', 'testar', 'modulos', 'quadro'].includes(etapaId)) return 'usar';
  return null;
}

/**
 * Botoes pequenos ao lado do botao de acao, so quando fazem sentido na etapa.
 * ids: remover, desfazer, cancelar, alt-5, alt-1, alt+1, alt+5, prancheta, bancada, montagem (so no modo dev).
 */
export function botoesContextuais({ etapaId, tracando = false, podeDesfazer = false, selecionado = false, dev = false }) {
  switch (etapaId) {
    case 'marcar-pontos':
      return selecionado ? ['remover', 'alt-5', 'alt-1', 'alt+1', 'alt+5'] : ['remover'];
    case 'caixinhas':
      return ['remover'];
    case 'eletrodutos':
      if (!tracando) return ['remover'];
      return podeDesfazer ? ['desfazer', 'cancelar'] : ['cancelar'];
    case 'dimensionar':
      return ['prancheta'];
    case 'fios':
      return ['bancada'];
    case 'modulos':
    case 'quadro':
      return dev ? ['montagem'] : []; // atalho de QA (montagem automatica) so no modo dev
    default:
      return [];
  }
}

/** Ajuste de altura (cm) de cada botao alt±n. */
export const DELTA_ALTURA = { 'alt-5': -5, 'alt-1': -1, 'alt+1': 1, 'alt+5': 5 };

/**
 * Dono de cada dedo (pointerId) por papel: 'joystick', 'olhar' ou 'acao'. Cada papel tem no maximo um
 * dedo e cada dedo no maximo um papel. Dedo novo num papel ocupado substitui o antigo: um dedo
 * "perdido" (sem pointerup) nunca deixa o joystick preso nem o olhar bloqueado.
 */
export function criarDedos() {
  const papeis = new Map(); // papel -> pointerId
  const papelDe = (id) => {
    for (const [p, i] of papeis) if (i === id) return p;
    return null;
  };
  return {
    /** Da o papel ao dedo; devolve o dedo que tinha o papel antes (ou null). */
    tomar(papel, id) {
      const outro = papelDe(id);
      if (outro) papeis.delete(outro);
      const antigo = papeis.has(papel) ? papeis.get(papel) : null;
      papeis.set(papel, id);
      return antigo === id ? null : antigo;
    },
    /** O dedo saiu (pointerup/cancel/perdeu a captura): devolve o papel que ele tinha (ou null). */
    soltar(id) {
      const p = papelDe(id);
      if (p) papeis.delete(p);
      return p;
    },
    papelDe,
    dedo: (papel) => (papeis.has(papel) ? papeis.get(papel) : null),
    /** Esquece todos os dedos (blur, aba escondida, rotacao, primeiro dedo de um toque novo). */
    zerar() {
      const ps = [...papeis.keys()];
      papeis.clear();
      return ps;
    },
    get quantos() {
      return papeis.size;
    },
  };
}
