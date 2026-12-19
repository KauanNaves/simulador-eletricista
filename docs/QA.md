# QA independente — rodada 4 (`rodada4-qa`, a partir da main 1fc8a15)

Script único: `testes/e2e/qa.e2e.mjs pc|toque|pwa [url] [pasta-capturas|-] [secoes]` (Chrome de software, Playwright + CDP).
Verificação pelo estado (`?dev=1`: `sim.jogo`, `sim.montagem`, `sim.resultado()`, `sim.montagemClose`) e pelo DOM.
O Playwright não trava o ponteiro, então a mira é forçada (`sim.forcarMira`) e o clique com o mouse travado vira
`sim.clicar()`, a mesma `interacao.primaria()` do `mousedown`. Teclas (1–4, E, Q, Enter, Esc), botões, selects da
prancheta, carretéis da bancada e todos os gestos do close são eventos reais.

## Resultado por cenário

| Cenário | Resultado |
|---|---|
| `pc` / banheiro (1366×768) | **116 ok, 0 falhas** depois da correção 1. Na 1ª rodada: recarregar no meio da etapa 7 perdeu o espelho da caixa (bug 1) |
| `pc` / casa | **2 falhas**, as duas do bug 2 (móvel na frente da parede). O resto passou |
| `toque` (844×390) | **tudo ok** (2 ajustes no próprio script, abaixo) |
| `pwa` (`vite build` + `vite preview`) | **tudo ok** |
| `npm test` | 19 arquivos, **351/351** |
| `npx vite build` | ok (precache de 20 entradas) |

## Bugs

### Bloqueia
Nenhum encontrado.

### Atrapalha
1. **Recarregar a página perdia o trabalho recente** (CORRIGIDO, commit `8df29e8`). O autosave só rodava na troca de
   etapa e a cada 30 s. Para reproduzir: na etapa 7, monte uma caixa (espelho por último) e recarregue logo depois.
   Em "Continuar obra" a caixa volta sem espelho, e o teste passa a dar o aviso `montagem_acabamento`. No celular, o
   mesmo acontece quando o app vai para o fundo e é morto. Arquivo: `src/partida.js`. Agora também salva em `pagehide`
   e em `visibilitychange` (hidden).
2. **Na casa, a mobília automática tapa a mira na parede.** O cursor diz "Mire numa parede ou na laje." mesmo com
   a mira na parede, e o clique não faz nada.
   - Chuveiro: o modelo da ducha fica no meio da parede mais comprida do box, a 230 cm, que é justamente onde o
     jogador põe o ponto. Para reproduzir: banheiro com box 90×90 no canto NE (planta do QA), etapa 2, ferramenta 4,
     mira em (592,5; 220; 52,5). O alvo vem como `outro`, e só funciona a ~25 cm para o lado.
   - Tomada atrás do rack da TV (`rackTv`, 125 cm), que é o lugar típico da tomada da TV.
   Arquivos prováveis: `src/cena/eletrica.js:190` (o que não é parede/quadro vira `{ tipo: 'outro' }`),
   `src/interacao.js:525` e a mensagem, `src/jogo/planta/mobilia.js` (posição do chuveiro). Sugestão: na etapa 2,
   ignorar os móveis no raycast, ou pelo menos avisar "tem um móvel na frente".
3. **No celular, as pontas no close do quadro se amontoam.** As 9 pontas ficam juntas embaixo do quadro, com uns
   29 px CSS entre elas. Os rótulos (C1 F, C1 ⏚, C2 N…) se sobrepõem uns aos outros e aos círculos, e é difícil
   tocar na ponta certa (o contrato pede alvos grandes no celular). Para reproduzir: 844×390, etapa 8, Usar no
   quadro com os 3 circuitos puxados. Arquivos: `src/cena/montagem3d.js` (onde as pontas saem) e
   `src/ui/closeUi.js` (rótulos).
4. **Prancheta no celular deitado: a seção Circuitos fica fora da tela.** Os botões "+ Iluminação / + TUG / + TUE"
   ficam abaixo da dobra (y = 448 numa tela de 390). Estão dentro da rolagem de `.pc-corpo`, que tem uma coluna só,
   e nada indica que tem mais coisa embaixo. A primeira coisa que o jogador vê são selects "Crie um circuito" sem
   o botão para criar. Arquivos: `src/ui/estilo.css` (`.pc-corpo`) e `src/ui/prancheta.js`.

### Cosmético
5. **O aviso de planta editada contava 0 eletrodutos** (CORRIGIDO, commit `05697b7`). Dizia "2 ponto(s) e
   0 eletroduto(s) saíram" quando os 2 eletrodutos das caixas removidas também tinham saído, porque só contava os que
   saíam do quadro antigo. Arquivo: `src/partida.js`.
6. **O rótulo "Desencapador" vaza do botão** da ferramenta no close em 844×390. Arquivos: `src/ui/closeUi.js` e
   `estilo.css`.
7. **O último item do inventário do quadro fica cortado** pelo botão "Fechar tampa" no celular ("1P C40 R$ 26,0…").
   Provavelmente a lista rola, mas nada mostra isso.
8. **No zoom máximo do close de uma caixa, a ponta e o borne não cabem juntos na tela** (os bornes ficam com y < 0).
   Para arrastar é preciso afastar antes. É mais decisão de projeto do que bug.

### Notas de dev (não são do jogador)
- `sim.exemplo(...)` aplicado numa obra que já tem pontos estraga o estado: os fios não puxam e o close diz "Essa
  caixa não tem fios". Só faz sentido a partir de uma obra vazia.
- `montagemClose.estado().alvos` também lista alvos fora da tela.

## O que funcionou
- **Banheiro, jogado inteiro como jogador**, sem `sim.exemplo` e sem montagem automática:
  - pedido → Começar;
  - 4 pontos pela mira, todos a 0,0 cm do alvo;
  - caixinhas segurando E;
  - 4 eletrodutos pela mira, um deles com passagem na laje;
  - prancheta pelo DOM: 3 circuitos, potências, comando, seção, disjuntor e DR geral;
  - bancada pelo DOM: condutores, cores e seções;
  - fios puxados segurando E no quadro;
  - etapa 7 em close nas 4 caixas: módulo, decape de 11 mm segurando, borne, aperto com a chave, parafusar e espelho;
  - etapa 8: DR e 3 disjuntores arrastados até o trilho, 9 fios ligados, 4 etiquetas e a tampa;
  - etapa 9: teste aprovado, lâmpada acesa, e o Enter abre o resultado (nota 98).
- **Erros de propósito**, todos acusados:
  - fio com 3 mm descascados → `montagem_decape`;
  - borne frouxo → `montagem_aperto`;
  - neutro no interruptor → `montagem_interruptor` e `montagem_curto`;
  - disjuntor de 32 A no fio de 1,5 mm² → `fio_aquecimento`, com "o disjuntor de 32 A é maior do que o fio de
    1,5 mm² aguenta (17,5 A)". O motor usa o disjuntor **instalado**;
  - sem DR → `dr_area_molhada`.
  A obra volta aprovada quando se restaura o estado.
- **Modo livre:**
  - planta nova desenhada por cliques no editor: contorno ponto a ponto, parede interna de 12, sala em L
    (2 retângulos), banheiro com box, 2 portas, basculante, janela de correr e quadro. Zero pendências, também no
    toque;
  - Construir abre o Modo livre;
  - pontos pela mira: luz e interruptor na sala e no banheiro, 3 TUG e o chuveiro;
  - 8 eletrodutos e 4 circuitos, com o chuveiro em circuito próprio e todos no DR geral;
  - montagem com DR. Teste aprovado, com as 2 lâmpadas acesas;
  - sem o DR, o teste acusa `dr_area_molhada` em C2, C3 e C4.
- **Editar a planta:**
  - uma janela nova na sala mantém toda a elétrica (etapa, pontos, eletrodutos e trilho);
  - empurrar 40 cm a parede leste (arrastando o vértice) tira os pontos dela (tomada e chuveiro) com as caixas e
    os eletrodutos, volta para Marcar pontos e mostra o aviso.
- **Salvar e carregar:**
  - banheiro: "Continuar obra" volta na etapa 7 com a caixa montada (depois da correção 1);
  - casa: recarregar no meio de Marcar pontos, depois Construir casa → Abrir → Construir, volta com os 4 pontos.
- **PWA:**
  - manifest com `orientation: landscape` e ícones 192, 512 e maskable 512 (todos servidos como PNG);
  - o service worker fica ativo e controla a página;
  - offline (CDP) a tela inicial abre, o banheiro inicia e "Construir casa" (import dinâmico) abre.
- **Toque 844×390:**
  - tela inicial, pedido e o HUD das etapas 2 a 9 com todos os botões dentro da tela, ≥ 44 px e sem sobreposição;
  - na prancheta e na bancada o rodapé (Concluir) fica alcançável e os controles têm ≥ 36 px;
  - no close: Usar entra; a pinça aproxima (0,358 → 0,143 m, no mínimo); o arraste orbita, limitado a −25°;
    arrastar a ponta até o borne liga o fio; segurar a chave aperta;
  - no quadro as 12 posições do trilho estão na tela e arrastar o disjuntor até o trilho funciona;
  - os botões do editor ficam dentro da tela, com ≥ 44 px e sem rolagem da página.
- **Desempenho:** `sim.cena.desempenho.info()` escolheu o perfil `baixa`, motivo "renderizacao por software"
  (llvmpipe).
- Close: ao sair, a câmera volta exatamente para a posição e o yaw de antes. O mudo fica salvo em `localStorage`.

## Contrato (`docs/MONTAGEM.md` + README) × o que existe
- Existem todas as funções puras de `montagem.js` listadas, `fiosDaObra`, `instalacaoMontada`, os bornes
  `dj:<id>:in[:polo]`/`out[:polo]` e as barras. No catálogo estão `interruptor-paralelo`, `plafon`, `idr`, `dps` e
  o DR.
- Todas as regras `montagem_*` da tabela existem no código e no `VALIDACAO.md`. As regras do motor
  (`fio_aquecimento`, `queda_tensao`…) aparecem no `VALIDACAO.md` só em texto, sem o id.
- Sons (encaixe, catraca, estalo/disjuntor, lâmpada, faísca, rasgar), migração de save v1→v2/v3, tela cheia e
  paisagem no celular, `sim.cena.desempenho.info()`: tudo existe.
- **Prometido e não cumprido de todo:**
  - "botões ≥ 44 px / tudo com botões grandes no celular": vale para os botões, mas não para os alvos das pontas no
    close do quadro (bug 3) nem para o rótulo do Desencapador (bug 6);
  - "Etapas 7 e 8 em qualquer caixa da casa": funcionam, mas na casa a mobília impede marcar certos pontos
    (bug 2).
- Não conferido nesta rodada:
  - "toque no item e depois no trilho" (alternativa ao arrastar);
  - interruptor paralelo usado como simples;
  - "sem DJ" no quadro do teste;
  - P (pedido) e M (planta).

## Limitações desta rodada
- Etapas 3 a 6 e a montagem da **casa** foram feitas por código (`sim.*`, `sim.montagem.*`). O caminho pela
  interface foi coberto no banheiro. Na casa, só o close de uma caixa e a marcação pela mira foram reais.
- O limite era de 6 capturas e foram feitas 9: as reexecuções repetiram 3 capturas. Elas não foram para o
  repositório.
- Ajustes no script durante a rodada (não são bugs do jogo):
  - recolocar a obra vazia antes de cada `sim.exemplo` no cenário de toque;
  - voltar ao enquadramento inicial antes de arrastar a ponta.
