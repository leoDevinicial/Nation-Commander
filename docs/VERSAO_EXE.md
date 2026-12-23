# Versão de teste em .exe (Windows)

23/12, pedido do responsável: testar as novidades antes de publicar. `bash scripts/desktop/montar.sh [saída]` gera `NationsCommander-Teste.exe`
(~76 MB, Node + Go + ffmpeg) a partir do código da branch. Nada dele vai para o site nem para o servidor.

- Um arquivo só (`scripts/desktop/main.go`): o build do jogo vai dentro, é servido em `127.0.0.1:47914` (só para a própria máquina, confere o
  `Host`) e abre numa janela do Edge (ou Chrome) com perfil próprio em `%LocalAppData%\NationsCommanderTeste`. Fechar a janela encerra.
- Porta fixa: as partidas salvas ficam presas ao endereço. A trilha em WAV vai em Opus 192 kbps; o site continua com o WAV.
- Entra como convidado e funciona sem internet. **Só contra a IA**: multijogador, Sandbox, tutorial e ranking dependem do servidor.
- Sem assinatura digital: o Windows mostra o aviso do SmartScreen. É para teste do responsável, não para distribuir aos jogadores.
- Conferido no Wine (abre, serve, chama o navegador com os argumentos certos e encerra) e com uma partida de 1914 servida por ele no Chromium.

**Sem baixar nada:** cada push também gera o site de teste da Vercel (`nationcommander-git-<branch>-leodevinicial.vercel.app`, pede login na Vercel);
o Railway recusa essa origem, então nele também só funciona contra a IA.
