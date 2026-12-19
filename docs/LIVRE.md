# Modo Livre (sandbox) — contrato da rodada 6

Pedido do Kauan: "eu quero o jogo livre, um menu onde eu escolha os equipamentos como disjuntores, lâmpadas,
tomadas, conduítes, fios e posso usá-los livremente / e também tem muita poluição na tela".

O **Livre** é a primeira opção da tela inicial. Não há etapas: o jogador escolhe peças num menu, coloca onde quiser,
liga e a energia é calculada **ao vivo** pela topologia real dos fios e bornes. A **Obra guiada** (9 etapas) continua
igual (banheiro e casa do editor).

## Casa
- **Banheiro pronto** (casa rápida: `fases/banheiro.json`) ou **uma casa do editor** ("Construir casa" → Construir).
- Save por casa: `simulador-eletricista:livre:<faseId>` (`src/jogo/livre.js`, versão própria `VERSAO_LIVRE`;
  os saves da Obra guiada não mudam).

## Modelo (puro, `src/jogo/livre.js`)
O sandbox reaproveita o formato da Obra guiada, para a cena (`eletrica.js`, `montagem3d.js`) e o close
(`montagemClose.js`) funcionarem sem mudança:

```js
estadoLivre = {
  faseId, modo: 'livre', etapa: 0, vista,
  instalacao: { pontos, caixas, eletrodutos, circuitos: [] },   // ponto + caixa nascem juntos ao colocar
  montagem: { caixas, quadro },                                   // o mesmo de src/jogo/montagem.js
  livre: {
    fios: [{ id: 'F1', secaoMm2, cor, de: 'quadro' | 'cx-<pontoId>', ate: 'cx-<pontoId>', eletrodutos: ['E1', ...] }],
    energia: { geral, componentes: { Q1: 'ligado'|'desligado'|'desarmado' }, interruptores: { pontoId: true|false|1|2 },
               aparelhos: { pontoId: bool } },                    // tomada com aparelho = carga de 600 VA
  },
}
```
- **Peças** (`CATALOGO_LIVRE`): `ponto` (tomada 10/20 A, interruptor simples/paralelo, lâmpada teto/arandela,
  chuveiro, caixa 4×2/4×4/octogonal de passagem), `componente` (disjuntor 1P/2P B/C 6–63 A, DR, DDR, DPS),
  `eletroduto` (3/4" = Ø25, 1" = Ø32), `fio` (1,5–10 mm² × preto/vermelho/azul-claro/verde-amarelo/branco) e
  `ferramenta` (mão, desencapador, chave, etiqueta, marreta, remover).
- `colocarPeca(estado, fase, item, pos)`: ponto + caixa chumbada + módulo já parafusado (com espelho). O tipo do ponto
  segue o módulo (`tipoDoModulo`). Caixa sem módulo = ponto `caixa` (passagem).
- `colocarComponente(estado, componente)`: no primeiro espaço livre do trilho (12 módulos DIN).
- Eletroduto: `tracarEletroduto` de `tracado.js` (mesma rota ortogonal por parede e laje).
- `passarFio(estado, fase, regras, { secaoMm2, cor }, de, ate)`: caminho mais curto pelos eletrodutos (BFS),
  ocupação de cada eletroduto (regras `ocupacaoMaximaEletroduto`) ou erro. Sem caminho: erro "sem eletroduto".
- **Pontas**: cada fio tem 2 pontas, `F1@quadro` e `F1@cx-p3`. `fiosDaObra` (montagem.js) devolve as pontas do
  sandbox quando `estado.modo === 'livre'` (função pela cor: azul-claro = neutro, verde-amarelo = terra, resto = fase),
  então `decapar`, `ligar`, `apertar` e o close funcionam iguais.
- `remover*` (ponto, eletroduto, fio, componente) tiram o que depende deles. Desfazer: pilha de estados (Ctrl+Z).
- Custo: `orcamentoLivre(estado, fase, regras)` = caixas, módulos, componentes, eletroduto e fio por metro.

## Energia ao vivo (puro, `src/jogo/rede.js`)
`resolverRede(rede)` não conhece o jogo: recebe nós e elementos e devolve o estado de cada carga e proteção.

```js
rede = {
  fixos: { 'REDE:F': 220, 'REDE:N': 0, 'TERRA': 0 },
  condutores: [{ id, a, b, secaoMm2?, izA? }],          // fios e pontes (barramentos, pente): resistência zero
  chaves: [{ id, a, b, fechada }],                      // contatos: disjuntor, DR, interruptor
  cargas: [{ id, a, b, potenciaW }],                    // lâmpada, tomada com aparelho, chuveiro
  protecoes: [{ id, tipo: 'disjuntor', correnteA, chaves: [ids] } | { id, tipo: 'dr', sensibilidadeMa, chaves: [fase, neutro] }],
}
→ { nos: { [no]: V | null }, cargas: { [id]: { tensaoV, correnteA, ligada } }, condutores: { [id]: { correnteA, aquecendo } },
    desarmes: [{ protecaoId, motivo: 'curto'|'sobrecarga'|'fuga', ... }], curtos, ... }
```
Algoritmo: (1) junta os nós ligados por resistência zero (condutor e chave fechada); (2) curto = um grupo com dois nós
fixos de tensões diferentes: desarma a proteção de menor corrente no caminho e repete; (3) análise nodal (cargas como
condutância P/V²) nos grupos ligados a algum nó fixo; (4) corrente em cada condutor e chave pela árvore de cada grupo;
(5) DR: soma das correntes que saem pelos polos dele > sensibilidade → desarma (fuga para o terra ou neutro voltando
por fora); (6) proteção com corrente > nominal → desarma (sobrecarga); fio com corrente > capacidade (Iz) e sem desarme
→ `aquecendo`. Repete até estabilizar.

`redeDoLivre(estado, fase, regras)` (em `livre.js`) monta a rede do sandbox: concessionária (220 V F-N e terra) → geral
2P → pente (o DR alimenta os componentes à direita dele até o próximo DR, como na montagem) → bornes dos componentes
→ fios (ponta ligada e descascada; sem descascar não faz contato) → bornes dos módulos. Interruptor simples L–R;
paralelo three-way C–R1 / C–R2; bocal e plafon F–N; tomada F–N com aparelho; chuveiro F–N. Barras de neutro e terra
ligam todos os furos. `energizar(estado)` roda o solucionador e grava os desarmes; o resultado sai em
`energiaLivre(estado, fase, regras)` (lâmpadas acesas, tomadas energizadas, chuveiros, faíscas, fios quentes, avisos
de choque e mau contato).

**Circuitos** = o que está ligado em cada disjuntor (`circuitosLivres`); a etiqueta é opcional.
**Inspeção** (tecla F): `inspecionarLivre` reaproveita `verificarMontagem` (caixas) + `normaComodos` + checagens por
circuito (seção mínima, disjuntor maior que o fio, DR em área molhada, cores) e mostra uma lista curta. Nada trava.

## UI
- **Barra** (hotbar) embaixo: 9 posições, teclas 1–9 e roda do mouse; no toque, botões de 44 px.
- **Menu de equipamentos** (Tab ou I; botão "Material" no toque): grade por categoria com preço. Escolher um item
  coloca na posição atual da barra.
- **Prévia fantasma** do ponto na mira (encaixada na parede/laje). Clique coloca; com eletroduto: clique na caixa ou
  quadro começa, clique na parede/laje passa, clique noutra caixa termina; com fio: clique na origem e no destino.
- **Mão**: clique no disjuntor/geral do quadro, no interruptor ou na tomada (aparelho) aciona; E (ou clique onde não
  há o que acionar) entra no close (`montagemClose`) da caixa ou do quadro. Desencapador/chave/etiqueta = mesma
  ferramenta já escolhida dentro do close.
- **Remover**: clique tira a peça mirada. **Ctrl+Z** desfaz.
- Tela limpa: mira, barra compacta, dica curta perto da mira (some sozinha), ☰ no canto (som, ajuda/teclas, inspeção,
  sair). Orçamento discreto. Painéis grandes só por tecla/botão, Esc fecha. FPS só com `?dev=1`.
