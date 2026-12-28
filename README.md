# Simulador de Eletricista

Jogo de simulação de eletricista residencial (three.js, navegador e PWA).

- **Fase R** (`fase-r`): motor elétrico em JS puro (sem three.js, sem DOM).
- **Fase A** (`fase-a`): ambiente 3D do banheiro em primeira pessoa, planta baixa, pedido do cliente e estado do jogo.
- **Fase P** (`fase-p`): etapas 2, 3 e 4 jogáveis (marcar pontos, chumbar caixinhas, passar eletrodutos).
- **Fase D** (`fase-d`): etapas 5, 6 e 9 (prancheta, bancada de carretéis e puxar fios, ligar e testar; a 9 era a 7 antes da montagem), pontuação, custo e autosave. A fase do banheiro é jogável do início ao fim.
- **Casa** (`casa`): editor de planta baixa e a casa gerada em 3D (primeira pessoa).
- **Modo livre, rodada 3** (`rodada3-casa`): a casa desenhada ganha a elétrica inteira (as mesmas 9 etapas do banheiro, sem pedido do cliente). Ver "Modo livre (casa)".
- **Montagem, rodada 1** (`rodada1-modelo`): de 7 para 9 etapas — **7 Ligar módulos** e **8 Montar quadro** entre "Passar fios" e "Testar" (contrato em `docs/MONTAGEM.md`). Modelo puro em `src/jogo/montagem.js`; o teste usa o que está **instalado** no quadro. As etapas 7 e 8 se jogam em close (rodada 2, `rodada2-close`): `src/montagemClose.js`, `src/cena/montagem3d.js`, `src/ui/closeUi.js`, `src/ui/closeLogica.js`; a montagem automática ficou só no modo dev (`?dev=1`: tecla 0 / botão no painel, `sim.montagem.automatica()`).

## Modos (tela inicial)

- **Tutorial · Banheiro** (rodada 22, `rodada22-tutorial`) — primeiro botão do Livre: o banheiro do zero em 127/220 V, passo a passo (14 passos lidos do estado: quadro, barras, geral, DR, B10/C20, pente, rabichos, caixas, fios, ligações, cabo de entrada, lâmpada acesa, testador, multímetro, etiquetas e Inspeção). Cartão de 1 linha no topo com "Mostrar onde"; Dica, Pular e Sair no ☰. Portas abrem e fecham (Mão/E). Ver `docs/LIVRE.md` (rodada 22) e `VALIDACAO.md` 165–170.
- **Livre** (primeira opção, rodada 6, `rodada6-sandbox`) — sandbox sem etapas no **banheiro pronto** ou numa casa do editor (**Minhas casas**). Rodada 7 (`rodada7-zero`): a casa começa **do zero** (só obra civil e o padrão de entrada; quadro, geral, cabo de entrada e lâmpadas são do jogador). Ver "Modo Livre" abaixo e `docs/LIVRE.md`.
- **Obra guiada: banheiro** — a fase de sempre (Iniciar obra / Continuar obra), nas 9 etapas.
- **Construir casa** — lista de projetos salvos (Abrir, Duplicar, Apagar), **Nova planta** (em branco), **Modelo: casa 2 quartos** (planta pronta, ~54 m² úteis: sala, cozinha, 2 quartos, banheiro, circulação e área de serviço nos fundos, casa em L) e **Importar .json**. Ao entrar no modo casa o 3D do banheiro é liberado; voltar ao início recarrega a página (o banheiro volta como estava salvo).

## Editor de planta

Tela própria (canvas 2D) com grade, unidades em cm e encaixe a cada 5 cm (no vértice ou no eixo de uma parede, se perto).
Ferramentas (barra à esquerda, botões ≥ 44 px; no celular deitado em duas colunas; teclas 1–9 no PC para as nove de sempre: Mover, Parede, Divisão, Porta, Janela, Quadro, Cômodo, Box e Apagar):

| Ferramenta | O que faz |
|---|---|
| Mover | toca/clica: seleciona parede, porta, janela, quadro ou cômodo (as opções aparecem na barra de baixo); arrasta um vértice para mover (paredes ligadas seguem ortogonais e os T vão junto; vértice em T só desliza ao longo da parede); arrasta porta/janela/quadro ao longo da parede; arrastar o vazio move a vista |
| Parede | toque ponto a ponto (cada toque fecha um trecho reto horizontal/vertical; tocar de novo no último ponto, voltar ao primeiro, Enter/Esc ou **Terminar** para) ou arraste de um ponto a outro. Tipo **Externa 15** ou **Interna 12**; com a parede selecionada, dá para trocar por qualquer outro tipo |
| Meia-parede | desenha como a parede: bloco de 15 cm só com arremate em cima, altura 110 cm (de 60 a 180 no deslizante); separa os cômodos sem pedir porta e pode terminar solta; não leva porta, janela nem quadro |
| Balcão | igual à meia-parede, com **tampo de granito**; altura 110 cm (de 90 a 120) |
| Divisão | divide cômodos sem parede (sala/cozinha integradas, varanda): desenha como a parede, tracejada; cada lado vira um cômodo com nome e mínimos da norma próprios; no 3D, uma junta no contrapiso marca o limite |
| Porta | 60, 70, 80, 90 cm (altura 210); depois de selecionada: dobradiça esquerda/direita e abre para dentro/fora |
| Passagem | vão sem porta de 80, 90, 120, 150 ou 200 cm (altura 210, com verga); dá acesso ao cômodo; em parede externa só para varanda |
| Pilar | toque no lugar (encaixa em canto e eixo de parede): 20×20, 15×30, 20×40, 30×30, 40×40, Girar; do piso à laje, em concreto; não aceita caixa nem quadro |
| Ilha | toque dentro do cômodo: 120×60, 150×80, 180×90, 240×100, Girar; altura 90 cm (de 80 a 110), com tampo; a tomada nela recebe o conduíte pelo piso |
| Janela | basculante 60×60 peitoril 150; correr 120×100 peitoril 110; correr 150×120 peitoril 100 |
| Quadro | quadro de distribuição 30×40 sobreposto à face da parede, centro a 150 cm (Virar para o outro lado) |
| Cômodo | toque dentro da região fechada e escolha o tipo: sala, quarto, cozinha, banheiro, área de serviço, circulação, varanda |
| Box | toque perto do canto do banheiro: o box (80×80 a 100×120, Girar) encaixa no canto convexo mais perto |
| Apagar | porta/janela/quadro, parede (leva as aberturas dela), box ou o tipo do cômodo |

- Cotas automáticas (medida interna da maior parede em x e em z de cada cômodo) e área de cada cômodo em m²; móveis automáticos aparecem como pegadas.
- Aberturas não saem da parede nem passam por um encontro de paredes e não se sobrepõem (ao pôr ou arrastar, vão para o lugar válido mais perto; se não cabe, aviso).
- **Pendências** (botão ⚠ no topo; **Construir** com pendência abre a lista e destaca tudo em vermelho; tocar numa pendência centraliza nela): contorno externo fechado (ponta solta do lado de fora), cômodo sem tipo ou com dois tipos, etiqueta fora de cômodo, abertura inválida, porta para fora, cômodo sem acesso (sem porta), cômodo aberto para fora por divisão ou balcão (só varanda pode), quadro (um só, virado para dentro), banheiro com box que caiba num canto, pé-direito de 250 a 300 cm.
- Varanda: região fechada por paredes + **divisão** (a antiga linha virtual; projetos salvos antes abrem com ela como Divisão) (a linha passa; a varanda conta como "lado de fora" para a porta de entrada).
- ⚙: pé-direito (250–300, padrão 270) e **Mobiliar automaticamente**. Desfazer/refazer (↶ ↷, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z), Delete apaga a seleção, Esc cancela.
- Zoom e vista: roda do mouse (no ponto), arrasto com botão do meio ou com espaço apertado, arrasto no vazio (Mover); no celular pinça e dois dedos. ⤢ enquadra a planta.
- Salvamento automático em `localStorage` (`simulador-eletricista:projetos`, tudo em try/catch; sem armazenamento a tela avisa para exportar). ⇩ exporta `.json` (download; com a elétrica salva da casa, se houver: quadro, caixas e conduítes), ⇧ importa (`input file`; o projeto entra como novo).
- **Construir** gera a fase e entra na casa: o jogador nasce do lado de fora, de frente para a porta de entrada (de preferência a da sala). HUD: cômodo atual e área, **Planta** (tecla M; mostra a casa gerada com nomes, áreas, cotas e portas), **Editar planta** (volta ao editor com o mesmo projeto, histórico e vista; a elétrica fica salva) e as 9 etapas da elétrica em **modo livre** (abaixo). No celular: joystick e arrastar para olhar, como no treino.

### Geometria (pura, `src/jogo/planta/`)

| Arquivo | O que tem |
|---|---|
| `geometria.js` | `segmentar` (corta as paredes em todo encontro T/L/cruz, tira trecho colinear repetido), `nosDosSegmentos` e `solidosDaPlanta` (emendas: em cada nó com paredes nas duas direções nasce um quadrado de canto e as paredes param na borda dele — nada se sobrepõe e não há buraco), `regioesDaPlanta` (cômodos = regiões fechadas pelos eixos, por inundação numa grade comprimida; portas não abrem a região), `uniaoMenos`/`contido`/`perimetro`/`contorno`/`cantosConvexos` (retângulos) |
| `analise.js` | `analisarProjeto(projeto)`: sólidos, regiões com interior até a face das paredes (poucos retângulos; cômodo em L = 2+), área (m²) e perímetro, tipos e nomes (Quarto 1, Quarto 2…), aberturas validadas (lados, externa, para dentro), lado de fora, acesso, box encaixado, cotas, pendências, entrada e móveis |
| `mobilia.js` | móveis por tipo (cozinha: pia, fogão, geladeira; quarto: cama casal/solteiro e guarda-roupa; sala: rack com TV e sofá de frente; serviço: tanque e máquina; banheiro: vaso, lavatório e chuveiro no box), encostados na parede, sem bloquear porta (e o giro da folha), janela (móvel mais alto que o peitoril), quadro e box |
| `projeto.js` | modelo e comandos puros (`adicionarParede`, `moverVertice`, `adicionarAbertura`, `posicaoNaParede`, `definirComodo`, `definirBox`…), encaixe, seleção por proximidade e histórico |
| `fase.js` | `projetoParaFase(projeto)` → `{ fase, analise, pendencias }` |
| `catalogo.js`, `simbolos.js`, `modelos.js`, `armazenamento.js` | tipos de cômodo, portas, janelas, quadro e box; folha e arco da porta (mesmo sentido do 3D); modelo casa 2 quartos e o banheiro de treino desenhado no editor; projetos salvos e `.json` |

O banheiro de treino continua vindo de `fases/banheiro.json` (as etapas e os testes dependem dele), mas passa pelo mesmo construtor 3D da casa; `modeloBanheiroTreino()` desenha o mesmo banheiro no editor e um teste confere que a fase gerada tem as mesmas áreas, box, quadro, porta e volume de parede do JSON.

### Fase gerada (formato estendido de `fases/banheiro.json`)

```js
Fase(casa) = {
  id: 'casa-<projetoId>', nome, tipo: 'casa', versaoFormato: 2, tensaoV: 220, sistema: 'monofasico', peDireitoCm,
  comodos: [{ id: 'sala' | 'quarto-1' | …, nome, tipo, areaMolhada, larguraCm, profundidadeCm,   // bbox interno
              areaM2, perimetroCm, retangulos: [{ x, z, larguraCm, profundidadeCm }] }],        // interior real
  box: [{ comodo, x, z, larguraCm, profundidadeCm, alturaRevestimentoCm: 210 }],
  pedido: [],                                    // sem pedido: modo livre (src/jogo/normaComodos.js)
  porta: [{ id, comodo, paredeId, xInicio, xFim | zInicio, zFim, alturaCm, dobradica, lado }],   // compatível com o banheiro
  entrada: { x, z, yawGraus, portaId },          // nasce fora, de frente para a porta
  geometria: {
    espessuraParedeCm: 15,
    areas: [{ comodo, x, z, larguraCm, profundidadeCm, bordas: { x1, x2, z1, z2: 'parede' | 'emenda' | 'aberto' } }],
    paredes: [{ id, x1, z1, x2, z2, paredeId, eixo, espessuraCm, acabamentos: { '+x', '-x', '+z', '-z': 'reboco' | 'fachada' } }
             | { id: 'no:x,z', canto: true, x1, z1, x2, z2, acabamentos }],    // sólidos sem sobreposição
    aberturas: [{ id, tipo: 'porta' | 'janela', modelo, paredeId, eixo, linha, espessuraCm, inicio, fim,
                  larguraCm, alturaCm, peitorilCm, y1, y2, dobradica?, lado?, externa?, comodos: [lado+, lado-] }],
    quadro: { id, comodo, paredeId, x, z, yCentroCm: 150, larguraCm: 30, alturaCm: 40, profundidadeCm: 9, voltadoPara: '+x' | '-x' | '+z' | '-z' },
    soleiraBox, pisos: [{ comodo, x1, z1, x2, z2 } | { soleira: true, … }], lajes: [ret], lampadas: [{ comodo, x, z, areaM2 }],
    moveis: [{ id, tipo, comodo, x, z, girarGraus, params, pegada, alturaCm, colide }], cotas: [{ de, ate, texto, comodo }],
  },
}
```
- `paredes` são retângulos sólidos (como no banheiro); `blocosDaFase` corta cada um pelos vãos de `geometria.aberturas` (vários por parede): trechos cheios `-a`, `-b`…, `-peitoril` (sob a janela, barra o jogador) e `-verga` (acima do vão). O banheiro continua usando `fase.porta`.
- `areas` tem um retângulo por pedaço do interior; num cômodo em L há mais de um com o mesmo `comodo` (`bordas: 'emenda'` no lado comum). O AO falso de canto só escurece os lados `parede`. `src/jogo/obra.js` (`superficieEm`) confere cada lado **no ponto**: do outro lado da face há outro retângulo do mesmo cômodo (emenda) ou nenhum sólido (linha virtual)? Então não é parede. Um cômodo em L é uma área lógica só (mesmo `comodo`).

### 3D da casa (`construirObra` com `fase.tipo === 'casa'`)

Paredes fundidas por acabamento (reboco dentro, `fachada` = bloco cerâmico aparente com "luz do dia" falsa por emissivo da própria textura, para o lado de fora ficar claro sem sol entrando pela parede), vãos sem CSG (pedaços ao lado/abaixo/acima), contrapiso e laje únicos pela pegada da casa (cômodos + paredes: casa em L sem beiral sobrando), terreno de terra em volta com cerca invisível, azulejo/porcelanato/soleira no box, portas de madeira abertas 90° para o lado escolhido (a folha colide), janelas com o granito do peitoril para fora, móveis e louças da biblioteca e sombras de contato — tudo fundido numa malha por material (`fundirPorMaterial`). Uma lâmpada de obra por cômodo (malhas fundidas), mas só 4 luzes de verdade no PC (2 no celular), as do cômodo atual e as mais perto, trocadas a cada 0,2 s sem mudar o número de luzes (sem recompilar shader); a sombra (qualidade alta) acompanha a luz do cômodo atual. Planta baixa: câmera ortográfica sem laje e sem terreno.

## Modo Livre (sandbox)

Sem etapas nem ordem: tudo pelo **menu de equipamentos** (Tab ou I; botão **Material** no toque), em grade por categoria e com preço — quadro e proteção (QDC de embutir 12/24 módulos, disjuntores 1P/2P B/C de 6 a 63 A, DR, DDR, DPS), pontos (tomada 10/20 A, interruptor simples e paralelo, lâmpada no teto ou arandela, chuveiro, caixas 4×2/4×4/octogonal), infra (conduíte 3/4" e 1"), fios (1,5 a 10 mm² × 5 cores) e ferramentas (mão, desencapador, chave, etiqueta, marreta, remover). O item escolhido vai para a posição atual da **barra** (teclas 1–9 / roda do mouse; botões de 44 px no toque).

| Item na barra | Clique (ou Usar no toque) |
|---|---|
| Quadro (QDC) | embute o quadro na parede mirada (prévia fantasma); um por casa. Depois: o geral 2P (o mais à esquerda) e o cabo de entrada do padrão |
| Ponto | coloca na parede/laje mirada (prévia fantasma encaixada): caixa chumbada na hora (poeira e som) com o módulo parafusado; mirando uma caixa vazia, põe o módulo nela |
| Componente | mirando o quadro: encaixa no primeiro espaço livre do trilho |
| Conduíte | padrão (entrada na parede)/quadro/caixa → parede/laje (passagens) → outra caixa/quadro (a rota da Obra guiada) |
| Fio | origem (quadro/caixa) → destino: passa pelo caminho mais curto de conduítes, com a ocupação valendo; sem caminho, avisa |
| Mão | disjuntor do quadro ou caixa do padrão: liga/desliga/rearma; interruptor: aciona; tomada: liga/desliga um aparelho (LED e "220 V ✓" ao mirar); chuveiro: liga/desliga; caixa/quadro: monta de perto |
| Desencapador / Chave / Etiqueta | entra no close da caixa ou do quadro com a ferramenta |
| Marreta | abre a parede e chumba uma caixa 4×2 (octogonal na laje) |
| Remover | tira o mirado (caixa com o que liga nela, conduíte com os fios dele, componente do quadro) |
| Multímetro (rodada 15) | **R** troca o seletor **V~ · Ω · A**. V~/Ω: clique numa caixa ou no quadro → close; toque no 1º ponto (ponta vermelha) e no 2º (preta): o visor LCD no canto mostra 220 / 0 V / "flutuante", ou Ω com bip (só com o disjuntor desligado; ligado: "Desligue o disjuntor para medir continuidade"). A (alicate): mire num fio (mundo ou close) e veja a corrente |
| Detector de tensão | aponte para fio, caixa, conduíte ou quadro: LED vermelho e bip se tiver tensão (no close: toque no borne/via/ponta) |
| Testador de tomada | mire numa tomada: 3 LEDs (F–N, F–T, N–T) e a legenda — correta, sem terra, sem neutro, fase e neutro invertidos, fase no terra, sem energia |

**E** monta de perto (o close da Obra guiada: `montagemClose`, com **Soltar módulo** para mexer nos fios de uma caixa pronta). Clique direito/Delete tira o mirado (no conduíte, desfaz o último ponto), **Ctrl+Z** desfaz, **F** abre a **inspeção** (NBR 5410, lista curta, nada trava), **L** a lanterna, **M** a planta, **Esc** fecha. Orçamento discreto na ponta da barra.
**Energia ao vivo**: a cada mudança, `src/jogo/rede.js` resolve a rede pela topologia real dos fios e bornes (padrão de entrada 220 V F-N e terra da haste → cabo de entrada → geral 2P do jogador → pente → disjuntores/DR → fios → módulos; sem quadro ou sem cabo de entrada nada liga): lâmpada acende (bocal e luz de verdade), tomada energiza, chuveiro sai água; curto desarma com faísca e som; DR desarma com fuga ou neutro por fora; sobrecarga desarma; disjuntor maior que o fio deixa o fio esquentar (eletroduto em brasa). Circuitos = o que está ligado em cada disjuntor (`circuitosLivres`).
Save por casa (`simulador-eletricista:livre:<faseId>`, versão própria; a Obra guiada não muda). Dev: `sim.abrirLivre()` → `sim.colocar(chave, x, y, z)`, `sim.componente(c)`, `sim.conduite(de, passagens, ate)`, `sim.fio(secao, cor, de, ate)`, `sim.ligarPonta(ponta, borne)`, `sim.quadro(12|24, x, y, z)`, `sim.acionar('Q1')`, `sim.padrao()`, `sim.lanterna(v)`, `sim.interruptor(id)`, `sim.aparelho(id)`, `sim.energia()`, `sim.circuitos()`, `sim.inspecao()`, `sim.orcamento()`, `sim.item(id, slot)`, `sim.posAcionavel(id)`, `sim.hudVisivel()`. e2e: `node testes/e2e/livre.e2e.mjs pc|toque [url] [pasta|-]`.

**Medição** (rodada 15, só no Livre): modelo puro em `src/jogo/medicao.js` sobre a solução de `rede.js` (`docs/LIVRE.md`, seção Medição; regras em `regras.livre.medicao`; validar: `VALIDACAO.md` itens 120–125). Dev: `sim.medicao.texto()`, `.modo('V'|'ohm'|'A')`, `.mundo()`, `sim.montagemClose.medirEm(alvoId)`, `.leitura()`.

**Tela limpa** (Livre e Obra guiada): por padrão só a mira, a barra e o ☰ (som, ajuda/teclas, inspeção ou instruções, pedido, planta, editar planta, sair); a dica perto da mira some sozinha. Na Obra guiada a etapa é uma linha ("3/9 · Caixinhas") com **?** (instruções, tecla H) e **Concluir ✓**; o resumo do pedido abre pelo P/menu; a barra de teclas do rodapé só aparece nos primeiros segundos da primeira partida; FPS só com `?dev=1`.

## Modo livre (casa)

Depois de **Construir**, a casa é jogada nas mesmas 9 etapas do banheiro (`src/partida.js` é a mesma partida para os dois):

| Etapa | Na casa |
|---|---|
| 1 · **Modo livre** | no lugar do "Pedido do cliente": janela que explica o modo e mostra, por cômodo, os mínimos da NBR 5410 (luz e TUG). Fica no canto (P / botão **Livre** no toque) com o cômodo atual, o resumo ao vivo e **Editar planta** |
| 2 · Marcar pontos | tomada, interruptor, ponto de luz (laje) e chuveiro (parede do box do banheiro) em **qualquer cômodo e parede** (cômodo em L incluído), pela mira, como no banheiro. Só pede **pelo menos um ponto** (nada de pedido) |
| 3 e 4 | caixinhas e eletrodutos iguais (parede e laje; a laje passa por cima das paredes internas) |
| 5 · Dimensionar | quantos circuitos quiser (+ Iluminação/TUG/TUE na prancheta). Se os circuitos não cabem no trilho de 12 módulos do quadro, vira pendência com o motivo |
| 6 · Passar fios | igual (bancada, segurar E no quadro) |
| 7 e 8 | close das caixas e do quadro da casa (`fase.geometria.quadro`, posto no editor com a ferramenta Quadro em qualquer parede). Interruptor paralelo pode ser usado como simples |
| 9 · Testar | motor + montagem (desarme, aquecimento, choque, fora da norma) e, como **aviso**, os mínimos por cômodo (`minimo_luz_comodo`, `minimo_luz_potencia`, `minimo_tug_comodo`, `regras.json` → `minimosPorComodo`). Regras do pedido não se aplicam. Nota final = segurança (sem obra de referência nem prazo) |

Voltar (Backspace) e **Corrigir** no resultado voltam a qualquer etapa sem apagar nada. **Salvamento**: um save por casa (`simulador-eletricista:obra:casa-<projetoId>`, versão 3, com a assinatura da planta); o banheiro continua na chave de sempre. Se a planta for editada depois, ao construir de novo `conferirPlanta` tira os pontos que ficaram fora de parede/laje (com caixa e eletrodutos) e os eletrodutos que saíam do quadro antigo, e volta para "Marcar pontos" com um aviso.
Dev: depois de construir, `window.sim` passa a falar com a partida da casa (`sim.jogo`, `sim.montagem`, `sim.resultado()`, `sim.montagemClose`…) e `sim.casa` continua com `editor`, `construir()`, `editarPlanta()`, `partida()`. e2e: `node testes/e2e/casa.e2e.mjs [url] [pasta|-] [pc|toque|ambos]`.

## Como rodar

```bash
npm install
npm test        # roda os testes (Vitest)
npm run dev     # jogo em modo dev (contador de FPS e window.sim no console)
npx vite build  # build de produção em dist/
npx vite preview  # serve o build; acrescente ?dev=1 na URL para o modo dev
node scripts/gerar-icones.mjs  # regera os ícones do app (public/icones) a partir do SVG do raio
```

Testes de ponta a ponta (fora do `npm test`; precisam de Chrome e Playwright, `PLAYWRIGHT_PATH`/`CHROME` se não estiverem no lugar padrão):
`npx vite build && npx vite preview --port 4173 & node testes/e2e/toque.e2e.mjs` (celular 844×390, toques pelo CDP: dedo cancelado, dois dedos, toque longo, blur, rotação) e
`node testes/e2e/pwa.e2e.mjs [pasta-capturas]` (serve `dist/` em `/simulador-eletricista/`: manifest, service worker, offline, aviso de versão nova, sem suporte a service worker).

### Publicar (página estática)

`npx vite build` gera `dist/` com caminhos **relativos** (`base: './'` no `vite.config.js`): `index.html` + `assets/` + `manifest.webmanifest`, `sw.js` e `icones/`.
Copie o conteúdo de `dist/` para qualquer pasta do servidor (ex.: `https://site/jogos/eletricista/`) e abra o `index.html` por HTTP.
Nada vem de CDN (three.js, fonte e ícone vão no build ou são do sistema). Abrir o `index.html` direto do disco (`file://`) não funciona: o navegador bloqueia script de módulo fora de HTTP.

**App instalável (PWA)**: o build traz `manifest.webmanifest` (tela cheia, paisagem, ícones 192/512/maskable em `public/icones/`) e `sw.js` (service worker do `vite-plugin-pwa` com precache de todo o build: depois da primeira visita abre sem internet). Versão nova publicada → aviso discreto "Nova versão disponível — atualizar". Na tela inicial aparece **Instalar app** quando o navegador oferece (Chrome/Android) ou a dica "Compartilhar → Adicionar à Tela de Início" no iOS; nada disso quando já está instalado. Ao tocar em Iniciar obra no celular o jogo pede tela cheia e trava em paisagem (se o navegador ou o iframe não deixar, segue normal). Sem suporte a service worker (ex.: visualizador do app do Claude) a página funciona igual, só sem offline. Service worker exige HTTPS (ou localhost).

**GitHub Pages**: `.github/workflows/pages.yml` roda a cada push na `main`: `npm ci`, `npm test`, `npm run build` e publica `dist/`. No repositório: *Settings → Pages → Source: GitHub Actions* (uma vez). O jogo fica em `https://<usuario>.github.io/<repositorio>/`.

## Controles

Câmera de uma pessoa de ~1,70 m: olhos a 158 cm, FOV horizontal de 80° em telas largas (o vertical sai da proporção e fica entre 50° e 70°; celular deitado: 50° × ~91°), balanço de caminhada de ±1 cm (parado não balança; desliga com `prefers-reduced-motion` ou `sim.balanco(false)`). Valores em `src/cena/camera.js`.

Clique no canvas para travar o mouse (Esc solta). WASD/setas andam, Shift corre, M alterna obra ↔ planta baixa, P abre o pedido do cliente.
Enter conclui a etapa (só avança sem pendências), Backspace volta uma etapa (nada é apagado).

**Celular/tablet (modo toque)**: liga sozinho em tela de toque (`pointer: coarse`) ou no primeiro toque. Joystick no canto esquerdo anda (até o fim = correr); arrastar em qualquer parte da tela que não seja botão, joystick ou área de rolagem olha (sem pointer lock, mira no centro); botão **Usar** = clique esquerdo na mira e, nas etapas 3 e 6, **Segurar** = segurar E. Botões contextuais ao lado: Remover, Desfazer, Cancelar, ±1/±5 cm (etapa 2, ponto selecionado), Prancheta/Bancada. No topo: Planta e Pedido. Toque simples na cena não age. Pointer Events com captura por controle; cada dedo é rastreado pelo `pointerId` e um dedo novo assume o papel de um dedo perdido. Tudo solta (joystick ao centro, olhar livre, Segurar solto) em `pointercancel`, `lostpointercapture`, blur da janela, aba escondida, rotação e no primeiro dedo de um toque novo. `touch-action: none`, sem overscroll, seleção nem menu de toque longo (o iframe não rouba o gesto). Com outro dedo no joystick, tocar num botão do HUD também funciona. Lógica pura em `src/ui/toqueLogica.js` (testada, inclusive `criarDedos`), DOM em `src/ui/toque.js`; os botões chamam as mesmas ações nomeadas de `src/interacao.js` (`usar`, `segurarInicio/Fim`, `remover`, `desfazer`, `cancelar`, `ajustarAltura`, `ferramenta`, `concluir`, `voltar`). No PC nada muda.

| Etapa | Teclas 1–4 | Ações |
|---|---|---|
| 2 · Marcar pontos | tomada, interruptor, ponto de luz (só laje), chuveiro (só parede do box) | clique marca na mira (altura real do impacto, ao cm; a fita métrica mostra ao vivo); clique num ponto (ou na caixa dele) seleciona; roda ±1 cm (Shift ±5) — ponto que já tem caixa não muda de altura (tire a caixa na etapa 3); clique direito ou Delete apaga (junto com a caixa e os eletrodutos dela) |
| 3 · Caixinhas | 4x2, 4x4, octogonal | segurar E ~1 s mirando o ponto rasga e chumba; Delete tira a caixa |
| 4 · Eletrodutos | Ø 20, 25, 32 mm | clique no QD ou numa caixa começa; clique na parede/laje/piso põe ponto de passagem (trechos ortogonais; parede ↔ laje pela quina, parede ↔ outra parede pela laje; parede ↔ piso pelo pé da parede, embutido no contrapiso a 3 cm; balcão ↔ qualquer parede sempre pelo piso, porque ele não chega na laje; no 3D o trecho do piso fica numa canaleta aberta); clique noutra caixa/QD termina; clique direito desfaz o último ponto; Esc cancela; Delete remove o eletroduto mirado |
| 5 · Dimensionar | — | prancheta em tela cheia (Q fecha/abre): cria circuitos (+ Iluminação/TUG/TUE), põe cada ponto num circuito, informa a potência prevista (vazia por padrão), escolhe qual luz o interruptor comanda, seção, disjuntor e DR (não, próprio do circuito ou geral do quadro). Mostra só a soma de potência e o comprimento (Dijkstra, sem sobra); calculadora de bolso W ÷ V |
| 6 · Passar fios | 1–9 circuito | bancada (Q): para cada circuito, condutores com função, cor e seção (nada vem pronto). No 3D: mire o quadro e segure E ~1,5 s para puxar os fios do circuito escolhido; pontas coloridas saem das caixas e entram no disjuntor |
| 7 · Ligar módulos | no close: 1 Mão, 2 Desencapador, 3 Chave de fenda, 4 Etiqueta | mire uma caixa com fios e **Usar** (clique, E ou botão Usar no toque) entra no **close** (Esc ou ← Voltar sai). Escolha o módulo na barra de baixo (tomada 10 A/20 A, interruptor simples/paralelo, bocal, plafon, conector do chuveiro, com preço): ele fica na mão, de costas. Para cada fio: **Mão** toca na ponta (pega), **Desencapador** segurando na ponta descasca (medidor em mm ao vivo; soltar fixa — o ideal é 10–12 mm, dá para errar pra menos ou pra mais), **Mão** toca no borne (L, N, ⏚, centro/rosca…; até 2 fios por borne; também dá para arrastar a ponta até o borne) e o fio faz a curva até lá, **Chave** segurando no parafuso ~0,6 s aperta (catraca). Mão num fio ligado solta. **Parafusar módulo** (só com os fios ligados) leva o módulo para a caixa; **Encaixar espelho** fecha (estalo). Ctrl+Z / Backspace / botão Desfazer desfaz a última ação. Arrastar no vazio orbita; roda/pinça dá zoom; botão direito ou dois dedos arrastam a vista |
| 8 · Montar quadro | iguais | mire o quadro e **Usar**. Na barra: Disjuntor (1P/2P, curva B/C, 10–50 A), DR 25/40/63 A, DDR e DPS com preço; **arraste** até o trilho (12 posições; encaixa com estalo no espaço livre mais perto — ou toque no item e depois no trilho); arrastar um componente encaixado muda de lugar (os fios dele soltam) e soltar fora do trilho tira. Fios como na caixa: fase na **saída (embaixo)** do disjuntor, neutro e terra nos furos das **barras** azul e verde, apertar cada parafuso. **Etiqueta** + tocar no componente escolhe o circuito (C1 LUZ, C2 TUG, C3 CHUV., GERAL). **Fechar tampa** (reabrir permitido). O 3D é sempre derivado de `estado.montagem` |
| 9 · Testar | — | clique no geral e em cada disjuntor do quadro (desarme: a alavanca cai com estalo; aquecimento: eletroduto pulsa vermelho-alaranjado; choque: faísca e marcador vermelho; fora da norma/incompleto: marcador amarelo; aprovado: marcador verde e a luz acende; o chuveiro do box liga e sai água, com brasa no corpo se o cabo aquece, faísca se dá choque e seco se desarma ou o circuito não fecha; o DR geral fica ao lado do geral e acompanha o geral). Clique no interruptor liga/desliga a luz. Enter abre o resultado (notas, falhas, avisos, medidas, material; Corrigir volta a uma etapa mantendo o trabalho; Nova obra zera) |

Modo dev (`npm run dev` ou `?dev=1`): contador de FPS no canto e `window.sim` para debug.
Casa: `sim.abrirCasa()` (ou o botão) liga `sim.casa`: `estado()` (`lista` | `editor` | `casa`), `editor.projeto()`, `editor.analise()`, `editor.estado()` (ferramenta, seleção, pendências), `editor.telaDe(xCm, zCm)` (ponto da planta → pixel, para clicar/tocar de verdade), `editor.ferramenta(nome)`, `editor.enquadrar()`, `editor.vista()`, `construir()`, `fase()`, `info()` (posição, cômodo, lâmpadas acesas, chamadas, triângulos), `posicionar(x, z, yaw, pitch)`, `vista('planta' | 'primeira-pessoa')`, `editarPlanta()`.
Banheiro:
`sim.posicionar(xCm, zCm, yawGraus, pitchGraus)`, `sim.cena.projetar(xCm, yCm, zCm)` (ponto → pixel), `sim.toqueEstado()` (dedos presos), `sim.balanco(v)`, `sim.vista('planta' | 'primeira-pessoa')`, `sim.fecharPedido()`, `sim.info()` (posição, chamadas de desenho, triângulos), `sim.jogo` (estado).
Etapas 2–4 por código: `sim.etapa(id)`, `sim.marcarPonto(tipo, x, y, z)`, `sim.ajustarAltura(pontoId, ±cm)`, `sim.chumbarCaixa(pontoId, '4x2'|'4x4'|'octogonal')`,
`sim.tracarEletroduto(de, [{x,y,z}...], ate, diametroMm)` (nós: `'QD'` ou `'cx-<pontoId>'`), `sim.tracadoEmAndamento(de, passagens)`, `sim.exemplo('marcar-pontos'|'caixinhas'|'eletrodutos')`
(instalação correta do banheiro), `sim.comprimentos()` (Dijkstra até o QD),
etapas 5–9: `sim.exemplo('dimensionar'|'fios'|'modulos'|'quadro'|'erros'|'dimensionar-erros'|'montagem-erros')` (`quadro` = banheiro montado e aprovado; `erros` = erros de projeto com a montagem certa; `montagem-erros` = projeto certo e cada regra da montagem errada), `sim.criarCircuito(tipo)`, `sim.atualizarCircuito(id, campos)`, `sim.atribuir(pontoId, cid)`, `sim.potencia(pontoId, va)`, `sim.comando(intId, luzId)`,
`sim.condutor(cid, funcao, cor, secao)`, `sim.puxar(cid)`,
`sim.montagem.fios(onde?)`, `.bornesDaCaixa(cx)`, `.bornesDoQuadro()`, `.colocarModulo(cx, { tipo, correnteA? })`, `.decapar(fio, mm)`, `.ligar(fio, borne)`, `.desligar(fio)`, `.apertar(borne)`, `.fixar(cx)`, `.espelho(cx)`, `.encaixar(componente, posicao)`, `.removerComponente(id)`, `.etiquetar(id, circuitoId|'geral')`, `.tampa(fechada)`, `.pendencias()`, `.verificar()`, `.instalacao()`, `.automatica()` (só dev), `.estado()`, `sim.montagemClose.entrar('cx-<pontoId>'|'quadro')`, `.sair()`, `.ferramenta(id)`, `.desfazer()`, `.estado()` (ferramenta, ponta na mão, alvos na tela em px, centros do trilho, dica), `sim.segurarE(true|false)`, `sim.painel(abrir)`, `sim.disjuntor('geral'|cid)`, `sim.ligarTudo()`, `sim.interruptor(pontoId)`, `sim.efeitos()`, `sim.resultado()`, `sim.finalizar()`, `sim.novaObra()`, `sim.tempo(s)`, `sim.salvarAgora()`, `sim.forcarMira()` (mira e fita sem travar o mouse), `sim.alvo()`, `sim.clicar()`, `sim.remover()`, `sim.rolar(dy)`, `sim.ferramenta(n)`, `sim.concluir()`, `sim.voltar()`.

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
| `src/jogo/estado.js` | Estado central: etapa atual (9 etapas), vista, `instalacao` no formato do motor e `montagem`; `progressoEtapa` e `concluirEtapa`. Sem three.js e sem DOM. |
| `src/jogo/obra.js` | Etapas 2 e 3: superfície (parede/laje) e cômodo pela posição, marcar/ajustar/remover ponto, chumbar/remover caixa. |
| `src/jogo/tracado.js` | Etapa 4: rota ortogonal, traçado (início, passagens, fim), comprimento, grafo e Dijkstra até o quadro. |
| `src/jogo/circuitos.js` | Etapa 5: criar/remover circuito, atribuir ponto, potência, comando interruptor→luz, trajeto e comprimento do circuito no grafo, pendências. |
| `src/jogo/fios.js` | Etapa 6: condutores (função, cor, seção), puxar fios (preenche `eletrodutos[].circuitos`), assinatura do trajeto (mudou → puxar de novo). |
| `src/jogo/montagem.js` | Etapas 7 e 8: pontas de fio (`fiosDaObra`), bornes (`bornesDaCaixa`, `bornesDoQuadro`, `posicaoBorne`), módulos, decape, ligar/apertar, trilho DIN (`encaixarComponente`), etiquetas e tampa, `pendenciasModulos`/`pendenciasQuadro`, `instalacaoMontada` (o instalado para o motor) e `verificarMontagem` (regras `montagem_*`). |
| `src/jogo/teste.js` | Etapa 9: geral/disjuntores/interruptores, `prepararInstalacao` e `resultadoDoTeste` (motor com o instalado + falhas da montagem), `efeitosDoTeste` (o que a cena mostra). |
| `src/jogo/pontuacao.js` | Notas de segurança, custo e tempo, lista de material e custo (módulos, suportes, espelhos e componentes **instalados**; sem trilho, o dimensionado), custo da referência (banheiro montado), `avaliarObra`. |
| `src/jogo/salvamento.js` | Autosave (storage injetado, tudo em try/catch). Versão 3 (assinatura da planta, um save por casa); saves das versões 1 (7 etapas) e 2 são migrados. |
| `src/jogo/normaComodos.js` | Modo livre: `ehModoLivre` (fase sem pedido), mínimos da NBR 5410 por cômodo (`minimoTug`, `minimoLuzVA`, `resumoComodos`) e os avisos do teste. |
| `src/jogo/conferirPlanta.js` | Casa editada depois da elétrica: tira o que ficou fora da planta nova. |
| `src/partida.js` | Uma partida (estado, cena, HUD, painéis, interação, close, som, toque, autosave e `sim`) para qualquer fase: banheiro e casa. |
| `src/jogo/exemplo.js` | Instalação correta do banheiro (e uma com erros) montada pelas mesmas funções da interface (testes, `sim.exemplo`, QA e custo de referência); `modulosExemplo`/`quadroExemplo` (montagem certa de qualquer circuito puxado), `montarExemploMontado`, `montarExemploMontagemComErros`. |
| `src/interacao.js` | Mouse/teclado → ações das etapas; entrega ao HUD o que mostrar. Sem three.js. |
| `src/cena/eletrica.js` | Desenha pontos, caixas e eletrodutos a partir do estado; mira (raycast), fita 3D e prévia do traçado; símbolos na planta; eletroduto aquecendo. |
| `src/cena/teste3d.js` | Disjuntores e DR (próprio ou geral) no quadro, pontas de fio, espelhos de tomada/interruptor, lâmpada, chuveiro (água, brasa, faísca) e efeitos do teste (estalo, faísca, marcadores). |
| `src/cena/` | three.js: `planta.js` e `colisao.js` (puros, em cm), `construir.js` (obra), `texturas.js` (canvas), `materiais.js`, `controles.js` (PointerLockControls + WASD), `vistaPlanta.js` (câmera ortográfica, cotas), `index.js` (renderer e laço). |
| `src/cena/moveis.js` | Biblioteca paramétrica de móveis, louças, porta/janelas e objetos de obra (cm → m, origem no chão, geometria fundida por material e em cache). Ver "Visual e biblioteca de móveis". |
| `src/cena/qualidade.js` | Perfis `alta`, `media` e `baixa` e a escolha automática pela GPU/memória/núcleos (`detectarPerfil`). `resolucao.js`: escala dinâmica do pixelRatio; `sobDemanda.js`: assinatura da cena (render só quando algo muda); `recorte.js`: boca das caixas recortada na malha. Ver `docs/DESEMPENHO.md`. |
| `catalogo.html`, `src/catalogo.js` | Catálogo de móveis só para dev (`npm run dev` → `/catalogo.html`); não entra no build. |
| `src/ui/` | HUD em HTML/CSS, tela inicial (Treino: banheiro / Construir casa), prancheta, bancada, resultado e contador de FPS. Não conhece three.js. |
| `src/jogo/planta/` | Planta baixa pura (geometria, análise, mobília, projeto, fase, modelos, armazenamento). Ver "Editor de planta". |
| `src/editor/` | Editor de planta: `editor.js` (DOM, ponteiro, teclado), `desenho.js` (canvas 2D), `vista.js` (zoom/pan, puro), `listaProjetos.js`. |
| `src/casa/modoCasa.js` | Lista → editor → casa 3D (uma partida em modo livre) e de volta. |
| `src/main.js` | Tela inicial, banheiro (uma partida) e Construir casa. |
| `VALIDACAO.md` | Valores que ainda precisam ser validados pelo Kauan. |

## Visual e biblioteca de móveis

- **Texturas** (`texturas.js`): geradas em canvas (cache por tipo; prévia de 1/8 na hora e a completa num worker, `texturasWorker.js`, sem travar a abertura; geradores puros em `texturasGerar.js`), com cor + normal + ORM (R = oclusão, G = rugosidade), sem emenda e em escala física (`tamM`; a geometria usa UV em metros). Tipos: `reboco`, `chapisco`, `bloco` (cerâmico aparente 29×19 com estrias, junta de 1 cm recuada, cor por bloco, quina lascada e borra de argamassa; 1,20×0,80 m a 8 px/cm, ⅔ disso nas qualidades `media` e `baixa`; tom variando por bloco no shader para a repetição não aparecer), `blocoFurado` (variante com os furos para fora), `blocoEstriado` (o antigo), `concreto` (laje com chapas de forma 1,22×2,44 m), `contrapiso` (sarrafeado), `azulejo` (30×60 com rejunte), `porcelanato` (60×60), `madeira`, `granito`, `tecido`.
- **Materiais** (`materiais.js`): `criarMateriais()` (um objeto só, compartilhado), `configurarAOCantos(fase)` (AO falso de canto no shader pela posição no mundo e os retângulos dos cômodos) e `definirAmbiente(renderer)` (reflexo genérico em louça, metais e vidro).
- **Luz** (`index.js`): ACES + sRGB, `HemisphereLight` suave e duas lâmpadas de obra penduradas (bulbo, bocal e fio da gambiarra visíveis, fora da mira). Sombra só da lâmpada do banheiro, só em `alta`, recalculada só quando a obra muda (`shadowMap.autoUpdate = false`). Qualidade: `?qualidade=alta|media|baixa` manda; sem isso o perfil sai da GPU (`WEBGL_debug_renderer_info`: Intel HD 2000/2500/3000, Mali-G5x, Adreno 5xx, software → `baixa`; HD 4000, Mali-G57+, Adreno 618+ → `media`), de `deviceMemory` e `hardwareConcurrency`. A resolução se ajusta sozinha (pixelRatio de 0,6 até o máximo do perfil, mirando 30/45/60 FPS) e o quadro só é desenhado quando algo muda na cena. `criarCena({ ..., qualidade })` aceita o nome; `cena.desempenho.info()` mostra perfil, motivo, GPU e escala.
- **Banheiro**: paredes fundidas por acabamento (obra antes do reboco: **bloco aparente** em todas as faces, `PAREDE_SEM_ACABAMENTO` em `construir.js`; chapisco na divisória do lado do corredor; na casa o que viria rebocado também fica no bloco), azulejo e porcelanato no box, laje de concreto, porta de madeira aberta 90° (a folha colide). Nada solto no chão da obra (rodada 29). `construirObra` devolve também `obstaculos` (cm) extras.
- **Biblioteca** (`moveis.js`), parâmetros em cm, frente para +z, origem no chão no meio da face de trás (exceções no cabeçalho do arquivo):
  `vasoSanitario({larguraCm=37, profundidadeCm=65, alturaCm=78})`, `lavatorio({larguraCm=60, profundidadeCm=50, alturaCm=85, espessuraCm=3})`, `chuveiro({alturaCm=220, bracoCm=30})`, `boxVidro({larguraCm=90, profundidadeCm=90, alturaCm=190, soleiraCm=3})` (origem no canto), `ralo({ladoCm=15})`,
  `porta({larguraCm=80, alturaCm=210, espessuraParedeCm=15, aberturaGraus=90, dobradica='esquerda'|'direita', vaoCm})`, `janelaBasculante({larguraCm=60, alturaCm=60, peitorilCm=150, espessuraParedeCm=15, aberturaGraus=25})`, `janelaCorrer({larguraCm=120, alturaCm=100, peitorilCm=110, espessuraParedeCm=15, aberta=0.4})` (porta e janelas: origem no meio do vão, centro da parede, parede ao longo de x),
  `piaCozinha({larguraCm=120, profundidadeCm=55, alturaCm=90})`, `fogao({larguraCm=52, profundidadeCm=60, alturaCm=85})`, `geladeira({larguraCm=70, profundidadeCm=70, alturaCm=180})`, `armarioAereo({larguraCm=120, alturaCm=60, profundidadeCm=33, alturaInstalacaoCm=150})`,
  `camaCasal({larguraCm=138, comprimentoCm=188, alturaCm=58})`, `guardaRoupa({larguraCm=160, profundidadeCm=55, alturaCm=220, portas=3})`, `sofa({larguraCm=200, profundidadeCm=90, alturaCm=85, lugares=3})`, `rackTv({larguraCm=160, profundidadeCm=40, alturaCm=50, polegadas=50})`,
  `tanque({larguraCm=60, profundidadeCm=55, alturaCm=85})`, `maquinaLavar({larguraCm=56, profundidadeCm=60, alturaCm=98})`, `escadaAbrir({alturaCm=150, degraus=4})`, `balde({diametroCm=32, alturaCm=26, cheio=0.55})`, `sacosCimento({quantidade=2})`, `lampadaPendente({fioCm=45})` (origem no gancho do teto).
  Utilitários: `colocar(obj, {x, z, y, girarGraus})` (cm; 0° = frente para +z, 90° = frente para +x), `obstaculosNoMundo(obj, id)` (retângulos de colisão em cm), `sombrasDeContato(objetos)` (uma malha com as manchas de contato no piso), `CATALOGO` (lista nome/cômodo/criar).
  Cada objeto traz `userData = { tipo, params, pegada, alturaCm, baseCm, obstaculos }`.
- **Caixas chumbadas** (`eletrica.js`): caixa 3D de `pecas.js` com o remendo de argamassa; a parede (e o azulejo e a laje) some dentro da boca (`definirAberturas` em `materiais.js`: a face é recortada de verdade na malha por `recorte.js`, sem limite de caixas), então o copo, as orelhas e os knockouts aparecem com profundidade de verdade. Rasgo escuro no bloco sob cada trecho de eletroduto na parede; corrugado com anéis em relevo (normal map), cores do item 23 do `VALIDACAO.md`.
- **Peças elétricas** (`pecas.js`, cm → m, geometria fundida por material e em cache, partes animáveis): `trilhoDin({modulos})`, `disjuntorDin({polos, correnteA, curva})`, `drBipolar({correnteA, sensibilidadeMa})`, `dps({kA})`, `barramento({tipo:'terra'|'neutro', furos})`, `quadroDistribuicao({modulos=12, larguraCm, alturaCm, profundidadeCm})` (+ `encaixarNoQuadro`, `pontoDoModelo`, `POSICAO_GERAL`), `caixaEmbutir({tipo:'4x2'|'4x4'|'octogonal', chumbada})` (cor única em `COR_CAIXA`), `suporte({tipo})`, `moduloTomada({correnteA})`, `moduloInterruptor({tipo:'simples'|'paralelo'})`, `espelho({tipo})`, `bocalLampada({acesa})`, `pontaDeFio({cor, secaoMm2, comprimentoCm, decapeMm})`, `fioCurvo({de, ate, dirDe, dirAte, cor, secaoMm2, decapeMm})`, `chaveDeFenda()`, `alicateDesencapador()`. Estado/animação: `ligarDisjuntor`, `ligarInterruptor`, `apertarBorne`, `apertarBotaoTeste`, `acenderLampada`, `definirEtiqueta`, `abrirPorta`, `definirTampa`, `destacarCaixa`, `animarPecas(raiz, dt)`, `bornesNoMundo(peca)`. Bornes em `userData.bornes[nome] = { pos, dir, parafuso }` com os nomes do contrato (`docs/MONTAGEM.md`); referenciais no cabeçalho do arquivo (quadro: mm a partir da ponta esquerda do trilho, como `src/jogo/montagem.js`). Catálogo: `/catalogo.html?pecas` (setas ← → ou ◀ ▶; `catalogo.peca(i)`).
- **Close** (`close.js`, ligado em `criarCena` como `cena.close`): `entrar(alvo, opcoes)` (Object3D ou `{ pos cm | centro m, normal, raioCm }`; transição de 0,5 s, solta o pointer lock), `sair()` (volta exatamente e trava o mouse de novo no PC), órbita ±25° (arrastar), zoom (roda / pinça) sem atravessar parede, `escolher(x, y)`, `arrastar.iniciar/mover/soltar` com encaixe, `ferramenta('chave'|'desencapador'|'mao'|null)` (gizmo que segue o cursor/dedo), `animarFerramenta`, eventos `ao('toque'|'pressionar'|'soltar'|'entrou'|'saiu'|'tecla', fn)`. Enquanto ativo a mira do jogo é `null` e o close fica com o teclado (Esc sai). Dev: `sim.close.demo('quadro'|'caixa')`, `sim.close.sair()`, `sim.close.estado()`; e2e: `node testes/e2e/close.e2e.mjs [url] [pasta]`.
- **Montagem em close** (etapas 7 e 8): `src/cena/montagem3d.js` desenha cada caixa com fios e o quadro (`quadroDistribuicao` na posição de `fase.geometria.quadro`, porta aberta a 172°) sempre a partir de `estado.montagem` (descrição pura em `src/jogo/montagemVista.js`); `src/montagemClose.js` liga os eventos do close (`pressionar`/`soltar`/`toque`/`cancelar`) às funções puras de `montagem.js` com desfazer; `src/ui/closeLogica.js` (Vitest) decide alvo do toque, ação de cada ferramenta, mm do decape, encaixe no trilho, dica e inventário; `src/ui/closeUi.js` é a barra (ferramentas, inventário com preço, ações), dica, pendências, medidor do decape, etiquetas e marcadores. O close ganhou pan (botão direito/Shift ou dois dedos) e enquadra a peça no meio da área livre entre as barras. Etapa 9: o quadro do teste mostra os componentes **instalados** no trilho. e2e: `node testes/e2e/montagem.e2e.mjs [url] [pasta|-] [pc|toque|ambos]`.
- **Som** (`som.js`, Web Audio sintetizado, nada de arquivo): `som.tocar('encaixe'|'catraca'|'disjuntorLiga'|'disjuntorDesarma'|'lampada'|'faisca'|'rasgar'|'chumbar'|'passo'|'interruptor')`, `som.loop('rasgar').parar()`, `som.mudo`. Liga no primeiro gesto; botão de mudo no topo do HUD (`src/ui/botaoMudo.js`, salvo em `localStorage` com try/catch). `src/somDoJogo.js` liga os sons ao estado: rasgar enquanto segura E na etapa 3, batida + poeira (`cena.efeitos.poeira`) ao chumbar, estalo do disjuntor, desarme + faísca, lâmpada e interruptor no teste. Dev: `sim.som.tocar(nome)`, `sim.som.passos(true)`.
- **Teste**: a lâmpada é o bocal + bulbo de `pecas.js` (vidro com reflexo apagada; emissivo + halo aditivo acesa) e a luz do cômodo acende; tomada/interruptor aparecem montados (suporte, módulo e espelho do tamanho da caixa).

## Modelo de dados

Coordenadas em cm. Piso no plano **x/z**, **y para cima** (mesma convenção do three.js).
Na cena 3D, **1 unidade = 1 m**: `src/cena/construir.js` converte com `CM = 0,01`. Colisão e planta trabalham em cm.

```js
Instalacao = {
  pontos: [{ id, tipo: 'tomada'|'interruptor'|'luz'|'chuveiro', comodo, alturaCm,
             posicao: { x, y, z }, potenciaVA, circuitoId }],
  circuitos: [{ id: 'C1'…, nome?, tipo: 'iluminacao'|'tug'|'tue', disjuntorA, temDR, drGeral?, drSensibilidadeMa?,
                secaoMm2, comprimentoM,   // comprimentoM: Dijkstra ate o ponto mais distante, sem sobra
                condutores: [{ funcao: 'fase'|'neutro'|'terra'|'retorno', cor, secaoMm2 }],
                puxado }],                // etapa 6: assinatura do trajeto quando os fios foram puxados
  eletrodutos: [{ id, diametroMm, circuitos: [ids],
                 de, ate, caminho: [{ x, y, z, normal }] }],   // traçado (etapa 4); o motor ignora
  caixas: [{ id: 'cx-<pontoId>', pontoId, tipo: '4x2'|'4x4'|'octogonal' }]   // etapa 3; o motor só usa nos avisos
}
// O ponto marcado pela interface também traz `normal` (para a cena); potenciaVA e circuitoId ficam null até a etapa 5.
// O interruptor guarda `comandaId` (id da luz que ele comanda).
// DR: sem DR (temDR false), DR próprio (temDR true) ou DR geral do quadro (temDR true + drGeral true; o motor só lê temDR, o custo conta o DR geral uma vez).
// estado.teste (etapa 9): { geral, disjuntores: { C1: 'ligado'|'desligado'|'desarmado' }, testados, interruptores, tentativas }; zera ao sair da etapa 9.
// Save (localStorage 'simulador-eletricista:obra'; casa: '…:obra:casa-<projetoId>'): { versao: 3, faseId, salvoEm, tempoS, finalizado, assinaturaFase, estado }.
// Versao 2: igual sem assinaturaFase (migra com assinatura null).
// Versao 1 (7 etapas): etapas 1-6 iguais; quem estava no teste vai para "Ligar módulos"; montagem vazia.

estado.montagem = {                       // etapas 7 e 8 (src/jogo/montagem.js); fora da instalacao
  caixas: { 'cx-<pontoId>': { modulo: null | { tipo: 'tomada'|'interruptor-simples'|'interruptor-paralelo'|'bocal'|'plafon'|'chuveiro', correnteA? },
                              ligacoes: [{ fio, borne, apertado }], decapados: { [fio]: mm }, fixado, espelho } },
  quadro: { trilho: [{ posicao, componente: { id: 'Q1'…, tipo: 'disjuntor'|'dr'|'idr'|'dps', polos?, correnteA?, curva?, sensibilidadeMa? } }],
            ligacoes, decapados, etiquetas: { [componenteId]: circuitoId | 'geral' }, tampa },
}
// Fios (derivados, nao guardados): fiosDaObra -> [{ id: '<circuito>:<funcao>:<i>@<onde>', circuitoId, funcao, indice, cor, secaoMm2, onde: 'quadro'|'cx-<pontoId>', pontoId }]
//   todo condutor tem ponta no quadro (menos o retorno) e na caixa de cada ponto do circuito; i conta so os da mesma funcao.
// Bornes: modulo 'mod:<caixa>:<F|N|PE|L|R|C|R1|R2>'; quadro 'dj:<Qn>:in|out' (1 polo), 'dj:<Qn>:in:1|in:2|out:1|out:2' (2 polos, DR, DDR),
//   'dj:<Qn>:in|pe' (DPS), 'barra-neutro:<n>', 'barra-terra:<n>' (8 furos). Trilho de 12 modulos DIN; o geral ja vem ligado, fora do trilho.
// Pente: o DR alimenta os disjuntores a direita dele ate o proximo DR; o DDR ('idr', 1P+N) protege so o proprio circuito.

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

Regras (`regra`): `secao_minima`, `tipo_circuito`, `circuito_exclusivo`, `disjuntor_desarme`, `disjuntor_sobrecarga`, `fio_aquecimento`,
`disjuntor_comercial`, `secao_tabelada`, `terra_obrigatorio`, `dr_area_molhada`, `cor_condutor`, `altura_ponto`,
`potencia_minima`, `ocupacao_eletroduto`, `eletroduto_tabelado`, `queda_tensao`, `comprimento_circuito`,
`distancia_box`, `pedido_completo`, `condutores_basicos`, `ponto_ligado`, `comodo_ponto`, `referencia_eletroduto`.
Montagem (`verificarMontagem`, somadas em `resultadoDoTeste`; falhas trazem `pontoId` e/ou `circuitoId`): `montagem_aperto`, `montagem_decape`, `montagem_polaridade`,
`montagem_terra`, `montagem_interruptor`, `montagem_curto`, `montagem_disjuntor`, `montagem_dr`, `montagem_modulo`, `montagem_tomada`, `montagem_solto` e o aviso
`montagem_acabamento` (sem espelho/parafuso, sem etiqueta, tampa aberta). Ver `VALIDACAO.md`, seção Montagem.
