# Servidor de jogo no Railway (22/11)

Troca do Render (plano free: fração de CPU e hibernação; a partida longa rodava a 1/3 da velocidade) pelo Railway,
plano Hobby (US$ 5/mês com US$ 5 de uso incluídos; cobrança por segundo de CPU e memória usados). Estimativa com 30
partidas de 50 min por dia: US$ 5 a 9/mês (conta na conversa de 22/11).

O servidor usa o `Dockerfile` da raiz; `railway.json` liga a verificação de saúde (`/health`) e só refaz o deploy quando
muda código do servidor (`server/`, `shared/`, dependências): mudança só no site não reinicia partidas.

## Passo a passo

1. **Conta:** railway.com → entrar com o GitHub → plano **Hobby**. Em *Account → Usage*, definir um **limite de gasto**
   (ex.: US$ 10).
2. **Projeto:** *New Project → Deploy from GitHub repo* → o repositório do jogo → branch de publicação. O Railway acha
   o `Dockerfile` e o `railway.json` sozinho.
3. **Região:** no serviço, *Settings → Region* → **US East** (perto do Supabase, `us-east-1`).
4. **Variáveis** (*Variables*): copiar as do Render (aba *Environment*), no mínimo:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (só aqui, nunca no site)
   - `ALLOWED_ORIGINS`: os domínios do site separados por vírgula (Vercel nova, Vercel antiga se for usar este servidor
     com ela, e `https://html-classic.itch.zone` quando o jogo for para o itch.io)
   - `ALLOW_GUESTS=true` (convidados)
   - os opcionais que existirem no Render: `STATS_TOKEN`, `KAC_ADMIN_TOKEN`, `COMMUNITY_MODERATORS`, `KNPS_REGION*`
   - **não** definir `PORT`: o Railway define sozinho e o servidor lê.
5. **Endereço:** *Settings → Networking → Generate Domain* → algo como `nations-server.up.railway.app`.
   Conferir `https://<domínio>/health` no navegador.
6. **Site (Vercel):** `VITE_GAME_SERVER_URL=wss://<domínio>/ws` e um novo deploy.
7. **Supabase:** *Authentication → URL Configuration*: acrescentar o domínio novo do site (confirmação de cadastro).

## Estado em 22/11

- Projeto `grateful-balance`, serviço `nation-commander-server`, região `iad` (US East), lendo
  `leodevinicial/Nation-Commander` na branch de publicação. Endereço: `wss://nation-commander-server-production.up.railway.app/ws`.
- A variável da Vercel não pôde ser trocada (verificação em duas etapas da conta). Por isso o endereço do Railway está no
  código (`src/net/servers.ts`) como **principal**, e o `VITE_GAME_SERVER_URL` da Vercel (o Render) virou a **reserva**.
- Alternância (`src/net/failover.ts`; regra nova em 24/12): 12 s sem conexão → sonda os dois (`/knps/ping`) e só troca se o
  atual não responde e o outro responde. Na reserva, fora de sala, volta ao principal a cada minuto e antes de criar ou
  entrar numa sala. Os dois gravam no mesmo Supabase e a partida tem um dono (`RAILWAY_SERVICE_ID`/`RENDER_SERVICE_ID`): o
  outro só a abre depois que o dono a libera ou fica 100 s sem gravar. `VITE_PRIMARY_SERVER_URL` troca o principal; `=off` desliga. Com várias regiões (`VITE_GAME_SERVERS`), não age.
- O Render (plano free) segue ligado como reserva: dorme sem uso e leva ~30–60 s para acordar numa troca.

## Depois

- Logs e uso: painel do serviço (*Deployments*, *Metrics*). O `/health` mostra salas e partidas.
- Partidas em andamento são gravadas no Supabase a cada 30 s e no desligamento (cada deploy): voltam sozinhas.
- O Render pode ficar ligado em paralelo até a troca ser confirmada; depois, desligar para não haver dois servidores.

## Contas e GitHub (13/12)

- O `grateful-balance` fica no workspace **Hobby** do Railway (não na conta trial que entra pelo GitHub nem na conta
  `nationscommander` criada em 13/12, que estão vazias ou só com o projeto de teste `poetic-creativity`).
- Em 13/12 o Railway perdeu o acesso ao GitHub ("Could not load branches") e deixou de receber as publicações (o servidor
  ficou no `8702170` enquanto a branch já estava na 1.8.13). Conserto: desinstalar o *Railway App* no GitHub, instalar
  de novo a partir da conta Hobby (*Connect Repo → Configure GitHub App*), religar o repositório e a branch
  `claude/serene-bell-7cjnhp` e clicar em *Deploy*. **Redeploy** só repete a versão antiga.
- Conferir depois de publicar: `https://nation-commander-server-production.up.railway.app/health` mostra `"version"`.
- O conector do Railway no Claude ainda não enxerga o workspace Hobby: o deploy é feito pelo painel.

## Tempo para salvar ao atualizar (24/12)
Ao publicar, o Railway avisa o servidor antigo (SIGTERM) e, sem configuração, pode cortá-lo logo em seguida: o último
salvamento e o aviso "servidor atualizando" se perdem, e a partida volta até 30 s atrás. No painel, em *Variables* do
serviço, criar `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` com `20`. Não está no `railway.json` porque a documentação e os relatos
divergem no formato aceito, e um valor recusado impediria a publicação.
