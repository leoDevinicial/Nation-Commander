# Arquitetura do mapa Deserto (16/12, 1.8.39)

Pedido do responsável: "SOMENTE NO MAPA DESERTO... influências tajiques, árabes do golfo pérsico para as builds no
mapa deserto, detalhe extremamente importante, quero algo que respeite as culturas completamente, não pode haver algo
genérico ou desrespeitoso".

Código: `src/game/render/models/desertStyle.ts`. Teste: `src/test/arquiteturaDeserto.test.ts`. Só visual.

## Regra de base: uma tradição inteira por nação

Misturar as duas tradições no mesmo prédio seria justamente o "genérico" (um "Oriente" inventado). Por isso cada nação
segue **uma** tradição do começo ao fim: o **Golfo** nas nações de vaga par e a **tajique** nas de vaga ímpar
(`traditionFor`). Numa partida de duas nações, uma de cada.

Fora do mapa Deserto nada muda (`GameRuntime.desertTradition` devolve `null`).

## O que muda

| Prédio | Golfo | Tajique |
| --- | --- | --- |
| Lote residencial (zoneamento, nível 1) | casa de pátio de coral e gesso com barjeel; casa térrea com a sala de verão de palha (arish) | havli com aivan, latada de uva, kat e damasqueiro; casa pamiri com a claraboia chorkhona |
| Casa (1×1) | casa de pátio com barjeel | havli com aivan |
| Residencial (2×2) | casa de família em L, dois barjeels, varanda de madeira (rawshan), tamareiras | havli de dois andares com as duas galerias de colunas entalhadas |
| Prefeitura (2×2) | forte-palácio no feitio do Qasr Al Hosn (sede de governo em Abu Dhabi): muralha branca, torre redonda, torre quadrada | bloco com portal pishtaq de azulejo e alas em aivan de colunas altas, como os salões e casas de chá de Dushanbe e Istaravshan |
| Quartel (2×2) | forte de barro quadrado com torres redondas na diagonal (Al Jahili, os murabba) | recinto de tijolo cru com a portaria no feitio da Fortaleza de Hisor |
| Mercado (3×3) | suq coberto de esteiras de palha sobre vigas de mangue, lojas de portas de madeira, torre de vento | bazar de bancas em fileiras com a rua do meio, portão de madeira entalhada e a choikhona (casa de chá) com kats |

Desde a 1.8.44 também o Centro de Comando, o armazém, a fazenda, a escola e o hospital (tabela na seção 1.8.44). O
resto (indústria, energia, defesa, universidade...) fica como é. Pôr ameias e
frisos por cima dos modelos de agora foi testado e descartado: numa prefeitura neoclássica ou numa escola de tijolo com
relógio, vira pastiche. Os próximos prédios entram com modelo próprio, nunca com enfeite colado.

Esses modelos não desenham os módulos de melhoria (o nível continua no painel). As peças de era (radar, painéis, LED)
se apoiam no telhado real, como em qualquer prédio.

## Elementos e de onde vêm

**Golfo Pérsico** (Emirados, Catar, Bahrein, Kuwait; casas do Bastakiya/Al Fahidi em Dubai, Muharraq no Bahrein,
Al Zubarah no Catar; fortes Al Jahili, Al Fahidi e Qasr Al Hosn):
- *Barjeel* (torre de vento): fuste fechado, parte alta aberta nos quatro lados, divisórias internas em X que descem o
  vento, varas de mangue atravessando o alto.
- *Sharafat*: ameias pontudas na platibanda dos telhados planos.
- *Danchal*: pontas das vigas de mangue que sustentam o telhado, saindo da parede em fileira.
- Nichos verticais rebaixados nas paredes de coral e gesso (alívio de peso e sombra).
- Porta de madeira com cravos de latão; pátio interno (*hawsh*) com tamareira; *arish* (sala de palha de palmeira).
- *Rawshan*: varanda de madeira saliente com treliça, no andar de cima.
- Fortes de barro com torres redondas afuniladas, seteiras e gárgulas de madeira.

**Tajique** (Istaravshan, Khujand, Dushanbe, o Pamir; a Fortaleza de Hisor):
- *Aivan*: varanda coberta de colunas de madeira com base em vaso (*kursi*), fuste fino e capital em degraus, viga
  pintada.
- Paredes caiadas de *ganch*, soco de adobe, telhado plano de terra com beiral de vigas.
- Madeira das portas e janelas pintada de azul, comum nas casas de pátio (*havli*).
- Latada de uva sobre o pátio, *kat* (estrado de madeira para o chá) e árvore de fruta.
- *Chorkhona*: a claraboia da casa pamiri (*chid*), quadrados que giram 45° a cada degrau.
- *Pishtaq*: portal alto com moldura de azulejo turquesa e nicho em arco quebrado, em edifício civil.
- Portaria de Hisor: duas torres redondas de tijolo cru ladeando o portão em arco.
- *Choikhona*: casa de chá com aivan e kats, ponto de encontro do bazar.

## O que fica de fora, de propósito

- **Nada religioso**: mesquitas, minaretes, cúpulas, crescentes, mirabes. Prédios do jogo são bombardeados e caem.
- **Nenhuma escrita**: nem árabe, nem persa, nem caligrafia de enfeite. Letra inventada desrespeita a escrita de verdade.
- **Nenhum clichê**: tapete voador, cúpula "de cebola", camelos de enfeite, "palácio das mil e uma noites".
- **Não misturar** as duas tradições num prédio, nem com o Magrebe ou o Levante.
- A cor da nação vai só em bandeira, toldo, manta e pano (nunca no lugar do azulejo ou da madeira pintada, que são
  parte da tradição).

## Orçamento

Entre ~480 e ~6.200 triângulos por modelo (teste), dentro do limite do projeto. Os lotes ficam abaixo de 2.500.


## Estilo de Dushanbe (1.8.40)

A pedido do responsável, a partir de uma foto aérea de uma cidade tajique moderna, a tradição tajique passou a seguir a
Dushanbe de hoje: paredes brancas, telhados baixos de quatro águas em chapa vermelha (`TAJIK.roofRed`, padrão de
`tajikBlock` e do lote havli) ou verde (`roofGreen`: alojamento do quartel e casa de chá do bazar), via `hipRoof`. A
prefeitura é uma sede de governo (hukumat) de três andares com entrada de colunas e praça na frente: eixo central,
mastro alto sobre base redonda, canteiros de grama com arbustos, três chafarizes octogonais e postes. Sem escrita nem
símbolo; a bandeira usa a cor da nação.

## Paisagem do deserto (1.8.41)

A pedido do responsável, para casar com a trilha do Norte da África, o mapa Deserto deixou de ser só um chão de areia
(`render/desertScape.ts`, só visual; nenhuma regra nem altura muda):
- Chão (`DESERT_GROUND_GLSL`, ruído próprio no shader, sem textura nova): erg (dunas transversais ao vento em dente de
  serra, com ondulações finas), reg (cascalho avermelhado com pintas), sebkha (crosta de sal rara) e oásis
  (`oasisWeights`: floresta, solo fértil, lama e beira da água ficam verdes, com terra úmida em volta). Estrada e rocha
  seguem com suas texturas; a rocha e as pedras ficam em arenito (`DESERT_ROCK`).
- Vegetação (`desertDecor`): tamareiras no lugar das árvores (três alturas, coroa balançando), acácias de copa chata,
  moitas secas, tufos de halfa e pedregulhos, todos registrados no `track` (somem sob construções e o KGPS rareia).
  Os arbustos verdes do Nature Kit não entram no Deserto.
- Céu (`DESERT_SKY`, `Sky.applySkyTheme`): zênite azul lavado, horizonte e névoa de poeira dourada, sol quente e luz
  rebatida do chão. O tema volta ao padrão na partida seguinte. Batalhas locais seguem o bioma da região.
Teste em `src/test/paisagemDeserto.test.ts`.

## Areia e Deserto Ocidental egípcio (1.8.43)

Pedido do responsável (16/12): areia mais realista, que reaja a passos, veículos e explosões, e o mapa inspirado na
parte desértica de Alexandria e do Egito. Tudo só visual, só no Deserto (batalhas locais não usam).

- **Campo de areia** (`render/sandField.ts`, `SandField`): textura RGBA8 sobre o mapa (0,25 unidade por texel, até
  1024 de lado) com o quanto a areia afundou (R), se amontoou (G) e foi revolvida (B). O shader do chão inclina a
  normal pelo gradiente da altura (`SAND_NORMAL_GLSL`, depois de `normal_fragment_maps`) e escurece a areia revolvida
  (`SAND_COLOR_GLSL`); estrada, rocha e água não marcam (`ncSandSoft`).
  - Cratera (`crater`, chamada por `Effects.scorch`): bacia de fundo chato e parede íngreme, crista na borda e raios
    de areia jogada até ~2,8 r, irregulares por explosão. A marca escura de queimado fica mais leve na areia.
  - Sulcos (`ruts`, `UnitVisual.rutSand`): dois sulcos com cordão para os lados a cada 0,32 de andado; esteira usa a
    bitola do modelo, pneu a do eixo mais largo (`tireTrack`).
  - Pisadas (`step`, `UnitVisual.footfall`): no instante em que cada pé pousa (`planted`), na posição do pé no mundo.
  - Vento (`update`): a areia revolvida clareia em ~1 min, o relevo assenta em alguns minutos; uma volta pelos blocos
    marcados por segundo, dividida entre os quadros. `flush` envia só as linhas dos blocos mudados
    (`addUpdateRange`) ou a textura inteira acima de 48 blocos.
  - Custo medido (bancada em Node): sulco 0,013 ms, pisada 0,003 ms, cratera de raio 2 0,29 ms; mapa
    256×256 todo marcado: pior quadro 0,6 ms, média 0,04 ms.
- **Partículas** (`Effects`, campo `sand`): `sandBurst` em toda explosão no chão (grãos e torrões balísticos que caem
  e assentam, cortina em cone que sobe e desaba, anel baixo, névoa que o vento leva); `sandWake` no lugar da poeira dos
  veículos (rabo de galo na direção da roda, `back` do `emitDust`); `sandStep` nas pisadas (30% delas). Respeitam a
  densidade do KGPS.
- **Relevo das dunas e vento no chão**: a mesma forma de dente de serra da cor vira normal (encosta longa ao vento,
  face de deslizamento curta), mais as ondulações finas; faixas claras de areia correm no sentido do vento
  (`uWindTime`, mesma direção dos efeitos).
- **Deserto Ocidental egípcio**: areia calcária creme e dourada clara, reg de calcário com lajes claras, rochas e
  morros de calcário em camadas (`DESERT_ROCK`, bloco de rocha no `DESERT_GROUND_GLSL`), mar turquesa do Mediterrâneo
  (`DESERT_SEA`, `WaterOptions.palette`), olival em fileiras no solo fértil (`oliveGeometry`), figueiras entre as
  tamareiras (`figGeometry`), erva-sal na costa (`saltbushGeometry`), acácias mais raras e o relevo fora do mapa em
  areia e calcário (`buildSkirt(..., desert)`).

Testes em `src/test/areia.test.ts` e `src/test/paisagemDeserto.test.ts`.

## Centro de Comando, armazém, fazenda, escola e hospital (1.8.44)

Cada modelo parte de uma referência real de forma e proporção, sem citar pessoas, governantes ou sedes de poder de hoje
e sem emblema nenhum: o hospital se reconhece pela forma (varanda, alpendre das ambulâncias, jardim), nunca por cruz ou
crescente. A cor da nação continua só em bandeira, toldo, lona e manta.

| Prédio | Golfo | Tajique |
| --- | --- | --- |
| Centro de Comando (3×3) | casa-sede de pátio no feitio das grandes casas do bairro histórico de Al Shindagha (Dubai, fim do séc. XIX): U de dois andares de coral e gesso, galerias em arco para o pátio, torres de vento, muro com portão, mastro e antena de rádio | prédio cívico no feitio dos edifícios públicos de Dushanbe (sem imitar nenhuma sede de poder): U caiado com torre central, pórtico de pilares de capitel de ganch, moldura de azulejo turquesa, telhados verdes de quatro águas, praça com gramados |
| Armazém (3×3) | depósitos de mercadoria do porto antigo (Deira, Al Ras): fileiras de depósitos de coral com portas de teca, pátio de carga sob o arish, caixas, sacos, cestos e jarras | anbor de adobe com aivan de carga, portas azuis, galpão de telhado vermelho, fardos de algodão, a carroça arba e a fileira de choupos |
| Fazenda (2×2) | palmeiral irrigado pelo falaj (Al Ain): canal e ramais, tamareiras sobre alfafa, muro de barro, poço com roldana, casinha e arish | pomar de damasco do vale de Isfara: valas (aryk), damasqueiros, damascos secando no telhado, aivan, kat e choupos |
| Escola (2×2) | no feitio da Escola Al Ahmadiya (Dubai, 1912): pátio com galerias de dois andares, painel de gesso entalhado (só losangos e frisos), venezianas de teca, torre de vento e a árvore ghaf | escola de Dushanbe em L: dois andares caiados com fileiras de janelas azuis, telhado verde, aivan, trave de futebol e choupos |
| Hospital (2×2) | no feitio do primeiro hospital de Dubai (anos 1950): bloco branco com varanda de pilares, treliças de madeira, caixa-d'água, alpendre das ambulâncias e jardim de tamareiras | bloco caiado de três andares de telhado vermelho, janelas azuis, entrada em aivan, plátano (chinar), tanque (hauz) e bancos |

Orçamento: de ~1.300 (QG tajique) a ~6.100 triângulos (QG do Golfo). O Centro de Comando do deserto, como os outros
modelos regionais, não desenha os módulos de melhoria (`HQ_ANCHORS` só valem para o modelo padrão). Teste em
`src/test/arquiteturaDeserto.test.ts`.

## Desempenho do Deserto (1.8.45)

Medido num mapa de 4 nações: a vegetação da paisagem tinha 7.148 cópias e ~1 milhão de triângulos no detalhe padrão,
3,3 milhões no Ultra e 7,3 milhões no Cinemático (o kit dobra e triplica as faces de esferas e cilindros), numa malha
só por espécie, que nunca saía da tela.

- `desertDecor` monta a vegetação sempre no detalhe padrão (`setModelDetail('standard')` durante a montagem).
- Plantas mais leves com a mesma silhueta: tamareira própria da paisagem (~120 triângulos, a `datePalm` dos prédios
  continua igual), oliveira, figueira, erva-sal e capim com menos peças; capim um pouco mais raro.
- Blocos de 40×40 células (`DECOR_CHUNK`): cada espécie vira uma malha por bloco, com a esfera de contorno própria,
  e o que está fora da câmera não é desenhado. Resultado: ~740 mil triângulos no máximo, em qualquer detalhe.
- Ruído do chão em textura (`desertNoiseTexture`, 256², repete sem emenda, com mipmap): `ncDN`/`ncDF` viram uma
  leitura cada, no lugar de ~60 senos por pixel.
- Normal das marcas na areia com 2 leituras (diferença para a frente a partir do centro já lido na cor), não 5.
- `SandField.flush` envia uma faixa contígua por linha de blocos, não uma chamada por linha de texel.

Testes em `src/test/paisagemDeserto.test.ts` e `src/test/areia.test.ts`.

### Chão mais arenoso (2.0.7)

Pedido do responsável: o chão levemente mais arenoso. No `DESERT_GROUND_GLSL`, o limiar das dunas (`erg`) desceu de
0,42–0,52 para 0,38–0,48 (mais área de duna) e o reg ganhou um véu de areia soprada (`mix(reg, sand * 0.97, 0.2–0.35)`,
mais grosso onde `nC` é alto). O cascalho, as lajes e o sal continuam visíveis. Custo igual.

### Vegetação fora da poça de petróleo (2.0.6)

A vegetação era sorteada por célula sem olhar as jazidas: árvore e capim saíam de dentro da poça de óleo. `oilClearance`
(`desertScape.ts`) diz se um ponto cai a menos de `OIL_CLEAR` (2,1) do centro de uma jazida; a `desertDecor` e a
vegetação dos outros mapas (`TerrainFactory`, árvores e arbustos) descartam o que cai ali. Teste em
`src/test/paisagemDeserto.test.ts`.

### Areia de volta à qualidade de antes (2.0.4)

Comparação na bancada do chão (só o terreno do Deserto, a mesma câmera em 5ac8316, na 2.0.3 e na 2.0.4) mostrou o que
a 1.8.45 tinha perdido:

- **As marcas não chegavam à placa.** O three.js manda cada faixa de `addUpdateRange` como uma linha só
  (`texSubImage2D` de altura 1); a faixa de 32 linhas inteiras saía mais larga que a textura, o WebGL recusava a
  chamada e nenhuma cratera, sulco ou pisada aparecia (só depois de um envio inteiro, com mais de 48 blocos mudados).
  Agora vai uma faixa por linha de cada fileira de blocos, do primeiro ao último bloco mudado (32 chamadas por
  fileira, contra 32 por bloco antes da 1.8.45). O teste confere que nenhuma faixa passa do fim da linha.
- **Ruído em degraus e repetido.** A textura de 256² de 8 bits tinha a oitava fina com 1 texel por ponto da grade e
  os seixos se repetiam a cada ~7 unidades. Agora `desertNoiseTexture` guarda só o ruído de valor, em meia precisão,
  com 8 texels por ponto da grade (512², período de 64 pontos); `ncDF` soma as três oitavas lendo-a três vezes, e o
  ruído fino (seixo, sal, rajadas) volta a ser calculado no pixel (`ncDN`, hash sem seno).
- **Normal das marcas** de novo por diferença central (4 leituras), mas só onde há areia solta (`ncSandSoft > 0`).
- O que economiza sem perder nada: seixo, laje e sal só fora das dunas (`erg < 0.999`), o sal só nas baixadas e as
  rajadas de areia só nas dunas.

No SwiftShader (CPU) a leitura de textura em meia precisão é emulada e a 2.0.4 mede ~15% acima da 2.0.3; numa placa
de vídeo, 9 leituras de uma textura de 512 KB custam menos que os 36 hashes por pixel do ruído todo calculado, e a
vegetação continua com os cortes da 1.8.45.


## Cidadãos do Deserto (2.0.3)

Os civis da camada de cidadãos (`CitizenLayer`) vestem roupa pela tradição da nação do jogador
(`civilianMotion(dress)`, `CivilDress`, `CIVIL_OUTFIT` em `render/models/soldiers.ts`; o `GameRuntime` passa
`desertTradition(mySlot)`). Fora do Deserto, o macacão de sempre.

- **Regra:** continuam trabalhadores (colete e capacete na cor da nação, a leitura do jogo); muda só o corte e a cor,
  de leve, para combinar com o mapa. Roupa do dia a dia de quem trabalha no calor: nada religioso, nada de traje de
  cerimônia, nenhum símbolo, nada de um país em particular.
- **Golfo:** camisa comprida de algodão cru por fora da calça (barra aberta sobre a coxa, sem cinto à mostra), manga
  longa até o pulso, calça clara, botina de camurça areia e pano de sol preso sob a aba do capacete cobrindo a nuca e
  os lados (casca aberta na frente). Tons do gesso e do coral (`GULF`).
- **Tajique:** jaqueta de trabalho anil (o azul das janelas e da madeira pintada, `TAJIK.blue`/`lapis`), calça
  escura, botina marrom e o belbog, faixa de pano dobrada na cintura em vermelho de garança, com a borda clara e o nó
  caindo do lado.
- Mesmo rig, mesmas peças e mesma perna (a passada não muda); teste em `src/test/caminhantes.test.ts`.

## Fábrica de Veículos e Centro de Pesquisa Militar (2.0.9)

A pedido do responsável, esses dois ficam com o **mesmo desenho** de todos os mapas (silhueta, portão de enrolar,
dentes de serra, radome, módulos de melhoria), só com um toque do clima (`render/models/desertDress.ts`, ligado em
`buildingModel` quando há tradição; teste em `src/test/desertDress.test.ts`):

- **Cor** (`desertTone`): só as cores neutras do corpo mudam. O escuro (paredes, piche, ferragens) fica quase igual; os
  tons médios (telhado, chapas, portão) clareiam para o tom da terra da tradição (Golfo mais claro, tajique mais quente).
  Cores fortes (pórtico amarelo, oliva, laranja), branco, faixa da nação e vidro ficam como são.
- **Clima** (`desertExtras`): brises horizontais sobre as janelas de fachada e areia que o vento juntou no pé das paredes
  (fora do caminho do portão).

É adaptação ao sol e à poeira, não ornamento: nada de ameia, arco ou padrão de nenhuma tradição. A exceção à regra
"prédio novo com modelo próprio" vale só para esses dois, por decisão do responsável. Até ~300 triângulos a mais.


## Centro de Comando no Futuro Próximo (19/12, 2.5.2)

Pedido do responsável: "futurismo misturado com essa vibe bem desértica, não totalmente futurista, meio que uma mistura,
agridoce". Na era 4, o Centro de Comando do Deserto troca de modelo (`render/models/desertFuture.ts`,
`desertFutureModel`; `buildingModel(..., era)` e `BuildingVisual.setEra` trocam o modelo quando a era muda). A regra da
tradição continua: cada nação na sua, nada religioso, nenhuma escrita. A técnica nova entra sem apagar a planta, a cor e
o ritmo de cada tradição:
- **Golfo:** a mesma casa-sede de pátio em U, com o térreo de gesso, os nichos, a galeria em arcos, o portão de teca e as
  ameias na coroa. O andar de cima vira vidro atrás de aletas verticais claras (os nichos relidos como quebra-sol), e
  as torres de vento viram torres modernas de taipa com venezianas e anel de luz (forma da torre de vento de Masdar).
  Entram também a pérgola fotovoltaica sobre meio pátio, o canal de água (falaj) entre as tamareiras, a torre de
  operações de taipa com a sala de vidro (o radar vai em cima) e o heliponto do drone.
- **Tajique:** o mesmo prédio cívico em U. As alas mantêm o telhado verde de quatro águas e as janelas azuis (agora
  altas). O bloco do fundo ganha laje fina em balanço, pérgola solar e heliponto. A torre sobe com um andar de vidro
  num quadro de ganch, coroado por uma faixa de azulejo turquesa; o pórtico ganha marquise com luz, e a praça ganha o
  canal de irrigação (aryk) com plátanos e choupos.
- Cor da nação só nas faixas de luz, no anel do heliponto e na bandeira (a camada `accent` brilha na era 4).
- Tom: o corpo usa `BodyTone` `desert` (`eraLayerMaterial(..., tone)`), um branco quente com o brilho da era. O
  compósito cinza-azulado da era 4 deixava o gesso e a taipa cinza-escuros (era o que aparecia na captura do relato).
- Orçamento: Golfo ~6,4 mil triângulos com os painéis (o modelo antigo tem 6,1 mil); tajique ~2,3 mil.

**Peças de era soltas (corrigido):** os Centros de Comando do Deserto usavam os pontos de apoio (`HQ_ANCHORS`) do
Centro de Comando de fora do Deserto, e o radar, os painéis e as antenas ficavam no ar. Agora cada modelo traz os seus
(`BuildingModel.eraAnchors`, `EraAnchors` em `hq.ts`, `DESERT_HQ_ANCHORS` para os modelos da tradição):
- Golfo, eras 2 e 3: radar no telhado da ala direita, painel no telhado do fundo, antenas no mastro e faixas de LED sob
  a platibanda.
- Tajique, eras 2 e 3: radar na cumeeira do fundo, sem painéis (telhados de quatro águas) e sem antenas.
- Era 4: o próprio modelo desenha painéis e faixas. O radar vai no topo da torre, e o drone paira sobre o heliponto
  num círculo curto (`EraAnchors.drone`), em vez de dar a volta no prédio.

Teste em `src/test/qgDeserto.test.ts`: o modelo só troca no Deserto e na era 4, cabe no orçamento, e o radar, os
painéis, as antenas e o drone estão apoiados no modelo (raio contra a malha). Só visual.
