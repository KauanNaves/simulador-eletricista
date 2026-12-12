# Simulador de Eletricista

Jogo de simulação de eletricista residencial (three.js, navegador e PWA).
Esta branch (`fase-r`) contém só o **motor elétrico**: sem 3D, sem three.js, sem DOM.

## Como rodar

```bash
npm install
npm test        # roda os testes (Vitest)
npm run dev     # página provisória que mostra o resultado do motor na instalação de referência
```

## Estrutura

| Pasta/arquivo | O que tem |
|---|---|
| `regras/regras.json` | Todos os valores de norma (seções, alturas, tabelas, cores…). O motor não tem número de norma fixo no código. |
| `motor/calculos.js` | Cálculos puros: corrente, queda de tensão, ocupação de eletroduto, distância ao box. |
| `motor/verificacoes.js` | Uma função por regra; cada uma devolve uma lista de falhas. |
| `motor/index.js` | `testarInstalacao(instalacao, fase, regras)`. |
| `fases/banheiro.json` | Fase MVP: banheiro 2,0 × 2,5 m, área molhada, box no canto, pedido do cliente. |
| `testes/fixtures/banheiro-referencia.json` | Instalação correta do banheiro (sai aprovada). |
| `testes/` | Testes Vitest. |
| `VALIDACAO.md` | Valores que ainda precisam ser validados pelo Kauan. |

## Modelo de dados

Coordenadas em cm. Piso no plano **x/z**, **y para cima** (mesma convenção do three.js).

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
  pedido: [{ id, tipo, comodo?, potenciaVA?, quantidade?, perto?: { x, z, raioCm }, descricao }]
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
