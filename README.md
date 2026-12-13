# Simulador de Eletricista

Jogo de simulação de eletricista residencial (three.js, navegador e PWA).

- **Fase R** (`fase-r`): motor elétrico em JS puro (sem three.js, sem DOM).
- **Fase A** (`fase-a`): ambiente 3D do banheiro em primeira pessoa, planta baixa, pedido do cliente e estado do jogo.
- **Fase P** (`fase-p`): etapas 2, 3 e 4 jogáveis (marcar pontos, chumbar caixinhas, passar eletrodutos).
- **Fase D** (`fase-d`): etapas 5, 6 e 7 (prancheta, bancada de carretéis e puxar fios, ligar e testar), pontuação, custo e autosave. A fase do banheiro é jogável do início ao fim.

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
| 4 · Eletrodutos | Ø 20, 25, 32 mm | clique no QD ou numa caixa começa; clique na parede/laje põe ponto de passagem (trechos ortogonais; parede ↔ laje pela quina, parede ↔ outra parede pela laje); clique noutra caixa/QD termina; clique direito desfaz o último ponto; Esc cancela; Delete remove o eletroduto mirado |
| 5 · Dimensionar | — | prancheta em tela cheia (Q fecha/abre): cria circuitos (+ Iluminação/TUG/TUE), põe cada ponto num circuito, informa a potência prevista (vazia por padrão), escolhe qual luz o interruptor comanda, seção, disjuntor e DR (não, próprio do circuito ou geral do quadro). Mostra só a soma de potência e o comprimento (Dijkstra, sem sobra); calculadora de bolso W ÷ V |
| 6 · Passar fios | 1–9 circuito | bancada (Q): para cada circuito, condutores com função, cor e seção (nada vem pronto). No 3D: mire o quadro e segure E ~1,5 s para puxar os fios do circuito escolhido; pontas coloridas saem das caixas e entram no disjuntor |
| 7 · Testar | — | clique no geral e em cada disjuntor do quadro (desarme: a alavanca cai com estalo; aquecimento: eletroduto pulsa vermelho-alaranjado; choque: faísca e marcador vermelho; fora da norma/incompleto: marcador amarelo; aprovado: marcador verde e a luz acende; o chuveiro do box liga e sai água, com brasa no corpo se o cabo aquece, faísca se dá choque e seco se desarma ou o circuito não fecha; o DR geral fica ao lado do geral e acompanha o geral). Clique no interruptor liga/desliga a luz. Enter abre o resultado (notas, falhas, avisos, medidas, material; Corrigir volta a uma etapa mantendo o trabalho; Nova obra zera) |

Modo dev (`npm run dev` ou `?dev=1`): contador de FPS no canto e `window.sim` para debug:
`sim.posicionar(xCm, zCm, yawGraus, pitchGraus)`, `sim.cena.projetar(xCm, yCm, zCm)` (ponto → pixel), `sim.toqueEstado()` (dedos presos), `sim.balanco(v)`, `sim.vista('planta' | 'primeira-pessoa')`, `sim.fecharPedido()`, `sim.info()` (posição, chamadas de desenho, triângulos), `sim.jogo` (estado).
Etapas 2–4 por código: `sim.etapa(id)`, `sim.marcarPonto(tipo, x, y, z)`, `sim.ajustarAltura(pontoId, ±cm)`, `sim.chumbarCaixa(pontoId, '4x2'|'4x4'|'octogonal')`,
`sim.tracarEletroduto(de, [{x,y,z}...], ate, diametroMm)` (nós: `'QD'` ou `'cx-<pontoId>'`), `sim.tracadoEmAndamento(de, passagens)`, `sim.exemplo('marcar-pontos'|'caixinhas'|'eletrodutos')`
(instalação correta do banheiro), `sim.comprimentos()` (Dijkstra até o QD),
etapas 5–7: `sim.exemplo('dimensionar'|'fios'|'erros'|'dimensionar-erros')`, `sim.criarCircuito(tipo)`, `sim.atualizarCircuito(id, campos)`, `sim.atribuir(pontoId, cid)`, `sim.potencia(pontoId, va)`, `sim.comando(intId, luzId)`,
`sim.condutor(cid, funcao, cor, secao)`, `sim.puxar(cid)`, `sim.segurarE(true|false)`, `sim.painel(abrir)`, `sim.disjuntor('geral'|cid)`, `sim.ligarTudo()`, `sim.interruptor(pontoId)`, `sim.efeitos()`, `sim.resultado()`, `sim.finalizar()`, `sim.novaObra()`, `sim.tempo(s)`, `sim.salvarAgora()`, `sim.forcarMira()` (mira e fita sem travar o mouse), `sim.alvo()`, `sim.clicar()`, `sim.remover()`, `sim.rolar(dy)`, `sim.ferramenta(n)`, `sim.concluir()`, `sim.voltar()`.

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
| `src/jogo/estado.js` | Estado central: etapa atual (7 etapas), vista e `instalacao` no formato do motor; `progressoEtapa` e `concluirEtapa`. Sem three.js e sem DOM. |
| `src/jogo/obra.js` | Etapas 2 e 3: superfície (parede/laje) e cômodo pela posição, marcar/ajustar/remover ponto, chumbar/remover caixa. |
| `src/jogo/tracado.js` | Etapa 4: rota ortogonal, traçado (início, passagens, fim), comprimento, grafo e Dijkstra até o quadro. |
| `src/jogo/circuitos.js` | Etapa 5: criar/remover circuito, atribuir ponto, potência, comando interruptor→luz, trajeto e comprimento do circuito no grafo, pendências. |
| `src/jogo/fios.js` | Etapa 6: condutores (função, cor, seção), puxar fios (preenche `eletrodutos[].circuitos`), assinatura do trajeto (mudou → puxar de novo). |
| `src/jogo/teste.js` | Etapa 7: geral/disjuntores/interruptores, `prepararInstalacao` e `resultadoDoTeste` (motor), `efeitosDoTeste` (o que a cena mostra). |
| `src/jogo/pontuacao.js` | Notas de segurança, custo e tempo, lista de material e custo, custo da referência, `avaliarObra`. |
| `src/jogo/salvamento.js` | Autosave (storage injetado, tudo em try/catch). |
| `src/jogo/exemplo.js` | Instalação correta do banheiro (e uma com erros) montada pelas mesmas funções da interface (testes, `sim.exemplo`, QA e custo de referência). |
| `src/interacao.js` | Mouse/teclado → ações das etapas; entrega ao HUD o que mostrar. Sem three.js. |
| `src/cena/eletrica.js` | Desenha pontos, caixas e eletrodutos a partir do estado; mira (raycast), fita 3D e prévia do traçado; símbolos na planta; eletroduto aquecendo. |
| `src/cena/teste3d.js` | Disjuntores e DR (próprio ou geral) no quadro, pontas de fio, espelhos de tomada/interruptor, lâmpada, chuveiro (água, brasa, faísca) e efeitos do teste (estalo, faísca, marcadores). |
| `src/cena/` | three.js: `planta.js` e `colisao.js` (puros, em cm), `construir.js` (obra), `texturas.js` (canvas), `materiais.js`, `controles.js` (PointerLockControls + WASD), `vistaPlanta.js` (câmera ortográfica, cotas), `index.js` (renderer e laço). |
| `src/cena/moveis.js` | Biblioteca paramétrica de móveis, louças, porta/janelas e objetos de obra (cm → m, origem no chão, geometria fundida por material e em cache). Ver "Visual e biblioteca de móveis". |
| `src/cena/qualidade.js` | Perfis `alta` (sombra da lâmpada principal) e `baixa` (sem sombras, celular). |
| `catalogo.html`, `src/catalogo.js` | Catálogo de móveis só para dev (`npm run dev` → `/catalogo.html`); não entra no build. |
| `src/ui/` | HUD em HTML/CSS, tela inicial (Continuar obra), prancheta, bancada, resultado e contador de FPS. Não conhece three.js. |
| `src/main.js` | Liga estado, cena e HUD. |
| `VALIDACAO.md` | Valores que ainda precisam ser validados pelo Kauan. |

## Visual e biblioteca de móveis

- **Texturas** (`texturas.js`): geradas em canvas na abertura (cache por tipo), com cor + normal + ORM (R = oclusão, G = rugosidade), sem emenda e em escala física (`tamM`; a geometria usa UV em metros). Tipos: `reboco`, `chapisco`, `bloco` (cerâmico 29×19 + junta), `concreto` (laje com chapas de forma 1,22×2,44 m), `contrapiso` (sarrafeado), `azulejo` (30×60 com rejunte), `porcelanato` (60×60), `madeira`, `granito`, `tecido`.
- **Materiais** (`materiais.js`): `criarMateriais()` (um objeto só, compartilhado), `configurarAOCantos(fase)` (AO falso de canto no shader pela posição no mundo e os retângulos dos cômodos) e `definirAmbiente(renderer)` (reflexo genérico em louça, metais e vidro).
- **Luz** (`index.js`): ACES + sRGB, `HemisphereLight` suave e duas lâmpadas de obra penduradas (bulbo, bocal e fio da gambiarra visíveis, fora da mira). Sombra só da lâmpada do banheiro, só em `alta`, recalculada só quando a obra muda (`shadowMap.autoUpdate = false`). Qualidade: `?qualidade=alta|baixa`; sem isso, tela de toque usa `baixa`. `criarCena({ ..., qualidade })` aceita o nome.
- **Banheiro**: paredes fundidas por acabamento (reboco; bloco aparente no fundo do corredor; chapisco na divisória do lado do corredor), azulejo e porcelanato no box, laje de concreto, porta de madeira aberta 90° (a folha colide), sacos de cimento e balde no corredor (colidem). `construirObra` devolve também `obstaculos` (cm) extras.
- **Biblioteca** (`moveis.js`), parâmetros em cm, frente para +z, origem no chão no meio da face de trás (exceções no cabeçalho do arquivo):
  `vasoSanitario({larguraCm=37, profundidadeCm=65, alturaCm=78})`, `lavatorio({larguraCm=60, profundidadeCm=50, alturaCm=85, espessuraCm=3})`, `chuveiro({alturaCm=220, bracoCm=30})`, `boxVidro({larguraCm=90, profundidadeCm=90, alturaCm=190, soleiraCm=3})` (origem no canto), `ralo({ladoCm=15})`,
  `porta({larguraCm=80, alturaCm=210, espessuraParedeCm=15, aberturaGraus=90, dobradica='esquerda'|'direita', vaoCm})`, `janelaBasculante({larguraCm=60, alturaCm=60, peitorilCm=150, espessuraParedeCm=15, aberturaGraus=25})`, `janelaCorrer({larguraCm=120, alturaCm=100, peitorilCm=110, espessuraParedeCm=15, aberta=0.4})` (porta e janelas: origem no meio do vão, centro da parede, parede ao longo de x),
  `piaCozinha({larguraCm=120, profundidadeCm=55, alturaCm=90})`, `fogao({larguraCm=52, profundidadeCm=60, alturaCm=85})`, `geladeira({larguraCm=70, profundidadeCm=70, alturaCm=180})`, `armarioAereo({larguraCm=120, alturaCm=60, profundidadeCm=33, alturaInstalacaoCm=150})`,
  `camaCasal({larguraCm=138, comprimentoCm=188, alturaCm=58})`, `guardaRoupa({larguraCm=160, profundidadeCm=55, alturaCm=220, portas=3})`, `sofa({larguraCm=200, profundidadeCm=90, alturaCm=85, lugares=3})`, `rackTv({larguraCm=160, profundidadeCm=40, alturaCm=50, polegadas=50})`,
  `tanque({larguraCm=60, profundidadeCm=55, alturaCm=85})`, `maquinaLavar({larguraCm=56, profundidadeCm=60, alturaCm=98})`, `escadaAbrir({alturaCm=150, degraus=4})`, `balde({diametroCm=32, alturaCm=26, cheio=0.55})`, `sacosCimento({quantidade=2})`, `lampadaPendente({fioCm=45})` (origem no gancho do teto).
  Utilitários: `colocar(obj, {x, z, y, girarGraus})` (cm; 0° = frente para +z, 90° = frente para +x), `obstaculosNoMundo(obj, id)` (retângulos de colisão em cm), `sombrasDeContato(objetos)` (uma malha com as manchas de contato no piso), `CATALOGO` (lista nome/cômodo/criar).
  Cada objeto traz `userData = { tipo, params, pegada, alturaCm, baseCm, obstaculos }`.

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
// estado.teste (etapa 7): { geral, disjuntores: { C1: 'ligado'|'desligado'|'desarmado' }, testados, interruptores, tentativas }; zera ao sair da etapa 7.
// Save (localStorage 'simulador-eletricista:obra'): { versao, faseId, salvoEm, tempoS, finalizado, estado }.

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

Regras (`regra`): `secao_minima`, `tipo_circuito`, `circuito_exclusivo`, `disjuntor_desarme`, `fio_aquecimento`,
`disjuntor_comercial`, `secao_tabelada`, `terra_obrigatorio`, `dr_area_molhada`, `cor_condutor`, `altura_ponto`,
`potencia_minima`, `ocupacao_eletroduto`, `eletroduto_tabelado`, `queda_tensao`, `comprimento_circuito`,
`distancia_box`, `pedido_completo`, `condutores_basicos`, `ponto_ligado`, `comodo_ponto`, `referencia_eletroduto`.
