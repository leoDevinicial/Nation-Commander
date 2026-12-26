# Fogo, explosões e flare dos lançamentos (13/12, 1.8.15)

Revisão dos efeitos visuais de fogo, fumaça, explosões e do flare de lente do silo e do Programa Espacial. Tudo é
**só visual**: nenhuma regra, dano ou alcance mudou, e nada aqui é um cálculo real de explosivo ou de física: são
efeitos de ficção, ajustados a olho para ler bem na câmera do RTS e no estilo low poly do jogo.

## 1. Auditoria (o que havia)

- Uma única `Effects.explosion(at, big)` servia para tudo (prédio, tanque, drone, salva): sprites, cada um com o seu
  material, e giro da fumaça preso à taxa de quadros (`* 0.016`).
- A bazuca não tinha projétil (caía no traçante genérico de bala).
- Veículos destruídos não pegavam fogo; prédios só queimavam enquanto existiam (abaixo de 60% de vida).
- O vento era uma constante e não inclinava as chamas; a fumaça do incêndio era um laço fixo de sprites.
- O "flare" era só um risco horizontal (`lensFlare`) no mundo, sem lógica de câmera ou de oclusão e igual para o silo
  e o espaço.

## 2. Peças (`src/game/render/vfx/`)

| Arquivo | O que faz |
| --- | --- |
| `ParticleField.ts` | Campo de partículas em **uma malha instanciada por tipo** (`fire` aditivo, `smoke` normal). Estado em um `Float32Array` fixo; cheio, a nova toma o lugar da que está acabando. Atraso por partícula, arrasto exponencial (independente da taxa de quadros), vento, chão para destroços. A fumaça se dissolve rente ao chão (`vGround`) em vez de cortar reto. |
| `explosions.ts` | Presets de explosão por componente (clarão, bola de fogo, fumaças, poeira, destroços, faíscas, jato, chafariz de terra, munição estourando, luz, risco de lente, fogo residual, mancha no chão, calor) e `spawnExplosion`. Escolha por `buildingExplosion(tamanho)`, `vehicleExplosion(tipo)` e `airExplosion(tipo)`. |
| `wind.ts` | Vento com rajadas (`stepWind`, mais forte na tempestade): empurra fumaça, brasas e inclina as chamas. |
| `heat.ts` | Fontes de ar quente (fogo e explosões) projetadas na tela para o `FinishPass`: ondulação de no máximo ~2 px numa coluna acima da fonte, só com pós-processamento. |
| `LensFlares.ts` | Flare de lente preso à câmera para os lançamentos (seção 4). |

`FireLayer.ts` foi reescrito sobre o mesmo campo de fumaça: presets de fogo (`building`, `small`, `vehicle`, `ruin`,
`wreck`, `ground`) com ritmo, inclinação, cor e fumaça próprios, chama com três oitavas de ruído e línguas que se
separam, e fogos passageiros (`ignite`) que crescem em ~1 s e se apagam nos últimos 35% da vida (até 40 ao mesmo
tempo). As explosões de prédio, veículo e queda de avião deixam um desses fogos para trás.

## 3. Presets de explosão

| Preset | Quando | Caráter |
| --- | --- | --- |
| `building_s/m/l` | prédio destruído, pelo tamanho | clarão, bola de fogo em ondas, poeira de concreto rente ao chão, entulho, fumaça densa; ruína queimando 35/50/70 s |
| `vehicle_l` | veículo leve | bola compacta, fumaça oleosa, carcaça queimando 16 s |
| `vehicle_h` | tanque, artilharia | jato de fogo vertical, carcaça queimando 26 s |
| `rocket_vehicle` | lança-foguetes | munição estourando em sequência (6 estouros em 2,4 s), carcaça 28 s |
| `salvo` | impacto da salva | chafariz de terra e bola achatada |
| `bazooka` | rojão do antitanque | projétil com rastro (`rocketShot`), explosão curta e direcional |
| `air_drone/uav/plane/bomber` | abate no ar | do estalo pequeno do drone à bola grande do bombardeiro, sempre com fumaça escura no ar |
| `air_crash` / `drone_crash` | destroço atingindo o chão | destroço queimando 22 s / 9 s |

Não há helicópteros no jogo, então não há preset para eles.

## 4. Flare dos lançamentos

`LensFlares` (em `Effects.flares`) desenha quads num grupo que segue a câmera: brilho na fonte, risco anamórfico,
reflexos hexagonais ao longo da linha fonte → centro da tela e, no espaço, um anel.

- **Fontes:** o `AirLayer` alimenta `silo:<id>` na ignição (`frameLaunching`) e no começo da subida (`frameFlight`,
  some até 30% do voo); o `GameRuntime.launchRumble` alimenta `space:<id>` com a força da chama do foguete.
- **Nunca permanente:** cada fonte precisa de `feed` a cada quadro; sem renovação, apaga sozinha (queda 1,8× mais
  rápida). No máximo 4 fontes.
- **Oclusão:** um raio da câmera até a fonte a cada 0,12 s contra o chão do terreno e os prédios perto da linha
  (`GameRuntime.flareBlocked`; só peças sólidas contam, sprites e vidro não).
- **Dia e noite:** de dia o brilho cai para ~55% e os reflexos para 35–45%; à noite tudo vale inteiro.
- **Presets:** `silo` é quente, com tranco forte na ignição (×1,9, cai em 0,7 s) e poucos reflexos âmbar; `space` é
  frio, com cadeia de 7 reflexos azulados e violeta, anel de halo e queda lenta.

## 5. Desempenho

- Duas malhas instanciadas no total para todas as partículas (capacidade 1400 de fogo e 2600 de fumaça no
  cinematográfico; 70% no volumétrico; 45% no básico).
- Nada é alocado por quadro: estado em arrays fixos, flare com quads criados uma vez por vaga, calor ordenado no
  lugar. As texturas do flare são geradas em memória (sem canvas).
- `dispose()` em `Effects` libera os campos e o flare.

## 6. Validação

- Teste: `src/test/vfx.test.ts` (presets distintos, escolha por tipo, vida e atraso das partículas, capacidade,
  movimento igual a 30 e 144 quadros/s, calor que se apaga, flare que acende, some sem renovação, respeita a
  oclusão e a câmera, e o limite de fontes). `src/test/fire.test.ts` segue valendo.
- Conferido em imagem: fogo de perto, cada preset em dois instantes, várias explosões juntas de dia e de noite, flare
  do silo e do espaço, de dia, tapado por um prédio e apagando sem renovação.

## 7. Fogo apoiado, destruição e flare de explosão (16/12, 1.8.31)

**Causa do fogo no ar.** Os focos do incêndio de prédio eram sorteados num disco em volta do centro, a 82–97% de uma
altura fixa do tipo (`roofHeight`). Em telhado curvo, de duas águas, torre, pátio ou vão aberto, a chama ficava acima
do modelo: até 5 unidades acima do QG, 7 no Programa Espacial e 2 no quartel. Também a carcaça do veículo sumia em
6 s enquanto o fogo dela queimava de 16 a 28 s a 0,55 de altura, sobre o chão vazio.

**O que mudou.**
- `vfx/fireAnchors.ts` (`findFireAnchors`): 16 raios verticais contra o próprio modelo; só serve superfície que encara
  o céu (normal y ≥ 0,35) acima do piso; o foco principal fica do lado dos golpes (`lastAngle` do dano); os demais
  afastados entre si. Sem telhado nenhum (eólica, solar, antiaérea), o fogo vai para o piso da base. Determinístico
  pelo id. `BuildingVisual.fireAnchors()` guarda o resultado por modelo (~2–6 ms, um prédio por quadro).
- `FireSite.anchors`: o `FireLayer` assenta os focos nesses pontos a cada quadro (`place`), então quem os move leva o fogo.
- Desabamento: `BuildingCollapse.follow` leva um ponto do prédio de pé para onde ele está na queda; o incêndio do
  prédio (mesmo id) desce com o telhado, enfraquece e se apaga quando vira ruína. O fogo da ruína (rescaldo da
  explosão) queima sobre o monte de entulho.
- Fogos no chão (`ground` nos presets) consultam `FireLayer.support` a cada 0,25 s: terreno, monte das ruínas e topo
  das carcaças (`UnitVisual.wreckTop`). A carcaça do veículo fica no chão por `WRECK_SINK` (18 s) e só então afunda;
  o fogo dela desce junto para o chão.
- Chama: raiz macia e irregular (antes nascia 8% para dentro do telhado e o telhado a cortava numa reta), miolo
  branco menor, corpo laranja e amarelo, raiz central um pouco menos acesa, pontas que esfriam em fuligem, brilho que
  varia por região e respiração com frequências incomensuráveis (sem ciclo visível).
- Poeira de ruptura (`Effects.dust`) separada da fumaça: concreto bege acinzentado, nasce rente ao chão, abre rápido,
  perde força e assenta (gravidade leve) em 5–8 s, sem brilho de fogo; empurrada para o lado da queda. Usada nas três
  ondas do desabamento.
- Golpe de ar (`ParticleField.impulse`): a poeira do desabamento empurra para fora a fumaça e a poeira que já estavam
  no ar (uma passada, ~0,03 ms com 2600 partículas).
- Flare de explosão: perfil `blast` no `LensFlares` (brilho pequeno, risco curto, dois reflexos fracos, sobe na hora e
  cai em ~1 s), preso à fonte de verdade (tapado por prédio, some fora da tela). Só explosões grandes que já pediam
  risco de lente, no máximo 2 ao mesmo tempo; incêndio não ganha flare (é fonte espalhada).

**Testes:** `src/test/fogoApoio.test.ts` (todo tipo de prédio com foco na superfície; QG antes e depois; determinismo
e lado dos golpes; o incêndio segue os pontos; fogo no chão sobre o apoio; desabamento; carcaça que fica; golpe de
ar; perfil do flare). Conferido em imagem: seis prédios em chamas de dia e de noite, de perto e na sequência de queda.

**Grande Guerra (26/12):** o modo tem camadas e presets próprios; ver `docs/EFEITOS_GRANDE_GUERRA.md`.
