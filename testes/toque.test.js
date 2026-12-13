import { describe, it, expect } from 'vitest';
import { eixoJoystick, pinoJoystick, deltaOlhar, modoAcao, botoesContextuais, DELTA_ALTURA, ZONA_MORTA } from '../src/ui/toqueLogica.js';

describe('joystick', () => {
  it('parado e na zona morta nao anda', () => {
    expect(eixoJoystick(0, 0, 60)).toEqual({ frente: 0, lado: 0, forca: 0, correr: false });
    expect(eixoJoystick(60 * ZONA_MORTA * 0.9, 0, 60).forca).toBe(0);
  });
  it('dedo para cima anda para frente; para a direita, para o lado', () => {
    const cima = eixoJoystick(0, -40, 60);
    expect(cima.frente).toBeGreaterThan(0.5);
    expect(Math.abs(cima.lado)).toBeLessThan(1e-9);
    const dir = eixoJoystick(40, 0, 60);
    expect(dir.lado).toBeGreaterThan(0.5);
    expect(Math.abs(dir.frente)).toBeLessThan(1e-9);
    expect(eixoJoystick(0, 40, 60).frente).toBeLessThan(-0.5);
  });
  it('forca cresce com a deflexao e satura em 1; deflexao total corre', () => {
    const meio = eixoJoystick(0, -30, 60);
    const total = eixoJoystick(0, -200, 60);
    expect(meio.forca).toBeGreaterThan(0);
    expect(meio.forca).toBeLessThan(total.forca);
    expect(total.forca).toBe(1);
    expect(meio.correr).toBe(false);
    expect(total.correr).toBe(true);
    expect(Math.hypot(total.frente, total.lado)).toBeCloseTo(1);
  });
  it('pino fica preso no raio', () => {
    expect(pinoJoystick(10, 0, 60)).toEqual({ x: 10, y: 0 });
    const p = pinoJoystick(300, 400, 60);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(60);
  });
});

describe('olhar por arrasto', () => {
  it('meia tela gira 90 graus; arrastar para a direita gira para a direita (yaw negativo)', () => {
    const d = deltaOlhar(422, 0, 844);
    expect(d.yaw).toBeCloseTo(-Math.PI / 2);
    expect(d.pitch).toBeCloseTo(0);
    expect(deltaOlhar(0, 100, 844).pitch).toBeLessThan(0); // dedo para baixo: olha para baixo
  });
  it('tela estreita usa largura minima e a sensibilidade multiplica', () => {
    expect(deltaOlhar(160, 0, 100).yaw).toBeCloseTo(-Math.PI / 2);
    expect(deltaOlhar(100, 0, 844, 2).yaw).toBeCloseTo(2 * deltaOlhar(100, 0, 844).yaw);
  });
});

describe('botao de acao e botoes contextuais', () => {
  it('modo do botao por etapa', () => {
    expect(modoAcao('pedido')).toBeNull();
    expect(modoAcao('marcar-pontos')).toBe('usar');
    expect(modoAcao('caixinhas')).toBe('segurar');
    expect(modoAcao('eletrodutos')).toBe('usar');
    expect(modoAcao('dimensionar')).toBeNull();
    expect(modoAcao('fios')).toBe('segurar');
    expect(modoAcao('testar')).toBe('usar');
  });
  it('etapa 2: remover sempre; altura so com ponto selecionado', () => {
    expect(botoesContextuais({ etapaId: 'marcar-pontos' })).toEqual(['remover']);
    expect(botoesContextuais({ etapaId: 'marcar-pontos', selecionado: true })).toEqual(['remover', 'alt-5', 'alt-1', 'alt+1', 'alt+5']);
    expect(Object.values(DELTA_ALTURA)).toEqual([-5, -1, 1, 5]);
  });
  it('etapa 4: remover fora do tracado; desfazer/cancelar durante', () => {
    expect(botoesContextuais({ etapaId: 'eletrodutos' })).toEqual(['remover']);
    expect(botoesContextuais({ etapaId: 'eletrodutos', tracando: true })).toEqual(['cancelar']);
    expect(botoesContextuais({ etapaId: 'eletrodutos', tracando: true, podeDesfazer: true })).toEqual(['desfazer', 'cancelar']);
  });
  it('etapas 1, 3, 5, 6 e 7', () => {
    expect(botoesContextuais({ etapaId: 'pedido' })).toEqual([]);
    expect(botoesContextuais({ etapaId: 'caixinhas', selecionado: true })).toEqual(['remover']);
    expect(botoesContextuais({ etapaId: 'dimensionar' })).toEqual(['prancheta']);
    expect(botoesContextuais({ etapaId: 'fios' })).toEqual(['bancada']);
    expect(botoesContextuais({ etapaId: 'testar' })).toEqual([]);
  });
});
