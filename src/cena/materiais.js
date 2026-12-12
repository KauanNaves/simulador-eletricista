// Materiais da obra. Todos MeshStandardMaterial, sem transparencia pesada.
import * as THREE from 'three';
import { texturaProcedural } from './texturas.js';

function comTextura(tipo, extra = {}) {
  const { map, bumpMap } = texturaProcedural(tipo);
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.6, roughness: 0.96, metalness: 0, ...extra });
}

let materiais = null;

export function criarMateriais() {
  if (materiais) return materiais;
  materiais = {
    reboco: comTextura('reboco'),
    impermeabilizado: comTextura('impermeabilizado', { roughness: 0.85 }),
    concreto: comTextura('concreto'),
    contrapiso: comTextura('contrapiso'),
    // Topo da parede cortada: so aparece na planta baixa.
    corte: new THREE.MeshBasicMaterial({ color: 0x2b2d31 }),
    granito: new THREE.MeshStandardMaterial({ color: 0xc4bfb4, roughness: 0.45 }),
    suporte: new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.5, metalness: 0.6 }),
    louca: new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.25 }),
    metalCromado: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.25, metalness: 0.9 }),
    quadroCaixa: new THREE.MeshStandardMaterial({ color: 0xd8dadb, roughness: 0.5, metalness: 0.35 }),
    quadroTampa: new THREE.MeshStandardMaterial({ color: 0xe9eaea, roughness: 0.4, metalness: 0.3 }),
    escuro: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x45494f, roughness: 0.2, metalness: 0.1 }),
    ralo: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.4, metalness: 0.7 }),
    jogador: new THREE.MeshBasicMaterial({ color: 0xf2b705 }),
    cota: new THREE.LineBasicMaterial({ color: 0x1d4ed8 }),
  };
  return materiais;
}
