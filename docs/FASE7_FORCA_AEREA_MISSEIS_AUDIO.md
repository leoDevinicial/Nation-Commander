# Fase 7 do adendo — força aérea, bases aéreas, mísseis e áudio contextual

O servidor decide tudo (`shared/sim/air.ts`, ligado à simulação tática). O cliente só envia intenções:

- `build_aircraft` (produzir aeronave numa base);
- `air_mission` (reconhecimento num ponto ou ataque a um edifício);
- `build_missile` (produzir míssil num silo);
- `missile_prepare` (escolher o alvo e abastecer);
- `missile_authorize` (autorização final);
- `missile_abort` (abortar antes do lançamento).

O painel usa as mesmas regras para mostrar o motivo de cada bloqueio. Toda aleatoriedade (antiaérea,
precisão, interceptação) usa um gerador determinístico salvo no estado: salvar e carregar continua idêntico.

## Instalações
| Construção | Custo | Para quê |
|---|---|---|
| Base Aérea (5×5 desde a 1.2; 4×4 na 1.0) | 100 madeira, 150 pedra, 120 ferro, 100 suprimentos; manutenção 0,1 suprimentos/s + 0,03 petróleo/s | hangar para 4 aeronaves, pista, torre de controle, combustível; terminal do comércio aéreo |
| Bateria Antiaérea (1×1) | 60 pedra, 90 ferro, 40 suprimentos; manutenção 0,04/s | defende num raio de 12 contra aeronaves e mísseis; não dispara contra tropas |
| Silo de Mísseis (1×1) | 160 pedra, 200 ferro, 120 suprimentos; manutenção 0,08/s | guarda até 2 mísseis; exige a pesquisa **Mísseis balísticos** |

## Aeronaves
Nenhuma aeronave é gratuita. Cada uma custa materiais, verba de obras e **um recruta (piloto)**, e passa a
contar como militar na população.

| Classe | Custo | Produção | Alcance | Velocidade | Combustível | Manutenção | Papel |
|---|---|---|---|---|---|---|---|
| Caça multifunção | 60 ferro, 40 petróleo, 50 supr. + US$ 3 mi | 30 s | 170 | 7,25 (6,5 até a 1.2) | 0,12 petróleo por unidade voada | 0,04 supr./s; 25 s em solo após voar | ataque e interceptação |
| Bombardeiro (exige Base Aérea nível 2) | 110 ferro, 70 petróleo, 80 supr. + US$ 6 mi | 45 s | 190 | 5,13 (4,6 até a 1.2) | 0,2 | 0,07 supr./s; 40 s | bombardeio em tapete contra edifícios |
| Reconhecimento | 30 ferro, 25 petróleo, 30 supr. + US$ 1,5 mi | 20 s | 200 | 7,5 | 0,08 | 0,02 supr./s; 15 s | revela área e registra edifícios |
| Cargueiro | 50 ferro, 30 petróleo, 40 supr. + US$ 2,5 mi | 25 s | — | — | — | 0,03 supr./s | +1 embarque aéreo simultâneo no comércio |

- **Disponibilidade:** uma aeronave fica em produção, pronta, em missão ou em manutenção.
- **Manutenção não paga:** a manutenção entra na mesma conta de suprimentos dos edifícios. Sem suprimentos,
  as aeronaves prontas ficam **em terra** até a conta ser paga.
- **Base destruída:**
  - as aeronaves no hangar se perdem;
  - as que estão em missão se perdem ao voltar, por falta de pista.

## Missões
O mapa padrão tem 128 × 128 unidades: os alcances cobrem o teatro a partir de uma base perto do QG, mas uma
base avançada encurta o voo (menos combustível, menos tempo exposto e manutenção mais cedo).

- **Combustível:** o petróleo de ida e volta é debitado na decolagem (distância × 2 × consumo).
- **Tempo de voo:** distância ÷ velocidade na ida e o mesmo na volta. Depois vem a manutenção em solo.
- **Reconhecimento** (só aeronaves de reconhecimento):
  - revela um raio de 18 por 40 s;
  - registra os edifícios inimigos vistos.
- **Ataque** (caças ou bombardeiros, até 4 por ordem; o painel tem um botão para cada). Exige:
  - a pesquisa **Munição guiada**;
  - guerra com o dono do alvo;
  - alvo **já descoberto**, por visão ou reconhecimento (o ataque não fura a névoa de guerra);
  - alvo dentro do alcance;
  - combustível.
- **Defesa ao chegar ao alvo:** cada aeronave pode ser derrubada. A chance soma:
  - 25% por bateria antiaérea a até 12;
  - 8% por torre a até 8,4;
  - 15% por caça pronto em base aérea inimiga a até 25;
  - teto de 75%.
- **Precisão:** de 60% a 100% do dano por caça (180), ou de 75% a 100% com munição guiada. Dano parcial é o
  normal: destruir exige vários ataques.
- **Tanque de petróleo atingido:**
  - perde petróleo na proporção do dano (dano ÷ vida antes do impacto), nunca mais do que havia nele;
  - se destruído, perde **exatamente o estoque do momento do impacto**;
  - a perda aparece como "perda de petróleo (depósito atingido por ataque)".
- **Bombardeio em tapete** (bombardeiros):
  - dano de 520 por bombardeiro, com precisão de 70% a 100% (quase 3× o caça);
  - os edifícios inimigos num raio de 5 do alvo levam 40% desse dano, menos quanto mais longe (mínimo de
    35% disso);
  - lento (5,13) e sem defesa contra caças: só metralhadoras, com 5% de chance por rodada de derrubar um caça;
  - no mapa, cada bombardeiro solta uma fileira de 6 bombas que caem ao longo do rumo da passagem e explodem em
    sequência, com som e tremor perto da câmera.
- **Combate aéreo (dogfight):** duas esquadrilhas de países em guerra que se cruzam no ar (a até 9 uma da
  outra) travam combate, se ao menos uma tiver caças.
  - As duas param no lugar (o relógio da missão não corre) e trocam tiros por 3 rodadas, uma por segundo.
  - Cada caça tem 22% de chance por rodada de derrubar uma aeronave inimiga, de preferência um caça. Os
    disparos de uma rodada são simultâneos.
  - Reconhecimento e cargueiro não revidam. O bombardeiro só revida com as metralhadoras.
  - Cada par de esquadrilhas luta uma vez só. As sobreviventes seguem a missão.
  - Esquadrilha inteira abatida: a missão termina com "Esquadrilha abatida em combate aéreo".
  - No mapa, as esquadrilhas circulam em sentidos opostos em volta do ponto do combate, com rajadas de
    traçantes entre os aviões. O avião abatido explode onde estava e o destroço cai girando com fumaça preta.
- **Resultado registrado** em cada missão: aeronaves abatidas, dano, petróleo perdido, destruição e edifícios
  descobertos. Aparece no painel da base, no painel de eventos e no noticiário nacional.

## Mísseis
- **Produção:** 80 ferro, 60 petróleo, 60 suprimentos + US$ 6 mi, 45 s. O inventário é explícito no silo
  (máximo de 2, contando o lançamento em andamento).
- **Estados distintos:**

  | Estado | O que acontece |
  |---|---|
  | **preparar** | escolha do alvo; 10 s de abastecimento; o míssil sai do inventário |
  | **armado** | aguarda autorização e nunca lança sozinho |
  | **autorizado/contagem final** | 3 s; não dá mais para abortar |
  | **em voo** | velocidade 25 |
  | **impacto** ou **interceptado** | fim do lançamento |

- **Requisitos para preparar:**
  - pesquisa e silo operacional;
  - míssil no silo;
  - alvo no território de um país com quem há **guerra**;
  - alvo à vista ou junto de um edifício já descoberto.
- **Na autorização:** a guerra é conferida de novo. Uma paz decretada depois de armar bloqueia o lançamento.
- **Abortar:** possível na preparação ou com o míssil armado; o míssil volta ao silo.
- **Impacto:** dano em área (raio 4, 700 no centro, mínimo de 25% na borda) em edifícios e tropas. Tanques
  atingidos perdem petróleo na mesma regra.
- **Interceptação:** 20% por bateria antiaérea do país-alvo a até 10 do alvo, com teto de 60%.

### Silo nível 2: míssil pesado de nova geração

A melhoria do silo (nível 2: 220 pedra, 280 ferro, 90 petróleo, 160 suprimentos + US$ 45 mi, 50 s) troca o
poço simples por uma **torre de lançamento** e passa a usar o **míssil pesado**:

| | Nível 1 | Nível 2 (pesado) |
|---|---|---|
| Abastecimento | 10 s | 5 s |
| Contagem final | 3 s | 2 s |
| Velocidade | 25 | 32 |
| Dano no centro | 700 | 1150 |
| Raio | 4 | 5,5 |
| Interceptação | 20% por bateria, teto 60% | 13% por bateria, teto 45% |

- **Visual da torre:**
  - duas torres treliçadas com plataformas de serviço;
  - braços umbilicais e luz de balizamento;
  - defletor de chamas e tanques de propelente.
- **Abastecimento:** o míssil sobe do fundo do silo e fica de pé entre as torres soltando vapor branco.
- **Lançamento:** a pré-ignição começa antes. O jato bate no defletor e sai em leque pela frente, a torre
  treme e a ignição traz um clarão maior, uma nuvem enorme, uma onda de choque e um estrondo.
- **Míssil:** mais grosso e longo, com ogiva escura, asas cruciformes no meio do corpo, aletas de cauda largas
  e faixas de alerta. O rastro de fumaça é mais largo.
- **Impacto:** o impacto comum maior, com um segundo clarão, um anel de explosões em volta, brasas lançadas
  para todos os lados, mais poeira, três ondas de choque e um tremor forte da câmera.
- **Geração:** vale a do silo no momento da preparação e fica gravada no lançamento, também nas partidas salvas.

### Segurança contra lançamento acidental (celular e desktop)
1. "Preparar lançamento" abre a escolha de alvo. O toque ou clique só **marca** o alvo (anel vermelho).
2. "Confirmar alvo" inicia a preparação. Ainda dá para abortar, e o míssil volta ao silo.
3. Armado, a autorização exige **manter pressionado** o botão vermelho por 1,5 s (dedo, mouse ou
   Enter/Espaço). Um toque curto, arrastar para fora ou rolar a tela cancela.

## Consequências nacionais
- **Ataque aéreo:** −4 de memória com o país atingido e −1 com cada um dos demais países.
- **Míssil:** −10 com o atingido e −4 com os demais, mesmo interceptado.
- As memórias decaem como as demais da diplomacia.
- Ataques e mísseis viram notícia (`military_strike`) com dano, estruturas destruídas e petróleo perdido. Saem
  para quem atacou, para quem foi atacado e para quem conhece os dois.
- Aeronave abatida conta como baixa na opinião pública.
- **IA tática:** constrói até 3 baterias antiaéreas quando descobre uma base aérea ou um silo inimigo.

## Comércio aéreo (reuso da Fase 6)
- **Terminais do modal aéreo:** as bases aéreas e o heliponto do QG nível 4.
- **Embarques aéreos simultâneos:** terminais comerciais × 2 + cargueiros prontos.

## Visual
- **Modelos novos:**
  - Base aérea (4×4 desde a 1.0, pedido do gerente: a pista de 3 células era curta demais):
    - pista de ponta a ponta com 7,8 de comprimento, cabeceiras zebradas, eixo tracejado e luzes de borda;
    - pista de taxiamento e pátio com quatro vagas marcadas;
    - hangar em arco, torre de controle envidraçada, tanques de combustível com bacia;
    - caminhão-tanque, bandeira, biruta e radar girando.
  - Aeronaves paradas na base: o modelo não traz mais caças fixos. A camada aérea (`AirLayer.updateParked`) desenha
    nas vagas (`AIRBASE_SLOTS`) as aeronaves que existem de fato e não estão em missão nem em produção, até 4 por base
    como o hangar:
    - caça F-5EM ou Gripen conforme o nível da base, bombardeiro, reconhecimento ou cargueiro;
    - viradas para a pista, para mostrar de relance quantas estão estacionadas;
    - só o dono as vê, porque o snapshot aéreo só lista as aeronaves próprias.
  - Bateria antiaérea: lançador de quatro tubos girando, radar de tiro e sacos de areia.
  - Silo: tampa blindada, bunker, cerca, luz de alerta e antena.
- **Aeronaves em voo:** em formação na altitude de voo, com a cor da nação. As inimigas só aparecem quando
  estão à vista.
- **Míssil:**
  - sobe da boca do silo na contagem final;
  - voa em arco balístico com brilho do motor e rastro de fumaça;
  - ignição: clarão e nuvem no silo;
  - impacto: explosões, clarão e onda de choque;
  - interceptação: estouro alto no céu, sem dano no chão.
- **Silo próprio:** farol âmbar na preparação e vermelho piscando quando armado.
- **Alvos:** anel pulsante no alvo, tanto no próprio lançamento quanto num míssil inimigo contra nós. Na escolha
  de alvo da base, aparece um anel com o raio de ação.
- **Névoa:** a área revelada pelo reconhecimento aparece clara na névoa do cliente.

## Áudio contextual
Serviço central em `src/game/audio/AudioService.ts`. Todo som é **sintetizado no aparelho** com WebAudio: nenhum
arquivo é baixado em tempo de execução e não há material de terceiros a licenciar.

- **Canais e volumes:**
  - canais geral, música, interface, ambiente, combate e produção, cada um com volume próprio, mais
    "silenciar tudo";
  - ficam em Configurações e no Menu da partida ("Áudio e Volumes") e valem na hora;
  - um compressor no fim evita distorção.
- **Contexto de áudio:** só nasce no primeiro gesto do jogador, como os navegadores exigem.
- **Combate:**
  - fuzil, canhão, torre, explosões, passagem de jato, bombas, antiaérea, lançamento, impacto e interceptação;
  - posicionado pela distância ao ponto que a câmera olha, considerando o zoom;
  - panorâmica estéreo pelo lado da tela;
  - variação de altura e timbre a cada som;
  - intervalo mínimo entre sons iguais;
  - limite de vozes: 24 no desktop, 10 no celular. O que excede é descartado pela prioridade (um impacto de
    míssil nunca é cortado por tiros de fuzil).
- **Produção:**
  - só o edifício próprio **selecionado** toca o som de trabalho: serra, britador, mina, fábrica, bomba de
    petróleo, trator, turbina em marcha lenta, porto, escritório ou zumbido;
  - entrada e saída suaves (0,6–0,8 s);
  - para ao desmarcar ou trocar a seleção.
- **Mísseis:** sons distintos para cada etapa.
  - preparação: pulsos da bomba de combustível;
  - armado: sirene mecânica de ataque até autorizar ou abortar. O tom sobe e desce entre ~260 e ~760 Hz a cada
    3,2 s, com dois rotores um pouco desafinados (o tremor de sirene real), o ronco do motor, um klaxon grave entre
    as ondas e eco de campo aberto. Ao parar, desce de tom e some, como o rotor perdendo giro;
  - autorização: três toques fortes de klaxon de lançamento (acorde áspero e saturado), com eco;
  - lançamento: ignição e rugido;
  - impacto: cinematográfico, em camadas. Vem a onda de choque (estalo duplo), a bola de fogo saturada com o filtro
    fechando, a pressão (soco grave e subgrave longo), os destroços e a terra caindo de volta e o trovão rolando
    pelo terreno por ~6 s, com reverberação de campo aberto;
  - interceptação: estalo seco e alto.
  - detonação nuclear (`nuclear_blast`): ouvida de longe, em qualquer parte do mapa. O clarão vem primeiro e o som
    chega 0,75 s depois, abafado (sem o estalo agudo). Vêm o estrondo e um subgrave de vários segundos, o ronco que
    incha e ondula, o vento da onda de choque passando, estalos distantes e o trovão rolando por ~12 s, com bastante
    reverberação de campo aberto.
- **Ambiente e música:**
  - vento baixo durante a partida;
  - trilha procedural de acordes lentos (canal de música, baixo por padrão).
- **Interface:**
  - clique nos cartões de ação;
  - erro em botão bloqueado ou ordem recusada;
  - alerta de ataque e de míssil inimigo;
  - sucesso em obra ou melhoria concluída;
  - tom ao começar a segurar a autorização.

### Voo dos aviões e sons aéreos (31/10, versão 1.0.x)

Pedido do usuário: animações dos caças e aviões mais realistas e cinematográficas, e sons do bombardeiro e dos tiros do
caça menos toscos. Tudo em `src/game/render/AirLayer.ts` e `src/game/audio/AudioService.ts`.

- **Decolagem pela pista:**
  - a esquadrilha que sai da base nasce na cabeceira da Base Aérea 4×4;
  - cada avião corre a pista, um a cada 0,6 s, acelerando com o pós-combustor aceso;
  - levanta o nariz no fim da corrida, sai do chão subindo e então se junta à formação, com curva mais aberta logo
    depois de decolar.
- **Voo:**
  - curva coordenada: a inclinação vem da velocidade e da taxa de curva, com rolagem suavizada;
  - formação firme com turbulência leve; saíram os tonneaux e as trocas de lado periódicas, que pareciam acrobacia.
- **Motores e luzes:**
  - pós-combustor dos caças (cone de chama e brilho) que cresce na decolagem, na subida, no mergulho e no combate;
  - luzes de navegação: vermelha na ponta da asa esquerda, verde na direita e estroboscópio branco com dois piscos;
  - sombra difusa no chão, que acompanha o rumo.
- **Rastros em fita** (`Ribbon`, buffers fixos e reaproveitados):
  - trilhas de condensação longas dos bombardeiros acima de 5 de altitude;
  - vapor nas pontas das asas dos caças nas curvas fechadas, na recuperação do mergulho e no combate;
  - fumaça preta contínua do avião abatido, que cai com o motor em chamas;
  - as fitas continuam no céu esmaecendo depois que o avião some.
- **Flares:** os caças soltam flares em leque na recuperação do mergulho de ataque e de vez em quando no combate aéreo.
  São sprites brancos que caem em arco soltando fumaça, de um conjunto fixo de 24.
- **Combate aéreo:** cada disparo vira uma rajada de 10 traçantes em 0,6 s.
  - Os traçantes saem do nariz do atirador e acompanham os dois aviões em movimento.
  - Clarão de boca a cada três tiros e clarão no alvo quando o tiro derruba o avião.
- **Sons:**
  - `jet`, sobrevoo do caça, montado com a física de uma passagem real:
    - assobio da turbina com Doppler, forte na aproximação;
    - rugido de banda larga que abre na passagem;
    - filtro pente do reflexo no chão, o "chiado varrido";
    - trovão grave do escape e crepitar do jato no afastamento;
    - eco de campo aberto.
  - `bomber`, sobrevoo do bombardeiro: mais lento (7,5 s) e mais grave, com o pulsar de quatro motores levemente
    desafinados.
  - O sobrevoo toca quando a formação aparece e de novo sempre que passa perto da câmera: a cada 6 s no caça e a cada
    9 s no bombardeiro.
  - `jet_cannon`, canhão rotativo do caça (~100 tiros/s, desenhado amostra a amostra): o "BRRRT" grave e rasgado, com
    o ronco da rajada e o eco no céu. Substitui o som de fuzil no combate aéreo.
  - `bomb_whistle`: assobio das bombas caindo no bombardeio em tapete.
  - `bomb`: impacto de bomba de aviação refeito, com estalo, soco grave saturado, subgrave, terra caindo e o estrondo
    rolando.

### Cogumelo nuclear

`src/game/render/NuclearBlast.ts`, em low poly (formas facetadas, cores chapadas), com cerca de 30 s:
- clarão branco e luz forte que cai devagar, ficando laranja;
- bola de fogo que cresce em 2 s, sobe e esfria do branco ao laranja e ao marrom-fumaça;
- chapéu de bolhas facetadas (domo, rolo de fora, anel de cima e saia de baixo) que rola para fora e sobe até ~2,2 ×
  o raio, com um brilho quente embaixo;
- coluna em perfil girado: larga na base, fina no meio, abrindo no alto;
- anel de condensação em volta do chapéu (1,5 a 5 s) e onda de poeira rasteira correndo até ~2,6 × o raio;
- desfaz-se no céu entre 18 e 30 s.

A onda de choque (os anéis no chão) e o tremor forte de câmera chegam 0,8 s depois do clarão, junto com o som.

### Explosão de veículos

Veículo destruído toca `vehicle_explosion`. Os pesados (Tanque, Tanque Moderno, Artilharia, Lança-Foguetes, as duas
antiaéreas e, até 2.5.14, o CIWS) tocam `vehicle_explosion_heavy`. O som tem várias camadas, que somem em tempos diferentes:

- o estalo da detonação;
- a bola de fogo saturada, com o filtro fechando do agudo ao grave;
- o estrondo: soco grave saturado e subgrave longo;
- destroços de metal caindo, em baques médios (sem tilintar agudo);
- o fogo crepitando;
- nos pesados, a munição cozinhando: três estouros menores depois do primeiro.

O som também vai para a reverberação de campo aberto (`outdoorReverb`), e o estrondo rola pelo terreno por uns 3 s.
Prédios e soldados seguem com `explosion_big` e `explosion`.

### Testes
`shared/test/air.test.ts` (17 testes) cobre:
- produção, hangar e piloto;
- manutenção não paga;
- missões inválidas com o motivo;
- reconhecimento;
- perda exata de petróleo (parcial e total);
- antiaérea;
- base destruída;
- silo e inventário;
- estados e confirmação do míssil, aborto, paz depois de armar e interceptação;
- salvar/carregar no meio de missão e lançamento;
- `parseCommand`;
- comércio aéreo;
- visão por jogador;
- consequências nacionais.

`src/test/audio.test.ts` cobre:
- atenuação e panorâmica;
- limite de vozes por prioridade;
- serviço seguro antes do primeiro gesto;
- volumes salvos e validados.
