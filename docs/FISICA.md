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

## Como ficou a física (agente A) — o que o agente B usa
- `src/jogo/fisica.js`: `avancarFisica(estado, dt, regras, fase)`. `dt` em segundos de jogo (1 s = `fisica.fatorTempo` s reais). Sem
  mudança devolve o **mesmo** estado. O que é instantâneo (magnético, DR, sobretensão) acontece em `energizar` e fica em
  `energia.pendentes` até o próximo `avancarFisica`, que entrega tudo em `eventos`.
- `energia.termica` tem ainda `isolacao` (dose 0..1 acima de 100 °C), `partidas` (motores) e `registro`
  (`{ 'fio-isolacao:F3': true }`: cada limite só vira evento uma vez). Item ausente = temperatura ambiente. Protegida de Ctrl+Z.
- Ouvir na partida: `ouvintesFisica.add((eventos, estado) => ...)` em `partidaLivre.js` (`sim.fisica.ao` no debug; `sim.fisica.avancar(s)`
  adianta o tempo num e2e). O tique que só muda temperatura usa `jogo.trocarEmSilencio`: **não** chama os ouvintes de `assinar`.
- Dados: `desarme` `{ motivo, entre, correnteA, residualMa, magnetico, partida, lugares }`; fio `{ tempC, correnteA }`; borne
  `{ tempC, correnteA, onde }`; `protecao-danificada` causa `curto` ou `borne-queimado`; `carga-queimada` (alvo = chave da tomada)
  `{ tensaoV, nominalV, pontoId, aparelhoId }`. No disparo de um curto, fio e borne trazem só `tempC`.
- `livre.danos[fioId].tipo === 'fio-rompido'` já abre o circuito em `redeDoLivre`. Peça trocada: chame `esquecerFisica(estado, alvo)`
  (`livre.js`), porque o módulo novo na mesma caixa tem os mesmos ids de borne.

## Como ficaram os danos (agente B)
- `src/jogo/danos.js` (puro): `aplicarEventos(estado, eventos, fase, regras)` grava `livre.danos[alvo] = { tipo, causa, dados, peca }`. O alvo é a **peça**, não o borne:
  `F3` (fio/rabicho), `Q2`, `PADRAO`, `cx-p3` (módulo), `em:cx-p3:EM1`, `barra:B1`, `carga:p3` (lâmpada/resistência), `ap:tv` (aparelho).
- Consequência na rede em `redeDoLivre`: borne queimado = contato aberto; `dados.modo` `aberto`/`colado` no disjuntor; `contatosEntreFios` liga dois fios
  derretidos no mesmo eletroduto. O dano sai quando a peça sai (`acertarDanos`, no começo de `energizar`).
- Desfazer: passe por `reporDanos(volta, atual, trocas)`. `livre.trocas` conta a geração da peça em cada alvo e `livre.sucata` guarda o dano das que saíram
  (os dois não são lidos do save). `livre.prejuizo = { material, aparelhos }` só cresce.
- Na tela: `src/danosLivre.js` (aviso, fumaça, susto no close; levar choque: docs/LIVRE.md, rodada 35), `derreterPeca`/`fioCurvo({ dano })`/`manchaFuligem` em `pecas.js`. Debug: `sim.danos`.

## Rodada 28: correções da auditoria (VALIDACAO 242–249)
- **Borne** (`termica.js`): `plano.bornes[b].alvo` continua sendo a temperatura final (fio + contato), mas o caminho até lá é
  `passoBorne`/`cruzaBorne` (duas exponenciais: a do borne e a do fio que chega nele, `fioDoBorne`). Não use `passo`/`cruza` em borne.
- **Fio**: `massaTermica(I, S, F)` (IEC 60949) no lugar do degrau `rapidoVezesIz`, que saiu do `regras.json`.
- **Curto por proteção** (`rede.js`): cada desarme traz `entre`, `caminho` e `condutores` do curto que passa por ele;
  `protecoes[id].curto = { entre, condutores }` quando o curto continua (nenhum magnético caiu).
- **Borne queimado**: `causa: 'sobrecarga'` quando o calor veio do fio; `'mau-contato'` quando veio do contato.
- **Queda de tensão**: `quedasDosCircuitos` (`src/jogo/queda.js`) resolve a rede de novo com as cargas de um circuito por vez.
