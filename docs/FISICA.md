# Rodada 23: física, danos e aparelhos (contrato entre os 3 agentes)

Vale só para o modo Livre (e o tutorial, que roda nele). Lógica pura em `src/jogo/`, valores em `regras/regras.json`,
cada valor novo vira item no `VALIDACAO.md`. Nada de Date.now()/Math.random() na lógica: o tempo entra como `dt`.

## Quem mexe onde
| Agente | Dono de | Não mexe em |
|---|---|---|
| A Física | `rede.js`, novo `termica.js`, `energizar`/montagem da rede em `livre.js`, laço de tempo em `partidaLivre.js` | menu de aparelhos, visual de dano |
| B Danos (depois de A entrar na main) | novo `danos.js`, visual e som do dano, troca de peças, Inspeção/guia/multímetro com dano | solucionador |
| C Aparelhos (em paralelo com A) | novo `aparelhos.js`, `regras.livre.aparelhos`, novo `src/ui/aparelhosUi.js` (aparelho é só simulado, sem 3D) | `rede.js`, `energizar` |

## Aparelho (C define, A consome)
`{ id, nome, categoria, potenciaW, tensaoV: 127|220|'bivolt', fp (0..1, padrão 1), partida: { fator, segundos } | null,
classe: 'resistivo'|'motor'|'eletronico', plugue: 10|20, terra: bool, preco }`
- Campos ausentes têm padrão (fp 1, sem partida): A não depende de C ter terminado.
- `energia.aparelhos[chave]` guarda o id (saves antigos valem). Chave: `p3` (a tomada; na dupla, a de cima), `p3#2` (a de
  baixo da dupla), `p3/1` (1ª tomada do benjamim/extensão ligado em `p3`). A carga na rede é `carga:<chave>` e
  `energia.queimados` usa a mesma chave; `energia.desligados[chave]` = na tomada, mas desligado no botão. `pontoDaChave`
  (`src/jogo/aparelhos.js`) devolve o ponto.

## Estado físico (A cria, B consome)
`energia.termica = { fios: { [fioId]: tempC }, bornes: { [borneId]: tempC }, protecoes: { [id]: aquecimento 0..1 } }`
`avancarFisica(estado, dtSegundos, regras) -> { estado, eventos }`, pura e determinística.
Eventos: `{ tipo, alvo, causa, dados }`, com tipo em
`desarme` | `fio-isolacao` (isolação passou do limite) | `fio-rompido` (cobre fundiu) | `borne-queimado` |
`protecao-danificada` (curto acima da capacidade de interrupção, ou borne dela queimado) | `carga-queimada` (sobretensão).
A só emite e registra; B transforma em dano permanente.

## Dano (B cria)
`livre.danos = { [alvoId]: { tipo, causa, dados } }`. Peça danificada não volta sozinha: tem de ser removida e trocada,
e o material novo entra no custo. Ctrl+Z não desfaz dano.
