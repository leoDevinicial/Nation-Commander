# Nation Commander — memória do projeto

**Nome do jogo: Nations Commander** (22/11; o repositório e o endereço `nationcommander.vercel.app` ainda dizem "Nation", o domínio
futuro vai corrigir). RTS geopolítico 3D no navegador (three.js + React/zustand no cliente, servidor Node com a simulação em `shared/`,
Supabase para contas e histórico). O jogo é todo em português.

> **Começando numa conversa nova?** Leia primeiro [`docs/HANDOFF.md`](docs/HANDOFF.md): branch de trabalho, como rodar e
> verificar, mapa do código, o que já foi feito e de onde continuar.
>
> **Branch de trabalho atual: `claude/brave-albattani-1o66ak`** (13/12, a partir de `8702170`, igual à
> `claude/friendly-maxwell-ssxv7n`; ver seção 0.1 do handoff). Commits e push só nela, sem merge nem PR sem pedido do usuário.
> **22/12:** a mais nova é a `claude/laughing-cray-h43f8q` (parte de `e57fcb6`, a 2.6.0 publicada; publicada em 22/12 até a 2.7.1, `7b80f90`).
> **26/12: Grande Guerra lançada (3.0.0, "Great Wars").** O modo já é público e o segredo acabou: a branch de trabalho voltou a conter tudo o que está
> publicado, então publicar é de novo um fast-forward.
> **Outra conta assumindo?** Siga a seção "00. Checklist de chegada" do handoff: a branch nova parte da
> `claude/laughing-cray-h43f8q` (a mais nova), nunca de uma branch antiga.
> **Publicar** (só quando o usuário disser "publica"): fast-forward da `claude/serene-bell-7cjnhp` até a branch de
> trabalho, seção 0.0 do handoff. **O Railway atualiza sozinho** com o push na `claude/serene-bell-7cjnhp` (19/12, confirmado
> pelo usuário): publicar reinicia o servidor, então só publicar quando o usuário pedir.

## Regras de trabalho
- Responder em português.
- Nunca expor `SUPABASE_SERVICE_ROLE_KEY` no cliente nem em commits.
- Não abrir pull request sem pedido explícito.
- Antes de entregar: `npm test`, `npm run lint`, `npm run typecheck`. Nada em `server/`, `shared/` ou `scripts/` usados pelo servidor
  importa de `src/` (nem teste): a montagem do Railway não tem essa pasta e falha (27/12). Nunca rodar o prettier no arquivo inteiro
  (`src/game/GameRuntime.ts` vira milhares de linhas de diff); formatar só o trecho alterado.

## Diretriz visual (low poly) — vale para todo trabalho gráfico
O Nation Commander é **low poly estilizado**, por decisão do responsável pelo projeto. Fundamentos e exemplos em
[`docs/RELATORIO_LOW_POLY.pdf`](docs/RELATORIO_LOW_POLY.pdf) (fontes em `docs/relatorio_lowpoly/`).
- Formas facetadas, cores chapadas por camada (`body`, `accent` = cor da nação, `glass`), silhueta forte. Nada de
  realismo fotográfico, texturas fotográficas ou mapas PBR.
- Leitura antes de detalhe: todo modelo precisa ser reconhecível de longe, na câmera normal do RTS, pela silhueta e pela
  cor da nação.
- Coerência: mesmo kit (`src/game/render/models/kit.ts`), mesma paleta por era, mesma luz. Não misturar estilos.
- Visual próprio: fotos do mundo real servem de referência de forma e proporção; a aparência de outros jogos não é
  copiada nem transposta.
- Orçamento: até ~6 mil triângulos por tropa ou prédio (hoje 700–6.200); o jogo precisa seguir rodando no navegador e
  no celular.
- Modelos gerados por código em `src/game/render/models/`. Arquivo externo só com licença livre (CC0) e no mesmo estilo.
- Pedidos para "melhorar o gráfico" viram polimento dentro da estética: luz, efeitos, animação, legibilidade, variantes
  de era, biomas e interface.

## Identidade da interface ("campanha", 31/12, 3.11.0; `docs/IDENTIDADE_CAMPANHA.md`)
Pedido do responsável: séria e imersiva, sem azul-marinho com amarelo. O menu é um lugar (a sala de operações à noite, com o planeta sobre a mesa e as partidas em lista) e a HUD é
equipamento: `<Frame>` e `.panel` são chapa cinza-oliva fosca e opaca (`--plate`), sem canto chanfrado, colchete nem brilho; painel dentro de painel é rebaixo (`--well`). Letra cor de osso,
Barlow para texto, B612 para números, Michroma só no nome do jogo, ícones Lucide (sem emojis), sem rótulo em maiúsculas espaçadas. `brass-400` (lona clara) só para comando; aviso é
`signal-amber`, perigo é `signal-red`; cor da nação só para a nação. Cada recurso tem cor fixa (`RESOURCE_STYLE`); cartão de construção mostra o saldo líquido por dia (verde rende,
vermelho custa). A Grande Guerra tem pele própria. As maquetes antigas estão em `docs/ui_maquete/README.md`.

## Onde está cada coisa
- `shared/sim/` — simulação tática determinística (config, IA, combate, comércio, melhorias). `shared/strategic/` —
  camada nacional (economia, orçamento, diplomacia).
- `src/game/` — runtime 3D (`GameRuntime.ts`), modelos, áudio sintetizado (`audio/AudioService.ts`) e qualidade
  adaptativa (`perf/`: KGPS e KAICS, ver `docs/KGPS_KAICS.md` e `docs/KAICS_ADAPTABLES_PLUS.md`).
- `docs/` — uma página por fase ou sistema já feito; `docs/AUDITORIA_ADENDO.md` diz o estado de cada fase.
- Custos: os valores-base ficam nas definições (`UNITS`, `BUILDINGS`, `AIRCRAFT`...), mas o bloco `ECONOMY` no fim de
  `shared/sim/config.ts` (e em `air.ts`) os multiplica ao carregar. O valor que o jogo usa é o escalado; ver
  `docs/ECONOMIA.md`. Testes de regra usam `TEST_START` (`shared/test/helpers.ts`) como estoque inicial.
- Custo crescente: construir usa `buildingCost(type, existentes)` (+18% por edifício do tipo), não `BUILDINGS[t].cost`,
  e paga uma taxa de obra em US$ que também cresce (`buildingUsd`, do 2º edifício do tipo em diante; `docs/PESQUEIRO_E_CUSTO_CRESCENTE.md`).
  Ao mexer em economia ou na IA, rodar `npx tsx scripts/sim-economia.ts 1,2,3,4,5,6,7 25` e conferir os critérios de
  `docs/RECALIBRAGEM_RECURSOS.md` (seção 5).
- Visão (28/12, 3.5.4): o próprio território está sempre à vista, na regra (`recomputeVisibility`) e na névoa do cliente (`updateFog`); mudar uma pede mudar a outra. Espião e atirador camuflado seguem escondidos.
- Rede elétrica (`shared/sim/power.ts`, `docs/REDE_ELETRICA.md`): carvão é recurso (sai das minas); a energia anda
  pelas estradas (alcance de 4 células); quartel, fábrica, pesquisa e militares param sem luz. Testes de regra antigos
  rodam sem a rede (`shared/test/setup.ts`); ao mexer na IA ou na energia, rodar
  `POWER_LOG=1 npx tsx scripts/sim-economia.ts 2,5,6 25`.
- KAC — Kaiser Anti Cheat (`server/kac/`, `docs/kac/`): o cliente só pede, o servidor decide. Qualquer comando ou
  mensagem nova passa por validação no servidor e confere o dono pela conexão, nunca pelo payload. Riscos abertos em
  `docs/kac/KAC_THREAT_MODEL.md`; ataques reproduzidos em `server/kac.test.ts`. O snapshot nunca cita o que o jogador
  não vê (nem id de alvo, nem base de voo). Os ids são embaralhados por partida (KAC-06): nunca ordenar por id para
  dizer "mais antigo"; usar a ordem de `Simulation.entities`. Nenhuma punição automática: ver `docs/kac/KAC_ENFORCEMENT_POLICY.md`.
- Painel de números (`docs/PAINEL_DE_NUMEROS.md`): `/painel#<STATS_TOKEN>` no site chama `GET /stats` de cada região
  (Bearer, só agregados): contas, online, partidas do dia e duração média. `GET /stats/details` (feedbacks e últimas
  partidas com os comandantes) só abre com a chave de detalhes, guardada no código só pelo hash.
  19/12 (2.5.8): abas, gráficos SVG (`ui/screens/panel/charts.tsx`), CSV e `GET /stats/insights` (`server/insights.ts`:
  tendência de 30 dias, retenção D1/D7/D30, partidas por modo/motivo/país, saúde técnica do `client_diag`), só com a chave de detalhes.
  24/12: virou o **Kaiser Analysis Panel** (KAP, `docs/KAISER_ANALYSIS_PANEL.md`): motor puro em `server/kap/` (`analyze.ts`, `rules.ts` = sinal → causa,
  `stats.ts`), campo `kap` do `/stats/insights`, telas em `ui/screens/panel/`; contexto e passos em `device.ctx`, quedas e jornada como `client_diag` `perf` com
  `ev`, último aviso em `POST /diag`. Sem migração. Certeza alta só com prova.
  27/12 (3.3.1, seção 4 do doc): por que o novato para (`at`/`idle`/`gap`/`fps` no `play`, fim `gone`, pergunta única no menu em `StopQuestion`/`lib/stopAsk.ts`, `ev: 'why'`). Pilha minificada: `npx tsx scripts/kap-decodifica.ts "<arquivo.js:l:c>" --versao X`.
- KNPS — Kaiser Network Performance System (`server/knps/`, `src/net/netStats.ts`, `docs/knps/`): compressão do
  WebSocket, fila de saída limitada (só snapshot é descartável), snapshot extra no tick da ordem e painel de conexão.
  Várias regiões (KNPS-08): `KNPS_REGION*` no servidor e `VITE_GAME_SERVERS` no cliente; a letra da região abre o
  código da sala. Nada do KNPS muda regra ou velocidade para um jogador. Medir com `npx tsx scripts/knps-baseline.ts`.
  Snapshots delta (`shared/net/delta.ts`, 15/11): o servidor manda só o que mudou e o `GameClient` remonta o snapshot
  inteiro (campo novo no snapshot: nada a fazer, a não ser que seja "só quando muda" como território, aí vai em
  `TRANSIENT`); sem compressão no WebSocket, o servidor comprime (`inflate` no hello). 21/11 (`docs/knps/KNPS_BINARIO_CAMERA_RETOMADA.md`):
  tropas em binário (`shared/net/wire.ts`, `hello.bin`), leitura num Web Worker, envio por área da câmera (`view`; só muda a
  frequência, nunca a névoa) e reconexão com a diferença desde o último ponto de retomada (`hello.resume`). Interpolação em
  `src/game/net/interp.ts` (no ritmo real de chegada); mísseis e aviões pela trajetória (`at/dur`, `vx/vy`) no relógio
  estimado do servidor (22/11, `docs/knps/KNPS_TRAJETORIAS.md`). Banda de partida pesada: `npx tsx scripts/knps-banda.ts`; ver `docs/knps/KNPS_DELTA_E_FLUIDEZ.md`.
  27/12 (3.3.1, `docs/knps/KNPS_COLUNAS_E_DIFERENCAS.md`): diferença por dentro dos campos (`shared/net/patch.ts`: `national` e `n` do delta) e tropas em colunas,
  só para quem diz `hello.wire: 2`; formato novo pede outro número, nunca mudar o 1 nem o 2.
  Fase 0 de 13/12 (`docs/knps/KNPS_FASE0_13_12.md`): 5 problemas com evidência (ordens perdidas nas quedas curtas,
  salvamento que trava o laço, `national` só na virada do dia, laço por sondagem, medições que faltam) e o plano;
  linha de base em `npx tsx scripts/knps-fase0.ts ordem|nacional|trafego|salvamento`.
  Fase 1 (13/12, seção 8 do mesmo doc): `/health` → `knps` com ordem → resultado (`orderP50Ms/P95/Max`), maior atraso
  do laço, fila de saída (`queueP95Bytes/MaxBytes`) e mensagens barradas pelo ritmo (`rateLimitedMsgs`); painel de
  conexão com "Ordens não enviadas" (`NetStats.orderUnsent`). Só mede; validar em produção depois de publicar.
  Fases 2a, 2c, 3 e 5 (13/12, seção 9; a 2b, a 4 e a 6 não serão feitas): orçamento e pesquisa voltam no tick seguinte;
  `Simulation.serialize` sem cópia e gzip fora do laço (`encodeSaveAsync`); ordens `cmd`/`national` com `seq` (o
  servidor ignora repetida, `Room.freshOrder`; `orders_seen` na volta; o `GameClient` reenvia até 10 s e avisa as
  vencidas; drone e batalha local não numerados); reconexão com espera ±20%.
  28/12 (3.5.4): a Refinaria pode gerar energia (`Building.generating`, `REFINERY_POWER`); para saber se um prédio é fonte da rede, usar `isPowerHub`, nunca só `POWER_GEN`.
- Construtores (`BUILDERS`, `docs/CONSTRUTORES.md`): toda obra usa até 4 cidadãos (25% da velocidade cada; sem nenhum,
  para). Testes de regra antigos rodam sem eles (`shared/test/setup.ts`), como a rede elétrica.
- Caixa do país (`shared/strategic/treasury.ts`, `docs/CAIXA_DO_PAIS.md`): `works.fundUsd` recebe produção, impostos
  (cidadãos e lotes) e comércio e paga exército, energia, prédios, estradas e as áreas do orçamento todo dia; nunca
  fica negativo (sem saldo, as áreas são cortadas). Sem dívida pública: guerra, contato, ajuda e operações saem do
  caixa em dias de `dayUsd` (`CAIXA_DAYS`). Preços em US$ sobre base fixa (`PRICE_BASE_USD`).
- Orçamento do país do mapa (`shared/strategic/areas.ts`, `docs/ORCAMENTO_DO_PAIS.md`, 16/11): áreas de 50% a 150%
  (Defesa, Infraestrutura, Educação, Saúde, Segurança, Pesquisa, Assistência) com custo por dia e efeito no teatro;
  impostos R/C/I no topo do painel; PIB e aprovação vêm do mapa. Todos os países começam iguais (sem dados reais; a
  "Escala real" saiu); só os países de fora usam dados reais, e só para o tamanho na diplomacia. A macroeconomia antiga
  (inflação, déficit, `budget` em % do PIB) só roda nos países de fora; no mapa, `budget` é derivado das áreas.
- Comércio (`shared/sim/trade.ts`, `docs/COMERCIO.md`): anúncios entre as nações da partida (venda simples ou contrato),
  rota por rodovia/estrada, porto ou aeroporto, cargas atacáveis por quem está em guerra com uma das partes e pagamento
  só na chegada; mercado mundial de reserva. Rodovia (`HIGHWAY`): sai da fronteira sem engenheiro, só pela terra
  neutra (nunca no território de outra nação), não leva energia e acelera cargas, caravanas e tropas. Estradas e
  rodovias inimigas são alvo militar só por ordem do jogador (`attack_road`). Estrada liga pela quina (`ROAD_STEPS`; pista diagonal no
  `RoadLayer`) e atravessa rocha em túnel (`isTunnel`, 3× o custo, sem zoneamento; 23/11, `docs/ESTRADAS_ENGENHARIA.md`). Célula com
  saída pela quina é uma faixa contínua (`RoadLayer.ribbonTile`, mesmo corte da reta, emenda em esquadro; 16/12); com duas saídas, curva suave (`curveTile`, 2.0.9). Na costa e na ilhota o chão sob a estrada vira aterro
  (`render/roadBed.ts`, `TerrainHandle.levelRoads`) e a estrada assenta na malha desenhada (`heightAt`, `GameRuntime.surfaceHeight`; 1.8.38).
- Cidades e conhecimento (`shared/sim/cities.ts`, `KNOWLEDGE`, `docs/CONHECIMENTO_E_CIDADES.md`): cada construção pertence
  ao QG ou prefeitura mais próxima; `perCity` limita escola, universidade e as produções da era 3. Pesquisas custam
  US$ + conhecimento.
- Zoneamento (`shared/sim/zoning.ts`, `docs/ZONEAMENTO.md`): zonas R/C/I junto às estradas; lotes privados não são
  entidades (ocupam a grade com `LOT_OCCUPANT`), crescem pela demanda de cada cidade, pagam imposto e gastam energia.
- Clima e dia/noite (`shared/sim/climate.ts`, `docs/CLIMA_DIA_NOITE.md`) são só visuais, exceto a usina solar.
- Marinha (`docs/PARTIDAS_MAIORES_E_MAPAS.md`): L402, fragata, cargueiro, submarinos, porta-aviões e pesqueiro saem do Porto
  (o pesqueiro é civil e automático: pesca e traz comida, até 3 por porto; `FISHING`),
  só andam na água (`Grid.naval`), têm tripulação (`crew`), pesquisa nacional (`requiresTech`) e carga por classe
  (`cargo`). Quem atinge quem fica em `shared/sim/targeting.ts` (submarino só por submarino). A carga sai do mapa e
  só o dono a vê no snapshot. Mísseis têm alcance por lançador e miram qualquer ponto fora da própria fronteira que o país já tenha explorado (`Simulation.explored`); a ogiva nuclear na água levanta um tsunami que atinge navios e costas de todos (`shared/sim/tsunami.ts`).
  No Arquipélago não há pontes: o contato é por navio e avião (C-5 com paraquedistas).
- Diplomacia no mapa (`docs/DIPLOMACIA_NO_TEATRO.md`): contato entre nações do mapa só depois do encontro (`nations_met`;
  sem ele, nada de guerra, pacto ou comércio); modo time (aliança fixa, vitória do time; `Simulation.teams`/`winners`);
  sem times, pactos de não agressão e alianças entre quem está no mapa (`PACT`, `pactHooks`, convites `PactOffer` para humanos,
  bots avaliam na hora), custo ao firmar e indenização ao romper; aliados têm visão compartilhada, `aid_ally` e `trade_gift`
  (frete por caminhão, navio ou avião). Depois de uma eliminação, se só sobram pactuados, os pactos caem e a guerra volta.
- Alertas e HUD (`docs/ALERTAS_E_HUD.md`): evento `world` (guerra, era, nuclear, Grande Projeto) vai a todos, sem
  posição; sob ataque toca sirene e pulsa no minimapa; HUD compacta (21/11): roda de ferramentas no canto de baixo à
  direita (`ToolWheel`, com o Construir (B)) e painel de comando só com seleção; comando `demolish` (nunca o QG; a prefeitura pode, 16/11). Prefeitura pode ir em terra neutra com tropa ou navio próprio a até 8 células (colônia, `CITY.colonyRangeCells`).
- Combustível (`FUEL`, `docs/COMBUSTIVEL_E_CORRECOES.md`): veículos e navios gastam petróleo ao andar (o Combustível da
  Refinaria sai primeiro); sem nenhum, andam a 50%. Testes de regra antigos rodam sem ele (`shared/test/setup.ts`).
- Efeitos gravados (`public/sfx/`, `assets/sfx/CATALOGO.md`, `SAMPLES` e `LEVELS` no `AudioService`): quase todo o
  combate toca gravações (sem o arquivo, cai no sintetizado), mais guerra ao longe (`warAt`), energia desligando
  (`powerDown`), sirenes (aviso de ataque e silo armado), vento ambiente, chuva, vento de neve e o trabalho dos prédios
  (`PRODUCTION_SFX`) em loop e o ronco da salva (`rocketSalvo`).
  Tripulação do tanque sob ataque (2.5.7, `tankCrew`): rara de propósito (4 min + 25%), no lugar do aviso do assessor quando toca.
  Lote novo: guardar e catalogar, recortar em `scripts/sfx-preparar.py`, ligar no `SAMPLES` e calibrar o ganho contra o
  sintetizado; o que ainda falta gravar está no fim do catálogo.
- Trilha sonora (`public/music/`, `docs/TRILHA_SONORA.md`): 4 faixas trocadas por estado de ameaça (`threat.ts`) com crossfade de
  3–5 s no `AudioService`; a música vai limpa, sem compressor nem filtro (2.0.2, `musicMaster`, limitador só na saída), ducking leve só em eventos grandes; tecla M silencia só a música.
  Mapa Deserto (1.8.48): trilha própria de 5 faixas (`MUSIC_SETS.desert`, `setMusicTheater`), com emenda e laço por segue (`tail` = finalzinho mudo, `loopTrack`).
  Grande Guerra (24/12): sete faixas próprias (`MUSIC_SETS.epoch`: 4 de construção, 2 de combate que revezam, 1 de ataque massivo).
  Menu (27/12, 3.3.0): laço próprio em 12 pedaços FLAC (`public/music/menu/`), tocado por `src/ui/menuMusic.ts` em todas as telas fora da partida, nunca pelo `AudioService`.
- Guia do Comandante (PDF, `docs/guia/README.md`): português, inglês e espanhol (`docs/GUIA_DO_JOGADOR*.pdf`, cópias em
  `public/guia/` baixadas pelo botão do Manual). Mecânica nova: atualizar `guia.html` e as partes `en/` e `es/` e regenerar os três.
- Partida contra a IA no navegador (`server/local/`, `docs/PARTIDA_LOCAL.md`, 22/11): o mesmo código do servidor roda num
  Web Worker (endereço `local:` no `GameClient`, `src/net/localMode.ts`); substitutos de `node:*` só no build do navegador
  (`vite.config.ts`). Código novo no servidor que use módulo do Node fora de `node:crypto/zlib/fs/path` quebra o worker:
  ver o build. Resultado vai ao remoto (`local_match`) com `verdict = 'local'` (não vale em ranking).
- Servidor de jogo (22/11, `docs/DEPLOY_RAILWAY.md`): principal no Railway (endereço em `src/net/servers.ts`), Render free de
  reserva (`VITE_GAME_SERVER_URL` da Vercel), alternância automática em `src/net/failover.ts`.
- Apoio e comunidade (22/11): caixa do Patreon no menu (`SupportCard`, `PATREON_URL`), botão e convite do Discord
  (`DiscordInvite`, `DISCORD_URL`). Recompensas do Patreon nunca dão vantagem na partida.
- Idiomas (`src/i18n/`, `docs/IDIOMAS.md`): o código segue em português; `en.ts`/`es.ts`/`fr.ts` traduzem o texto da tela
  (escolha no menu, ou região pelo IP via `api/geo.js` da Vercel; francês desde 2.5.11). Texto novo na interface: acrescente a tradução nos três
  dicionários; `npx tsx scripts/i18n-faltando.ts` lista o que falta. Chat e nomes de jogadores ficam com `translate="no"`.
- Tutorial (`docs/TUTORIAL.md`): modo de sala `tutorial` (sem lobby, 3 nações, IA parada); roteiro em `shared/tutorial/script.ts`,
  diretor no servidor (`server/tutorial/Director.ts`) e painel/destaque no cliente (`TutorialOverlay`, âncoras `data-tour`).
  Botão novo citado no roteiro precisa de `data-tour`; texto novo do roteiro vai nos dicionários en/es e na narração
  (`scripts/narracao-preparar.py`).
- Escala (`docs/ESCALA_DA_SIMULACAO.md`): busca de alvo e separação das unidades usam a grade espacial
  (`shared/sim/spatial.ts`) com resultado idêntico à busca completa; ao mexer em combate ou movimento, rodar
  `npx tsx scripts/sim-escala.ts hash` antes e depois (só muda se a regra mudou) e `bench` para o custo do tick.
- Quedas e reconexão (`docs/QUEDAS_E_RECONEXAO.md`, 20/11): só a conexão atual do jogador conta como queda; entre
  humanos a queda pausa (`DISCONNECT_POLICY`) e o prazo é `RECONNECT_GRACE_PVP_MS`; falha passageira do Supabase fecha
  com 1013 (o cliente tenta de novo), nunca `auth`. Motivos das quedas em `matches.report.connection`. O navegador manda
  `client_diag` (gráficos perdidos, página que morreu na partida, erros; tabela `client_diagnostics`) e liga o modo leve sozinho.
  16/12 (1.8.36): FPS por partida no `client_diag` tipo `perf` (`lib/frameMeter.ts`; ao sair e a cada 10 min, com ping)
  e análise das quedas na seção de 16/12 do doc.
  22/12 (2.6.1, seção do fim do doc): sinal de vida na chegada da mensagem, um snapshot por quadro (`mergeSnapshots`), 20 s de
  silêncio no servidor (`DEAD_SILENCE_MS`), partida contra a IA salva em vez de derrota (`Room.autoSave`), níveis de colapso
  (`collapseFloor`), `lib/domGuard.ts` + `ErrorBoundary` contra o tradutor do navegador (partida com `notranslate`).
  24/12 (seção do fim do doc): troca de servidor só com sondagem dos dois (`pickServer`), partida salva com dono (`RoomSave.host`, 4010),
  queda curta em silêncio (`quietMs`), vaga guardada na sala de espera (`sweepLobby`), `ConnectionAlert`. Aviso novo do servidor: traduzir também.
  26/12 (última seção do doc): sem ninguém conectado a partida espera 10 min (`reconnectAwayMs`) e quem volta entra direto; cada queda é gravada na hora
  (`Room.noteCut`, `server/kap/dropNotes.ts`, `ev` `cut`/`back` no `client_diagnostics`; só o servidor grava).
  30/12 (3.10.4, última seção do doc): imagem 3D guardada pelo `ContextGuard` (`perf/contextGuard.ts`): escondido, o jogo solta a placa e a pede na volta; o que a placa desenha uma vez só
  precisa ser refeito em `GameRuntime.rebuildAfterLoss`; 3D recusado tenta de novo sozinho (`GameScreen`).
- Lote de 23/11 (`docs/LOTE_23_11_ESPIAO_EVENTOS_RANKING.md`): espião (`UNITS.spy`, furtivo em `canSee`, sabotagem
  `spy_sabotage`, fila do inimigo por `spyIntel`), visão da rede elétrica (`PowerGridLayer`, `PlayerPower.nets`) e
  alerta de apagão (`PowerAlert`), eventos globais (`shared/strategic/globalEvents.ts`, opção da sala `globalEvents`),
  ranking mensal (`GET /leaderboard`, `RankingScreen`) e convite `/sala/CÓDIGO` (`lib/invite.ts`).
- Partidas salvas pelo jogador (24/11, `docs/PARTIDAS_SALVAS.md`, seção "Salvar e sair"): "Salvar e sair" no menu de
  pausa (entre humanos, todos aceitam), chave `~CÓDIGO` na mesma loja das partidas em andamento (sem migração), lista
  "Partidas salvas" no menu, reaberta pausada até todos voltarem (`Room.awaitingAll`), 30 dias e 5 por jogador.
- Chat e voz (`docs/CHAT_E_VOZ.md`, 05/12): abas Todos/Aliados (Time) com filtro no servidor (`Room.chat`); voz por WebRTC
  em malha com sinalização pelo servidor (`voice_*`, `Room.sameVoice`, `src/net/voice.ts`), só STUN (sem TURN).
- Capital ocupada e domínio terrestre (`CAPITAL`, `docs/CAPITAL_E_DOMINIO_TERRESTRE.md`, 05/12): QG e prefeitura só caem
  com infantaria inimiga a até 6 células (nuclear, míssil e avião deixam com 1 de vida); QG caído com o país ainda lutando
  dá 3 min para retomar (`fallenUntil`, `capitalLeft` no snapshot, faixa `CapitalAlert`). Testes antigos rodam sem a regra.
- Reparo por cidadãos (`REPAIR`, `docs/REPARO.md`, 05/12): civis selecionados + botão direito num prédio próprio danificado
  (até 4, como os construtores; comando `repair`, `updateRepairs`); custa 1/4 do valor do prédio; campos do snapshot só do dono.
- Minas terrestres (`shared/sim/mines.ts`) não são entidades: o snapshot envia só as do dono e as já detectadas
  (`MineSystem.visibleTo`). O satélite do Programa Espacial revela o resto do mapa, mas nunca as minas.
- Infantaria, efeitos de imagem e placa de vídeo (`docs/INFANTARIA_EFEITOS_E_GPU.md`, 06/12): soldados articulados em
  `render/models/soldiers.ts` (tronco, braços com arma, coxa e canela em lote; pose por quadro em `UnitVisual.poseSquad`;
  material `unitPartMaterial` com `OBJ_INSTANCED`); efeitos escolhidos pelo jogador (`imageFx`, `resolveFx`, `PostFx`,
  `FinishPass`); todo contexto WebGL pede `'high-performance'` e `lib/gpuInfo.ts` avisa da placa integrada (19/12, 2.5.1: cartão
  `GpuSlowAlert` quando a partida fica abaixo de 40 FPS na integrada, `lib/slowGpu.ts`, seção do fim do doc).
  07/12 (1.8.7): marcha sem pulo (`SQUAD_STRIDE`, perna de apoio por cinemática inversa; teste "marcham sem pular") e
  armas com referência de forma real (HK416 `hk416`, CZ BREN 2 `bren2`, RPG-7 `rpg7`, 1 m ≈ 0,61).
  13/12: bonecos de formas lisas (tubos e elipsoides de `render/models/sculpt.ts`; equipamento de quinas) e BREN 2 refeita
  pela foto; triângulos por esquadra em `npx tsx scripts/tris-tropas.ts` (padrão ~5,4–6,2 mil; seção 5 do doc).
  Animação (13/12, seção 7): `render/squadGait.ts` (passada pela velocidade, pé plantado por IK, molas), pé como peça
  própria (`LEG`) e mola da arma por tipo (`WEAPON_PROFILES`); teste "marcham sem pular e sem escorregar o pé de apoio".
  14/12 (seção 8): **soldados sem rosto** (decisão de arte; nunca desenhar olho, boca ou pele; exceção: as três pessoas da abertura) com máscaras e coberturas
  em `render/models/headgear.ts`, uma aparência por posição da esquadra (`lookFor`, `soldier(..., slot)`), primitivas e
  material por superfície em `render/models/soldierPrims.ts` (`paint`, `finishSoldierPart` → `aSurf` no `unitPartMaterial`).
  Espião com andar furtivo (`stealth`, `gaitFor(v, out, stealth)`) e chapéu no tamanho da cabeça.
  Padrão novo dos soldados (19/12, 2.5.14, `docs/SOLDADO_PILOTO.md`): todos os militares a pé e os recrutas, facetados
  (`finishSoldierPart` `facet`) e camuflados (`camo` → `aCamo`, `withCamo`), em `render/models/pilotSoldier.ts` (`pilotTorso`
  com colete e `extras` da tropa, `pilotArms`, `pilotLegs`, `pilotHead`); espião e cidadãos só facetados.
  Veículos no padrão novo (19/12, `docs/TANQUE_PILOTO.md`; motor parado com balanço lento desde 2.5.15, `VehicleMotion.vibration`): tanque, Tanque Moderno, blindado, artilharia, lança-foguetes e
  antiaérea, em todas as eras, em `render/models/pilot*.ts` sobre o kit `render/models/vehicleKit.ts` (chapas facetadas,
  esteira por `trackSpec`, pneus `tire`, camuflagem com escala no `aCamo`, `eraUnitCamoMaterial`; torre e canhão com
  `raised`, rodas e elos com `'gear'`; vidro de tropa e veículo em `unitGlassMaterial`, sem as vidraças dos prédios); cada um devolve um `PilotVehicle` que o `pilotUnit` transforma no modelo.
  Balanço lateral da arma na marcha (19/12, 2.5.9): mola `man.sway` na fase da troca de apoio, peso da arma, `SWAY` no `UnitVisuals`.
  Cidadãos e recrutas (13/12, seção 11) usam o mesmo rig em lote (`render/walkers.ts`, `WalkerBatch`; `civilianMotion`,
  `recruitMotion`): o civil anda solto (braços balançando), o recruta marcha; teste `src/test/caminhantes.test.ts`.
  Armas refeitas (13/12, seção 9) em `render/models/weapons.ts`: BREN 2 e HK416 pelas fotos e lança-rojão de desenho
  próprio (`launcher`, não é mais o RPG-7); material por superfície (`gunmetal`, `polymer`, `grip`, `lens`); mãos e
  boca no mesmo lugar (teste `src/test/armas.test.ts`).
  Acabamento (13/12, seção 12): ombro em capa, braço afinando, pescoço (`HEAD_LIFT`), bolso e joelheira, bolsa no cinto.
  Rig (13/12, seção 10): braço e antebraço em ossos com IK (`render/armRig.ts`, `poseArm`; pulso preso na peça da arma,
  ossos de tamanho fixo), cabeça própria no pescoço (`NECK`, `headPart`), quadril que divide o giro da mira, passos ao
  virar no lugar e `personaOf` (variação por soldado); teste `src/test/bracos.test.ts`.
- Indicadores de dano (19/12, 2.5.2; 2.5.4): barra de vida em cápsula num shader só (`HealthBar`: SDF com `fwidth`, corre, rastro
  do golpe, pulso que engrossa, marcas a cada quarto, discreta parada e inteira com `focus` = seleção, `kill` esvazia na queda).
  Os números de dano flutuantes saíram na 2.5.4 (pedido do responsável). Só visual: nunca lê nem muda a regra do dano.
  Placa da tropa (2.5.5, desenho do responsável; `render/UnitPlate.ts`): cursor + seleção de até 3 tropas (navios também
  desde 2.5.6, quando a barra fina das tropas saiu: `hp.suppressed` sempre), até 4
  placas, tamanho fixo em px; quadro em canvas (redesenha só quando o texto muda), barra no shader lendo a `HealthBar`
  da tropa (`suppressed` esconde a fina), ícone em silhueta `unitIcon` (`Thumbnails.ts`); `GameRuntime.updatePlates`.
- Disparos (19/12, 2.5.2): cada soldado atira da boca da própria arma no quadro do próprio coice (`UnitVisual.fireSquad`,
  `SoldierPose.muzzle`; sem pose por 0,6 s, sai pela boca da esquadra); clarão em pétalas cruzadas no eixo do cano + estrela
  (`Effects.muzzleFlash`, `brake`/`smoke`); coice do veículo em molas pelo rumo do cano (`shotKick`, `hullPitch/hullRoll`,
  `turretRock`) e cano que corre para trás em ~45 ms. Teste em `src/test/disparo.test.ts`. Só visual.
  22/12 (2.6.3): coice mais forte (`WEAPON_PROFILES`, rajada por tiro `BURST_KICK`, `hullSlide`, `JOLT` do obuseiro).
- Voo dos tiros (`shared/sim/ballistics.ts`, `docs/VOO_DOS_TIROS.md`, 2.6.2): o dano entra na chegada do projétil (`launchShot`/`updateShots`),
  com as mesmas velocidades que o cliente desenha; mudar a velocidade só ali.
- Som e fogo (`docs/SOM_FLARE_E_INCENDIO.md`, 08/12, 1.8.8): tiros e explosões tratados pela distância (`combatPost`:
  ar, reverberação, eco `echoBus`, atraso e subgrave; o `combatGlue` desfaz o ganho automático do compressor do Web Audio),
  flare nos clarões (`Effects.lensFlare`) e prédios abaixo de 60% da vida pegando fogo (`render/FireLayer.ts`, luz própria
  e reflexo na água por `fireUniforms`). Só visual e som.
- Torneio diário (`docs/TORNEIO_DIARIO.md`, 07/12): partida marcada às 20h de Washington (`shared/tournament.ts`, fuso por
  `Intl`), inscrição pelo cartão do menu (`TournamentCard`), sala aberta 15 min antes, salas de até 4 e início automático às 20h05
  com bots Fácil/Normal e vitória só por eliminação (`server/tournament.ts`, `Room.beginTournament`); até 20h12 quem chega
  assume um bot (`Room.takeOverBot`); sala do torneio sem anfitrião nem entrada por código. Inscrições em
  `tournament_signups` (aplicada em 07/12; com o banco fora do ar, ficam na memória do servidor).
- Lote de feedback de 06/12 (`docs/FEEDBACK_06_12_VEICULOS.md`, 1.8.4): peças de modernização assentadas por sondagem
  (`EquipmentFit` no `UnitVisuals`), blindado/artilharia/antiaérea refeitos, W A S D Q E só da câmera (`CAMERA_KEYS`; rede
  elétrica em P), lote nunca na célula que a estrada diagonal corta (`crossedByDiagonal`), espião articulado e cogumelo
  nuclear em anel que rola (`NuclearBlast`).

- Água interativa (`docs/AGUA_INTERATIVA.md`, 14/12): ondas num modelo único (`render/water/waves.ts`, gera o GLSL) e
  consulta do jogo em `waterField` (`WaterField.height`, a mesma onda desenhada; teste em `src/test/agua.test.ts`);
  navios flutuam por sondagem do casco (`ShipFloat`), esteira e anéis num mapa de espuma (`FoamField`), borrifo,
  coluna, bolhas, torpedo e explosão submersa em `WaterFx`; explosão rente ao chão no mar vira explosão na água
  (`Effects.water`). Só visual. Depuração: `localStorage.ncWaterDebug = '1'` (só dev).
  13/12 (seção 11): grupos de ondas (`WATER.groups`, mesmo fator na CPU e no GLSL), rajadas e noite no shader, cascos
  que empurram a água (`shipsGlsl`, `markShip`; no GLSL use `sq()`, nunca `pow()` de base negativa), espuma em renda e
  impacto de míssil no mar (`WaterHook.strike` → `WaterFx.strike`: clarão na água, coluna em lóbulos, `impact`/`collapse`,
  névoa em `Effects.mistField`).
  19/12 (2.5.3): a espuma deixou a renda de células; são placas lisas com domínio torcido (`fbm`) e véu na espuma densa,
  limiar alto (pouca espuma por padrão).
- Reforma naval (`docs/NAVIOS_REDESENHO.md`, 14/12): cascos em seções (`render/models/navalKit.ts`, `shipHull` com
  `Lines`: proa, flare, tosamento, popa, quina furtiva, tumblehome) em vez do polígono extrudado; material por superfície
  (`hull`, `deck`, `antifoul` no `SURFACE`, `withSurf` no material naval); perfis de movimento por classe
  (`SHIP_PROFILES`, `shipClass`), guinada com inércia (`UnitVisual.drawnFacing`: use-o, não `facing`, em tudo que sai do
  navio), mergulho em smoothstep e luzes de navegação (`navLights`) à noite. Teste em `src/test/navios.test.ts`.
- Força aérea (`docs/FORCA_AEREA_REDESENHO.md`, 13/12): aeronaves em `render/models/aircraft.ts` sobre o kit
  `render/models/aeroKit.ts` (fuselagem por seções, asa com perfil, pintura por face); `airframe(kind)` dá camadas, trem
  e âncoras (bocais, ponta da asa, deriva, `gearDrop`), e a `AirLayer` usa só as âncoras. Voo por classe em
  `FLIGHT_PROFILE`; o C-5 (`airlifter`) tem modelo próprio. Teste em `src/test/aeronaves.test.ts`.
  **Air Update (22/12, 2.7.0, `docs/AIR_UPDATE.md`):** modelos com peças móveis (`models/airKit.ts`, `AirPart`), voo em
  `render/airRig.ts` (`steer`: rola antes de virar; `AirRig`: superfícies, trem, portas), pouso em curva que o cliente termina
  depois do servidor (`ghost`), +15% de velocidade e paraquedas em `render/parachute.ts`. Teste em `src/test/voo.test.ts`.
- Centro de Comando (`docs/CENTRO_DE_COMANDO.md`, 14/12): 1850 de vida; modelo próprio em `render/models/hq.ts`
  (pódio, alas, bloco central, torre de comando, mastro); peças de era e módulos de melhoria usam `HQ_ANCHORS` e
  `onPodium`, nunca a amostragem do telhado. Teste em `src/test/hq.test.ts`.
- Fogo, explosões e flare (`docs/VFX_FOGO_EXPLOSOES.md`, 13/12, 1.8.15): partículas em malha instanciada
  (`render/vfx/ParticleField.ts`, `Effects.fire`/`smokeField`), explosões por preset (`vfx/explosions.ts`,
  `Effects.burst`; prédio pelo tamanho, veículo e aeronave pelo tipo), fogos que ficam depois (`FireLayer.ignite`),
  vento (`vfx/wind.ts`), ar quente no `FinishPass` (`vfx/heat.ts`) e flare de lente do silo e do espaço
  (`vfx/LensFlares.ts`, `Effects.flares.feed` a cada quadro; sem renovação, apaga). Só visual; teste em `src/test/vfx.test.ts`.
  16/12 (1.8.31, seção 7): fogo de prédio só em superfície do modelo (`vfx/fireAnchors.ts`, `FireSite.anchors`; nunca
  pela altura do tipo), fogo descendo no desabamento (`BuildingCollapse.follow`), fogos no chão sobre o apoio real
  (`FireLayer.support`, carcaça `WRECK_SINK`), poeira separada da fumaça (`Effects.dust`, `ParticleField.impulse`) e
  flare `blast` nas explosões grandes; teste em `src/test/fogoApoio.test.ts`.
- Veículos motorizados (`docs/VEICULOS_ANIMACAO.md`, 14/12, 1.8.21): `render/vehicleMotion.ts` (perfil por classe em
  `VEHICLE_PROFILES`, `vehicleClass(type, era)`; rumo com inércia, chassi em molas sobre o plano do chão, suspensão por
  roda, esteira por lado, esterço e vibração), aplicado pela `UnitVisual` (`vm`, `drawnFacing` dos veículos é o rumo
  desenhado) com o chão do mapa (`GameRuntime.vehicleGround`, `wireUnit`) e poeira (`Effects.vehicleDust`). Rodas de
  apoio, motriz e tensora são peças com pivô no eixo (`UnitMotion.wheels[].kind`), elos por lado (`treads.links`).
  Motorista (1.8.24): a posição desenhada dirige atrás da simulação (vira e depois anda, `VehicleMotion.drive`,
  `pose.x/z`); tiro e clique usam `UnitVisual.drawnXY`. Só visual; teste em `src/test/veiculos.test.ts`.
  1.8.35: recuo do lança-foguetes uma vez por alvo (`Unit.fled`; "Parar" = `Unit.hold`, sem recuo) e empurrão curto
  ajeitado no lugar no desenho (`NUDGE_*`).
- Vaga de carga e formação (`docs/GARAGEM_E_FORMACAO.md`, 14/12, 1.8.22): o caminhão da caravana é desenhado numa vaga
  (`render/caravanDock.ts`, `dockPose`; modelo `loadingBay`) numa célula livre ao lado da estrada que encosta no QG ou na prefeitura (`chooseBay`, `Dock.roads`/`free`; sem chão livre, sobre a estrada; 1.8.27), nunca dentro do
  prédio; a simulação segue do centro ao centro. Recrutas formam no lado livre do quartel (`formationSlots`); civis nunca andam em linha reta sem caminho e desviam
  dos lotes do zoneamento (`Grid.blocker`, 1.8.23). Só visual.
- Fábrica de veículos (`docs/FABRICA_DE_VEICULOS.md`, 14/12, 1.8.25; 3×3 células desde 1.8.27): modelo pela imagem de referência do responsável
  (`FACTORY_BAY`, `FACTORY_TEETH`; módulos com as constantes `FAC_*` de `upgradeModules.ts`), portão de enrolar
  (`BuildingModel.shutter`, `BuildingVisual.setProducing/openShutter`) e o veículo produzido saindo por ele
  (`GameRuntime.rollOutOfFactory` → `UnitVisual.rollOut` → `VehicleMotion.rollOut`). Só visual.
- Dano nos prédios (`docs/DANO_EM_PREDIOS.md`, 15/12, 1.8.28): deterioração a cada 25% de vida perdida
  (`render/buildingDamage.ts`, `damageStage`), assentada no lado dos impactos vistos (`BuildingVisual.noteHit`, raio
  contra o modelo) e variação pela semente do prédio (`seedOf`/`rngOf`); um prédio monta por quadro (`damageBudget`).
  1.8.29: pedaços com física (`render/vfx/RubbleField.ts`) e desabamento com ruína (`render/vfx/Collapse.ts`, seções 5–6).
  1.8.32 (seção 7): apoio dos pedaços pela superfície real (`vfx/surfaceField.ts`, `BuildingVisual.surfaceAt`; `Ground(x, z, y)`
  só conta o que está embaixo), pedaço parado que volta a cair, deslize e rolamento, poeira e lascas no choque.
  1.8.33 (seção 8): raios contra o prédio pelo colisor do modelo (`vfx/modelCollider.ts`, `BuildingVisual.collider`;
  nunca o `Raycaster` do three.js no dano, no fogo ou na grade) e um estágio de dano por quadro.
  2.0.5 (seção 9): só do Alto para cima (`GraphicsProfile.destruction`); no Mobile/Baixo e no Equilibrado o prédio some na explosão.
  Só visual; testes em `src/test/danoPredios.test.ts` e `src/test/destruicao.test.ts`.
- Arquitetura do mapa Deserto (`docs/ARQUITETURA_DO_DESERTO.md`, 16/12, 1.8.39): só no Deserto, cada nação segue uma
  tradição inteira, o Golfo Pérsico (vaga par) ou a tajique (vaga ímpar) (`render/models/desertStyle.ts`, `traditionFor`);
  casa, residencial, prefeitura, quartel, mercado, os lotes residenciais e (1.8.44) Centro de Comando, armazém, fazenda, escola e hospital ganham modelo próprio (`buildingModel(..., tradition)`,
  `LotLayer`). Nada religioso, nenhuma escrita, nenhum clichê, nunca misturar as duas; prédio novo entra com modelo
  próprio, nunca enfeite colado num modelo ocidental. Paisagem (1.8.41, `render/desertScape.ts`): dunas, cascalho, sal e
  oásis no shader do chão, tamareiras e vegetação seca (`desertDecor`) e céu de poeira (`DESERT_SKY`, `applySkyTheme`).
  Areia (1.8.43, `render/sandField.ts`): crateras, sulcos e pisadas num campo que o vento apaga (normal no shader do chão; `flush` nunca manda faixa maior que uma linha, 2.0.4),
  areia jogada nas explosões e atrás das rodas (`Effects.sand`, `sandBurst`) e o visual do Deserto Ocidental egípcio (calcário, `DESERT_SEA`).
  Uniforme de deserto da infantaria (1.8.46, `setSoldierTheater`, `DESERT_UNIFORMS`, `desertLook`): genérico, sem nada de país real.
  Fábrica de Veículos e Centro de Pesquisa Militar (2.0.9, `render/models/desertDress.ts`): mesmo desenho, só tom de sol e peças de clima.
  Centro de Comando no Futuro Próximo (2.5.2, `render/models/desertFuture.ts`): tradição + técnica nova, `buildingModel(..., era)`,
  tom `BodyTone` `desert` e peças de era pelos pontos do modelo (`BuildingModel.eraAnchors`, `DESERT_HQ_ANCHORS`), nunca `HQ_ANCHORS`.
  Cidadãos (2.0.3, `civilianMotion(dress)`, `CIVIL_OUTFIT`): roupa de trabalho pela tradição (Golfo: camisa comprida clara e pano de sol; tajique: jaqueta anil e belbog), colete e capacete na cor da nação.
- Fonte Central (`docs/FONTE_CENTRAL.md`, 2.1.0): só no Deserto, estação de água no centro exato (`springSite`, mesma
  distância e custo de caminho para todos; `shared/test/spring.test.ts`). Não é entidade: `SpringSystem`
  (`shared/sim/spring.ts`) decide a posse por tropas a até 4 células (30 s; disputa entre lados em guerra), dá só comida
  ao dono e nunca vitória; míssil/ogiva/espião (`spy_spring`) põem em manutenção (3/7 min), cidadãos do dono aceleram
  (`spring_crew`). `SpringView` no snapshot (posse pública, captura só para quem vê), modelo em
  `render/models/springStation.ts`, `SpringLayer`, `SpringPanel`. Publicar exige o Railway.
- Obuseiro Rebocado (`UNITS.towed_artillery`, `TOWED`, `docs/OBUSEIRO_REBOCADO.md`, 2.6.0): D-30 nas eras 1–2 e M777 da era 3 (setor ±45°, arma `unitWeapon`);
  para e monta antes de atirar (`Unit.lay`, `lay`/`aim` no snapshot), guarnição pela vida (`towedCrew`); visual em `render/towedRig.ts`
  (reboque, montagem, guarnição em lote `TowedCrewLayer`, leque `sectorFan`) e modelos em `render/models/towedGuns.ts`.
- Sniper (`UNITS.sniper`, `SNIPER`, `docs/SNIPER.md`, 2.2.0; na tela "Franco Atirador", es "Francotirador", en "Sniper" desde 2.5.10): dupla atirador e observador; camuflado parado (`Unit.still`,
  `Simulation.camouflaged`, `camoDetected`; o tiro revela por 4 s, `Unit.revealUntil`), alvos preferidos em `acquireTarget`,
  até 3 por nação (`sniperCount`). Ajoelha mirando ou camuflado (`SoldierPose.kneel`, `KNEEL`); fuzil `marksmanRifle`.
- Arquitetura evolutiva (`shared/sim/architecture.ts`, `docs/ARQUITETURA_EVOLUTIVA.md`, 2.3.0): casa, residencial, fazenda,
  escola e lotes residenciais têm estágio 1..5 (`Building.arch`, `Lot.arch`; 10º número do lote, `LOT_STRIDE`) pela
  cidade, investimento do país e nível do prédio, com a era como teto e histerese; nenhuma regra lê o estágio (hash do
  `sim-escala` igual tirando os campos novos). Modelos em `render/models/archKit.ts`/`archBuildings.ts` (`buildingModel(..., arch)`,
  `lotModelStaged`), reforma com andaime (`BuildingVisual.setArch`), cartão Arquitetura e estilo do dono (`set_style`,
  `archStyleValid`, intervalo por prédio). No Deserto a tradição vale em todos os estágios (só peças de uso, `desertArchExtras`).
  Escola com melhorias (`UPGRADES.school`, `knowledgeMul`).
- Diamantes e jade (`docs/DIAMANTES_E_JADE.md`, 2.5.0, ideia de CommanderChad): dois `ResourceType` de luxo (`isGem`), jazidas em
  `MapData.gemNodes` (depósitos depois dos de petróleo, ids antigos iguais), `diamond_mine`/`jade_quarry` com `GatherDef.node` e
  `opUsd` (linha "Operação das minas de gemas"), mercado mundial com ciclo e pressão (`GEM_MARKET`, `gemCycle`, `gemPressure`),
  aprovação por `TheaterStats.gems`; fora do mercado interno. Modelos em `render/models/gemMines.ts`, afloramento em `gemOutcrop`.
- Petróleo no mar e energia (28/12, 3.6.0, `docs/PETROLEO_NO_MAR_E_ENERGIA.md`): campos em `MapData.seaNodes` (`shared/sim/seaOil.ts`; Oceano, Arquipélago e Europa), Plataforma `oil_platform`
  (`BuildingDef.offshore`: prédio na água, fora da rede e das estradas; laço que percorre prédios de terra precisa pular), gemas que rendem com o cofre cheio e saque (`GEM_PLUNDER`), usina a carvão
  nível 2 = termelétrica a combustível (`FUEL_PLANT`, `isFuelPlant`, `Building.burning`); custo de operação sempre por `opUsdOf(type, level)`, nunca `def.opUsd`.
- Cores das nações (`shared/colors.ts`, `docs/CORES_DAS_NACOES.md`, 2.4.0, sugestão de Fireknight886): 9 cores escolhidas no
  lobby (`set_color`, exclusivas, KAC no `Room.setColor`), guardadas na sala (`RoomPlayerInfo.color`, salvamento), nunca na
  simulação; no cliente, `setFactionColors` no `match_start` e materiais em cache pela cor, nunca pela vaga. Preto, branco,
  cinza e amarelo ganham contorno (`lowContrast`). A cor é identidade, nunca diplomacia.
- Poça de petróleo das jazidas (`docs/POCA_DE_PETROLEO.md`, 2.0.8): `render/oilPool.ts` (contorno por semente, espessura `aThick`
  que dá cor, aspereza, verniz e arco-íris, assentada no chão desenhado, viscosidade e bolhas no pixel; um material e uma malha
  para todas). Só visual; teste em `src/test/oleo.test.ts`.
- Países da Desert Update (1.8.47, `docs/DATA_SOURCES.md`): Quirguistão, Tajiquistão, Líbia, Brunei, Bahrein, Omã, Azerbaijão,
  Turcomenistão, Kuwait, Iêmen, Síria e Iraque. País novo precisa de `countries`, `geography`, `cities`, `sectors`, `leaders`,
  `COUNTRY_BONUS`, `COUNTRY_REGION`, importação do Banco Mundial e do FMI (`--only=`), tradução e polígono no globo (país pequeno
  fora do 110 m vai em `SMALL_COUNTRIES`, `worldGeo.ts`). Nos países divididos, só o governo reconhecido pela ONU.
- Versão de teste em .exe (23/12, `docs/VERSAO_EXE.md`): `bash scripts/desktop/montar.sh` empacota o jogo contra a IA para Windows; não publica nada.
- Otimização de 24/12 (`docs/OTIMIZACAO_24_12.md`): esquadras em lote (`render/SquadBatch.ts`; as malhas da esquadra ficam fora da cena, use
  `this.body.matrixWorld`, nunca o da malha), tropas fora do quadro sem desenho (`cullUnits`), programas de vídeo presos (`ProgramKeeper`),
  minimapa em imagem e passo do quadro só por `frameDt` (nunca negativo).
- Placa integrada e Chromebook (25/12, `docs/OTIMIZACAO_PLACA_INTEGRADA.md`): veículos, navios e prédios à vista em lote (`render/SolidBatch.ts`; as malhas ficam na árvore com
  `layers.mask = 0`), chão em blocos e água só quando há água no quadro (`render/chunkedMesh.ts`), chão e céu por último (`BACKDROP_ORDER`) e matrizes de mundo uma
  vez por quadro (`scene.matrixWorldAutoUpdate = false`, em `cullUnits`). A imagem é a mesma; nunca `backdrop-filter` dentro da `.nc-frame` (não aparece e custa).
- Otimização de 26/12 (`docs/OTIMIZACAO_26_12.md`): os passes do quadro usam as listas de `render/FrameScene.ts` (`collect` + `run`; nada entra na cena durante `run`), trabalho pesado sem
  hora exata entra na agenda do KGPS (`perf/scheduler.ts`, `setupAgenda`), material de efeito curto sai de `Effects.mats` (devolver com `free`) e modelo novo que possa aparecer de surpresa
  é pedido em `queueModels`. A imagem é a mesma.
- Menos engasgos (27/12, `docs/OTIMIZACAO_27_12.md`): trabalho grande nunca num quadro só (rotas dos cidadãos em `stepRoutes`, lavouras em `stepFields`, globo por partes, modelos pedidos
  antes em `queueModels`); planta contra obra pela `rectGrid`; caixa de aresta redonda só por `PartBuilder.box` (`roundedBox`, sem UV). A imagem é a mesma.
  Tempo de resposta: painel no quadro da seleção e da resposta à ordem (`selectionChanged`, `hudEagerUntil`), prévia da obra pedida até ela chegar (`placed`), roda em `zoomStep`.
  3.3.2 ("Quadro leve" no doc): matrizes só do que está visível (`render/worldMatrices.ts`; de objeto escondido, ler `matrixWorld` só depois de `updateWorldMatrix`), lotes que reenviam só o que mudou
  e têm esfera própria (`laneBounds.ts`), câmera do teclado com arranque macio (`CameraController.drive`) e anel que pulsa na ordem (`ackOrder`).
  3.5.1: o que vai para os painéis passa por `keepSame` (mesma referência se nada mudou); painel que lê o runtime assina o `tick`.
  3.5.3: a cena só aparece pronta (`GameRuntime.whenOpen`, cobertura `MatchLoading`); o que começa na entrada da partida espera `open`.
  3.5.2: aeronaves e placas também no `prewarm` (`AirLayer.warmers`, `warmPlates`); material novo que surja no meio da partida entra ali, senão trava na primeira vez.
- Desenho direto (28/12, 3.5.6, `docs/OTIMIZACAO_28_12.md`): malhas vizinhas iguais pulam as conferências do three.js (`render/directDraw.ts`) e a câmera recebe só o que está no quadro
  (`FrameScene.view`; as outras, `everything`). Nunca trocar atributo de geometria já desenhada (`setAttribute`): geometria nova ou `dispose()`; reescrever com `needsUpdate` pode.
- Nitidez no celular (28/12, 3.6.1, `docs/NITIDEZ_NO_CELULAR.md`): bordas suavizadas e resolução até 2× só no celular (`lib/sharpness.ts`); começa na densidade do preset e sobe por degraus extras
  (`KnobSpec.rest`) que o KGPS só mantém se o ritmo não cair. Troca de resolução apaga a tela: só antes de desenhar o quadro.
- PC Update (28/12, 3.8.0, `docs/OTIMIZACAO_PC.md`): só no computador (`isComputer`), peças diferentes do mesmo material numa chamada (`render/drawPool.ts`, `WEBGL_multi_draw`; `nc.perf.pool` força `on`/`off`),
  `shapes` nos passes que só olham a forma e luzes pontuais num bloco (`render/lightBlock.ts`). Nunca usar a `BatchedMesh` do three.js; atributo novo de geometria opcional entra em `OPTIONAL`. A imagem é a mesma.
  3.8.1: material novo de prédio entra em `buildingWarmers`; material que alterna opaco e translúcido precisa das duas formas no pré-aquecimento (`Airships.warmer`).
- Mobile Update (28/12, 3.7.0, `docs/MOBILE_UPDATE.md`): mapa preso no dedo e deslize (`CameraController.drag/pinch/glide`; nunca `pan` por px no toque), vibração por `lib/haptics.ts`, ritmo constante no
  celular (`perf/pacer.ts`), leitura da placa só por `readRenderTargetPixelsAsync` (`perf/calmReads.ts`; juntar várias numa folha), `:hover` só dentro de `@media (hover: hover)`, sem `backdrop-filter` sobre o mapa no toque.
  Toque curto com tropas = ordem (`quickOrder`, opção `tapOrders`); segurar e arrastar = área; planta e estrada pelo dedo; painel em pé pela altura `--dock-h`. Canvas que vira PNG nunca na página durante a partida: vai em worker (`thumbs.worker.ts`). Trabalho sem hora marcada espera o dedo (`moving`).
- Lote de 28/12 (3.5.2, `docs/LOTE_28_12.md`): montanha sem pedra solta (rocha pelos três lados em `ROCK_GLSL`, `TerrainFactory.ts`; o minério é a cor avermelhada do chão), neve em placas
  (`snowTexture`, `uSnowMap`), bombas pela passagem do avião (`AirLayer.frameBombRun`, `BOMB_FALL`; soltas antes do evento `air_strike`). Guerra em regra de painel: passar `epochOf(...)`, nunca `!!`.
  3.5.4 (fim do doc): IA sem caixa vende, tributa e segura o recrutamento (`AI_BROKE_USD`), prazo do assalto (`ASSAULT_*_TICKS`), `PeaceAlert`, `TreasuryDay.capped`; `render/dropDepth.ts` só no Android.
- Grande Guerra (1914–1945, `docs/GRANDE_GUERRA_INTERFACE.md`, 22/12): publicado em 26/12 (3.0.0, "Great Wars"); 23/12: opção **Época** na sala, com os 24 países
  de 1914 jogáveis (`Room.epoch`; código por etapa `W1-DEU`/`W2-SUN`, `greatWarId`; dados em `shared/data/greatWarPlay.ts`; sem avanço de era, `Simulation.maxEra`);
  tropas e prédios ainda são os de hoje. Interface em (`src/ui/epoch/`, pele em `epoch.css` sob `[data-epoch]`, mapa-múndi de 1914/1939, 24 países em `shared/data/greatWar.ts`, capitais em `CAPITALS`; ninguém começa anexado, `FREE_IN_GAME`). Nunca símbolo em tropa,
  veículo ou prédio; bandeira só na ficha do país. Ícone novo na HUD: passar por `EpochOr`.
  Placa e barra de vida por guerra (27/12): tropas a pé em `render/plateEpoch.ts`, veículos e navios em velocímetro (`render/plateDial.ts`, `epochPlate`), `healthBarEra` nos prédios e `.hp-gauge` no painel.
  Dados por época, texto de estudo e jornal em `src/ui/epoch/historia.ts` (quatro línguas ali mesmo, com fonte): líder nunca em destaque, só fato neutro no texto. Não muda o jogo normal.
  Mapa fluido (26/12, seção "Mapa fluido"): a carta sai em folhas de um Web Worker (`map.worker.ts`, `MapSurface.ts`) e o quadro só as cola e escreve os nomes; desenho novo e pesado vai em `drawMap`, nunca no quadro.
  Virada 1914 → 1939 (25/12, seção "Virada de era" do mesmo doc): `Room.startEpochTurn` (escolha Áustria/Hungria, `citiesAfterTurn`, `epochSince`), filme em `turnFilm.ts`/`turnScript.ts`
  e abertura em `EpochOpening.tsx`. Desde 25/12 o que passa é o filme de arquivo (`EpochCinema.tsx`, `cinema.ts`, `docs/FILME_DA_VIRADA.md`: vídeo sem letras, legendas nas quatro
  línguas por cima, som no `AudioService.beginFilm`); o do mapa é o plano B e o "Rever". Músicas iguais nas duas eras.
  **A virada acontece aos 26:07 de partida** (11/11/1918; `shared/sim/epochClock.ts`, `Room.epochClock`): aviso aos 22:12, cessar-fogo de 18 s, filme e 45 s de trégua (`Simulation.startTruce`,
  `truceUntil` no snapshot; código novo de ataque precisa respeitar `sim.truce`). Arsenal por guerra: `greatWar` vale 0, 1 ou 2 (nunca comparar com `true`; em JSX use `epoch > 0 &&`). Em desenvolvimento, `window.__epochTurn(dia?)`.
- Prédio de frente para a estrada (26/12, `render/roadFacing.ts`): frente do modelo = +z e `BuildingVisual.facing` gira para a estrada (`FACES_ROAD`; prédio novo entra ali, com a frente em +z).
  Posição tirada do modelo (portão, vaga, laje) precisa girar junto, como em `rollOutOfFactory`. Só visual.
- Moradias da Grande Guerra (`docs/ARQUITETURA_EPOCA.md`, 23/12): casa, residencial e lotes seguem a região do país (`epochStyleOf`, seis famílias em
  `render/models/europeHomes.ts`; Japão, China, Sião, Otomano e Brasil em `worldHomes.ts`: casas comuns, nada religioso, sem escrita nem clichê; `GameRuntime.localStyle`), 1914 nos estágios 1–2 e 1939 do 3 em diante; o jogo normal e o Deserto não mudam.
  Paleta vintage (reboco amarelado, tijolo gasto; nem colorida nem cinza) e mapa acinzentado só na época (`epochUniforms.uEpoch`, `gradeGlsl`, `EPOCH_SKY`); cor da nação segue legível.
  Fábrica de veículos da época em `render/models/epochFactory.ts` (igual para todos os países; era 1 = 1914, era 2 = 1939; portão e laje pelo `FACTORY_BAY`, fumaça só produzindo); Centro de Comando em `epochHq.ts`; Base Aérea de 1914 em `epochAirfield.ts` (campo de grama; chão em `BuildingModel.ground`, nunca na camada das paredes); Base Militar em `epochBarracks.ts` (3×3 células) e porto em `epochPort.ts` (4×4), maiores só na época (`sizeIn`/`EPOCH_SIZE`; prédio existente: sempre `sizeOf(b)`, nunca `BUILDINGS[b.type].size`) (mesmas regras; nunca a cruz vermelha, emblema protegido). Torre, Centro de Pesquisa, Prefeitura, Hospital e Universidade em `epochCivic.ts`; Terminal Comercial, Armazém, Refinaria, Delegacia e Escola em `epochTrade.ts`; a lista dos que faltam está no fim do doc.
  Rua de 1914 (24/12): carroças e automóveis em `epochStreet.ts`, estrada de macadame (`RoadLayer`, `EPOCH`), termelétrica `epochCoalPlant`. Fazenda, poço, siderúrgica, silo, tanque, serraria, pedreira, minas e vaga de carga em `epochIndustry.ts`. Simular o modo com `EPOCH=1 MAP_TYPE=europe`.
  Obras de 1914 (24/12, `epochWorks.ts`): boca de túnel de pedra, guindaste e andaime de madeira; arame pisado deita (`FlatWires`), nunca pega fogo. Mensagem do servidor com nome de tropa ou pesquisa: `unitLabelIn`/`researchLabelIn(id, epoch)`.
- Infantaria da Grande Guerra (`docs/INFANTARIA_EPOCA.md`, 23/12): `render/models/epochSoldier.ts`, capacete e farda por país (`EPOCH_UNIFORMS`), escolhidos pelo dono da tropa
  (`setEpochArmies`; passe sempre o `owner` a `unitModel`/`unitModelKey`); fuzil de ferrolho dá um tiro só e o antitanque atira bala; a Infantaria de 1939 leva a STG44 (`stg44`, perfil `assault`, em rajada), as Forças Especiais, a BAR (`barRifle`, fogo contínuo `BAR_FIRE`; entram com o arsenal de 1939), o antitanque, o Panzerschreck (`panzerschreck`, foguete), os engenheiros, o M1 Garand (`garandRifle`) e o atirador, o Mosin-Nagant 91/30 (`mosinRifle`). Nunca símbolo nem rosto; o jogo normal não muda.
  Atirador de 1914 (25/12): macacão camuflado francês com capuz, igual para todos os países, em `epochSniper.ts` (lona pintada pelo material, `aCamo = PAINTED`);
  o de 1939, a túnica Tarnhemd em Sumpfmuster 43 (`SWAMP`) com a calça de cada país, em `epochSmock.ts`; costura comum em `epochCloth.ts`. Nunca ghillie.
  Pano desses dois trajes (25/12, `docs/TECIDO_DOS_TRAJES.md`): molas por soldado em `render/drape.ts` (`FABRICS`, `SoldierDrape`) e costura por vértice (`aCloth`, `Cloth.slack`) deformada no
  shader (`withDrape`); só visual, teste em `tecido.test.ts`. O atirador e o espião de 1939 são as únicas tropas com rosto: facetado, sem olho, sobrancelha nem boca (atirador: pedido do responsável; espião: escolha nossa, a confirmar).
  Animações da época (24/12): ferrolho (`render/boltCycle.ts`), cavalos (`render/horseGait.ts`), escapamento, vapor da Vickers e roupa civil de 1914 (`civilianMotion('epoch')`); só visual, teste em `animacoesEpoca.test.ts`.
  Quedas e destruição da época (25/12): cada soldado cai no seu tempo (`soldierFall`), a carcaça cede no lugar (`slump`, `charredMaterial`) e as explosões são de terra (`shell`, `shell_big`, `wreck`; `Effects.epoch`).
  Equipe de Metralhadora (`UNITS.machine_gun`, só no modo; `MACHINE_GUN`): monta como o obuseiro (`deploys`, `layTicks`; nunca comparar só com `towed_artillery`), cobre ±40° e perde pelo lado; arma em `epochMachineGun.ts`, montagem em `render/mgRig.ts`.
  Em 1939 (26/12), Browning M2 em `epochBrowning.ts` na equipe e no ninho e Explorador de gorro (`knit`); prédios de cidade e indústria ficam os de 1914.
  Ninho de Metralhadora (`BUILDINGS.mg_nest`, 24/12, só no modo): construção com a mesma arma, som e dupla (`render/NestCrews.ts`), atira para todos os lados.
  Arame Farpado (`barbed_wire`, 24/12, só no modo): ocupa a célula mas deixa passar devagar (`Grid.wire`, `WIRE`; tanque esmaga); `epochWire.ts` e `WireLayer.ts`.
  Canhão de Costa (`coast_gun`, 24/12, só no modo): 6 polegadas Mk VII, só atira em navios (`shipsOnly`); `epochCoastGun.ts`, peça em `render/CoastGuns.ts`.
  1939 (26/12): canhão de 16 polegadas em `epochCoastGun16.ts` (`CoastSpec`), Base Aérea em `epochAirbase39.ts` e espião à paisana em `epochSpy.ts` (roupa por país,
  `SPY_LOOKS`; rosto sem feições). Prédio com modelo por guerra: `BuildingVisual` escolhe por `opts.war` (nunca pela era do jogador, que fica em 1) e é refeito na virada (`outdated`).
- Veículos da Grande Guerra (`docs/VEICULOS_EPOCA.md`, 23/12): um por tipo e por guerra, igual para todos os países (`EPOCH_VEHICLES` em `unitModels.ts`, chave `~w1`); tanque Renault FT-17 em
  `render/models/epochTank.ts`, com esteira que circula placa por placa (`trackLoop.ts`) e pintura de 1917 (`aCamo` ≥ 1,5 em `withCamo`).
  Segunda Guerra (25/12): T26 Pershing em `epochPershing.ts` (`tank~w2`; sons `pershing*`) e bombardeiro B-17 em `epochFortress.ts` (`airframe('b17')`, `AirLayer.bomberKind`; trem que recolhe, trilhas brancas).
  Humber (`apc~w2`, `epochHumber.ts`), 10,5 cm leFH 18M (`epochFieldHowitzer.ts`; além do setor a guarnição gira a carreta, `TowedGun.shift`) e U-boat Tipo XXI (`epochSubmarineXXI.ts`) (seção 18).
  Caça Zero e reconhecimento P-38 em `epochWarbirds.ts` (`airframe('zero')`, `airframe('p38')`; tabela `PROPELLED` na `AirLayer`; seção 19).
  Antiaérea Flakpanzer IV Wirbelwind em `epochWirbelwind.ts` (`mobile_aa~w2`; quatro canos, disparo `quad`, `aimHigh` contra o zepelim; seção 20).
  Contratorpedeiro Yukikaze em `epochYukikaze.ts` (`frigate~w2`; castelo de proa com degrau por cima do `shipHull`; seção 22).
  Pesqueiro Changri-lá em `epochChangrila.ts` (`fishing_boat~w2`; homenagem, medidas e cores do acórdão 812/1943; foi afundado em 1943, depois de o Brasil entrar na guerra: nunca dizer que a causou; seção 23).
  Cargueiro Thistlegorm em `epochThistlegorm.ts` (`cargo_ship~w2`; carga ferroviária no convés, peça da popa sob lona; seção 24).
  Encouraçado King George V em `epochKingGeorgeV.ts` (`battleship~w2`; torres quádrupla e dupla por `MainBattery.second`, sempre via `turretOf`; seção 25).
  Lancha de desembarque LCVP Higgins em `epochHiggins.ts` (`transport_ship~w2`; rampa `UnitModel.ramp`: parada junto da costa, vira para a praia e baixa, só no desenho; seção 26).
  Lança-foguetes T40 Whizbang em `epochWhizbang.ts` (`rocket_artillery~w2`; só entra com o arsenal de 1939; seção 21); rodagem comum em `epochTracks39.ts`.
  Blindado Delaunay-Belleville em `epochArmoredCar.ts`; paleta, rebites e pintura comuns em `epochVehicleKit.ts`.
  Caça Sopwith Snipe em `epochAircraft.ts` (`airframe('snipe')`, `AirLayer.vintage(dono)`): sem jato, míssil nem luzes; patim da cauda em `AirAnchors.tail`, arame só de perto (`wire`).
  Bombardeiro Handley Page V/1500 no mesmo arquivo (`airframe('handley')`): na pista encolhe para a vaga (`HANDLEY_PAD`) e cresce na corrida.
  Reconhecimento R.E.8 no mesmo arquivo (`airframe('re8')`, vaga `recon`, voo `spotter`).
  Zepelim em `epochAirship.ts` e `render/Airships.ts` (não passa pela `AirLayer` dos aviões; regras em `ZEPPELIN`, `air.ts`; até 2 por nação, casco de 5 acertos, caças inimigos decolam sozinhos).
  Sai do Hangar de Zepelins (`airship_hangar`, Grande Projeto só do modo, 6×6; modelo em `epochAirshipHangar.ts`, vagas em `HANGAR_MOORS`), nunca da Base Aérea; código que vale para os dois usa `isAirfield`. Só na Primeira: na virada saem de serviço com metade do custo de volta (`retireAirships`).
  Antiaérea Krupp-Daimler em `epochAaTruck.ts` (cano abaixa para o chão por `guns[].level`). Obuseiro BL de 9,2 polegadas em `epochSiegeGun.ts` (`lift`: desce das rodas para atirar), puxado pelo `daimlerLorry`. Encouraçado Minas Geraes em `epochBattleship.ts` (`UNITS.battleship`, `epochOnly`: só no modo; seis torres em `UnitModel.battery`, cada uma no seu setor; fumaça em `funnels`). Submarino U-35 em `epochSubmarine.ts` (viaja na superfície, mergulha só para atacar: `ShipFloat.cruises`). Contratorpedeiro Wickes em `epochDestroyer.ts` (vaga `frigate`; só no modo atinge submarino, com `DEPTH_CHARGE`; nome da tropa na tela: `unitName`). Cargueiro River Clyde, traineira tipo Castle e lanchão X-Lighter em `epochMerchant.ts` (medida na água em `waterline`; fotos citadas na seção 13). Arsenal de 1914 liberado (23/12, seção 8 do doc): tabela única em `shared/sim/epochArsenal.ts`, lida por `unitEra`/`buildingEra`/`aircraftEra`/`researchEra(…, epoch)`; tropa, prédio, avião ou pesquisa nova do modo entra ali, e os textos em `src/ui/epoch/arsenal.ts`.
  Melhorias de tropa da época (seção 14 do doc): nomes por `techLabel(id, epoch)` e `modText(id, epoch)`, mesmos efeitos do jogo; peças nos veículos em `epochEquipment.ts` (mastro nunca com travessa).
  Condutores, tamanho e zepelim (26/12, 3.1.0, seção 30): veículo aberto declara `driver` (`DriverSeat`) e a `render/driverRig.ts` anima quem dirige; veículos de terra ampliados por
  `models/enlarge.ts` (`UnitModel.size`: medida fixa multiplica por ela); zepelim com `AIRSHIP_BIG` só no céu. Voz de rádio em `public/narration/*/1914-*.mp3` (`docs/ALERTAS_E_HUD.md`).
  Silo de Mísseis (25/12): Grande Projeto **só em 1939** (`projectOf(type, warOf(slot))`, `PROJECTS_1939` no `config.ts`; nunca ler só `BUILDINGS[t].project` em regra ou painel).
  Foguete V-2 (25/12, seção 28 do `VEICULOS_EPOCA.md`): em 1939 o silo é a Base de Foguetes V-2, 4×4 células, em `epochRocket.ts` e `render/RocketPads.ts` (a carreta ergue o foguete; em voo, `AirLayer` tipo `v2`). Nome de prédio na tela: `buildingName`.
- Sons da Segunda Guerra (26/12, `docs/VEICULOS_EPOCA.md`, seção 29): `public/sfx/guerra2-*.mp3`, gravações CC0 montadas por `scripts/sfx-segunda-guerra.py`; arquivos
  `epoca-*` e `guerra2-*` só baixam no modo (`EPOCH_FILE`, `loadEpochSounds`), então som novo do modo usa um desses prefixos.
- IA da Grande Guerra (`shared/sim/warStaff.ts`, `docs/IA_GRANDE_GUERRA.md`, 26/12): ofensiva em fases (reunião, barragem, assalto, retirada), só com `sim.greatWar`; o jogo normal
  não muda (hash do `sim-escala` igual). Hora, tamanho e revezamento das ofensivas na tabela `PACE` (nunca nos campos de `DIFFICULTY`); medir com `sim-economia` e `npx tsx scripts/sim-sala.ts`.
- IA justa no Fácil e no Normal (28/12, 3.5.5, `docs/IA_JUSTA.md`): teto de exército (`armyCeiling`), incursões que voltam para casa antes de `conquestMinutes` (`raidingOnly`) e
  revezamento também no jogo normal. Ao mexer no ritmo da IA, rodar `npx tsx scripts/sim-jogador.ts normal novato 5 45` (jogador simulado no ritmo das pessoas).
- Efeitos da Grande Guerra (`docs/EFEITOS_GRANDE_GUERRA.md`, 26/12): camadas em `render/vfx/epochBlast.ts`, crateras em `render/CraterField.ts`, tropa que se encolhe ou é jogada
  (`flinch`, `soldierThrown`) e som próprio; só com `Effects.epoch`. Fumaça da época com `cool` (o brilho some logo), senão fica laranja.
- Mapa Europa (`shared/sim/europeMap.ts`, `docs/MAPA_EUROPA.md`, 23/12): só na Grande Guerra, o maior do jogo (240 a 288); costa real gerada por
  `scripts/epoca-mapa-europa.py` (não editar `shared/data/europeShape.ts`), cada país na sua região (`europeStarts`), estreitos reservados, visual em `render/europeGround.ts`.
  Além da borda (26/12): `outerGround` e `WaterHandle.outer`, com os mesmos materiais de dentro (`outerPoint`, igual na CPU e no GLSL); nunca material próprio.
  Viagem longa (todos os mapas): a busca de caminho comum para em 6.000 células; `Simulation.longPath` vai até o fim e o grupo divide a rota (24/12).
- Abertura do jogo (`src/ui/intro/`, `docs/ABERTURA_RADAR.md`, 26/12): mesa de radar em WebGL 2 direto; imagem, letras e som seguem a partitura `radarScore.ts`; a mesma cena se fecha no
  planeta cartográfico do menu (`planet.ts`, `GlobeBackdrop`, `docs/PLANETA_CARTOGRAFICO.md`); o globo da diplomacia (`GlobeView`) é outro.
- Batalha Rápida (27/12, 3.5.0, `docs/BATALHA_RAPIDA.md`): modo de sala `skirmish`, no navegador como a partida contra a IA; base e tropas prontas, 4 ondas, contra-ataque.
  Números e textos em `shared/skirmish/script.ts`, diretor em `server/skirmish/Director.ts` (a IA fica desligada). Sem patente, histórico, diário nem salvamento.
  Ao mexer nos números ou no combate, rodar `npx tsx scripts/sim-batalha-rapida.ts atento|distraido|parado`.
- Abertura jogável (29/12, 3.9.0, `docs/ABERTURA_JOGAVEL.md`): a primeira visita vai do login direto para uma cena e três ordens guiadas por cima da Batalha Rápida (`create_room.opening`,
  `server/skirmish/Opening.ts`, `OpeningOverlay`), com "Pular abertura" desde o começo. Uma vez por aparelho e fora da conta de partidas. Vozes por `scripts/abertura-vozes.py`.
- Rostos da abertura (29/12, 3.10.0, `docs/AJUDANTE_DE_ORDENS.md`): General Henderson, Cabo Wùfēi e Sargento Alarcón, em `src/game/render/aide/`. Única exceção a "soldados sem rosto", só em cena de perto.
  Gente natural, puxada para o realismo e contida (nunca triangular, plastificada ou genérica), gerada por `scripts/rostos/` de malha CC0; a boca segue `audio.speaking()` sem filtro. Trocar gravação: rodar `scripts/labios.py`.
- Filme "A Próxima Ordem" (29/12, `docs/FILME.md`, `scripts/filme/`): curta em Blender, sem cena do jogo, fora do `public/`. Nele o Henderson é o Comandante; mostrar a aparência antes de animar; gente sempre vestida.
  Ritmo, cortes e sons só em `roteiro.py`; rosto = `vivo.py` (pedaços) + `atuacao.py` (curvas) + `rosto.py`, nunca fusão de imagens paradas; água em `agua.py`, mãos em `maos.py`, corpo em `corpo.py` movido por captura de gente (`gesto.py`, nunca andar por fórmula), tropa de fundo em `soldados.py` (longe e sem rosto), caminhão = o do jogo (`caminhao_jogo.ts` exporta), mandar só o vídeo e quase nenhuma imagem; vozes nunca tratadas.
- Primeira partida (29/12, 3.8.3, `docs/PRIMEIRA_PARTIDA.md`): quem nunca abriu partida no aparelho vê a Batalha Rápida no botão grande; a primeira contra a IA nasce no Fácil com três objetivos
  (`lib/firstGoals.ts`, `hud/FirstGoals.tsx`; serraria primeiro, sem ela a madeira nunca chega à Base Militar). Só cliente, sem prêmio nem prazo.
- Diário da partida (27/12, 3.4.0, `docs/DIARIO_DA_PARTIDA.md`): `shared/sim/chronicle.ts` no servidor anota fatos e manda (`news`, `legends`, `match_end.chronicle`); nunca escreve na simulação.
  Notícia sai 1 a 2 min depois, diz o quê e nunca onde nem quantos; o que decide a partida (`SECRET`) só o dono lê até o fim. Frases à mão nas quatro línguas em `src/ui/chronicle/headlines.ts`
  (em português nunca "de {A}"/"em {A}"). Tropas com história: nome, feitos e flâmula, sem bônus; história real separada em `records.ts`, só com fonte. Reações da cidade (rua vazia, janelas, fila, fogos) são só visuais.
- Patentes do jogador (`docs/PATENTES.md`, 27/12): 26, só prestígio, nunca caem; só partida online entre contas (`shared/rank.ts`, `server/ranks.ts`, sem migração; valor gravado em `matches.report.rank`).
  Placa no menu, tela, fim da partida e salas em `src/ui/ranks/`. Regra de cuidado: nada de missão, sequência, horário de bônus, sorteio, compra ou contagem regressiva; o descanso (3 + 1 partidas em 18 h)
  e o `showRank` ficam. Insígnias feitas com os modelos do jogo por `scripts/patentes/` (Blender).
- Estátuas dos fundadores (`HONOR`, `docs/ESTATUAS_DOS_FUNDADORES.md`, 10/12, 1.8.11): homenagem a CommanderChad, Fireknight886
  e SeaMan (nicks exatos); cívicas, uma de cada por nação; atraem casas/comércio e, na área (`Simulation.honorCovers`),
  quartel/fábrica/porto produzem 20% mais rápido, 30% mais barato e com +10% de vida (`ProduceContext.honor`).

## Próximas direções de design
Documento completo: [`docs/BALANCEAMENTO_E_PROGRESSAO.md`](docs/BALANCEAMENTO_E_PROGRESSAO.md). Consultar antes de mexer
em balanceamento, IA, progressão, mapas ou modos de partida. A seção "Estado da implementação" no fim dele diz o que
já foi feito; atualizar a tabela a cada entrega. Resumo do que já foi decidido em conversa:

- **Balanceamento rápido:** blindagem por classe (fuzil com `vsVehicle` baixo), Lança-Foguetes muito mais forte que
  hoje, contra-bateria e defesa proporcional da IA, níveis de dificuldade (Fácil / Normal / Difícil / Brutal),
  assédio leve durante o preparo, curva do orçamento de defesa mais sensível.
- **Eras como eixo da progressão:** Guerra Fria → Pós-Guerra Fria → Era Digital → Futuro Próximo. Avançar é uma
  pesquisa nacional cara com nível mínimo de QG; cada era troca a aparência de todas as construções e libera tropas,
  veículos e construções aos poucos (tabela na seção 3.1 do documento).
- **Tropico 5/6:** facções com exigências, pedidos das superpotências, decretos, cadeias produtivas (refinaria,
  siderúrgica), serviços com raio de cobertura, ministros, eleições.
- **Rise of Nations:** Centros Regionais com captura e assimilação, fortes e influência de fronteira, teto de
  produção, recursos raros, caravanas, generais, espiões, caminhão logístico, bônus únicos por país, Grandes Projetos
  Nacionais e vitórias alternativas.
- **Programa Espacial (megaconstrução de fim de partida):** a mais cara do jogo; exige era Futuro Próximo e QG 9+.
  Lançamento com animação do foguete; o satélite tira a névoa de guerra do dono (mapa inteiro em tempo real, menos
  minas) e aparece orbitando o globo com a bandeira.
- **Lançamento nuclear:** choque econômico global temporário para todas as nações, inclusive quem lançou.
- **Estradas do jogador** (arrasto na grade, custo em pedra + orçamento de infraestrutura; tropas e comboios ganham
  velocidade) e **Engenheiro de Combate** (minas antitanque, detecção e remoção, estradas fora do território,
  fortificações). Minas são invisíveis ao inimigo e ao satélite.
- **Partidas maiores:** até 4 nações na versão grátis e até 6 para assinantes (humanos + bots); mapas de 96×96 a
  160×160 conforme o número de nações, com gerador por simetria em N partes.
- **Tipos de mapa:** Continental, Rios e Pontes, Montanhoso, Deserto, Oceano Central e Arquipélago (os dois oceânicos
  existem desde 03/11; no Arquipélago não há pontes: navio de transporte e avião). O tipo de mapa é escolhido pelo anfitrião ou sorteado; a geografia real do país
  só influencia a região inicial de cada nação, com compensações declaradas.
