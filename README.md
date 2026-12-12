# Simulador de Eletricista

Jogo de simulação de eletricista residencial (three.js, navegador e PWA).

- **Fase R** (`fase-r`): motor elétrico em JS puro (sem three.js, sem DOM).
- **Fase A** (`fase-a`): ambiente 3D do banheiro em primeira pessoa, planta baixa, pedido do cliente e estado do jogo.
- **Fase P** (`fase-p`): etapas 2, 3 e 4 jogáveis (marcar pontos, chumbar caixinhas, passar eletrodutos).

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
Enter conclui a etapa (só avança sem pendências), Backspace volta uma etapa (nada é apagado).

| Etapa | Teclas 1–4 | Ações |
|---|---|---|
| 2 · Marcar pontos | tomada, interruptor, ponto de luz (só laje), chuveiro (só parede do box) | clique marca na mira (altura real do impacto, ao cm; a fita métrica mostra ao vivo); clique num ponto (ou na caixa dele) seleciona; roda ±1 cm (Shift ±5) — ponto que já tem caixa não muda de altura (tire a caixa na etapa 3); clique direito ou Delete apaga (junto com a caixa e os eletrodutos dela) |
| 3 · Caixinhas | 4x2, 4x4, octogonal | segurar E ~1 s mirando o ponto rasga e chumba; Delete tira a caixa |
| 4 · Eletrodutos | Ø 20, 25, 32 mm | clique no QD ou numa caixa começa; clique na parede/laje põe ponto de passagem (trechos ortogonais; parede ↔ laje pela quina, parede ↔ outra parede pela laje); clique noutra caixa/QD termina; clique direito desfaz o último ponto; Esc cancela; Delete remove o eletroduto mirado |

Modo dev (`npm run dev` ou `?dev=1`): contador de FPS no canto e `window.sim` para debug:
`sim.posicionar(xCm, zCm, yawGraus, pitchGraus)`, `sim.vista('planta' | 'primeira-pessoa')`, `sim.fecharPedido()`, `sim.info()` (posição, chamadas de desenho, triângulos), `sim.jogo` (estado).
Etapas 2–4 por código: `sim.etapa(id)`, `sim.marcarPonto(tipo, x, y, z)`, `sim.ajustarAltura(pontoId, ±cm)`, `sim.chumbarCaixa(pontoId, '4x2'|'4x4'|'octogonal')`,
`sim.tracarEletroduto(de, [{x,y,z}...], ate, diametroMm)` (nós: `'QD'` ou `'cx-<pontoId>'`), `sim.tracadoEmAndamento(de, passagens)`, `sim.exemplo('marcar-pontos'|'caixinhas'|'eletrodutos')`
(instalação correta do banheiro), `sim.comprimentos()` (Dijkstra até o QD), `sim.forcarMira()` (mira e fita sem travar o mouse), `sim.alvo()`, `sim.clicar()`, `sim.remover()`, `sim.rolar(dy)`, `sim.ferramenta(n)`, `sim.concluir()`, `sim.voltar()`.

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
| `src/jogo/estado.js` | Estado central: etapa atual (7 etapas), vista e `instalacao` no formato do motor; `progressoEtapa` e `concluirEtapa`. Sem three.js e sem DOM. |
| `src/jogo/obra.js` | Etapas 2 e 3: superfície (parede/laje) e cômodo pela posição, marcar/ajustar/remover ponto, chumbar/remover caixa. |
| `src/jogo/tracado.js` | Etapa 4: rota ortogonal, traçado (início, passagens, fim), comprimento, grafo e Dijkstra até o quadro. |
| `src/jogo/exemplo.js` | Instalação correta do banheiro montada pelas mesmas funções da interface (testes, `sim.exemplo`, QA). |
| `src/interacao.js` | Mouse/teclado → ações das etapas; entrega ao HUD o que mostrar. Sem three.js. |
| `src/cena/eletrica.js` | Desenha pontos, caixas e eletrodutos a partir do estado; mira (raycast), fita 3D e prévia do traçado; símbolos na planta. |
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
  eletrodutos: [{ id, diametroMm, circuitos: [ids],
                 de, ate, caminho: [{ x, y, z, normal }] }],   // traçado (etapa 4); o motor ignora
  caixas: [{ id: 'cx-<pontoId>', pontoId, tipo: '4x2'|'4x4'|'octogonal' }]   // etapa 3; o motor só usa nos avisos
}
// O ponto marcado pela interface também traz `normal` (para a cena); potenciaVA e circuitoId ficam null até a etapa 5.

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
{ aprovado, falhas: [{ tipo, circuitoId | pontoId | eletrodutoId | pedidoId, regra, mensagem }], avisos, medidas }
```

`avisos` (tipo `boa_pratica`, regras `caixa_recomendada` e `caixa_ponto`) vêm de `regras.boasPraticas` e **não reprovam**. Só aparecem quando a instalação traz `caixas`.

`tipo`: `desarme`, `aquecimento`, `choque`, `fora_da_norma`, `incompleto`.
`medidas` traz, por circuito, Ib, In, Iz, seção e queda de tensão; por eletroduto, ocupação e limite (para a interface mostrar ao aluno).

Regras (`regra`): `secao_minima`, `tipo_circuito`, `circuito_exclusivo`, `disjuntor_desarme`, `fio_aquecimento`,
`disjuntor_comercial`, `secao_tabelada`, `terra_obrigatorio`, `dr_area_molhada`, `cor_condutor`, `altura_ponto`,
`potencia_minima`, `ocupacao_eletroduto`, `eletroduto_tabelado`, `queda_tensao`, `comprimento_circuito`,
`distancia_box`, `pedido_completo`, `condutores_basicos`, `ponto_ligado`, `comodo_ponto`, `referencia_eletroduto`.
