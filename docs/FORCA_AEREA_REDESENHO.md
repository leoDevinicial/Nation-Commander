# Força aérea redesenhada (13/12)

> 22/12: modelos, voo e paraquedas refeitos no Air Update; o que vale hoje está em `AIR_UPDATE.md`.

Toda a frota aérea (caças, bombardeiro, drones, avião de reconhecimento, cargueiros e o C-5) foi redesenhada. A
diretriz low poly continua valendo: formas facetadas, cores chapadas por camada e silhueta forte. O que mudou foi a
qualidade da construção e a leitura de cada classe na câmera do RTS. Só visual: nenhuma regra, custo ou velocidade mudou.

## 1. Auditoria (antes)

- **Caças:** fuselagem em tubo (torno), asas de placa com espessura constante, entradas de ar em caixa, canopi
  exagerado e nenhum trem de pouso (estacionados, flutuavam sobre o pátio).
- **Bombardeiro e cargueiros:** cilindros e placas; naceles em caixa.
- **Drones:** boa silhueta, construção primitiva.
- **Material:** um único `MeshStandardMaterial` com cara de plástico, igual para tudo.
- **Animação:** já rica (curva coordenada, inércia do bombardeiro, decolagem e pouso), mas só distinguia
  "bombardeiro" de "o resto": o C-5 e o drone de reconhecimento inclinavam como caças.
- **Helicópteros:** não existem no jogo. Não foram criados, porque seria mudança de jogabilidade (unidade nova),
  não de visual.

## 2. Kit aeronáutico (`render/models/aeroKit.ts`)

- `fuselage`: loft de seções em superelipse (`sq`), com quina (`chine`) opcional, tampas e pintura por face.
- `wing`: perfil de asa (aerofólio) por estações, com afilamento, enflechamento, diedro e pontas fechadas; a deriva
  é `kind: 'v'` (aí `at` é a **altura**, não a envergadura), com `cant` para as derivas inclinadas.
- `nacelle`, `canopy` (vidro moldado no corpo), `rod`, `wheel`, `disc`.
- Pintura por face (`FacePaint`): camuflagem e barriga clara em arestas facetadas, sem textura.
- Superfícies novas no `SURFACE` (`soldierPrims.ts`): `airframe` (com leve variação de tom nos painéis),
  `composite`, `exhaust` e `tire`. Material do corpo: `aircraftBodyMaterial()` (`materials.ts`), com rugosidade
  0,58 e metal 0,28.

## 3. Modelos (`render/models/aircraft.ts`)

Cada construtor devolve `{ layers, gear, anchors }`, com o nariz em +x e em escala unitária. `airframe(kind)`
(`military.ts`) aplica a escala da classe, guarda o resultado em cache e calcula a ponta da asa (`tipX`, `tipY`).

| Classe (`AirKind`) | Modelo | Traços de leitura | Triângulos (corpo + trem) |
|---|---|---|---|
| `fighter` (gen 1) | caça leve bimotor | camuflagem de três verdes, nariz em quilha, mísseis na ponta da asa | 1,7 mil + 0,3 mil |
| `gripen` (gen ≥ 2) | delta com canards | cinza em dois tons, asa delta dobrada, bocal único largo | 1,7 mil + 0,3 mil |
| `recon` | drone de reconhecimento | cinza claro, barras duplas com cauda em U invertido, hélice propulsora, trem fixo | 1,3 mil |
| drone de ataque | MALE de asa longa | cúpula SATCOM, cauda em V, quatro cabides | 1,8 mil |
| `bomber` | bombardeiro de asa enflechada | grafite, corpo mesclado, quatro motores em duas naceles, faixa dorsal da nação | 1,1 mil + 0,8 mil |
| `transport` (eras 1–2) | turboélice de asa alta | branco, hélices de seis pás, deriva inteira na cor da nação | 1,1 mil + 0,4 mil |
| `transport2` (era 3+) | cargueiro bimotor a jato | branco com faixa da nação, asa baixa com winglets | 1,3 mil + 0,8 mil |
| `airlifter` (C-5) | cargueiro militar quadrimotor | cinza, corcova da cabine, asa alta com anédrico, cauda em T | 1,4 mil + 0,9 mil |

O C-5 agora tem modelo próprio. Antes ele usava o do cargueiro civil.

**Âncoras** (`AirAnchors`): bocais (`nozzles`, brilho e trilha de condensação), meia envergadura (`tipZ`), luz
estroboscópica no topo da deriva (`fin`) e distância do eixo ao fundo das rodas (`gearDrop`). A `AirLayer` usa só as
âncoras e não guarda mais posições fixas por modelo (o antigo `BOMBER_NOZZLES` saiu).

## 4. Camada aérea (`render/AirLayer.ts`)

- **Trem de pouso:** os estacionados assentam pelas rodas (`APRON_Y + gearDrop`). Em voo, o trem aparece só perto do
  chão (`h < ride + 0.45`), e a corrida de decolagem e o pouso usam a altura de rodagem do modelo (`t.ride`).
- **Luzes de navegação** na ponta real da asa (`tipX`, `tipY`), não mais num x fixo; estroboscópica na deriva.
- **Pós-combustor** só nos caças (o C-5 decolava com chama de caça).
- **Pesados** (`big`: bombardeiro e C-5): um brilho e uma trilha por bocal e balanço lento no ar. As bombas sob as
  asas são só do bombardeiro.
- **Perfis de voo por classe** (`FLIGHT_PROFILE`): raio de curva, inclinação máxima, rapidez da rolagem, quanto o
  nariz acompanha a subida e a turbulência das alas.
  - Caça: responde rápido e inclina muito; o delta é ainda mais vivo.
  - Reconhecimento: estável e manso.
  - Bombardeiro: inércia.
  - C-5: o mais lento para rolar e virar, com formação mais aberta (3,4).
- Flares só nos caças.
- `CargoLayer`: o avião de comércio usa o mesmo material de aeronave.

## 5. Verificação

- `src/test/aeronaves.test.ts`:
  - todas as aeronaves montam abaixo de 6,5 mil triângulos, com `aSurf` e a cor da nação;
  - âncoras dentro do contorno;
  - `gearDrop` igual ao fundo do trem, com tolerância de 12%;
  - nenhuma silhueta é cópia escalada de outra (proporções de envergadura e altura pelo comprimento).
- Validado em cena com a `AirLayer` real sobre a base aérea:
  - estacionados;
  - corrida de decolagem;
  - cruzeiro em formação;
  - distância do RTS de dia e à noite.

## 6. Ao mexer

- Modelo novo ou alterado: atualize as âncoras e rode o teste. Se a luz ou o brilho saírem do lugar, a âncora está
  errada (no turboélice, a deriva é da camada `accent`).
- Deriva (`kind: 'v'`): `at` é altura. Uma winglet com `at` igual à envergadura vai parar no céu.
