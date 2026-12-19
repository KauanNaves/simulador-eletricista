import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { detectarPerfil, escolherQualidade, QUALIDADES } from '../src/cena/qualidade.js';
import { criarEscalonador } from '../src/cena/resolucao.js';
import { retanguloMenosBocas, recortarGeometria, chaveAberturas } from '../src/cena/recorte.js';
import { assinaturaCena } from '../src/cena/sobDemanda.js';
import { gerarDadosTextura, tamanhoTextura } from '../src/cena/texturasGerar.js';

describe('perfil automatico', () => {
  const p = (o) => detectarPerfil(o).nome;
  it('Intel HD 2500 (i3-3220) e software vao para baixa', () => {
    expect(p({ gpu: 'ANGLE (Intel, Mesa Intel(R) HD Graphics 2500 (IVB GT1), OpenGL 4.2)', memoriaGb: 8, nucleos: 4 })).toBe('baixa');
    expect(p({ gpu: 'Mesa DRI Intel(R) Ivybridge Desktop', nucleos: 4 })).toBe('baixa');
    expect(p({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' })).toBe('baixa');
    expect(p({ gpu: 'llvmpipe (LLVM 20.1.2, 256 bits)' })).toBe('baixa');
  });
  it('HD 4000 e celular intermediario vao para media; GPU boa no PC fica alta', () => {
    expect(p({ gpu: 'Intel(R) HD Graphics 4000', memoriaGb: 8, nucleos: 4 })).toBe('media');
    expect(p({ gpu: 'Mali-G57 MC2', memoriaGb: 4, nucleos: 8, toque: true })).toBe('media');
    expect(p({ gpu: 'Adreno (TM) 618', memoriaGb: 6, nucleos: 8, toque: true })).toBe('media');
    expect(p({ gpu: 'Adreno (TM) 506', memoriaGb: 3, nucleos: 8, toque: true })).toBe('baixa');
    expect(p({ gpu: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)', memoriaGb: 8, nucleos: 8 })).toBe('alta');
  });
  it('pouca memoria, poucos nucleos e sem aceleracao rebaixam', () => {
    expect(p({ gpu: 'NVIDIA GeForce GTX 1060', memoriaGb: 2 })).toBe('baixa');
    expect(p({ gpu: 'NVIDIA GeForce GTX 1060', memoriaGb: 4 })).toBe('media');
    expect(p({ gpu: 'NVIDIA GeForce GTX 1060', nucleos: 2 })).toBe('baixa');
    expect(p({ gpu: 'qualquer', desempenhoRuim: true })).toBe('baixa');
  });
  it('nome pedido manda e todos os perfis tem os campos', () => {
    expect(escolherQualidade('media').nome).toBe('media');
    for (const q of Object.values(QUALIDADES)) for (const k of ['pixelRatioMax', 'alvoFps', 'texturas', 'luzesCasa']) expect(q[k]).toBeDefined();
  });
});

describe('escalonamento de resolucao', () => {
  it('desce quando o quadro passa do alvo e respeita o minimo', () => {
    const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 30 });
    let ultima = 1;
    for (let i = 0; i < 400; i++) {
      const r = e.amostra(80); // 12,5 FPS
      if (r != null) ultima = r;
    }
    expect(ultima).toBe(0.6);
  });
  it('sobe com folga e nao oscila no degrau que falhou (histerese)', () => {
    const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 60, inicial: 0.8 });
    // custo ~ escala^2: a 0,8 da 60 FPS; acima de 0,85 passa do alvo
    const ms = () => (e.escala > 0.85 ? 22 : 16.6);
    const vistas = [];
    for (let i = 0; i < 1200; i++) {
      const r = e.amostra(ms());
      if (r != null) vistas.push(r);
    }
    expect(vistas.length).toBeLessThan(8); // tentou subir, voltou, e ficou
    expect(e.escala).toBeLessThanOrEqual(0.85);
  });
  it('FPS oscilando em torno do alvo: no maximo 3 mudancas por minuto (histerese forte)', () => {
    for (const intervaloS of [10, 20]) {
      const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 30, intervaloS });
      let t = 0;
      let mudou = 0;
      // custo ~ escala^2 e uma carga que oscila (25 a 55 ms a escala 1) a cada 0,7 s: o pior caso do HD 2500
      while (t < 60) {
        const base = Math.floor(t / 0.7) % 2 ? 55 : 25;
        const ms = base * e.escala * e.escala;
        if (e.amostra(ms) != null) mudou++;
        t += ms / 1000;
      }
      expect(mudou).toBeLessThanOrEqual(3);
      expect(e.mudancas).toBe(mudou);
    }
  });
  it('mudancas por minuto nunca passam de 60/intervalo, mesmo com o quadro pulando entre muito bom e muito ruim', () => {
    const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 30, intervaloS: 10 });
    let t = 0;
    let mudou = 0;
    while (t < 120) {
      const ms = Math.floor(t / 4) % 2 ? 90 : 10; // 4 s ruim, 4 s com folga
      if (e.amostra(ms) != null) mudou++;
      t += ms / 1000;
    }
    expect(mudou / 2).toBeLessThanOrEqual(60 / 10);
    expect(mudou / 2).toBeLessThanOrEqual(4);
  });
  it('ocupado (andando/olhando): a mudanca fica pendente e so entra com o jogador parado', () => {
    const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 30 });
    const vistas = [];
    for (let i = 0; i < 200; i++) {
      const r = e.amostra(80, true);
      if (r != null) vistas.push(r);
    }
    expect(vistas).toEqual([]);
    expect(e.escala).toBe(1);
    expect(e.pendente).toBeLessThan(1);
    expect(e.tomar(true)).toBe(null);
    const nova = e.tomar(false);
    expect(nova).toBeLessThan(1);
    expect(e.escala).toBe(nova);
    expect(e.tomar(false)).toBe(null);
  });
  it('ignora pausas longas', () => {
    const e = criarEscalonador({ min: 0.6, max: 1, alvoFps: 60 });
    expect(e.amostra(5000)).toBe(null);
    expect(e.escala).toBe(1);
  });
});

describe('recorte das bocas na parede', () => {
  const area = (polis) => polis.reduce((s, p) => {
    let a = 0;
    for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
    return s + Math.abs(a) / 2;
  }, 0);
  it('retangulo menos boca retangular e octogonal', () => {
    const r = { u1: 0, u2: 2, v1: 0, v2: 1 };
    expect(area(retanguloMenosBocas(r, [{ u1: 0.5, u2: 0.6, v1: 0.4, v2: 0.6, oct: null }]))).toBeCloseTo(2 - 0.02, 9);
    const k = 0.1 * Math.SQRT2;
    const oct = retanguloMenosBocas(r, [{ u1: 0.9, u2: 1.1, v1: 0.4, v2: 0.6, oct: { cu: 1, cv: 0.5, k } }]);
    // octogono: quadrado 0,2 x 0,2 menos 4 cantos de (0,2 - k)^2 / 2
    const c = 0.1 * 2 - k;
    expect(area(oct)).toBeCloseTo(2 - (0.04 - 4 * (c * c) / 2), 9);
  });
  it('recorta so a face no plano da boca e mantem UV no lugar', () => {
    const geo = new THREE.BoxGeometry(2, 1, 0.1); // faces +z em z = 0,05
    const m = new THREE.Matrix4();
    const ab = [{ centro: { x: 0.2, y: 0.1, z: 0.05 }, eixo: 2, meiaU: 0.03, meiaV: 0.05, octogono: false }];
    const nova = recortarGeometria(geo, m, ab);
    expect(nova).not.toBe(null);
    const p = nova.attributes.position;
    const uv = nova.attributes.uv;
    let areaZ = 0;
    for (let t = 0; t < p.count / 3; t++) {
      const a = new THREE.Vector3().fromBufferAttribute(p, t * 3), b = new THREE.Vector3().fromBufferAttribute(p, t * 3 + 1), c = new THREE.Vector3().fromBufferAttribute(p, t * 3 + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (a.z > 0.049 && b.z > 0.049 && c.z > 0.049) {
        expect(n.z).toBeGreaterThan(0); // sentido preservado
        areaZ += n.length() / 2;
        // UV da BoxGeometry na face +z: u = (x + 1) / 2, v = (y + 0,5)
        for (const [q, i] of [[a, 0], [b, 1], [c, 2]]) {
          expect(uv.getX(t * 3 + i)).toBeCloseTo((q.x + 1) / 2, 6);
          expect(uv.getY(t * 3 + i)).toBeCloseTo(q.y + 0.5, 6);
        }
      }
    }
    expect(areaZ).toBeCloseTo(2 - 0.06 * 0.1, 6);
    expect(recortarGeometria(geo, m, [{ ...ab[0], centro: { x: 0.2, y: 0.1, z: 0.3 } }])).toBe(null); // longe do plano
    expect(chaveAberturas(ab)).toBe(chaveAberturas(ab.map((a) => ({ ...a }))));
  });
});

describe('render sob demanda', () => {
  it('assinatura muda com posicao, visibilidade, material e camera, e nao muda sozinha', () => {
    const cena = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    cena.add(m);
    const a = assinaturaCena(cena, cam);
    expect(assinaturaCena(cena, cam)).toEqual(a);
    m.position.x = 0.001;
    const b = assinaturaCena(cena, cam);
    expect(b).not.toEqual(a);
    m.material.emissiveIntensity = 2;
    const c = assinaturaCena(cena, cam);
    expect(c).not.toEqual(b);
    m.visible = false;
    expect(assinaturaCena(cena, cam)).not.toEqual(c);
    m.visible = true;
    cam.rotation.y = 0.01;
    cam.updateMatrix();
    expect(assinaturaCena(cena, cam)).not.toEqual(c);
  });
});

describe('texturas (gerador puro)', () => {
  it('tamanho por fator mantem blocos inteiros e o modo simples tira ORM/normal', () => {
    expect(tamanhoTextura('bloco', 1)).toEqual([960, 640]);
    const [w] = tamanhoTextura('bloco', 0.67);
    expect(w % 24).toBe(0);
    const d = gerarDadosTextura('granito', { fator: 0.125, normal: false, orm: false });
    expect(d.normal).toBe(null);
    expect(d.orm).toBe(null);
    expect(d.cor.length).toBe(d.w * d.h * 4);
    expect(d.rugosidade).toBeGreaterThan(0);
  });
});
