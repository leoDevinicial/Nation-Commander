# Veículos da Grande Guerra (23/12)

Modelos por código, no mesmo kit dos veículos de hoje (`render/models/vehicleKit.ts`). Um veículo por tipo e por guerra, **igual
para todos os países**: só a cor da nação muda. Nunca insígnia, número ou símbolo. O jogo normal não muda.

O modelo segue o dono da tropa: em `unitModels.ts`, `EPOCH_VEHICLES[tipo][guerra]`; a chave ganha `~w1` ou `~w2`. Tipo sem
versão da época usa o de hoje.

## 1. Tanque de 1914: Renault FT-17 (`render/models/epochTank.ts`)
Feito pela imagem do responsável pelo projeto.
- Silhueta: tensora enorme na frente, motriz pequena atrás, casco estreito, torre cônica com moldura quadrada, canhão curto com o
  cilindro do recuo e cúpula em cogumelo.
- Escotilha do motorista e porta da torre fechadas, sem motorista à vista (28/12, pedido do responsável; antes, abertas). Viga lateral rebitada, trilho de cima com mola, nove rodinhas por lado.
- Sem a cauda de trincheira do carro real: não está na imagem de referência e saiu por decisão do responsável.
- Escala dos soldados (1 m ≈ 0,61, reduzida em 8%): cerca de 2 de comprimento e 1,3 de altura.
- Cor da nação: anel no teto da torre, faixa no capô e um painel na viga de cada lado.
- Pintura: areia com ondas verde-acinzentadas e um pouco de marrom. É um segundo desenho dentro de `withCamo`, ligado por
  `aCamo` ≥ 1,5; a estampa dos veículos de hoje continua a mesma.

### Esteira que circula (`render/models/trackLoop.ts`)
Nos tanques de hoje a saia esconde a esteira. Aqui ela fica à vista, então cada placa anda pela volta inteira e dobra nas rodas
(`UnitMotion.treads.loop`, uma malha instanciada por lado). As placas de baixo ficam paradas no chão enquanto o carro avança.

### Movimento, tiro e som
- Classe `light_tank`: quase sem suspensão, cabeceia e treme mais. A velocidade na partida é a mesma do tanque.
- Disparo `light_gun`: clarão e recuo menores; a granada chega no mesmo tempo da simulação (`SHOT_SPEED.apfsds`). Dano igual.
- Som `light_gun`: gravação do responsável (`epoca-renault-ft17`).
- Som andando `epoch_tracked` (24/12): motor e esteira gravados pelo responsável (`epoca-ft17-esteira`), só com o tanque em movimento. Sem a voz da tripulação no rádio.
- Pacotes de modernização não aparecem no modelo (rádio digital e mira térmica não cabem em 1917).

Orçamento: 6,4 mil triângulos no padrão, pouco acima da meta de 6 mil: a esteira inteira à vista custa 1,7 mil. Teste em
`src/test/tanqueEpoca.test.ts`.

## 2. Blindado de 1914: Delaunay-Belleville (`render/models/epochArmoredCar.ts`)
Feito pelas duas vistas (lateral e frente) do responsável pelo projeto.
- Silhueta: capô comprido entre para-lamas em arco, cabine alta com a rampa do para-brisa e costas redondas, torre em tambor,
  caçamba baixa atrás (com caixas e lona) e quatro rodas grandes de raios, vazadas de verdade.
- O letreiro "R.N.A.S" da referência **não entrou** (nada de letra ou insígnia): no lugar, uma faixa lisa com a cor da nação. Também
  no teto da torre (o que se lê na câmera do jogo) e atravessada no capô.
- Pintura: a mesma de 1917, com mais verde (`finish1917(l, green)`; a parte decimal do `aCamo` ≥ 2 baixa o corte no shader).
- Classe `armored_car`: chassi de automóvel, mola mole, rola na curva; só o eixo da frente esterça.
- Arma: metralhadora pesada com camisa de água, em rajada. As três rajadas, o dano e a velocidade do blindado são os mesmos.
- Som `belleville_mg`: rajada gravada pelo responsável, ~0,6 s como a da simulação. Motor da época (`epoch_wheeled`).
- A metralhadora dos aviões tem som próprio desde 24/12 (`biplane_mg`, 14 tiros em ~1 s; traçantes no mesmo ritmo, `AIR_MG` na `AirLayer`).
- Teste em `src/test/blindadoEpoca.test.ts` (limite de 6,5 mil triângulos).

Paleta, rebites e pintura comuns aos veículos de 1914 em `render/models/epochVehicleKit.ts`: o próximo veículo parte dali.

## 3. Antiaérea de 1914: Krupp-Daimler (`render/models/epochAaTruck.ts`)
Feita pela imagem do responsável pelo projeto: canhão de 77 mm sobre caminhão.
- Silhueta: cano comprido apontado para o céu sobre a coluna, plataforma baixa de tábuas, capô com radiador e faróis de latão,
  cabine aberta com volante, estante de cartuchos dos dois lados e baús de munição atrás.
- Pintura lisa cinza-esverdeada, como na referência (sem as manchas do tanque e do blindado). Sem motorista nem guarnição, também
  como na referência.
- Cor da nação: tampa dos baús, faixa no capô, borda da plataforma e anel na coluna. O emblema do radiador não entrou.
- Pontaria: em repouso o cano aponta para o céu; com alvo no chão, abaixa (`guns[].level`, só visual).
- Classe `aa_truck`: caminhão comprido que vira devagar e rola; só a frente esterça. Motor gravado da época (`epoch_wheeled`).
- Disparo `aa_shell`: uma granada por tiro, na velocidade da antiaérea (`SHOT_SPEED.flak`). Som `krupp_m1914`, gravação do responsável.
- Regras iguais às da Antiaérea Móvel. Contra aeronaves a derrubada é por chance na área: a simulação não solta tiro visível.
- Teste em `src/test/antiaereaEpoca.test.ts` (limite de 6,5 mil triângulos).

## 4. Obuseiro de 1914: BL de 9,2 polegadas (`render/models/epochSiegeGun.ts`)
Feito pela imagem do responsável pelo projeto. Entra no lugar do Obuseiro Rebocado na Grande Guerra, com as mesmas regras.
- Silhueta: tubo curto e grosso entre duas chapas altas em triângulo, volante de cada lado, freio de recuo por baixo e recuperador por
  cima, mesa de giro parafusada e a plataforma de vigas em I no chão. O número e a marca pintados da referência **não entraram**.
- Marcha: a peça real viajava desmontada. No jogo ela anda erguida em duas rodas de aço com um cambão (`lift`, `wheels.aside`,
  `trails[].stow` no `TowedGun`); ao montar, a plataforma desce, o cambão recolhe e as rodas ficam deitadas ao lado.
- Coice próprio e pequeno (`jolt`): a plataforma pesa toneladas; quem recua é o tubo.
- Caminhão: o Daimler da antiaérea com carroceria de tábuas e lona (`daimlerLorry` em `epochAaTruck.ts`, frente comum em
  `frontAndBed`). É escolha nossa: a referência não mostra o trator.
- Cor da nação: cinta no tubo, capa dos munhões, vigas da plataforma, lona e capô.
- Guarnição de três com a farda do país. Som: gravação enviada pelo responsável em 24/12 (`siege_howitzer`).
- Teste em `src/test/obuseiroEpoca.test.ts` (peça e caminhão, até 6 mil triângulos cada).

## 5. Caça de 1914: Sopwith Snipe (`render/models/epochAircraft.ts`)
Pela imagem de referência do responsável, **sem as escarapelas** (nem nas asas nem na fuselagem). Igual para todos os países.
- **Da imagem:** biplano de tela cáqui com a ponta da asa cortada em ângulo, nervuras discretas, dois montantes de madeira por
  lado e os do centro, estaiaria cruzada de arame, capô anelar de metal, motor à mostra, hélice de duas pás com a ponta clara,
  duas metralhadoras sobre o nariz, para-brisa, aro de couro na cabine, fuselagem facetada verde-oliva, patim da cauda, trem em
  "V" com eixo e rodas de disco fechado.
- **Trocado pela cor da nação:** o leme (era azul, branco e vermelho) e a faixa branca da fuselagem.
- **Acrescentado:** as pontas da asa de cima na cor da nação (na câmera do jogo só se vê o avião de cima) e o piloto, de
  capacete de couro e sem rosto. Por cima a tela é mais fechada, por baixo mais clara.
- **Peças que se mexem:** hélice com os cilindros (motor rotativo: gira junto) e um disco quase transparente, quatro ailerons,
  profundor e leme. O trem é fixo. A estaiaria é a peça `wire`, desenhada só de perto (`nearOnly`).
- **No chão** ele descansa no patim, de nariz para cima (`AirAnchors.tail`): na corrida a cauda sobe primeiro; no pouso toca nas
  rodas e a cauda desce depois. Na cabeceira a esquadrilha espera em fila.
- **No voo** (`AirLayer`, `Plane.vintage`; perfil `biplane` em `FLIGHT_PROFILE`): sem brilho de jato, chama, vapor, luzes nem
  *flares*. Ataque com as metralhadoras e uma bomba leve por avião no lugar do míssil; no combate aéreo, só metralhadora.
- **Som:** duas gravações enviadas pelo responsável, a decolagem (`biplane_takeoff`, ao sair da pista) e o motor em cruzeiro
  (`biplane`, ao passar perto da câmera). A metralhadora também é gravada (`biplane_mg`).
- **Regras iguais às do caça do jogo normal** (velocidade, alcance, dano). Só entra para dono na Primeira Guerra
  (`AirLayer.vintage`). Teste em `src/test/aviaoEpoca.test.ts`.

## 6. Bombardeiro de 1914: Handley Page V/1500 (`buildHandleyPage`, no mesmo `epochAircraft.ts`)
Pela imagem de referência do responsável, também **sem as escarapelas**. Igual para todos os países.
- **Da imagem:** fuselagem em caixa de quina chanfrada com a proa à frente das asas, porta e janelas, duas metralhadoras no
  posto do nariz e uma na abertura de baixo, para-brisa, mira e farol sob a proa; duas naceles entre as asas, cada uma com dois
  motores (duas pás de madeira na frente, quatro escuras atrás) e os cilindros à mostra; montantes largos em pares, estaiaria,
  cauda dupla com quatro derivas de topo em ponta e dois carrinhos de quatro rodas ligados por uma travessa.
- **Trocado pela cor da nação:** os quatro lemes (eram listrados). **Acrescentado:** as pontas da asa de cima na cor da nação,
  a tripulação sem rosto (dois pilotos e o atirador do nariz) e o posto de tiro do dorso.
- **Peças que se mexem:** quatro hélices (as de trás ao contrário), quatro ailerons, profundores e quatro lemes. Trem fixo;
  parado fica nivelado nos carrinhos, o patim não encosta (`AirAnchors.tail` ausente).
- **Tamanho:** em voo tem mais que o dobro da envergadura do caça; no pátio e na cabeceira encolhe para a vaga (`HANDLEY_PAD`) e
  cresce na corrida (`Plane.vintage.pad`), como os outros pesados já encolhiam no pátio.
- **No voo:** perfil `giant` em `FLIGHT_PROFILE` (curva aberta, pouca inclinação). O tapete de bombas é o do bombardeiro normal, com
  bombas de aleta (`dropBombs` recebe o dono). Sem jato, luzes nem trilha de condensação.
- **Som:** duas gravações enviadas pelo responsável, a decolagem (`epoch_bomber_takeoff`) e os motores em cruzeiro
  (`epoch_bomber`, ao passar perto da câmera).
- **Regras iguais às do bombardeiro do jogo normal.** ~6.550 triângulos, um pouco acima do teto comum, porque são quatro motores.

## 7. Encouraçado de 1914: Minas Geraes (`render/models/epochBattleship.ts`)
Pelas três imagens de referência do responsável, **sem a bandeira hasteada** (os paus de proa e de popa vão nus). Tropa nova
(`UNITS.battleship`), só na Grande Guerra (`UnitDef.epochOnly`): fora do modo não aparece no Porto nem no Sandbox, e o servidor recusa
(`ProduceContext.epoch`, `sandbox_spawn`). Igual para todos os países.
- **Da imagem 1:** casco comprido de proa quase reta com duas âncoras por bordo, faixa escura na linha d'água, vigias e canhões em
  casamata no costado; convés de madeira; quatro torres duplas sobrepostas (duas na proa, duas na popa); passadiço redondo em andares;
  mastro tripé com duas gáveas; duas chaminés altas de topo preto; baleeiras nos turcos, pau de carga, mastro grande e a antena.
- **Das fotos 2 e 3:** as duas torres de bordo a meia-nau (na imagem 1 não se veem), as asas largas do passadiço e a fumaça preta.
- **Cor da nação:** teto das torres, faixa das chaminés e um filete no costado. Sem letras nem símbolos.
- **Simplificado:** menos cabos e canhões secundários que o real, torres um pouco maiores e mastros mais grossos, para ler de longe.
- **Torres:** `UnitModel.battery` (`MainBattery`): as seis usam a mesma geometria, giram cada uma no seu setor (nunca atravessam a
  superestrutura), erguem os canos e recuam. Só atiram as que alcançam o alvo (`UnitVisual.batteriesOn`): cinco pelo través, uma após a
  outra. O dano da simulação é um só por salva; a quantidade de granadas é visual.
- **Efeitos:** granada `big_shell` (mesmo arco e tempo do obus), fumaça de carvão (`UnitModel.funnels`, `Effects.funnelSmoke`), mais
  forte andando; movimento pesado (`SHIP_PROFILES.capital`).
- **Som:** duas gravações enviadas pelo responsável: o tiro (`battleship_gun`, os quatro disparos do arquivo viram quatro variações,
  uma a cada duas torres da salva; mais forte que a fragata, abaixo do obuseiro) e as máquinas (motor `battleship`, em laço, só andando).
- **Regras (valores provisórios):** 2.400 de vida, dano 200, alcance 21, um tiro a cada 5 s, velocidade 3,2 (o mais lento), 10
  tripulantes, pesquisa Guerra Naval, tecla K. Atinge navios e construções na costa; não atinge submarino, avião nem tropa em terra. A
  IA faz um só, depois das escoltas, quando o alvo fica além-mar e há recursos.
- ~7.450 triângulos com as seis torres, acima do teto comum: é o maior modelo do modo e sai pouco.
- **Corrigido no caminho (vale para o jogo todo):** no Sandbox os navios nasciam em terra, agora na água; e a popa dos cascos tinha um
  triângulo aberto sob o convés (`shipHull`).
- Testes em `src/test/encouracadoEpoca.test.ts` e `shared/test/battleship.test.ts`.

## 8. Arsenal de 1914 na partida (23/12)
A Grande Guerra continua travada na era 1 (`Simulation.maxEra`), mas o que existe em 1914 não depende mais das eras do jogo
normal: a tabela única é `shared/sim/epochArsenal.ts`, lida pelos auxiliares de `eras.ts` com `epoch` (`unitEra`, `buildingEra`,
`aircraftEra`, `researchEra`; `NEVER` = não existe na partida). Servidor, IA e painéis usam a mesma tabela.

- **Tropas:** infantaria, franco atirador, antitanque, engenheiro, espião, explorador, FT-17, blindado, antiaérea, obuseiro,
  encouraçado, submarino, contratorpedeiro, desembarque, cargueiro e pesqueiro. O que tinha pesquisa militar continua
  pedindo a pesquisa.
- **Aviões:** caça e bombardeiro (base no nível 2). A Aviação militar não espera a comunicação digital e já basta para atacar.
- **Prédios abertos desde o começo:** Centro de Pesquisa, Base Aérea, residencial, mercado, refinaria, siderúrgica, hospital e
  universidade, entre os outros que esperavam a era.
- **Não existe no modo (servidor recusa, painel esconde):** Tanque Moderno, artilharia autopropulsada, lança-foguetes, forças
  especiais, submarino lançador, porta-aviões, cargueiro aéreo, C-5, drone, mísseis, nuclear, 5G, espaço,
  energia solar, eólica e hidrelétrica, bateria antiaérea fixa e obstáculo antitanque. As pesquisas dessas coisas também somem, e
  uma melhoria nunca cobra uma pesquisa que não existe (`UpgradeWorld.epoch`).
- **Textos de 1914:** `src/ui/epoch/arsenal.ts`.
- **IA:** usa tanque, antitanque, engenheiro, blindado e obuseiro; guarda conhecimento para a aviação depois de quatro pesquisas
  de base (`AI_1914_BASE_TECHS`) e, desde o R.E.8, faz primeiro o avião de reconhecimento. Medição: `EPOCH=1 ARSENAL_LOG=1 npx tsx
  scripts/sim-economia.ts 1 25 hard`. Nas partidas 1×1 medidas (17 a 25 min) ela pesquisou a aviação, mas a partida acabou antes do
  primeiro avião; o uso dos aviões está provado só em teste (`shared/test/epochArsenal.test.ts`).
- **Provisório:** custos e ritmo ainda são os do jogo normal. Base Aérea e Centro de Pesquisa ainda têm a cara moderna.

## 9. Submarino U-35 (23/12)
`u35()` em `src/game/render/models/epochSubmarine.ts`, na vaga `submarine` (`EPOCH_VEHICLES`, chave `submarine~w1`), igual para todos
os países; ~3,8 mil triângulos.
- **Referência:** a Wikimedia recusou o download das fotos (429), então **nenhuma foto foi aberta**. Dados em texto: casco duplo, 4 tubos de
  50 cm (2 na proa, 2 na popa), canhão de 8,8 cm em 1915 trocado por um de 10,5 cm em 1916–17. Forma da torre, posição dos
  periscópios, mastros deitados e cabos vêm do conhecimento geral do tipo; conferir quando houver imagem.
- **Cor da nação:** lona da ponte e uma faixa no convés (invenção do jogo). Sem número nem símbolo.
- **Movimento:** viaja na superfície e só mergulha com alvo na mira ou por 5 s depois do torpedo (`ShipFloat.cruises`/`alarm`,
  `SUB_ALARM`). O submarino do jogo normal continua mergulhando para andar. Só visual: a regra é a mesma nas duas cotas.
- **Regra:** a mesma do Submarino de Ataque (só torpedo, só contra navios, só outro submarino o atinge), mais
  as cargas de profundidade do Wickes (seção 10). O canhão de convés não atira. A pesquisa Submarinos entrou em 1914 e a IA usa a mesma regra do jogo normal.
- **Som** (24/12, gravações do responsável): o torpedo acertando (`u35_hit`; o lançamento é o do jogo) e o motor em laço, só
  andando (`uboat`; do arquivo entra só o trecho em marcha, 16,8–26,6 s). Teste em `src/test/u35Epoca.test.ts`.

## 10. Contratorpedeiro Wickes (23/12)
`wickes()` em `src/game/render/models/epochDestroyer.ts`, na vaga `frigate` (chave `frigate~w1`), igual para todos os países; ~5,8 mil
triângulos. Na tela o nome é **Contratorpedeiro** (`unitName` em `src/ui/epoch/arsenal.ts`: use-o, nunca `UNITS[u].label`, na interface).
- **Referência:** a Wikimedia recusou os downloads (429): **nenhuma foto foi aberta**. Confirmado em texto: convés corrido, quatro
  chaminés, quatro canhões de 4 polegadas, 12 tubos de torpedo, 314 pés por 31. Posição dos canhões, tubos, holofote, lançador em Y e
  trilhos das cargas vêm do conhecimento geral da classe; conferir quando houver imagem.
- **Cor da nação:** faixa das chaminés, lona do passadiço, teto dos escudos e filete do costado. Sem número nem símbolo.
- **Canhões:** os quatro em `battery` (o mesmo sistema do encouraçado, um cano cada); pelo través atiram três. Fumaça rala (`oilFired`).
- **Cargas de profundidade (regra nova, só na Grande Guerra):** `canHit(..., epoch)` deixa a fragata atingir submarino e
  `DEPTH_CHARGE` (`shared/sim/ballistics.ts`) dá 130 de dano a cada 3,5 s, alcance 4, explosão 2 s depois. O navio persegue, chega perto e
  dá o bordo (o lançador joga para os lados). Evento `shot` com `depth`; desenho em `render/water/DepthCharges.ts`. O encouraçado, as
  torres e a fragata de hoje seguem sem atingir submarino. A IA responde a submarino inimigo com até 2 contratorpedeiros.
- **Só visual:** os tubos de torpedo.
- **Som** (24/12, gravações do responsável): máquinas em laço (`destroyer`, só andando) e o disparo do lançador de cargas
  (`depth_launcher`); a explosão submersa no alvo e o canhão são os que o jogo já tinha.
- Testes: `shared/test/destroyerEpoch.test.ts` e `src/test/wickesEpoca.test.ts`.

## 11. Zepelim (23/12)
Referência: só a pintura mandada pelo responsável (dirigível cinza-arroxeado sobre Londres em 1915). Modelo em
`render/models/epochAirship.ts`, voo e queda em `render/Airships.ts`, regras em `shared/sim/air.ts` (`ZEPPELIN`).
- **Da pintura:** casco em gomos, capacete de metal no nariz, cauda escura em cruz, gôndola de comando pendurada na frente
  com o motor atrás dela, gôndola de motor na popa, hélices grandes e cabos. **Inventado:** a faixa e os lemes na cor da
  nação, a plataforma de metralhadora no dorso, os porta-bombas e o passadiço de corda. Sem símbolo nem letra.
- **Tamanho:** 9,2 de comprimento (Minas Geraes 7,2; V/1500 3,0; Snipe 1,6), cerca de 3,6 mil triângulos.
- **Regras:** sai do **Hangar de Zepelins** (Grande Projeto, um por nação; a Base Aérea não o constrói mais), até 2 por nação,
  sempre sozinho. Hangar destruído: os guardados se perdem; o que voa volta e, sem onde pousar, também. Com zepelins, o hangar não pode ser demolido. Bombardeio: 4 passagens de 6 s sobre o alvo; se o prédio
  cai, passa ao inimigo mais perto em 9 unidades. Patrulha: 45 s sobre o ponto, revelando o mapa em todo o caminho (visão 16).
  Casco de 5 acertos: a antiaérea atira a cada 2 s (evento `flak`) e os caças prontos do inimigo em guerra decolam sozinhos
  (`scramble`, missão `intercept`, que o cliente nunca pode pedir). O casco volta inteiro na manutenção. No jogo normal não existe.
- **Diplomacia:** o bombardeio inteiro conta como um ataque só (`air_strike.repeat` nas demais passagens).
- **No mapa:** um espera dentro do galpão, outro no mastro (`HANGAR_MOORS`, vaga fixa de cada um). O do galpão sai reto pela boca e só
  sobe depois de a cauda passar (`Ship.lane`); na volta desce na frente e entra de ré. Voa a 14,5 (aviões a 10) e vira devagar. Fica
  translúcido quando tapa a seleção ou o cursor (`Airships.setFocus`); nunca recebe clique, então o clique vai no que está
  embaixo. Sombra macia comprida no chão. Cada acerto deixa um rombo com fumaça.
- **Queda:** o fogo corre pelo tecido (`airshipMaterial`, `uBurn`), sobra o esqueleto, que bate no chão e fica fumegando.
- **Som** (gravações do responsável): motores em voo em laço, casa de máquinas quando a câmera chega perto e uma passagem que
  anuncia o inimigo ao ser avistado. Amarrado ou caindo, os motores calam. O tiro contra ele é o do Krupp-Daimler.
- **Só na Primeira (26/12, pedido do responsável):** o zepelim é o projeto de 1914 e o V-2, o de 1939. Na virada (`Simulation.retireAirships`, durante o filme) os
  zepelins saem de serviço, voando ou não: metade do custo volta (`ZEPPELIN.retireRefund`; o que ainda estava em construção volta inteiro) e o piloto volta à
  reserva. O hangar pronto fica de pé, vazio e sem gente, e pode ser demolido; a obra pela metade é cancelada com tudo de volta. Em 1939 o hangar
  some do menu e a Base de Foguetes V-2 entra no lugar.
- IA: ergue o hangar depois da base aérea, com folga de material, e mantém um zepelim. Testes: `shared/test/zeppelin.test.ts` e `src/test/zepelimEpoca.test.ts`.

## 12. Reconhecimento R.E.8 (23/12)
`buildRe8` em `epochAircraft.ts` (`airframe('re8')`), pelas imagens do responsável, sem escarapelas nem números: asa de cima
bem mais comprida que a de baixo, motor em V à mostra com a tomada de ar em cima, dois escapamentos altos à frente da asa,
hélice de quatro pás, cauda que sobe, dois lugares (o observador olha para trás, no aro com a metralhadora).
- **Escala** do Snipe (1,37× a envergadura dele); cerca de 6,6 mil triângulos de perto. No pátio, 10% menor para caber na vaga
  (`RE8_PAD`). Cor da nação: leme, faixa da fuselagem e pontas da asa de cima.
- **Na partida:** ocupa a vaga `recon`, com as regras do reconhecimento do jogo normal (revela a área por 40 s e registra os
  edifícios vistos). Voo próprio (`spotter`: curva larga e calma). Não larga bombas. A IA de 1914 volta a fazer um antes dos caças.
- **Som** (gravação do responsável): a passagem, na saída e quando ele passa perto da câmera.
- **Inventado ou deduzido** (as fotos não mostram): interior das cabines, traseira do aro, tom exato da tela.
- Teste: `src/test/aviaoEpoca.test.ts`.

## 13. Navios de serviço (23/12)
Os três em `src/game/render/models/epochMerchant.ts`, iguais para todos os países, com as regras, o custo e a força dos navios de hoje.
Aqui as fotos **foram abertas** antes do modelo; as do Australian War Memorial (AWM) estão marcadas lá como domínio público. Nenhuma está no repositório.

**Cargueiro a vapor** (`riverClyde`, vaga `cargo_ship`): **SS River Clyde**, 1905, ~344 por 50 pés.
- Fotos: [lado, G00955](https://www.awm.gov.au/collection/C57200); [três quartos, G00265](https://www.awm.gov.au/collection/C1003242);
  [proa, G00957](https://www.awm.gov.au/collection/C57202); [proa de perto, C03213](https://www.awm.gov.au/collection/C03213);
  [meia-nau, G00953](https://www.awm.gov.au/collection/C57198); [ao longe, H10290](https://www.awm.gov.au/collection/C318266).
- Das fotos: três ilhas, proa reta, faixa branca no castelo, passadiço claro à frente da chaminé alta, mastros de topo em T, pau de carga içado.
- Deduzido: cores (fotos em preto e branco), porões, guinchos, casinha da popa. Fora: sacos de areia, portas abertas no costado e a pintura do
  desembarque de 1915. A boca é um pouco mais larga que a real.

**Pesqueiro a vapor** (`castleTrawler`, vaga `fishing_boat`): traineira **tipo Castle**, 1914, medidas do
[ST Koraaga](https://en.wikipedia.org/wiki/ST_Koraaga) (34,9 por 6,6 m).
- Fotos: [Millimumul, lado, 303619](https://www.awm.gov.au/collection/C249891) e [Bar-Ea-Mul, de cima, 302975](https://www.awm.gov.au/collection/C241944).
  As duas são catalogadas como Segunda Guerra e não achei a ficha que confirme a classe desses dois barcos: servem de forma do tipo.
- Das fotos: tosamento, proa alta, popa em balanço, chaminé inclinada, ventiladores, timoneira estreita, mezena com retranca.
- Do conhecimento geral: arcos de arrasto, portas da rede e a rede na borda; cores.

**Lanchão de Desembarque** (`xLighter`, vaga `transport_ship`): **X-Lighter**, 1915, 105,5 por 21 pés.
- [Planta original dos X.1 a X.200](https://www.xlighter.org/x127/plans.html) (perfil, vista de cima e corte) e as fotos da
  [galeria](https://www.xlighter.org/gallery/index.html) (X10, X39, X67, X99/X100), mais
  [a de lado com a prancha armada](https://commons.wikimedia.org/wiki/File:Britischer_X-Typ_Leichter_WK_1.jpg).
- Da planta: proa em colher, dois verdugos, braçola estreita, casa de máquinas à ré com o cano, posto de governo com chapas, mastro, lanças e prancha.
- Do jogo: o toldo na cor da nação (na foto a lona é clara) e a prancha sempre armada. Leva veículos porque a regra do jogo leva.

- **Cor da nação:** faixa da chaminé, lona do passadiço, toldo e filete. Sem nome, número, bandeira nem símbolo.
- **Fumaça:** carvão no cargueiro e no pesqueiro; rala no lanchão (motor a óleo). O casco na água usa `waterline` (a prancha não conta).
- **Som:** o motor naval do jogo; sem gravação própria. Teste em `src/test/naviosServicoEpoca.test.ts`.

## 14. Melhorias de 1914 (23/12)
Os pacotes de melhoria das tropas eram os de hoje e as pesquisas deles estavam bloqueadas no modo: os botões apareciam e nenhuma tropa podia
melhorar. Agora cada pacote tem nome, texto e pesquisa da época. **Efeito, preço e tempo são os do jogo normal.**

| Jogo normal | Grande Guerra | Pesquisa | Sigla |
|---|---|---|---|
| Colete balístico (infantaria) | Couraça de trincheira | Aços de proteção | CT |
| Blindagem composta | Chapas de aço reforçadas | Aços de proteção | CR |
| Munição guiada | Munição de núcleo de aço | Munição de núcleo de aço | NA |
| Rádio digital | Telégrafo sem fio | Telegrafia sem fio | TS |
| Óptica térmica | Telêmetro óptico | Telemetria óptica | TO |
| Motor eficiente | Motor reforçado | Motores reforçados | MR |

- **Dados** em `shared/sim/epochArsenal.ts`: `TECH_LABEL_1914`, `TECH_PREREQS_1914`, `MOD_TEXT_1914`, `MAX_LEVEL_1914`. Na tela, use sempre
  `techLabel(id, epoch)` e `modText(id, epoch)`, nunca o nome cru. Descrições das pesquisas e especializações dos prédios em `src/ui/epoch/arsenal.ts`.
- **Prédios:** sobem até o nível 6 no modo (antes o painel pedia um avanço de era que não existe). A torre volta a exigir pesquisa no nível 4
  (Munição de núcleo de aço), como no jogo normal. O bônus de ataque aéreo de precisão da munição guiada não vale em 1914.
- **Peças visíveis** (`render/models/epochEquipment.ts`): tanque, blindado e caminhão antiaéreo ganham chapas rebitadas, caixa do telégrafo com
  mastro, telêmetro, escapamento e caixa de munição. Mastro sem travessa: de longe viraria uma cruz. Infantaria, obuseiro, metralhadora e
  navios melhoram sem peça no modelo.
- **Testes:** `shared/test/epochArsenal.test.ts` e `src/test/melhoriasEpoca.test.ts`.

Base histórica (lida nos resumos da busca, sem abrir as páginas; vale revisar antes de publicar):
- Couraça de trincheira, de 1916, para sentinelas e metralhadores: [The Armory Life](https://www.thearmorylife.com/wwi-body-armor/), [Forgotten Weapons](https://forgottenweapons.com/wwi-german-trench-armor-at-ria).
- Bala de núcleo de aço e as chapas especiais dos tanques em 1917: [K bullet](https://en.wikipedia.org/wiki/K_bullet), [Warfare History Network](https://warfarehistorynetwork.com/germany-vs-the-tank-developing-the-worlds-first-antitank-tactics/).
- Telégrafo de centelha nas trincheiras, 1915: [Marconi Heritage](https://marconiheritage.org/ww1-land.html).
- Telêmetro Barr & Stroud: [Science Museum](https://collection.sciencemuseumgroup.org.uk/objects/co4522/barr-and-stroud-range-finder), [US Naval Institute](https://www.usni.org/magazines/naval-history/2024/february/barr-and-stroud-rangefinder).
- Motor Ricardo do Mark V, 1917–1918: [Harry Ricardo](https://en.wikipedia.org/wiki/Harry_Ricardo), [Tank Museum](https://tankmuseum.org/mark-v/).

Liberdades do jogo: a partida começa em 1914 e as peças são de 1915 a 1918; os valores são de equilíbrio; e o lugar das peças em cada veículo é
invenção (não há registro destes modelos com o conjunto inteiro).

### Fumaça de escapamento (24/12)

Tanque, blindado, antiaérea e caminhão do obuseiro soltam fumaça pelo escapamento (`exhaust` do modelo,
`UnitVisual.fumes`, `Effects.exhaust`): fio ralo em marcha, baforada escura na arrancada e quando o motor faz força
(`VehicleMotion.effort`). O blindado não tem cano modelado porque as fotos não mostram; a saída fica sob a traseira.

## 15. Tanque de 1939: T26 Pershing (`render/models/epochPershing.ts`, 25/12)
Primeiro veículo da Segunda Guerra, pelas três fotos do responsável. Um só para todos os países, chave `tank~w2`. Aparece com país de
`W2-` ou tropa de era 2; a sala ainda só abre em 1914.
- Silhueta: canhão comprido com freio de boca bojudo, mantelete largo e redondo, torre fundida com nuca atrás, para-lamas arredondados
  na frente, aba lateral recortada, seis rodas e cinco roletes por lado.
- Das fotos vieram também a metralhadora do casco, a do teto, os elos de reserva na torre, as caixas sobre os para-lamas e o calombo
  entre os motoristas. Estrelas, números e letreiros **não entraram**. O comandante na cúpula segue sem rosto.
- Verde-oliva liso; o tom da era não muda a cor (`UnitVisual.tone`). Mesma escala do tanque do jogo (1 m ≈ 0,40).
- Cor da nação: teto e lados da nuca, abas laterais e faixa no convés do motor.
- Esteira que circula inteira, como a do FT-17. Movimento da classe `tank`; dano, vida e velocidade iguais aos do tanque.
- Sons gravados pelo responsável: tiro (`pershing_gun`), esteira andando (`pershing`), motor acelerando ao sair do lugar
  (`pershing_go`) e marcha lenta por 10 s depois de parar (`pershing_idle`).
- Os pacotes de melhoria ainda não mostram peças (as de 1914 ficariam fora do lugar).
- Até 6,9 mil triângulos no padrão; teste em `src/test/pershingEpoca.test.ts`.

## 16. Bombardeiro de 1939: B-17 Flying Fortress (`render/models/epochFortress.ts`, 25/12)
Pela foto e pelo desenho técnico enviados pelo responsável (versão G, com a torre sob o nariz). Um só para todos os países
(`airframe('b17')`), nos países em 1939 ou de era 2 (`AirLayer.bomberKind`). A sala ainda só abre em 1914.
- As medidas saem do desenho, em metros a partir do nariz (`X`, `M`): 31,6 m de envergadura por 22,7 m.
- Das referências: nariz envidraçado, faixa fosca à frente da cabine, torres do dorso, do queixo e da barriga, metralhadoras da
  cintura e da cauda, deriva com a crista comprida e topo redondo, quatro motores radiais, borracha preta no bordo de ataque.
- Alumínio nu, com chapas de tons próximos. Estrelas, letras, números e o desenho do nariz **não entraram**.
- Cor da nação: leme, cinta na fuselagem e uma faixa em cada asa (por cima e por baixo).
- Peças que se mexem: hélices, flapes, ailerons, profundores, leme, trem e bequilha que recolhem e portas de bombas.
- No voo: perfil `fortress`; uma trilha branca por motor (os de 1914 não deixam trilha), sem jato nem luzes. Na pista encolhe
  para a vaga (`B17_PAD`). Bombas de aleta, como em 1914.
- A dobradiça das asas leva cinza fosco (`JOINT`): no metal polido o corte pegava luz e desenhava um tracejado.
- Som: a gravação é uma passagem inteira. O fim dela é o sobrevoo (`b17`) e o começo, a decolagem (`b17_takeoff`).
- Regras iguais às do bombardeiro do jogo normal. ~5,3 mil triângulos; teste em `src/test/aviaoEpoca.test.ts`.

## 17. Destruição e explosões das duas guerras (25/12)
- **Carcaça** (`UnitVisual.slump`): o estouro levanta o veículo um palmo, a suspensão balança e cede de um lado, a torre sai do eixo, o cano
  pende e a pintura queima (`charredMaterial`, com as opções de um material que já existe, para não compilar nada na hora). Não tomba mais.
- **Explosões** (`vfx/explosions.ts`): `shell` e `shell_big` são colunas altas de terra escura com pouco fogo, usadas por bombas e granadas
  (`Effects.epoch`); `wreck` é o estouro do veículo, com fumaça preta de óleo e o fogo que fica.
- Só no modo e só visual; navios e prédios seguem como estavam.

## 18. Blindado, obuseiro e submarino de 1939 (25/12)
Pelas fotos e pelo desenho enviados pelo responsável. Um só de cada para todos os países, chaves `apc~w2`, `towed_artillery~w2` e
`submarine~w2`; a sala ainda só abre em 1914. Círculos, números e letreiros das referências **não entraram**. Regras iguais às do jogo.
Testes em `src/test/veiculos39Epoca.test.ts`. Tintas lisas e a roda de campanha comum em `render/models/epochKit39.ts`.
- **Humber** (`epochHumber.ts`): quatro rodas grandes de garras grossas, casco em cunha com a caixa do motorista, torre larga e baixa com
  cano fino e quebra-chamas em funil, venezianas do motor em degraus atrás, para-lamas em ângulo e caixotes entre as rodas. Movimento
  próprio (`combat_car`). Cor da nação na tampa do motor, nos caixotes e na torre.
- **10,5 cm leFH 18M** (`epochFieldHowitzer.ts`): freio de boca de duas janelas, recuperador por cima e calha por baixo do cano, escudo alto
  com corcova e abas, rodas de doze raios de madeira. Viaja e atira sobre as próprias rodas: na marcha vai de cano para trás; montado, as
  pernas abrem e as pás cravam. O cano gira 28° para cada lado; além disso a guarnição gira a carreta inteira (`TowedGun.shift`),
  porque a regra deixa a peça atirar em volta. Puxado por um caminhão de três toneladas de capô e lona (`fieldTruck`), movimento `field_truck`.
- **U-boat Tipo XXI** (`epochSubmarineXXI.ts`): casco em malha de seções próprias (`loft`), costado inclinado, proa cheia, popa em ponta, torre
  fechada de frente em pé e costas em curva, sem canhão nem cabos. Viaja na superfície e mergulha para atacar, como o U-35.
- **Sons** (seção 29): `humber_gun` e `lefh_gun`, motores `lorry39` e `uboat39`; o torpedo segue o do U-35.

## 19. Caça e reconhecimento de 1939: Zero e P-38 (`render/models/epochWarbirds.ts`, 25/12)
Pelas fotos enviadas pelo responsável (uma das do P-38 chegou toda preta; valeram as de lado e de cima). Um de cada para todos os países, nos
países em 1939 ou de era 2 (`AirLayer.fighterKind`, `reconKind`); a sala ainda só abre em 1914. Regras iguais às do jogo. Os dois na mesma
escala (1 m = 0,25), então o P-38 fica maior que o Zero na medida real. Círculos, estrelas, números e letreiros **não entraram**.
- **Mitsubishi A6M Zero** (`airframe('zero')`): verde bem escuro com a barriga cinza, capô preto redondo, cone de metal, asa baixa de ponta
  redonda, faixa amarela no bordo de ataque (pintura de serviço), cabine comprida envidraçada e mastro inclinado. O trem recolhe para dentro.
  Cor da nação: leme, cinta na fuselagem e faixa nas asas. Voo `warbird`.
- **Lockheed P-38 Lightning** (`airframe('p38')`): gôndola no meio, duas vigas com motor, turbocompressor e radiadores, derivas ovais, hélices em
  sentidos contrários e trem triciclo que recolhe para trás. Como é o avião de reconhecimento, o nariz leva janelas de câmera no lugar das armas,
  como nas versões de foto do avião real. Cor da nação: cones das hélices, pontas das derivas, cintas e faixa nas asas. Voo `lightning`.
- Os números de cada avião a hélice (raio do disco, tamanho na pista, distância na fila) ficam numa tabela só, `PROPELLED`, no `AirLayer`.
- Textos em 1939: "Caça" (não "Caça biplano") e a Aviação Militar fala em asa única.
- **Sons** (seção 29): `zero`, `p38` e `warbird_mg`. ~4 a 5 mil triângulos; testes em `src/test/aviaoEpoca.test.ts`.

## 20. Antiaérea de 1939: Flakpanzer IV Wirbelwind (`render/models/epochWirbelwind.ts`, 25/12)
Pelas duas fotos do responsável. Igual para todos os países, nos países em 1939 ou de era 2 (`mobile_aa~w2`); regras iguais às do jogo.
- **Torre aberta de nove lados** (`NINE`, `RIM`): abre até o bojo e fecha até a boca, com parede dos dois lados e duas fendas de verdade na
  frente, por onde passam os canos. Dentro, o reparo, o artilheiro e dois municiadores, sem rosto.
- **Quatro canhões de 20 mm** (`guns`, dois de cada lado): descansam apontados para o céu e abaixam para atirar no chão, sempre dentro das
  fendas. O disparo `quad` solta quatro traçantes em sequência, um de cada cano, em cruz.
- **Chassi do Panzer IV**: oito rodas pequenas aos pares, quatro roletes, motriz raiada com dentes na frente e tensora raiada atrás, mais baixa;
  a esteira circula placa por placa (`WIRBELWIND_LOOP`) sob o para-lama reto. Cinza-azulado liso, sem símbolo nem letreiro.
- Cor da nação: as faces do meio da torre, a lateral da caixa e a faixa no convés do motor.
- **Contra o zepelim** a peça gira sem abaixar os canos (`UnitVisual.aimHigh`; vale também para a Krupp-Daimler) e os traçantes sobem até o casco.
- Movimento `aa_tracked`. **Sons** (seção 29): `flak_quad` e o motor `tracks39`. Testes em `src/test/antiaereaEpoca.test.ts`.

## 21. Lança-foguetes de 1939: T40 Whizbang (`render/models/epochWhizbang.ts`, 25/12)
Das cinco imagens enviadas pelo responsável, as duas últimas mostram o T40 Whizbang (caixa de 20 bocas, foguetes de 7,2 polegadas) e as três
primeiras, o T34 Calliope (tubos finos à vista). Vale o nome pedido: Whizbang. Igual para todos os países (`rocket_artillery~w2`).
- **Caixa do lançador** (`pod`): larga e chata, duas fileiras de dez bocas quadradas, abas de proteção atrás, presa por um pé em cada lado da
  torre. Ergue para atirar e baixa para andar, pelo mesmo mecanismo do lança-foguetes do jogo; a salva sai das pontas para o meio.
- **Casco fundido do Sherman** (M4A1): ombro redondo, nariz de três peças com flanges, torre redonda e canhão de 75 mm (só desenho, não atira).
- **Rodagem**: três truques de duas rodas por lado com o rolete em cima, motriz na frente e a esteira que circula (`WHIZBANG_LOOP`). A placa, as
  rodas e o rolete vêm de `epochTracks39.ts`, divididos com o Wirbelwind.
- **Foguete** mais curto e verde (`RocketLayer.salvo({ old })`). Regras iguais às do jogo: salva de 12, por isso oito bocas ficam cheias.
- Cor da nação: faixa no teto da caixa (lê de cima), laterais da caixa e do casco e faixa no convés do motor. Sem número, letreiro nem estrela.
- **Só entra na partida com o arsenal de 1939** (em 1914 o lança-foguetes não existe, `epochArsenal.ts`), como as Forças Especiais.
- Movimento `tank`. **Sons** (seção 29): `whizbang` por foguete, sobre a salva do jogo, e o motor `tracks39`. Testes em `src/test/lancaFoguetesEpoca.test.ts`.

## 22. Contratorpedeiro de 1939: Yukikaze (`render/models/epochYukikaze.ts`, 25/12)
Pelas seis imagens enviadas pelo responsável (classe Kagero). Igual para todos os países, nos países em 1939 ou de era 2 (`frigate~w2`); regras
iguais às do Wickes, inclusive as cargas de profundidade. Letreiro do costado, sol nascente e brasão da proa **não entraram**.
- **Castelo de proa** (`forecastle`, `FORE`): o costado desce em curva logo atrás da ponte. O `shipHull` só faz convés corrido, então o castelo é uma
  peça assentada na borda do casco, que devolve um `HullShape` com o convés novo (vigias, âncora e bordas falsas leem dele).
- **Três torres duplas de 127 mm** (`battery`): uma na proa e duas na popa, a de cima sobre a casa e atirando por cima da de baixo. É o navio como em
  1940 (a foto em preto e branco); no fim da guerra a segunda torre deu lugar a metralhadoras. Pelo través atiram as três.
- Ponte em três andares com diretor de tiro e telêmetro, mastros em tripé, chaminés ovais inclinadas (`rakedFunnel`), dois reparos quádruplos de
  torpedo com escudo, holofote, duas antiaéreas duplas, baleeiras, cargas de profundidade na popa, eixos, hélices e leme. Só dois cabos.
- Cor da nação: teto das torres, faixa das chaminés, lona da ponte e filete do costado.
- **Só visual:** torpedos e antiaéreas. **Sons** (seção 29): `yukikaze_gun` e as máquinas `destroyer39`; o lançador é o do Wickes.
- Balanço `destroyer` (`ShipFloat`). ~6,3 mil triângulos; testes em `src/test/yukikazeEpoca.test.ts`.

## 23. Pesqueiro de 1939: Changri-lá (`render/models/epochChangrila.ts`, 25/12)
Escolha do responsável, em homenagem ao barco de pesca brasileiro afundado pelo submarino alemão U-199 em julho de 1943, com dez pescadores
mortos. Igual para todos os países (`fishing_boat~w2`); regras iguais às do jogo. Na tela, **Pesqueiro a motor** (o rótulo de 1939 só na interface).
- **Fonte lida:** acórdão do processo 812/1943 do Tribunal Marítimo (`tm-jurisprudencia.marinha.mil.br/solr/anuarios/812.pdf`): casco de madeira,
  9,5 m por 2,85 m de boca e 1,10 m de pontal, motor semi-diesel de 28 cavalos, um bote, salva-vidas, mastro e "vela de fortuna" (uma lona) na popa;
  "o fundo pintado de azul, o compartimento interno branco e a borda vermelha" (José Teixeira dos Santos, pescador que conhecia o barco).
- **Dedução nossa:** o costado branco (outra testemunha lembrava "branco e vermelho"), o azul subindo acima da linha d'água para aparecer no jogo, a
  casaria e o arranjo do convés, que o acórdão não descreve. Não há foto do barco nas fontes lidas.
- **Não lidos:** os artigos da Navigator (2005) e da Revista Marítima Brasileira ficam atrás de verificação contra robôs. Conferir se o
  responsável mandar os PDFs.
- **Datas:** o Brasil declarou guerra em 22 de agosto de 1942; o Changri-lá foi afundado depois, em julho de 1943. O dia não é certo: o diário de
  guerra do U-199 marca a noite de **5 de julho** (é o indício em que o acórdão se apoia e a data do jornal do modo), os prisioneiros falaram em 22 de
  julho e o pesquisador que reabriu o caso, em 23. Nenhum texto do jogo pode dizer que ele causou a entrada na guerra. O Tribunal só reconheceu o
  ataque em 31 de julho de 2001.
- Cor da nação: teto da casaria e boias da rede (as três cores do casco são do barco). Sem nome no casco nem bandeira.
- **Som** (seção 29): motor de pesqueiro `trawler39`. Testes em `src/test/changrilaEpoca.test.ts`.

## 24. Cargueiro de 1939: Thistlegorm (`render/models/epochThistlegorm.ts`, 25/12)
Escolha do responsável (SS Thistlegorm, Joseph L. Thompson, Sunderland, 1940; Albyn Line). Igual para todos os países (`cargo_ship~w2`); regras iguais às do
jogo. Afundado por aviões alemães no mar Vermelho em 6 de outubro de 1941, com nove mortos.
- **Medidas:** 126,5 m por 17,7 m; no jogo, 5,6 por 0,90 (um pouco mais largo, para ler de longe; o cargueiro de 1914 tem 5,0).
- **Pelas fotos do lançamento:** proa reta e inclinada, castelo curto que desce em curva (`forecastle`, o mesmo do Yukikaze, agora com cor e medida
  próprias), filete claro no costado, ponte em andares a meia-nau e casa das máquinas separada dela.
- **Pelo desenho do naufrágio:** guincho da âncora, cinco porões, dois vagões-tanque, dois vagões fechados, duas locomotivas e a peça da popa.
- **Dedução nossa:** as fotos são de antes da montagem, então chaminé, mastros, paus de carga, baleeiras e ventiladores seguem os cargueiros da época;
  as cores também (as fotos são em preto e branco). A peça da popa vai coberta de lona, porque o cargueiro não tem arma no jogo.
- Cor da nação: faixa da chaminé, lona da ponte e filete do costado. Sem nome, número nem bandeira. Solta fumaça pela chaminé (`funnels`).
- **Som** (seção 29): máquina a vapor `steamer39`. Testes em `src/test/thistlegormEpoca.test.ts`.

## 25. Encouraçado de 1939: King George V (`render/models/epochKingGeorgeV.ts`, 25/12)
Escolha do responsável (HMS King George V, configuração de 1940, com catapulta e hidroavião; retirados em 1944). Igual para todos os países
(`battleship~w2`; o Minas Geraes passou a `battleship~w1`); regras iguais às do jogo.
- **Medidas:** 227 m por 31,4 m; no jogo, 7,45 por 1,13 (o Minas Geraes tem 6,9 por 1,13). Posições medidas na planta que o responsável enviou.
- **Torres:** quádrupla e dupla sobreposta na proa, quádrupla na popa. O sistema `battery` ganhou um segundo tipo de torre (`MainBattery.second`, `turretOf`;
  o jogo pergunta `UnitVisual.barrelsOf(i)`). Setores reais: 286° na de vante e 270° nas outras; pelo través atiram as três. O dano segue um só.
- **Só visuais:** as oito torres duplas secundárias (as de dentro um degrau acima), as antiaéreas, os diretores, a catapulta e o hidroavião.
- Cor da nação: teto das torres, faixa das chaminés e filete do costado. Cinza liso de 1940, tom escolhido por nós (fotos em preto e branco). Sem
  bandeira, número nem símbolo. Fumaça rala (`oilFired`): queimava óleo.
- **Sons** (seção 29): `king_george_gun` e as máquinas `battleship39`. Testes em `src/test/kingGeorgeEpoca.test.ts`.

## 26. Lancha de desembarque de 1939: LCVP Higgins (`render/models/epochHiggins.ts`, 25/12)
Escolha do responsável; igual para todos os países (`transport_ship~w2`; em 1914 segue o X-Lighter). Na tela, "Lancha de Desembarque".
- **Medidas:** 11,05 por 3,30 m ([Wikipédia](https://en.wikipedia.org/wiki/LCVP_(United_States))); no jogo, 3,4 por 1,07. Produzida de 1943 a 1945. Leva 10 tropas a pé e 10
  veículos porque a regra do jogo leva (a real levava 36 soldados ou um jipe).
- **Das fotos e do desenho:** porão aberto com cavernas, costado reto, rampa inteira na proa, caixa do motor no meio, timoneiro a bombordo, duas cubas
  redondas de metralhadora no convés de ré, guincho, cabos e defensas penduradas. O piso fica acima da água do jogo (o real fica abaixo).
- **Rampa** (`UnitModel.ramp`, `UnitVisual.updateRamp`): peça à parte. Na simulação o navio chega contornando a costa e para de lado; por isso, parada a até
  6 de distância da terra, a lancha vira a proa para a praia (`findBeach`, só no desenho) e baixa a rampa; ao andar, recolhe. Nenhuma regra lê esse rumo, e ele não
  depende da carga (que só o dono vê). O desenho não aproxima o casco: quando a parada é longe, sobra água entre a rampa e a areia.
- As metralhadoras são só visuais (o transporte não ataca). Cor da nação: borda do costado, lona do motor e topo da rampa. Sem número, letra nem símbolo.
- **Som** (seção 29): motor a diesel `higgins`. Testes em `src/test/higginsEpoca.test.ts` (inclui desembarques de verdade na simulação).

## 27. Falta
Todas as tropas, veículos, aviões e navios escolhidos para 1939 estão feitos. Faltam as gravações, as peças das melhorias dessa época e a abertura do arsenal
de 1939 na partida.

## 27. Silo de Mísseis como Grande Projeto em 1939 (25/12)
Pedido do responsável: o míssil balístico era novidade, então só na Segunda Guerra o silo deixa a aba Militares e vira **Grande Projeto**:
um por nação, 30% da verba anual de obras além dos materiais (os mesmos), 150 s de obra (60 s no jogo normal) e anúncio a todos ao
começar e ao concluir. No jogo normal nada muda.
- Regra única em `projectOf(type, war)` (`PROJECTS_1939`, `shared/sim/config.ts`), lida pelo servidor, pela IA e pelo painel.
- **Ainda não aparece na partida:** o silo e a pesquisa Mísseis balísticos entram com o arsenal de 1939. Modelo e nomes na seção 28.
- Teste: `shared/test/siloProject.test.ts`.

## 28. Foguete V-2 e a Base de Foguetes (25/12)
Pelas sete imagens do responsável (dois cortes cotados, carreta, lançamentos de ensaio e o exemplar de museu). Igual para todos os países, só em 1939.
- **Foguete** (`v2Model`, `render/models/epochRocket.ts`, ~970 triângulos): 14 m de comprimento e 1,65 m de diâmetro no perfil do corte, quatro empenas
  de 3,56 m, lemes, palhetas de jato e pintura cinza gasta, com o xadrez dos ensaios quase apagado, só como lembrança do real
  (pedido do responsável, 25/12; `PALE`, `WORN`, `weathered`). Sem símbolo, letra ou número; só a faixa da nação sob a ogiva.
- **Base** (`epochRocketSite`): terreno de **4×4 células** (`EPOCH_SIZE`; no jogo normal o silo segue 1×1), mesa de lançamento no centro, carreta na diagonal, torre de
  serviço, casamata, reboques de álcool e de oxigênio, barracão e mastro. Nível 2: segunda torre e um foguete de reserva nos cavaletes.
- **Lançamento:** no preparo, o braço da carreta ergue o foguete, solta e volta a deitar (`armAngle`, `rocketPose`); de pé, o oxigênio evapora; na contagem, primeiro
  a chama curta e depois o empuxo cheio, com a fumaça rolando em roda; sai devagar da mesa, sem salto de giro (`rocketHeading`).
  A carreta e o foguete que espera são da `RocketPads`; o que está em lançamento, da `AirLayer` (`frameV2Standing`, `frameV2Ignition`). A base de outro país mostra
  sempre um foguete na carreta: o estoque dele não vai no snapshot.
- **Regras:** as do silo (alcance, dano, preparo), mas **sem interceptação** (25/12, decisão do responsável): como na história, nada derruba o V-2 em voo
  (`unstoppable`, `air.ts`; vale contra antiaérea e domo). A defesa é destruir a base antes do lançamento.
- **Nomes:** `buildingName`, `isV2` (`src/ui/epoch/arsenal.ts`) e `ProjectDef.label`; a pesquisa vira "Foguetes de longo alcance".
- **História:** o texto da base diz que os ataques mataram cerca de 9 mil pessoas e que 12 mil morreram no trabalho forçado da fabricação
  ([V-2 rocket, Wikipedia](https://en.wikipedia.org/wiki/V-2_rocket)). Manter o tom neutro e nunca tirar esse registro.
- Sons (seção 29): `v2_launch` e `v2_impact`. Teste: `src/test/foguete.test.ts`.

## 29. Sons da Segunda Guerra (26/12)
Pedido do responsável: todos os sons que faltavam em 1939. São **gravações reais de licença livre (CC0)**, montadas em camadas por
`scripts/sfx-segunda-guerra.py` (nada sintetizado): `public/sfx/guerra2-*.mp3`, com fontes e autores em `assets/sfx/CATALOGO.md`.
- **Qual som toca:** `eventSound`, `EPOCH_ENGINES` e `war39` no `GameRuntime`; aviões em `fighterSound`/`reconSound` da `AirLayer`. 1914 e o jogo normal não mudam.
- **Só baixam no modo:** os arquivos `epoca-*` e `guerra2-*` (`EPOCH_FILE`) só são pedidos numa partida da Grande Guerra (`audio.loadEpochSounds`).
  Som novo do modo precisa de um desses prefixos.
- **Aproximações** (a arma real não tinha gravação livre): STG44 com tiros de AK-47, BAR com o Garand (mesmo cartucho), Zero com o P-47, P-38 com o
  Spitfire, os 20 mm do Wirbelwind e o Humber com calibre .50 e 37 mm, os canhões navais com o encouraçado e a artilharia da gravação.
- **Volume:** cada um no nível percebido do som que substituiu (`python3 scripts/sfx-nivel-guerra2.py`), conferido no motor de áudio do jogo.
  Falta o responsável ouvir. Teste em `src/test/audio.test.ts`.

## 30. Condutores, veículos maiores e zepelim imponente (26/12, 3.1.0)
Pedido do responsável. Só visual: nenhuma regra, raio, alcance ou vida mudou.
- **Condutor à vista** (`render/driverRig.ts`; peças em `driverParts`, `soldiers.ts`): Krupp-Daimler e caminhão do obuseiro (volante e alavanca de marcha), X-Lighter e LCVP (timoneiro de pé). Farda do país do dono, sem rosto. O modelo declara o assento em `driver` (`DriverSeat`: quadril, escala,
  comando); veículo aberto novo entra ali, sem volante parado no desenho (o aro é da `DriverRig`, que o gira).
  O volante segue o esterço das rodas por mola; cada mão vai com o aro até onde alcança, solta, passa por cima e pega de novo, uma de cada vez. Na arrancada a
  direita engata a marcha. O tronco cede na curva, na arrancada e nos solavancos, e a cabeça olha para onde o carro vai (na ré, para trás).
- **Tamanho:** `enlarge` (`models/enlarge.ts`) amplia em 1,3 (`EPOCH_VEHICLE_SIZE`) os veículos de terra da época, com todos os pontos (canos, rodas, esteiras, engate).
  `UnitModel.size` diz a ampliação: código com medida fixa em veículo da época precisa multiplicar por ela. Navios e aviões não mudam.
- **Zepelim:** `AIRSHIP_BIG` (2,5 desde 28/12, era 2,0; pedidos do responsável) no céu; a escala vem da altura (`airshipSize`), 1 no galpão e no mastro. Voa a 15,5, com volta maior sobre o alvo. Desde 28/12 os destroços somem em ~12,5 s (`FALL_LIFE`, era 16).
- Testes: `src/test/motoristas.test.ts` e `zepelimEpoca.test.ts`.
