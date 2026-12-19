import { describe, it, expect } from 'vitest';
import { criarMovimento, avancarMovimento, velocidadeAlvo, VELOCIDADE_CM_S, CORRENDO, DT_MAX_S } from '../src/cena/movimento.js';
import { lerOpcoes, gravarOpcoes, proximaSensibilidade, NIVEIS_SENSIBILIDADE, CHAVE_OPCOES, opcoesDeControle } from '../src/ui/opcoesJogo.js';

// Anda `seg` segundos com a tecla apertada a `fps` quadros por segundo e devolve a distancia (cm).
function andar(fps, seg, alvo = { x: 0, z: -VELOCIDADE_CM_S }) {
  const m = criarMovimento();
  let x = 0;
  let z = 0;
  const n = Math.round(fps * seg);
  for (let i = 0; i < n; i++) {
    const d = avancarMovimento(m, alvo.x, alvo.z, 1 / fps);
    x += d.dx;
    z += d.dz;
  }
  return { dist: Math.hypot(x, z), m };
}

describe('movimento do jogador', () => {
  it('mesma distancia em 1 s a 10, 30 e 60 FPS', () => {
    const d10 = andar(10, 1).dist;
    const d30 = andar(30, 1).dist;
    const d60 = andar(60, 1).dist;
    expect(Math.abs(d10 - d60)).toBeLessThan(0.01);
    expect(Math.abs(d30 - d60)).toBeLessThan(0.01);
    // acelera em ~0,2 s: quase toda a velocidade em 1 s
    expect(d60).toBeGreaterThan(VELOCIDADE_CM_S * 0.9);
    expect(d60).toBeLessThan(VELOCIDADE_CM_S);
  });
  it('velocidade de jogo: 300-350 cm/s andando e ~1,6x correndo', () => {
    expect(VELOCIDADE_CM_S).toBeGreaterThanOrEqual(300);
    expect(VELOCIDADE_CM_S).toBeLessThanOrEqual(350);
    expect(CORRENDO).toBeCloseTo(1.6);
    const v = velocidadeAlvo(1, 0, 0, { correr: true });
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(VELOCIDADE_CM_S * CORRENDO);
    expect(v.z).toBeLessThan(0); // yaw 0 = olhando para -z
  });
  it('diagonal nao anda mais rapido e o joystick pela metade anda pela metade', () => {
    const d = velocidadeAlvo(1, 1, 0.7);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(VELOCIDADE_CM_S);
    const meio = velocidadeAlvo(0.5, 0, 0, { forca: 0.5 });
    expect(Math.hypot(meio.x, meio.z)).toBeCloseTo(VELOCIDADE_CM_S / 2);
  });
  it('a 5 FPS (dt 0,2 s) anda o mesmo que a 60 (antes o dt era cortado em 0,1 s: andava a metade)', () => {
    expect(Math.abs(andar(5, 2).dist - andar(60, 2).dist)).toBeLessThan(0.01);
  });
  it('pausa longa nao teleporta (dt limitado)', () => {
    const m = criarMovimento();
    m.vz = -VELOCIDADE_CM_S;
    const d = avancarMovimento(m, 0, -VELOCIDADE_CM_S, 5);
    expect(Math.abs(d.dz)).toBeCloseTo(VELOCIDADE_CM_S * DT_MAX_S);
  });
  it('soltando a tecla freia suave e para de vez em menos de meio segundo', () => {
    const { m } = andar(60, 1);
    let freio = 0;
    for (let i = 0; i < 30; i++) freio += Math.abs(avancarMovimento(m, 0, 0, 1 / 60).dz);
    expect(freio).toBeGreaterThan(5); // desliza um pouco (nao para seco)
    expect(freio).toBeLessThan(30);
    expect(m.vx).toBe(0);
    expect(m.vz).toBe(0);
  });
});

describe('opcoes de controle (menu ☰)', () => {
  const memoria = () => {
    const d = new Map();
    return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)) };
  };
  it('grava e le sensibilidade e balanco; valores invalidos voltam ao padrao', () => {
    const s = memoria();
    expect(lerOpcoes(s)).toEqual({ sensibilidade: 1, balanco: true });
    gravarOpcoes(s, { sensibilidade: 1.5, balanco: false });
    expect(lerOpcoes(s)).toEqual({ sensibilidade: 1.5, balanco: false });
    s.setItem(CHAVE_OPCOES, '{"sensibilidade": 9, "balanco": "x"}');
    expect(lerOpcoes(s)).toEqual({ sensibilidade: 1, balanco: true });
    s.setItem(CHAVE_OPCOES, '{quebrado');
    expect(lerOpcoes(s).sensibilidade).toBe(1);
  });
  it('storage que lanca (aba anonima) nao quebra', () => {
    const ruim = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
    expect(lerOpcoes(ruim).sensibilidade).toBe(1);
    expect(() => gravarOpcoes(ruim, { sensibilidade: 2, balanco: true })).not.toThrow();
    expect(lerOpcoes(null).balanco).toBe(true);
  });
  it('sensibilidade passa pelos niveis e da a volta', () => {
    let v = 1;
    const vistos = new Set();
    for (let i = 0; i < NIVEIS_SENSIBILIDADE.length; i++) vistos.add((v = proximaSensibilidade(v)));
    expect(vistos.size).toBe(NIVEIS_SENSIBILIDADE.length);
    expect(v).toBe(1);
  });
  it('itens do menu aplicam nos controles e salvam', () => {
    const s = memoria();
    const controles = { sensibilidade: 1, balanco: true };
    gravarOpcoes(s, { sensibilidade: 0.75, balanco: true });
    const [sens, bal] = opcoesDeControle(controles, s);
    expect(controles.sensibilidade).toBe(0.75);
    sens.acao();
    expect(controles.sensibilidade).toBe(1);
    expect(sens.texto()).toContain('1×');
    bal.acao();
    expect(controles.balanco).toBe(false);
    expect(bal.texto()).toContain('desligado');
    expect(lerOpcoes(s)).toEqual({ sensibilidade: 1, balanco: false });
  });
});
