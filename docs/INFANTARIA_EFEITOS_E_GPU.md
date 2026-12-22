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

## 5. Bonecos mais realistas e BREN 2 refeita (13/12)

Pedido do Leo, com um print das forças especiais, a foto lateral da CZ BREN 2 e a imagem de um soldado de jogo como
referência de nível de realismo ("bonecos mais realistas, quase como no estilo da terceira imagem"). As referências servem
de forma e proporção; o desenho é nosso e segue com cores chapadas por camada.

- **Corpo liso** (`soldiers.ts`, ferramentas em `render/models/sculpt.ts`, que saíram das estátuas sem mudar o resultado
  delas): quadril e tronco num volume só (cintura marcada, peito mais largo), trapézio até os ombros (Ultra e Ultra+),
  pescoço, crânio e queixo em elipsoides, nariz e orelhas; braço com deltoide, bíceps, cotoveleira e antebraço afinando
  até a luva (com polegar no Ultra+); coxa e canela com panturrilha, joelheira e bolso lateral; bota de cano com o pé
  arredondado e a sola. O espião usa a cabeça nova, calça sem bolsos e sapato baixo.
- **Equipamento:** óculos balísticos envolventes em todos (dão a frente do rosto de longe); capacete torneado com a borda
  (corte comum no exército, corte alto nas forças especiais, com fone do rádio e microfone, trilhos, contrapeso e visão
  noturna erguida); jugular no Ultra+; colete porta-placas (placas chanfradas na frente e atrás, faixa na cintura, alças
  nos ombros, porta-carregadores com abas no Ultra+, bolsa administrativa e rádio); cinto com fivela; nas forças
  especiais, antena do rádio, coldre e bolsas extras; mochila chanfrada com bolsas e saco de dormir.
- **Cor da nação:** faixa do capacete, bandeira no colete (bolsa administrativa), bandeira no alto dos dois braços e aba
  da mochila. De longe, a faixa do capacete e as bandeiras dos braços continuam a leitura da nação.
- **BREN 2 (`bren2`)**, redesenhada pela foto lateral: coronha esqueletada com o vão (perfil com furo), chapa de borracha
  alta, dobradiça; caixa superior de alumínio com o trilho contínuo até o fim do guarda-mão; guarda-mão quadrado M-LOK
  com fendas, batente da mão e lanterna; alavanca de manejo à esquerda; caixa inferior de polímero, poço do carregador
  alargado, guarda-mato em ângulo e gatilho; empunhadura com sulcos; carregador com janela e base larga; cano exposto
  com quebra-chamas (a foto não tem supressor, que saiu); luneta de aumento variável em base de duas argolas (torre de
  cima; a do lado no Ultra e Ultra+) e massa de mira rebatida. A arma subiu um pouco no ombro (`BREN_BUTT`) para o olho
  ficar atrás da ocular; as mãos acompanham (`BREN_HANDS`).
- **Orçamento** (`npx tsx scripts/tris-tropas.ts`, esquadra inteira):

  | Tropa | Padrão antes → agora | Ultra | Ultra+ |
  |---|---|---|---|
  | Infantaria | 3.368 → 5.366 | 4.421 → 7.208 | 5.198 → 9.242 |
  | Antitanque | 3.864 → 5.862 | 5.013 → 7.800 | 5.950 → 9.994 |
  | Forças especiais | 3.768 → 6.168 | 4.941 → 8.058 | 5.814 → 10.182 |
  | Engenheiros | 3.628 → 5.626 | 4.713 → 7.500 | 5.506 → 9.550 |
  | Espião | 760 → 1.036 | 1.008 → 1.300 | 1.176 → 1.768 |

  No detalhe padrão (o do celular), as esquadras ficam na faixa de ~6 mil da diretriz, como as estátuas. No Ultra e no
  Ultra+ o soldado liso custa mais (até ~10 mil por esquadra), escolha dos presets de placa forte; mesmas chamadas de
  desenho por esquadra (as peças continuam em lote). Se faltar fôlego em partidas grandes, o primeiro corte é o Ultra+
  (`more()` em `soldiers.ts`).
- **Não visto ainda:** uma partida real no navegador com dezenas de esquadras (custo de quadro) e a marcha animada com
  as peças novas; as imagens de conferência foram feitas com a montagem parada do modelo.

## 6. Infantaria comum e HK416 refeita (13/12)

Mesmo pedido da seção 5, agora para a infantaria básica, com a foto lateral da HK416 A5 como referência.

- **HK416 (`hk416`)**, redesenhada pela foto: coronha de polímero grande e angulosa (em cima reta, embaixo descendo até a
  soleira alta) sobre o tubo do amortecedor, soleira estriada e o painel diagonal do lado; caixa superior com alavanca
  de manejo e janela de ejeção; trilho contínuo da coronha à ponta do guarda-mão; caixa inferior com poço do carregador,
  guarda-mato largo e gatilho; empunhadura comprida inclinada para trás; carregador curvo para a frente com a base mais
  larga; guarda-mão longo e alto com duas fileiras de fendas (e os furos do meio no Ultra e Ultra+); cano curto com
  quebra-chamas; massas de mira rebatíveis erguidas (a mira holográfica saiu, porque a foto não tem). A arma subiu um
  pouco no ombro para a linha das massas ficar na altura do olho (`RIFLE_BUTT`) e as mãos acompanham (`RIFLE_HANDS`).
  Serve também ao municiador, ao sapador, ao da fita e ao fuzil pendurado nas costas (detector e explorador).
- **Boneco da infantaria** (o corpo liso da seção 5 já valia para todos): óculos de proteção presos na frente do
  capacete com a tira em volta (no lugar do suporte de visão noturna, que ficou só nas forças especiais), gola do colete
  em volta do pescoço e protetores de ombro por cima do deltoide.
- **Orçamento** (esquadra, `scripts/tris-tropas.ts`): infantaria 6.096 no padrão, 8.222 no Ultra e 10.348 no Ultra+;
  antitanque 6.464 / 8.616 / 10.898; engenheiros 6.484 / 8.712 / 10.858 (forças especiais e espião sem mudança).
- **Não mudou:** a metralhadora do metralhador (`machineGun`) e o lança-rojão.

## 7. Animação dos soldados refeita (13/12)

Pedido: revisão completa da animação de personagem e arma. O jogo é RTS (sem personagem em primeira pessoa, sem câmera
na mão, sem recarga, agachar ou correr por tecla), então a revisão vale para a animação procedural das esquadras.

**Auditoria (antes):** sem esqueleto nem mixer (tudo em `UnitVisual.poseSquad`, peças instanciadas). Passada de
comprimento fixo (`SQUAD_STRIDE` 1,9) para qualquer velocidade: o pé de apoio escorregava ~0,87 por toque. Virar
trocava o rumo de uma vez; parado sem alvo a arma seguia apontada; o balanço da arma era seno solto; a bota fazia
parte da canela (o pé não rolava).

**Agora:**
- `render/squadGait.ts` (funções puras): passada pela velocidade real (`gaitFor`: cadência, comprimento, fração de
  apoio, altura do pé, inclinação), pé plantado (`footAt`: toque de calcanhar, pé plano, saída na ponta), perna por
  cinemática inversa de duas peças (`solveLeg`, joelho sempre à frente) e o quadril nunca acima do alcance dos pés
  (`hipReach`). Molas amortecidas (`spring`) para tudo o que é secundário.
- Pé é peça própria (`LegParts.foot`, medidas em `LEG`): a canela termina no tornozelo.
- Rumo suavizado com inclinação na curva; inclinação na aceleração e assentamento na parada; posição desenhada
  prevista pela velocidade (tira o tremido da interpolação, que fazia o pé escorregar).
- Parado: troca de peso, respiração, olhar em volta devagar; arma baixa (posição de transporte) sem alvo.
- Com alvo e parado: base de tiro (pé esquerdo à frente, joelhos levemente dobrados), arma no ombro por mola.
- Arma por perfil (`WEAPON_PROFILES` em `soldiers.ts`: fuzil, carabina, metralhadora, lança-rojão, binóculo,
  detector, maleta): frequência e amortecimento da mola, quanto o sobe-e-desce do quadril empurra a arma, coice
  (giro e recuo) e altura de transporte. Contra-giro do tronco com a arma estabilizada.
- Triângulos caíram um pouco (a bota saiu da canela): infantaria 5.736 / 7.814 / 9.796 (padrão / Ultra / Ultra+).

**Medida:** escorregamento do pé de apoio 0,87 → 0,026 (3,2 u/s), 0,88 → 0,020 (1,6 u/s), 0,031 a 0,8 u/s; quadril
varia menos de 0,03. Teste "marcham sem pular e sem escorregar o pé de apoio" em `src/test/unitAnim.test.ts`, com tremido de
interpolação.

**Fora do escopo:** cabeça separada do tronco (mais chamadas de desenho), queda individual na morte (a esquadra ainda
cai inteira), metralhadora redesenhada (falta foto de referência).

## 8. Redesenho dos soldados: sem rosto, máscaras e materiais (14/12)

Pedido: revisão completa dos modelos de personagem (low poly semirrealista, militar), com uma identidade fixa:
**todos os soldados são sem rosto** e usam máscaras militares variadas. Armas ficaram de fora (fase própria): nenhuma
arma mudou de forma, posição ou cor.

**Auditoria (antes):** rosto de pele à mostra (crânio, queixo, nariz e orelhas cor de pele, óculos escuros), o mesmo
capacete e o mesmo tronco para toda a esquadra (a infantaria inteira era uma peça só, `torso:army`), colete de caixas,
luva num elipsoide, joelheira e bota simples. Um material só (aspereza 0,82) para tecido, borracha, capacete e
metal. A lama do chão (`withFog`) subia até 0,6 do modelo, o quadril do soldado: calça e canela ficavam bege e
apagavam a separação entre roupa e bota.

**Agora:**
- **Cabeça** (`render/models/headgear.ts`): crânio, mandíbula e pescoço sempre cobertos. Máscaras: balaclava (fenda
  em sombra, sem nada dentro), respirador de meia face (concha, válvula, dois filtros e tiras), máscara de gás (visores
  redondos opacos, membrana de voz, filtro de lado), máscara rígida balística (escudo facetado, fenda escura,
  respiros e presilhas no capacete), lenço sobre a balaclava e neoprene (espião). Olhos sempre opacos: óculos de
  proteção, óculos balísticos ou visão noturna baixada; as lentes ficam na camada de vidro escuro e não há olho
  desenhado atrás. Coberturas: capacete de combate (rede com tiras, óculos erguidos, abafadores), capacete de corte alto
  (trilhos, contrapeso, visão noturna), chapéu de abas, capuz e o chapéu do espião. A cor da nação fica na faixa de
  cada cobertura.
- **Cada posição da esquadra tem a sua aparência** (`lookFor(kit, slot)` em `soldiers.ts`; `soldier(..., slot)`):
  infantaria = líder de balaclava e óculos, metralhador de respirador com rede e colete pesado, fuzileiro de lenço com
  abafadores e bolsas coiote; antitanque = máscara de gás com óculos erguidos, balaclava com rede, municiador de capuz
  e respirador; forças especiais = máscara rígida, visão noturna baixada, respirador; engenheiros = máscara de gás com
  abafadores, respirador com rede, balaclava aberta; explorador de chapéu de abas e lenço; espião de neoprene, cachecol
  e chapéu. O tronco virou uma peça por posição (`torso:<kit>:<posição>`): 3 por esquadra em vez de 1 (mais duas
  chamadas de desenho por esquadra, cada uma instanciada).
- **Corpo e roupa:** camisa de combate com a gola (a máscara entra nela), placas com o recorte de ombro e chanfro
  (`plate`), faixa da cintura e placas laterais, alças acolchoadas, porta-carregadores com aba, bolsa administrativa com
  a bandeira; colete pesado (protetor de pescoço, aba da virilha, bolsa de munição) e colete de peito sem placas
  (painel de bolsas e arnês cruzado); cinto de guarnição com primeiros socorros e cantil; mochila de topo arredondado
  com bolso, tiras de compressão e as alças passando pelos ombros até o peito.
- **Braços, pernas e pés:** deltoide, cotoveleira rígida, punho da manga sobre a luva, luva com dorso, dedos fechados
  e polegar orientados pelo antebraço; coxa com o bolso, joelheira rígida com a tira, barra da calça presa sobre o cano
  da bota, bota com peito do pé e sola de borracha com salto (a sola continua exatamente em `-LEG.sole`).
- **Materiais** (`render/models/soldierPrims.ts`): cada cor é registrada com a superfície (`paint(hex, 'fabric' |
  'knit' | 'rubber' | 'leather' | 'rigid' | 'metal')`) e `finishSoldierPart` grava o atributo `aSurf` (desvio de
  aspereza e metal), que `unitPartMaterial` aplica por vértice; cores não registradas (as armas) ficam como estavam.
  O mesmo passo escurece até 22% as faces viradas para baixo e dá ±3% de variação lenta ao tecido. Desgaste dos
  soldados em manchas leves (sem os escorridos de chapa) e a lama só até 0,16 (as botas), com 20% de cobertura
  (`mudHeight`, `mudAmount` em `withFog`).
- **Paleta:** oliva acinzentado, verde-escuro, coiote, carvão e preto; nenhuma cor saturada fora da cor da nação.
- **Primitivas** saíram de `soldiers.ts` para `soldierPrims.ts` (as armas usam as mesmas, sem mudança no resultado).

**Orçamento** (`npx tsx scripts/tris-tropas.ts`; conta coxa e canela, não o pé, como antes): padrão infantaria 6.020,
antitanque 6.192, forças especiais 6.418, engenheiros 6.266, espião 1.290 (antes 5.736 / 6.104 / 5.808 / 6.124 / 916);
Ultra ≈ 9,6–10,1 mil (antes 7,7–8,3 mil); Ultra+ ≈ 14–14,8 mil (antes 9,6–10,3 mil). No padrão, placas e bolsas viram
caixas, o capacete tem 8 lados e tiras escondidas saem; no Ultra só as placas grandes ganham chanfro.

**Validação:** cena de teste com as seis tropas de frente, costas, perfil e três quartos, marchando, mirando, na
distância da câmera do jogo, à noite e na era 4. O teste `src/test/soldados.test.ts` falha nos modelos antigos e passa
nos novos: sem cor de pele, troncos diferentes na esquadra, `aSurf` em toda peça, sola no chão e o orçamento.

**Espião (14/12, segunda rodada):** chapéu no tamanho da cabeça (a aba tinha quase a largura dos ombros; agora
0,2 de diâmetro, um pouco caída na frente) e andar furtivo (`SoldierPose.stealth`, `gaitFor(v, out, stealth)`):
joelhos dobrados e tronco mais inclinado, passos mais curtos e rápidos, o pé pousando macio (calcanhar 65% menor),
quase sem quicar (sobe-e-desce 80% menor) e pouco balanço de quadril e ombros; vira em arco e arranca e para sem
tranco (rumo, ritmo e inclinação em molas mais lentas); parado fica meio agachado e olha por cima dos ombros mais vezes,
e andando dá uma olhada para trás de vez em quando; a maleta balança contida. A ideia (agente urbano discreto, de
sobretudo) foi a do pedido; a aparência e os movimentos são do jogo, sem copiar personagem de outro jogo. O pé de apoio
continua sem escorregar (teste "espião anda furtivo").

**Fora do escopo:** armas (refeitas na seção 9) e animação das armas; cabeça como peça separada (giraria sozinha, mas custa chamadas de
desenho); perna esquerda e direita diferentes (o bolso da coxa fica na frente porque as duas pernas usam a mesma peça).

## 9. Armas refeitas: BREN 2, HK416 e lança-rojão próprio (13/12)

Pedido do responsável pelo projeto, com duas fotos de referência: CZ BREN 2 para as forças especiais e HK416 (A5)
para a infantaria comum, e um lança-rojão de desenho próprio no lugar do RPG-7. Só visual: mãos, coronha, boca do cano,
poses, tiro, som e recuo não mudaram (teste da boca em `src/test/armas.test.ts`).

**Onde:** as armas saíram de `soldiers.ts` para `render/models/weapons.ts` (`hk416`, `bren2`, `launcher`, `rocketCase`
e `weaponGeometry`, a arma sozinha com o acabamento, para testes e inspeção). A metralhadora continua em `soldiers.ts`,
com as cores novas.

- **BREN 2:** coronha esqueletada dobrável com apoio de rosto e soleira de borracha, dobradiça, caixa superior de
  alumínio (janela à direita, alavanca à esquerda), trilho de cima contínuo, guarda-mão com trilhos estriados nos lados e
  embaixo, bloco de gases com a massa alta, freio de boca com janelas, painel do seletor com o ponto laranja, empunhadura
  angulosa com sulcos, carregador curvo fumê com a janela, mira holográfica de janela aberta e lupa rebatível atrás.
- **HK416:** coronha A5 grande e angulosa com o painel diagonal estriado e a soleira serrilhada, alavanca em T,
  ferrolho auxiliar e defletor, empunhadura ergonômica (dedo e palma), carregador curvo com estrias embaixo, guarda-mão
  alto com fendas ovais e furos no meio, miras rebatíveis erguidas e quebra-chamas com fendas. Sem luneta: a silhueta
  (mais comprida, miras em pé) separa da BREN 2 de longe.
- **Lança-rojão:** tubo grosso de compósito verde-oliva com o rojão dentro, cintas, bocal traseiro em cone com a
  abertura escura, almofada de ombro e apoio de rosto, empunhaduras num trilho, mira de dia em bloco à esquerda, alça
  de transporte, quadro de mira rebatível e boca alargada com a ponta cega do rojão. Desenho do jogo, sem copiar
  nenhuma arma real; a boca fica no mesmo lugar da antiga (0,605). O municiador leva dois estojos selados do mesmo rojão
  nas costas (`rocketCase`).

**Material:** quatro superfícies novas em `SURFACE` (`gunmetal` metal fosco, `polymer`, `grip` texturizada, `lens`),
mais `rubber` na soleira e `metal` nas ferragens pequenas. `finishSoldierPart` clareia de leve as faces de cima do
metal e do polímero (desgaste das quinas). Nada de preto único: cada peça tem cor e aspereza próprias.

**Detalhe por preset:** padrão com a forma e as cores (mira holográfica vira bloco, sem dentes do trilho); Ultra com
chanfro nas peças grandes (`sideC`), fendas ovais, estrias e o sulco do trilho; Ultra+ com os dentes do trilho e as
soleiras serrilhadas.

**Orçamento** (por arma, `weaponGeometry`): padrão HK416 470, BREN 2 500, lança-rojão 488 (antes 432 / 490 / 400);
Ultra 1.072 / 1.032 / 852; Ultra+ 1.576 / 1.604 / 956. Por esquadra no padrão: infantaria 6.096, antitanque 6.358,
forças especiais 6.448, engenheiros 6.380 (antes 6.020 / 6.192 / 6.418 / 6.266); Ultra ≈ 11–11,8 mil; Ultra+ ≈ 16–17,7 mil.

**Validação:** bancada com cada arma de perfil, dos dois lados, de três quartos e de frente (antes e depois) e as
esquadras na distância do jogo.

## 10. Rig dos soldados: ombro, cotovelo, mão na arma, cabeça e quadril (13/12, versão 1.8.16)

**Auditoria (antes):** braços e arma eram uma peça rígida só, girando no eixo dos ombros. O cotovelo nunca dobrava, o
ombro não se movia, a cabeça vinha colada no tronco (olhar para o lado torcia o tronco inteiro sobre o quadril, até
~0,9 rad) e na marcha o fuzil apontava para os pés com o cotovelo direito muito aberto.

**Hierarquia agora** (tudo em malha instanciada, sem `SkinnedMesh`; referencial: frente +x, cima +y, direita +z):

```
corpo da unidade
└─ quadril (mola `pelvis`: parado com alvo, a base vira até 60% do giro; as pernas giram junto)
   ├─ pernas (IK de duas peças, `squadGait.ts`, sem mudança)
   └─ tronco (giro do quadril + resto da mira até ±0,55 rad, torção do passo, `persona`)
      ├─ cabeça (pivô `NECK`; molas `headYaw` e `nod`: 70% do olhar, compensa a torção do passo e encosta na coronha)
      ├─ ombros (`shoulder`) → peça da arma com as duas mãos (luvas presas na arma)
      └─ clavícula (sobe ao apontar, respira, dá de ombros) → braço → cotovelo → antebraço → pulso na arma
```

- `render/armRig.ts`: `solveArm` (IK de duas peças com polo), `boneMatrix` e `poseArm`. Funções puras, sem alocação
  por chamada. O pulso é um ponto da peça da arma, então a mão nunca se solta; o braço e o antebraço têm comprimento
  fixo (`ArmBones.upper/fore`, medidos no modelo) e só esticam fora de alcance, no máximo 6% (o espião com a maleta
  chega a ~5%). O polo é o cotovelo de repouso levado com a arma; com a arma baixa (`tuck`) o cotovelo desce e se
  recolhe junto do corpo, em vez de abrir para fora.
- `models/soldiers.ts`: `buildArms` monta, por lado, o braço (deltoide, ombreira, tubo, insígnia) e o antebraço
  (cotovelo, tubo, punho) como peças próprias; a cabeça sai do tronco (`headPart`, pivô `NECK`). A pose parada
  (`restPieces`) usa a mesma IK, então miniaturas e o lote estático batem com a animação. Triângulos por esquadra
  iguais aos de antes (só repartidos em peças); 4 peças a mais por soldado em lote.
- `UnitVisuals.poseSquad`: virada no lugar dá passos (`turning`; o pé de apoio continua sem escorregar), arma menos
  baixa na marcha (`carry` −0,42 no fuzil, −0,38 na metralhadora, −0,45 na carabina), cabeça no alvo antes do tronco e
  `personaOf(seed)`: pequenas diferenças fixas por soldado (ombro caído, cabeça inclinada, abertura, altura da arma,
  ritmo) dentro do mesmo padrão. Ordem de atualização por soldado: quadril → pernas → tronco → cabeça → arma →
  clavícula → braços.
- Corrida distinta da marcha pela passada (mais longa, joelho mais alto e tronco mais inclinado, `gaitFor`); parada
  amortecida pelas molas; ocioso com respiração no tronco e na clavícula.
- Rostos continuam proibidos: a cabeça é a mesma montagem de máscara e cobertura de antes (seção 8).

**Validação:** bancada com a esquadra de frente, de lado, de costas, de três quartos, de perto e na câmera do RTS
(parado, andando, correndo, virando, parando e mirando), em todos os tipos: infantaria, antitanque (tubo no ombro),
forças especiais, engenheiro (detector), batedor (binóculo) e espião (maleta, braços soltos).

## Testes

- `src/test/gpuInfo.test.ts`: classificação das placas, nomes, `presetFx`/`resolveFx` e leitura do `imageFx` salvo.
- `src/test/unitAnim.test.ts` ("soldados articulados"): o joelho dobra na marcha, a arma baixa e volta na mira, o
  tronco gira para o alvo e os tiros têm atrasos diferentes; "marcham sem pular" (07/12): a 3,2 u/s com trancos de
  interpolação, o quadril varia menos de 0,02 e sempre há um pé no chão.
- `src/test/soldados.test.ts` (14/12): soldados sem rosto, troncos diferentes na esquadra, material por superfície,
  sola no chão e orçamento de triângulos no padrão.
- `src/test/bracos.test.ts` (13/12): IK com comprimentos fixos e cotovelo do lado do polo; em todos os tipos, parado,
  andando, correndo, virando e mirando, o pulso fica na arma e o cotovelo e o pescoço não se separam (< 0,1 mm), o
  ombro segue o tronco e nenhum osso estica mais de 6%.
- `src/test/armas.test.ts` (13/12): boca das armas no lugar de antes, material separado, orçamento por preset e HK416
  diferente da BREN 2.

## 11. Cidadãos e recrutas articulados (13/12, 1.8.17)

Antes, a camada de cidadãos (`CitizenLayer`) desenhava cada civil e cada recruta como um boneco inteiriço que "andava"
subindo e descendo o corpo todo (`|sin|`, 5–6 cm): os pulinhos do relato com captura. Agora eles usam o rig dos soldados,
em lote para todos de uma vez (`render/walkers.ts`, `WalkerBatch`: uma `InstancedMesh` por peça, matriz de mundo na
instância, estado de cada um num `WalkerState` do agente, sem alocação por quadro):

- **Peças:** o recruta é o fuzileiro da infantaria (`recruitMotion`, as mesmas peças de `soldier(..., 'rifle')`); o
  civil tem modelo próprio nas proporções do soldado (`civilianMotion` em `models/soldiers.ts`): macacão, cinto, colete e
  capacete de obra na cor da nação, mãos à mostra e a perna sem equipamento (`buildLegs(..., false)`). A miniatura do
  cidadão sai do mesmo modelo, parado (`citizenModel` → `stillSoldiers`).
- **Passada:** a mesma de `squadGait.ts` (pé de apoio plantado por IK, quadril quase nivelado). Medido no teste:
  sobe e desce ~1,3–1,5 cm e o pé de apoio escorrega menos de 1 cm.
- **Dois jeitos de andar** (pedido: o civil "mais sutil e menos profissional"): o recruta (`drill`) marcha firme com o
  fuzil baixo, preso nas mãos pelo IK do braço, com a mola da arma; o civil (`civil`) anda de passeio, com passos mais
  curtos e frequentes, ombros caídos, mais giro de ombro e de quadril, o olhar vagueando e os braços soltos
  balançando contra a perna do lado oposto (o pulso preso num pivô invisível que balança, o cotovelo dobra por IK).
  O construtor parado de frente para a obra bate com a mão direita.
- **Material:** `walkerPartMaterial` (as superfícies de `aSurf`, sem a lama pela altura do modelo, que dependeria do
  relevo com a matriz de mundo).

Teste: `src/test/caminhantes.test.ts` (marcham sem pular e sem escorregar o pé; parado não sai do lugar).


## 12. Acabamento dos soldados (13/12, 1.8.18)

Revisão de forma dentro do low poly, sem mudar rig, regras nem o tamanho das peças que a animação usa
(`render/models/soldiers.ts`):

- **Ombro e braço:** o deltoide virou uma capa achatada deslocada para o braço (era uma esfera no pivô); o braço
  tem três anéis (ombro, bíceps, cotovelo) levemente achatados de frente, e o antebraço é mais cheio perto do
  cotovelo. Cotoveleira só quando o kit tem (`pads`). Dobra da manga só no Ultra/Cinema.
- **Pescoço:** a gola sobe até 0,342 e a cabeça é desenhada 1,2 cm acima do pivô (`HEAD_LIFT`); o pivô `NECK` não
  mudou (o teste dos braços e o giro da cabeça seguem iguais).
- **Pernas:** coxa um pouco mais cheia; o bolso da coxa é do tom da calça, inclinado para o lado, e só a aba é
  escura (antes lia como um quadrado preto); a joelheira é uma capa sobre a rótula, na junta.
- **Cinto:** o cilindro solto atrás do quadril virou uma bolsa utilitária presa no cinto, com aba.
- **Colete:** fivelas da faixa lateral; trama de fixação nas costas quando não há mochila (Ultra/Cinema).
- **Lama:** `mudHeight` 0,1 e `mudAmount` 0,12 no material das tropas (as solas deixaram de ler como bloco cinza).

Triângulos no detalhe padrão (`npx tsx scripts/tris-tropas.ts`): infantaria 6206, antitanque 6274, forças especiais
6400, engenheiro 6440 (antes 6266–6524; limite do teste 7200): no padrão os tubos do braço têm 6 lados e um anel por trecho.

Limites conhecidos: as mãos continuam sendo as luvas da peça da arma; as poses de cada posição da esquadra não
mudaram; a vista de costas contra o sol segue escura (é a luz da cena, não o modelo).

## Uniforme de deserto (16/12, 1.8.46)

Só no mapa Deserto (`setSoldierTheater('desert')`, chamado pelo `GameRuntime` ao abrir a partida e de volta a
`'default'` ao fechar): a infantaria, os engenheiros, o explorador, as forças especiais e os recrutas vestem
`DESERT_UNIFORMS` (roupa areia de duas cores, colete e bolsas cáqui, luvas e bota coiote) e `desertLook` troca as
cores da cabeça de cada posição da esquadra (capacete areia, o das forças especiais coiote; malha e lenço areia;
borracha cáqui; sem a rede verde; óculos de proteção baixados onde não havia nada sobre os olhos). As peças, o
orçamento e a animação são os mesmos. O espião segue de terno.

Referência de forma: o equipamento de clima árido em geral (capacete com óculos, rosto coberto contra areia e sol,
colete de placas). Nada de bandeira, insígnia, brasão, padrão de camuflagem ou corte de uniforme de um país real; a
cor da nação continua na faixa do capacete e no ombro. Os modelos da infantaria no Deserto têm chave própria
(`unitModelKey` → `infantry~desert`). Teste em `src/test/uniformeDeserto.test.ts`.


## Corrida do explorador (17/12, 2.1.1)

Pedido: "a movimentação do explorador tá muito goofy". O explorador anda a 5,2 u/s, acima da infantaria (3–3,9), e a
passada (`gaitFor` em `render/squadGait.ts`) não tinha sido pensada para isso: cadência de ~2 ciclos/s, passada de
2,6 u e contato limitado a 0,34 u, então as pernas varriam só ±0,17 sob o quadril enquanto o corpo deslizava. Os dois
pés ficavam no ar 72% do tempo e a coxa abria 0,75 rad.

Na corrida rápida (`sprint`, a partir de 3,6 u/s; a infantaria a 3,2 não muda):
- cadência +0,6 ciclo/s e contato até 0,44 u (≈2,6 ciclos/s, passada de ~2 u);
- o apoio fica mais para trás do quadril (`Gait.back`): pousa embaixo do corpo e empurra lá atrás;
- no balanço, o joelho leva o pé à frente do ponto de toque e ele volta ao pousar (`Gait.drive`), com o ponto mais
  alto mais tarde (joelho à frente, não o calcanhar chutando para trás);
- tronco mais inclinado.

Resultado a 5,2 u/s: coxa abrindo 1,32 rad, os dois pés no ar 55% do tempo, pé de apoio sem escorregar e quadril
sem pular. O teste "marcham sem pular e sem escorregar o pé de apoio (scout, 5.2 u/s)" em `src/test/unitAnim.test.ts`
trava esses números. Bancada usada: página temporária que desenha o soldado de lado com passo fixo de 1/60 s.

## Aviso de jogo lento na placa integrada (19/12, 2.5.1)

Caso real: notebook com RTX 4050 rodando a 28–45 FPS. O `chrome://gpu` mostrou a Intel UHD como `*ACTIVE*`: o Windows
deixava o navegador na integrada, apesar do `powerPreference: 'high-performance'` (é só um pedido; um site não consegue
forçar a placa). Com o Chrome em "Alto desempenho" nos Elementos gráficos do Windows, o jogo foi a 165 FPS cravados no Ultra.

O aviso antigo (06/12) era um evento de 4 s no registro e passava despercebido. Agora:
- `GameRuntime.gpuName` guarda o nome da placa do contexto do jogo.
- `lib/slowGpu.ts` (`SlowGpuWatch`): depois de 15 s de aquecimento, mede blocos de 20 s; bloco com média abaixo de 40 FPS
  dispara uma vez. Quadros acima de 1 s (aba em segundo plano) não contam. Só vale para `integrated` e `software`
  (`slowGpuApplies`).
- `ui/hud/GpuSlowAlert.tsx`: cartão no alto da tela com o passo a passo (Elementos gráficos → Adicionar aplicativo de área
  de trabalho → chrome.exe/msedge.exe → Alto desempenho → reabrir o navegador), ou o da aceleração de hardware no caso
  `software`. "Entendi" fecha até recarregar a página; "Não mostrar de novo" grava `nc.slowGpu.never` no aparelho.
- O cartão das Configurações (`GpuCard`, em Qualidade gráfica) continua mostrando a placa em uso.

Teste em `src/test/slowGpu.test.ts`.

## Controles do tiro (19/12, 2.5.2)

Pedido: melhorar braços e mãos no disparo como extensão do rig, sem estrutura paralela. Primeiro foi medido o que o
rig atual já fazia (bancada com a esquadra parada mirando e atirando, quadro a quadro a 60 Hz):
- mãos e pulsos já estavam bem: dobra máxima do pulso ~15° (correndo) e 2–10° atirando; cotovelos numa faixa plausível
  (fuzil: direito 53–73°, esquerdo 117–139°). Nenhum controle novo de pulso ou dedos: as luvas low poly já fecham na
  empunhadura e no guarda-mão, e um dedo no gatilho não aparece na câmera do RTS;
- o problema estava no coice: só a peça da arma se mexia (subida de 3,1° com pico em ~100 ms, tarde, e 10 mm de recuo).
  O tronco, o ombro e a cabeça não reagiam, e a coronha "entrava" num ombro parado.

O que entrou (em `UnitVisual.poseSquad`, dois campos novos por soldado e um no perfil da arma):
- `flip`: mola rápida (30 rad/s, amortecimento 0,5) somada ao giro da arma. O cano salta em ~35 ms, e a mola antiga
  (`arm`, com o peso da arma) recebe só 55% do impulso para o seguimento lento;
- `recoil`: o coice que chega ao corpo (mola de 15 rad/s). O tronco balança para trás (`0,025 × recoil`, ~1° no fuzil,
  40% menos ajoelhado) e a cabeça desfaz metade desse balanço (o rosto fica na coronha);
- o ombro da coronha cede junto com a arma: a clavícula do lado direito anda `0,85 × back` e a esquerda `0,25 × back`,
  só com a arma no ombro. A IK (`poseArm`) continua ligando ombro, cotovelo e pulso; o cotovelo da mão de apoio fecha
  alguns graus e absorve o recuo;
- `WeaponProfile.shove`: quanto o coice chega ao corpo (fuzil 1, carabina 0,8, metralhadora 1,25, fuzil de precisão 1,6,
  lança-rojão 0,45 por ser sem recuo; binóculo, detector e maleta 0).

Teste em `src/test/bracos.test.ts`: o teste de juntas agora também atira em rajadas (pulso preso < 1e-4, juntas unidas,
osso esticado no máximo 6%), e "o tiro balança o tronco para trás, o cano salta logo e tudo volta" compara um soldado que
atira com um gêmeo que não atira. Só visual.

## Balanço lateral da arma (19/12, 2.5.9)

Pedido do responsável: a arma balança para a esquerda e para a direita enquanto o soldado anda, sincronizada com as
pernas.

- **De onde vem:** o mesmo cosseno da fase da passada que leva o quadril para o lado do pé de apoio
  (`(phase - duty/2)`) é o alvo de uma mola nova por soldado (`man.sway`). A mola usa a frequência e o amortecimento da
  arma (`WEAPON_PROFILES`, vezes `SWAY.freq`): a carabina acompanha o passo de perto, a metralhadora e o fuzil de
  precisão vão atrás e passam um pouco do ponto. Cada soldado da esquadra tem a sua fase (já tinha), então não
  balançam juntos.
- **O que mexe:** o cano varre para o lado do apoio (giro em Y, `SWAY.yaw`), a arma inclina em torno do próprio cano
  (`SWAY.cant`, aplicado depois do giro para baixo para não desviar a direção do cano) e desliza de leve para o lado
  (`SWAY.slide`). Os braços seguem pela IK, então os pulsos continuam presos na arma.
- **Quando:** cheio no passo e no trote, 40% menor na corrida (o quadril quase não vai para o lado), 70% menor andando
  com alvo (o atirador segura a arma), nada ajoelhado e menor no andar furtivo; parado, a mola assenta.
- Só visual. Teste "a arma balança para os lados no ritmo da passada" em `src/test/unitAnim.test.ts` (amplitude, troca
  de lado a cada passo, correlação com o quadril, menos mirando, assenta parado).
- **Mais forte (2.5.10, pedido do responsável):** `SWAY` subiu para 0,18 rad de giro do cano (~10° no pico), 0,12 rad
  de inclinação e 0,016 u de deslize. A maleta do espião balança 45% disso (`SWAY.hanging`): pende do braço esticado e,
  com o balanço inteiro, a mão sairia do alcance (o teste dos braços pega o cotovelo abrindo).

## Tom mais sério (19/12, 2.5.14)
A pedido do responsável pelo projeto ("parece soldadinho do Toy Story"): paleta `UNIFORMS.army` em peças diferentes
(farda verde-acinzentada, colete e bolsas coiote, bota marrom, capacete fosco `ARMY_HELMET`) e `unitPartMaterial` fosco em
todas as eras (aspereza 0,82, metal 0,08, reflexo 0,5, contorno 0,06, `grade` sem `gradeBase`). O metal das armas segue
pelo `aSurf`. Formas, rig e a cor da nação não mudaram.

## Padrão novo semirrealista (19/12, 2.5.14)
Todos os soldados militares e os recrutas seguem o padrão novo (facetado, proporções de adulto equipado, equipamento
com espessura e camuflagem por atributo `aCamo`): `render/models/pilotSoldier.ts`, chamado por `kitBase` em
`soldiers.ts`. Começou com um piloto (o fuzileiro da ponta), aprovado e expandido no mesmo dia; espião e cidadãos só
facetados. Padrão, orçamento e avaliação em [`SOLDADO_PILOTO.md`](SOLDADO_PILOTO.md).

## 22/12 — Coice mais forte (2.6.3)
Pedido do responsável: coice bem mais forte e realista nas tropas terrestres, com o Franco Atirador na frente. Só visual.
- **Soldados:** valores novos em `WEAPON_PROFILES` (`kick`, `back`, `shove`); o tronco também vai para trás com os pés plantados.
  Recuo no ombro limitado por `MAX_BACK`, para a coronha não atravessar o ombro.
- **Rajadas:** `SquadShot` devolve `{ rounds, gap }` e cada tiro empurra de novo (`BURST_KICK`, 60% do primeiro).
- **Veículos:** `shotKick` cresce mais que o curso do cano (potência 1,3): o canhão automático treme, o obus sacode tudo.
  `hullSlide` escorrega o chassi para trás no eixo do cano. Curso dos canos maior (`recoil` dos modelos).
- **Obuseiro Rebocado:** a carreta pula para trás contra as sapatas e assenta (`JOLT`, `towedRig.ts`).
- **Câmera aproximada:** tremor maior e agora também no obuseiro (`HEAVY_FIRE_SHAKE`).
- **Testes:** "força do coice" em `src/test/disparo.test.ts`.
