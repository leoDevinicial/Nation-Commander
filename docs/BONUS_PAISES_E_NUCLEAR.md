# Bônus por país e choque nuclear global

Itens 12 e 14 do lote 2 de [`BALANCEAMENTO_E_PROGRESSAO.md`](BALANCEAMENTO_E_PROGRESSAO.md).

## Bônus único por país

Cada país jogável tem um bônus pequeno (`shared/sim/countryBonus.ts`). O bônus aparece no cartão do país na sala e
vale nas regras do servidor e no HUD (custos e tempos mostrados já com ele).

| País | Bônus | Efeito |
|---|---|---|
| Brasil | Guerra na selva | Tropas 25% mais rápidas na floresta; metade do atrito em território inimigo |
| Argentina | Celeiro do mundo | +25% de comida |
| Estados Unidos | Logística aérea | Aeronaves 30% mais baratas |
| México | Indústria de montagem | Veículo Blindado 20% mais barato |
| Alemanha | Engenharia blindada | Tanques com 15% mais vida |
| França | Força de intervenção | Forças Especiais e Infantaria Antitanque 20% mais baratas |
| Índia | Grande reserva humana | Recrutas 25% mais baratos |
| Japão | Eficiência industrial | Obras 15% mais rápidas |
| África do Sul | Minerais estratégicos | +30% de ferro |
| Austrália | Mineração em escala | +20% de pedra e ferro |
| Reino Unido | Forças especiais de elite | Forças Especiais com +20% de vida e 15% mais baratas |
| China | Produção em massa | Tropas produzidas 20% mais rápido |
| Itália | Engenharia civil | Obras 12% mais rápidas e +10% de pedra |
| Canadá | Recursos florestais | +25% de madeira |
| Arábia Saudita | Petróleo abundante | +30% de petróleo |
| Espanha | Infantaria de montanha | Infantaria 15% mais barata e +10% de vida |
| Egito | Muralha antiaérea | Antiaérea própria 20% mais eficaz |
| Rússia | Artilharia em massa | Artilharia e Lança-Foguetes 25% mais baratos |
| Turquia | Indústria de defesa | Antiaérea Móvel e Veículo Blindado 15% mais baratos |
| Coreia do Sul | Defesa antiaérea superior | Antiaérea própria 30% mais eficaz |
| Coreia do Norte | Exército de massa | Artilharia 20% e recrutas 15% mais baratos |
| Quirguistão | Minas do Tian Shan | +25% de carvão e +10% de ferro |
| Tajiquistão | Engenharia de montanha | Obras 10% mais rápidas e +10% de pedra |
| Líbia | Bacia de Sirte | +25% de petróleo |
| Brunei | Floresta e petróleo | +15% de petróleo e +15% de madeira |
| Bahrein | Metalurgia do Golfo | +20% de ferro (a fundição de alumínio de Alba) |
| Omã | Petróleo e cobre | +15% de petróleo e +15% de ferro (minas de cobre de Sohar) |
| Azerbaijão | Petróleo do Cáspio | +20% de petróleo e +10% de comida |
| Turcomenistão | Gás de Galkynysh | +20% de petróleo e +10% de pedra |
| Kuwait | Campo de Burgan | +25% de petróleo |
| Iêmen | Terraços das montanhas | +20% de comida e +10% de pedra |
| Síria | Planícies do Eufrates | +25% de comida |
| Iraque | Petróleo e Mesopotâmia | +20% de petróleo e +10% de comida |

## Ogiva nuclear

A pesquisa nacional **Armas nucleares** exige Mísseis balísticos e libera a ogiva nuclear no Silo de Mísseis:

| | Míssil convencional | Ogiva nuclear |
|---|---|---|
| Custo (já com o ×2,5 de `ECONOMY.missiles`) | 200 ferro, 150 petróleo, 150 suprimentos, US$ 6 mi | **3.000 ferro, 3.000 petróleo, 3.000 suprimentos** e US$ 50 mi (16/11, metade; 11/11: 6.000 de cada e US$ 100 mi; antes 1.650/1.200/1.650, e no começo 550/400/550 e US$ 40 mi) |
| Produção | 45 s | 180 s (era 90 s) |
| Pagamento | tudo ao começar | 15% ao começar (450 de cada); o resto sai do estoque a cada tick durante a montagem, que para ("aguardando recursos") quando falta |
| Dano / raio | 700 / 4 (pesado: 1150 / 5,5) | 10.000 / 20 (11/11; era 6.000 / 14) |
| Interceptação | normal | metade da chance |

O lançamento segue a mesma sequência do convencional: preparar, autorizar (manter pressionado) e lançar. A
detonação tem clarão branco, bola de fogo, várias ondas de choque e tremor forte.

## Choque econômico global

Todo lançamento nuclear (no momento em que o míssil sai) derruba a economia de **todas** as nações, inclusive a de
quem lançou e a dos países fora da partida (`NationalSimulation.nuclearShock`):

- crescimento: −6 p.p. por nível de choque;
- inflação-alvo: +4 p.p.;
- aprovação: −4;
- renda no teatro (coleta e logística) de todos os jogadores: −30%.

O nível decai em cerca de 90 dias, e lançamentos seguidos se somam (até 2×). Quem lança perde muita reputação com
todos os países (−25) e o atingido guarda uma memória pesada (−60). Todos os jogadores recebem o aviso no painel
de eventos. Os lançamentos ficam no estado salvo.

## Testes

- `shared/test/countryBonus.test.ts`: todo país com bônus, custos, aeronaves, floresta, coleta e produção.
- `shared/test/air.test.ts`: ogiva nuclear (pesquisa, produção, preparo e detonação) e o choque global
  (todos atingidos, decaimento e salvamento).

## Tsunami (11/11)

Pedido do usuário: ogiva nuclear que explode no mar levanta um tsunami (`shared/sim/tsunami.ts`).

- **Gatilho:** só a ogiva nuclear não interceptada cujo ponto de impacto é uma célula de água (`AirSystem.impact` chama
  `TsunamiSystem.detonate`).
- **Propagação:** a frente anda 4 células/s pela água a partir da explosão, até 40 células pelo caminho na água
  (Dijkstra em 8 direções). Contorna ilhas e continentes: o que está atrás de uma ilha fica mais longe e sofre menos.
  Da margem alcançada, a onda invade 3 células de terra (2 até o primeiro ajuste) e derruba a mata por onde passa
  (`tsunamiForest` → `clearForestCell`, como a estrada: vira planície e a floresta perde a madeira).
- **Dano** (11/11, mais destrutivo): cai com o quadrado da distância (`(1 − d/43)²`). Navios: 4.500 junto da explosão
  (afunda o porta-aviões com folga e a fragata até ~20 células; a 29 só avaria). Faixa da costa (construções e tropas
  em terra): 2.600. Atinge
  **todos**, de qualquer nação, inclusive quem lançou e os aliados; cada entidade só uma vez por onda. Submarino
  submerso não sofre (`canHit`), como na explosão.
- **Salvamento:** guarda só a origem, o início e quem já foi atingido; o campo de distâncias é recalculado do mapa.
- **Cliente:** evento `tsunami` (visto por todos). `render/TsunamiWave.ts`: parede de água facetada (perfil girado,
  corpo turquesa e crista branca), ~7 unidades de altura no começo, baixando até sumir; recortada por uma máscara com
  as células do próprio `tsunamiField`, então só aparece no mar alcançado e na faixa da costa. O cliente refaz o campo
  a partir do evento e derruba as árvores e os enfeites da faixa quando a frente passa (a mata do servidor cai na mesma
  conta; um jogador que recarrega a página no meio da partida volta a ver as árvores, sem efeito na regra). Sirene de
  alerta (`audio.tsunamiSiren`, lote 42), som gravado da onda som gravado da onda (`audio.tsunami`,
  lote 41 do catálogo), fala do assessor ("Alerta: tsunami a caminho!"), tremor, alerta no topo e linha no registro.
- **Testes:** `shared/test/tsunami.test.ts` (contorna a ilha, só a faixa da costa, todos os lados, salvamento) e
  `shared/test/air.test.ts` (a ogiva na água levanta a onda; em terra, não).
- Não verificado no navegador: o visual do anel (o som e a fala carregam e tocam).


### Países da Desert Update (1.8.47)

Doze países entraram junto com as músicas do mapa Deserto. O bônus vem da economia real de cada um (campo de
petróleo ou gás conhecido, mineração, agricultura de terraço ou de rio), sempre pequeno e só sobre extração ou obra;
nenhum mexe em tropas, para não associar país a força militar.
