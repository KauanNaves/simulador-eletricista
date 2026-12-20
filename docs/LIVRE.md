# Modo Livre (sandbox) — contrato (rodada 6; casa do zero na rodada 7)

Pedido do Kauan: "eu quero o jogo livre, um menu onde eu escolha os equipamentos como disjuntores, lâmpadas,
tomadas, conduítes, fios e posso usá-los livremente / e também tem muita poluição na tela".

O **Livre** é a primeira opção da tela inicial. Não há etapas: o jogador escolhe peças num menu, coloca onde quiser,
liga e a energia é calculada **ao vivo** pela topologia real dos fios e bornes. A **Obra guiada** (9 etapas) continua
igual (banheiro e casa do editor).

## Casa do zero (rodada 7) — decisão do Engenheiro
Pedido do Kauan: "Porque os cômodos tem uma lâmpada própria? Quero as coisas literalmente do zero". Ajuste dele:
"deixa uma iluminação ambiente, suficiente para trabalhar".

- **A casa vem só com obra civil**: paredes, laje, piso, portas, janelas, louças e móveis. Elétrica: **nada** — sem
  quadro, sem caixas, sem lâmpadas, sem eletrodutos. `prepararFaseLivre(fase, regras)` tira `geometria.quadro` (guarda
  a sugestão da planta em `geometria.quadroSugerido`) e cria `geometria.padrao`.
- **Padrão de entrada** (a única coisa da concessionária): caixa de medição com medidor e **disjuntor do padrão**
  (`regras.livre.padrao.disjuntorA`, sempre ligado de fábrica; a Mão na caixa liga/desliga/rearma) na fachada, com o
  eletroduto que atravessa a parede e a **haste de terra** no chão. Posição (`padraoDaFase`): onde a planta tinha o
  quadro (banheiro: fundo do corredor; casa do editor: o "Quadro" que o jogador desenhou vira a **posição sugerida do
  padrão**), se essa parede for externa; senão, a parede externa ao lado da porta de entrada (`afastamentoPortaCm`).
  A entrada do cabo fica na face interna, a `alturaEntradaCm` (nó **PD** do conduíte, lugar `'padrao'` do fio).
- **O jogador instala tudo pelo Material**:
  - **Quadro** QDC de embutir **12** ou **24 módulos** (`regras.livre.quadros`, com preço; barramentos de neutro e
    terra inclusos, 8 furos cada). Vai inteiro numa parede (`validarQuadro`: cabe na parede, um por casa, longe das
    caixas e da entrada do padrão). Fica em `estado.livre.quadro`; `faseDoLivre(fase, estado)` devolve a fase com o
    quadro no formato de `geometria.quadro` (o 3D, o close e o traçado leem esse formato). Remover tira o quadro com
    os componentes, os conduítes que chegam nele e os fios.
  - **Geral** = o **disjuntor 2P mais à esquerda** do trilho, que o jogador põe e liga. Não existe geral automático.
  - **Cabo de entrada**: conduíte do PD até o quadro e fios do `'padrao'` ao `'quadro'` (do padrão o fio só vai ao
    quadro). No padrão a ponta liga sozinha pela cor (azul-claro = neutro, verde-amarelo = haste de terra, o resto =
    fase); no quadro o jogador liga no close (normalmente fase e neutro nas entradas do geral, terra na barra de terra).
    **Sem cabo de entrada, nada energiza.**
  - **Pente** (decisão: automático, não é peça): sai da **saída do geral** e encaixa nas entradas dos componentes
    **encostados** à direita dele; um módulo vago interrompe o pente. O polo 2 da saída do geral vai ao barramento de
    neutro (como fazia o geral automático). O DR alimenta os encostados à direita dele até o próximo DR. Sem geral, não
    há pente: cada componente só recebe o que o jogador ligar na entrada dele. O barramento de terra **não** vem ligado:
    só pelo fio verde-amarelo da haste.
- **Iluminação**: no Livre não há lâmpada de obra (pareciam lâmpadas instaladas). Só **luz ambiente uniforme**
  (hemisférica, `AMBIENTE_LIVRE` em `src/cena/index.js`, sem luz por cômodo), clara o bastante para ver parede, caixas,
  fios e cores em qualquer cômodo, com ou sem janela. A lâmpada que o jogador instala e acende usa uma das
  `qualidade.luzesCasa` luzes de verdade (as acesas mais perto da câmera; baixa = 2), **quente e mais forte** que o
  ambiente. **Lanterna** (extra, barata): tecla **L** ou ☰ → Lanterna; SpotLight sem sombra que segue a câmera.
  Luzes de verdade no Livre: `luzesCasa` + lanterna + clarão da faísca (antes: lâmpadas de obra + 2 + clarão).
  A Obra guiada não mudou (continua com as lâmpadas de obra).
- **Save v2** (`VERSAO_LIVRE = 2`): o save v1 (quadro e geral automáticos) é **descartado** — `carregarLivre` devolve
  `{ reiniciado: true }`, o save é apagado e o jogo avisa "A casa foi reiniciada do zero". Migrar exigiria inventar
  onde ficam o quadro, o geral e um cabo de entrada que o jogador não fez.
- **Inspeção** (F) também avisa: falta o quadro, falta o cabo de entrada, sem terra da haste, sem geral 2P.
- **Obra na fase da elétrica** (pedido do Kauan: "tira os móveis dos cômodos, deixe só o que uma obra teria
  mesmo"): a casa do editor (Livre **e** Obra guiada) não monta mais móveis, louças nem ducha no 3D (`construir.js`,
  `objetosDeObra`; a planta do editor continua mobiliada, e `fase.mobiliada = true` volta a montar). Ficam o ralo do
  box (marca hidráulica) e no máximo 3 itens de obra nos cantos dos maiores cômodos — escada de abrir, sacos de
  cimento e balde —, sem colisão (não trancam porta) e fora da mira (o raycast ignora o grupo `moveis`). No banheiro
  pronto do Livre saem o lavatório e o vaso (`prepararFaseLivre` zera `bancada`/`vaso`: nem 3D nem colisão); ficam
  porta, ralo, sacos e balde. A Obra guiada do banheiro mantém as louças (o fluxo e os testes dela usam a bancada e o
  vaso).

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
    fios: [{ id: 'F1', secaoMm2, cor, de: 'quadro' | 'padrao' | 'cx-<pontoId>', ate: 'cx-<pontoId>', eletrodutos: ['E1', ...] }],
    quadro: null | { modulos, larguraCm, alturaCm, profundidadeCm, comodo, posicao, normal },   // rodada 7
    energia: { padrao, componentes: { Q1: 'ligado'|'desligado'|'desarmado' }, interruptores: { pontoId: true|false|1|2 },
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
- `colocarComponente(estado, componente)`: no primeiro espaço livre do trilho do quadro do jogador (12 ou 24 módulos); sem quadro, erro.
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

`redeDoLivre(estado, fase, regras)` (em `livre.js`) monta a rede do sandbox: concessionária (220 V F-N e terra) →
disjuntor do padrão → fios do cabo de entrada (pela cor) → o que o jogador ligou no quadro → pente da saída do geral do
jogador (rodada 7: ver "Casa do zero") → bornes dos componentes → fios (ponta ligada e descascada; sem descascar não faz contato) → bornes dos módulos. Interruptor simples L–R;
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

## Emendas (rodada 12)
Pedido do Kauan: "e quando eu quiser derivar um fio?". Antes só dava para derivar pelo borne de módulo (até 2 fios por
borne); caixa sem módulo (octogonal, 4×4 vazia, passagem) não tinha como emendar. Regras: `VALIDACAO.md` itens 110–117.

- **Modelo** (`montagem.js`): `montagem.caixas[cx].emendas = [{ id: 'EM1', tipo: 'conector', vias } | { id, tipo: 'torcida',
  torcaoS, fitaS }]`. Cada via é um borne `em:<cx>:<emenda>:<n>` (1 fio por via; `ligar` numa via ocupada vai para a
  próxima livre; todas ocupadas recusa). `colocarEmenda`, `removerEmenda`, `torcerEmenda`, `passarFita`,
  `bornesDasEmendas`, `bornesDoLugar`, `ocupacaoCaixa`. `apertar(via)` = fechar a alavanca. Trocar o módulo não mexe nas
  emendas. `bornesDaCaixa` continua só com os bornes do módulo (a `verificarMontagem` da Obra guiada não muda).
- **Rede** (`livre.js`): as vias da emenda ligam num nó `EM:<cx>:<emenda>` (torcida: só depois de torcer). Avisos ao vivo:
  alavanca aberta / pouco cobre (mau contato), torcida sem fita com tensão (choque), torção curta (mau contato).
- **Inspeção**: caixa cheia, alavanca aberta, decape no conector, torcida sem torcer / sem fita / torção curta.
- **Close** (qualquer caixa, com ou sem módulo, enquanto aberta): a barra de baixo tem Conector 2/3/5 vias e "Emenda
  torcida + fita". Descasca (~11 mm), arrasta (ou toca) a ponta até uma via, **toca na alavanca laranja** (clique).
  Torcida: leva 2–3 pontas, **segura a Mão na emenda** (torcer) e segura de novo (fita). "Tirar emenda" tira a última;
  Ctrl+Z desfaz como o resto do close.
- **Material**: item da categoria Emendas + clique numa caixa = solta a emenda nela e abre o close.
- **3D**: conector com corpo translúcido e alavancas laranja (fechada deitada, aberta levantada); torcida com cobre e
  fita preta que cresce com o tempo segurado. Só caixas (geometria simples, igual em todos os perfis).
- **Save v4** (`VERSAO_LIVRE = 4`): v3 migra (caixas sem emenda). Etiqueta da emenda: `estado.etiquetas['em:<cx>/<id>']`.
- **Limitações**: só no Livre (a Obra guiada não tem emendas); emenda torcida até 3 pontas; a posição da emenda na caixa
  é automática (lado a lado); "Tirar emenda" tira sempre a última.


## Rabicho e remover fio (rodada 13)
Pergunta do Kauan: "consigo derivar um pedaço pequeno de fio? Do conector de 5 vias na octogonal para a luz que está na
caixa". Antes não dava: `passarFio` só liga caixas diferentes por eletroduto. Regras: `VALIDACAO.md` itens 118–119.

- **Modelo** (`livre.js`): `criarRabicho(estado, fase, regras, { secaoMm2, cor }, onde, comprimentoCm)` cria o fio
  `{ id: 'F7', de: cx, ate: cx, eletrodutos: [], rabicho: true, comprimentoCm }` (caixa ou quadro). Comprimento de
  `regras.livre.rabicho.comprimentoMinCm` a `comprimentoMaxCm` (10–30 cm, padrão 20). As pontas são `F7@cx-p3#1` e
  `F7@cx-p3#2` (`ondeDoFio` ignora o `#n`): descascar, ligar (via de conector, borne de módulo ou do bocal), torcer e
  apertar valem como em qualquer ponta.
- **Rede**: entra como condutor normal entre as duas pontas (corrente, bitola e aquecimento valem; o aviso diz
  "Rabicho F7 ..."). **Custo**: comprimento × `precos.fioPorM` (o mesmo do fio). **Caixa cheia**: 2 pontas por rabicho.
- **Luz na octogonal**: o bocal já tem bornes próprios (F = carga, N), que aceitam qualquer ponta da caixa. Caso típico
  coberto por teste e E2E: fase do quadro → conector 5 vias → fio ao interruptor; retorno → conector 2 vias → rabicho →
  bocal F; neutro → conector 3 vias → rabicho → bocal N. A lâmpada acende.
- **Close** (Livre, módulo não parafusado / tampa aberta): botões **"Rabicho 1,5 preto"** (bitola e cor do fio
  escolhido na barra; sem fio na barra, 1,5 mm² preto), **"20 cm"** (troca o comprimento de 5 em 5 cm) e **"Tirar
  rabicho"** (o último). Ctrl+Z desfaz (o desfazer do close agora guarda também os fios).
- **Mira / dica**: "Rabicho 1,5 mm² preto · 20 cm" (com etiqueta: "· FAS"). Etiqueta = a do fio (`fio:F7`).
- **Remover fio** (pedido do Kauan: "como apago um fio que já passei?"): ferramenta **Remover** mirando uma ponta de fio
  (quadro ou caixa) tira o fio inteiro — as duas pontas, as ligações e a etiqueta — e libera o eletroduto. Dica:
  "Remover: Fio 2,5 mm² preto · FAS". No close, com a **Mão** e uma ponta selecionada, o botão **"Tirar fio"** faz o
  mesmo (vale para rabicho). Ctrl+Z desfaz.
- **Save v5** (`VERSAO_LIVRE = 5`): v4 migra igual (não tinha rabicho). Rabicho com `de ≠ ate` no save = save inválido.
- **Limitações**: o rabicho não tem desenho próprio entre as pontas (são duas pontas soltas na caixa, como as outras);
  "Tirar rabicho" tira sempre o último; só no Livre.

## Medição (rodada 15)
Pedido do Kauan: "multímetro pode colocar" — o jogador descobre por que algo não acende **medindo**, não por tentativa
e erro. Regras: `VALIDACAO.md` itens 120–125; números em `regras.livre.medicao`.

- **Modelo puro** (`src/jogo/medicao.js`), sobre o que `resolverLivre` devolve (`{ rede, opcoes, nos, condutores, chaves }`):
  `medirTensao(med, a, b)` → `{ volts | null, flutuante, texto }`; `medirContinuidade(med, a, b)` → `{ energizado, aviso }`
  ou `{ ohms, continuidade, texto: '0,0 Ω' | '484 Ω' | 'OL' }` (resolve de novo **sem as fontes**: `fixos = { a: 1, b: 0 }`,
  sem proteções, chaves como estão, cargas V²/P); `medirCorrente(med, fioId)`; `testarTomada(med, pontoId)` →
  `{ leds: [F–N, F–T, N–T], padrao, id, texto }` (`LEGENDA_TESTADOR`); `detectar(med, alvo)` (alvo = nó, fio, caixa ou
  'quadro'); `noDaPonta(estado, pontaId)` (borne onde a ponta está ligada e descascada, senão `ponta:<id>`).
- **Rede** (`redeDoLivre`): todo fio entra como condutor; ponta solta (ou sem descascar) vira o nó `ponta:<pontaId>` (antes
  o fio com uma ponta solta ficava fora da rede). Não muda nenhuma carga nem desarme: só deixa medir a ponta solta.
  `resolverLivre` devolve também as `opcoes`.
- **UI** (`src/ui/medicaoUi.js`): visor LCD pequeno no canto direito (mundo e close), com o seletor **V~ · Ω · A**
  (botões ou tecla **R**); some ao trocar de ferramenta. Detector: um LED; testador: os 3 LEDs e a legenda.
- **Mundo** (`interacaoLivre`): testador mirando uma tomada (ao vivo; clique repete em texto); detector ao vivo no que está
  na mira, com bip a cada ~0,65 s enquanto acusa; alicate (modo A) no fio mirado. Multímetro V~/Ω e detector: clique numa
  caixa ou no quadro abre o close já com a ferramenta.
- **Close** (`montagemClose`): com multímetro/detector o toque curto **encosta a ponta de prova** (não pega fio; arrastar
  orbita). 1º toque = ponta **vermelha (+)**, 2º = **preta (COM)**, 3º recomeça. Marcadores vermelho/preto no ponto (2D,
  sobre a peça); bornes do quadro (furos das barras) ficam marcados enquanto mede. A leitura recalcula a cada quadro
  (ligar o disjuntor muda o visor). Bip de continuidade e do detector: `som.tocar('bip' | 'bipDetector')` (WebAudio).
  Trocar o modo tira as pontas. Escolher Mão/Desencapador/Chave/Etiqueta guarda o multímetro.
- **Dev**: `sim.medicao.texto()`, `.visivel()`, `.modo(m)`, `.mundo()`; `sim.montagemClose.medirEm(alvoId)`, `.leitura()`.
- **Limitações**: só no Livre (a Obra guiada não tem as ferramentas); pontas de prova sem modelo 3D (marcadores 2D no
  close); sem 127 V (a casa é 220 V F–N); neutro e terra não se ligam no padrão, então N–T desligado lê OL; o testador
  não carrega a rede (é ideal); sem modo realista separado (o susto da continuidade energizada é sempre leve).

