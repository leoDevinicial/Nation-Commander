# Trilha sonora original (04/11)

Quatro faixas em `public/music/` (MP3 128 kbps, ~2,9 MB cada, tocadas em streaming pelo canal **Música** das
configurações, com volume e mudo próprios):

| Estado de ameaça | Faixa |
|---|---|
| Construção (`calm`) | Architect of the Horizon e The Last Perimeter, alternadas (uma emenda na outra com crossfade antes de acabar) |
| Ataque convencional (`combat`) | The War Board (em laço) |
| Ataque massivo e guerra nuclear (`massive`) | Strike at Zero (em laço) |

## Transições
`AudioService.setThreat` troca de faixa só quando o estado muda, sempre por **crossfade**: 3 s para subir a tensão,
5 s para voltar à calma e 4 s entre as faixas calmas. Uma faixa de combate que volta em menos de 1 min continua de onde
parou; depois disso, recomeça.

## A guerra acima da música
O som da guerra tem prioridade sobre a trilha, sem a música ficar "bombeando" a cada tiro:
- **Mixagem por estado:** as faixas de combate tocam quase no nível das de construção (The War Board 0,85 e Strike at
  Zero 0,8 do canal; construção 0,85), e a troca acompanha o crossfade de 3–5 s.
- **Espaço na frequência (`MUSIC_EQ`):** em combate a música perde um pouco de graves (shelf em 180 Hz, −2 dB; −3 no
  ataque massivo) e de médios (pico em 1,4 kHz, −1,5 dB; −2,5 no massivo). O filtro muda devagar (constante de 1,2 s)
  e volta a zero na calma.
- **Ducking só em eventos grandes (`DUCK`):** explosão grande, explosão de blindado pesado, bomba, bombardeio em tapete,
  impacto de míssil, nuclear e decolagem espacial abaixam a música 25–40% (proporcional à distância), descendo em
  ~150 ms e voltando em ~2,5 s; eventos seguidos não somam. Fuzil, metralhadora e canhões não mexem no volume da
  música.
- **Combate +3 dB (`COMBAT_BOOST` = 1,4 no canal de combate)** sobre o volume das configurações (padrão 0,8).
- **Ajuste de 04/11 (noite), feedback de partida no celular:** "nenhuma música de guerra tocou" e "tiros e explosões
  podem ser mais proeminentes". Medido antes (04/11, tanques perto do QG): música de combate entre −33 e −40 dB, contra
  −20 a −25 na calma; com a faixa de guerra mais baixa (0,7) e o corte de −4/−5 dB, ela sumia na caixinha do celular.
  Agora a música de guerra fica perto do nível da calma e quem ganha espaço são os efeitos (+3 dB). No navegador do
  computador a troca para The War Board foi confirmada durante o combate no Sandbox. Se o navegador recusar tocar a
  faixa nova (mídia barrada fora de um toque, no celular), ela é tentada de novo no próximo toque ou tecla.

## Controle do jogador
- **Menu → Áudio e Volumes** (na partida) ou **Configurações**: volume geral, música, interface, ambiente, combate e
  produção, valendo na hora; "Silenciar todo o som" e "Silenciar só a música".
- **Botão 🎵 na barra de cima** (ou a tecla **M**): liga e desliga só a música a qualquer momento; tiros, explosões e
  alertas continuam. A escolha fica salva (`musicMuted` em `nc.settings.v1`).

## Estado de ameaça (`src/game/audio/threat.ts`, `GameRuntime.noteThreat`)
Só com o que o jogador já vê (eventos do snapshot e unidades visíveis):
- **combate**: construção nossa sob ataque, tiro envolvendo unidades ou prédios nossos, atrito em território inimigo,
  ataque aéreo, incidente de fronteira, míssil convencional vindo ou indo, cidade inimiga tomada, inimigos perto das
  nossas construções;
- **ataque massivo**: 16+ inimigos à vista a até 28 das nossas construções, 8+ perdas nossas em 20 s, 80+ tiros
  envolvendo o jogador em 12 s ou uma cidade nossa tomada;
- **guerra nuclear**: qualquer lançamento nuclear no mundo (evento `world` ou míssil nuclear em voo/impacto) segura o
  estado massivo por 90 s.

Subir é imediato; descer espera 40 s sem sinais (massivo → combate) e 25 s (combate → construção), para a música não
trocar a cada tiro. Constantes em `THREAT`; testes em `threat.test.ts`.

## Trilha do mapa Deserto (1.8.48, 16/12)

Cinco faixas originais do responsável pelo projeto, que só tocam no mapa Deserto (`MUSIC_SETS.desert` no
`AudioService`; o `GameRuntime` chama `audio.setMusicTheater` junto com o uniforme de areia). Nos outros mapas segue a
trilha de 04/11.

| Estado | Faixa | Arquivo | Inspiração declarada pelo autor |
|---|---|---|---|
| Construção (revezam na ordem) | Mahtob ("luar", em tajique; voz feminina) | `mahtob.wav` | Quirguistão, Tajiquistão e Arábia Saudita |
| Construção | Ẓufār (nome árabe de Dhofar, Omã) | `zufar.wav` | Brunei, Bahrein e Omã |
| Construção | Uzaq Yollar ("caminhos distantes", em azerbaijano; voz masculina) | `uzaq-yollar.wav` | Azerbaijão, Turcomenistão e Kuwait |
| Combate | Zawal (o sol passando do meio-dia, em árabe) | `zawal.wav` | Líbia, Egito e Meridiano |
| Ataque massivo e nuclear | Rihla ("viagem", em árabe) | `rihla.wav` | Iêmen, Síria e Iraque |

- **Arquivos (2.0.1):** os WAV originais do autor (48 kHz, 16 bits), com o áudio idêntico bit a bit; só os
  metadados saem (`ffmpeg -map_metadata -1 -c:a copy`; os WAV traziam título de rascunho e nome de usuário). Na 2.0.0
  eram MP3 de 128 kbps com ganho e limitador, e o autor achou o som pior: não recomprimir sem pedido. O volume é
  compensado no `gain` de `TRACKS` (as faixas estão entre −16,5 e −13,9 LUFS). Custo: 29–40 MB por faixa (~1,5 Mbit/s
  em streaming); só a faixa que toca é baixada.
- **Emenda pelo final da faixa (`tail`):** as cinco terminam em fade (3–6 s, medido no WAV). A faixa calma emenda na
  seguinte com crossfade desse tamanho (no mínimo os 4 s de antes), e as de combate fazem o laço entre duas
  cópias da mesma faixa (`loopTrack`; desde a 2.0.2, por segue, ver abaixo) em vez do `loop` do elemento, que deixaria o fade e o recomeço secos. As faixas
  de 04/11 não têm `tail` e continuam como antes.
- **Texto da nota de versão:** cada faixa cita os países e as tradições de referência (cordas da Ásia Central, canções
  do mar do Golfo, mugham, dutar, música de Sanaa e de Alepo, maqam iraquiano, orquestras do Cairo), sempre como
  inspiração, nunca como representação; nada religioso, nenhum governo ou causa. Mudança no texto: manter esse tom.
- Teste em `src/test/audio.test.ts` ("trilha: toda faixa existe em public/music...").

## Música limpa e emenda pelo fim natural (2.0.2, 16/12)

Feedback do autor depois da 2.0.1: "o áudio do jogo tá afetando a qualidade da música" e "o final da música anterior
corta muito da introdução da Uzaq Yollar".

- **Causa 1, o caminho do som:** a música passava pelo compressor geral (limiar −14 dB, razão 4), o mesmo das
  explosões. Medido no Chromium (`OfflineAudioContext`, seno), ele soma +3,7 dB de ganho automático abaixo do limiar e
  comprime acima de ~−10 dBFS; cada explosão fazia a trilha "respirar". Por cima, o filtro de combate (`MUSIC_EQ`,
  −2/−3 dB de grave e −1,5/−2,5 dB de médio) mudava o timbre. **Agora:** música → `duck` → `talk.music` →
  `musicMaster` → limitador de saída, sem compressor nem filtro; efeitos e interface seguem pelo compressor deles até o
  mesmo limitador. `MUSIC_LEVEL` (1,53 = +3,7 dB) mantém o volume de antes, e `musicPathGain` limita o total a
  `MUSIC_CEIL` (−1 dB de pico). O limitador (−1,5 dBFS, razão 20, ataque 1 ms) só age se a soma estourasse;
  `LIMITER_TRIM` desfaz os 0,85 dB de ganho automático dele (medido). O `MUSIC_EQ` saiu, e o ducking das explosões
  grandes ficou mais leve (até 25% em vez de 40%).
- **Causa 2, a emenda:** a faixa calma seguinte subia num crossfade do tamanho do fade final da anterior (6 s na
  Mahtob), e a Uzaq Yollar começa forte já aos 0,4 s. **Agora** a emenda é uma *segue*: `tail` passa a ser só o
  finalzinho mudo de cada faixa (abaixo de −40 dB, medido no WAV: Mahtob 2,5 s, Ẓufār 2,0, Uzaq Yollar 2,8,
  Rihla 2,9; Zawal 0,4); quando ele começa, a próxima faixa (ou a outra cópia, no laço de combate) entra do início em
  volume cheio e a anterior termina sozinha (`musicTo(..., segue)`, `loopTrack`, evento `ended`). Trocas por estado de
  ameaça seguem com crossfade de 3–5 s.
- Os ganhos das faixas do Deserto ficaram no máximo 1 (o pico nunca passa o da gravação).
- **Conferido no Chromium** com o servidor de desenvolvimento: Ẓufār e Uzaq Yollar entram em 0 s com o ganho cheio
  enquanto a anterior termina; o laço de Zawal troca de cópia; pico no caminho da música com os volumes padrão:
  −9,8 dBFS.

### Mahtob regravada (19/12)

O autor trocou o `mahtob.wav` por uma versão nova (3:20, 48 kHz, 16 bits): a antiga chegou abafada, com os agudos 6–7 dB
abaixo das outras faixas do Deserto acima de 6 kHz (som de "telefone"); a nova está no nível da Ẓufār. Áudio idêntico ao
enviado (só os metadados e a capa embutida saíram). −14,0 LUFS (a antiga, −15,4): `gain` 0,85 para soar como antes. Fade
de ~3,5 s e 1,6 s mudos no fim (`tail` 1,6). Troca discreta, sem nota de versão, por pedido do autor.

## Trilha da Grande Guerra (24/12)

Sete faixas originais do responsável pelo projeto, que só tocam no modo Grande Guerra (`MUSIC_SETS.epoch`; o `GameRuntime` escolhe
por `isEpoch`, antes do teatro do mapa). WAV idênticos aos enviados (conferido pelo MD5 do áudio; só saíram metadados e capa).

| Estado | Faixa | Arquivo | LUFS | `gain` | `tail` |
|---|---|---|---|---|---|
| Construção (revezam na ordem) | Horizon March | `horizon-march.wav` | −12,9 | 0,77 | 1,9 s |
| Construção | Ash Sovereign | `ash-sovereign.wav` | −13,9 | 0,86 | 3,0 s |
| Construção | Highland Regiments | `highland-regiments.wav` | −11,1 | 0,62 | 0,8 s |
| Construção | False Moralism | `false-moralism.wav` | −13,9 | 0,86 | 3,0 s |
| Combate (revezam) | Iron March | `iron-march.wav` | −14,0 | 0,87 | 2,8 s |
| Combate | Balkan | `balkan.wav` | −14,5 | 0,92 | 2,9 s |
| Ataque massivo | Grey Skies | `grey-skies.wav` | −14,0 | 0,87 | 3,0 s |

- Os papéis foram escolhidos pelos nomes e pela medição (energia, graves, começo), não de ouvido; trocar é mudar a lista em `MUSIC_SETS`
  e o `calm` da faixa em `TRACKS`.
- **Combate com mais de uma faixa:** `combat` virou lista. No fim de uma, entra a outra pela mesma emenda (`nextFight`); combate novo
  depois de mais de 1 min parado começa pela seguinte. Com uma só (jogo normal e Deserto), segue em laço como antes.

## Estalos no celular (27/12, 3.2.1)

Relato do responsável: no celular, as músicas e o filme da virada estalavam. Os arquivos estão limpos; o que os dois têm em comum é o contexto de áudio.

- **Bloco de som curto demais:** o contexto pedia `latencyHint: 'interactive'` (~10 ms). No celular, com o jogo ou o vídeo ocupando o processador, o bloco
  acaba antes de o seguinte ficar pronto. Agora `audioLatency` pede 100 ms em tela de toque; no computador nada muda. O preço: o efeito sai um pouco depois do toque.
- **Som do filme cortado seco:** `syncFilm` parava e recomeçava o som a cada desvio de 0,12 s ou falta de imagem de um quadro. Agora só um desvio de mais de
  0,18 s que dure 0,35 s é corrigido, com fade de 40 ms (`FILM_SYNC`).
- O estalo não se reproduz no Chromium sem placa de som: a confirmação é no aparelho.

## Música do menu (27/12, 3.3.0)

"Nations Commander", laço de 2:36 (74 bpm, ré menor, −16 LUFS), aprovado pelo responsável. Toca em todas as telas fora da partida.

- **Origem:** composta por código. Instrumentos do MuseScore General (MIT, partes CC0/domínio público; aviso nos Créditos), cordas do alaúde
  sintetizadas e percussão feita das gravações CC0 da Segunda Guerra (ferrolho, esteira, motores). A batida de madeira é "N C" em Morse.
- **Arquivos:** `public/music/menu/menu-01..12.flac`, cortes secos do mesmo WAV, sem perda. Trocar a música: cortar outro laço em 12
  pedaços de 48 kHz (`MENU_CHUNKS`, `MENU_RATE`), sem fade nas pontas.
- **Tocador:** `src/ui/menuMusic.ts`, com contexto próprio (o `AudioService` baixaria os sons do combate). Agenda cada pedaço na amostra em
  que o anterior acaba; ~11 MB de memória, contra 60 MB do laço inteiro. Rede lenta: o pedaço termina em fade, sem estalo.
- **Quando toca:** 3,6 s depois da abertura (o acorde final dela é ré maior e brigaria com o ré menor); sai em ~1 s ao entrar na partida; para com
  a aba escondida. Se o navegador exigir um gesto, começa no primeiro toque. Volume e mudo são os da música; botão `MusicButton` no menu.
