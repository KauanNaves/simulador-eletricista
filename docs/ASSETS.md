# Arte realista: o que baixar e onde

Lista para o Kauan baixar e mandar para o projeto. Um agente integra, gera as versões leves (512 px para o PC fraco e o celular) e registra os créditos em `CREDITOS.md`.

## Regras de licença (importante)

- **Pode:** CC0 (domínio público) e CC-BY (exige só dar o crédito, que fica no `CREDITOS.md`).
- **Não pode:**
  - CC-BY-NC ("não comercial"), porque trava se um dia o jogo for vendido;
  - "Editorial";
  - licenças "Standard/Royalty Free" de lojas (CGTrader, TurboSquid, Free3D), que costumam ter termos que não servem;
  - qualquer peça com marca ou logotipo (Schneider, Siemens, Tramontina...). O jogo usa peças genéricas.
- Em cada arquivo, guarde o link da página de onde ele veio. É o que vira o crédito.

## Como mandar os arquivos

1. No GitHub, abra o repositório `KauanNaves/simulador-eletricista`.
2. Vá em **Add file → Upload files**.
3. No campo do caminho, crie a pasta `assets/originais/<tipo>/<nome>/`. Exemplo: `assets/originais/texturas/bloco-ceramico/`.
4. Arraste os arquivos, escreva no commit de onde vieram e confirme.

O limite é de 25 MB por arquivo, que basta para tudo abaixo na resolução pedida.

## 1. Texturas (o maior salto visual)

**Onde:** [Poly Haven, texturas](https://polyhaven.com/textures) e [ambientCG](https://ambientcg.com). Os dois sites são inteiramente CC0.

**Como baixar:**
- **Poly Haven:** resolução **2K**, formato **JPG**. Mapas: Diffuse, Normal **GL** (não DX), Roughness e AO.
- **ambientCG:** **2K-JPG**.

| Uso no jogo | Sugestão | Observação |
|---|---|---|
| Bloco cerâmico da parede | Busque "bricks" nos dois sites | O tijolo baiano laranja, com furos, quase não existe nesses sites (eles são europeus e americanos). A melhor opção é a seção 5: foto de uma parede de verdade. Enquanto isso, um tijolo vermelho serve de base, por exemplo [red_bricks_04](https://polyhaven.com/a/red_bricks_04) ou [brick_wall_001](https://polyhaven.com/a/brick_wall_001). |
| Laje de concreto (teto) | [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) ou [brushed_concrete_2](https://polyhaven.com/a/brushed_concrete_2) | Concreto cinza e liso. |
| Contrapiso | [concrete_floor_03](https://polyhaven.com/a/concrete_floor_03) | |
| Reboco / argamassa em volta das caixas | [painted_concrete_02](https://polyhaven.com/a/painted_concrete_02) ou [plaster_brick_pattern](https://polyhaven.com/a/plaster_brick_pattern) | |

**Céu e luz ambiente:**
- **Onde:** [Poly Haven, HDRIs](https://polyhaven.com/hdris), categoria Outdoor, céu nublado ou parcialmente nublado.
- **Como baixar:** **1K** em **HDR**. Basta uma, e ela dá a luz natural que entra pelas janelas.

## 2. Modelos 3D das peças

**Onde:** [Sketchfab](https://sketchfab.com/search?type=models&features=downloadable).
- **Filtro:** "Downloadable" e licença **CC0** ou **CC Attribution**. A licença aparece embaixo do modelo, à direita.
- **Termos de busca:**
  - `circuit breaker` ou `MCB` (disjuntor);
  - `RCD` ou `RCCB` (DR);
  - `DIN rail`;
  - `light switch`;
  - `E27 lamp holder` (bocal);
  - `light bulb`;
  - `corrugated conduit`;
  - `electrical box`;
  - `screwdriver`;
  - `wire stripper` (desencapador).
- **Formato:** **glTF/GLB** quando houver opção.
- **Tamanho:** prefira modelos leves, com menos de 20 mil triângulos (o número aparece na página).

**Alternativa:** [Printables](https://www.printables.com) tem peças de trilho DIN em STL, como [DIN Dummy Circuit Breakers](https://www.printables.com/model/1130031-din-dummy-circuit-breakers).
- STL só traz a forma, sem textura, mas serve de base que o agente pinta.
- Confira a licença de cada modelo. Também vale CC0 ou CC-BY.

**Tomada brasileira (NBR 14136, de 3 pinos) e o espelho 4×2:** quase não há modelos livres. O agente modela, e para isso precisa das fotos de referência da seção 5.

## 3. Sons

**Onde:** [Freesound](https://freesound.org).
- **Filtro:** licença **Creative Commons 0**. Também serve "Attribution".
- **Formato:** baixe em WAV ou FLAC.

| Som | Busca |
|---|---|
| Disjuntor ligando e desligando | `circuit breaker switch` |
| Catraca da chave / parafuso | `screwdriver ratchet`, `screw tightening` |
| Desencapar fio | `wire stripper`, `cable cut` |
| Interruptor | `light switch click` |
| Faísca de curto | `electric spark`, `short circuit` |
| Marreta e talhadeira na parede | `chisel brick`, `hammer chisel` |

## 4. Prioridade (comece por aqui)

1. Foto do bloco cerâmico (seção 5) ou um tijolo do Poly Haven
2. Laje: `concrete_wall_008`
3. Contrapiso: `concrete_floor_03`
4. 1 HDRI de céu nublado
5. Disjuntor (Sketchfab)
6. Interruptor e bocal (Sketchfab)
7. Os 6 sons da tabela

## 5. Fotos suas (o mais realista possível)

Numa obra perto de casa, com o celular, de dia, sem flash e sem sombra forte:

- **Parede de bloco cerâmico sem reboco:**
  - 3 fotos de frente, bem retas, cada uma com cerca de 1 m × 1 m de parede;
  - 1 foto de perto de um bloco, com a argamassa em volta.

  O agente transforma isso em textura que repete sem emenda.
- **Laje, contrapiso e chapisco**, se houver: uma foto de cada, de frente.
- **Peças, só como referência para modelar** (não vão para o jogo):
  - uma tomada 10 A e uma 20 A, de frente e de lado;
  - um interruptor simples aberto, mostrando os bornes;
  - uma caixinha 4×2 amarela;
  - um disjuntor e um DR, de frente e de lado.

As fotos de referência podem ter marca, porque o agente modela uma peça genérica sem logotipo.

Mande na pasta `assets/originais/fotos/`.
