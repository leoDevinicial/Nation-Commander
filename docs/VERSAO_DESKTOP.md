# Versão para computador (Electron, itch.io)

30/12, pedido do responsável: versão instalável para Windows e Linux (Mac depois, se não complicar), publicada no itch.io em
"pague quanto quiser", sem certificado por enquanto, atualizações pelo Cloudflare e login social no fim. Substitui o `.exe` de
teste em Go (`docs/VERSAO_EXE.md`), que continua lá só para teste.

## Fases

| Fase | O quê | Estado |
|---|---|---|
| 1 | Casca Electron: jogo completo numa janela própria, online e contra a IA | **feita (30/12)** |
| 2 | Launcher: notícias, conta, versão, download e botão Jogar | **feita (30/12)** |
| 3 | Atualização: o jogo baixado de uma CDN (Cloudflare R2) por diferença, conferido por hash; a casca pelo itch (`butler`) | **feita (30/12)**; falta a chave do R2 para o primeiro envio |
| 4 | Login: sessão guardada pelo sistema (`safeStorage`); Google/Discord pelo navegador do sistema e volta por `nationscommander://auth` | a fazer (social no fim) |
| 5 | itch.io: página, canais `windows`/`linux`, `butler push` no roteiro de publicação | **primeiro envio feito (30/12)**; página em rascunho |

## Armazenamento das atualizações (30/12)

Bucket R2 `nations-commander-updates` (região ENAM, conta Cloudflare do jogo), com leitura pública em
`https://pub-2ea16d9e24424080bc50ff192e7ce27c.r2.dev/`. Conferido: arquivo enviado pela API e lido por esse endereço (200).
O endereço `r2.dev` tem limite de ritmo e serve para teste; para os jogadores, ligar um domínio próprio ao bucket quando houver.
O launcher baixa pelo processo principal do Electron, então o bucket não precisa de CORS.

## Launcher e atualização (fases 2 e 3, 30/12)

O app abre em `https://nationcommander.vercel.app/__launcher/`, servido de `desktop/launcher/` (mesma origem do jogo, então
lê o idioma `nc.lang.v1` e a conta guardada pelo Supabase). Mostra as notícias (`.launcher-news.json`, gerado do
`changelog.ts` com as traduções por `desktop/noticias.ts`; o canal publicado traz as mais novas), a conta, o ping dos dois
servidores (`/health`, segundo pedido, sem contar a abertura da conexão), a versão instalada e a do canal, e o botão Jogar.
Só a página do launcher recebe `window.ncLauncher` (o `preload.cjs` confere o caminho e o processo principal confere quem
chama); o jogo recebe só `ncDesktop`, com `launcher()` para voltar.

**Atualização** (`desktop/lib/updater.cjs`). No bucket:
- `channels/stable.json`: `version`, `protocol`, `required`, `minShell`, `manifest`, `filesSha256` (sha256 da lista de arquivos), `news`;
- `versions/<v>/manifest.json`: cada arquivo com caminho, tamanho e sha256;
- `files/<sha256>`: o conteúdo, endereçado pelo hash, então o que não mudou entre versões nunca é baixado nem enviado de novo.

No computador: o jogo do pacote (`resources/game`, com `.manifest.json`) e as versões baixadas em `<userData>/versions/<v>`.
A versão nova é montada em `<v>.parcial` (arquivos iguais copiados do disco, o resto baixado e conferido pelo hash), só
depois renomeada e marcada em `versao.json`; uma queda no meio deixa a anterior em uso. Ficam a nova e a anterior.
"Verificar arquivos" confere tudo pelo hash e baixa de novo só os estragados. Sem internet, joga-se a versão instalada.
`required` (protocolo mudou) troca o Jogar por Atualizar; `minShell` acima do launcher manda baixar o app novo pelo itch.
A versão do launcher é a do `desktop/package.json` (`1.0.0`), separada da do jogo; `ncMinShell` diz a mínima exigida.

**Publicar uma versão** (depois do `montar.sh`): `CLOUDFLARE_API_TOKEN=... bash desktop/publicar.sh` (`--obrigatoria`
força o Atualizar; `--teste` só conta o que subiria). Envia os arquivos que faltam, depois o manifesto e por último o
canal. A chave precisa de permissão de escrita no R2 (Account → R2 Storage → Edit) e nunca vai para o repositório.

Conferido (30/12) com um bucket simulado: 3.10.3 → 3.10.4 baixou só os 2 arquivos mudados, conferiu os 956, trocou de
versão e o jogo abriu com o arquivo novo; "Verificar arquivos" ok; sem internet, joga a instalada; troca de idioma;
pacote Linux montado com o launcher; WebSocket do Railway e do Render abertos de dentro do app.

## itch.io (30/12)

Página `nationcommander.itch.io/nation-commander-rts` (em rascunho), textos e prints em `docs/itch/`. A chave de API do itch
fica nos segredos de rede do ambiente (host `api.itch.io`), nunca no repositório. Envio, depois do `montar.sh`:

```
BUTLER_API_KEY=proxy-injected butler push desktop/out/win-unpacked nationcommander/nation-commander-rts:windows --userversion <versão>
BUTLER_API_KEY=proxy-injected butler push desktop/out/linux-unpacked nationcommander/nation-commander-rts:linux --userversion <versão>
```

Vão as pastas (com o `.itch.toml`), não o zip nem o AppImage: o butler manda só a diferença. O jogo em si se atualiza pelo
R2; um envio novo ao itch só é preciso quando o launcher muda (`minShell`). 3.10.3 enviada em 30/12 (launcher 1.0.0).

## Como funciona (fase 1)

- Pasta `desktop/`, com `package.json` próprio (Electron e electron-builder só ali): o build da Vercel e o do Railway não a veem.
- **A janela abre o endereço do site e os arquivos saem do disco.** `desktop/lib/serve.cjs` intercepta as requisições https de
  `nationcommander.vercel.app` (`session.protocol.handle('https')`) e responde com o build em `resources/game`. Para o servidor de
  jogo (`ALLOWED_ORIGINS`), o Supabase, o `localStorage` e os convites (`location.origin`), a página é o site: **nada muda no servidor
  nem no código do jogo**. Conferido em 30/12: uma origem própria (`app://...`) é recusada com 403 pelo Railway; a do site é aceita.
- `/api/*` (o `/api/geo` do idioma) segue para a internet; o resto é local, então a partida contra a IA e a Batalha Rápida funcionam
  sem internet. Rota sem extensão (`/sala/CÓDIGO`, `/painel`) devolve o `index.html`; pedidos por faixa de bytes (vídeo do filme,
  música) têm resposta 206.
- A trilha em WAV vai em Opus 192 kbps (`montar.sh`); o app troca o pedido de `.wav` pelo `.ogg` (como o `.exe` de teste).
- Segurança: sem Node na página, `contextIsolation`, `sandbox`; o preload só expõe `window.ncDesktop = { shell, platform }`. A janela só
  navega pelo site; links de fora (Patreon, Discord, manual) abrem no navegador do sistema. Permissões só de microfone (chat de voz),
  tela cheia, cursor preso e copiar. Só a chave pública do Supabase vai no app, como no site.
- Sessão própria (`persist:nations-commander` na pasta do usuário): login, opções e partidas salvas ficam entre aberturas.
- Convite pelo sistema: `nationscommander://sala/CÓDIGO` abre o app (ou leva o já aberto) para `/sala/CÓDIGO`. Uma janela só.
- Placa de vídeo dedicada (`force_high_performance_gpu`), F11 = tela cheia, sem menu, janela lembrada em `janela.json`.
  F12 abre o DevTools só fora do pacote.
- Página que morre (`render-process-gone`) é recarregada.

## Montar

```bash
bash desktop/montar.sh todos    # ou linux | win | mac
```

Faz o build com as variáveis do site publicado (reserva `wss://nation-commander-server.onrender.com`, convidado desligado), passa
a música para Opus e chama o electron-builder com a versão de `shared/version.ts`. Sai em `desktop/out/`:
`NationsCommander-<versão>-win-x64.zip` (~300 MB), `NationsCommander-<versão>-linux-x86_64.AppImage` (~270 MB) e as pastas
`win-unpacked`/`linux-unpacked` (com `.itch.toml`) para o `butler`. O Windows monta no Linux sem Wine; o Mac precisa de um Mac
(ou de uma máquina macOS do GitHub Actions) e, sem a conta Apple Developer, abre só com "Abrir" no botão direito.

Sem assinatura digital o Windows mostra o aviso do SmartScreen ("Mais informações" → "Executar assim mesmo"); o app do itch
instala sem esse aviso na maior parte dos casos.

## Conferido (30/12, 3.10.3)

No Linux, com tela virtual e o renderizador por software: abre na origem do site, `/api/geo` responde, música em Opus com 206,
rota `/sala/…`, `/health` do Railway e WebSocket aceito; menu com o globo 3D; com um build de teste com convidado, a abertura
jogável (cena do Henderson) e a partida da Batalha Rápida rodaram dentro do app sem erro na página. O `.exe` sai com nome e
versão; ainda não foi aberto num Windows de verdade.
