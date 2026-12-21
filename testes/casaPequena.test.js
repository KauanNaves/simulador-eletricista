// Rodada 20: modelo "Casa pequena" (casa popular de 2 quartos, sala e cozinha integradas pelo balcao).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { modeloCasaPequena, copiaCasaPequena, ID_CASA_PEQUENA } from '../src/jogo/planta/modelos.js';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { validarProjeto, salvarProjeto, listarProjetos } from '../src/jogo/planta/armazenamento.js';
import { minimoTug, minimoLuzVA } from '../src/jogo/normaComodos.js';
import { prepararFaseLivre } from '../src/jogo/livre.js';

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('Casa pequena (modelo pronto)', () => {
  it('carrega e passa na analise do editor com 0 pendencias', () => {
    const p = modeloCasaPequena();
    expect(p.id).toBe(ID_CASA_PEQUENA);
    expect(projetoParaFase(p).fase.id).toBe('casa-casa-pequena'); // a chave do save que main.js confere
    const a = analisarProjeto(p);
    expect(a.pendencias).toEqual([]);
    expect(validarProjeto(p)).not.toBeNull();
    expect(analisarProjeto(validarProjeto(p)).pendencias).toEqual([]); // o formato salvo (storage/.json) mantem tudo
  });

  it('6 comodos com nome e area de casa popular (45 a 55 m²)', () => {
    const a = analisarProjeto(modeloCasaPequena());
    expect(a.comodos.map((c) => c.nome).sort()).toEqual(['Banheiro', 'Cozinha', 'Quarto 1', 'Quarto 2', 'Sala', 'Área de serviço']);
    expect(a.areaTotalM2).toBeGreaterThanOrEqual(45);
    expect(a.areaTotalM2).toBeLessThanOrEqual(55);
    const area = Object.fromEntries(a.comodos.map((c) => [c.id, c.regiao.areaM2]));
    expect(area.banheiro).toBeGreaterThan(2.5);
    expect(area['quarto-1']).toBeGreaterThan(8);
    expect(area['quarto-2']).toBeGreaterThan(8);
    expect(area.sala).toBeGreaterThan(area.cozinha);
  });

  it('paredes externas de 15 cm, internas de 12 cm; o balcao separa sala e cozinha com passagem livre', () => {
    const p = modeloCasaPequena();
    const externas = p.paredes.filter((w) => [w.x1, w.x2].every((x) => x === 0 || x === 800) || [w.z1, w.z2].every((z) => z === 0 || z === 650));
    expect(externas).toHaveLength(4);
    expect(externas.every((w) => w.espessuraCm === 15)).toBe(true);
    const internas = p.paredes.filter((w) => !externas.includes(w) && !w.balcao && !w.virtual);
    expect(internas.length).toBeGreaterThan(0);
    expect(internas.every((w) => w.espessuraCm === 12)).toBe(true);
    const a = analisarProjeto(p);
    const balcao = a.solidos.find((s) => s.balcao);
    expect(balcao).toBeTruthy();
    const regiao = (x, z) => a.comodos.find((c) => c.regiaoId === a.regiaoEm(x, z))?.id;
    expect(regiao(balcao.x1 - 5, (balcao.z1 + balcao.z2) / 2)).toBe('sala');
    expect(regiao(balcao.x2 + 5, (balcao.z1 + balcao.z2) / 2)).toBe('cozinha');
    const { fase } = projetoParaFase(p);
    expect(fase.geometria.tampos).toHaveLength(1); // tampo de granito no balcao
    expect(fase.geometria.divisoes).toHaveLength(1); // a passagem (sem parede)
  });

  it('banheiro com box; entrada pela sala; quadro na sala ao lado da porta (vira o padrao de entrada no Livre)', () => {
    const a = analisarProjeto(modeloCasaPequena());
    expect(a.comodos.find((c) => c.id === 'banheiro').box).toBeTruthy();
    const entrada = a.portas.find((x) => x.externa && x.comodos.includes('sala'));
    expect(entrada).toBeTruthy();
    expect(a.entrada.portaId).toBe(entrada.id);
    expect(a.portas.filter((x) => x.externa)).toHaveLength(2); // entrada + servico (quintal)
    expect(a.quadros[0].comodoFace).toBe('sala');
    const { fase } = projetoParaFase(modeloCasaPequena({ mobiliar: false }));
    const pd = prepararFaseLivre(fase, regras).geometria.padrao;
    expect(pd).toMatchObject({ origem: 'quadro-da-planta', comodo: 'sala' });
    expect(Math.abs(pd.x - entrada.centro)).toBeLessThan(150); // na fachada, perto da porta
    expect(pd.fora.z).toBeGreaterThan(650); // do lado da rua
  });

  it('minimos de normaComodos calculados para cada comodo', () => {
    const { fase } = projetoParaFase(modeloCasaPequena());
    expect(fase.comodos).toHaveLength(6);
    for (const c of fase.comodos) {
      expect(minimoTug(c, regras)).toBeGreaterThanOrEqual(1);
      expect(minimoLuzVA(c, regras)).toBeGreaterThanOrEqual(100);
    }
    const sala = fase.comodos.find((c) => c.id === 'sala');
    expect(minimoLuzVA(sala, regras)).toBe(220); // 16,4 m²: 100 + 2 x 60
    const banho = fase.comodos.find((c) => c.id === 'banheiro');
    expect(minimoTug(banho, regras)).toBe(1);
  });

  it('copia para "Minhas casas": id novo, editar a copia nao muda o modelo', () => {
    const s = memoria();
    const c = copiaCasaPequena();
    expect(c.id).not.toBe(ID_CASA_PEQUENA);
    expect(c.nome).toBe('Casa pequena');
    salvarProjeto(s, c);
    const salvo = listarProjetos(s)[0];
    salvo.paredes.pop();
    salvarProjeto(s, salvo);
    expect(modeloCasaPequena().paredes).toHaveLength(12);
    expect(analisarProjeto(modeloCasaPequena()).pendencias).toEqual([]);
  });
});
