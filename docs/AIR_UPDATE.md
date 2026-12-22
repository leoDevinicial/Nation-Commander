# Air Update (22/12, 2.7.0)

Pedido do responsável: aeronaves e paraquedas no padrão (ou acima) dos veículos e soldados novos, animação de voo séria e
+15% de velocidade. Continua a base de `FORCA_AEREA_REDESENHO.md`.

## 1. Modelos (`render/models/airKit.ts`, `aircraft.ts`)
Caça, Gripen, bombardeiro, reconhecimento, drone de ataque e C-5 (os cargueiros só ganharam o acabamento). Chapas facetadas
e foscas, linhas de painel no shader (`withPanels`, atributo `aPanel`, somem com a distância; poucas e suaves por pedido do responsável: não aumentar), cor e luz por quadro da malha
(`addPainted`, `calmSkin`), sem zigue-zague de triângulos, vidro fumê
(`aircraftGlassMaterial`), cor da nação só em faixas. Cada avião devolve corpo fixo, peças móveis (`AirPart`: pivô, eixo,
curso) e pernas do trem. `Airframe.layers` = tudo fundido (longe, pátio, miniaturas); `fixed` + `parts` + `legs` = voo.
Convenção: ângulo positivo = bordo de fuga para baixo (leme: para a direita).

**Refino de perto (2.7.1):** `intake` é um anel contínuo com lábio e fundo; `patch` assenta janela, porta e grelha na própria
fuselagem (nunca caixa solta); `cabin` põe banheira escura sob todo o vidro e carenagem pintada atrás; `pilot` refeito (sem
rosto); superfície móvel se distingue pelo tom (`tone`), não por vão; a faixa da nação corta também o flap; o tom da
fuselagem é decidido por faixa inteira (`addPainted` com `cols`), sem degraus.

## 2. Voo (`render/airRig.ts`, `AirLayer.frameSquadron`), só visual
- `steer`: a curva pedida passa pela mola da rolagem e só depois muda o rumo; `bankFor` dá a inclinação da curva coordenada.
- O líder tira motor quando o ponto ficou para trás (senão orbitava em volta dele): uma meia-volta só.
- Cada ala voa até o seu lugar por mola; rumo e arfagem saem da trajetória de verdade.
- `AirRig.pose`: ailerons, profundor, leme, flapes, canards, hélices, trem (~1,2 s), compartimento de bombas e rampa. `THREE.LOD`
  troca pelas camadas fundidas a 62 de distância.
- Pouso: curva até a cabeceira (`planLanding`, `landingAt`), um avião a cada 0,9 s. O servidor encerra o voo na chegada; o
  cliente termina o pouso (`TrackedFlight.ghost`) e o pátio espera por ele.
- Abatido: espiral de nariz para baixo.

## 3. Velocidade (regra)
Caça 8,34 · bombardeiro 7,38 (+25% na 2.7.1) · reconhecimento 8,63 · transporte 5,75 · C-5 6,33 · drone 3,45/6,2/13,2 (mergulho 10,35) ·
avião de carga do comércio 13,8. Mísseis iguais.

## 4. Paraquedas (`render/parachute.ts`)
14 gomos, borda recortada, respiro, coroa na cor da nação. Charuto → enchimento com tranco (`inflation`) → pêndulo
amortecido (`sway`) → lona que cai e murcha. Uma cúpula por soldado (`SquadChutes.matrixOf` leva a pose para o ar; pernas
juntas, joelhos dobram no toque); veículo em plataforma com cacho de três (`CargoChutes`).

Testes: `src/test/voo.test.ts`, `src/test/aeronaves.test.ts`.
