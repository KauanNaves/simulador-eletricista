# Simulador de Eletricista

Jogo de simulação de eletricista residencial (three.js, navegador e PWA).

- **Fase R** (`fase-r`): motor elétrico em JS puro (sem three.js, sem DOM).
- **Fase A** (`fase-a`): ambiente 3D do banheiro em primeira pessoa, planta baixa, pedido do cliente e estado do jogo. Ainda sem mecânica de instalação.

## Como rodar

```bash
npm install
npm test        # roda os testes (Vitest)
npm run dev     # jogo em modo dev (contador de FPS e window.sim no console)
npx vite build  # build de produção em dist/
npx vite preview  # serve o build; acrescente ?dev=1 na URL para o modo dev
```

## Controles

Clique no canvas para travar o mouse (Esc solta). WASD/setas andam, Shift corre, M alterna obra ↔ planta baixa, P abre o pedido do cliente.

Modo dev (`npm run dev` ou `?dev=1`): contador de FPS no canto e `window.sim` para debug:
`sim.posicionar(xCm, zCm, yawGraus, pitchGraus)`, `sim.vista('planta' | 'primeira-pessoa')`, `sim.fecharPedido()`, `sim.info()` (posição, chamadas de desenho, triângulos), `sim.jogo` (estado).

## Estrutura

| Pasta/arquivo | O que tem |
|---|---|
| `regras/regras.json` | Todos os valores de norma (seções, alturas, tabelas, cores…). O motor não tem número de norma fixo no código. |
| `motor/calculos.js` | Cálculos puros: corrente, queda de tensão, ocupação de eletroduto, distância ao box. |
| `motor/verificacoes.js` | Uma função por regra; cada uma devolve uma lista de falhas. |
| `motor/index.js` | `testarInstalacao(instalacao, fase, regras)`. |
| `fases/banheiro.json` | Fase MVP: banheiro 2,0 × 2,5 m (pé-direito 2,70 m), área molhada, box no canto, pedido do cliente e `geometria` (paredes, porta, corredor, bancada, vaso, quadro). |
| `testes/fixtures/banheiro-referencia.json` | Instalação correta do banheiro (sai aprovada). |
| `testes/` | Testes Vitest (motor, estado do jogo, geometria e colisão). |
| `src/jogo/estado.js` | Estado central: etapa atual (7 etapas), vista e `instalacao` no formato do motor. Sem three.js e sem DOM. |
| `src/cena/` | three.js: `planta.js` e `colisao.js` (puros, em cm), `construir.js` (obra), `texturas.js` (canvas), `materiais.js`, `controles.js` (PointerLockControls + WASD), `vistaPlanta.js` (câmera ortográfica, cotas), `index.js` (renderer e laço). |
| `src/ui/` | HUD em HTML/CSS, tela inicial e contador de FPS. Não conhece three.js. |
| `src/main.js` | Liga estado, cena e HUD. |
| `VALIDACAO.md` | Valores que ainda precisam ser validados pelo Kauan. |

## Modelo de dados

Coordenadas em cm. Piso no plano **x/z**, **y para cima** (mesma convenção do three.js).
Na cena 3D, **1 unidade = 1 m**: `src/cena/construir.js` converte com `CM = 0,01`. Colisão e planta trabalham em cm.

```js
Instalacao = {
  pontos: [{ id, tipo: 'tomada'|'interruptor'|'luz'|'chuveiro', comodo, alturaCm,
             posicao: { x, y, z }, potenciaVA, circuitoId }],
  circuitos: [{ id, nome?, tipo: 'iluminacao'|'tug'|'tue', disjuntorA, temDR, drSensibilidadeMa?,
                secaoMm2, comprimentoM,
                condutores: [{ funcao: 'fase'|'neutro'|'terra'|'retorno', cor, secaoMm2 }] }],
  eletrodutos: [{ id, diametroMm, circuitos: [ids] }]
}

Fase = {
  id, nome, tensaoV, sistema, peDireitoCm,
  comodos: [{ id, nome, larguraCm, profundidadeCm, areaMolhada }],
  box: { comodo, x, z, larguraCm, profundidadeCm },   // retângulo no piso (pode ser lista)
  pedido: [{ id, tipo, comodo?, potenciaVA?, quantidade?, perto?: { x, z, raioCm }, descricao }],
  // So a cena usa (o motor ignora):
  porta: { comodo, paredeId, xInicio, xFim, alturaCm },
  geometria: { espessuraParedeCm, areas: [{ comodo, x, z, larguraCm, profundidadeCm }],
               paredes: [{ id, x1, z1, x2, z2 }], soleiraBox, bancada, vaso, quadro }
}
```

Observações:
- `alturaCm` é a altura usada nas verificações; se faltar, usa `posicao.y`.
- `potenciaVA`: chuveiro é carga resistiva, então 5500 W = 5500 VA.
- `secaoMm2` do circuito é a nominal; para Iz e queda de tensão o motor usa o **menor condutor carregado** (fase, neutro, retorno).
- `pedido[].potenciaVA` é mínimo; `perto` exige o ponto dentro do raio (distância horizontal).

## Resultado

```js
{ aprovado, falhas: [{ tipo, circuitoId | pontoId | eletrodutoId | pedidoId, regra, mensagem }], medidas }
```

`tipo`: `desarme`, `aquecimento`, `choque`, `fora_da_norma`, `incompleto`.
`medidas` traz, por circuito, Ib, In, Iz, seção e queda de tensão; por eletroduto, ocupação e limite (para a interface mostrar ao aluno).

Regras (`regra`): `secao_minima`, `tipo_circuito`, `circuito_exclusivo`, `disjuntor_desarme`, `fio_aquecimento`,
`disjuntor_comercial`, `secao_tabelada`, `terra_obrigatorio`, `dr_area_molhada`, `cor_condutor`, `altura_ponto`,
`potencia_minima`, `ocupacao_eletroduto`, `eletroduto_tabelado`, `queda_tensao`, `comprimento_circuito`,
`distancia_box`, `pedido_completo`, `condutores_basicos`, `ponto_ligado`, `comodo_ponto`, `referencia_eletroduto`.
