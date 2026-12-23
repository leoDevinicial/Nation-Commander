# Mapa Europa (Grande Guerra, 23/12)

O maior mapa do jogo: a Europa de verdade, meio continente e meio arquipélago, com mar para usar os navios. Só existe na
época **Grande Guerra**, onde já vem escolhido; os outros mapas continuam disponíveis. Ainda não publicado.

| Nações | Mapa Europa | Arquipélago (o maior até aqui) |
|---|---|---|
| 2 | 240×240 | 120×120 |
| 3–4 | 264×264 | 168×168 |
| 5–6 | 288×288 | 216×216 |

## De onde vem a costa
`scripts/epoca-mapa-europa.py` lê a costa do Natural Earth (domínio público), projeta (cônica de Lambert), **amplia** as partes
que seriam estreitas demais para uma base (Grã-Bretanha, Itália, Grécia, Dinamarca, Escandinávia, Mar Negro, Báltico) e grava
`shared/data/europeShape.ts` (gerado: não editar à mão). Não é um mapa em escala: é a Europa reconhecível e jogável.

## Gerador (`shared/sim/europeMap.ts`)
- **Países em casa:** `europeStarts` põe cada um na sua região. Com vizinhos apertados, alguém é deslocado para a região livre
  mais próxima. Na península Ibérica só cabe uma base: com Espanha e Portugal juntos, fica quem vem primeiro na sala e o outro vai para o
  Oeste da França ou o Magrebe. Quem não é da Europa começa numa região do mapa (tabela `HOME`).
- **Canais reservados** (`EUROPE_STRAITS`): nem base nem jazida pode aterrar um estreito; o mar é um só.
- **Não é simétrico:** ilha e continente jogam diferente. Os recursos em volta da base são os mesmos para todos.
- Cordilheiras com passos, petróleo e diamante em terra neutra (um de cada por nação), frio no norte e seco no sul.
- Com base isolada por mar, a IA usa o modo naval (`navalStart`).

## Visual (`src/game/render/europeGround.ts`)
Neve em manchas no norte, campo no meio, terra seca no sul, praia de seixo; além da borda, o cenário continua mar ou terra.
A sala mostra a prévia com o ponto de cada nação (`EuropePreview`).

## Medido em 23/12
- Geração: ~0,2–0,4 s. Tick com 6 IAs (tick a tick, nos primeiros 8–9 min): média 2,0 ms, contra 1,9 ms no Arquipélago.
- Reino Unido × Alemanha, IA contra IA: guerra e desembarques dos dois lados perto dos 28 min.
- IA corrigida para todos os mapas: uma casa esperando pedra deixava a reserva negativa e a IA nunca erguia a pedreira, que só
  custa madeira (`TacticalAI`, `tryBuild`). Nas sementes 1–7 do mapa comum, os critérios de economia deram o mesmo resultado antes e depois.

Testes: `shared/test/europeMap.test.ts` e `server/room.test.ts`. Partida IA × IA:
`EPOCH=1 MAP_TYPE=europe WAR=GBR,DEU NAVAL_LOG=1 npx tsx scripts/sim-economia.ts 3 30`.

Imagens: `grande_guerra/15_sala_europa.webp`, `16_mapa_italia.webp` (névoa aberta só para a foto) e `17_base_roma.webp`.
