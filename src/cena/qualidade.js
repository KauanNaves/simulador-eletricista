// Perfis de qualidade grafica. "baixa" e para celular comum: sem sombras.
// Escolha: ?qualidade=alta|baixa na URL; sem isso, tela de toque (pointer: coarse) vai para "baixa".
export const QUALIDADES = {
  alta: { nome: 'alta', sombras: true, tamSombra: 512, exposicao: 1.0 },
  baixa: { nome: 'baixa', sombras: false, tamSombra: 0, exposicao: 1.05 },
};

export function escolherQualidade(pedida) {
  if (pedida && QUALIDADES[pedida]) return QUALIDADES[pedida];
  try {
    const q = new URLSearchParams(location.search).get('qualidade');
    if (q && QUALIDADES[q]) return QUALIDADES[q];
    if (matchMedia('(pointer: coarse)').matches) return QUALIDADES.baixa;
  } catch {
    // sem window (testes): alta
  }
  return QUALIDADES.alta;
}
