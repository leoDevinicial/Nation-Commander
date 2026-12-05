# Chat por canal e voz na partida (05/12)

## Chat de texto
- Abas **Todos** e **Aliados** (no modo time, **Time**) no `ChatBox` (lobby e partida), só com 2 ou mais humanos na
  sala e fora da partida local. A aba aberta decide o canal da mensagem (`chat.channel`).
- Servidor (`Room.chat`): canal `allies` vai só para quem escreveu e os aliados dele (`alliedSlots`: na partida,
  `Simulation.allied`, que inclui o time; no lobby, o mesmo time). Mensagem de aliados chega marcada
  (`channel: 'allies'`) e aparece em verde.

## Voz
- **WebRTC em malha**: cada jogador do canal liga direto para cada outro (bom até ~6 pessoas). O áudio não passa pelo
  servidor de jogo; ele só repassa a sinalização (`voice_signal`) e decide quem pode se ouvir (`Room.sameVoice`: os
  dois no canal de todos, ou os dois no dos aliados e aliados entre si). O remetente é o dono da conexão (KAC).
- Mensagens: `voice_join {channel}`, `voice_leave`, `voice_signal {to, data}` (oferta/resposta ou candidato ICE,
  tamanho limitado em `parseVoiceSignal`). O servidor manda `voice_state` a cada um com os membros que ele pode ver (o
  canal dos aliados só para os aliados) a cada mudança e a cada 5 s na partida (as alianças mudam).
- Cliente (`src/net/voice.ts`, `useVoiceStore`): entrar pede o microfone (com cancelamento de eco e de ruído); quem
  tem o slot menor faz a oferta; o mudo desliga a trilha local (`track.enabled`); sair fecha as ligações e solta o
  microfone. Sair da sala tira da voz.
- Interface: `VoiceBar` no topo do chat (Todos / Aliados ou Time com o número de pessoas, mudo, sair e os membros com
  o estado da ligação) e `VoiceMini` ao lado do botão do chat com o chat fechado.
- **Limite:** só STUN público (sem servidor TURN). Em redes muito fechadas (alguns 4G, redes de empresa) a ligação
  direta pode falhar: o membro aparece com o ponto vermelho e o áudio não chega. Um TURN (pago ou próprio) resolve.

## Testes
`server/room.test.ts` ("chat por canal e voz"): mensagem de aliados só para o time; quem vê qual canal; sinalização só
entre quem está no mesmo canal. Conferido no navegador com dois Chromium e microfone falso: ligação feita, áudio
tocando dos dois lados, mudo e saída.
