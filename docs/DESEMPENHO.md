# Desempenho

Alvos: PC do dono (Intel Core i3-3220, Intel HD Graphics 2500, 8 GB, Chrome no Debian) e Android intermediário como PWA.
Medição: `testes/e2e/desempenho.e2e.mjs` (Chrome headless em `/usr/bin/google-chrome`).

```
npx vite build && npx vite preview --port 4173 &
node testes/e2e/desempenho.e2e.mjs http://localhost:4173/?dev=1 saida.json docs/capturas/desempenho depois
# MODOS=swiftshader,padrao PERFIS=alta,media,baixa TELAS=1366,844 CENAS=parede,teste,close,casa SEGUNDOS=4
# DINAMICA=0 (sem a medida com escala dinamica) CAPTURAS=baixa-parede-1366,...
```

Cenas: **parede** (etapa 3, olhando a parede da pia com a caixa da tomada), **teste** (etapa 9, banheiro montado, tudo
ligado, luz acesa, chuveiro com água), **close** (`sim.close.demo('quadro')`), **casa** (casa modelo 2 quartos,
andando em círculo na sala). Telas: 1366×768 (mouse) e 844×390 (toque, dpr 2).

> **Os números abaixo são de renderização por software** (sem GPU: llvmpipe/SwiftShader, 2 núcleos). Só servem para
> comparar antes × depois: o custo por pixel domina como num vídeo integrado fraco, mas os valores absolutos não
> representam a HD 2500 nem um celular. `--use-angle=swiftshader` e o modo padrão caem no mesmo llvmpipe nesta
> máquina (na rodada "antes" os dois deram números iguais dentro de ~10 %), por isso o "depois" foi medido só em
> `swiftshader`. Medir de verdade: abrir `?dev=1` no PC/celular e ler o contador de FPS e `sim.cena.desempenho.info()`.

"Antes" = main e2d0985 (rodada 1); "depois" = ramo `rodada2-desempenho` com a main 6424079 (close jogável e modo livre
entraram no meio: o close ganhou peças, 196 → 238 chamadas). Colunas:

- **FPS fixo**: render contínuo na resolução máxima do perfil (como era antes), para comparar o custo do quadro.
- **FPS dinâmico**: como o jogo roda agora (render sob demanda + escala de resolução automática), depois de 2,5 s.
  `parado*` = câmera parada e nada animando: o quadro não é redesenhado (só um a cada 2 s).
- **GPU ms**: `EXT_disjoint_timer_query_webgl2`. **Texturas**: estimativa (largura × altura × 4 × mip) das texturas dos
  materiais na cena, sem o framebuffer e a sombra.
- **pixelRatio**: fixo → dinâmico. Em 844 × 390 o celular tem dpr 2: `alta` deixa ir até 1,5 (antes era sempre 1),
  por isso `alta` em 844 aparece mais lenta no fixo (2,25× os pixels); `alta` não é escolhida sozinha num celular.

| perfil | tela | cena | FPS antes | FPS fixo | FPS dinâmico | GPU ms | chamadas | triângulos | programas | texturas MB | pixelRatio |
|---|---|---|---|---|---|---|---|---|---|---|---|
| alta | 1366 | parede | 2.6 | 3.3 | parado* | 376 → 295 | 30 → 30 | 8.6k → 8.6k | 15 → 16 | 41 → 41 | 1.00 |
| alta | 1366 | teste | 2.8 | 3.5 | 8.2 | 343 → 274 | 62 → 62 | 23.0k → 23.1k | 19 → 20 | 42 → 42 | 1.00 → 0.60 |
| alta | 1366 | close | 2.7 | 2.7 | – | 356 → 358 | 196 → 238 | 42.8k → 61.7k | 20 → 20 | 43 → 43 | 1.00 |
| alta | 1366 | casa | 1.4 | 1.9 | 3.9 | 650 → 520 | 35 → 26 | 32.4k → 28.7k | 15 → 17 | 34 → 35 | 1.00 → 0.60 |
| alta | 844 | parede | 7.1 | 4.3 | parado* | 134 → 222 | 30 → 30 | 8.6k → 8.6k | 15 → 16 | 41 → 41 | 1.50 |
| alta | 844 | teste | 6.8 | 4.7 | 22.3 | 137 → 203 | 62 → 62 | 23.0k → 23.1k | 19 → 20 | 42 → 42 | 1.50 → 0.60 |
| alta | 844 | close | 5.9 | 3.8 | – | 155 → 250 | 196 → 238 | 42.8k → 61.7k | 20 → 20 | 43 → 43 | 1.50 |
| alta | 844 | casa | 3.9 | 2.2 | 10.6 | 243 → 434 | 33 → 30 | 30.4k → 30.4k | 15 → 17 | 34 → 35 | 1.50 → 0.60 |
| media | 1366 | parede | – | 3.4 | parado* | – → 282 | – → 30 | –k → 8.6k | – → 16 | – → 31 | 1.00 |
| media | 1366 | teste | – | 3.7 | 8.6 | – → 259 | – → 62 | –k → 23.1k | – → 20 | – → 33 | 1.00 → 0.60 |
| media | 1366 | close | – | 2.8 | – | – → 346 | – → 238 | –k → 61.7k | – → 20 | – → 33 | 1.00 |
| media | 1366 | casa | – | 2.0 | 5.1 | – → 482 | – → 29 | –k → 29.5k | – → 17 | – → 25 | 1.00 → 0.60 |
| media | 844 | parede | – | 8.6 | parado* | – → 109 | – → 30 | –k → 8.6k | – → 16 | – → 31 | 1.00 |
| media | 844 | teste | – | 9.7 | 24.0 | – → 95 | – → 62 | –k → 23.1k | – → 20 | – → 33 | 1.00 → 0.60 |
| media | 844 | close | – | 7.2 | – | – → 130 | – → 238 | –k → 61.7k | – → 20 | – → 33 | 1.00 |
| media | 844 | casa | – | 5.5 | 11.6 | – → 176 | – → 33 | –k → 30.4k | – → 17 | – → 25 | 1.00 → 0.60 |
| baixa | 1366 | parede | 3.0 | 9.1 | parado* | 316 → 101 | 30 → 30 | 8.6k → 8.6k | 14 → 16 | 31 → 20 | 1.00 |
| baixa | 1366 | teste | 2.8 | 9.6 | 23.1 | 339 → 94 | 62 → 62 | 23.0k → 23.1k | 18 → 20 | 33 → 21 | 1.00 → 0.60 |
| baixa | 1366 | close | 2.8 | 6.6 | – | 334 → 142 | 196 → 238 | 42.8k → 61.7k | 19 → 19 | 34 → 22 | 1.00 |
| baixa | 1366 | casa | 1.8 | 7.1 | 17.9 | 523 → 130 | 33 → 33 | 30.4k → 30.4k | 14 → 16 | 25 → 14 | 1.00 → 0.60 |
| baixa | 844 | parede | 7.7 | 20.9 | parado* | 123 → 43 | 30 → 30 | 8.6k → 8.6k | 14 → 16 | 31 → 20 | 1.00 |
| baixa | 844 | teste | 7.9 | 20.0 | 37.4 | 116 → 43 | 62 → 62 | 23.0k → 23.1k | 18 → 20 | 33 → 21 | 1.00 → 0.65 |
| baixa | 844 | close | 7.5 | 9.0 | – | 122 → 103 | 196 → 238 | 42.8k → 61.7k | 19 → 19 | 34 → 22 | 1.00 |
| baixa | 844 | casa | 4.4 | 10.9 | 20.7 | 215 → 85 | 33 → 33 | 30.4k → 30.4k | 14 → 16 | 25 → 14 | 1.00 → 0.60 |

Carregamento (ms desde a navegação; "primeiro quadro" = primeiro desenho no canvas; "maior tarefa" = maior tarefa longa
na thread principal até lá; "texturas" = até a última textura completa chegar do worker, com o jogo já desenhando):

| perfil | tela | primeiro quadro | maior tarefa | texturas completas |
|---|---|---|---|---|
| alta | 1366 | 2532 → 1538 | 2336 → 1422 | 3224 |
| alta | 844 | 2735 → 1488 | 2544 → 1349 | 2158 |
| media | 1366 | – → 1527 | – → 1385 | 2583 |
| media | 844 | – → 1496 | – → 1363 | 1955 |
| baixa | 1366 | 2592 → 1400 | 2395 → 1293 | 1859 |
| baixa | 844 | 2346 → 1494 | 2191 → 1359 | 2228 |

Dados brutos: `docs/desempenho-antes.json`, `docs/desempenho-depois.json`. Capturas (antes × depois, perfil `baixa`,
1366): `docs/capturas/desempenho/`.

## O que mudou

- **Perfis** (`qualidade.js`): `alta` (sombra 512, MSAA, texturas inteiras, anisotropia 4, trilinear, pixelRatio até 1,5,
  alvo 60 FPS, 4 luzes na casa), `media` (sombra 256, MSAA, texturas ⅔, anisotropia 2, pixelRatio até 1, alvo 45,
  3 luzes), `baixa` (sem sombra, MSAA só em GPU de celular, texturas ⅔, anisotropia 1, mipmap bilinear, sem ORM/normal
  onde quase não muda, pixelRatio até 1, alvo 30, 2 luzes).
- **Escolha automática** (`detectarPerfil`): `?qualidade=` manda sempre. Sem ele: GPU por `WEBGL_debug_renderer_info`
  (software, Intel HD 2000/2500/3000/"Ivybridge Desktop", Mali-4xx/T/G31/G51/G52, Adreno 3xx–5xx/≤616, PowerVR → `baixa`;
  HD 4000, Haswell/Atom, Mali-G53–G76, Adreno 617–63x → `media`), contexto com `failIfMajorPerformanceCaveat` (sem
  aceleração → `baixa`), `deviceMemory` ≤ 2 GB → `baixa`, ≤ 4 GB → `media`, `hardwareConcurrency` ≤ 2 → `baixa`, tela
  de toque sem GPU conhecida como boa → `baixa`, com GPU boa → `media`. `sim.cena.desempenho.info()` diz perfil, motivo e GPU.
- **Resolução dinâmica** (`resolucao.js`): janelas de 1 s; abaixo de 1,2× o tempo do alvo desce (proporcional, no
  mínimo 0,1); sobe 0,05 depois de 3 janelas boas (0,1 se houver muita folga); o degrau que falhou vira teto por 20 s
  (histerese). Limites: 0,6 até o máximo do perfil. Só conta intervalos entre dois quadros desenhados seguidos.
- **Render sob demanda** (`sobDemanda.js` + laço em `index.js`): uma assinatura barata da cena (posição/rotação/escala,
  visível, cor/emissivo/opacidade/versão do material, offset das texturas, versão das geometrias, luzes, câmera) a cada
  quadro; igual à anterior → não desenha. Água, faísca, alavancas, poeira, close, gizmo e catraca mudam a assinatura e
  continuam animando. Resize, sombra a refazer e textura chegando forçam um quadro; de 2 em 2 s desenha de qualquer jeito.
  O contador de FPS conta só quadros desenhados ("parado" quando nada muda).
- **Bocas das caixas** (`recorte.js`): o `discard` por pixel em todas as paredes (laço de 32 aberturas, sem early-z) saiu;
  as faces de parede/azulejo/laje que encostam numa boca são refeitas como grade em volta do furo (octógono com os
  cantos em triângulo), com UV e normal da face original. Refeito só quando as caixas mudam (`definirAberturas` +
  `aplicarAberturas`). Sem limite de 32 caixas.
- **Texturas** (`texturas.js`, `texturasGerar.js`, `texturasWorker.js`): geradas num worker (até 2); na hora sai uma
  prévia de 1/8 (~180 ms no total) e a imagem completa entra no mesmo objeto `Texture` quando chega (sem recompilar).
  Sem worker, uma por vez em `requestIdleCallback`. Aviso "Carregando texturas N%" no canto até terminar. Cache por
  tipo para a página toda (banheiro → casa não gera de novo). Perfil `baixa`: bloco/chapisco/reboco sem ORM (a
  oclusão vai para a cor), concreto/contrapiso/madeira/granito/tecido sem ORM nem normal (rugosidade média).
- **Variação por bloco no shader**: tom de cada bloco por hash do índice (fiadas em amarração) para a repetição da
  textura de 1,20 × 0,80 m não aparecer de longe, sem textura maior.
- **Obra estática**: `matrixAutoUpdate = false` em toda a obra (só liga/desliga `visible`).

## Limitações e riscos

- Software não mede GPU real: na HD 2500 o perfil `baixa` sem MSAA deve rodar bem mais rápido que os números acima; o
  escalonamento cuida do resto. Conferir no hardware.
- A sombra (perfil `alta`/`media`) agora vê o furo da caixa: um ponto de luz de 5 × 10 cm pode vazar para o outro lado da
  parede (antes o `discard` não valia na sombra). Com o mapa de 512/256 quase não aparece.
- Render sob demanda depende da assinatura: algo que mude só um uniform próprio de shader (sem tocar material, textura
  ou objeto) não redesenha sozinho — chamar `cena.desempenho.redesenhar()`. Hoje nada no jogo faz isso.
- `alta` com dpr 2 renderiza a 1,5× (mais nítido) e confia no escalonamento para cair se pesar.
- Não feito: instancing das peças repetidas (parafusos, bornes), LOD do corrugado e limitar o laço do AO de canto por
  parede. Triângulos e chamadas não são o gargalo nas cenas medidas (o custo é por pixel); o close com 238 chamadas é o
  candidato se o celular sofrer ali.

## Testar no hardware real

1. PC (i3-3220/HD 2500, Chrome Debian): abrir `?dev=1`, conferir em `sim.cena.desempenho.info()` que veio `baixa` e o
   motivo; andar no banheiro e na casa 2 quartos olhando o contador de FPS e o `pixelRatio` (deve estabilizar ≥ 30 FPS).
   Repetir com `?qualidade=media` e `?qualidade=alta` para ver se `media` aguenta (se sim, mover a HD 2500 para `media`).
2. Se `info().gpu` vier vazio ou genérico (Chrome com o renderer mascarado), mandar o texto para ajustar `REGRAS_GPU`.
3. Android intermediário (PWA): mesmo roteiro; ver se o perfil veio `media` ou `baixa` e se o close do quadro fica fluido.
4. Parado olhando a parede o contador deve mostrar "parado" (GPU livre: celular esquenta menos).
