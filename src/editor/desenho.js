// Desenho da planta no canvas 2D do editor: grade, comodos (cor por tipo e area), moveis, box, paredes,
// portas (folha e arco), janelas, quadro, cotas, vertices, selecao, previa da parede e pendencias.
import { paraTela } from './vista.js';
import { TIPOS_COMODO } from '../jogo/planta/catalogo.js';
import { retanguloBloco } from '../jogo/planta/projeto.js';
import { folhaDaPorta } from '../jogo/planta/simbolos.js';

const COR = {
  papel: '#f2f0ea', grade: 'rgba(40, 50, 70, 0.07)', gradeForte: 'rgba(40, 50, 70, 0.16)', parede: '#2f3136', virtual: '#6b7280', balcao: '#8c7a66', tampo: '#3d3b40', meia: '#a9a296', ilha: '#c9b9a4', pilar: '#55585f',
  cota: '#1d4ed8', texto: '#23262c', texto2: '#5d6068', selecao: '#f2b705', erro: '#d92d20', movel: 'rgba(80, 88, 100, 0.16)', movelBorda: 'rgba(60, 66, 76, 0.55)',
  box: 'rgba(29, 78, 216, 0.14)', janela: '#bcd7ea', quadro: '#f2b705',
};

const NOME_MOVEL = {
  piaCozinha: 'Pia', fogao: 'Fogão', geladeira: 'Geladeira', camaCasal: 'Cama', guardaRoupa: 'Guarda-roupa', sofa: 'Sofá', rackTv: 'Rack/TV',
  tanque: 'Tanque', maquinaLavar: 'Máquina', vasoSanitario: 'Vaso', lavatorio: 'Lavatório', chuveiro: 'Chuveiro',
};

export const fmtM2 = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;

function ret(ctx, v, r) {
  const a = paraTela(v, r.x1, r.z1), b = paraTela(v, r.x2, r.z2);
  ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
}

function grade(ctx, v, w, h) {
  const passos = [10, 50, 100, 500].filter((p) => p * v.escala >= 7);
  const fino = passos[0] ?? 500;
  const forte = fino < 100 ? 100 : 500;
  for (const [p, cor] of [[fino, COR.grade], [forte, COR.gradeForte]]) {
    ctx.beginPath();
    const x0 = Math.floor(-v.ox / v.escala / p) * p;
    for (let x = x0; x * v.escala + v.ox < w; x += p) {
      const px = Math.round(x * v.escala + v.ox) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    const z0 = Math.floor(-v.oy / v.escala / p) * p;
    for (let z = z0; z * v.escala + v.oy < h; z += p) {
      const py = Math.round(z * v.escala + v.oy) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.strokeStyle = cor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function hachura(ctx, v, rets, cor, passoPx = 9) {
  ctx.save();
  ctx.beginPath();
  for (const r of rets) ret(ctx, v, r);
  ctx.clip();
  const bb = rets.reduce((m, r) => ({ x1: Math.min(m.x1, r.x1), z1: Math.min(m.z1, r.z1), x2: Math.max(m.x2, r.x2), z2: Math.max(m.z2, r.z2) }), { x1: Infinity, z1: Infinity, x2: -Infinity, z2: -Infinity });
  const a = paraTela(v, bb.x1, bb.z1), b = paraTela(v, bb.x2, bb.z2);
  ctx.beginPath();
  for (let s = a.x - (b.y - a.y); s < b.x; s += passoPx) {
    ctx.moveTo(s, b.y);
    ctx.lineTo(s + (b.y - a.y), a.y);
  }
  ctx.strokeStyle = cor;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function texto(ctx, t, x, y, { cor = COR.texto, tam = 12, peso = 600, fundo = null, alinhar = 'center' } = {}) {
  ctx.font = `${peso} ${tam}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
  ctx.textAlign = alinhar;
  ctx.textBaseline = 'middle';
  const linhas = String(t).split('\n');
  const lh = tam * 1.2;
  if (fundo) {
    const larg = Math.max(...linhas.map((l) => ctx.measureText(l).width)) + 8;
    ctx.fillStyle = fundo;
    ctx.fillRect(x - (alinhar === 'center' ? larg / 2 : 4), y - (linhas.length * lh) / 2 - 2, larg, linhas.length * lh + 4);
  }
  ctx.fillStyle = cor;
  linhas.forEach((l, i) => ctx.fillText(l, x, y + (i - (linhas.length - 1) / 2) * lh));
}

/** Retangulo do vao da abertura (na espessura da parede). */
function vaoRet(a, folga = 0) {
  const e = a.espessura / 2 + folga;
  return a.eixo === 'x' ? { x1: a.inicio, z1: a.linha - e, x2: a.fim, z2: a.linha + e } : { x1: a.linha - e, z1: a.inicio, x2: a.linha + e, z2: a.fim };
}

/**
 * Desenha tudo. ui: { ferramenta, selecao: {tipo, id} | null, hover, cadeia, previa: {a, b} | null,
 * destaques: Set de ids de pendencia, pendencias }.
 */
export function desenharPlanta(ctx, w, h, v, projeto, analise, ui) {
  ctx.fillStyle = COR.papel;
  ctx.fillRect(0, 0, w, h);
  grade(ctx, v, w, h);
  const destacar = (alvo) => ui.destaques?.size && ui.pendencias?.some((p) => ui.destaques.has(p.id) && alvo(p.alvo));

  // ---------- comodos ----------
  for (const c of analise.comodos) {
    const r = c.regiao;
    ctx.beginPath();
    for (const q of r.interior) ret(ctx, v, q);
    ctx.fillStyle = c.tipo ? TIPOS_COMODO[c.tipo].cor : 'rgba(150, 150, 150, 0.12)';
    ctx.fill();
    if (!c.tipo) hachura(ctx, v, r.interior, 'rgba(120, 120, 120, 0.25)');
    if (c.areaMolhada) hachura(ctx, v, r.interior, 'rgba(29, 78, 216, 0.10)', 6);
    const sel = ui.selecao?.tipo === 'comodo' && ui.selecao.id === r.id;
    const erro = destacar((a) => a.regiaoId === r.id);
    if (sel || erro) {
      ctx.beginPath();
      for (const q of r.interior) ret(ctx, v, q);
      ctx.lineWidth = 3;
      ctx.strokeStyle = erro ? COR.erro : COR.selecao;
      ctx.setLineDash(erro ? [8, 5] : []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // ---------- moveis (pegada) ----------
  if (projeto.mobiliar !== false) {
    for (const m of analise.moveis) {
      ctx.beginPath();
      ret(ctx, v, m.pegada);
      ctx.fillStyle = COR.movel;
      ctx.fill();
      ctx.strokeStyle = COR.movelBorda;
      ctx.lineWidth = 1;
      ctx.stroke();
      const a = paraTela(v, (m.pegada.x1 + m.pegada.x2) / 2, (m.pegada.z1 + m.pegada.z2) / 2);
      const larg = (m.pegada.x2 - m.pegada.x1) * v.escala;
      if (v.escala > 0.45 && larg > 34) texto(ctx, NOME_MOVEL[m.tipo] ?? m.tipo, a.x, a.y, { tam: 10, peso: 500, cor: COR.texto2 });
    }
  }

  // ---------- box ----------
  for (const c of analise.comodos) {
    if (!c.box) continue;
    const b = { x1: c.box.x, z1: c.box.z, x2: c.box.x + c.box.larguraCm, z2: c.box.z + c.box.profundidadeCm };
    ctx.beginPath();
    ret(ctx, v, b);
    ctx.fillStyle = COR.box;
    ctx.fill();
    hachura(ctx, v, [b], 'rgba(29, 78, 216, 0.35)', 7);
    ctx.beginPath();
    ret(ctx, v, b);
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const m = paraTela(v, (b.x1 + b.x2) / 2, (b.z1 + b.z2) / 2);
    texto(ctx, `Box\n${c.box.larguraCm}×${c.box.profundidadeCm}`, m.x, m.y, { tam: 10, cor: '#1d3f9a', fundo: 'rgba(242,240,234,0.75)' });
  }

  // ---------- paredes ----------
  ctx.beginPath();
  for (const s of analise.solidosParede) if (!s.balcao) ret(ctx, v, s);
  ctx.fillStyle = COR.parede;
  ctx.fill();
  // Balcao e meia-parede: bloco mais claro (balcao com o contorno escuro do tampo) e a altura no meio.
  const balcoes = analise.solidosParede.filter((s) => s.balcao);
  if (balcoes.length) {
    for (const meia of [true, false]) {
      ctx.beginPath();
      for (const s of balcoes) if (!!s.semTampo === meia) ret(ctx, v, s);
      ctx.fillStyle = meia ? COR.meia : COR.balcao;
      ctx.fill();
      ctx.strokeStyle = COR.tampo;
      ctx.lineWidth = meia ? 0.75 : 1.5;
      ctx.stroke();
    }
    for (const s of balcoes) {
      if (s.tipo !== 'parede' || (s.ate - s.de) * v.escala < 70) continue;
      // a 1/4 do comprimento: no meio ficam as cotas dos comodos
      const m = s.eixo === 'x' ? paraTela(v, s.x1 + (s.x2 - s.x1) / 4, (s.z1 + s.z2) / 2) : paraTela(v, (s.x1 + s.x2) / 2, s.z1 + (s.z2 - s.z1) / 4);
      texto(ctx, `${s.semTampo ? 'Meia' : 'Balcão'} ${s.alturaCm}`, m.x, m.y, { tam: 10, peso: 700, cor: '#4a3f33', fundo: 'rgba(242,240,234,0.9)' });
    }
  }
  for (const s of analise.segmentos) {
    if (!s.virtual) continue;
    const a = paraTela(v, s.x1, s.z1), b = paraTela(v, s.x2, s.z2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = COR.virtual;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // ---------- ilhas e pilares ----------
  for (const b of [...(projeto.blocos ?? [])].sort((p, q) => (p.tipo === q.tipo ? 0 : p.tipo === 'ilha' ? -1 : 1))) {
    const r = retanguloBloco(b);
    const sel = ui.selecao?.tipo === 'bloco' && ui.selecao.id === b.id;
    const erro = destacar((al) => al.id === b.id) || ui.pendencias?.some((p) => p.alvo.tipo === 'bloco' && p.alvo.id === b.id);
    ctx.beginPath();
    ret(ctx, v, r);
    ctx.fillStyle = b.tipo === 'ilha' ? COR.ilha : COR.pilar;
    ctx.fill();
    ctx.strokeStyle = erro ? COR.erro : sel ? COR.selecao : COR.tampo;
    ctx.lineWidth = erro || sel ? 3 : 1.5;
    ctx.stroke();
    const a = paraTela(v, r.x1, r.z1), c = paraTela(v, r.x2, r.z2);
    if (b.tipo === 'pilar') {
      // X do corte, como no projeto de estrutura
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.moveTo(c.x, a.y);
      ctx.lineTo(a.x, c.y);
      ctx.strokeStyle = COR.papel;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (Math.min(c.x - a.x, c.y - a.y) > 24) texto(ctx, `Ilha\n${b.larguraCm}×${b.profundidadeCm}`, (a.x + c.x) / 2, (a.y + c.y) / 2, { tam: 10, peso: 700, cor: '#4a3f33' });
  }
  // parede selecionada
  const pSel = ui.selecao?.tipo === 'parede' ? analise.paredes.find((p) => p.id === ui.selecao.id) : null;
  const pHover = ui.hover?.tipo === 'parede' ? analise.paredes.find((p) => p.id === ui.hover.id) : null;
  for (const [p, cor] of [[pHover, 'rgba(242,183,5,0.5)'], [pSel, COR.selecao]]) {
    if (!p) continue;
    ctx.beginPath();
    const rs = analise.solidos.filter((s) => s.paredeId === p.id);
    if (rs.length) for (const s of rs) ret(ctx, v, s);
    else {
      const a = paraTela(v, p.x1, p.z1), b = paraTela(v, p.x2, p.z2);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = cor;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // ---------- aberturas ----------
  for (const a of analise.aberturas) {
    if (a.eixo == null) continue;
    const vao = vaoRet(a);
    const sel = ui.selecao?.tipo === 'abertura' && ui.selecao.id === a.id;
    const erro = !a.valida || destacar((al) => al.id === a.id);
    if (a.tipo === 'quadro') {
      const s = a.lado ?? 1;
      const face = a.linha + s * (a.espessura / 2);
      const q = a.eixo === 'x' ? { x1: a.inicio, x2: a.fim, z1: Math.min(face, face + s * 9), z2: Math.max(face, face + s * 9) } : { z1: a.inicio, z2: a.fim, x1: Math.min(face, face + s * 9), x2: Math.max(face, face + s * 9) };
      ctx.beginPath();
      ret(ctx, v, q);
      ctx.fillStyle = COR.quadro;
      ctx.fill();
      ctx.strokeStyle = erro ? COR.erro : '#111';
      ctx.lineWidth = erro || sel ? 2.5 : 1;
      ctx.stroke();
      const m = paraTela(v, (q.x1 + q.x2) / 2 + (a.eixo === 'z' ? s * 22 : 0), (q.z1 + q.z2) / 2 + (a.eixo === 'x' ? s * 22 : 0));
      texto(ctx, 'QD', m.x, m.y, { tam: 11, peso: 800, cor: '#111', fundo: 'rgba(242,183,5,0.9)' });
    } else if (a.tipo === 'porta') {
      ctx.beginPath();
      ret(ctx, v, vao);
      ctx.fillStyle = COR.papel;
      ctx.fill();
      if (a.valida || a.lado != null) {
        const f = folhaDaPorta({ ...a, lado: a.lado ?? a.ladoDentro ?? 1 });
        const d = paraTela(v, f.dobradica.x, f.dobradica.z), ab = paraTela(v, f.aberta.x, f.aberta.z), fe = paraTela(v, f.fechada.x, f.fechada.z);
        const ang = (p) => Math.atan2(p.y - d.y, p.x - d.x);
        let a0 = ang(fe), a1 = ang(ab);
        let delta = a1 - a0;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta < -Math.PI) delta += 2 * Math.PI;
        ctx.beginPath();
        ctx.arc(d.x, d.y, f.raio * v.escala, a0, a0 + delta, delta < 0);
        ctx.strokeStyle = erro ? COR.erro : COR.texto2;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(ab.x, ab.y);
        ctx.lineWidth = 3;
        ctx.strokeStyle = erro ? COR.erro : '#7a5a3a';
        ctx.stroke();
      }
    } else if (a.tipo === 'vao') {
      // passagem: vao aberto, com a verga tracejada nas duas faces
      ctx.beginPath();
      ret(ctx, v, vao);
      ctx.fillStyle = COR.papel;
      ctx.fill();
      ctx.beginPath();
      for (const s of [-1, 1]) {
        const f = a.linha + (s * a.espessura) / 2;
        const [p, q] = a.eixo === 'x' ? [paraTela(v, a.inicio, f), paraTela(v, a.fim, f)] : [paraTela(v, f, a.inicio), paraTela(v, f, a.fim)];
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COR.virtual;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ret(ctx, v, vao);
      ctx.fillStyle = COR.janela;
      ctx.fill();
      ctx.strokeStyle = COR.parede;
      ctx.lineWidth = 1;
      ctx.stroke();
      const m1 = a.eixo === 'x' ? [paraTela(v, a.inicio, a.linha), paraTela(v, a.fim, a.linha)] : [paraTela(v, a.linha, a.inicio), paraTela(v, a.linha, a.fim)];
      ctx.beginPath();
      ctx.moveTo(m1[0].x, m1[0].y);
      ctx.lineTo(m1[1].x, m1[1].y);
      ctx.strokeStyle = '#2a5f86';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (sel || erro) {
      ctx.beginPath();
      ret(ctx, v, vaoRet(a, 4));
      ctx.strokeStyle = erro ? COR.erro : COR.selecao;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  // ---------- cotas ----------
  if (v.escala > 0.28) {
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.55)';
    ctx.lineWidth = 1;
    for (const c of analise.cotas) {
      const a = paraTela(v, c.de.x, c.de.z), b = paraTela(v, c.ate.x, c.ate.z);
      if (Math.hypot(b.x - a.x, b.y - a.y) < 40) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      const hor = Math.abs(a.y - b.y) < 0.5;
      for (const p of [a, b]) {
        if (hor) {
          ctx.moveTo(p.x, p.y - 4);
          ctx.lineTo(p.x, p.y + 4);
        } else {
          ctx.moveTo(p.x - 4, p.y);
          ctx.lineTo(p.x + 4, p.y);
        }
      }
      ctx.stroke();
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      ctx.save();
      ctx.translate(mx, my);
      if (!hor) ctx.rotate(-Math.PI / 2);
      texto(ctx, c.texto, 0, 0, { tam: 10, peso: 600, cor: COR.cota, fundo: 'rgba(242,240,234,0.85)' });
      ctx.restore();
    }
  }

  // ---------- nomes e areas ----------
  for (const c of analise.comodos) {
    const p = paraTela(v, c.regiao.centro.x, c.regiao.centro.z);
    const tam = Math.max(10, Math.min(15, v.escala * 16));
    texto(ctx, c.tipo ? `${c.nome}\n${fmtM2(c.regiao.areaM2)}` : `Sem tipo\n${fmtM2(c.regiao.areaM2)}`, p.x, p.y, { tam, peso: 700, cor: c.tipo ? COR.texto : COR.erro, fundo: 'rgba(242,240,234,0.78)' });
  }

  // ---------- vertices, previa e pontos com pendencia ----------
  if (ui.mostrarVertices) {
    for (const n of analise.nos.values()) {
      const p = paraTela(v, n.x, n.z);
      const hv = ui.hover?.tipo === 'vertice' && ui.hover.x === n.x && ui.hover.z === n.z;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hv ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = hv ? COR.selecao : '#fff';
      ctx.fill();
      ctx.strokeStyle = COR.parede;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  for (const p of ui.pendencias ?? []) {
    if (p.alvo.tipo !== 'ponto' && p.alvo.tipo !== 'etiqueta') continue;
    const q = paraTela(v, p.alvo.x, p.alvo.z);
    ctx.beginPath();
    ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
    ctx.strokeStyle = COR.erro;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (ui.cadeia) {
    const p = paraTela(v, ui.cadeia.x, ui.cadeia.z);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = COR.selecao;
    ctx.fill();
  }
  if (ui.previa) {
    const { a, b, espessura } = ui.previa;
    const pa = paraTela(v, a.x, a.z), pb = paraTela(v, b.x, b.z);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = 'rgba(242, 183, 5, 0.85)';
    ctx.lineWidth = Math.max(3, (espessura || 2) * v.escala);
    ctx.setLineDash(espessura ? [] : [7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 0) texto(ctx, `${Math.round(len)} cm`, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2 - 16, { tam: 12, peso: 700, fundo: 'rgba(255,255,255,0.9)' });
  }
  if (ui.mira) {
    const p = paraTela(v, ui.mira.x, ui.mira.z);
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y);
    ctx.lineTo(p.x + 8, p.y);
    ctx.moveTo(p.x, p.y - 8);
    ctx.lineTo(p.x, p.y + 8);
    ctx.strokeStyle = ui.mira.em === 'grade' ? COR.texto2 : COR.selecao;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
