// Render sob demanda: uma "assinatura" barata da cena (posicoes, visibilidade, materiais, geometrias, luzes e
// camera). Se nada mudou desde o ultimo quadro desenhado, o laco nao chama renderer.render (o jogador parado olhando
// a parede nao gasta GPU). Animacoes (agua, faisca, alavanca, poeira, close) mudam a assinatura e continuam.
// Nao precisa avisar nada: quem mexe na cena muda posicao/visible/material/textura/geometria e isso aparece aqui.

// Textura: offset/rotacao (agua corre pelo offset) e versao (canvas redesenhado com needsUpdate).
function somaTextura(t, a) {
  if (!t) return a;
  return a + t.version * 1.31 + t.offset.x * 7.7 + t.offset.y * 5.3 + t.rotation * 3.1 + t.repeat.x * 0.7 + t.repeat.y * 0.9;
}

function somaMaterial(m) {
  let a = m.id * 0.013 + m.version * 1.7 + (m.visible ? 0 : 11) + m.opacity * 3.3;
  if (m.color) a += m.color.r * 2.1 + m.color.g * 2.3 + m.color.b * 2.9;
  if (m.emissive) a += m.emissive.r * 4.1 + m.emissive.g * 4.3 + m.emissive.b * 4.7 + m.emissiveIntensity * 5.9;
  if (m.rotation) a += m.rotation * 1.9; // SpriteMaterial
  if (m.size) a += m.size * 3.7; // PointsMaterial
  a = somaTextura(m.map, a);
  a = somaTextura(m.emissiveMap, a);
  a = somaTextura(m.alphaMap, a);
  return a;
}

/**
 * Assinatura da cena e da camera: dois numeros (soma simples e soma ponderada pela ordem). Percorre so o que esta
 * visivel (um grupo invisivel conta como um numero so). Custo: alguns microssegundos por centena de objetos.
 */
export function assinaturaCena(cena, camera, extra = 0) {
  let s1 = extra;
  let s2 = 0;
  let k = 1;
  const add = (v) => {
    s1 += v;
    s2 += v * k;
    k = k === 97 ? 1 : k + 1;
  };
  const visitar = (o) => {
    add(o.id * 0.001);
    if (!o.visible) {
      add(7);
      return;
    }
    const p = o.position, q = o.quaternion, e = o.scale;
    add(p.x * 1.1 + p.y * 1.3 + p.z * 1.7);
    add(q.x * 2.3 + q.y * 2.9 + q.z * 3.1 + q.w * 3.7);
    add(e.x + e.y * 1.9 + e.z * 2.7);
    if (!o.matrixAutoUpdate) {
      const m = o.matrix.elements;
      add(m[12] * 1.1 + m[13] * 1.3 + m[14] * 1.7 + m[0] + m[5] + m[10]);
    }
    if (o.isLight) add(o.intensity * 5.1 + o.color.r + o.color.g * 1.3 + o.color.b * 1.7 + (o.distance ?? 0));
    const g = o.geometry;
    if (g) {
      add(g.id * 0.07 + g.drawRange.start + Math.min(g.drawRange.count, 1e9) * 0.001);
      const pos = g.attributes.position;
      if (pos) add(pos.version * 0.37 + pos.count * 0.0001);
      const cor = g.attributes.color;
      if (cor) add(cor.version * 0.41);
      if (o.count != null && o.isInstancedMesh) add(o.count + (o.instanceMatrix?.version ?? 0) * 0.43);
    }
    const mat = o.material;
    if (mat) {
      if (Array.isArray(mat)) for (const m of mat) add(somaMaterial(m));
      else add(somaMaterial(mat));
    }
    for (const c of o.children) visitar(c);
  };
  visitar(cena);
  if (cena.background?.isColor) add(cena.background.r + cena.background.g * 1.3 + cena.background.b * 1.7);
  if (camera) {
    const p = camera.position, q = camera.quaternion;
    add(p.x * 11 + p.y * 13 + p.z * 17);
    add(q.x * 19 + q.y * 23 + q.z * 29 + q.w * 31);
    add((camera.fov ?? 0) + (camera.aspect ?? 0) * 3 + (camera.zoom ?? 1) * 5 + (camera.left ?? 0) + (camera.top ?? 0) * 2);
  }
  return [s1, s2];
}
