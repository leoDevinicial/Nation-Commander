# Estátuas dos fundadores (10/12/2026, 1.8.11)

Pedido do responsável pelo projeto: homenagear três jogadores de fora do Brasil que apoiam o jogo desde o começo, sem
nos conhecer, com uma estátua cada, como construção civil.

| Estátua | Homenageado (nick exato) | Favorece | Modelo |
|---|---|---|---|
| `honor_commander` Estátua do Comandante | CommanderChad | Base Militar (`barracks`) | comandante de aço com espada e escudo erguidos sobre memorial com cúpula de placas |
| `honor_knight` Estátua do Cavaleiro | Fireknight886 | Fábrica de Veículos (`factory`) | cavaleiro de armadura com lança em riste no cavalo empinado, sobre pedestal de rocha |
| `honor_seaman` Estátua de Poseidon | SeaMan | Porto (`port`) | Poseidon de mármore com tridente dourado, sobre rocha numa fonte com ondas |

Os nicks vêm dos registros das partidas (há também uma conta "SeaManMan", que não é a homenageada).

## Regras (`shared/sim/config.ts`, bloco `HONOR`)

- Aba **Cívicas**, qualquer era, 4×4, 3.500 de pedra + 600 de madeira, 300 de ferro e 400 de suprimentos, 150 s de obra,
  2.000 de vida. O custo e o tempo ficam fora da escala do bloco `ECONOMY` (como o QG): são os valores finais.
- **Uma de cada por nação** (`Simulation.placementError`: "só uma por nação"). Não gasta energia nem tem trabalhadores.
- **Área** `HONOR.radius` = 10 células, medida do centro da estátua ao centro do edifício.
- **Cidade** (`shared/sim/zoning.ts`): a cidade dona de uma estátua pronta ganha +0,1 de desenvolvimento, a procura por
  casas e comércio enche 1,6× mais rápido (`HONOR.growthMul`) e os lotes novos desses setores nascem primeiro nas
  frentes de rua dentro da área da estátua.
- **Produção** (`Simulation.honorCovers(b)`): Base Militar, Fábrica ou Porto do mesmo dono na área da estátua que o
  favorece → tropas/veículos/navios militares 20% mais rápidos (`timeMul` 0,8), 30% mais baratos (`costMul` 0,7, também
  sobre o equipamento do padrão) e com +10% de vida ao sair (`hpMul` 1,1; o pedido guarda `honor: true` na fila, então
  a vida vale mesmo se a estátua cair antes de a unidade sair). Recrutas, cidadãos e pesqueiros não mudam.
- O desconto passa por `checkProduce` (`ProduceContext.honor`): servidor, HUD e IA usam a mesma regra. O snapshot manda
  `honored: true` só ao dono, no edifício coberto; o painel mostra a linha verde do bônus.
- A IA não constrói estátuas, mas aproveita o desconto se tiver uma (não acontece hoje).

## Interface

- Ao clicar numa estátua (própria ou de outra nação): "Construída em homenagem a um dos fundadores do mundo" e o nick em
  destaque (`HonorLegend` em `CommandPanel.tsx`; o nick vai com `translate="no"`).
- O cartão de construção mostra "já construído" e, no toque, "estátua dos fundadores: só uma de cada por nação".

## Modelos (`src/game/render/models/statues.ts`)

2ª versão (10/12, pedido do responsável: "menos low poly"): as figuras são esculpidas com tubos curvos de raio
variável e seção elíptica (`tube`: corpo, membros, pescoço e cauda do cavalo, mechas), superfícies com pregas
(`sheet` + `drapeGrid`/`patchGrid`: vestido, capa, manta do cavalo, flâmula, pano de Poseidon), peças torneadas
(`turn`/`turnAlong`: cúpula, bacia da fonte, elmo, lança, tridente, postes) e elipsoides lisos para músculos e rosto;
só a rocha (`rock`) continua facetada, de propósito. Praça 4×4 com piso, canteiros, bancos e postes, placa dourada com a
faixa da nação; a cor da nação vai no escudo, na manta e na crina do cavalo, no penacho e no pano de Poseidon.
Os detalhes Ultra e Ultra+ só aumentam os segmentos (`lod`). Triângulos (padrão / ultra / cinematográfico):
comandante 5.798 / 13.220 / 27.260, cavaleiro 7.790 / 17.094 / 31.934, Poseidon 7.752 / 16.250 / 30.396. O cavaleiro e
Poseidon passam um pouco do orçamento de ~6 mil por serem uma de cada por nação (no máximo três no mapa por jogador).
A altura sólida
de cada uma (`BUILDING_SOLID_HEIGHT`) é a do pedestal; as três estão em `SPARSE_BUILDINGS`.

Testes: `shared/test/honor.test.ts`.
