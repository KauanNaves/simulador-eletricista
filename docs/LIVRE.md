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
  - **Quadro** QDC de embutir **12** ou **24 módulos** (`regras.livre.quadros`, com preço; **rodada 16: vem vazio**, só
    trilho e tampa — barramentos e pente à parte, ver "Quadro 100% manual"). Vai inteiro numa parede (`validarQuadro`: cabe na parede, um por casa, longe das
    caixas e da entrada do padrão). Fica em `estado.livre.quadro`; `faseDoLivre(fase, estado)` devolve a fase com o
    quadro no formato de `geometria.quadro` (o 3D, o close e o traçado leem esse formato). Remover tira o quadro com
    os componentes, os conduítes que chegam nele e os fios.
  - **Geral** = o **disjuntor 2P mais à esquerda** do trilho, que o jogador põe e liga. Não existe geral automático.
  - **Cabo de entrada**: conduíte do PD até o quadro e fios do `'padrao'` ao `'quadro'` (do padrão o fio só vai ao
    quadro). No padrão a ponta liga sozinha pela cor (azul-claro = neutro, verde-amarelo = haste de terra, o resto =
    fase); no quadro o jogador liga no close (normalmente fase e neutro nas entradas do geral, terra na barra de terra).
    **Sem cabo de entrada, nada energiza.**
  - **Pente** (rodada 7 a 15; **rodada 16: acabou**, agora é peça do jogador): saía da **saída do geral** e encaixa nas entradas dos componentes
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
  `moveisDaCasa`; a planta do editor continua mobiliada, e `fase.mobiliada = true` volta a montar). Fica só o ralo do
  box (marca hidráulica). Rodada 29: saíram também a escada, os sacos de cimento e o balde (na casa e no corredor do
  banheiro), porque a câmera do close para no objeto que estiver na frente da peça e o zoom ficava curto. No banheiro
  pronto do Livre saem o lavatório e o vaso (`prepararFaseLivre` zera `bancada`/`vaso`: nem 3D nem colisão); ficam
  porta e ralo. A Obra guiada do banheiro mantém as louças (o fluxo e os testes dela usam a bancada e o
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

Formato completo no topo do arquivo. Rodada 23: fio, contato e chave têm resistência (`ohm`; `ideal: true` só para
barramento, pente e conector), a carga aceita `fp`, `fatorPartida` e `tensaoNominalV: 'bivolt'` (potência constante).

Algoritmo: (1) junta os nós das peças ideais; (2) análise nodal com fasores (esparsa, sem pivô; nó sem caminho até um fixo =
`null`); (3) desarma **todo** disjuntor acima do magnético da curva dele (B/C), com o caminho do curto por busca em largura;
(4) DR: |soma das correntes dos polos| > sensibilidade → desarma; repete até estabilizar. A sobrecarga leva tempo e fica em
`termica.js` + `fisica.js` (`avancarFisica`): ver `docs/FISICA.md`. `aquecendo` = corrente acima de Iz agora.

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
  `{ leds: [F–N, F–T, N–T], padrao, id, texto }` (`LEGENDA_TESTADOR`; 220 V em F1 + F2 = `correta-ff`, use `tomadaCorreta(t)`); `detectar(med, alvo)` (alvo = nó, fio, caixa ou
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



## Quadro 100% manual (rodada 16)
Pedido do Kauan: "Eu quero fazer TODAS as ligações no quadro, não quero que nada no quadro seja automático. E também quero
poder colocar barramentos, usar os rabichos e tudo." Regras: `VALIDACAO.md` itens 126–128. Só no Livre.

- **Deixou de ser automático**: o pente do geral aos encostados; o polo 2 do geral na barra de neutro; o DR alimentando os
  encostados à direita; e, no padrão, as pontas ligando pela cor. A barra de terra já não vinha ligada. Tudo o que energiza
  sai de fios, rabichos, barramentos e pentes que o jogador pôs e ligou (`redeDoLivre` não tem mais nenhuma ponte
  "automática", só as das próprias peças).
- **Modelo** (`montagem.quadro` no Livre): `barramentos: [{ id: 'B1', tipo: 'neutro'|'terra', furos: 8|12, pos: { x, y } }]`
  (mm no referencial do trilho, `pos` = centro da fileira de furos; bornes `barra-<tipo>-<id>:<n>`, que continuam com o
  prefixo `barra-neutro` / `barra-terra` = a cor) e `pentes: [{ id: 'P1', fases: 1|2, polos: 2..12, posicao }]`
  (`pinosDoPente`: um pino por módulo DIN coberto, no borne de entrada do componente daquele módulo; bifásico alterna as
  barras 0/1). Funções em `livre.js`: `colocarBarramento`, `validarBarramento`, `removerBarramento`, `fundoDoQuadroMm`,
  `colocarPente`, `removerPente`; `montagem.js`: `bornesDoBarramento`, `bornesSobPente`, `capacidadeDoBorne` (o pino
  ocupa um lugar: com pente o borne aceita só mais 1 fio).
- **Padrão de entrada** = lugar `'padrao'` com 3 bornes fixos (`BORNES_PADRAO`): `mod:padrao:F` (saída do disjuntor do
  padrão), `mod:padrao:N` (neutro da concessionária) e `mod:padrao:PE` (haste). As pontas `F1@padrao` aparecem em
  `fiosDaObra`; `ligar`, `decapar` e `apertar` valem iguais. 3D: estação do close na frente da caixa de medição
  (`bornesPadrao()` em `pecas.js`); E (ou a Mão na entrada/haste) abre; a Mão na caixa continua ligando/desligando.
- **Rede e inspeção**: `conexoesLivre(estado, fase, regras, { chavesFechadas })` (união dos nós de resistência zero) dá o
  DR de cada disjuntor (`drsDosComponentes`: o DR cuja saída chega na entrada dele, por rabicho/pente) e diz se barramento
  e pente têm alimentação. `circuitosLivres` não conta rabicho como circuito. Inspeção nova (`quadroManual` em
  `inspecaoLivre.js`): borne sem aperto (quadro e padrão), > 2 condutores num borne (pino do pente conta), geral sem
  neutro na entrada ou nada saindo do polo 2, barramento sem alimentação, pente sem alimentação / sem disjuntor embaixo,
  neutro de circuito com DR que não volta pelo DR, ponta solta no padrão, neutro na barra verde / terra na azul.
- **Close do quadro** (Livre): o inventário ganhou **Barramento** (neutro/terra, 8/12 furos: toque no item arma, a prévia
  fantasma segue o mouse no fundo — amarela onde cabe, vermelha onde não —, toque prende) e **Pente** (monofásico ou
  bifásico, − / + corta de 2 a 12 polos; arrasta ou toca no trilho, prévia em cima das entradas). Botões **Tirar
  barramento** / **Tirar pente** (o último; Ctrl+Z desfaz). **Rabicho** (rodada 13) liga saída do geral → entrada (ou
  pente), saída do DR → entradas dos circuitos, polo N do DR → uma barra de neutro só dele etc. Borne cheio avisa
  ("Esse borne já tem 2 fios" / "já tem o pente e 1 fio"). Material → Quadro e proteção também vende barramento e pente:
  clique no quadro abre o close com a peça na mão.
- **Como ligar o quadro à mão** (o que o E2E faz): 1) barramento de neutro e de terra no fundo; 2) geral 2P e disjuntores
  no trilho; 3) pente por cima das entradas dos disjuntores; 4) rabicho preto da saída 1 do geral a um borne do pente;
  5) rabicho azul da saída 2 do geral à barra de neutro; 6) cabo de entrada: fase e neutro nas entradas do geral, terra na
  barra de terra; 7) close do padrão: fase no F, neutro no N, terra na haste; 8) circuitos: fase na saída de cada
  disjuntor, neutro na barra azul, terra na verde. Com DR: rabichos geral → entrada 1/2 do DR, saída 1 do DR → pente dos
  disjuntores dele, saída 2 do DR → uma barra de neutro só dele (os neutros desses circuitos vão nela).
- **Save v6** (`VERSAO_LIVRE = 6`, `migrarQuadroManual`): v5 → barras inclusas viram B1 (neutro) e B2 (terra) no mesmo
  lugar, cada ponta do padrão vai no borne da cor dela, geral ganha o rabicho azul para a barra; pente automático só de
  1P/DPS vira pente monofásico + rabicho preto. DR, DDR ou 2P no pente automático (ou borne cheio): não dá para converter
  — a casa abre com o **quadro desligado** e o aviso "O quadro agora é todo manual: refaça as ligações".
- **Simplificação**: **sem ponteira (terminal tubular)** — o fio do jogo é sólido (rígido), que vai direto no borne; o
  contato não piora sem ela.
- **Limitações**: posição do barramento em passos de 5 mm e só no plano do fundo; pente e barramento saem pelo botão (o último), não pela Remover da mira.

## Arsenal (rodada 16)
"Também verifique se tem algum componente faltando no arsenal." Regras: `VALIDACAO.md` itens 129–133; preços em
`regras.livre.precos.modulos` / `.lampadas`, aparelhos em `regras.livre.aparelhos`.

- **Interruptor intermediário** (`interruptor-intermediario`): bornes A1/A2 e B1/B2, posição 1 reta e 2 cruzada (duas
  chaves na rede). Paralelo → intermediário → paralelo = 3 pontos (teste puro com os três trocando a lâmpada).
- **Módulos combinados num 4×2** (módulos prontos de 2 posições, escolhidos no Material ou no close da caixa sem módulo):
  `tomada-dupla` (F1/N1/PE1 e F2/N2/PE2), `interruptor-tomada` (L/R + F/N/PE), `interruptor-duplo` (L1/R1, L2/R2; posição
  = bits 1 e 2) e `cego` (espelho cego, ponto vira "caixa"). 3D: módulos existentes empilhados (`combinado` em
  `montagem3d.js`).
- **Campainha**: `pulsador` (fecha L–R só enquanto apertado; a Mão aperta e solta sozinho em 1,2 s,
  `pressionarPulsador`) e `campainha` (cigarra, carga de 8 W F–N; `energiaLivre().campainhas` e `som.tocar('campainha')`
  quando passa a ter tensão).
- **Lâmpadas com potência**: `modulo.potenciaW` (+ `lampada: 'led'|'incandescente'`) nos pontos LED 9/12/15 W,
  incandescente 60 W e plafon LED 18 W. Sem potência (saves antigos) = **LED 9 W** (rodada 25): incandescente só em 127 V ou 220 V.
- **Aparelhos** (trocado pelo menu na rodada 23): a Mão na tomada passa por geladeira 150 W, TV 100 W, ferro 1000 W, micro-ondas 1200 W e ar-condicionado
  1000 W e volta a "sem aparelho" (`alternarAparelho(estado, id, regras)`, `aparelhoDaTomada`). `true` dos saves antigos
  = genérico de 600 VA. Ar-condicionado em tomada 10 A / circuito compartilhado: Inspeção.
- **Limitações**: a composição livre por posição (3 no 4×2, 6 no 4×4) ficou nos combos prontos (lista bem maior na rodada
  27, abaixo); a cigarra e o pulsador usam o desenho do interruptor no close.

## Conjuntos de teclas e tomadas (rodada 27)
"Está faltando algumas tomadas e interruptores, tipo interruptor three-way + tomada 10 A" e "pode adicionar todos os
possíveis". Tudo em `src/jogo/conjuntos.js` (puro); regras: `VALIDACAO.md` itens 235–241; testes: `testes/conjuntos.test.js`.

- **Receita**: cada conjunto é uma lista de peças de cima para baixo (`S` simples, `P` paralelo, `I` intermediário, `B`
  bipolar, `Q` bipolar paralelo, `T10`/`T20` tomada). Dela saem bornes, 3D, ícone, preço, contatos da rede e o que está na
  mira. **Para criar outro conjunto: 1 linha em `RECEITAS`** (o teste confere bornes, sobreposição, menu e preço).
- **O que entrou (37)**: tomada dupla 20 A e mista, tripla 10/20 A; interruptores duplos e triplos misturando simples,
  paralelo e intermediário; bipolar e bipolar paralelo; interruptor (simples, paralelo, intermediário, 2 teclas) + tomada
  10 ou 20 A, e 1 tecla + 2 tomadas; em caixa 4×4: 4 tomadas, 2 teclas + 2 tomadas, 4 e 6 teclas.
- **Bornes**: uma tecla só = nomes do módulo avulso (`L/R`, `C/R1/R2`, `A1/A2/B1/B2`); várias = número da tecla (`L1/R1`,
  `C2/R2a/R2b`, `A1a/A1b/B1a/B1b`). Tomadas: `F/N/PE` ou `F1/N1/PE1`... Os módulos de antes não mudaram de nome (saves valem).
- **Posição das teclas** (`energia.interruptores`): uma tecla = `true/false` ou `1/2`; várias = bits (bit 1 = tecla 1).
  `alternarInterruptorLivre(estado, pontoId, tecla)`. A Mão aciona **a tecla da mira** (`parteMirada`) e abre o menu da
  tomada da mira; o testador mede a tomada da mira.
- **Circuitos na mesma caixa** (`circuitosLivres`): em caixa com conjunto, cada peça e cada emenda é uma passagem
  separada. Luz (1,5 mm²) e tomada (2,5 mm²) de disjuntores diferentes no mesmo espelho não se misturam;
  `circuito.tomadas[pontoId]` = tomadas daquele circuito. Tomada em conjunto com interruptor conta no mínimo de tomadas do
  cômodo e pede fio de tomada.
- **Menu**: Material → Pontos em grupos; no close, a lista de módulos da caixa vem em abas (`CATEGORIAS_CAIXA`).
- **3D**: `conjunto3d` em `montagem3d.js`; tomada compacta de 1 posição (`moduloTomada({ posicoes: 1 })`) quando há mais de
  duas peças; tampinhas cegas nas posições vazias (antes dava para ver a caixa pelos buracos do espelho).

### Itens que ainda faltam (não deu nesta rodada)
- Sensor de presença e dimmer (opcional da rodada 16).
- Montador livre de módulos por posição (os conjuntos prontos da rodada 27 cobrem os usuais) e tomada com USB.
- BEP / caixa de equipotencialização (barramento de equipotencialização principal).
- Cabo PP (multipolar) e cabo flexível com **ponteira / terminal tubular**.
- Eletroduto rígido e condulete aparente (instalação de sobrepor).
- Passa-fio (guia) e escada (para a laje).
- DPS ligado entre fase e terra com o seu próprio barramento; disjuntor 3P / sistema trifásico.
- Interfone; tomada de TV/rede (só fiação de força hoje). (127/220 V: feito na rodada 17.)

## Instalação 127/220 V (rodada 17)
Pedido do Kauan: "podia colocar instalação 127V, pq é o padrão geralmente" (MG/Cemig: F–N 127 V, F–F 220 V).

- **Fornecimento** (`estado.livre.fornecimento`): `'bi127'` = 127/220 V bifásico (F1 + F2 + N + terra) ou `'mono220'` =
  220 V monofásico (o de antes; sem o campo = mono, para saves e testes antigos). A casa nova abre a tela **Tipo de
  fornecimento** (127/220 V recomendado, `regras.livre.fornecimento.padrao`); o menu ☰ troca (`definirFornecimento`:
  reinicia a energia e tira as pontas de bornes do padrão que deixaram de existir). Trifásico: ainda não.
- **Padrão bifásico**: bornes `F` (rótulo F1), `F2`, `N`, `PE`; o disjuntor do padrão é 2P (`PADRAO:1` + `PADRAO:2`).
  `fasesDoPadrao(estado)` (montagem.js) e `bornesPadrao({ fases })` (3D).
- **Rede com fasores** (`rede.js` + `complexo.js`): fixos podem ser `{ re, im }` (`REDE:F2 = polar(127, −120)`). A matriz
  nodal continua real (cargas resistivas) e só as tensões/correntes são complexas. Curto, desarme, DR (soma fasorial) e
  aquecimento usam o módulo; `res.nos` = módulo, `res.fasores` = `{ re, im }` (o multímetro e o testador usam a diferença
  fasorial: `diferencaV`). Curto F1–F2: `entre: 'fases'`.
- **Cargas com tensão** (`tensaoNominalV`: 127 | 220 | `'bivolt'`): bivolt pega a nominal mais perto da tensão que chega.
  Saída por carga: `nominalV`, `potenciaW` (G·V²), `brilho` ((V/Vn)², até 1), `sobretensao` (> 1,25 × Vn: queima) e
  `fraca` (< 85 %). `energizar` grava `energia.queimados[pontoId]` (sai da rede; `ultimo.motivo = 'queima'`); trocar o
  aparelho (`alternarAparelho`) tira o queimado. `energiaLivre`: `luzesFracas`, `brilhos`, `tomadas[id].marcacaoV`
  (127/220 pelo que os bornes alcançam com tudo fechado), `fraco`, `queimado`, `chuveiros[id].morno/queimado/tensaoV`.
- **Catálogo**: Chuveiro 220 V (5500 W, o de antes) e Chuveiro 127 V (5400 W); lâmpada incandescente 100 W 127 V e 220 V
  (as outras são bivolt); aparelhos com a tensão no nome ("Micro-ondas 127 V", "TV bivolt", "Ar-condicionado 220 V"; na
  casa 220 V mono os de 127 V viram 220 V). O orçamento não muda.
- **Circuitos** (`circuitosLivres`): `fases` (de onde vem cada entrada), `pontosFF` (carga entre duas fases) e `tensaoV`.
  **Inspeção**: 220 V F–F protegido só numa fase (pede 2P), neutro levado ao chuveiro 220 V (não precisa), chuveiro 220 V
  em F + N (morno), chuveiro 127 V entre fases (queima), desequilíbrio F1 × F2 > 30 % (boa prática); no bifásico o geral
  2P pede a F2 no polo 2 (o neutro vai direto para a barra).
- **Save v7**: v6 migra com `fornecimento: 'mono220'` (nada mais muda).
- **Limitações**: sem trifásico (3P, DR tetrapolar, pente trifásico); a tomada mostra a marcação na mira (não tem
  etiqueta 3D); o chuveiro morno não muda o desenho da água; o "N/F" do conector do chuveiro recebe a F2 no 220 V.

## Organizar o quadro, rabicho com bitola e cor e celular mais limpo (rodada 19)
Pedido do Kauan: "Quero que coloque a opção de organizar o quadro melhor, escolher a cor do rabicho e também a bitola,
tentar deixar a tela mais limpa e jogável no mobile." Regras: `VALIDACAO.md` itens 148–153; números em
`regras.livre.precos.canaleta` / `.tampaCega` e `regras.livre.organizar` (lupa, zoom no borne, toque duplo, bitolas).

- **Mover sem perder os fios** (`montagem.js`): `moverComponente(estado, id, posicao)` muda o disjuntor/DR/DDR/DPS (ou a
  tampa cega) de lugar **mantendo o id**: as ligações (`dj:<id>:...`), a etiqueta e o liga/desliga acompanham o borne.
  Antes, mover = tirar + encaixar (id novo, fios soltos). `livre.js`: `moverBarramento(estado, id, pos)` (valida como o
  colocar, ignorando ele mesmo; os furos levam os fios) e `moverPente(estado, id, posicao)` (desencaixa e reencaixa).
  O pente **não anda** com o disjuntor (é preso nos bornes): `pentesSemEncaixe(antes, depois)` diz o polo que ficou sem
  disjuntor embaixo e o close avisa ("Pente P1: o polo 1 ficou sem disjuntor embaixo").
- **Organizar trilho** (`organizarTrilho`): junta tudo à esquerda, na mesma ordem, sem buracos (componentes e tampas
  cegas); ids, fios e etiquetas ficam; cada pente anda junto com a primeira peça que está embaixo dele (sem peça embaixo,
  fica). Botão **Organizar trilho** no close só aparece com buraco no trilho (`trilhoComBuraco`).
- **Tampa cega** (reserva de 1 módulo): `quadro.cegas = [{ id: 'T1', posicao }]`, `colocarCega`, `removerCega`; ocupa o
  trilho (o disjuntor não entra), não tem bornes nem entra na rede. Inventário do close **Organizar** (arrasta ou toca no
  trilho; solta fora do trilho = tira) e Material → Quadro e proteção → Organização do quadro.
- **Canaleta para quadro** (peça opcional): `quadro.canaleta` (`colocarCanaleta`, `removerCanaleta`). 3D: calha em U com
  dentes em cima e embaixo do trilho e na lateral direita até a entrada. **Pentear fios** (`quadro.penteado`,
  `pentearFios`): cada fio ligado sai **reto** do borne até a canaleta de cima (entradas, barras de cima) ou de baixo
  (saídas, barras de baixo), corre por ela e sobe pela lateral até o eletroduto, com as quinas arredondadas
  (`caminhoComQuinas`); o chicote fica em pistas paralelas, agrupado pela etiqueta do fio (sem etiqueta: pela peça do
  borne), com abraçadeiras de nylon. "Soltar fios" volta ao desenho livre. Pontas soltas não mudam.
- **Inspeção**: fio fora da canaleta **não é erro**: só a dica de acabamento "organize os fios" (sem canaleta e sem
  pentear), "Pentear fios" (canaleta sem pentear) ou "uma canaleta protege o chicote" (penteado sem canaleta). Nada trava.
- **Arrastar no close**: com a Mão, disjuntor, tampa cega, **barramento** (prévia amarela/vermelha no fundo) e **pente**
  (prévia nas entradas) se arrastam; a prévia do trilho ganha um **destaque verde** no lugar onde encaixa
  (`m3d.destaqueTrilho`).
- **Rabicho com bitola e cor**: o botão **Rabicho…** abre o seletor (bitola 1,5 / 2,5 / 4 / 6 / 10, amostras das cores do
  jogo, comprimento 10–30 cm de 5 em 5, preço) e **Criar**. Sugestão (`sugestaoRabicho`): com uma ponta na mão, a mesma
  bitola e cor do fio de onde a derivação sai; senão a última escolha (guardada no aparelho, `localStorage`); senão o fio
  da barra; senão 1,5 mm² preto. O fio da barra deixou de mandar. A rede usa a bitola escolhida (aquecimento do rabicho).
- **Celular (mundo)**: a barra de ferramentas fica **recolhida atrás do item atual** (o botão Material/Barra, com ▴):
  tocar abre a barra (5 visíveis, rola, com o Material no começo); escolher recolhe. Fixos: joystick, Usar, o item atual
  e o ☰ (que tem Material, Inspeção, Lanterna, Planta, Caderno, Fornecimento e, agora, **Desfazer**). "Abrir" só aparece
  mirando uma caixa ou o quadro; Cancelar/Desfazer só enquanto traça o conduíte ou passa o fio.
- **Celular (close)**: ferramentas (Mão, Desencapador, Chave, Etiqueta e o **Medidor**, que alterna multímetro → detector
  → Mão) numa coluna fina à esquerda; embaixo só a ação principal (`acaoPrincipal`: o próximo passo, ou **Peças**) e
  **Mais** (folha com as categorias, as peças, todas as ações e o Desfazer). O Desfazer do topo aparece por ~4 s depois de
  cada ação. **Lupa**: arrastando uma ponta a até 60 px de um borne ou furo, um círculo ampliado (2,5×) aparece acima do
  dedo, com os bornes marcados e o encaixe em amarelo. Tocar num borne com a câmera longe aproxima um pouco; **toque
  duplo** aproxima no ponto (de novo: volta); pinça = zoom; dois dedos = arrastar. Rótulos de borne só para a ponta na mão
  e o borne mais perto.
- **Medição da poluição** (`sim.controlesVisiveis()`: botões e joystick visíveis, fora de rolagem): 844×390 e 740×360,
  mundo **14 → 4** (13 → 4 no 740), close do quadro **22 → 8** (21 → 8).
- **Save**: `quadro.cegas`, `quadro.canaleta` e `quadro.penteado` (opcionais; a versão do save continua 8).
- **Limitações**: a canaleta e o chicote são só visuais (a canaleta não tem tampa nem ocupação); as pistas não desviam
  das barras (o fio de um furo de barra de baixo faz uma volta para entrar por baixo); a lupa copia o quadro desenhado
  (sem quadro novo, fica a imagem anterior); a tampa cega não leva etiqueta; o pente não se corta ao mover; o arrasto do
  barramento/pente é só com a Mão.

## Casa pequena e zoom para mexer nos equipamentos (rodada 20)
Pedido do Kauan: "Coloca um modelo de casa pequena, e melhora o zoom para mexer nos equipamentos, especialmente no
mobile." Regras: `VALIDACAO.md` itens 154–159; números em `regras.livre.zoom`.

- **Casa pequena** (`modeloCasaPequena` em `src/jogo/planta/modelos.js`, formato do editor, 0 pendências): casa popular de
  8,00 × 6,50 m (52 m² construídos, 47,5 m² internos) com sala (+ hall) e cozinha pelo balcão de 110 cm e passagem livre,
  2 quartos, banheiro com box, área de serviço com porta para o quintal; o quadro da planta fica na fachada ao lado da
  porta (no Livre vira o padrão de entrada, `padraoDaFase` → `'quadro-da-planta'`). Id fixo `casa-pequena` (save do
  Livre `simulador-eletricista:livre:casa-casa-pequena`).
- **Tela inicial do Livre**: "Banheiro pronto · Casa pequena · Minhas casas". A Casa pequena entra no Livre como o
  banheiro (`main.js` → `abrirLivre(fase)`, `fase.js`/`modelos.js` sob demanda), sem móveis (`mobiliar: false`), do zero
  e com a tela de fornecimento (127/220 V). Com save: "Continuar na casa pequena".
- **Editor**: "Construir casa" → **Abrir modelo → Casa pequena** cria uma cópia em "Minhas casas" (`copiaCasaPequena`,
  id novo; o modelo não muda).
- **Zoom do close** (`src/cena/zoomLogica.js`, puro; `close.js`): pinça no ponto entre os dedos e roda no cursor
  (`zoomAncorado`: só a diferença de distância entra, o ponto do plano fica parado); limites (`limitesZoom`) a partir da
  **peça sob o centro da tela** (um raio de fora para dentro a cada 80 ms, só quando o pan/órbita mudou; pode ficar atrás
  do plano do alvo, no fundo do quadro) — o zoom e o pan contam dessa distância (`efetiva`); a câmera olha sempre ao
  longo de −normal, então pode entrar na caixa do quadro sem virar. Foco no item (`close.focar(x, y, { tipo })`, animado,
  `precisaFocar`), `close.verTudo()`, `close.passoZoom(f)`, inércia do pan (`passoInercia`). A UI (`closeUi.js`) tem
  `.cl-zoom` (+, −, Ver tudo: canto direito no PC, primeira linha do "Mais" no celular) e `.cl-seta` (seta na borda;
  `bornePrevisto` + `setaNaBorda`). Teclas no close: 0, + e −.
- **Mira no mundo** (`cena.mirar3d(ativo, { fator, s })`, `src/cena/index.js`): FOV × `miraFator`; volta a 1 antes de
  entrar no close (o enquadramento usa o FOV). Celular: segurar o Usar (`toque.js`, `atrasoMiraMs`); PC: Z segurado
  (`interacaoLivre.js`; o botão direito remove). Só no Livre.
- **E2E**: `livre.e2e.mjs` roda depois do roteiro (pc e toque) `casaPequenaEZoom` (`SO_R20=1` só ela).
- **Limitações**: a casa pequena é um modelo só (sem variações nem varanda); a área de serviço fica dentro da casa
  (sem tanque nem cobertura de quintal); no celular +/− e Ver tudo ficam no "Mais" (o limite de 8 controles); a seta
  escolhe o borne pela cor e pela distância, não pelo circuito; o raio da superfície olha só o centro da tela (uma peça
  saliente na borda pode chegar perto da câmera); a mira não existe na Obra guiada.

## Emendas na bancada: puxar para fora da caixa (rodada 21)
Pedido do Kauan: "Muitas emendas de 5 ficam injogáveis em uma caixa octogonal, até no PC, como podemos melhorar?" Vários
conectores de 5 vias, com fios e rabichos, numa octogonal se amontoavam (vias e pontas sobrepostas). Decisão: como na
obra, **puxar as emendas para fora**, trabalhar com os fios esticados e empurrar de volta. Regras: `VALIDACAO.md` itens
160–164; números em `regras.livre.bancada`.

- **Modelo** (`montagem.js`): `puxarParaFora(estado, cx)` / `guardarNaCaixa(estado, cx)` gravam `caixas[cx].bancada`
  (true/false). Sem o campo = automático (`bancada.js` → `bancadaAtiva`: 2+ emendas ou mais de 6 pontas; módulo
  parafusado = dentro). Só visual: ligações, vias, alavancas e decape não mudam. `descreverCaixa` ganha `bancada` (só no
  Livre) e `bancadaEscolha`.
- **Layout** (`layoutBancada`, puro): conectores em grade (1 a n colunas, células e espaços iguais), pontas soltas em leque
  (`ordenarPontas`: grupo por etiqueta, senão cor; fileiras desencontradas) abaixo ou ao lado, módulo na mão à direita;
  escolhe o arranjo que deixa tudo maior na área útil da tela (sem as barras e a coluna de ferramentas). As pontas ligadas
  guardam o lugar (o leque não pula quando uma ponta entra na via).
- **3D** (`montagem3d.js`): na bancada o conector fica `escalaConector` vezes maior num plano a `planoCm` da parede, girado
  para ficar de pé na tela do close (no teto o "cima" é a frente do jogador, igual ao close; `orientarBancada` ao entrar);
  o fio ligado é pego logo acima da via. `enquadramento` devolve a distância exata (`distanciaM`) e o pan da bancada.
  Esmaecer = troca de material por um clone transparente em cache (`esmaecerBancada`); nada da cena é recriado no toque.
- **Close** (`montagemClose.js`, `closeUi.js`): botões **Puxar para fora / Guardar na caixa** (celular: no "Mais"; sem ponta
  solta, "Guardar" vira a ação principal); trocar de modo enquadra de novo. **Toque curto no conector** = foco
  (`focarEmenda`, `close.focarPonto`): os outros esmaecem e o painel `.cl-foco` lista os fios disponíveis em chips
  (`chipsDaCaixa`; `acaoDoChip`: próxima via livre ou "Descasque primeiro"). **Esc** (`interceptarEsc`) ou **Voltar** sai
  do foco. **Filtro** (`.cl-filtro-bancada`: Todos, etiquetas, cores). Rótulos só do conector em foco e da ponta na mão;
  contador "3/5" na metade de baixo de cada conector. Na bancada o toque num borne/alavanca não reenquadra.
- **Inspeção**: "emendas fora da caixa" (aviso). **Save**: `bancada` true/false (opcional; versão 8).
- **E2E**: `livre.e2e.mjs` roda `bancadaNaOctogonal` (pc e toque) depois da rodada 20 (`SO_R21=1` só ela).
- **Limitações**: as alavancas abertas saltam para a câmera e, na perspectiva, as dos conectores da ponta encostam nas do
  vizinho (só visual; os alvos ficam separados); no celular, 4+ conectores de 5 vias ficam no limite de 44 px (com 5 ou
  mais, ~38 px: use o foco, que leva a ~58 px); o filtro não esconde os alvos (só esmaece); a ordem dos conectores na grade é a de colocação;
  o giro da bancada no teto segue a direção do jogador ao abrir o close.


## Tutorial "Primeira instalação: banheiro" e portas que abrem (rodada 22)
Pedido do Kauan: "Quero que faça o modo guiado, o guia de circuito de iluminação de uma casa bem pequena, pode ser somente
o banheiro, guiando para fazer a iluminação e uma tomada com circuitos separados e um disjuntor geral, também um DR.
Coloque uma porta para que o jogador não fique tão preso, deixe a opção de abrir ou fechar porta também." Regras:
`VALIDACAO.md` itens 165–170; peças, bitolas e cores em `regras.livre.tutorial`; porta em `regras.livre.portas`.

- **Casa**: o banheiro pronto com id próprio (`FASE_TUTORIAL` = `banheiro-tutorial`; save separado do Livre no banheiro),
  do zero, em **127/220 V bifásico** sem a tela de fornecimento. Roda em cima do Livre atual (quadro manual, padrão de
  entrada, rabicho, barramentos, pente, conectores, multímetro, caderno): `criarPartidaLivre({ ..., tutorial: true })`.
- **Modelo puro** (`src/jogo/tutorial.js`): `contextoTutorial(estado, fase, regras, progresso)` acha as peças do roteiro
  (geral = 2P mais à esquerda, DR, 1P de 10 e 20 A, barras, octogonal no teto do banheiro, interruptor simples perto da
  porta e tomada 20 A perto da pia — os `perto` do pedido da fase — e os fios de cada função pela cor e pelas caixas);
  `avaliarPasso(ctx, i)` devolve os itens do passo `{ id, texto, feito, dica, alvo: { onde, ids } (close), mundo }`;
  `avancar(progresso, ctx)` passa pelos passos já feitos (ou pulados) e nunca volta; `errosDoTutorial` explica o desarme
  (motivo de `energia.motivos`), o neutro da entrada fora do DR, o neutro no interruptor e, do passo 11 em diante, o mais
  grave da Inspeção; `estadoDoTutorial` é o que a UI mostra; `resumoConclusao` (tempo, custo, passos, pulados).
  Progresso `{ versao: 1, ativo, passo, pulados, eventos, tempoS, concluido }` no save (`salvarLivre(..., { tutorial })`,
  `carregarLivre(...).tutorial`; a versão do save continua 8). Eventos (o que é ação, não estado): `testador:correta`,
  `multimetro:127` e `inspecao`.
- **Roteiro (14 passos)**: 1 QDC 12 · 2 barras de neutro e terra · 3 geral 2P C40, DR 40 A, B10 e C20 (lado a lado) ·
  4 pente nas entradas do B10/C20 e rabichos (geral → DR, DR → pente, N do DR → barra azul) · 5 luz no teto, interruptor
  na porta, tomada 20 A na pia · 6 conduítes 3/4" (quadro → octogonal → interruptor, quadro → tomada) · 7 fios (luz 1,5,
  tomada 2,5, cores) · 8 caixas no close (conector 2 vias na fase da octogonal, N e F do bocal, L/↑ do interruptor, L/N/⏚
  da tomada; cada ponta: descascar, ligar, apertar) · 9 quadro (fases nas saídas, neutros na barra azul, terra na verde)
  · 10 cabo de entrada (conduíte 1", 4 × 10 mm²; padrão F1/F2/N/⏚; quadro: F1/F2 no geral, **N na entrada N do DR**,
  terra na verde) · 11 ligar padrão, geral, DR, B10, C20 e o interruptor: **lâmpada acesa** · 12 testador "correta" e
  127 V no multímetro (close da tomada) · 13 etiquetas LUZ e TUG e a Inspeção sem nada grave · 14 conclusão ("Jogar
  livre nesta casa" / "Recomeçar tutorial").
- **UI** (`src/ui/tutorialUi.js`, `src/tutorialLivre.js`, `src/cena/marcadorTutorial.js`): cartão de 1 linha no topo
  (no celular recolhido num círculo com o número do passo; no close desce para baixo da barra do close), que abre (toque
  ou **T**) com a explicação, os itens, o erro e **Mostrar onde** (marcador 3D pulsando, seta na borda com o alvo fora de
  vista, anéis no borne/ponta certos no close). ☰: Dica (o próximo detalhe), Pular passo (confirma no painel), Sair do
  tutorial (a casa fica no Livre) / Voltar ao tutorial e "Recomeçar tutorial (apaga a casa)". O Material destaca os
  itens do passo (`hudLivre.destacarMaterial(ids)`). Tela limpa: +1 controle (`sim.controlesVisiveis()`: celular 4 → 5
  no mundo, 8 → 9 no close).
- **Portas** (`src/jogo/portas.js` puro, `src/cena/portas3d.js`): `portasDaFase` (banheiro: `fase.porta`; casa do editor:
  `geometria.aberturas` do tipo porta), `folhaNoMundo(p, graus)` (retângulo de colisão), `obstaculosDasPortas`,
  `alternarPorta`, `folhaBateNoJogador`, `portasDoSave`. No Livre a obra monta só o batente (`porta({ semFolha })`) e a
  folha (`folhaPorta`) gira na dobradiça em 0,4 s; as folhas entram e saem do array de colisão dos controles. Mira: a
  folha é um alvo próprio (`cena.mirarPorta()`), usado pela Mão e pelo E/Abrir quando está mais perto que o alvo normal.
  Save: `portas: { id: aberta }` (extra do save, como o caderno).
- **Dev**: `sim.abrirTutorial()`; `sim.tutorial.estado()`, `.progresso()`, `.pular()`, `.dica()`, `.sair()`, `.retomar()`,
  `.mostrarOnde(v)`, `.abrir(v)`, `.marcador()`, `.fimAberto()`; `sim.portas.info()`, `.alternar(id)`, `.mirada()`.
- **E2E**: `node testes/e2e/tutorial.e2e.mjs pc|toque [url] [pasta|-]` (o tutorial inteiro até a conclusão e a porta).
- **Limitações**: um roteiro só (o banheiro); a F2 fica sem uso (reserva); o passo 12 conta qualquer leitura de 115–135 V
  no close da tomada; o marcador aponta para o alvo do primeiro item que falta (não para todos); a porta não tem trinco
  nem fechadura; na Obra guiada a porta continua fixa (aberta).

## Rodada 23: aparelhos na tomada
- **Menu** (`src/ui/aparelhosUi.js`): a Mão na tomada abre (substitui o rodízio da rodada 16). Vazia: busca, categorias e
  os usados há pouco primeiro. Ocupada: ligar/desligar, trocar e tirar. Esc, ✕ ou tocar fora fecha. Ctrl+Z não mexe nisso.
- **Lógica** (`src/jogo/aparelhos.js`): chaves `p3`, `p3#2` (de baixo da dupla) e `p3/1` (no benjamim/extensão);
  `plugarAparelho` recusa plugue de 20 A em tomada de 10 A; `detalharTomadas` alimenta `energiaLivre().tomadas[id].itens`.
  Save: mesma versão, só com chaves novas e `energia.desligados` (opcional).
- **Sem 3D**: o aparelho é só simulado (decisão do Kauan: nada físico no cômodo). O que está ligado aparece no menu e na dica da mira.
- **e2e**: `SO_R23=1 node testes/e2e/livre.e2e.mjs pc|toque`. Dev: `sim.aparelhos.plugar('p3', 'geladeira')`.

## Rodada 24: Remover tira só o item apontado
- `planoDeRemocao(estado, item)` (`src/jogo/remover.js`): fio, emenda, disjuntor/DR, barramento, pente, tampa cega e módulo saem
  sozinhos. Na caixa com módulo sai o módulo; caixa, conduítes, fios e emendas ficam.
- O que não sai sozinho (conduíte com fio, caixa já sem módulo mas com ligações, quadro com peças) devolve `leva`: o 1º clique
  avisa o que vai junto e o 2º, no mesmo item em até 4 s, tira.
- A mira identifica as peças do quadro por `userData.pecaQuadro`. No close, "Tirar emenda" age no conector em foco; "Tirar
  barramento" e "Tirar pente", na peça tocada por último.

## Distribuição da fase: geral → outros disjuntores (rodada 26)
Pergunta do Kauan: "a fase monofásica passa pelo geral e é distribuída para os outros disjuntores, como faço isso? Não temos
nenhum barramento de fase". As peças já existiam (pente e rabicho, rodadas 13 e 16), mas estavam escondidas. Regras:
`VALIDACAO.md` itens 231–234. Só no Livre.

- **Como ligar**: *jumper* = rabicho da saída 1 do geral à entrada do 1º disjuntor e de uma entrada à outra (2 fios por
  borne); ou *pente* por cima das entradas, começando **depois** do geral 2P, com um rabicho da saída do geral num borne dele.
- **Achar a peça**: aba Barramento do close tem **Fase (pente)** primeiro (`irPara: 'pente'`), a aba virou **Pente (fase)**,
  o botão do quadro é **Rabicho/jumper…** e, no Material, o pente vem junto dos barramentos.
- **3D**: `penteDin({ fases, polos })` em `pecas.js` (barra isolada e um dente de cobre por polo). Antes a barra ficava dentro
  do corpo dos disjuntores e não aparecia. A Obra guiada (pente automático) não mudou.
- **Avisos**: `src/jogo/alimentacao.js` (puro) → `alimentacaoDoQuadro(estado, fase, regras)` = `{ geral, semFase,
  antesDoGeral, pentesNos2Polos, finos }`, usado pela Inspeção (`quadroManual`) e pela dica do close (`dicaAlimentacao`).
  Usa `conexoesDaRede(rede, { chavesFechadas, abertas, semFio })` (`livre.js`): a mesma união de nós com proteções abertas ou
  sem um fio.
- **Testes**: `testes/alimentacao.test.js`.

## Exportar a casa com a elétrica (rodada 30)
Pedido do Kauan: tirar do celular onde ficam o quadro, as caixinhas e os conduítes. Fios, ligações e disjuntores não vão.

- **Onde**: ☰ → **Exportar casa e elétrica (.json)** no Livre de uma casa do editor, ou o **⇩** do editor (usa a elétrica
  salva: a do Livre; sem ela, a da Obra guiada). Baixa `<nome>-eletrica.json` e avisa quantas peças foram.
- **Arquivo**: a planta de sempre mais `eletrica: { versao, modo, unidade, fornecimento, quadro, padrao, caixas, eletrodutos }`.
  Caixa: tipo, o que tem nela (o nome do Material diz 10 ou 20 A), cômodo, posição, lado e conduítes. Conduíte: `de`, `ate`,
  bitola, comprimento, curvas e caminho. Em cm; `y` é a altura do piso.
- **Importar** lê só a planta e ignora `eletrica`.
- **Código**: `src/jogo/exportarCasa.js` (puro), `src/ui/baixar.js`; testes em `testes/exportarCasa.test.js`.

## Derivar dentro do quadro (rodada 32)
Pergunta do Kauan: a luz social da casa real sai do quadro por cinco conduítes (laje já fechada, sem conduíte entre as caixas
do teto). Como fica só um fio no disjuntor? "Adicione mais opções para estes casos, por exemplo, adicionar mais trilhos".
Regras: `VALIDACAO.md` itens 250–259. Só no Livre.

- **Peças novas** (close do quadro, abas **Derivar** e **Trilho**; e no Material):
  - *Bornes com ponte* (3 peças = 6 pontos, 2 módulos; 5 peças = 10 pontos, 3 módulos; cinza ou azul) e *sem ponte*.
  - *Repartidor* de 1 entrada e 6 saídas (2 módulos): leva a fase do geral ao DR e aos disjuntores.
  - *Conector de alavanca* (2, 3 e 5 vias) preso no fundo do quadro.
  - *Trilho inteiro* (a largura do quadro) e *trilho curto* (6 módulos, só bornes e repartidor).
  - *QDC de 36 e 48 módulos* em 2 fileiras (o segundo trilho vem com ele), *barramento de 16 furos* e *caixa de passagem 20×20*
    (12 emendas): acima do quadro, faz chegar uma fase e um neutro só.
- **Posição no trilho**: `posicao = n * PASSO_TRILHO + módulo` (n = trilho; o de fábrica é o 0, então os saves não mudam).
  Trilhos a mais em `montagem.quadro.trilhos = [{ id: 'DIN1', n, x, y, modulos, curto?, fixo? }]` (mm; x = ponta esquerda).
  `trilhosDoQuadro`, `cabeNoTrilho`, `xyDaPosicao` e `posicoesDoTrilho` em `montagem.js`. O geral é o 2P de menor posição.
- **Blocos** (`ehBloco`): componentes do trilho sem alavanca, `{ tipo: 'bornes', pecas, ponte, cor }` e `{ tipo: 'repartidor' }`.
  Pontos `dj:<id>:c1..` / `b1..` (cima/baixo) e `e`, `s1..s6`; 1 fio por ponto. Na rede, cada grupo (`gruposDoBloco`) vira um nó.
- **Conectores**: `montagem.quadro.emendas = [{ id, tipo: 'conector', vias, pos }]`; vias `em:quadro:<id>:<n>`, com as mesmas
  funções das caixas (`emendasDe(estado, 'quadro')`). No 3D aparecem 1,6× maiores (só a vista).
- **Fundo do quadro**: barramento, conector e trilho não se encostam (`encostaEm` em `livre.js`). Todos se arrastam; o trilho
  leva as peças e os fios, e só sai vazio.
- **Circuitos**: `saidasDoComponente` segue os rabichos da saída do disjuntor até os blocos e conectores; os fios que saem de lá
  são do circuito dele (bitola, carga, queda de tensão e Inspeção).
- **Inspeção** (`derivacoesDoQuadro`): saídas de dois disjuntores na mesma derivação, bitola que o ponto não prende e bornes
  sem alimentação.
- **Testes**: `testes/derivacaoQuadro.test.js`; tela: `node testes/e2e/derivacao.e2e.mjs pc|toque`.
- **Limitações**: exportar/importar a casa continua levando só o quadro, as caixas e os conduítes (não os trilhos a mais).

## Revisão da Inspeção (rodada 33)
Regras: `VALIDACAO.md` itens 260–266. Testes: `testes/inspecao.test.js`.

- **Circuitos** (`circuitosLivres`): em toda caixa, cada emenda e cada peça é uma passagem separada (antes só nos conjuntos). O
  ponto entra pelo lado da fase; pelo neutro e pelo terra só se recolhem os fios. Campos novos: `cargas`, `minimosVA`, `soltosEm`.
  Vale também para a calculadora, a queda de tensão, a ajuda do conduíte e a causa dos danos, que usam a mesma função.
- **Luz** (`src/jogo/comandos.js`, puro): `diagnosticoDasLuzes` monta a rede com as proteções fechadas, acha as teclas no caminho
  de cada luz e testa as 2^n posições (até 8 teclas). Se o comando falha, troca dois bornes de mentira e vê se conserta.
- **Tipos novos** da Inspeção: `luz` (para corrigir) e `agora` (só desligado). `paraCorrigir(itens)` separa o que conta.
- **Tela**: sem limite de itens. "Desligado" e o que é para corrigir ficam abertos; Avisos e Acabamento, recolhidos.
  `rotularInspecao` troca os ids pela etiqueta da caixa e do disjuntor e diz o cômodo.

## 127 V monofásico (rodada 34)
Regras: `VALIDACAO.md` itens 267–268. `livre.fornecimento = 'mono127'` (`FORNECIMENTOS` em `livre.js`, dados em
`regras.livre.fornecimento.tipos`). A rede usa 127 V na fase; padrão com F, N e terra; calculadora só com 127 V. Sem mudança na
versão do save. Testes no fim de `testes/fases.test.js`.

## Levar choque (rodada 35)
Regras: `VALIDACAO.md` itens 269–276, valores em `regras.livre.choque`. Testes: `testes/choque.test.js` e `testes/e2e/choque.e2e.mjs`.

- **Ferramentas** `ferr:encostar-descalco`, `-molhado` e `-bota` (`ENCOSTAR_LIVRE` em `livre.js`, grupo "Levar choque" do Material).
- **Conta** (`src/jogo/choque.js`, puro): `pontosDeToque(estado, regras, item)` diz onde há metal ao alcance da mão (ou por que está
  isolado). `levarChoque(estado, fase, regras, item, condicao)` põe o corpo como carga entre esse ponto e `TERRA`, resolve a rede sem
  proteção (a corrente) e com proteção (se o DR cai) e devolve `{ estado, resultado }`. O corpo não fica no estado.
- **DR que caiu pelo corpo**: `energia.motivos[id].pessoa = true` (a ajuda H e o tutorial não falam em erro de ligação).
- **Tela** (`src/ui/choqueUi.js`): tremida, borda clara, vibração no celular, a mão presa (`ocupado`: ninguém anda) e o apagão com
  **Levantar**. Com "menos movimento" no sistema, nada treme nem pisca. Debug: `sim.choque`.
