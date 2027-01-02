# Valores a validar

Tudo o que está em `regras/regras.json` (ou que o motor decide) e **não** estava na tabela validada pelo Kauan.
Cada item: **a validar pelo Kauan**, com a fonte ou o raciocínio.

## Tabelas numéricas

### 1. Capacidade de condução de corrente (`capacidadeConducaoA`) — a validar pelo Kauan
| Seção (mm²) | 1,5 | 2,5 | 4 | 6 | 10 |
|---|---|---|---|---|---|
| Iz (A) | 17,5 | 24 | 32 | 41 | 57 |

Fonte: NBR 5410, tabela 36: cobre, isolação PVC 70 °C, método de referência B1 (condutores isolados em eletroduto embutido em alvenaria), 2 condutores carregados, 30 °C ambiente.
**O MVP não aplica** fator de agrupamento (tab. 42) nem de temperatura. Com vários circuitos no mesmo eletroduto, o Iz real é menor.

### 2. Disjuntores comerciais (`disjuntoresComerciaisA`) — a validar pelo Kauan
10, 16, 20, 25, 32, 40, 50 A. São os valores comuns de minidisjuntores curva C no varejo brasileiro.
Ficaram de fora 6 e 63 A.

### 3. Resistividade do cobre (`resistividadeCobreOhmMm2PorM`) — **decidido pelo Kauan**
0,021 Ω·mm²/m (cobre na temperatura de operação, 70 °C). É o valor conservador: a queda calculada fica cerca de 20% maior que com 0,0172 (20 °C).

### 4. Fórmula de queda de tensão — a validar pelo Kauan
ΔV% = (2 · ρ · L · Ib) / (S · V) · 100, monofásica, com L = comprimento do quadro até o ponto mais distante (`comprimentoM` do circuito).
Simplificações: considera a carga toda concentrada no fim do trecho, ignora a reatância e não soma a queda do ramal de entrada.

### 5. Diâmetro externo dos cabos (`diametroExternoCaboMm`) — a validar pelo Kauan
| Seção (mm²) | 1,5 | 2,5 | 4 | 6 | 10 |
|---|---|---|---|---|---|
| Ø externo (mm) | 3,0 | 3,7 | 4,3 | 4,9 | 6,4 |

Raciocínio: valores médios de catálogo de cabo flexível 450/750 V com isolação PVC (tipo Superastic Flex/Cobrecom Flex). Cada fabricante varia uns ±0,2 mm, e arredondei para cima.

### 6. Diâmetro interno dos eletrodutos (`diametroInternoEletrodutoMm`) — a validar pelo Kauan
| Nominal | 20 mm (1/2") | 25 mm (3/4") | 32 mm (1") |
|---|---|---|---|
| Ø interno (mm) | 15,4 | 19,6 | 25,5 |

Raciocínio: eletroduto flexível corrugado de PVC (NBR 15465), o mais usado embutido em residência. É o caso mais apertado: o rígido roscável tem o interior maior (cerca de 16, 21 e 27 mm).

### 7. Ocupação com 1 e 2 condutores (`ocupacaoMaximaEletroduto`) — a validar pelo Kauan
53% (1 condutor) e 31% (2 condutores), conforme a NBR 5410 (6.2.11.1.6). O valor de 40% (3 ou mais) já estava validado.
A contagem inclui **todos** os condutores do eletroduto, inclusive o terra.

## Decisões de regra (não numéricas)

8. **Tipos de ponto por circuito** (`tiposPontoPorCircuito`): iluminação só alimenta luz e interruptor, TUG só tomada, e TUE alimenta tomada ou chuveiro. Isso impede, por exemplo, ligar uma tomada num circuito de 1,5 mm² para escapar do mínimo de 2,5 mm². A validar pelo Kauan.
9. **Terra obrigatório em todos os circuitos, inclusive iluminação** (`terraObrigatorioEm: ["iluminacao", "tug", "tue"]`), como pede a NBR 5410. Falta de terra sai como `choque`. **Decidido pelo Kauan.**
10. **Fase e neutro obrigatórios em todo circuito**, e **retorno obrigatório quando o circuito tem interruptor** (`condutoresObrigatorios`, `retornoObrigatorioComInterruptor`). Quando falta, a falha sai como `incompleto`. A validar pelo Kauan.
11. **Distância mínima de 60 cm do box para tomada e interruptor** (`pontosVerificadosBox: ["tomada", "interruptor"]`). A distância é medida na horizontal até a borda do retângulo do box, e exatamente 60 cm passa. **Decidido pelo Kauan.**
12. **Circuito exclusivo**: vale para corrente **estritamente** acima de 10 A (10,0 A exatos não exigem). A corrente considerada é a do equipamento (potência ÷ tensão). A validar pelo Kauan.
13. **Corrente de projeto** = soma das potências do circuito ÷ tensão, sem fator de demanda e com fator de potência 1 (W = VA). A validar pelo Kauan.
14. **Tolerância de altura** ±5 cm (`alturasCm.toleranciaCm`). Era sugestão da especificação; confirmar. As alturas do ponto de luz (teto) e do chuveiro não são verificadas.
15. **DR**: além de `temDR`, se o circuito informar `drSensibilidadeMa` acima de 30, a falha sai como `choque`.
16. **Disjuntor fora da lista comercial** gera `fora_da_norma` (regra `disjuntor_comercial`). Seção sem Iz tabelado e eletroduto sem diâmetro tabelado também geram `fora_da_norma`.
17. **Aquecimento**: se Ib > Iz, só essa mensagem aparece. A mensagem de In > Iz só aparece quando Ib ≤ Iz, para não repetir o aviso.
18. **Ponto sem cômodo** (ou com cômodo que não existe na fase) gera falha `incompleto` (regra `comodo_ponto`). Antes ele escapava das regras de box, DR e 600 VA. **Decidido pelo Kauan.**

## Instalação de referência (testes/fixtures/banheiro-referencia.json) — a validar pelo Kauan
- Os três circuitos ficam no **DR geral do quadro** (`drGeral: true`, ver item 25).
- Circuito 1, iluminação: 1,5 mm², disjuntor 10 A, DR, 10 m. Fase preta, neutro azul-claro, retorno branco, terra verde-amarelo (o terra agora é obrigatório).
- Todos os pontos informam `comodo: "banheiro"`; o interruptor (x 185, z 250) fica longe do box. A luz do teto fica a 270 cm (pé-direito da fase).
- Circuito 2, TUG da pia: 2,5 mm², disjuntor 16 A, DR, 9 m, 600 VA, tomada a 120 cm.
- Circuito 3, TUE do chuveiro: 5500 W / 220 V = 25,0 A, cabo de **4 mm² com disjuntor de 32 A** (25 ≤ 32 ≤ 32), DR, 8 m, queda de 0,95% (com ρ = 0,021). Muitos eletricistas usam 6 mm² + 40 A. As duas opções passam no motor.
- Eletrodutos: E1 de 25 mm com os circuitos 1 e 2 (≈20% de ocupação). E2 de 20 mm com o circuito 3 (≈23%).
- Na prática, DR de 30 mA no chuveiro pode desarmar com chuveiro de resistência exposta. Fica a observação para o roteiro do jogo.

## Fase P (etapas 2 a 4) — a validar pelo Kauan
19. **Boa prática de caixa** (`boasPraticas.caixaPorPonto`): luz → octogonal; tomada e interruptor → 4x2; chuveiro → 4x2 ou 4x4. Gera aviso, não reprova. Ponto sem caixa também gera aviso.
20. **Medidas das caixas no 3D**: 4x2 = 5,5 × 10,5 cm (em pé), 4x4 = 10,5 × 10,5 cm, octogonal ≈ 10,5 cm.
21. **Rota do eletroduto**: na parede só trechos horizontais e verticais; saindo de caixa/QD sobe ou desce primeiro; entre pontos de passagem anda primeiro na horizontal. Da parede para outra parede ele passa sempre pela laje (não contorna o canto na horizontal).
22. **Comprimento do circuito** = caminho pelos eletrodutos (Dijkstra no grafo) do topo do QD até o centro da caixa do ponto **mais distante** do circuito, **sem sobra**. É o `comprimentoM` que o motor usa na queda de tensão. As sobras de fio (20 cm por caixa, 50 cm no quadro) entram **só** no cálculo de material/custo. **Decidido pelo Kauan.**
23. **Cores**: corrugado amarelo na parede, laranja (reforçado) na laje.

## Fase D (etapas 5 a 7, pontuação) — a validar pelo Kauan
24. **Preços** (`precos` em regras.json): valores aproximados de varejo em R$ (2026). **A validar.**
    | Item | Preço |
    |---|---|
    | Eletroduto corrugado Ø 20 / 25 / 32 mm | R$ 2,00 / 2,60 / 3,80 por metro |
    | Cabo flexível 1,5 / 2,5 / 4 / 6 / 10 mm² | R$ 1,60 / 2,40 / 3,90 / 5,80 / 9,60 por metro |
    | Caixa 4x2 / 4x4 / octogonal | R$ 2,50 / 4,50 / 6,00 |
    | Disjuntor 10–16 / 20 / 25 / 32 / 40 / 50 A | R$ 16 / 17 / 18 / 19 / 26 / 29 |
    | DR 30 mA | R$ 140 |
25. **DR geral do quadro (decidido pelo coordenador)**: na prancheta cada circuito escolhe **sem DR**, **DR próprio** (um DR só dele) ou **DR geral do quadro** (um DR que protege vários circuitos). Para o motor, DR próprio e DR geral são `temDR = true` (o campo `drGeral` só muda o quadro 3D e o custo). No custo, cada DR próprio conta um e o DR geral conta **uma vez só**, não importa quantos circuitos ele protege. A referência usa o DR geral nos três circuitos do banheiro: 1 DR = R$ 140 e o custo de referência caiu de R$ 701,85 para **R$ 421,85**. No quadro 3D o DR geral fica ao lado do geral e acompanha o geral.
    **A validar pelo Kauan**: (a) o preço do DR geral é o mesmo do DR por circuito (R$ 140, `precos.dr`), mas o DR geral precisa de corrente nominal maior (soma dos disjuntores do banheiro dá 58 A; na prática um DR bipolar 63 A, ou 40 A com estudo de demanda), que costuma custar mais; (b) com o chuveiro no mesmo DR, uma fuga do chuveiro desarma também a luz e a tomada (é o motivo de alguns eletricistas preferirem DR próprio no chuveiro). O jogo aceita as duas escolhas.
26. **Metros de fio** = soma dos eletrodutos do trajeto do circuito (união dos caminhos do quadro até cada ponto) × número de condutores + 20 cm por caixa por onde o circuito passa + 50 cm no quadro, por condutor (`sobrasFioM`). Simplificação: todos os condutores percorrem o trajeto inteiro (o retorno, na prática, só vai do interruptor à luz).
27. **Pontuação** (`pontuacao` em regras.json): segurança começa em 100 e perde **por falha** (choque −40, aquecimento −30, desarme −15, fora da norma −10, incompleto −10) e por aviso (−3), mínimo 0. Custo: até 110% da referência = 100, cai em linha reta até 0 em 200%. Tempo: 100 até 15 min, 0 em 60 min. Final = 60% segurança + 25% custo + 15% tempo. Reprovada se o motor reprovar, mesmo com nota. A validar.
28. **Cronômetro**: conta da etapa 2 até abrir o resultado (para na tela final); "Corrigir" volta a contar. Não conta o tempo com o jogo fechado (é salvo junto da obra).
29. **Desarme no teste**: o disjuntor de um circuito com falha `desarme` cai quando é ligado com o geral ligado (ou quando o geral é ligado com ele ligado). Aquecimento, choque e alertas só aparecem com o circuito energizado.
30. **Interruptor comanda a luz** (`comandaId` no interruptor). Na prancheta o jogador escolhe a luz ("Comanda: luz 1"); nada vem marcado. Interruptor e luz em circuitos diferentes é pendência da etapa 5.
31. **Pedido do cliente**: só o chuveiro mostra potência (é equipamento); a previsão da tomada e da luz fica para o jogador (o motor cobra 600 VA e 100 VA).

## Montagem (a validar pelo Kauan)

Etapas 7 (**Ligar módulos**) e 8 (**Montar quadro**), contrato em `docs/MONTAGEM.md`, código em `src/jogo/montagem.js`, valores em `regras.json` → `montagem`.
Tudo aqui é **a validar pelo Kauan**. Cada item traz a fonte (NBR 5410, NBR 14136, prática de obra) ou o raciocínio.

### Valores
32. **Decape** (`montagem.decape`): ideal **10 a 12 mm**, folga de 2 mm (aceita de 8 a 14 mm sem falha). Raciocínio: é o que a maioria dos fabricantes de tomada, interruptor e minidisjuntor pede na embalagem (bornes de parafuso 8–12 mm; minidisjuntor DIN até ~12–14 mm). O jogo usa a mesma faixa para todos os bornes.
    - 0 mm (não descascou) ou menos de 8 mm → `aquecimento` (`montagem_decape`): a isolação ou pouco cobre no borne dá mau contato.
    - Mais de 14 mm → `choque` (`montagem_decape`): sobra cobre exposto fora do borne. **Exceção**: o terra descascado demais não gera falha (cobre exposto do terra não tem tensão).
33. **Tomada 10 A ou 20 A** (`montagem.tomada`): a tomada não pode ser menor que a **carga do ponto** (potência ÷ tensão) **nem que o disjuntor instalado** do circuito (`naoMenorQueDisjuntor: true`). Raciocínio: NBR 14136 (10 A e 20 A) e a orientação do Inmetro na troca do padrão — a tomada de 10 A só em circuito com disjuntor de até 10 A; com disjuntor de 16 ou 20 A, tomada de 20 A. **Consequência**: a TUG da pia (disjuntor 16 A) da referência agora usa **tomada de 20 A**. Se o Kauan preferir cobrar só pela carga (é comum na prática tomada de 10 A em TUG de 16 A), basta pôr `naoMenorQueDisjuntor: false`.
34. **Módulo por ponto** (`montagem.moduloPorPonto`): tomada → tomada; interruptor → simples ou paralelo; luz → bocal ou plafon; chuveiro → ligação do chuveiro. O interruptor paralelo pode ser usado como simples (fase no comum C e retorno em R1 ou R2).
35. **Quadro**: trilho de 12 módulos DIN de 18 mm e barras de neutro e de terra com 8 furos (`QUADRO_PADRAO` em `montagem.js`, quadro de 30 × 40 cm). No máximo 2 fios por borne. O **geral já chega ligado** (alimentação), fora do trilho e fora do custo.
36. **Preços** (`montagem.catalogo`, R$ de varejo, 2026, aproximados):
    | Item | Preço |
    |---|---|
    | Tomada 2P+T 10 A / 20 A (módulo) | R$ 9,50 / 12,50 |
    | Interruptor simples / paralelo (módulo) | R$ 8,50 / 12,00 |
    | Bocal E27 de porcelana / plafon com bocal | R$ 6,00 / 18,00 |
    | Ligação do chuveiro (conectores) | R$ 4,00 (o chuveiro é do cliente) |
    | Suporte 4x2 / 4x4 | R$ 3,50 / 5,50 |
    | Espelho 4x2 / 4x4 | R$ 6,00 / 9,00 |
    | Disjuntor 1P curva C 10–16 / 20 / 25 / 32 / 40 / 50 A | R$ 16 / 17 / 18 / 19 / 26 / 29 (os de antes) |
    | Disjuntor 1P curva B | R$ 3 a mais que o C |
    | Disjuntor 2P curva C 10–16 / 20 / 25 / 32 / 40 / 50 A | R$ 58 / 60 / 62 / 65 / 78 / 88 (curva B: R$ 6 a mais) |
    | DR bipolar 30 mA 25 / 40 / 63 A | R$ 125 / 140 / 190 |
    | Disjuntor DR (DDR 1P+N, curva C, 30 mA) 10–16 / 20 / 25 / 32 / 40 A | R$ 190 / 195 / 200 / 210 / 230 |
    | DPS classe II 275 V 20 kA | R$ 45 |
    Suporte conta para tomada e interruptor (sistema modular); o chuveiro usa só o espelho (com saída de fio). Espelho só conta se foi encaixado.
37. **Custo de referência** (banheiro montado: tomada de 20 A, 2 suportes 4x2, 2 espelhos 4x2 + 1 espelho 4x4, bocal, disjuntores 1P C 10/16/32 A e DR 40 A): **R$ 480,85** (era R$ 421,85 sem módulos e acabamento). O DR geral da referência é de **40 A** (o menor do catálogo que cobre o maior disjuntor a jusante, 32 A); ver item 25 sobre 40 × 63 A.

### Regras (`verificarMontagem`, falhas no formato do motor)
38. **Aperto** (`montagem_aperto`, `aquecimento`): fio no borne sem apertar o parafuso = mau contato.
39. **Polaridade** (`montagem_polaridade`, `fora_da_norma`): tomada com fase no borne do neutro (NBR 14136: tomada polarizada); bocal/plafon com o neutro no centro ou a fase/retorno na rosca (a rosca energizada dá choque ao trocar a lâmpada — prática de obra e recomendação dos fabricantes de bocal: fase/retorno no contato central). No **chuveiro não há polaridade** (carga resistiva; no 220 V F-N, F e N trocados não mudam nada). Em disjuntor 2P no monofásico, o polo 2 é o do neutro: fase nele também é `montagem_polaridade`.
40. **Terra** (`montagem_terra`, `choque`): terra fora do PE (em F, N, bocal, interruptor); fase/retorno no PE (carcaça energizada); neutro no PE ou na barra de terra; terra na barra de neutro; terra que chegou na caixa e ficou solto com o PE vazio; terra solto no quadro.
41. **Interruptor** (`montagem_interruptor`, `fora_da_norma`): neutro no interruptor (o interruptor corta a fase, nunca o neutro — NBR 5410, seccionamento de circuitos; o número do item fica para o Kauan conferir); fase direto no centro do bocal de uma luz comandada (a luz fica sempre acesa).
42. **Curto** (`montagem_curto`, `desarme`): fase ou retorno no mesmo borne que o neutro ou o terra; fase/retorno na barra de neutro ou de terra; neutro ou terra na entrada (pente) ou na saída de 1 polo de um disjuntor; fase num borne do interruptor e neutro no outro (curto ao ligar). Neutro e retorno no interruptor **não** é curto (a fase não passa por ele): só `montagem_interruptor`. O disjuntor do circuito desarma no teste.
43. **Disjuntor** (`montagem_disjuntor`, `incompleto`): fase do circuito solta, na entrada de um disjuntor, na saída de um DR ou no DPS (circuito sem proteção); dois circuitos na saída do mesmo disjuntor (falha nos circuitos depois do primeiro).
44. **Disjuntor instalado ≠ dimensionado**: o teste usa o **instalado** (`instalacaoMontada`: `disjuntorA`, `curva`, `polos`, `temDR`, `drGeral`, `drSensibilidadeMa`). A prancheta não muda. A **curva (B/C) não tem regra** por enquanto (na prática: B para resistivo, C uso geral; o mercado vende quase só C).
45. **DR pelo pente**: na ordem do trilho, **um DR alimenta os disjuntores à direita dele até o próximo DR**; disjuntor à esquerda do primeiro DR sai direto do geral (sem DR). Circuito de área molhada fora do DR → `dr_area_molhada` (`choque`, regra do motor). **Simplificação**: a barra de neutro é uma só (vale como a do lado de carga do DR); o jogo não modela barra de neutro separada por DR.
46. **`idr` = DDR** (decisão): no contrato o id é `idr`, mas como o DR do catálogo (`dr`) já é o interruptor diferencial (o "IDR" de mercado), o `idr` virou o **disjuntor DR (DDR, 1P+N)**: disjuntor e DR de 30 mA num só, para o "DR próprio" de um circuito. A fase vai na saída 1 e o **neutro tem de voltar pela saída N (2) dele**; se o neutro for para a barra → `montagem_dr` (`desarme`: o DR desarma assim que a carga liga). Regra nova, fora da tabela do contrato.
47. **Fio solto** (`montagem_solto`, `incompleto`): neutro (ou segunda fase) do circuito solto no quadro — o circuito não fecha. Regra nova, fora da tabela (normalmente a pendência da etapa 8 não deixa chegar aqui).
48. **Módulo errado / sem módulo** (`montagem_modulo`, `incompleto`): ex.: tomada na caixa do ponto de luz. Com módulo errado o resto da caixa não é verificado; o chuveiro com módulo errado não liga.
49. **Tomada** (`montagem_tomada`, `fora_da_norma`): ver item 33.
50. **Acabamento** (`montagem_acabamento`, aviso `boa_pratica`, não reprova): sem espelho, módulo sem parafusar, disjuntor/DDR em uso sem etiqueta ou com etiqueta de outro circuito, tampa do quadro aberta.
51. **Pontas que sobram não são falha**: todo condutor do circuito chega em toda caixa de ponto do circuito (mesma simplificação do item 26); o que não vai em borne (ex.: neutro e terra na caixa do interruptor, fase na caixa da luz) fica "no fundo da caixa". O retorno não vai ao quadro.
52. **Pendências** (o que trava "Concluir etapa"; não valida norma, como as outras etapas): etapa 7 — módulo em cada caixa com fios, nenhum borne vazio enquanto houver ponta solta na caixa, módulo parafusado; etapa 8 — toda ponta que chega no quadro ligada em algum borne. Aperto, decape, espelho, etiqueta e tampa **não** travam: aparecem só no teste.
53. **DPS**: opcional (não há regra que o exija; a NBR 5410 pede DPS em algumas situações, como entrada por linha aérea — fica para o Kauan decidir se o jogo cobra). Entra no custo; o terminal de terra dele aceita o terra.
54. **Save antigo**: obra salva na etapa 7 antiga (teste) volta para a etapa 7 nova (**Ligar módulos**), com a montagem vazia e sem "finalizado".

## Visual da rodada 1 (peças 3D) — medidas para o Kauan conferir
55. **Medidas das peças** (`src/cena/pecas.js`, só visual): caixa 4x2 com boca 5,0 × 9,6 cm e 5 cm de fundo, parafusos do suporte a 8,6 cm um do outro; 4x4 com boca 9,6 × 9,6; octogonal 9,7 entre faces; módulo de 4,4 × 2,25 cm por posição (suporte 4x2 = 3 posições; tomada 2P+T ocupa 2, interruptor 1); espelho 4x2 de 7,2 × 11,6 cm; disjuntor de 18 mm por polo e 9 cm de altura; barramento com furos a 14 mm. Pinos da tomada: 10 A Ø 4,6 mm, 20 A Ø 5,4 mm (o furo do desenho é um pouco maior que o pino).
56. **Bloco aparente**: bloco de vedação 14 × 19 × 29 cm (face de 29 × 19 com estrias), junta de 1 cm, assentado em amarração de meio bloco. O banheiro e a casa ficam todos no bloco até existir uma etapa de reboco.

## Modo livre da casa (rodada 3) — a validar pelo Kauan

Casa desenhada no editor, sem pedido do cliente (`src/jogo/normaComodos.js`, valores em `regras.json` → `minimosPorComodo`). Tudo aqui é **aviso** (não reprova; cada aviso tira 3 pontos de segurança, como os outros avisos).

57. **Mínimos por cômodo (NBR 5410, 9.5.2)**:
    - Iluminação: pelo menos **1 ponto de luz no teto** por cômodo (`minimo_luz_comodo`); potência de iluminação do cômodo de pelo menos **100 VA até 6 m², mais 60 VA a cada 4 m² inteiros** acima disso (`minimo_luz_potencia`; soma das luzes do cômodo).
    - TUG (`minimo_tug_comodo`): cozinha e área de serviço **1 a cada 3,5 m (ou fração) de perímetro**; sala e quarto **1 a cada 5 m (ou fração)**; banheiro e varanda **pelo menos 1**; demais (circulação): **1 até 6 m²**, acima disso 1 a cada 5 m (ou fração). Perímetro = perímetro interno do cômodo (o L conta inteiro). Simplificações: "junto ao lavatório" no banheiro e o espaçamento uniforme não são verificados.
58. **TUG que conta**: toda tomada do cômodo que **não** está num circuito TUE (antes da etapa 5, toda tomada conta).
59. **Trilho do quadro**: o quadro da casa tem o mesmo trilho de 12 módulos do banheiro. Se os circuitos da prancheta ocupam mais (1 por disjuntor, 2 por circuito com DR próprio/DDR, 2 do DR geral se algum circuito usa), vira **pendência da etapa 5** com o motivo ("junte circuitos ou use DR geral"). Quadro maior (24 módulos) não foi feito nesta rodada.
60. **Pontuação no modo livre** (não é norma): sem obra de referência de custo e sem prazo, as notas de custo e tempo ficam "—" e a **nota final é a de segurança**.
61. **Marcar pontos no modo livre**: só pede **pelo menos um ponto**; nenhuma regra do pedido (`pedido_completo`) se aplica.
62. **Planta editada depois da elétrica**: ao construir de novo, ponto que ficou fora de parede/laje sai (com a caixa e os eletrodutos dele), ponto que mudou de cômodo é atualizado, eletroduto que saía do quadro antigo sai; o jogo volta para "Marcar pontos" e avisa.

## Modo Livre / sandbox (rodada 6) — a validar pelo Kauan

Energia ao vivo (`src/jogo/rede.js` + `src/jogo/livre.js`, valores em `regras.json` → `livre`) e inspeção (`src/jogo/inspecaoLivre.js`). Contrato em `docs/LIVRE.md`.

63. **Cargas** (resistivas, na tensão da fase, condutância P/V²): lâmpada **100 W**; tomada com aparelho ligado **600 VA**; chuveiro **5500 W**. Tomada sem aparelho não é carga.
64. **Lâmpada acesa** com pelo menos **85 % da tensão** (187 V em 220 V); abaixo disso fica apagada (ex.: duas lâmpadas em série).
65. **Sobrecarga**: o disjuntor desarma na hora quando a corrente passa da nominal (fator 1,0). Simplificação: o disjuntor de verdade tem curva de tempo (1,13–1,45 In demora minutos); aqui não há tempo.
66. ~~**Geral 2P de 40 A** já ligado na concessionária~~ — **substituído na rodada 7** (itens 78–85): não há geral automático; o geral é o disjuntor 2P que o jogador põe no quadro.
67. **Fio quente**: corrente acima da capacidade de condução (`capacidadeConducaoA`: 1,5 = 17,5 A; 2,5 = 24 A; 4 = 32 A; 6 = 41 A; 10 = 57 A) sem o disjuntor desarmar → aviso, eletroduto em brasa e o chuveiro brilha. Ex.: chuveiro de 5500 W (25 A) em 2,5 mm² com disjuntor de 40 A.
68. **Curto** (fase com neutro ou com terra sem carga no meio): desarma a proteção de sobrecorrente de **menor corrente** no caminho (o disjuntor do circuito; o geral só se não houver outro). DR sozinho (sem disjuntor) não desarma por curto fase-neutro.
69. **DR / DDR**: desarma quando a diferença entre o que sai pela fase e o que volta pelo neutro dele passa de **30 mA** (fuga para o terra ou neutro voltando por fora do DR). Sem DR, a fuga para o terra não desarma nada (a inspeção avisa).
70. **Pente no Livre** (rodada 7: ver item 82): como na montagem, o DR alimenta os componentes à direita dele até o próximo DR. O neutro de um circuito com DR precisa voltar pela **saída 2 do DR** (não há barra de neutro separada depois do DR). Em 2P e DDR, o polo 2 é o neutro.
71. **Choque e mau contato ao energizar**: ponta descascada além de **14 mm** (ideal 10–12 + folga 2) com **≥ 50 V** → aviso de choque (cobre exposto); borne de terra (PE) com ≥ 50 V → "a carcaça dá choque"; borne frouxo ou pouco cobre (< 8 mm) com corrente → aviso de mau contato. Ponta **sem descascar não faz contato** (a isolação fica no borne).
72. **Função do fio pela cor** (para o close e as regras da montagem): azul-claro = neutro, verde-amarelo (ou verde) = terra, preto/vermelho/branco = fase/retorno. A inspeção confere a cor pelo papel real do borne onde o fio entrou.
73. **Catálogo e preços novos**: disjuntores 1P/2P curvas B e C de **6 a 63 A** (preços novos só de 6 e 63 A: 1P C6 R$ 16, C63 R$ 42; B6 R$ 19, B63 R$ 45; 2P C6 R$ 58, C63 R$ 110; B6 R$ 64, B63 R$ 120), DR 25/40/63 A, DDR C10–C40, DPS; conduíte corrugado **3/4" = Ø25 mm** e **1" = Ø32 mm**; lâmpada R$ 12 (somada ao bocal); chuveiro R$ 95 (somado à ligação); orçamento do fio = comprimento dos eletrodutos do caminho + **20 cm por ponta**.
74. **Inspeção (tecla F)**: seção mínima do circuito (1,5 mm² só iluminação; 2,5 mm² se tem tomada ou chuveiro), disjuntor maior que a capacidade do menor fio (fase/neutro) do circuito, carga prevista (100/600/5500) acima do disjuntor, chuveiro em circuito só dele, **DR exigido** conforme o item 260, cores pelo papel do borne, ponto com fio que não chega de nenhum disjuntor, as regras da montagem (aperto, decape, polaridade, terra, neutro no interruptor) e os mínimos por cômodo. Desde a rodada 28 confere também a queda de tensão, o terra e o neutro soltos (itens 242 e 247). **Não** confere altura dos pontos, ocupação (essa é cobrada ao passar o fio) nem acabamento (espelho, etiqueta, tampa).
75. **Estado inicial**: interruptor simples desligado, paralelo na posição 1, chuveiro ligado, tomada sem aparelho, geral e disjuntores desligados.
76. **Colocar no Livre**: a caixa nasce chumbada com o módulo parafusado e com espelho (tomada, interruptor e arandela em 4×2; lâmpada do teto em octogonal; chuveiro em 4×2). Não deixa a menos de **11 cm** de outra caixa, nem a menos de **10 cm do piso / 12 cm do teto** na parede. O chuveiro pode ir em qualquer parede (o box não é cobrado). Para ligar fios numa caixa pronta: close → **Soltar módulo**.
77. **Ocupação ao passar fio**: o fio só passa se todos os eletrodutos do caminho mais curto continuam dentro do limite da norma já usado (53 % com 1 cabo, 31 % com 2, 40 % com 3 ou mais).

## Livre do zero (rodada 7) — a validar pelo Kauan

Decisão do Engenheiro: no Livre a casa vem só com obra civil; a única coisa elétrica pronta é o padrão de entrada. Valores em `regras.json` → `livre.quadros` e `livre.padrao`. Contrato em `docs/LIVRE.md` ("Casa do zero").

78. **Quadro QDC de embutir** (Material → Quadro e proteção): **12 módulos = R$ 89** (30 × 40 × 9 cm) e **24 módulos = R$ 169** (54 × 40 × 9 cm), com barramentos de neutro e terra inclusos (**8 furos** cada). Simplificação: o de 24 tem o trilho numa fileira só (o de verdade costuma ter 2 fileiras de 12). Vai inteiro numa parede, a **≥ 8 cm** de qualquer caixa; um quadro por casa; centro entre 50 cm do piso e 20 cm do teto (conforme a mira).
79. **Padrão de entrada**: caixa de medição com medidor e **disjuntor do padrão de 63 A** na fachada (a concessionária entrega ligado; a Mão na caixa liga/desliga/rearma). 220 V F-N; neutro e terra a 0 V. Fica onde a planta tinha o quadro (se a parede for externa) ou na parede externa a **60 cm** da porta de entrada (até 120 cm). A entrada do cabo chega na face interna a **220 cm** do piso; o quadro tem de ficar a **≥ 25 cm** dela.
80. **Haste de terra**: haste cobreada **5/8" × 2,4 m** (NBR 13571) no chão, ao lado do padrão. Terra ideal: a resistência de aterramento **não** é calculada.
81. **Cabo de entrada**: só energiza com conduíte do padrão até o quadro e fios do padrão até o quadro (do padrão o fio não vai para caixa nenhuma). No padrão a ponta liga sozinha pela cor: **azul-claro = neutro, verde-amarelo = haste, o resto = fase**. No quadro o jogador liga (normalmente fase e neutro nas entradas do geral, terra na barra de terra). Bitolas do Material: até **10 mm²** (16 mm² não entrou).
82. **Geral e pente**: o **geral é o disjuntor 2P mais à esquerda** do trilho. O **pente sai da saída do geral** e alimenta só os componentes **encostados** à direita dele (um módulo vago interrompe o pente); o polo 2 da saída do geral vai ao barramento de neutro. Sem 2P no trilho não há pente (cada disjuntor só recebe o que for ligado na entrada dele). O barramento de terra **não** vem ligado na haste: só pelo fio verde-amarelo.
83. **Curto no cabo de entrada** (antes do geral): quem desarma é o disjuntor do padrão (63 A). Fase na barra de terra **sem** o fio da haste não é curto (a barra fica solta).
84. **Inspeção (F)**, a mais: falta o quadro; falta o cabo de entrada; sem terra da haste até a barra de terra (fora da norma); sem disjuntor geral 2P (aviso).
85. **Iluminação no Livre**: sem lâmpada de obra; luz ambiente uniforme para trabalhar em qualquer cômodo; a lâmpada instalada e acesa ilumina mais forte e quente (perfil baixa: as **2** acesas mais perto da câmera têm luz de verdade); lanterna (tecla L / ☰) opcional. O orçamento conta o quadro; o padrão (da concessionária) não entra.
86. **Save antigo do Livre** (rodada 6, com quadro e geral automáticos): é **descartado** e o jogo avisa "A casa foi reiniciada do zero".

87. **Obra na fase da elétrica** (não é norma): a casa do editor vem sem móveis, louças e ducha; só o ralo do box (rodada 29: sem escada, sacos de cimento e balde, que encurtavam o zoom). O banheiro pronto do Livre vem sem lavatório e vaso (a Obra guiada do banheiro mantém).

## Divisão, balcão e eletroduto pelo piso (rodada 9) — a validar pelo Kauan

Pedido do Kauan: separar cômodos sem parede, como o balcão entre cozinha e sala. Valores em `regras.json` → `obraCivil`. Testes em `testes/balcao.test.js`; e2e em `testes/e2e/balcao.e2e.mjs`.

88. **Divisão (sem parede)** (a antiga "Linha virtual", agora ferramenta própria no editor): separa os cômodos sem parede nenhuma. Cada lado é um cômodo com nome próprio e conta separado nos **mínimos da NBR 5410** (luz e TUG). Não precisa de porta entre os dois lados. No 3D: uma **junta escura de 1,2 cm** no contrapiso marca o limite.
89. **Balcão / meia-parede**: bloco cerâmico de **15 cm**, altura padrão **110 cm** (ajustável de **90 a 120 cm**, de 5 em 5). Separa os cômodos como a divisão e **não pede porta** (é aberto por cima). Fisicamente é sólido: o jogador não atravessa. **Não leva porta, janela nem quadro** de distribuição.
90. **Tampo do balcão**: granito escuro simples de **3 cm** de espessura com **3 cm de beiral** nas duas faces (e na ponta solta). Onde o balcão encosta numa parede, o tampo para na parede.
91. **Ponto no balcão** (tomada de bancada, interruptor, caixa): vai nas duas faces e pertence ao cômodo **do lado da face**. Distância mínima de **10 cm do piso** (Livre) e de **12 cm do topo do balcão** (no lugar dos 12 cm do teto). Na Obra guiada, o ponto sobe com a roda só até 12 cm do topo.
92. **Eletroduto pelo piso**: desce pela face da parede (ou do balcão) até o piso, anda **embutido no contrapiso** por eixos (como na laje), com o eixo **3 cm abaixo da face do contrapiso**, e sobe na outra parede ou no balcão. Vale para qualquer parede, com um ponto de passagem no piso (clique no chão). O comprimento conta a descida e a subida.
93. **Balcão não chega na laje**: conduíte entre o balcão e qualquer parede vai **sempre pelo piso**. Do balcão (ou do piso) direto para a laje **não há rota**: passe antes por uma parede inteira. Entre paredes comuns continua indo pela laje, a não ser que o jogador clique no piso.
94. **Conduíte no piso (3D)**: corrugado **laranja** (reforçado, como na laje) numa **canaleta aberta, ainda sem argamassa** (fundo escuro e rebarba clara dos lados). As regras de ocupação valem iguais (são do eletroduto, não da superfície). A regra de curvas não existe no jogo (nem na parede, nem na laje).
95. **Save da planta**: o formato sobe para a **versão 2** (balcão com altura). Projeto antigo (v1) abre igual: a linha virtual vira Divisão, e parede v1 de espessura 0 sem marca também vira Divisão.


## Rota do conduíte como na obra (rodada 11) — a validar pelo Kauan

Pedido do Kauan: "melhore a condução dos conduítes pelas paredes" (caminho estranho e visual pobre). Valores em `regras.json` → `obraCivil.tracado`. Testes em `testes/tracado.test.js` (bloco "rota de obra") e `testes/balcao.test.js`; e2e em `testes/e2e/livre.e2e.mjs`. O item 94 deixa de valer na parte "a regra de curvas não existe no jogo".

96. **Rota padrão**: da caixa na parede o eletroduto sai **vertical**, sobe até a laje, anda **reto na laje** até em cima do destino e **desce vertical** até a outra caixa (ou o quadro). Do quadro, sai por cima. Para ponto de laje (luz), sobe e vai reto até a octogonal.
97. **Diagonal na laje**: na laje (e no contrapiso) vale o trecho reto em diagonal, desde que fique dentro da casa (cômodos + espessura das paredes, conferido a cada **10 cm**). Se não couber (casa em L), usa **um "L"** (x primeiro ou z primeiro).
98. (**Trocado pelo item 227 em 23/12**) **Horizontal na parede só curto**: entre duas caixas na **mesma parede**, com diferença de altura de até **5 cm** e até **100 cm** de distância, o eletroduto vai **horizontal direto**. Fora disso, vai pela laje. Nunca há diagonal na parede.
99. **Balcão e piso**: balcão (ou destino no piso) continua indo **pelo contrapiso**: desce vertical, anda reto no contrapiso (diagonal, como na laje) e sobe vertical. Do balcão para a laje continua sem rota.
100. (**Trocado pelo item 230 em 23/12**) **Clique na parede durante o traçado**: perto da caixa e na mesma altura (regra do item 98), vale ali mesmo (horizontal curto). Senão, o clique só escolhe **por onde passa**: vira um ponto **no alto daquela parede, na laje** (ou **no pé dela, no contrapiso**, quando o caminho é pelo piso). Cliques na laje e no piso valem como estão.
101. **Rota mínima e curvas**: entre as rotas possíveis fica a que **não passa do máximo de curvas**, depois a **mais curta** e, empatando, a **de menos curvas**. Curva conta pelo ângulo: 90° = 1 curva; diagonal na laje conta o ângulo real (45° = 0,5). Máximo: **3 curvas de 90° (270°) entre caixas** (NBR 5410). Acima disso o jogo **avisa** (dica vermelha na prévia, mensagem ao terminar e item "Fora da norma" na Inspeção do Livre): **ponha uma caixa de passagem**. Não trava.
102. **Prévia ao vivo**: enquanto traça, a linha tracejada mostra o próximo trecho até a mira e a dica mostra o **comprimento total e o número de curvas** do eletroduto (ex.: "3,4 m · 2 curvas").
103. **Visual do conduíte (3D)**: tubo **contínuo** com **curvas suaves** de raio **6× o diâmetro** (20 mm → 12 cm; 25 mm → 15 cm; 32 mm → 19,2 cm), menor só quando o trecho é curto. Na parede fica **dentro do rasgo** (eixo 1/4 do raio atrás da face): o rasgo é a canaleta quebrada escura com **argamassa/reboco quebrado** (faixa clara 1,9× mais larga) em volta, até a laje. Na laje, veja o item 226 (antes o tubo ficava aparente embaixo dela, com abraçadeiras). Na caixa entra pela **orelha de cima (ou de baixo)**, parando na borda dela, com uma **bucha** cinza; do quadro sai pelo topo. Cores: amarelo na parede, laranja na laje e no piso (item 23).

## Etiquetas em tudo (rodada 11) — a validar pelo Kauan

Pedido do Kauan: "etiquetar cada fio, caixinhas, todos os itens; mirando, mostra o nome" (ex.: Fase da Área de Serviço = "FAS"). Modelo em `src/jogo/etiquetas.js`; testes em `testes/etiquetas.test.js`; e2e em `testes/e2e/livre.e2e.mjs`.

104. **Etiqueta**: texto livre curto, **até 12 caracteres, maiúsculas** (letras, números, espaço, `-`, `.`, `/`). Vale para **cada fio** (as **duas pontas são o mesmo fio**: a etiqueta aparece no quadro e na caixa), **caixa**, **módulo**, **disjuntor/componente**, **conduíte** e **quadro**. Item removido leva a etiqueta junto. Entra no **desfazer** (Ctrl+Z) e no **save**.
105. **Como etiquetar**: no Livre, **ferramenta Etiqueta** + clique no item (no mundo: fio, caixa, disjuntor, conduíte, quadro; no close: ponta de fio ou disjuntor). Na Obra guiada: **tecla T** no mundo (caixa, conduíte, fio, quadro) e a ferramenta Etiqueta no close. Abre um campo curto com **sugestões**: função + cômodo do fio (**F-AS, N-AS, T-AS, R-AS**; a sigla do cômodo sai do nome: "Área de serviço" → AS, "Sala" → SALA), os circuitos (Obra: "C1 LUZ"; Livre: LUZ/TUG/CHUV./TUE + cômodo) e as **últimas usadas**. **Enter salva, vazio tira, Esc cancela**. No toque o campo é grande (teclado do celular).
106. **Disjuntor na Obra guiada**: a etiqueta continua sendo **o circuito** (C1 LUZ, GERAL): texto que não é de um circuito não vale (o jogo avisa). No Livre o texto do disjuntor é livre e vai na **plaquinha do quadro**, como antes.
107. **Onde aparece**: a dica perto da mira mostra **nome do item · etiqueta** (ex.: "Fio 2,5 mm² preto · FAS", "Eletroduto E2 (Ø 25 mm) · EL QD"); no close, ao passar o mouse ou tocar numa ponta de fio. No 3D, **anilha** branca perto da ponta do fio com a plaquinha do texto (legível de perto, **some a mais de ~1,6 m** da câmera).
108. **Inspeção (F) do Livre**: disjuntor (ou DDR) com fio na saída e **sem etiqueta** vira item de **Acabamento** (a NBR 5410 pede os circuitos identificados no quadro). Não trava. Conduíte com mais de 3 curvas aparece como "Fora da norma" (item 101).
109. **Saves**: Livre sobe para a **versão 3** e a Obra guiada para a **versão 4** (com as etiquetas). Saves anteriores (Livre v2, Obra v1 a v3) abrem iguais, sem etiquetas.

## Emendas: conector de alavanca e emenda torcida (rodada 12) — a validar pelo Kauan

Pedido do Kauan: "e quando eu quiser derivar um fio?" / "pode colocar os conectores". Só no Livre. Valores em `regras.json` → `montagem.emendas` e `livre.precos` (`conector`, `fitaPorEmenda`). Testes em `testes/livre.test.js` (bloco "emendas"); e2e em `testes/e2e/livre.e2e.mjs`.

110. **Peças** (Material → **Emendas**): **conector de alavanca genérico** (sem marca) de **2, 3 e 5 vias** (R$ 1,60 / 2,20 / 3,40) e **fita isolante** para a emenda torcida (R$ 0,40 por emenda). Entram no orçamento.
111. **Emenda só dentro de caixa** (por construção): o conector e a emenda torcida só existem dentro de uma caixa (4×2, 4×4, octogonal ou de passagem), com ou sem módulo. Fora de caixa o jogo recusa e a dica avisa. No máximo **6 emendas por caixa**.
112. **Conector**: **1 fio por via**. Decape ideal **10 a 12 mm** (os mesmos limites de `montagem.decape`; ~11 mm). Fechar a **alavanca** = o aperto (toque na alavanca laranja, com clique). Alavanca aberta com corrente = **mau contato** (aquecimento); decape curto (< 8 mm) = mau contato; sem descascar = não faz contato; mais de 14 mm com tensão = cobre exposto (**choque**). Conector com **todas as vias ocupadas recusa** mais fio.
113. **Emenda torcida**: **2 ou 3 pontas**. "Torcer" (segurar): torção com menos de **1,0 s** = **mau contato e aquecimento**; antes de torcer as pontas não se tocam. "Fita" (segurar): menos de **1,2 s** de fita (ou nenhuma) = **cobre exposto, choque** (se tiver tensão; na Inspeção aparece sempre). Depois de torcida não aceita mais ponta; tirar uma ponta desfaz a torção e a fita.
114. **Rede**: todas as vias do conector (e as pontas da emenda torcida, depois de torcer) ficam no **mesmo nó** da rede. Uma derivação na octogonal (fase do quadro → conector 3 vias → lâmpada + segue para outra caixa) acende as duas cargas.
115. **Caixa cheia** (regra simples, aviso na Inspeção F): volume = **1 por ponta de fio** + **conector** (2 e 3 vias = 1, 5 vias = 2) + **módulo = 2**. Limite: **4×2 = 8**, **4×4 = 12**, **octogonal = 12**. Acima disso: "caixa cheia — use uma caixa maior ou de passagem". Não trava.
116. **Etiqueta e mira**: o conector leva etiqueta (ferramenta Etiqueta). Mirando (ou no close, passando o mouse/tocando) a dica mostra **"Conector 3 vias · FAS + 2 fios"** (sem etiqueta: "Conector 3 vias · 2 fios"; cheio: "(cheio)"; torcida: "falta torcer", "sem fita", "com fita ✓").
117. **Save**: Livre sobe para a **versão 4** (emendas nas caixas). Save v3 (e v2) abre igual, com as caixas sem emenda.

## Rabicho e remover fio (rodada 13) — a validar pelo Kauan
118. **Rabicho**: pedaço de fio com as duas pontas na **mesma caixa** (ou no quadro), de **10 a 30 cm** (padrão **20 cm**), preço por metro **igual ao do fio** (1,5 mm² = R$ 1,60/m → 20 cm = R$ 0,32). Conta **2 pontas** na caixa cheia. Na rede é fio normal: rabicho de **1,5 mm²** levando o chuveiro (5500 W) **esquenta**. Caso típico: fase do quadro → **conector 5 vias** na octogonal → interruptor → retorno no conector → **rabicho → bocal**; neutro no conector → **rabicho → bocal**: a lâmpada acende. Dica: "Rabicho 1,5 mm² preto · 20 cm".
119. **Remover fio**: Remover mirando a ponta de um fio tira o **fio inteiro** (as duas pontas, ligações e etiqueta) e libera o eletroduto; no close, "Tirar fio" com a ponta na Mão. Ctrl+Z desfaz. Save do Livre na **versão 5** (v4 abre igual).

## Medição: multímetro, detector e testador de tomada (rodada 15) — a validar pelo Kauan
Pedido do Kauan: "multímetro pode colocar" — descobrir por que algo não acende **medindo**, como um eletricista. Só no Livre.
120. **Ferramentas** (Material → Ferramentas, grupo "Medição"): **multímetro R$ 89**, **detector de tensão R$ 35**, **testador de tomada R$ 29**. O preço aparece no Material mas **não entra no orçamento da obra** (é ferramenta do eletricista, não fica na casa).
121. **Multímetro V~**: tensão entre as duas pontas de prova = diferença das tensões dos nós que a rede calculou (F–N **220 V**, F–T **220 V**, N–T **0 V**, mesmo nó **0 V**). Ponta num nó que não chega a nenhuma fonte (fio solto, borne vazio, circuito com o disjuntor desligado do lado da fase): **"flutuante"**. Não existe 127 V nesta casa (padrão 220 V F–N). Ponta de prova só encosta em **cobre**: borne, via de conector, emenda ou ponta **descascada** (ponta encapada recusa).
122. **Continuidade / Ω**: só com o trecho **desenergizado** — se qualquer ponta tiver mais de **5 V**, o visor mostra "⚠ tensão", o aviso **"Desligue o disjuntor para medir continuidade"** e um estalo/faísca leve (sem dano ao jogador nem ao multímetro; o jogo não tem modo realista separado, então o susto é sempre leve). Desligado: resolve a rede **sem as fontes**, com 1 V de teste entre as pontas, chaves como estão, cargas como resistência V²/P (lâmpada 100 W = **484 Ω**). Ligação direta (fio, barramento, chave fechada) = **0,0 Ω** com **bip**; bip até **50 Ω**; aberto = **OL**. O neutro e o terra só se encontram na haste/padrão, que o jogo não liga entre si: N–T desligado lê OL.
123. **Alicate (A)**: corrente no fio mirado (mundo) ou tocado (close), sem abrir o circuito = a corrente que o solucionador passou naquele condutor. Lâmpada de 100 W em 220 V: **0,45 A** (P/V) na fase e no neutro.
124. **Detector de tensão**: acende e apita com **50 V ou mais** (para o terra/neutro) em qualquer nó do alvo: fio (as duas pontas), caixa (todos os bornes, vias e pontas dela), quadro, conduíte (os fios dele). Acusa o **retorno com o interruptor ligado** e o **bocal com 220 V com a lâmpada apagada quando o neutro está no interruptor** (o interruptor corta o neutro; os dois contatos do bocal ficam com fase).
125. **Testador de tomada (3 LEDs)**: cada LED acende com 50 V ou mais entre um par de contatos — **F–N** (âmbar), **F–T** (âmbar), **N–T** (vermelho). Legenda: **110 correta · 100 sem terra · 010 sem neutro · 101 fase e neutro invertidos · 001 fase no terra · 000 sem energia** (outro padrão: "ligação errada"). Limitação conhecida do testador de verdade: fase no F **e** no terra ao mesmo tempo também dá 101.


## Quadro 100% manual e arsenal (rodada 16) — a validar pelo Kauan
Pedido do Kauan: "Eu quero fazer TODAS as ligações no quadro, não quero que nada no quadro seja automático. E também quero poder colocar barramentos, usar os rabichos e tudo. Também verifique se tem algum componente faltando no arsenal." Só no Livre (a Obra guiada não mudou).
126. **QDC vazio + barramentos avulsos**: o QDC 12/24 vem **só com trilho e tampa** ("barramentos vendidos à parte"). Barramento de **neutro (azul)** e de **terra (verde)**, de **8** (R$ 14) ou **12 furos** (R$ 19), preso em **posição livre** no fundo (acima ou abaixo do trilho, sem encostar em outro, passo de 5 mm), com prévia fantasma. Cada furo aceita **até 2 fios**. O barramento só vira neutro ou terra pelo que se liga nele; a **cor entra na Inspeção** (neutro na barra verde / terra na azul = fora da norma).
127. **Pente (barramento de fase)** monofásico (R$ 2,50/polo) ou bifásico (R$ 3,80/polo), **cortado de 2 a 12 polos**, encaixado por cima dos **bornes de entrada** de disjuntores vizinhos. Só leva fase entre os polos onde encaixou (no bifásico os pinos alternam as duas barras) e **precisa de um fio ou rabicho de alimentação** num dos bornes dele. O pino do pente **ocupa um lugar do borne**: com pente, o borne aceita só **mais 1 fio** (2 condutores no máximo).
128. **Nada liga sozinho**: sem pente automático, sem polo 2 do geral na barra de neutro, sem DR alimentando os encostados, sem barra de terra pronta e, no **padrão de entrada**, as pontas não ligam mais pela cor: o jogador abre o **close do padrão** (E/Mão na caixa de medição) e liga a fase no **F** (saída do disjuntor do padrão), o neutro no **N** e o terra na **⏚ (haste)**, com descape e aperto. O DR/DDR só funciona com entrada e saída de fase **e de neutro** ligadas pelo jogador. Inspeção nova: borne sem aperto (quadro e padrão), mais de 2 condutores num borne, geral sem neutro, barramento sem alimentação, pente sem alimentação, neutro de circuito com DR fora do DR, ponta solta no padrão, cor errada. Save do Livre **versão 6**: o v5 migra (barras → B1/B2 no mesmo lugar, padrão pela cor, geral → rabicho azul para a barra, pente automático de 1P/DPS → pente + rabicho preto); com DR/2P/DDR no pente automático, abre **com o quadro desligado** e o aviso "o quadro agora é todo manual: refaça as ligações". **Simplificação**: sem ponteira/terminal tubular — o fio do jogo é sólido (rígido), que vai direto no borne.
129. **Interruptor intermediário (four-way)** R$ 32 (+ suporte e espelho): bornes **A1, A2** (travessas de um lado) e **B1, B2** (do outro). Posição 1 liga A1–B1 e A2–B2; posição 2 cruza (A1–B2, A2–B1). Entre dois paralelos, qualquer um dos 3 pontos troca o estado da lâmpada.
130. **Módulos combinados num 4×2** (escolhidos no Material ou trocados no close da caixa): **tomada dupla** R$ 24 (cada tomada com F/N/PE próprios: L1 N1 ⏚1 e L2 N2 ⏚2; a de baixo recebe por rabicho), **interruptor + tomada** R$ 26, **interruptor duplo (2 teclas)** R$ 22 (cada clique: tecla 1 → as duas → tecla 2 → nenhuma), **espelho cego** R$ 4 (sem bornes). O aparelho da tomada dupla vai na tomada de cima.
131. **Campainha**: **botão pulsador** R$ 14 (4×2, fecha L–R só enquanto aperta: ~1,2 s) e **cigarra** R$ 38 (4×2, carga de **8 W** entre F e N): **toca o som** quando passa a ter tensão.
132. **Lâmpadas com potência**: LED **9 / 12 / 15 W** (R$ 10 / 13 / 17), incandescente **60 W** (R$ 9) e **100 W** (R$ 12, a "Lâmpada no teto" de antes: o padrão continua **100 W**), **plafon LED 18 W** (R$ 18 + 39). A carga na rede (corrente, disjuntor, aquecimento) segue a potência.
133. **Aparelhos na tomada** (a Mão na tomada passa por eles e volta para "sem aparelho"): **geladeira 150 W, TV 100 W, ferro 1000 W, micro-ondas 1200 W, ar-condicionado 1000 W**. Ar-condicionado em tomada de **10 A** = fora da norma ("pede tomada de 20 A"); em circuito com outros pontos = aviso ("circuito só dele"). O aparelho genérico de 600 VA dos saves antigos continua valendo.

## Instalação 127/220 V (rodada 17) — a validar pelo Kauan
Pedido do Kauan: "podia colocar instalação 127V, pq é o padrão geralmente". Só no Livre. Valores em `regras.livre.fornecimento`, `regras.livre.cargas.chuveiro127W` e `regras.livre.aparelhos.lista[].tensaoV`.
134. **Tipo de fornecimento** escolhido ao começar a casa: **127/220 V bifásico** (F1 + F2 + N + terra, o padrão Cemig/MG e o recomendado na tela) ou **220 V monofásico** (F + N + terra, o de antes). Trocar no menu ☰ reinicia a energia (padrão ligado, quadro desligado, sem queimados) e, voltando para monofásico, solta a F2 do padrão. **Trifásico ainda não** (falta disjuntor 3P e DR tetrapolar). Saves antigos abrem como 220 V monofásico.
135. **Rede com fases defasadas**: F1 = **127 V ∠0°**, F2 = **127 V ∠−120°** em relação ao neutro (aterrado no padrão) → F1–F2 = **220 V** (127 × √3 = 219,97). Cargas resistivas G = P/V² com o V nominal da carga; DR = **soma fasorial** das correntes dos polos (carga F1–F2 equilibrada não desarma; fuga de uma fase para o terra desarma); curto F1–F2 desarma o 2P ("fase com fase").
136. **Tensão das cargas**: lâmpadas LED/plafon/100 W de antes e a campainha = **bivolt** (127 ou 220). Incandescente 100 W **127 V** e **220 V** (novas). Aparelhos: geladeira **127 V** 150 W, TV **bivolt**, ferro **127 V**, micro-ondas **127 V**, ar-condicionado **220 V** (em F + F). Na casa 220 V monofásica os de 127 V viram 220 V (quem mora em rede 220 compra 220). Chuveiro **220 V 5500 W** (F1 + F2 com disjuntor 2P; o de antes) ou **127 V 5400 W** (F + N).
137. **Tensão errada**: aparelho com mais de **1,25 ×** a nominal (127 V em 220 V) **queima**: faísca, estalo, aviso e ele para (sai da rede) até trocar o aparelho (Mão na tomada / desligar e ligar o chuveiro). Abaixo de **85 %** da nominal (220 V em 127 V) fica **fraco**: lâmpada com **(127/220)² ≈ 33 %** do brilho (acende fraca, sem halo), chuveiro **morno**, aparelho "fraco".
138. **Tomada e testador**: a tomada ganha a **marcação da tensão do circuito** (127 V se F + N, 220 V se F1 + F2), vista na mira; o testador mostra a tensão ("127 V · correta"). Multímetro: **127 V** entre F e N, **220 V** entre F1 e F2, **0** entre fases iguais. O detector continua igual.
139. **Quadro bifásico**: geral **2P** com F1 e F2 (o neutro vai direto para a barra de neutro, sem passar pelo geral); o pente bifásico leva F1 e F2 alternados; DR bipolar (F + N ou F1 + F2). O polo 2 de um disjuntor ou o "N/F" do chuveiro com a F2 conta como fase na Inspeção das cores (vermelho ali não é "neutro errado").
140. **Inspeção (127/220 V)**: circuito 220 V F1–F2 protegido só numa fase (disjuntor 1P) = **fora da norma** ("use disjuntor 2P"); neutro levado até o chuveiro 220 V = dica ("não precisa"); chuveiro 220 V em F + N = "fica morno"; chuveiro 127 V entre fases = "queima"; **desequilíbrio**: carga prevista de F1 e F2 (circuito F–F divide a carga entre as duas) com diferença acima de **30 %** da maior = aviso de boa prática.

## Caderno do eletricista (rodada 18) — a validar pelo Kauan
Pedido do Kauan: "Queria uma forma de 'ajuda' para ter informações sobre os disjuntores e uma 'calculadora' para somar os circuitos de tomadas 20A, 10A, Iluminação [...] eu tenho que ter liberdade para escolher os circuitos, escolher quais somar e ainda assim o jogo não pode ficar poluído." Só no Livre. Valores em `regras.caderno` e `regras.fatorAgrupamento`; textos em `src/jogo/guia.js`, contas em `src/jogo/calculadora.js`.
141. **Fator de agrupamento** (`fatorAgrupamento.tabela`, NBR 5410 tab. 42, circuitos no mesmo eletroduto): 1 = 1,00 · 2 = 0,80 · 3 = 0,70 · 4 = 0,65 · 5 = 0,60 · 6 = 0,57 · 7 = 0,54 · 8 = 0,52 · 9 a 11 = 0,50 · 12 a 15 = 0,45 · 16 a 19 = 0,41 · 20 ou mais = 0,38. **Só a calculadora usa** (campo "No conduíte" de cada linha); o motor e a Inspeção continuam sem agrupamento.
142. **Sugestão com folga** (`caderno.folgaEstrita: true`): a norma pede IB ≤ In ≤ Iz; a calculadora não deixa nada no limite: disjuntor **acima** de IB e fio com Iz × fator **acima** do disjuntor. Por isso o chuveiro de 5500 W em 220 V (25 A) dá **32 A e 6 mm²** (com ≤ daria 25 A e 4 mm²). O cartão H do disjuntor mostra o fio mínimo **pela norma** (Iz ≥ In) e avisa "no limite" (ex.: C32 → 4 mm², Iz 32 A, no limite). Disjuntores dos circuitos: `disjuntoresComerciaisA`; o geral também pode ser o 63 A do Livre. Corrente I = P/V com fator de potência 1 (W ≈ VA) e **sem fator de demanda** (tudo ligado junto).
143. **Curvas** (`caderno.curvas`): **B** = cargas resistivas e iluminação, dispara no curto de **3 a 5 × In**; **C** = motores, tomadas e picos, **5 a 10 × In**. Curva sugerida por tipo de linha (`caderno.tipos`): Iluminação B, TUG 10 A C, TUG 20 A C, TUE C, Chuveiro B, Outro C. Mínimos de fio pelo `secaoMinimaMm2` (Outro = o da TUG).
144. **Atalhos de potência** (`caderno.atalhos`): lâmpada **100 W** (= `livre.cargas.luzW`), TUG **100 VA** e **600 VA** (NBR 9.5.2; o 600 = `potenciaMinimaVA.tomadaAreaMolhada`), chuveiro **5400 W 127 V** e **5500 W 220 V** (= `livre.cargas`), ar-condicionado **1000 W**; ou potência livre. Limites da tela: 40 linhas, 12 itens por linha, quantidade até 99, potência até 20 000 W.
145. **Avisos da calculadora** (só texto, nada trava): tomada de 10/20 A com disjuntor maior que ela; TUE/chuveiro acima de **10 A** (`circuitoExclusivo`) com mais de 1 carga; **luz e tomada na mesma linha acima de 16 A** (`caderno.misturaLuzTomadaAteA`, NBR 9.5.3.3); passa do maior disjuntor; nenhum fio aguenta com o agrupamento; total acima do disjuntor do padrão (63 A); desequilíbrio F1/F2 acima de **30 %** da maior (o mesmo `livre.fornecimento.desequilibrioFrac` da Inspeção). Linha de 220 V no bifásico (F1 + F2) põe metade da potência em cada fase e a corrente inteira nas duas.
146. **Importar do quadro**: uma linha por disjuntor/DDR com circuito (o mesmo `circuitosLivres` da Inspeção): lâmpada pela potência dela, **cada tomada = 600 ou 100 VA** (item 261, como a Inspeção) ou a carga dos aparelhos ligados nela, se for maior (rodada 28, item 247), chuveiro pela tensão. Tipo da linha: chuveiro → Chuveiro; tem tomada de 20 A → TUG 20 A; tem tomada → TUG 10 A; só luz → Iluminação. Importar de novo **atualiza** a linha do mesmo disjuntor (mantém o "somar" e o "No conduíte"). "Instalado" compara pela norma (IB ≤ In ≤ Iz × fator, fio no mínimo, tomada ≥ disjuntor) com ✓ ou ⚠.
147. **Textos da ajuda H e do Guia** (a conferir): DR "exigido em banheiro, cozinha, área de serviço e áreas externas" (NBR 5410 5.1.3.2.2; a Inspeção segue o item 260); DPS entre fase e terra na entrada; tomada aguenta In × V (20 A × 127 V = 2540 W); plugue de 10 A entra na de 20 A, o contrário não; mínimo de luz por cômodo (`minimosPorComodo.luz`). O caderno é salvo com a casa (save do Livre **versão 8**; o v7 abre com o caderno vazio) e o Ctrl+Z não mexe nele.

## Organizar o quadro, rabicho e celular (rodada 19) — a validar pelo Kauan
Pedido do Kauan: "Quero que coloque a opção de organizar o quadro melhor, escolher a cor do rabicho e também a bitola, tentar deixar a tela mais limpa e jogável no mobile." Só no Livre. Valores em `regras.livre.precos.canaleta`, `regras.livre.precos.tampaCega` e `regras.livre.organizar`.
148. **Canaleta para quadro**: **R$ 18,00** (peça opcional, uma por quadro, de 12 ou 24 módulos); conta como boa prática na Inspeção. Fio fora da canaleta **não é erro**: só a dica "organize os fios".
149. **Tampa cega** (espaço de reserva de 1 módulo DIN): **R$ 1,50** cada.
150. **Pentear fios**: do borne o fio vai **reto** até a canaleta de cima (entradas) ou de baixo (saídas), corre por ela e sobe pela lateral até o eletroduto; chicote agrupado pela **etiqueta** do fio (sem etiqueta, pela peça do borne), com abraçadeiras. Canaletas a **6,2 cm** do centro do trilho, pistas de 3 mm.
151. **Lupa no celular**: aparece arrastando uma ponta a até **60 px** de um borne/furo; zoom **2,5×**, círculo de **124 px**, ~96 px acima do dedo.
152. **Zoom no toque**: tocar num borne com a câmera mais longe que **80 %** do enquadramento aproxima para **72 %** da distância; **toque duplo** (até 320 ms) aproxima para **55 %**, o segundo volta ao enquadramento.
153. **Rabicho**: bitolas do seletor **1,5 / 2,5 / 4 / 6 / 10 mm²**, comprimento 10–30 cm de **5 em 5 cm**, cores do jogo (preto, vermelho, azul-claro, verde-amarelo, branco). Sugestão: a bitola e a cor do fio da ponta na mão (de onde a derivação sai).

## Casa pequena e zoom para mexer nos equipamentos (rodada 20) — a validar pelo Kauan
Pedido do Kauan: "Coloca um modelo de casa pequena, e melhora o zoom para mexer nos equipamentos, especialmente no mobile." Planta em `src/jogo/planta/modelos.js` (`modeloCasaPequena`); números do zoom em `regras.livre.zoom`.
154. **Planta da Casa pequena** (casa popular, 8,00 × 6,50 m nos eixos = **52 m² construídos**, **47,5 m² internos**): sala **16,4 m²** (com o hall dos quartos) e cozinha **5,7 m²** integradas pelo **balcão de 110 cm** (2,10 m) com **passagem livre de 1,20 m** perto da fachada; quarto 1 **9,1 m²** e quarto 2 **9,4 m²** no fundo; banheiro **3,3 m²** (1,58 × 2,07 m internos) com **box 90 × 90** e basculante; área de serviço **3,7 m²** ao lado da cozinha, com porta para o quintal. Externas **15 cm**, internas **12 cm**, pé-direito 270. Portas: entrada **90** (sala, na fachada), quartos **80**, banheiro **70**, cozinha → serviço **70**, serviço → quintal **80**. Janelas: correr 120 nos quartos e na cozinha, correr 150 na sala, basculante 60 no banheiro e no serviço. O quadro da planta fica na **sala, na fachada, a 1,05 m da porta**: no Livre ali fica o **padrão de entrada** (do lado da rua).
155. **Limites do zoom no close**: no zoom máximo um objeto de **8 mm** (furo de barra) na peça sob o centro da tela ocupa **80 px** (o furo fica ~3 cm atrás da frente da barra: medido **45 px em 844 × 390**, 74 px em 1366 × 768; a meta é ≥ **44 px**); a câmera para **2 cm** antes da peça sob o centro (não atravessa disjuntor, barra nem o fundo do quadro). O mais longe é **1,5 ×** o enquadramento (ou a parede atrás).
156. **Foco no item**: tocar/clicar num **borne, furo, parafuso, disjuntor, barramento, pente ou conector** enquadra a região em **250 ms** (a **ponta não**: pegar a ponta é para ver os destinos) (raio de **3,5 cm** no borne, **5 cm** na peça, **4 cm** no conector, ocupando **55 %** da altura da tela). Só mexe se a câmera estiver mais longe que **1,2 ×** o foco ou se o item estiver fora do miolo (60 %) da tela; nunca afasta. Substitui a aproximação de 72 % do item 152 (o toque duplo continua igual).
157. **Ver tudo e botões**: "Ver tudo" volta ao enquadramento (sem pan nem órbita) em 250 ms; **+ / −** multiplicam a distância por **0,7** / **1/0,7**. PC: coluna pequena no canto direito do close e as teclas **0** (Ver tudo), **+** e **−** (estavam livres). Celular: os três ficam na primeira linha do **"Mais"** (o close continua com **8** controles visíveis); o zoom principal no celular é a pinça (no ponto entre os dedos), o toque no item e o toque duplo.
158. **Pinça e roda no ponto, inércia**: a pinça aproxima o ponto entre os dedos e a roda o ponto sob o cursor (medido: o ponto anda **0–2,5 px**). Soltar o pan (dois dedos ou botão direito) ainda andando continua com inércia leve (**atrito 7/s**: para em < 1 s, sem quicar no limite).
159. **Seta e mira**: com uma ponta na mão, se o borne mais provável (livre, da cor do fio: azul-claro → barra/borne N, verde-amarelo → terra, o resto → entrada/saída; o mais perto) estiver fora da tela, uma **seta amarela** na borda aponta para ele. **No mundo**: segurar o **Usar** (celular, depois de **220 ms**) ou a tecla **Z** (PC; o botão direito já remove no Livre) estreita o FOV para **70 %** (50° → 35°) em ~0,2 s, e solta ao parar de segurar.

## Emendas na bancada: puxar para fora da caixa (rodada 21) — a validar pelo Kauan
Pedido do Kauan: "Muitas emendas de 5 ficam injogáveis em uma caixa octogonal, até no PC, como podemos melhorar?" Decisão: como na obra, o eletricista **puxa as emendas para fora da caixa**, trabalha com os fios esticados e empurra tudo de volta. Números em `regras.livre.bancada`; lógica pura em `src/jogo/bancada.js`.
160. **Quando abre puxada**: sozinha com **2 ou mais emendas** ou **mais de 6 pontas** na caixa (só no Livre, com o módulo solto). Os botões **"Puxar para fora"** e **"Guardar na caixa"** valem em qualquer caixa com fio ou emenda; a escolha do jogador fica gravada na caixa (`bancada: true/false`; sem escolha = automático). Parafusar o módulo guarda tudo. É só a posição de exibição: descascar, enfiar na via, alavanca, torção e fita são os mesmos.
161. **Tamanho na bancada**: o conector aparece **2 ×** maior (só a vista; via a 1,24 cm), em grade a **7 cm** da parede, com **0,5 cm** entre conectores e **0,9 cm** entre linhas; pontas soltas em leque com **0,95 cm** entre vizinhas e **1,15 cm** entre as duas fileiras desencontradas, **0,8 cm** a mais entre grupos (etiqueta, senão cor: preto, vermelho, branco, azul-claro, verde-amarelo). Meta no enquadramento padrão: vias a **≥ 44 px no celular** e **≥ 28 px no PC**, pontas a **≥ 44 px**. Medido (e2e, octogonal com 3 conectores de 5 vias e 10 pontas): celular 844 × 390 → vias **45,2 px**, pontas **57 px**; PC 1366 × 768 → vias **59,5 px**, pontas **74 px** (o PC fica limitado a **48 px/cm** para não ficar gigante). Teste puro com 4 conectores + 12 pontas: celular **≥ 44 px**, PC **≥ 28 px**.
162. **Foco num conector**: tocar/clicar no corpo do conector o isola (os outros e os fios deles ficam com **20 %** de opacidade), a câmera enquadra ele à esquerda e aparece o painel com os **fios disponíveis** da caixa em chips ("Fio 1,5 preto · FAS", "Rabicho 1,5 azul · F7/1" — repetido leva o fio e a ponta). Tocar no chip **enfia a ponta na próxima via livre** (se já estiver descascada); sem decape avisa **"Descasque primeiro"** e pega a ponta. A alavanca continua no toque. No foco o conector chega a até **65 px/cm** (medido: vias a **58 px** no celular e **81 px** no PC). **Esc** ou **Voltar** sai do foco. Arrastar a ponta continua valendo.
163. **Filtro e rótulos**: seletor compacto "Todos · etiquetas · cores" (PC: em cima à esquerda; celular: no "Mais") esmaece o que não é do filtro. Na bancada os rótulos são só do conector em foco (número das vias) e da ponta na mão; cada conector mostra um contador pequeno **"3/5"** (verde quando cheio).
164. **Inspeção**: emendas fora da caixa ao sair = **aviso** "emendas fora da caixa — toque em Guardar na caixa" (não trava nada). O save guarda a escolha (versão continua **8**; valor inválido volta ao automático).

## Tutorial "Primeira instalação: banheiro" e portas que abrem (rodada 22) — a validar pelo Kauan
Pedido do Kauan: "Quero que faça o modo guiado, o guia de circuito de iluminação de uma casa bem pequena, pode ser somente o banheiro, guiando para fazer a iluminação e uma tomada com circuitos separados e um disjuntor geral, também um DR. Coloque uma porta para que o jogador não fique tão preso, deixe a opção de abrir ou fechar porta também." Peças, bitolas e cores em `regras.livre.tutorial`; textos em `src/jogo/guia.js` (`textosTutorial`); lógica pura em `src/jogo/tutorial.js`.
165. **Porta**: o banheiro pronto, a casa pequena e as casas do editor (no Livre) têm batente e **folha de madeira** que abre **90°** para dentro do cômodo, com **0,4 s** de animação e som (rangido ao abrir, batida ao fechar). Começa **aberta**; a **Mão** (clique/Usar) ou o **E** (no celular: Abrir) mirando a folha abre e fecha. Fechada bloqueia o vão; aberta deixa passar (colisão da folha, não fecha em cima do jogador: "Saia da frente da porta"). A mira atravessa a porta aberta (a folha só é alvo da Mão/E). O estado aberta/fechada fica salvo com a casa. A Obra guiada continua com a porta fixa.
166. **Quadro do tutorial (127/220 V bifásico)**: QDC 12, barra de neutro (azul) e de terra (verde), **geral 2P C40** (F1 e F2 do cabo de entrada nas entradas), **DR 2P 40 A 30 mA** (a NBR 5410 exige DR no banheiro), **1P B10** (luz) e **1P C20** (tomada) lado a lado com **pente** de 2 polos. Rabichos: **preto** saída 1 do geral → entrada 1 do DR; **preto** saída 1 do DR → pente; **azul** saída 2 (N) do DR → barra azul. O **neutro do cabo de entrada entra direto no N do DR** (entrada 2), não na barra: assim fase e neutro dos dois circuitos passam pelo DR. A **F2 fica de reserva** (sai do geral e não vai a lugar nenhum): a Inspeção agora trata isso como **aviso** no bifásico (antes era "incompleto"). Rabichos do quadro em **10 mm²** (a bitola do cabo de entrada).
167. **Cores e bitolas do roteiro**: iluminação **1,5 mm²** — fase **preta** e neutro **azul-claro** do quadro à octogonal; da octogonal ao interruptor, fase **preta** e retorno **branco** (retorno da mesma cor da fase não conclui o passo: "passe o retorno em branco"). Tomada **2,5 mm²** — fase **preta**, neutro **azul-claro**, terra **verde-amarelo** (fio de 1,5 na tomada não conclui o passo e a dica lembra o mínimo). Cabo de entrada **10 mm²**: F1 **preto**, F2 **vermelho**, neutro **azul-claro**, terra **verde-amarelo**, conduíte **1"**; os circuitos em **3/4"**. Aceita também a fase direto do quadro ao interruptor (passando pela octogonal sem emenda).
168. **Ligações nas caixas**: octogonal com **conector de 2 vias** juntando a fase do quadro e a fase que vai ao interruptor; neutro **direto no N do bocal**; retorno no **F do bocal**. Interruptor: fase no **L** e retorno no **↑** (o simples é simétrico: trocados também valem). Tomada: **L, N e ⏚**. Cada ponta: descascar (~11 mm), encostar no borne, apertar (conector: fechar a alavanca) — o tutorial mostra o próximo detalhe e destaca o borne ou a ponta no close.
169. **Conclusão do passo pelo estado** (nunca por "próximo"): cada um dos 14 passos termina quando o jogo mostra que foi feito; testador **"correta"**, multímetro **115–135 V** entre L e N no close da tomada e **Inspeção aberta sem nada grave** (choque, desarma, queima, esquenta, fora da norma) entram como eventos. Etiquetas **LUZ** (B10) e **TUG** (C20). Erros comuns explicados sem travar: DR desarmado por fuga com o neutro da entrada na barra ("o neutro do cabo de entrada tem que entrar no N do DR"), neutro no interruptor, curto, sobrecarga e queima.
170. **Tela do tutorial**: só **+1 controle** — o cartão de 1 linha no topo ("Passo 5/14 · …"; no celular um círculo de 44 px com o número). Tocar (ou **T** no PC) abre a explicação, os itens do passo, o erro e **"Mostrar onde"** (anel amarelo pulsando no alvo e seta na borda se ele estiver fora da tela; no close, anéis no borne/ponta certos). **Dica**, **Pular passo** (pede confirmação) e **Sair do tutorial** ficam no ☰. O Material destaca os itens do passo (borda amarela e ponto na aba), sem bloquear nada. O progresso, o tempo e os eventos ficam no save da casa do tutorial (`simulador-eletricista:livre:banheiro-tutorial`, separado do Livre no banheiro). Na tela inicial, **"Tutorial · Banheiro"** é o primeiro botão do Livre (destacado para quem nunca jogou o Livre); depois "Continuar tutorial (passo n)" ou "Casa do tutorial".

## Leis da física no Livre (rodada 23) — a validar pelo Kauan
Pedido do Kauan: "trabalhar nas leis da física no jogo, deixar o mais realista possível". Valores em `regras.livre.fisica`; lógica em `src/jogo/rede.js`, `termica.js` e `fisica.js`. **Todos os números abaixo foram citados de memória (norma/catálogo) ou escolhidos para o jogo: todos a validar.**
171. **Fio com resistência** — R = ρ·L/S com ρ = **0,021 Ω·mm²/m** (o valor que a calculadora já usava) e o comprimento real de cada condutor (ida e volta contam). Daí saem a queda de tensão e a corrente de curto.
172. **Resistência de contato** (por ponta) — borne apertado **0,5 mΩ**; parafuso frouxo/alavanca aberta **100 mΩ**; pouco cobre **50 mΩ**; emenda torcida curta **60 mΩ**; contato de interruptor e DR **5 mΩ**; polo de disjuntor = **1,5 W** de perda na corrente nominal.
173. **Entrada da rede** — **0,04 Ω** por fase e **0,04 Ω** no neutro (curto no padrão de ~1,6 kA em 127 V e ~2,7 kA entre fases). Haste de terra **10 Ω**.
174. **Neutro aterrado no padrão** (neutro e terra ligados só lá, esquema TN-S na casa): curto para o terra volta pelo cabo. O multímetro mostra décimos abaixo de 10 V: N–T de alguns décimos a poucos volts com carga é normal (queda no neutro).
175. **Curva térmica do disjuntor** — 1,13 In não desarma; 1,45 In desarma em até 1 h; 2,55 In entre 1 e 60 s (NBR NM 60898). No jogo, a frio: limiar em **1,35 In**, 1,45 In em **~5 min**, 2,55 In em **~49 s**. Rearmado quente, cai antes.
176. **Magnético** — faixa da norma B **3 a 5 In**, C **5 a 10 In**; o jogo usa o meio: **B 4 In**, **C 7,5 In**. Cai **todo** disjuntor cuja corrente passa do limiar: num curto perto do quadro caem o do circuito, o geral e o do padrão (63 A curva C) juntos.
177. **Capacidade de interrupção** — **3 kA** em todos os disjuntores; acima disso o evento "proteção danificada". Com a entrada do item 173, um curto normal da casa não chega lá.
178. **Temperatura do fio** — ambiente **30 °C**; Iz leva o PVC a **70 °C**; limite em sobrecarga **100 °C** (NBR 5410, tabela 35), que estraga a isolação depois de **30 min** acumulados; em curto **160 °C**, na hora; cobre funde a **1083 °C**. I²t com **k = 115**. Em sobrecarga lenta a massa da isolação multiplica a constante de tempo por **2,5** (entre o curto e a sobrecarga, ver item 248).
179. **Agrupamento** — a tabela 42 (a da calculadora) agora piora a dissipação do fio de verdade; só contam condutores com mais de **30 %** da corrente que aguentam (2 condutores = 1 circuito).
180. **Borne** — temperatura do fio + **9 °C por watt** do contato, constante de tempo **90 s**, queima em **150 °C**. Ex.: frouxo com 10 A passa de 120 °C; com 25 A queima. Rodada 28: ele acompanha a temperatura que o fio tem na hora (item 246).
181. **Tempo** — **1 s de jogo = 1 min real** para aquecer e desarmar. A partida de motor corre em tempo real. Disparo magnético em **10 ms** (o calor desse tempo entra no fio).
182. **Cargas** — lâmpada de uma tensão, chuveiro e resistivos seguem V²/R; **bivolt = fonte eletrônica**: mantém a potência de **90 a 264 V** e só queima acima de 275 V. Motor: fator de potência e corrente de partida (rotor com tensão baixa **não** puxa mais corrente: simplificação).
183. **Regras antigas corrigidas** — (a) o disjuntor desarmava na hora com qualquer corrente acima de In; (b) no curto só caía o de menor corrente; (c) a curva B/C não mudava nada; (d) aparelho bivolt entre 127 e 220 V (ex.: 170 V com o neutro solto) era tratado como tensão errada e queimava; (e) neutro e terra não se encontravam no padrão. Fica a dúvida: a lâmpada incandescente "bivolt" do menu não existe na vida real (deveria ser 127 ou 220 V).

## Aparelhos na tomada (rodada 23) — a validar pelo Kauan
Pedido do Kauan: um arsenal de itens para ligar na tomada, com um menu que aparece ao "usar" a tomada. Dados em `regras.livre.aparelhos`; lógica em `src/jogo/aparelhos.js`. Os valores são típicos de modelos vendidos no Brasil, escolhidos sem consultar catálogo: confira os que você conhece de cabeça.
190. **Arsenal (32 aparelhos)**: potência, tensão, fator de potência e partida de cada um em `regras.livre.aparelhos.lista`, em 6 categorias (cozinha, sala, quarto, banheiro, serviço, ferramentas). Na casa 220 V monofásica, os de 127 V viram 220 V com a mesma potência.
191. **Partida dos motores** (`partida: { fator, segundos }`): geladeira 6× por 0,5 s, lavadora 5× por 0,6 s, compressor 6× por 1 s, ferramentas 4×, ventilador 3× por 1 s, ar-condicionado 3× por 0,5 s.
192. **Plugue de 20 A** (pino de 4,8 mm): fritadeira, forno elétrico, cooktop de indução, ar-condicionado, aquecedor, secador 1900 W, aspirador, lavadora de pressão, serra mármore e compressor. Não entra na tomada de 10 A nem no benjamim; o de 10 A entra na de 20 A. Nenhum aparelho passa da corrente do próprio plugue.
193. **Tensão errada entra**: o jogo não impede ligar 127 V em 220 V; o menu mostra a tensão da tomada e a de cada aparelho (em vermelho quando não combina).
194. **Tomada dupla e conjunto interruptor + tomada**: cada tomada da dupla aceita um aparelho (vale a metade mirada; o menu troca entre as duas). No conjunto, mirar em cima aciona o interruptor e do meio para baixo abre o menu. As duas contam como tomadas de 10 A.
195. **Benjamim (3 tomadas) e extensão (4 tomadas)**: 10 A no total, só na tomada da parede, sem um dentro do outro. Acima de 10 A o jogo avisa que esquenta; a Inspeção lembra que é para uso rápido.
196. **Circuito próprio**: ar-condicionado, forno elétrico e cooktop dividindo o circuito com outros pontos geram aviso na Inspeção.
197. **Preço dos aparelhos** (`preco`): só informativo, não entra no orçamento da obra.

## Danos dos erros (rodada 23) — a validar pelo Kauan
Pedido do Kauan: "colocar no jogo as consequências dos erros de forma real, por exemplo, fio derretido, tem que trocar e colocar outro; equipamentos na tomada foram danificados; disjuntor derreteu, coisas assim". Valores em `regras.livre.danos`; lógica em `src/jogo/danos.js`. **Comportamentos escolhidos pelo mais provável na prática e preços de memória: todos a validar.**
210. **Fio com a capa derretida** continua conduzindo, com cobre à mostra (choque). **Dois fios derretidos no mesmo eletroduto se encostam** (contato de **0,02 Ω**): curto, e religar desarma de novo até trocar. Um só derretido não dá curto. Fio com o cobre fundido = circuito aberto.
211. **Borne queimado** (tomada, interruptor, bocal, chuveiro, conector, barramento): a peça está perdida e o contato fica **aberto** (na vida real pode ficar intermitente). O fio continua com tensão até a ponta.
212. **Disjuntor, DR ou DDR com borne queimado**: derrete e **não liga mais**.
213. **Disjuntor que cortou um curto acima da capacidade (3 kA)**: os **contatos soldam**; ele não corta mais nem protege, e só a proteção de trás desliga. O do padrão, danificado, fica aberto.
214. **Lâmpada e resistência do chuveiro** com tensão errada queimam e só voltam trocando (Remover troca no lugar): lâmpada pelo preço do catálogo, **resistência R$ 45,00**. Ligar e desligar não conserta mais.
215. **Aparelho queimado** é o do jogador: não liga em nenhuma tomada até ser trocado no menu (preço do item 197).
216. **Padrão queimado**: a concessionária troca, **R$ 260,00** (Remover no padrão).
217. **Cheiro de queimado antes do dano**: aviso a partir de **100 °C** no fio ou no borne, só se ele for mesmo passar do limite. Num borne muito ruim sobram poucos segundos de jogo.
218. **Prejuízo**: soma o preço da peça quando ela queima (o fio inteiro, por metro) e aparece na Inspeção, separado em material e aparelhos. Nunca volta. A peça nova entra no custo normal.
219. **Choque**: encostar em ponta descascada, ou de fio derretido, com **50 V ou mais** dá um clarão e um aviso (no máximo um a cada **6 s**). Ali você está sempre de bota: a corrente é mínima e o DR nem vê. Para levar choque de verdade, item 269.
220. **Lâmpada padrão = LED 9 W bivolt** (R$ 10), no teto e na arandela, no lugar da incandescente bivolt de 100 W, que não existe (ok do Kauan em 22/12). Incandescente de 60 W e 100 W só em **127 V** ou **220 V**. Lâmpada de save antigo sem potência gravada vira LED 9 W. O atalho da calculadora continua em 100 W por ponto de luz (previsão de carga). A validar: potência e preço.

## Peças novas da planta e conduíte embutido na laje (23/12) — a validar pelo Kauan

Pedido do Kauan: "adicione mais coisas na planta, como meia parede, balcão" e "melhore a passagem de conduítes, deixe meio que embutido na laje, mas ainda visível". Valores em `regras.json` → `obraCivil`. Testes em `testes/pecasPlanta.test.js`; e2e em `testes/e2e/planta.e2e.mjs`.

221. **Meia-parede**: bloco de **15 cm** sem tampo, só com **2 cm** de arremate; altura padrão **110 cm** (de **60 a 180**). No resto vale o do balcão (itens 89 a 93): não pede porta, não leva quadro e o conduíte chega **pelo piso**.
222. **Passagem sem porta**: vão de 80 a 200 cm com **210 cm** de altura e verga. Dá acesso ao cômodo. Em parede externa, só a varanda pode.
223. **Pilar**: concreto, do piso à laje. É estrutura: **não se rasga** para caixa, quadro nem conduíte. O conduíte pode passar **pela laje por cima dele** (simplificação: na obra quem libera furo ou passagem em estrutura é o engenheiro).
224. **Ilha de cozinha**: altura padrão **90 cm** (de **80 a 110**), com o tampo do balcão. Aceita tomada nos quatro lados, a no mínimo **10 cm do piso** e **12 cm do topo**; o conduíte chega pelo contrapiso.
225. **Mínimos da norma**: pilar e ilha **não mudam** a área nem o perímetro do cômodo na conta de luz e tomadas.
226. **Conduíte na laje (visual)**: fica **embutido**, com o eixo **1/4 do raio acima** da face da laje e o dorso à mostra, num rasgo no concreto, **chumbado com massa a cada 80 cm**. A curva da parede para a laje é fechada (raio **2× o diâmetro**, só no desenho). Onde dois se cruzam, um entra um pouco mais; dois que correm juntos ficam lado a lado (**3,8 cm** entre eixos). Rota, comprimento, curvas e preço não mudam.

## Conduíte direto pela parede (23/12) — a validar pelo Kauan

Pedido do Kauan: "melhora as passagens, às vezes dá para passar ele reto, mas ele dá a volta no teto". Lógica em `src/jogo/rotaParede.js`; valores em `regras.json` → `obraCivil.tracado`. Testes em `testes/rotaParede.test.js`.

227. **Mesma parede = direto por ela** quando for mais curto: **vertical** no prumo (tomada embaixo do interruptor), **horizontal** no nível (até **600 cm**, antes 100) ou em **"L"** com uma curva quando as alturas são diferentes. Nunca na diagonal. Atenção: em parede de **bloco estrutural** não se faz rasgo horizontal; o jogo trata a parede como **vedação**.
228. **Quando não dá**, continua pela laje (ou pelo piso, no balcão): porta, janela, passagem, quadro, pilar ou outra parede no meio do caminho.
229. **Quadro**: o conduíte sai na vertical, **por cima ou por baixo**, o que der menos caminho (antes, só por cima). Para uma caixa ao lado, anda **15 cm** e vira. **Caixas de costas** na mesma parede (uma em cada cômodo): atravessa a parede.
230. **Clique na parede durante o traçado**: vale **ali mesmo** se der para chegar pela parede desde o último ponto; a até 5 cm do prumo ou do nível, alinha sozinho. Em outra parede, continua virando um ponto na laje.

## Distribuição da fase no quadro (24/12) — a validar pelo Kauan

Pedido do Kauan: distribuir a fase do geral para os outros disjuntores. Lógica em `src/jogo/alimentacao.js`; testes em `testes/alimentacao.test.js`.

231. **Disjuntor, DR ou DDR sem fase na entrada**: a Inspeção diz quais são e como resolver (jumper ou pente). É pendência se já tem fio na saída; senão, só aviso.
232. **Fase antes do geral**: disjuntor que recebe a fase sem passar pelo geral (jumper ou pente saindo da **entrada** dele) = **choque**, porque continua energizado com o geral desligado. Um disjuntor que alimenta o próprio geral não conta.
233. **Pente monofásico em cima do geral 2P** (ou de outra peça de 2 polos) junta os dois polos: fase com neutro (ou F1 com F2) = **curto**. O pente começa no disjuntor seguinte.
234. **Bitola do jumper**: certa se o fio aguenta a corrente do **geral** ou a **soma dos disjuntores** que ele alimenta (eles desarmam antes de o fio passar do limite). Ex.: geral C40 e três C10 (30 A): 2,5 mm² (24 A) não serve, 4 mm² (32 A) serve. Vale para a fase e para o neutro. A validar: aceitar a soma dos disjuntores com derivação no caminho, ou exigir sempre a bitola do geral.

## Conjuntos de tomadas e interruptores (24/12) — a validar pelo Kauan

Pedido do Kauan: "está faltando algumas tomadas e interruptores, tipo interruptor three-way + tomada 10 A" e "pode adicionar todos os possíveis". Lógica em `src/jogo/conjuntos.js`; testes em `testes/conjuntos.test.js`.

235. **Espelho 4×2 = 3 posições; 4×4 = 6** (duas colunas). Cada tecla ocupa uma. A tomada ocupa uma no conjunto e duas quando está com uma tecla só.
236. **Preço do conjunto** = soma dos módulos + **R$ 8,00**, mais suporte e espelho. Ex.: paralelo + tomada 10 A = 12,00 + 9,50 + 8,00 = R$ 29,50 (R$ 41,50 no Material, com caixa, suporte e espelho). Bipolar R$ 26,00; bipolar paralelo R$ 38,00.
237. **Interruptor bipolar**: corta os **dois** condutores juntos, para luz em 220 V (F1 + F2). Com o simples, um fio da lâmpada continua com fase mesmo desligado. A Inspeção ainda **não** cobra o bipolar em luz F1 + F2: decidir se cobra.
238. **Neutro no interruptor**: continua fora da norma, menos no bipolar, que pode cortar fase e neutro juntos. Fase e neutro só dão curto se estiverem no **mesmo contato** (tecla).
239. **Luz e tomada no mesmo espelho** podem ser de **circuitos diferentes**: a Inspeção olha a bitola e a carga de cada um. A tomada pede **2,5 mm²** mesmo ao lado do interruptor.
240. **Conjunto com 2 ou 3 tomadas conta como um ponto de tomada** na carga prevista (a mesma da tomada simples).
241. **Tomada junto do interruptor conta** no mínimo de tomadas do cômodo.

## Correções da auditoria de física (rodada 28, 26/12) — a validar pelo Kauan

Pedido do Kauan: "quero saber o quão confiável é este simulador, no sentido de leis da física" e depois "corrija tudo". A auditoria refez as contas por fora do código. Testes em `testes/auditoriaFisica.test.js`, um bloco por correção.

242. **Terra e neutro soltos** (Inspeção): tomada ou chuveiro com fase e sem caminho do borne PE até a barra de terra = **fora da norma**; neutro sem caminho até a barra = **incompleto**, ou **choque** quando o borne N está com 50 V ou mais (a tensão vem pelo aparelho ligado). O texto diz qual fio está solto e onde. Lâmpada não entra (o bocal do jogo não tem borne de terra).
243. **Testador em 220 V fase-fase**: os 3 LEDs acesos com F–N = √3 × F–T e F–T = N–T (tolerância de **5 %** e **8 %**) = **"correta (220 V, duas fases)"**. O neutro solto no bifásico também acende os 3, mas com tensões tortas: continua "ligação errada".
244. **"Desarma" só quando desarma**: carga acima de In e até **1,35 In** = **esquenta** ("pouco para ele desarmar", regra nova `disjuntor_sobrecarga` nas fases); acima disso = **desarma**, com o tempo estimado no Livre. A regra IB ≤ In continua reprovando os dois.
245. **Fase e terra (ou neutro) no mesmo borne**: só é "curto, o disjuntor desarma" se o outro fio volta até o padrão. Com ele solto no caminho = **choque**: nada desarma e a carcaça fica energizada.
246. **Borne segue o fio**: antes ele ia direto para a temperatura **final** do fio, e um borne apertado queimava com o fio ainda frio (102 A em 6 mm² num C40: 47 s, com o fio a 64 °C). Agora usa a temperatura do fio em cada instante. Se queimar por causa do fio quente, o aviso manda conferir a bitola, não o contato.
247. **Queda de tensão e carga real** (Livre): cada circuito é calculado com as cargas dele ligadas, até o pior ponto. Acima de **4 %** do quadro ao ponto, ou de **5 %** do padrão ao ponto (`quedaTensaoTotalPercent`, NBR 5410 6.2.7) = fora da norma, com a bitola que resolve. Mau contato não entra na conta. A carga prevista de uma tomada é a maior entre o mínimo da norma (**600 ou 100 VA**, item 261) e a dos aparelhos ligados nela (P ÷ fp), na Inspeção e na calculadora.
248. **Fio entre o curto e a sobrecarga**: a parte da isolação que esquenta junto com o cobre segue o método não adiabático da IEC 60949, ε² = 1 + X√(t/S) + Y(t/S), com **X = 0,29** e **Y = 0,06** (cobre com PVC, citados de memória e conferidos pela fórmula geral), até o teto de **2,5** do item 178. Antes havia um degrau em 5 × Iz: em 1,5 mm² com C16 o fio aguentava 87 A e derretia com 88 A. Sobra um empate entre fio e disjuntor de 115 a 120 A nesse par, a frio.
249. **Dois curtos ao mesmo tempo**: cada disjuntor mostra a causa do curto que passa por ele. Uma partida de motor que derruba um disjuntor não vira mais "curto" por causa de outro circuito.

## Derivar dentro do quadro (rodada 32, 30/12) — a validar pelo Kauan

Pedido do Kauan: "analisa o simulador, adicione mais opções para estes casos, por exemplo, adicionar mais trilhos" e "adicione os bornes, tudo que for bom e necessário". O caso é a luz social que sai do quadro por cinco conduítes. Testes em `testes/derivacaoQuadro.test.js`.

250. **Trilho inteiro a mais**: R$ 14,00. Precisa de 14 cm entre os meios de dois trilhos. No QDC de 12 ou 24 módulos (40 cm de altura) só cabe logo abaixo do de fábrica, e os barramentos vão para cima.
251. **Trilho curto**: 6 módulos, R$ 8,00, só para bornes e repartidor (disjuntor precisa de mais altura).
252. **QDC de 36 (2 × 18) e 48 módulos (2 × 24)**: 54 cm de altura, 15 cm entre as fileiras, R$ 259,00 e R$ 339,00.
253. **Bornes de 10 mm²** (10 mm de largura): 3 peças ocupam 2 módulos e 5 peças ocupam 3, já com a tampa e o poste. Cada borne tem 2 pontos.
254. **Preço dos bornes**: R$ 5,50 cada + R$ 2,00 de ponte por borne + R$ 5,00 de tampa e poste. Com 3 e ponte: R$ 27,50.
255. **Bitola nos bornes**: 1,5 a 10 mm², **um fio por ponto**.
256. **Repartidor**: R$ 48,00; entrada de 6 a 25 mm² e saídas de 2,5 a 10 mm². Fio de 1,5 mm² nele = **esquenta** (o parafuso não prende). Conferir com o manual do modelo que você usa.
257. **Dois disjuntores na mesma derivação** = **choque**: desligar um não corta o circuito. Em fases diferentes, dá curto.
258. **Conector dentro do quadro**: aceito (NBR 5410 6.2.8.8 admite conexões em caixas e quadros). Até 12 no quadro.
259. **Caixa de passagem 20×20**: R$ 32,00, até 12 emendas e 60 de volume (a 4×4 tem 12). Não recebe tomada nem interruptor. Fica a pelo menos 1 cm do quadro.

## Revisão da Inspeção (rodada 33, 31/12) — a validar pelo Kauan

Pedido do Kauan: "faz uma revisão do módulo de inspeção, tem vários problemas" e "tem hora que a ligação tá certa e fica dando problema, não acende". Testes em `testes/inspecao.test.js`.

260. **Onde o DR é exigido** (NBR 5410 5.1.3.2.2): **banheiro**, em todo ponto, luz inclusive (= choque); **cozinha e área de serviço**, em tomada, chuveiro e luz abaixo de **2,50 m** (= fora da norma; a luz no teto fica de fora pela nota 3); **varanda**, nas tomadas. Antes só cobrava no banheiro e na área de serviço, e nesta cobrava até da luz do teto. Conferido em guias que citam a norma, não no texto oficial.
261. **Carga prevista das tomadas** (9.5.2.2.2): **600 VA** nas **três primeiras** de cada banheiro, cozinha ou área de serviço e **100 VA** nas demais; nos outros cômodos, **100 VA** cada. Conta por circuito. Aparelho maior que isso vale o aparelho. Antes eram 600 VA em qualquer tomada, e sete tomadas de quarto "desarmavam" um C16.
262. **Vários circuitos na mesma caixa**: cada conector é uma passagem separada. O ponto pertence ao circuito que traz a **fase** até a peça dele.
263. **Luz que não acende**: a Inspeção testa **todas as posições** dos interruptores do caminho. Ligação certa = qualquer tecla muda a luz em qualquer posição. Se não muda, diz os bornes a trocar no paralelo (C com 1 ou 2) ou no intermediário (A2 com B1 ou B2), o fio solto ou o borne vazio.
264. **Desligado não é problema**: luz certa, mas apagada por causa de um disjuntor, DR ou geral, aparece como "Desligado", com o motivo do desarme, e não entra na conta.
265. **Neutro e DR**: fase tirada do geral com o neutro na barra do DR = **desarma**. Um neutro para dois circuitos = **fora da norma** (6.2.6.2).
266. **Tomada ou luz em 220 V (F1 + F2)** não é mais "invertida". Saiu também o aviso "iluminação… previsto 0 VA": o mínimo da 9.5.2.1.2 serve para dimensionar o circuito, não para a potência da lâmpada.

## 127 V monofásico (rodada 34, 31/12) — a validar pelo Kauan

Pedido do Kauan: "coloca 127 monofásico tbem". Testes em `testes/fases.test.js`.

267. **Terceiro tipo de fornecimento**: 127 V monofásico, F + N + terra, com o mesmo disjuntor do padrão dos outros (**63 A**, item 79). O geral 2P corta a fase e o neutro juntos, como no 220 V monofásico. Trocar em uma casa pronta reinicia a energia e tira a F2 do padrão; as outras ligações ficam.
268. **Não há 220 V na casa**: aparelho, lâmpada e chuveiro de 220 V continuam de 220 V, funcionam fracos (o chuveiro fica morno) e a Inspeção avisa. Os de 127 V funcionam normalmente. Chuveiro de 127 V (5400 W) = 42,5 A: disjuntor de 50 A e fio de 10 mm².

## Levar choque (rodada 35, 02/01) — a validar pelo Kauan

Pedido do Kauan: "coloca uma forma de tomar choque no simulador eletricista". Testes em `testes/choque.test.js`. Os números do corpo são os valores usuais da IEC 60479-1 e os tempos do DR, os da IEC 61008; **não foram conferidos no texto oficial das normas**.

269. **Encostar a mão** (Material → Ferramentas → Levar choque), em três formas: **descalço** (1.000 Ω de piso em série com o corpo), **molhado** (200 Ω, e a pele conduz mais: corpo × 0,65) e **de bota** (200 kΩ).
270. **Corpo, da mão ao pé**: cai com a tensão que fica nele: 3.250 Ω a 25 V, 1.725 Ω a 100 V, 1.550 Ω a 125 V, 1.225 Ω a 225 V. Descalço dá cerca de **43 mA em 127 V** e **88 mA em 220 V**.
271. **Efeito**: menos de **0,5 mA** não sente; até **10 mA** formiga; de **10 a 30 mA** a mão trava; **30 mA ou mais** sem DR, a pessoa apaga. O jogador se levanta em seguida e nada da obra se perde.
272. **DR de 30 mA**: desarma se a corrente do corpo passa por ele, em até **0,3 s** (0,15 s com o dobro, 0,04 s com cinco vezes). Um DR real pode cair já entre 15 e 30 mA; no jogo só cai acima de 30. Ponto antes do DR não tem proteção. O disjuntor nunca cai por causa do corpo.
273. **Onde encosta**: sempre no ponto de maior tensão ao alcance da mão. Tomada vazia = contatos; tomada com aparelho de 3 pinos = carcaça (o mesmo metal do borne de terra); aparelho de 2 pinos = corpo isolado; lâmpada = rosca; chuveiro = registro; caixa sem espelho = bornes.
274. **O que isola**: espelho, tampa do quadro, capa do fio, conector, conduíte e emenda com fita.
275. **Choquinho do chuveiro**: com ele ligado, a água leva corrente da resistência até o registro (**20 kΩ**). Sem fio terra formiga; com terra, nada.
276. **Só da mão ao pé**: ainda não existe o choque de uma mão na fase e a outra no neutro, que o DR não vê.
