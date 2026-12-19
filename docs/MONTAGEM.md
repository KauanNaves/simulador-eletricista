# Montagem em close — contrato da rodada "Job Site"

Referência visual e de jogabilidade: vídeo do jogo *Job Site: Electrician* (Instagram @jobsitelectriciangame).
**Não copiamos nome, logo nem arte** deles: copiamos o *tipo de experiência*.

O que o vídeo mostra, em ordem:
1. Parede de **bloco cerâmico aparente** (furos horizontais), caixinhas 4×2 chumbadas com argamassa em volta.
2. **Eletroduto corrugado** subindo pela parede e entrando na caixa e no quadro.
3. **Quadro de distribuição** aberto em close: trilho DIN, barramento de terra (verde) e de neutro (azul),
   eletrodutos entrando por baixo com os fios saindo.
4. O fio verde-amarelo entra no borne do barramento; azul e preto vão para o disjuntor.
5. **Módulo de interruptor** encaixado na caixa; os fios entram nos bornes de trás.
6. **Disjuntor C10** encaixado no trilho; **chave de fenda vermelha** aperta o parafuso do borne.
7. Tampa do quadro fechada, **etiqueta "LIGHT"** no disjuntor; liga o disjuntor (verde → vermelho = ligado)
   e a **lâmpada acende** na parede.

Tudo em close, um passo de cada vez, com som e animação de encaixe ("satisfatório").

## Princípios (valem para todos os agentes)

- **Sempre jogável.** Cada ramo só entra na `main` com `npm test` e `npx vite build` passando e o banheiro
  jogável do início ao fim (inclusive pelo `sim.exemplo(...)`). A `main` publica sozinha no GitHub Pages.
- **PC primeiro, celular também.** Toda interação nova funciona com mouse e com toque (Pointer Events,
  botões ≥ 44 px, sem hover obrigatório). Nada vem de CDN (o PWA funciona offline).
- **Lógica pura separada da cena**, como já é no projeto: `src/jogo/` sem three.js e sem DOM, testada no Vitest;
  `src/cena/` desenha; `src/ui/` é HTML/CSS. Valores de norma e catálogo ficam em `regras/regras.json`.
- **Nada novo de norma sem ir para `VALIDACAO.md`** (o Kauan valida as regras elétricas).
- Português nos nomes, comentários e textos (sem acento no código, como o resto do projeto).
- Não quebrar saves antigos: `salvamento.js` migra o estado (etapas novas começam vazias).

## Etapas (de 7 para 9)

| # | id | nome | novo? |
|---|---|---|---|
| 1 | `pedido` | Pedido do cliente | |
| 2 | `marcar-pontos` | Marcar pontos | |
| 3 | `caixinhas` | Caixinhas | |
| 4 | `eletrodutos` | Eletrodutos | |
| 5 | `dimensionar` | Dimensionar (prancheta) | |
| 6 | `fios` | Passar fios | |
| 7 | `modulos` | **Ligar módulos** (tomadas, interruptores, ponto de luz, chuveiro) | sim |
| 8 | `quadro` | **Montar quadro** | sim |
| 9 | `testar` | Testar | |

Na etapa 6 os fios já saem puxados como hoje (pontas soltas nas caixas e no quadro). As etapas 7 e 8
transformam essas pontas em ligações reais. No 3D, o jogador anda até uma caixa ou o quadro e usa **Usar**
(clique/E/botão de toque) para entrar no **close**; **Esc / botão Voltar** sai do close.

## Modelo puro: `src/jogo/montagem.js`

```js
estado.montagem = {
  caixas: {                       // chave: id da caixa ('cx-<pontoId>')
    'cx-p1': {
      modulo: null | { tipo, correnteA? },   // ver catalogo.modulos
      ligacoes: [{ fio, borne, apertado }],  // fio: id do fio; borne: id do borne do modulo
      decapados: { [fio]: mm },              // quanto descascou (0 = nao descascou)
      fixado: false,                         // modulo parafusado no suporte/caixa
      espelho: false,                        // espelho encaixado
    },
  },
  quadro: {
    trilho: [{ posicao, componente }],       // posicao: modulo DIN (0..n-1); componente do catalogo
    ligacoes: [{ fio, borne, apertado }],
    decapados: { [fio]: mm },
    etiquetas: { [componenteId]: circuitoId | 'geral' },
    tampa: false,
  },
}
```

### Fios (derivados, não guardados)
`fiosDaObra(estado, fase)` gera, a partir dos circuitos com fios puxados (etapa 6), a lista de **pontas**:
`{ id, circuitoId, funcao: 'fase'|'neutro'|'terra'|'retorno', cor, secaoMm2, onde: 'quadro' | 'cx-<pontoId>' }`.
Id estável: `<circuitoId>:<funcao>:<indice do condutor>@<onde>` (ex.: `C1:fase:0@quadro`, `C1:fase:0@cx-p3`).
Uma mesma ponta numa caixa de passagem que segue para outra caixa aparece em cada caixa onde termina.

### Bornes (derivados do componente)
- Módulos (`catalogo.modulos`): `tomada` (10 A / 20 A, 2P+T: bornes `F`, `N`, `PE`), `interruptor-simples`
  (`L`, `R`), `interruptor-paralelo` (`C`, `R1`, `R2`), `bocal` (`F`/`R`, `N`), `chuveiro`
  (bornes `F`, `N`, `PE` — no 220 V F/F conforme a fase da obra), `plafon` (opcional).
  Id do borne: `mod:<idCaixa>:<nome>`.
- Quadro (`catalogo.quadro`): `disjuntor` (polos 1/2, `correnteA` da lista comercial, curva `B`|`C`),
  `dr` (bipolar, 25/40/63 A, 30 mA), `idr`, `dps`; barramentos fixos `barra-terra` e `barra-neutro`
  (furos numerados). Ids: `dj:<componenteId>:in[:polo]`, `dj:<componenteId>:out[:polo]`,
  `barra-terra:<n>`, `barra-neutro:<n>`. A alimentação (fios da concessionária/geral) já chega ligada no geral.

### Funções puras (todas devolvem estado novo)
`colocarModulo`, `removerModulo`, `decapar(fio, mm)`, `ligar(fio, borne)`, `desligar(fio)`, `apertar(borne)`,
`fixarModulo`, `encaixarEspelho`, `encaixarComponente(componente, posicao)`, `removerComponente`,
`etiquetar(componenteId, circuitoId)`, `fecharTampa`, `abrirTampa`,
`pendenciasModulos(estado, fase)`, `pendenciasQuadro(estado, fase)` (para o `progressoEtapa`),
`verificarMontagem(estado, fase, regras)` → falhas no **mesmo formato do motor**
(`{ tipo, circuitoId|pontoId, regra, mensagem }`), somadas ao resultado em `resultadoDoTeste`.

### Regras da montagem (vão para `VALIDACAO.md`)
| Situação | tipo | regra |
|---|---|---|
| Borne não apertado | `aquecimento` (mau contato) | `montagem_aperto` |
| Fio não descascado / descascado demais (cobre exposto fora do borne) | `aquecimento` / `choque` | `montagem_decape` |
| Fase no borne do neutro (tomada invertida) | `fora_da_norma` | `montagem_polaridade` |
| Terra fora do PE / fora da barra de terra | `choque` | `montagem_terra` |
| Neutro passando pelo interruptor (retorno errado) | `fora_da_norma` | `montagem_interruptor` |
| Fase e neutro no mesmo borne / curto | `desarme` | `montagem_curto` |
| Circuito sem disjuntor no quadro ou fio de outro circuito no disjuntor | `incompleto` | `montagem_disjuntor` |
| Disjuntor instalado diferente do dimensionado (A, curva, polos) | usa o **instalado** no motor | — |
| DR exigido e não instalado / circuito não passa pelo DR | `choque` | `dr_area_molhada` (já existe) |
| Módulo errado para o ponto (interruptor na caixa da tomada) | `incompleto` | `montagem_modulo` |
| Tomada 10 A em circuito/aparelho que pede 20 A | `fora_da_norma` | `montagem_tomada` |
| Sem espelho / sem tampa / sem etiqueta | aviso `boa_pratica` | `montagem_acabamento` |

Valores (decape ideal 10–12 mm, folga) em `regras.json` → `montagem`.

O teste (etapa 9) usa os componentes **instalados** (`instalacaoMontada(estado, fase)` sobrescreve
`disjuntorA`, `temDR` e curva dos circuitos com o que está no trilho) e só depois chama o motor.

`exemplo.js` ganha `exemplo('modulos')` e `exemplo('quadro')` (montagem correta do banheiro) e
`exemplo('montagem-erros')`, montados pelas mesmas funções — a fixture de referência continua aprovada.

## Close (cena): `src/cena/close.js`
Câmera que sai da primeira pessoa e vai, com transição suave (~0,5 s), para enquadrar um alvo (caixa ou
quadro) de frente; órbita limitada (±25°) e zoom (pinça/roda) sem atravessar a parede; raycast de peças
(`escolher(xTela, yTela)`), arrastar com encaixe (`arrastar`) e um "gizmo" de ferramenta na mão
(chave de fenda, alicate desencapador). Ao sair, volta exatamente para onde o jogador estava.
API: `criarClose({ cena, camera, renderer })` → `{ entrar(alvo3d, opcoes), sair(), ativo, escolher, ... }`.

## UI do close
Barra inferior com **peças** (inventário do catálogo com preço) e **ferramentas** (mão, desencapador,
chave de fenda, etiqueta). Fluxo de um fio: tocar na ponta → (desencapador) descascar → tocar no borne →
o fio vai até o borne numa curva → (chave de fenda) segurar/tocar para apertar (som de catraca, o
parafuso desce). Peças do trilho se arrastam e encaixam com estalo. Tudo com botões grandes no celular.

## Implementado na rodada 2 (`rodada2-close`)
- `src/cena/montagem3d.js`: caixas com fios e quadro desenhados a partir de `estado.montagem` (via
  `src/jogo/montagemVista.js`); nada fixo no banheiro: quadro de `fase.geometria.quadro` (posição, parede,
  `voltadoPara`, tamanho), caixas de `estado.instalacao` em qualquer parede ou laje, qualquer número de pontas
  (o trilho tem os 12 módulos de `QUADRO_PADRAO`).
- `src/montagemClose.js` (controlador sem three.js) + `src/ui/closeLogica.js` (puro, Vitest) + `src/ui/closeUi.js` (DOM).
- Gestos: toque = ação da ferramenta; segurar Desencapador = decape ao vivo (10 mm/s); segurar Chave = aperto
  (0,6 s, catraca); arrastar ponta → borne; arrastar item/componente → trilho (fora = tira). Desfazer por pilha.
- Etapa 9: `teste3d.js` mostra o trilho instalado (DR de vários circuitos acompanha o geral; circuito sem
  disjuntor aparece como "sem DJ" para o teste poder terminar).

## Visual e som
- Parede da obra (fase de treino e casa, antes do reboco): **bloco cerâmico aparente** com furos e junta;
  caixinha chumbada com mancha de argamassa; rasgo para o eletroduto.
- Caixinha 4×2/4×4 com orelhas de parafuso e entradas; eletroduto corrugado com anéis em relevo; módulos,
  suporte e espelho em escala real; disjuntor com alavanca, janela de estado, parafusos dos bornes.
- `src/cena/som.js` (Web Audio, sintetizado, sem arquivos): encaixe, catraca do parafuso, estalo do disjuntor,
  zumbido de lâmpada, faísca, rasgar parede. Respeita um botão de mudo (salvo em localStorage, try/catch).
- Lâmpada que acende com brilho (sprite/emissivo) e luz de verdade no cômodo.
