# Infantaria articulada, efeitos de imagem e placa de vídeo (06/12, versão 1.8.3)

Pedido do usuário: melhorar o desenho e o movimento dos soldados ("ainda têm cara de slop", armas incluídas), efeitos de
pós-processamento opcionais para gráfico e luz, e descobrir por que o jogo rodava na placa integrada mesmo com uma
GTX 1650 (outros jogadores relataram o mesmo).

## 1. Placa de vídeo

**Causa provável:** o globo do menu (`src/globe/GlobeView.ts`) era o primeiro contexto WebGL da página e pedia
`powerPreference: 'low-power'`. Em notebooks com duas placas, o Chrome/Edge escolhe a GPU pelo primeiro pedido e o
Windows tende a manter o navegador na integrada. A sonda do diagnóstico (`clientDiag.ts`) também abria um contexto
sem preferência.

**O que mudou:**
- Todos os contextos pedem `'high-performance'` (globo, jogo, sonda do diagnóstico, `lib/gpuInfo.ts`).
- `lib/gpuInfo.ts`: `classifyGpu` separa dedicada, integrada, software (SwiftShader, llvmpipe, Microsoft Basic Render) e
  celular pelo nome que o WebGL informa; `gpuLabel` limpa o "ANGLE (...)".
- Configurações → Qualidade gráfica → cartão `GpuCard`: mostra a placa em uso. Na integrada, explica como mandar o
  navegador para a dedicada (Windows → Tela → Elementos gráficos → Alto desempenho; Painel NVIDIA → Configurações do
  programa); sem aceleração de hardware, como ligá-la no Chrome/Edge/Firefox.
- Na partida, um aviso único por sessão quando a placa é integrada ou por software.

O pedido do jogo é só uma preferência: quem decide a placa é o sistema. Por isso o cartão e o aviso.

## 2. Efeitos de imagem (pós-processamento opcional)

Configurações → **Efeitos de imagem**: cada efeito liga e desliga à parte, em qualquer preset. Começa no que o preset
liga (`presetFx`); o que o jogador muda fica em `Settings.imageFx` (só as diferenças; "Voltar ao padrão do preset" limpa).

| Efeito | Custo | Quando vale |
|---|---|---|
| Oclusão de ambiente (GTAO) | pesado | próxima partida |
| Feixes de luz do sol + exposição local | pesado | próxima partida (usa a profundidade da oclusão) |
| Brilho (bloom) | médio | próxima partida |
| Cor cinematográfica, vinheta, nitidez, miniatura | leve | na hora |

- `render/PostFx.ts` monta só os passes ligados. Grupos na ordem em que o KGPS os mantém: acabamento → oclusão →
  feixes → brilho (o nível n liga os n primeiros; o brilho sai primeiro). Sem nada ligado, o jogo desenha direto.
- `render/FinishPass.ts`: um passe só, depois do `OutputPass` (imagem em sRGB), com os quatro efeitos leves:
  curva em S + vivacidade + sombras frias/luz quente, vinheta, nitidez com limite (sem halos) e desfoque em disco de
  16 amostras no alto e na base (miniatura), mais um pontilhado de 1/255 contra faixas.
- `GameRuntime.setImageFx` troca o acabamento durante a partida (o `GameScreen` assina as Configurações).
- Nada disso muda regra, névoa ou resultado: é só imagem.

## 3. Infantaria articulada

`render/models/soldiers.ts`. Cada soldado é montado em quatro peças: tronco (origem no quadril), braços com a arma
(origem no meio dos ombros), coxa e canela com a bota (origem no joelho). Peças iguais são compartilhadas e a unidade
desenha cada uma em lote (`InstancedMesh`, uma instância por soldado).

- **Desenho:** cascos convexos facetados (quadril, tronco mais largo no peito, colete com porta-carregadores),
  capacete em calota com a faixa na cor da nação, mochila com saco de dormir e aba na cor da nação, cantil, joelheira e
  bota. Armas nas proporções reais: fuzil (coronha, culatra, carregador curvo, guarda-mão, mira com lente), metralhadora
  (caixa de munição, camisa do cano, bipé recolhido), lança-rojão no ombro (abertura traseira, protetor de madeira,
  ogiva), carabina com supressor.
- **Funções (kits):** infantaria = 2 fuzileiros + metralhador; antitanque = 2 lança-rojões + municiador com rojões nas
  costas; forças especiais = uniforme escuro, capacete de corte alto com visão noturna; engenheiros = detector de minas,
  sapador (cargas e pá), fita de demarcação; explorador = binóculo, rádio com antena, fuzil pendurado. O espião segue
  com o modelo próprio.
- **Animação (`UnitVisual.poseSquad`):** coxa balança no quadril e a canela dobra no balanço do passo (quase reta no
  apoio); o quadril desce quando as pernas abrem; o tronco inclina na marcha, balança com o passo, respira parado e gira
  até ~50° para o alvo; os braços baixam a arma na marcha sem alvo (o lança-rojão vai apoiado no ombro, para o alto) e
  sobem para mirar; no tiro, cada soldado dá o seu coice com um atraso próprio.
- **Material:** `unitPartMaterial(era)` = o material da tropa na era, com a define `OBJ_INSTANCED`: o desgaste e a poeira
  do chão usam a posição da peça dentro da tropa (matriz da instância). Sem isso, a lama pintava a peça inteira (as
  pernas antigas, também em lote, saíam bege).
- **Orçamento:** infantaria ≈ 2,9 mil triângulos no padrão, 4,5 mil no Ultra e 6,3 mil no Ultra+ (as esferas, cilindros
  e caixas do soldado não usam o arredondamento do kit, que custava centenas de triângulos por peça pequena).
  De 5 a 10 chamadas de desenho por esquadra (era 3), conforme as funções.
- Recruta da reserva (`recruitModel`, desenhado em lote pela camada de cidadãos) usa o mesmo soldado, fundido parado.
  Miniaturas: `stillSoldiers`.

## 4. Segunda rodada (07/12, versão 1.8.7)

Teste do Leo: "eles andam pulando", "corrigir posição dos braços e animação", "aperfeiçoar o design das armas e dos
bonecos", com fotos de referência: RPG-7 para o antitanque, HK416 para o fuzil e CZ BREN 2 para as forças especiais.
As fotos servem de referência de forma e proporção; o desenho é nosso, no estilo low poly do jogo.

- **Marcha sem pulo (`UnitVisual.poseSquad`):** o ciclo da passada era de 1,1 unidade; a infantaria anda a ~3 u/s, então
  eram quase 6 passos por segundo, e o quadril subia e descia 0,045 (8% da altura) a cada um. Agora o ciclo é de 1,9
  (`SQUAD_STRIDE`, ~3,4 passos por segundo), o quadril fica numa altura de marcha de combate (joelhos um pouco
  dobrados) com sobe-e-desce de ~0,013, e a perna de apoio dobra o joelho o que precisar para o pé ficar no chão
  (cinemática inversa de duas peças) em vez de o corpo inteiro subir. A passada anda no ritmo suavizado da unidade
  (`pace`): os trancos da interpolação entre snapshots não viram tropeço.
- **Armas (`soldiers.ts`):** escala de referência 1 m ≈ 0,61 (soldado de 1,75 m), +5% para ler de longe.
  - Fuzil (`hk416`): coronha telescópica em degrau com tubo do amortecedor, caixa superior com trilho contínuo,
    guarda-mão quadrado de quatro trilhos, carregador STANAG levemente curvo, mira holográfica, massa de mira dobrável
    e quebra-chamas curto.
  - Forças especiais (`bren2`): coronha esqueletada com o vão aberto, caixa inferior de polímero robusta, carregador
    de polímero escuro quase reto, trilho contínuo, guarda-mão fino octogonal, mira de ponto vermelho com magnificador,
    lanterna, empunhadura angulada e supressor.
  - Antitanque (`rpg7`): tubo fino, bocal traseiro em sino, protetor de madeira no meio (onde apoia no ombro),
    empunhadura do gatilho e a da frente, luneta do lado esquerdo e a granada com a ogiva em fuso, bem mais larga que
    o tubo. Tinha 1,2 de comprimento (mais que a altura do soldado); agora ≈ 0,85 (1,4 m com a granada). O municiador
    leva duas granadas do mesmo desenho nas costas.
  - A metralhadora continua a mesma (`machineGun`).
- **Braços:** o tubo do RPG apoia no alto do ombro direito, ao lado do capacete; a mão direita vai na empunhadura do
  gatilho, logo à frente do ombro (cotovelo para baixo), e a esquerda na empunhadura da frente, com o antebraço
  cruzando o peito. Antes o tubo ficava na altura da cabeça e o braço esquerdo subia na vertical até ele. No fuzil, a
  linha de mira fica na altura dos olhos, mão direita na empunhadura e esquerda no guarda-mão (`RIFLE_HANDS`,
  `BREN_HANDS`, `RPG_HANDS`).
- **Bonecos:** nariz e jugular do capacete (dão a frente do rosto de longe), coxas e canelas um pouco mais grossas e
  bota menor, com o bico à frente.
- **Orçamento:** as esferas das juntas e da cabeça dobravam as faces no Ultra+ (o ombro passava de 240 triângulos);
  agora ganham poucas. Esquadra: 3,4–3,9 mil triângulos no padrão, 4,4–5 mil no Ultra e 5,2–6 mil no Ultra+ (antes até
  6,6 mil), mesmas chamadas de desenho.

## Testes

- `src/test/gpuInfo.test.ts`: classificação das placas, nomes, `presetFx`/`resolveFx` e leitura do `imageFx` salvo.
- `src/test/unitAnim.test.ts` ("soldados articulados"): o joelho dobra na marcha, a arma baixa e volta na mira, o
  tronco gira para o alvo e os tiros têm atrasos diferentes; "marcham sem pular" (07/12): a 3,2 u/s com trancos de
  interpolação, o quadril varia menos de 0,02 e sempre há um pé no chão.
