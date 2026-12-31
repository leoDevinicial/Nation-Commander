# Passagem de bastão — para o próximo Claude continuar o Nation Commander

Este arquivo é o ponto de partida para quem pega o projeto numa conversa nova (outra conta, mesma repo). Leia-o inteiro
antes de mexer em qualquer coisa. Depois leia `CLAUDE.md` (regras curtas) e
`docs/BALANCEAMENTO_E_PROGRESSAO.md` (direção de design + tabela "Estado da implementação").

Última atualização: **08/11/2026**. **Tudo publicado:** a branch de publicação `claude/serene-bell-7cjnhp` está no
commit `1a42a6d` (tutorial narrado em pt/en/es, feedback de 08/11 e exército a 1/5 do custo); só este handoff está à
frente, na branch de trabalho `claude/friendly-maxwell-ssxv7n` (seção 0.1). Não há pedido pela metade. O que mudou está
no topo da seção 0.4; o que dá para fazer em seguida está na seção 0.45.

**22/12:** publicada até a 2.6.3 (`5de55b5`). Branch mais nova `claude/laughing-cray-h43f8q`, a partir de `e57fcb6` (2.6.0, publicada). Traz a 2.6.1, correções de
quedas, **publicada em 22/12** (`9dcbe74`): `docs/QUEDAS_E_RECONEXAO.md`, seção de 22/12.

**24/12 (2.7.2):** **publicada** (`69ec5dc`) só com rede, otimização e correções (`docs/QUEDAS_E_RECONEXAO.md`,
`docs/OTIMIZACAO_24_12.md`). **(Regra encerrada em 26/12, com o lançamento.)** A Grande Guerra era surpresa: nada dela (código, texto, som, documento ou mensagem de commit) vai para a
`claude/serene-bell-7cjnhp` até o usuário mandar. Enquanto isso, **não** publicar por fast-forward desta branch: parta da publicada numa
worktree, leve só o que é do jogo normal e procure `epoch|grande guerra|great war|1914|zepel|W1-` no diff e no `dist/`.

**24/12 (Kaiser Analysis Panel):** o `/painel` virou o KAP (`docs/KAISER_ANALYSIS_PANEL.md`): coleta nova no navegador e no servidor, motor de
causas em `server/kap/`, abas novas e decodificador de pilha. **Publicado em 24/12 como 2.8.0**
(`6006fba`), só o painel, por uma branch limpa a partir da `69ec5dc`. **25/12:** chave de detalhes nova e campo para digitá-la, publicados (`cc47535`).

**25/12 (2.8.1, placa integrada e Chromebook):** desenho mais leve com a mesma imagem (`docs/OTIMIZACAO_PLACA_INTEGRADA.md`). **Publicado em 25/12**
(`543ba73`), por uma branch limpa a partir da `cc47535`. Conferir o ganho de FPS nos relatórios `perf` da 2.8.1.

**25/12 (2.8.2, prédios em lote):** segunda parte do mesmo doc (prédios, andaimes, fumaça e rua vazia). **Publicado em 25/12** (`f49db31`), por uma branch
limpa.

**31/12 (3.11.0, publicada, `503daa8`):** menu e interface da partida refeitos: sala de operações com o planeta sobre a mesa, lista de ordens e HUD de chapa cinza-oliva encaixada nas bordas, no lugar do azul-marinho com latão (`docs/IDENTIDADE_CAMPANHA.md`).

**30/12 (filme, quarto corte da parte 1):** a pedido, o caminhão do filme passou a ser o do jogo (malha exportada), os dedos foram encurtados para a proporção de gente em todos os personagens, a tropa de fundo
foi refeita (farda em pano simulado, carga com peso, andar sem tranco) e os personagens ganharam carisma sem mudar falas (`docs/FILME.md`). **O responsável pediu muito menos imagens no chat: mandar só o vídeo.**

**30/12 (filme, terceiro corte da parte 1):** a pedido, o andar passou a usar movimento humano gravado, os dedos no fuzil foram refeitos e o pátio ganhou um plano aberto e tropa ao fundo, gritando por armas e munição (`docs/FILME.md`). Nenhuma fala mudou. As tomadas prontas não estão no repositório, só o que as refaz.

**29/12 (filme, fora do jogo):** "A Próxima Ordem", curta em Blender (`docs/FILME.md`, `scripts/filme/`). Amanda, medalhão e Karl aprovados; a pedido, as oito cenas foram juntadas num primeiro corte de cerca de 6 minutos, com os três bronzes dos fundadores no QG. A linha do tempo está em `scripts/filme/roteiro.py`. As tomadas renderizadas ficam fora do repositório e se refazem com `cenas.py`. O filme não muda o jogo. Segundo corte da parte 1 (cenas 1 a 4) no mesmo dia, com água, olhos, atuação, mãos, corpo andando e sons refeitos; as cenas 5 a 8 esperam o mesmo tratamento.
**30/12 (3.10.4, publicada, `df9b20d`):** perda da imagem 3D: escondido, o jogo solta a placa; volta com a mesma luz; 3D recusado tenta de novo sozinho (`docs/QUEDAS_E_RECONEXAO.md`, seção de 30/12).
**29/12 (publicada com a 3.10.4):** canto dos olhos corrigido no Henderson e no Alarcón da abertura (`public/rostos/vidal*` e `moreno*`; na malha, `eye-corner1` é o canto de fora).
**29/12 (3.10.0, publicada):** três pessoas falam na abertura (General Henderson, Cabo Wùfēi, Sargento Alarcón), naturais, cada uma com o seu lugar e a sua voz (`docs/AJUDANTE_DE_ORDENS.md`). Segunda rodada: queixo guiado pela abertura medida na voz, olhos que saltam e encaram quem joga, momentos dentro da frase, luz de fio no cabelo. Terceira: movimento em fila (olhos, testa, cabeça, ombros), pescoço e tronco próprios, respiração. Quarta: Wùfēi e Alarcón refeitos, e rosto e mapa passam um para o outro sem corte (`passage.ts`). **3.10.1, publicada:** a pessoa sai do quadro antes de o mapa aparecer. **3.10.2, publicada:** em internet lenta a cobertura abria aos 4 s e os rostos eram descartados; agora baixam desde o pedido da partida (`aide/preload.ts`) e têm até 12 s próprios; quem já joga vê a abertura uma vez, ao pedir a Batalha Rápida. **3.10.3, publicada:** a boca seguia o `currentTime`, que no celular anda em blocos de 100 ms; agora segue `audio/voiceClock.ts`, com a demora da tela compensada.
**29/12 (3.9.0, publicada):** abertura jogável com narração para quem nunca jogou (`docs/ABERTURA_JOGAVEL.md`).
**29/12 (3.8.3, publicada):** primeira partida do novato: Batalha Rápida no botão grande, Fácil e três objetivos (`docs/PRIMEIRA_PARTIDA.md`).
**28/12 (3.8.2, publicada):** ruína de prédio destruído fica 95 s em vez de 150 s (`RUIN_LIFE`, `docs/DANO_EM_PREDIOS.md`, seção 6).
**28/12 (3.8.1, publicada):** o zepelim e a primeira obra de cada tipo não travam mais: os programas de vídeo deles entram no pré-aquecimento (fim do `docs/OTIMIZACAO_PC.md`).
**28/12 (3.8.0, publicada):** miniaturas dos botões em worker no celular (`docs/MOBILE_UPDATE.md`) e PC Update: poço de desenho, formas juntas nos passes de sombra e oclusão e luzes num bloco, só no computador (`docs/OTIMIZACAO_PC.md`).
**28/12 (3.7.0, publicada):** Mobile Update: toque, câmera, vibração, ritmo e menos leituras da placa; segunda parte com ordem num toque, área, planta e estrada pelo dedo e painel em pé (`docs/MOBILE_UPDATE.md`).
**28/12 (3.6.3, publicada):** Alto, Ultra e Ultra+ abrem leves no celular e só sobem se o ritmo não cair (fim do `docs/NITIDEZ_NO_CELULAR.md`).
**28/12 (3.6.2, publicada):** correção do celular lento na 3.6.1 (o ajuste aprendido por aparelho tinha sido esquecido; fim do `docs/NITIDEZ_NO_CELULAR.md`).
**28/12 (3.6.1, publicada):** celular bem menos pixelado, com a resolução que só sobe se o ritmo não cair (`docs/NITIDEZ_NO_CELULAR.md`).
**28/12 (3.6.0, publicada):** petróleo no mar com plataformas, gemas que rendem todo dia e podem ser saqueadas, termelétrica a combustível (`docs/PETROLEO_NO_MAR_E_ENERGIA.md`).
**28/12 (3.5.6, publicada):** desenho direto, listas por câmera e menos memória por quadro, com a mesma imagem (`docs/OTIMIZACAO_28_12.md`).
**28/12 (3.5.5, publicada):** IA justa no Fácil e no Normal: teto de exército, incursões antes da conquista e revezamento no jogo normal (`docs/IA_JUSTA.md`).
**28/12 (3.5.4, publicada):** correções da análise de duas partidas longas (IA sem caixa, mina, prazo da ofensiva, avisos) e visão em todo o próprio território, blindado de 1914 mais fraco, refinaria como usina e avisos de armazém sem repetição (fim do `docs/LOTE_28_12.md`).
**28/12 (3.5.3, publicada):** entrada na partida sem congelar: a cena só aparece pronta (`GameRuntime.whenOpen`, fim do `docs/OTIMIZACAO_27_12.md`).
**28/12 (3.5.2):** aeronaves e placas no pré-aquecimento (fim do `docs/OTIMIZACAO_27_12.md`), zepelim a 2,5 (`AIRSHIP_BIG`) e o lote de `docs/LOTE_28_12.md` (montanhas sem pedras soltas, neve, bombas pela passagem, Renault fechado, arsenal de 1939 no painel).
**27/12 (3.5.1):** painéis que só se refazem quando algo muda (`src/game/keepSame.ts`; fim do `docs/OTIMIZACAO_27_12.md`).
**27/12 (3.5.0, Batalha Rápida):** publicada em 27/12 por ordem do responsável. Batalha curta de entrada (`docs/BATALHA_RAPIDA.md`).

**27/12 (3.4.0, diário da partida):** publicada (e a 3.4.1, placa menor no celular deitado). Jornalzinho ao lado do minimapa, edição do fim, tropas com história e
reações da cidade (`docs/DIARIO_DA_PARTIDA.md`), mais a voz do V-2 regravada.

**27/12 (3.2.0, patentes):** publicada por ordem do responsável. Sistema de patentes (`docs/PATENTES.md`): conta no servidor, placa no menu, tela, fim da
partida, lobby e salas. Títulos do ranking mensal viraram Campeão, Vice-campeão e Terceiro, e o cartão da 1.8.0 saiu do menu. Falta ver uma partida real entre duas contas. Junto foi corrigida a opção
"Partida contra a IA no seu aparelho" (`localAi`), que não ficava guardada no aparelho.

**26/12 (3.1.2):** uma voz de cada vez: o aviso do assessor cala a fala do rádio (`AudioService.announce`); fim da travada do primeiro veículo (`docs/OTIMIZACAO_26_12.md`, última seção).

**26/12 (3.1.1):** publicada por ordem do responsável: zepelim com o dobro do tamanho no céu (`AIRSHIP_BIG` = 2) e abertura mais fluida (`docs/ABERTURA_RADAR.md`, seção "Fluidez").

**26/12 (3.1.0):** publicada por ordem do responsável, a partir da `claude/dazzling-curie-0q7db1`. Volta direta em até 10 min e registro de cada queda
(`docs/QUEDAS_E_RECONEXAO.md`), mapa-múndi das duas guerras fluido, prédios de frente para a estrada, otimização (`docs/OTIMIZACAO_26_12.md`), três Panzerschreck, voz de rádio de
1914, condutores nos veículos abertos, veículos 30% maiores, zepelim quase duas vezes maior (`docs/VEICULOS_EPOCA.md`, seção 30) e borda do mapa Europa
(`docs/MAPA_EUROPA.md`). Falta conferir em placa de vídeo real e em celular, e o responsável ouvir as vozes.

**26/12 (3.0.3):** publicada por ordem do responsável, a partir da branch `claude/dazzling-curie-0q7db1`. A intro virou uma mesa de radar em 3D com som, que se fecha no planeta do menu, agora
cartográfico e nas mesmas cores, em todas as telas fora da partida (`docs/ABERTURA_RADAR.md`, `docs/PLANETA_CARTOGRAFICO.md`).

**26/12 (3.0.2):** publicada por ordem do responsável, a partir da branch `claude/dazzling-curie-0q7db1`. O filme da virada só pode ser pulado da segunda vez em
diante, por um botão em película que se segura (`EpochSkip.tsx`; `docs/FILME_DA_VIRADA.md`), e a passagem do B-17 filmado para o low poly foi refeita (fusão
contínua no lugar do mosaico de triângulos; `docs/filme_virada/passagem/`).

**26/12 (3.0.0, "Great Wars"):** Grande Guerra **lançada**, por ordem do responsável. A branch publicada foi juntada à de trabalho (os sete commits limpos já
estavam aqui), então publicar volta a ser fast-forward. Antes de subir, os três planos de 1939 do filme saíram por direitos incertos (`docs/FILME_DA_VIRADA.md`).
O changelog tem agora `title` opcional (nome da atualização, igual em todas as línguas). Guia: capítulo 23 novo; Glossário virou 24.

**26/12 (lançamento da Grande Guerra, decisão do responsável; lançada em 26/12):** quando ele mandar publicar, o modo entra nas novidades do jogo como uma única
atualização gigante chamada **Great Wars** (mesmo nome em todas as línguas), e não em várias notas pequenas. Antes: conferir os direitos das imagens do filme e a
licença dos sons antigos.

**26/12 (Segunda Guerra: todos os sons; não publicar):** `docs/VEICULOS_EPOCA.md`, seção 29. Gravações CC0 em `guerra2-*.mp3`; ao preparar uma publicação só do
jogo normal, procurar também `guerra2` no diff e no `dist/`. Falta o responsável ouvir e os testes em aparelho de verdade. Pendente antes do lançamento:
conferir a licença dos sons antigos gerados em conta gratuita do ElevenLabs (lotes 33 em diante do catálogo).

**26/12 (Segunda Guerra: Browning M2 e Explorador; não publicar):** `docs/INFANTARIA_EPOCA.md`, última seção. Com isso o responsável fechou os modelos de 1939
(cidade e indústria ficam os de 1914). Os sons vieram logo depois (acima).

**26/12 (Grande Guerra: equilíbrio da IA e fim do zepelim; não publicar):** hora, tamanho e revezamento das ofensivas em `PACE` (`docs/IA_GRANDE_GUERRA.md`, "Ritmo e
equilíbrio"), IAs de ilha e península que não atacavam corrigidas, e os zepelins saem de serviço na virada (`docs/VEICULOS_EPOCA.md`, seção 11). Falta: o
responsável jogar uma partida no Normal para sentir o ritmo, e os sons.

**26/12 (Segunda Guerra: espião, Base Aérea e Canhão de Costa; não publicar):** modelos escolhidos pelo responsável em `epochSpy.ts`, `epochAirbase39.ts` e
`epochCoastGun16.ts`, só visual (regras iguais). Corrigido: depois da virada os prédios ficavam com a cara de 1914, porque o modelo lia a era do jogador (sempre 1
no modo); agora lê a guerra do país (`BuildingVisual`, `opts.war`/`outdated`), e fábrica, Base Militar, porto e Centro de Comando de 1939 também aparecem.
Provisório: o tiro do canhão de 16 polegadas usa o som do de 6. Falta: IA que ataca mais cedo e os sons.

**26/12 (Grande Guerra: IA e efeitos):** ofensivas da IA em fases (`docs/IA_GRANDE_GUERRA.md`) e explosões, crateras, som e reação das tropas mais
cinematográficos (`docs/EFEITOS_GRANDE_GUERRA.md`), só no modo. Não publicado. Falta: FPS em placa real e ouvir os sons novos.

**25/12 (Segunda Guerra: Base de Foguetes V-2):** o silo vira Grande Projeto só em 1939, com o V-2, a carreta que o ergue e a decolagem (`docs/VEICULOS_EPOCA.md`,
seções 27 e 28; sons provisórios). Fechado até o arsenal de 1939 abrir. Em voo, nada derruba o V-2.

**25/12 (Segunda Guerra: Humber, leFH 18M e Tipo XXI):** blindado, obuseiro (com caminhão próprio) e submarino de 1939 (`docs/VEICULOS_EPOCA.md`, seção 18). Sons
provisórios. **Não publicar** (surpresa). Depois: caça Zero e reconhecimento P-38 (seção 19), também com som
provisório, e a antiaérea Wirbelwind (seção 20, idem). Lança-foguetes T40 Whizbang (seção 21), que só entra com o arsenal de 1939. Contratorpedeiro Yukikaze (seção 22), pesqueiro Changri-lá (seção 23, com as datas certas; também no jornal do modo), cargueiro Thistlegorm (seção 24), encouraçado King George V (seção 25) e lancha de desembarque Higgins com rampa que baixa (seção 26). Os modelos escolhidos para 1939 estão feitos; faltam gravações, peças das melhorias e a abertura do arsenal de 1939. O M1 dos engenheiros é mesmo o Garand (confirmado). Atirador com traje próprio nas duas guerras: camuflado francês em 1914 e Tarnhemd Sumpfmuster 43 em 1939 (`docs/INFANTARIA_EPOCA.md`, seção 3), com o pano que se move por molas e, em 1939, rosto facetado sem feições (`docs/TECIDO_DOS_TRAJES.md`; a expansão proposta na seção 6 espera a escolha do responsável)

**25/12 (Segunda Guerra: T26 Pershing, B-17 e STG44):** tanque e bombardeiro de 1939, com os sons (`docs/VEICULOS_EPOCA.md`, seções 15 e 16), e as armas da infantaria (STG44) e do atirador (Mosin-Nagant 91/30) (`docs/INFANTARIA_EPOCA.md`, seção 3; sons provisórios). O responsável manda os
próximos modelos aos poucos. **Não publicar** (atualização surpresa).
Depois: BAR nas Forças Especiais de 1939 (`barRifle`, fogo contínuo `BAR_FIRE`), Panzerschreck no antitanque e M1 Garand nos engenheiros, todos com som provisório; das Forças Especiais, a tropa só entra na partida com o arsenal de 1939, ainda por fazer.

**25/12 (a virada acontece na partida):** aos 26:07 (11/11/1918) o fogo cessa, passa o filme e a partida segue em 1939, com trégua de 45 s e o
arsenal da Segunda (`shared/sim/epochClock.ts`; `docs/GRANDE_GUERRA_INTERFACE.md`, "Virada de era"). Falta o responsável escolher os modelos de 1939 que ainda
usam os de 1914. **Não publicar.**

**25/12 (filme da virada):** o filme de arquivo de 1 minuto está no jogo (`docs/FILME_DA_VIRADA.md`), e baixa no aviso do armistício. Conferir os direitos dos três planos de 1939 antes de publicar o modo.

**25/12 (virada 1914 → 1939 e animações):** a virada de era (`docs/GRANDE_GUERRA_INTERFACE.md`, "Virada de era"); abertura de cinema, quedas, carcaças e explosões da época.
**Não publicar.**

**25/12 (2.8.3, botão da mão):** controles de toque abaixo da segunda linha da barra (`docs/ALERTAS_E_HUD.md`, fim). **Publicado em 25/12**
(`788de70`), por uma branch limpa; a próxima parte da `788de70`.

**24/12 (2.8.0):** o `/painel` virou o Kaiser Analysis Panel (`docs/KAISER_ANALYSIS_PANEL.md`): coleta nova, motor de causas em `server/kap/`,
abas novas e decodificador de pilha.

**25/12 (2.8.1, placa integrada e Chromebook):** desenho mais leve com a mesma imagem (`docs/OTIMIZACAO_PLACA_INTEGRADA.md`). Só cliente.

**25/12 (2.8.2, prédios em lote):** segunda parte do mesmo doc (prédios, andaimes, fumaça e rua vazia). Só cliente.

**25/12 (2.8.3, botão da mão):** controles de toque abaixo da segunda linha da barra (`docs/ALERTAS_E_HUD.md`, fim). Só cliente.

**22/12 (2.7.1, refino dos aviões):** **publicada em 22/12** (`7b80f90`), com o bombardeiro 25% mais rápido; `docs/AIR_UPDATE.md`, "Refino de perto".

**22/12 (2.7.0, Air Update):** **publicada em 22/12** (`8e12c9b`): `docs/AIR_UPDATE.md`.

## 00. Checklist de chegada (faça nesta ordem, antes de qualquer pedido)

1. **Branch.** Descubra qual branch o ambiente mandou usar (o prompt do sistema diz "Develop on branch …").
   - Se for uma branch **nova** (outra conta), crie-a a partir da linha principal **sem perder nada**:
     ```bash
     git fetch origin claude/friendly-maxwell-ssxv7n claude/serene-bell-7cjnhp
     git checkout -B <branch-nova> origin/claude/friendly-maxwell-ssxv7n
     git push -u origin <branch-nova>
     ```
     A `claude/friendly-maxwell-ssxv7n` contém tudo (é a linha mais nova; a `claude/serene-bell-7cjnhp` é a publicada e
     está igual ou atrás dela). Confira com
     `git merge-base --is-ancestor origin/claude/serene-bell-7cjnhp origin/claude/friendly-maxwell-ssxv7n && echo ok`.
     A antiga `claude/youthful-dijkstra-a45emp` está parada em `265d772`: não parta dela.
   - Se for a própria `claude/friendly-maxwell-ssxv7n`, só `git pull`.
   - **Nunca** reescreva histórico, force push, merge ou PR sem o usuário pedir. Não use branches `ccr-…` nem as antigas.
2. **Instalar e verificar:** `npm ci && npm test && npm run lint && npm run typecheck`. Em 08/11: **745 testes** (85
   arquivos), lint e typecheck limpos. Se algo falhar logo na chegada, investigue antes de mudar qualquer coisa.
3. **Anote aqui (seção 0.1)** a branch nova, o commit de partida e o resultado dos testes, e atualize o `CLAUDE.md`
   ("Branch de trabalho atual"). Commit pequeno só com isso.
4. **Leia:** este arquivo → `CLAUDE.md` → `docs/BALANCEAMENTO_E_PROGRESSAO.md` → a página do sistema que for mexer.

## 0.0 Como publicar (o usuário fala "publica", "publique", "pode publicar", "pode lançar tudo")

O jogo publicado (Vercel = cliente, Render = servidor) sai da branch **`claude/serene-bell-7cjnhp`**. Publicar é um
fast-forward dela até a branch de trabalho, **só quando o usuário pede com essas palavras naquela mensagem**:

```bash
npm test && npm run lint && npm run typecheck && npm run build
git fetch origin claude/serene-bell-7cjnhp
git merge-base --is-ancestor origin/claude/serene-bell-7cjnhp HEAD && echo pode
git push origin <branch-de-trabalho>:claude/serene-bell-7cjnhp
```

Se o `merge-base` falhar (alguém publicou algo que não está na sua branch), **pare e avise o usuário**; não force.
**Antes de publicar novidade para o jogador:** subir `GAME_VERSION` (`shared/version.ts`) e pôr a entrada no topo de
`src/ui/changelog.ts` (com en/es). É a versão nova no changelog que dispara o popup de novidades; o lote de 23/11 saiu
sem isso e o jogo seguiu dizendo 1.6.3 até a 1.6.4.
**Railway atualiza sozinho** (19/12, confirmado pelo usuário; a nota de 13/12 dizia o contrário): o push na
`claude/serene-bell-7cjnhp` dispara o deploy do serviço `nation-commander-server`. Publicar reinicia o servidor e derruba
as partidas em andamento: só publicar quando o usuário pedir.
Commits e push na branch de trabalho podem (e devem) acontecer a cada entrega, sem pedido; publicar, não.

## 0.1 Contas e branches (histórico)

- **01/11/2026 — conta de 30/10 volta a assumir:** continua na mesma branch `claude/youthful-dijkstra-a45emp` (pedido
  do usuário: sem branch nova), a partir do commit `cbd76a1`; `npm ci`, 624 testes, lint e typecheck limpos.
- **01–02/11/2026 — feedback de partida real (7 prints), entregue nesta ordem:** depósito esgotado visível, sem caminho de
  cascalho no mapa, tanque/silo 2×2 e armazém 3×3, energia em todas as construções (`docs/REDE_ELETRICA.md`),
  construtores por obra (`docs/CONSTRUTORES.md`), pesquisa nacional em árvore e caixa do país (`docs/CAIXA_DO_PAIS.md`).
  O ritmo da IA no `sim-economia` caiu de 8 para 5 dos 9 critérios (eras 1–2 min mais lentas, era 3 até 22:00 em
  menos IAs); números nos docs de cada sistema. Último commit: `e31378f`; 641 testes.
- **01/11/2026 — conta que fez as entregas de 30/10 a 01/11:** branch `claude/youthful-dijkstra-a45emp`, criada de
  `claude/serene-bell-7cjnhp` no commit `20bdcc5`. Tudo publicado até o commit deste handoff (01/11, noite).
- **30/10/2026 — conta anterior:** branch `claude/serene-bell-7cjnhp` (hoje é a de publicação).
- **02–04/11/2026 — mesma branch `claude/youthful-dijkstra-a45emp`:** 61 commits (seção 0.4), tudo publicado até
  `ddc8afc`; 708 testes. O usuário passou a outra conta (Claude Pro) por limite de uso em 04/11.
- **04/11/2026 — conta nova (Claude Pro):** branch `claude/friendly-maxwell-ssxv7n`, avançada (fast-forward) até
  `265d772` da `claude/youthful-dijkstra-a45emp`; `npm ci`, 708 testes (78 arquivos), lint e typecheck limpos. A partir
  daqui a branch de trabalho é esta; a `claude/youthful-dijkstra-a45emp` fica parada em `265d772`.
- **04/11/2026, noite — mesma conta:** 24 lotes de som recebidos e catalogados (lotes 9–32) e depois implementados de
  uma vez (seção 0.4). Publicado em `fd86870`; depois, caça a bugs (demolição, `926f440`) e ajustes de áudio do
  feedback (contagem, música de guerra, +3 dB nos efeitos, aviso de ataque), publicados em `39d7ace`. 711 testes.
- **05–08/11/2026 — mesma conta e branch:** interface "Sala de Situação", diplomacia no mapa, painel de números,
  trailer, lotes de som 33–39 (ElevenLabs), tutorial narrado e duas rodadas de feedback. Publicado em `1a42a6d`;
  745 testes (85 arquivos).
- **13/12/2026 — sessão nova:** branch `claude/brave-albattani-1o66ak`, no mesmo commit da
  `claude/friendly-maxwell-ssxv7n` e da publicada `claude/serene-bell-7cjnhp` (`8702170`, versão 1.8.11); `npm ci`,
  905 testes (113 arquivos), lint e typecheck limpos. A partir daqui a branch de trabalho é esta.
- Próxima conta: acrescente uma linha aqui (data, branch, commit de partida, testes).

## 0.2 Infraestrutura e coisas que só o usuário faz

- **Render** (servidor): plano **free**, região padrão (Oregon, sem `region` no `render.yaml`). Dorme após ~15 min sem
  uso (~1 min para acordar). Variáveis: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (nunca no cliente/commit),
  `ALLOWED_ORIGINS`, `ALLOW_GUESTS`, opcional `KAC_ADMIN_TOKEN` (painel `/kac`), e para várias regiões
  `KNPS_REGION`, `KNPS_REGION_LABEL`, `KNPS_REGION_LETTER` (ver `docs/knps/KNPS_REGIONAL_INFRASTRUCTURE.md`).
- **Vercel** (cliente): `VITE_GAME_SERVER_URL`, `VITE_SUPABASE_*`; para várias regiões, `VITE_GAME_SERVERS`.
- **Supabase** (`vzzzfseliawtnodsysrn`): você **não tem acesso**. Migrações novas vão em `supabase/migrations/` e o
  usuário roda o SQL à mão; espere ele dizer "pronto" antes de depender delas. Todas as migrações do repositório já
  foram aplicadas até 01/11 (inclusive `kac_events`).
- **Decisão do usuário (01/11):** quando o jogo for monetizado, eles vão pagar servidores em várias regiões. O código
  do KNPS-08 já está pronto para isso; até lá, um servidor só. Recomendação registrada: mover para a Virgínia num
  plano pago (é o maior ganho de ping para o Brasil).
- **Divulgação (01/11):** o usuário e o irmão começaram a divulgar o jogo e criar perfis. O irmão fez o trailer; foram
  feitos também um vídeo de combate de 36 s sem texto e o vídeo "Drone Update" (terceira pessoa + FPV, sem texto). Passo
  a passo em `scripts/video/README.md` e `scripts/video/drone/`; os vídeos em si não estão no git.

- **ElevenLabs** (conector MCP): sons e narração saem dele e gastam créditos do usuário. Em 07/11 os créditos acabaram
  no meio da narração e o usuário comprou mais 35 mil; se acabar de novo, avise e espere.
- **Render demora mais que a Vercel:** depois de publicar, o cliente novo sobe em ~1 min e o servidor leva vários
  minutos. Nesse intervalo, recurso novo que precisa do servidor (ex.: sala `tutorial`) dá "Mensagem inválida". Daqui
  o contêiner não alcança o Render (proxy recusa); para conferir, rode o build do Dockerfile localmente.

## 0.3 Regras que já custaram caro (não repetir)

- **Responder em português**, curto, dizendo o que mudou, o que foi verificado e o que **não** foi.
- **Nunca `pkill -f <padrão>`** quando o padrão aparece no próprio comando (mata o shell, exit 144). Mate por PID.
- **Busca de bugs profunda é o padrão do projeto:** o usuário pede "procure bugs a fundo" a cada atualização; um
  feedback dos jogadores elogiou que é difícil achar bug. Reproduza com teste (que falhe sem a correção) antes de corrigir.
- **Servidor autoritativo (KAC):** toda mensagem/comando novo é validado no servidor e o dono vem da conexão. Nada do
  KNPS (rede) pode mudar regra, velocidade ou tempo para um jogador.
- **Ids opacos (KAC-06):** nunca ordenar por id para dizer "mais antigo"; use a ordem de `Simulation.entities`.
- **Prettier só em arquivo novo** (`npx prettier --write --single-quote --print-width 180`). Nunca no
  `GameRuntime.ts` inteiro. Não "arrume" a formatação de arquivos que você não criou.
- **Vite recarrega a página** se você editar arquivo do projeto durante um teste longo no navegador.
- **Orçamento dos modelos:** até ~6 mil triângulos por prédio **no nível 10** (os módulos de melhoria somam ao modelo
  base). O poço de petróleo é o maior (~6.260 no nível 10); não acrescente nada nele sem tirar outra coisa.
- **Altura sólida:** ao mudar a altura de um modelo, ajuste `shared/sim/buildingHeights.ts` (colisão do drone); o teste
  `src/test/buildingHeights.test.ts` exige ±10% da altura do modelo, exceto os tipos em `SPARSE_BUILDINGS`.
- **Módulos de melhoria** (`render/models/upgradeModules.ts`) usam coordenadas fixas do modelo base. Ao redesenhar um
  prédio, leia o bloco dele (ex.: `const SILO`, `const MINE`, `const OIL_TANK`) e mantenha livres os lugares que os
  níveis 2–10 ocupam, ou ajuste o módulo junto. Confira a prévia no nível 10.
- **Nada de textura fotográfica nem cartão recortado (alpha test)** na vegetação ou nas pedras: foi a causa dos
  "bugs visuais" das árvores (ponta escura saindo da copa, bordas serrilhadas). Tudo é geometria facetada com cor por
  vértice; ao deformar um icosaedro, una os vértices antes (`mergeVertices`) para não abrir frestas.
- `.audit/`, `zz_*` e `video/` são locais (excluídos via `.git/info/exclude` nesta máquina; numa máquina nova, **não
  commite** arquivos de prévia nem vídeos — apague antes do commit).

## 0.35 Ferramentas de caça a bugs (usar quando o usuário pedir "procure bugs")

- `npx tsx scripts/qa-invariantes.ts 1,2,3 30 4 random brutal` — partidas longas no servidor real (Room) com um
  "humano" pilotado pela IA mandando ordens pelo caminho real; confere NaN, vida, recursos, posições, salvamento.
- `npx tsx scripts/qa-fuzz-ordens.ts 30000 1 1` — fuzz estruturado dos 45 tipos de ordem (último argumento 1 = Sandbox).
- `npx tsx scripts/qa-fuzz.ts 20000 1` — fuzz de mensagens com valores maliciosos.
- `npx tsx scripts/qa-salvamento.ts 1,2,3 8 4` — salvar e retomar no meio: a retomada tem que ser idêntica.
- Navegador: `.audit/ui_sweep.cjs` (local, não versionado) foi o padrão; botão do menu é "Nova Partida".
- Última rodada (04/11, noite): 7 partidas longas (Brutal em mapas sorteados, Oceano Central, Arquipélago) sem
  invariante quebrada; fuzz de mensagens e de ordens sem exceção (o fuzz de ordens passou a gerar os comandos de 02–04/11:
  comércio, demolir, zoneamento, Marinha, construtores); retomada idêntica; navegador (contra a IA, Sandbox com combate
  e em inglês) sem erro no cliente nem no servidor. Achado e corrigido: demolição de tanque de petróleo/armazém
  (`926f440`). Na página, o menu sai no idioma do navegador: use `locale: 'pt-BR'` no Playwright e pule a apresentação
  ("Pular por agora" → "Pular mesmo assim").

## 0.4 O que mudou desde 31/10 (mais recente primeiro; detalhes no `git log` e nas docs citadas)

**26/12 — Otimização profunda e agenda de quadros do KGPS (não publicada, junto com o mapa fluido e as quedas):** uma volta pela cena
por quadro (`FrameScene`), clarões em lote (`QuadBatch`), reflexo só atrás da água, luz apagada sem custo, trabalhos pesados na agenda
(`perf/scheduler.ts`) e modelos montados antes de aparecer (`ModelQueue`). Mesma imagem, conferida ponto a ponto. O antitanque de
1939 leva três Panzerschreck. Detalhes em `docs/OTIMIZACAO_26_12.md`. Só cliente.

**19/12 — 2.5.14, Phalanx CIWS Móvel removido (pedido do responsável; não publicado):** a tropa `ciws`, a pesquisa
`point_defense`, a interceptação pelo Gatling, a arma em rajada (`burst`), o modelo, o som `gatling` e os textos
saíram. Partidas salvas carregam com Antiaérea Móvel no lugar (`Simulation.retireCiws`). Detalhes em `docs/CIWS.md`.
Exige atualizar o Railway ao publicar (o servidor recusa a pesquisa antiga).

**19/12 — 2.5.0, Diamantes e jade (ideia de CommanderChad; não publicada, junto com a 2.4.0, a 2.3.0 e a 2.2.1):**
dois recursos de luxo como `ResourceType` (sem sistema paralelo): chaminés de kimberlito disputadas e um veio de jade por
nação (`gemNodes`), Mina de Diamante (cara, pouca gente, lucro só exportando) e Pedreira de Jade (estável, muitos
empregos), custo de operação no caixa, mercado mundial com ciclo e pressão de venda, aprovação contextual (empregos;
diamante pela Assistência), IA e salvamento compatível. Detalhes em `docs/DIAMANTES_E_JADE.md`; testes em
`server/gems.test.ts`. Exige atualizar o Railway ao publicar.

**18/12 — 2.4.0, Cores das nações (sugestão de Fireknight886; não publicada, junto com a 2.3.0 e a 2.2.1):** cada
jogador escolhe uma de 9 cores no lobby (exclusivas; o anfitrião escolhe a dos bots), que vale em insígnias, prédios,
território, minimapa e interface, com contorno nas cores de pouco contraste. Detalhes em `docs/CORES_DAS_NACOES.md`
(seção 3). Exige atualizar o Railway ao publicar.

**18/12 — 2.3.0, Arquitetura evolutiva (não publicada; a 2.2.1, som gravado do sniper, também não):** casa,
residencial, fazenda, escola e lotes residenciais em 5 estágios pela cidade, pelo investimento do país e pelas
melhorias (a era é o teto; só aparência), modelos novos (`render/models/archKit.ts`, `archBuildings.ts`), reforma
com andaime, cartão "Arquitetura" e estilo pelo dono (comando `set_style`, KAC). A escola ganhou melhorias (+20% de
conhecimento por nível). Muda a simulação e o protocolo dos lotes: **publicar exige atualizar o Railway**. Ver
`docs/ARQUITETURA_EVOLUTIVA.md`.

**17/12 — 2.2.0, Sniper (não publicada):** tropa nova do quartel (era 3, Operações Especiais), dupla de atirador e
observador pela imagem de referência; camuflagem parado, revelado pelo tiro, alvos preferidos, limite de 3 por nação,
IA por dificuldade, som e pose ajoelhada. Muda a simulação: **publicar exige atualizar o Railway**. Ver
`docs/SNIPER.md`. A 2.1.1 (corrida do explorador, só cliente) já está publicada.

**15/12 — 2.1.0, Fonte Central:** estação de água no centro exato do mapa Deserto, disputada por
tropas, que só dá comida ao dono (sem vitória); míssil, ogiva e espião a põem em manutenção; IA por dificuldade;
painel, minimapa, avisos, en/es e Guia. Muda a simulação: **publicar exige atualizar o Railway**. Ver
`docs/FONTE_CENTRAL.md`. As 2.0.6–2.0.9 (só cliente) também esperam publicação.

**10/12 — 1.8.11, estátuas dos fundadores:** três construções cívicas em homenagem a CommanderChad, Fireknight886 e
SeaMan (uma de cada por nação, qualquer era, 4×4): atraem casas e comércio e, a até 10 células, aceleram, barateiam e
reforçam a produção da Base Militar, da Fábrica e do Porto. Ver `docs/ESTATUAS_DOS_FUNDADORES.md` Modelos refeitos
no mesmo dia com formas lisas (tubos curvos, tecido com pregas, peças torneadas), a pedido de "menos low poly".

**10/12 — 1.8.10, falso erro de WebGL ao reconectar:** infantaria modernizada (casco vazio desde os soldados
articulados) quebrava `equipmentFit` e, com ela, a cena; ao reconectar, a tela dizia "WebGL" e o único botão rendia a
nação. Ver `docs/QUEDAS_E_RECONEXAO.md`, seção de 10/12.

**08/12 — 1.8.9:** tremor de câmera pela distância da câmera a cada explosão (`Effects.onExplosion`, `blastShakeAmount`) e
teclado do QG pela metade (`PRODUCTION_GAIN.office` 0,1) (`docs/SOM_FLARE_E_INCENDIO.md` seção 5).

**08/12 — 1.8.8, som e fogo:** pós-processamento do som de combate pela distância (ar, reverberação, eco do terreno,
atraso do som e subgrave nas explosões; `combatPost`, `echoBus`, `combatGlue` com o ganho automático do compressor
compensado), flare de lente nos clarões (`Effects.lensFlare`) e incêndio dos prédios abaixo de 60% da vida
(`render/FireLayer.ts`: chamas em shader instanciado, brasas, fumaça, luz própria e reflexo na água por `fireUniforms`)
(`docs/SOM_FLARE_E_INCENDIO.md`).

**07/12 — 1.8.7, feedback do Leo (soldados e drone):** marcha sem pulo (`SQUAD_STRIDE`, quadril quase nivelado e
cinemática inversa na perna de apoio), armas novas com referência de forma no HK416 (fuzil), CZ BREN 2 (forças especiais)
e RPG-7 (antitanque, agora no tamanho real e com as mãos nas empunhaduras), drone de ataque com ataque final em linha
reta e trava na tropa (antes podia rodar em volta do ponto até a bateria acabar) e sombras dos drones corrigidas
(`docs/INFANTARIA_EFEITOS_E_GPU.md` seção 4, `docs/DRONE_FPV.md` "Correções de 07/12"). 1.8.6 (mesmo dia): torneio às
20h05 com 7 min para entrar no lugar de um bot.

**07/12 — 1.8.5, torneio diário:** pedido do usuário para juntar os poucos jogadores do começo. Partida marcada todo dia
às 20h de Washington; inscrição pelo cartão do menu, sala aberta 15 min antes, salas de até 4 com início automático e bots
(`docs/TORNEIO_DIARIO.md`). Migração `supabase/migrations/20261207000000_tournament_signups.sql` aplicada no projeto do jogo
(`vzzzfseliawtnodsysrn`) em 07/12.

**24/11 — 1.7.0, "Salvar e sair":** pedido dos jogadores no feedback. Menu de pausa → salvar (contra a IA na hora;
entre humanos, votação com todos), lista "Partidas salvas" no menu, reaberta pausada até todos voltarem. Chave
`~CÓDIGO` na mesma loja das partidas em andamento (sem migração no Supabase). Detalhes em `docs/PARTIDAS_SALVAS.md`.
Também: painel de números com coleta, construções e tropas de cada jogador nas partidas do banco.

**22/11 — 1.5.4 a 1.6.0:** reconexão que tirava da conta (o `view` antes do `hello`), tela preta (seletores do zustand com
`?? []`), trajetórias de mísseis e aviões no navegador (`docs/knps/KNPS_TRAJETORIAS.md`), separação das unidades 28% mais
barata (hash igual) e a **partida contra a IA no navegador** (`docs/PARTIDA_LOCAL.md`).

**22/11 — Nations Commander e Patreon:** o jogo passou a se chamar Nations Commander (`GAME_TITLE`, título da página,
manifesto, menu, guias em PDF; o repositório e a URL da Vercel ficam com o nome antigo até o domínio novo). O menu ganhou
a caixa "Apoie o jogo" sobre o globo (`src/ui/components/SupportCard.tsx`), com o botão para o Patreon.

**21/11 — Discord:** botão do Discord no menu (`DISCORD_URL` em `src/ui/components/DiscordInvite.tsx`) e convite em
popup uma vez por aparelho (`nc.discord.seen.v1`), sempre depois das novidades da versão. Também o botão Guia em PDF no menu.

**21/11 — 1.5.3, HUD compacta e guia em 3 idiomas:** roda de ferramentas (`ToolWheel`, 6 itens com o Globo), painel de
comando só com seleção; Guia do Comandante reescrito (23 capítulos: mar e ar, minas, rodovias, pactos, orçamento,
reconexão) em pt/en/es (`docs/guia/README.md`), baixado pelo botão do Manual (`public/guia/`); manual de cartões com 9
cartões e ícones Lucide. Antes, no mesmo dia (1.5.2): formato binário, Web Worker, envio por câmera e retomada.

**16/11 — orçamento do país do mapa e menu novo:** o painel de Orçamento passou a governar o país do cenário (impostos
R/C/I e sete áreas de 50–150% com custo e efeito no teatro; PIB e aprovação do mapa; cortes sem caixa). Todos os
países começam iguais e a "Escala real" saiu; o "repasse do orçamento" acabou (o caixa vive de produção e impostos,
inclusive dos cidadãos). Regras e calibragem em `docs/ORCAMENTO_DO_PAIS.md`. Antes, no mesmo dia: menu inicial novo
(`MenuScreen.tsx`, maquete em `docs/ui_maquete` 9–11), lobby redesenhado, vitória escolhida pelo anfitrião, colônias,
silo e ogiva nuclear, faixas roláveis na barra de recursos. Por último: acordos comerciais do Globo com limite de 4 e
avaliação de verdade (fim do "todos aceitam"), e as novidades da versão em popup uma vez por jogador ao entrar
(`src/ui/components/ChangelogPopup.tsx`, chave `nc.changelog.seen.v1` no aparelho; versão nova no `changelog.ts` =
popup de novo para todos).

**15/11 — banda e engasgo (pedido do usuário depois de uma partida de ~3 GB no Render):** snapshots delta, compressão
garantida mesmo sem permessage-deflate (o servidor de produção não negociou a extensão num teste) e interpolação que
parte do ponto desenhado. Pior caso medido (500 tropas em marcha): 1,56 GB/h → 81–114 MB/h por jogador. Detalhes,
números e por que o pacote do Grok não foi aplicado como veio: `docs/knps/KNPS_DELTA_E_FLUIDEZ.md`. Ainda a 10 Hz (5 Hz
só depois de agendar os eventos pelo tick). Depois de publicar: conferir `compression` em `/health` com alguém jogando.

**11/11 — tsunami e ogiva mais cara** (`docs/BONUS_PAISES_E_NUCLEAR.md`): ogiva nuclear na água levanta um tsunami
(`shared/sim/tsunami.ts`, `render/TsunamiWave.ts`) que corre pela água, contorna ilhas, afunda/avaria navios de todos e
invade 2 células de costa; ogiva custa 3× os recursos, US$ 100 mi e 180 s. Visual do anel não visto no navegador.

**11/11 — teto de população 500 e escala para 6 × 600** (`docs/ESCALA_DA_SIMULACAO.md`): `POP_ABSOLUTE_CAP` 300 → 500
(cidadãos + militares; o zoneamento residencial não cria casa acima disso, teste em `zoning.test.ts`). Grade por nação
na busca de alvo e separação por terra/água sem a volta para todos os pares: 6 nações × 600 paradas 51 → 27 ms, três
frentes 88 → ~50 ms (picos de ~300 → ~70 ms), resultado idêntico. `sim-economia` 2,5,6: os mesmos 6/9 de antes.

**10/11 — escala da simulação** (`docs/ESCALA_DA_SIMULACAO.md`): grade espacial na busca de alvo e na separação,
memória de `hostile`; 1.000 unidades em combate caíram de 102 para 15 ms por tick, com resultado idêntico (hash de
partidas fixas e `shared/test/spatial.test.ts`). Ferramenta: `scripts/sim-escala.ts` (`bench` e `hash`).

**08/11 — lote 40 (ElevenLabs):** assessor falado (`audio.announce`) e rádio de seleção, unidade pronta e obra; ver
`assets/sfx/CATALOGO.md`.

**08/11 — feedback de partida (5 prints), publicado em `1a42a6d`:**
- Porto na praia: a praia é `Terrain.Mud`, que não aceitava obra; agora aceita o que tem `nearWater` (porto).
- Obra na mata: qualquer prédio vai para cima de árvores, que são derrubadas (`addBuilding` → `clearForestCell`; o
  cliente repete ao ver o prédio e não deixa as árvores voltarem).
- Gasto militar: o pesqueiro (`crew: 0`) era cobrado como veículo militar (`treasuryInputs`); agora não paga. A
  manutenção do exército caiu para 1/5 a pedido do usuário (`TREASURY`: infantaria 1,2 mil, veículo 4 mil, aeronave
  8 mil por dia no PIB de referência). `docs/CAIXA_DO_PAIS.md`.
- Pesquisa concluída vira aviso verde no topo da tela, com som (`GameScreen`, ícone `research`; `docs/ALERTAS_E_HUD.md`).
- Não verificado no navegador: as árvores sumindo sob o prédio e o aviso de pesquisa.

**07–08/11 — tutorial narrado** (`docs/TUTORIAL.md`, roteiro em `docs/TUTORIAL_ROTEIRO.md`): modo de sala `tutorial`,
9 capítulos e 49 passos (câmera, economia, energia, exército, combate, governo e eras, alianças, comércio por rodovia,
navio e avião, vitória), diretor no servidor e painel com destaque no cliente. Narração ElevenLabs nos três idiomas
(`public/narration/<idioma>/`, cortada por `scripts/narracao-preparar.py`). Feedback de 07/11: a música e o mundo
abaixam enquanto o narrador fala (`talkDuck`) e o som de escritório (teclado do QG) caiu pela metade. Convite no menu
na primeira visita. Pendente: funil por passo no painel de números; conflito antigo das teclas G e M com o QG selecionado.

**06–07/11 — sons do ElevenLabs, lotes 33–39** (`assets/sfx/CATALOGO.md`): antiaérea, ar-terra, drone, silo, trovão,
interface, contagem pt/es, chuva, vento de neve, trabalho dos prédios (`PRODUCTION_SFX`), marinha, fanfarra de era,
motores andando, apito do navio, resposta das tropas pelo rádio em pt/en/es, obra em andamento e variações extras.

**06/11 — trailer cinematográfico** (`scripts/video/`): gravador por cena, cartelas, montagem e mixagem; o vídeo não
está no git. **Painel de números**: `GET /stats/details` (feedbacks e últimas partidas) só com a chave de detalhes.

**06/11 — painel de números** (`docs/PAINEL_DE_NUMEROS.md`): `/painel#<STATS_TOKEN>` com contas, online, partidas do
dia e duração média; precisa de `STATS_TOKEN` no servidor de cada região (o usuário define no Render).

**06/11 — diplomacia entre as nações do mapa** (`docs/DIPLOMACIA_NO_TEATRO.md`): modo time com vitória do time;
pactos de não agressão e alianças no mapa (convite para humano, bot responde na hora, custo ao firmar, indenização ao
romper, paz ao firmar em guerra); aliados com visão compartilhada, cartão "Auxiliar {país}" e janela de envio de
recursos com frete por transporte; pactos desfeitos se, após uma eliminação, só sobram pactuados.

**05/11, noite — pesqueiro e custo crescente em US$** (`docs/PESQUEIRO_E_CUSTO_CRESCENTE.md`): unidade `fishing_boat`
no Porto (civil, automática, 3 por porto, +18% por barco, 80 de comida por viagem); taxa de obra em US$ crescente do 2º
edifício do tipo em diante e Porto, Refinaria, Siderúrgica, usinas, hospital e delegacia no custo crescente. Interface
"Sala de Situação" fechada (lobby, salas, Globo e emojis), ver `docs/ui_maquete/README.md` itens 7–11.

**05/11, noite — rodada de feedback de jogadores (6 prints):**

- Fazenda: raio de cultivo 3 → 2 (os campos ficavam longe da sede) e, ao posicionar qualquer coleta, as células que
  ela vai explorar aparecem no chão (verde; vermelho quando não bastam). `claimPreview` no `GameRuntime`.
- Exigências das facções: 1 dia = 1 s, e as 5 pediam no primeiro minuto com 90 s de prazo. Agora a 1ª vem no dia 150,
  as outras a cada 75, prazo 180, intervalo 120 e no máximo 2 abertas (`FACTION` em `policies.ts`); pedido de
  superpotência no dia 240. Ver `docs/POLITICA_DECRETOS_FACCOES.md`.
- Estrada/rodovia sobre mata: a árvore é derrubada, a célula vira planície e a floresta perde a madeira da célula
  (`clearForestCell`); `clearedForest` vai no salvamento para os depósitos não mudarem de ordem ao carregar. No
  cliente, as árvores da célula não voltam se a estrada cair (`clearedCells`).
- Energia na barra com uma casa decimal (aparecia 28.800000000000008). Conhecimento: QG forma 0,05/s, escola 0,15,
  universidade 0,4 (antes 0 / 0,1 / 0,3).
- Tiros: variação de ±2 ticks no intervalo de cada disparo (`fireJitter`, determinística, média zero; as rajadas
  do CIWS, que saiu em 2.5.14, não variavam) para o pelotão não atirar em uníssono; infantaria com rajada de 2–3 traçantes curtos que viajam
  (`Effects.bullet`), clarão no cano e faísca/poeira no impacto (antes uma linha inteira acesa de uma vez).
- Iluminação pública: cada poste de rua ganhou luminária sobre a pista; à noite a lâmpada brilha e deixa uma poça de
  luz no asfalto (brilho aditivo, sem luz real; `RoadLayer.lights`/`setNight`).
- Tradutor: "Fazenda: armazenamento cheio…" ficava meio em português (prefixo seguido de dois-pontos).
- `sim-economia` 1–7 × 25 min: os mesmos 4 critérios falham antes e depois (armazém cheio, 1ª pesquisa militar, 1ª
  ofensiva, era 3); nada piorou.

**04/11, noite — efeitos gravados, segunda rodada** (`assets/sfx/CATALOGO.md`, seções "Em uso no jogo" e "O que falta"):

- O usuário mandou 24 lotes (lotes 9–32 do catálogo); cada um foi guardado em `assets/sfx/originais/` e analisado
  (início, cadência, pico, cauda, repetidos) num commit próprio, e depois tudo foi ligado de uma vez.
- `scripts/sfx-preparar.py` ganhou `MORE` (com fade de entrada) e `LOOPS` (loop sem emenda com cruzamento; a sirene
  mantém a subida como entrada). 121 clipes, ~4,3 MB em `public/sfx/` (antes 29, 1,2 MB); os antigos não mudaram.
- `SampleSet` ganhou `pass` (passagem de avião sobre ronco gravado, com Doppler), `synth` (toca o sintetizado junto),
  `layer` (eco do Domo), `delay` e `lang` (a contagem do Programa Espacial é falada em inglês: só toca com o jogo em
  inglês; nos outros idiomas entra a partir da ignição). `audio.voiceLang` vem do `useLangStore` no `GameRuntime`.
- Fora do `SAMPLES` (volumes em `LEVELS`): sirene no primeiro aviso de ataque a cada 25 s, sirene em loop no silo armado
  (`armedSiren`), vento estéreo em loop no ambiente (`windAmbient`, troca o sintetizado quando carrega) e o ronco da
  salva do Lança-Foguetes (`rocketSalvo`, chamado no primeiro foguete; `RIPPLE` exportado do `RocketLayer`).
- Calibração: cada som renderizado em `OfflineAudioContext` no navegador (sintetizado × gravado, maior RMS em 300 ms);
  quase todos a até ~1,5 dB do sintetizado, os mais fortes 2,5–3,7 dB abaixo no pico (compressor). **Nada foi ouvido.**
  O jeito de medir está no catálogo; a página e o script de medição eram temporários (não versionados).
- Bug corrigido junto: `gap()` começava com "último toque em −1 s" e descartava sons com intervalo > 1 s nos primeiros
  segundos do áudio.
- Teste novo em `src/test/audio.test.ts`: todo arquivo citado no `SAMPLES`/extras existe em `public/sfx/`.

**04/11 — áudio, idiomas e um vazamento de névoa:**

- **KAC-14** (`ddc8afc`, `docs/kac/KAC_THREAT_MODEL.md`): estradas e rodovias de todas as nações iam para todos no
  snapshot e no terreno do `match_start` (reconexão). Agora `FogMemory.roads` em `makeSnapshot`: as próprias sempre, as
  alheias só depois de vistas e lembradas como estavam; `Room.terrainFor` tira do terreno as desconhecidas; o
  `attack_road` checa a visão antes de dizer se há estrada. O cliente aplica `s.roads` sempre que vier (não só com o
  território). Testes em `server/kac.test.ts` e `shared/test/engineering.test.ts`.
- **Efeitos gravados** (`efc5d68` … `fcbf910`; `assets/sfx/CATALOGO.md`): o usuário manda lotes de MP3 (4 variações
  por som). Os originais ficam em `assets/sfx/originais/` (fora do build), catalogados com análise de cada um;
  `python3 scripts/sfx-preparar.py` recorta, converte para mono e iguala o volume em `public/sfx/` (29 clipes,
  ~1,2 MB). No `AudioService`, `SAMPLES` liga cada `CombatSound` às gravações (sorteio sem repetir, altura ±4%, ganhos
  calibrados no navegador contra o sintetizado); sem o arquivo, toca o sintetizado. Já em uso: tanque, explosão
  grande/bomba/blindado pesado, lançamento e impacto de míssil, fuzil (tiros únicos ou rajada), metralhadora do caça;
  `warAt` (artilharia distante quando a câmera se afasta do combate do jogador) e `powerDown` (prédio sem energia).
  Ao receber um lote novo: guardar + catalogar sem implementar (o usuário pede assim), depois implementar quando pedir.
- **Trilha sonora** (`254cec2`, `3015a2a`, `3e9241c`; `docs/TRILHA_SONORA.md`): 4 faixas em `public/music/` trocadas
  por `ThreatTracker` (`src/game/audio/threat.ts`: calma / combate / massivo, com histerese) e crossfade de 3–5 s. A
  guerra fica acima da música: EQ por estado (`MUSIC_EQ`, corta graves e médios da música em combate) e ducking só em
  eventos grandes (`DUCK`). O usuário recusou ducking a cada tiro ("bombeamento"); não volte a ele. Botão 🎵 na barra e
  tecla M silenciam só a música (`musicMuted` nas configurações).
- **Idiomas** (`db9569f`; `docs/IDIOMAS.md`): inglês e espanhol traduzindo o texto em português na tela
  (`src/i18n/`), idioma pela região do IP (`api/geo.js` na Vercel) e seletor no menu. Texto novo na interface: chave
  em `en.ts` e `es.ts`.
- **Trailer em inglês** (≤45 s) entregue como arquivo; não está no git.

**02–03/11 — sistemas grandes (cada um com doc próprio, citado no `CLAUDE.md`):** zoneamento R/C/I com lotes privados,
conhecimento e cidades, caixa do país sem dívida pública, comércio entre nações e mercado mundial, rodovias e estradas
como alvo, mapas oceânicos (Oceano Central, Arquipélago sem pontes), Marinha completa (transporte, fragata, submarinos,
porta-aviões, cargueiro, L402, C-5 com paraquedas), combustível de veículos e navios, alertas mundiais, botão
Construir/Demolir, água natural (mais escura quanto mais funda, rastro dos navios).

**01/11, tarde e noite — redesenhos a pedido do usuário (um por mensagem, sempre com print do jogo):**

- **Pedras do terreno** (`da296e7`; retiradas em 28/12, 3.5.2): `src/game/render/Rocks.ts` (matacões com musgo, afloramento em camadas, penhasco,
  cascalho; tom ferruginoso nas células de minério). As pedras do Nature Kit (`public/assets/models/nature/Rock*`,
  `Cliff*`) **não são mais usadas**; do kit ficam só os arbustos (`TerrainFactory.upgrade`).
- **Árvores** (`7ae25a1`): `src/game/render/Trees.ts` refeito sem cartões de folhas: carvalho, bétula, bordo, abeto e
  pinheiro-silvestre facetados. ~35% mais triângulos por árvore na qualidade normal; mais barato no modo leve.
- **Pássaros** (`b0f3cfb`, `src/game/render/AmbientLife.ts`): corpo facetado com bico e cauda, asas em duas partes
  (braço e mão, malhas `wingL/R` e `handL/R`) com batida em chicote; gaivotas planam em "M".
- **Estação ferroviária** (`f73fd98`): prédio com torre do relógio, passarela sobre as linhas, via com lastro. A função
  `wagon()` de `logistics.ts` ganhou truques, engates e o tipo `flat`; ela também desenha os **trens de carga do mapa**
  (`cargoVehicle('rail')`). Altura sólida 1,3 → 1,5.
- **Hospital** (`3c85254`): a faixa da nação era uma caixa que pintava o telhado inteiro; agora fica só no beiral.
- **Terminal comercial** (`fee9043`, terminal de cargas com docas), **poço de petróleo** (`ca3a160`, `cb1529c`: só a
  locação em volta do cavalo-mecânico), **tanque de petróleo** (`c251a15`), **termelétrica** (`747f042`, com torre de
  resfriamento que também solta vapor).
- **Porto** (`3ab7de3`): **correção de regra** — o porto não tinha `nearWater: true` em `shared/sim/config.ts`, então
  podia ser construído longe da água; teste em `shared/test/port.test.ts`. Modelo novo de terminal de contêineres (a água
  fica em +z; o jogo gira o porto com `GameRuntime.waterFacing`).
- **Torre de vigilância** (`00a0dfb`), **delegacia** (`7282596`), **parque eólico** (`c32c3f7`: o movimento `spin` de
  `ModelAnim` aceita `gust`/`gustSpeed`/`phase` para rajadas suaves; nacele faz yaw com `parent`), **mina** (`2ee2a8e`),
  **silo de comida** (`187c09d`: helpers `siloBin`/`siloRoof` em `details.ts` usados também pelos módulos), **Domo de
  Ferro** (`8e44a3e`: `DOME_TUBES` não mudou, os interceptadores saem dos mesmos tubos).
- **Fábrica, escola, siderúrgica, refinaria, armazém, centro de pesquisa, usina nuclear** (`d26824e` … `24118fd`).
- **Estrada inicial QG → termelétrica volta a aparecer** (`63da4f9`): o buffer de snapshots do cliente
  (`src/net/client.ts`) não guardava `roads` entre snapshots; teste em `src/test/reconnect.test.ts`.

**01/11, manhã:**

- **Caça a bugs** (`9fbac16`, `dacdb0a`): nação derrotada não governa nem pensa (IA nacional pula derrotados);
  fim de partida tira o jogador do FPV (o ponteiro ficava preso e o HUD sumia na partida seguinte); barra superior do
  celular não estoura (o número do ping some em tela estreita).
- **Vídeo "Drone Update"** (`795af50` … `356b9ef`): roteiro e gravação em `scripts/video/drone/`.

- **Vídeo de combate** (01/11): gravação quadro a quadro com relógio controlado + trilha com os sons do jogo.
  Ferramentas em `scripts/video/` (README com o passo a passo e as armadilhas).
- **Drone FPV sem engasgos** (`0e23fd5`): sonda de reflexos, exposição automática e redesenho das fronteiras ficam
  congelados enquanto o jogador pilota; alvos do OSD a cada 150 ms (`docs/DRONE_FPV.md`).
- **Colisão do drone pela altura real dos prédios** (`828aea1`): `shared/sim/buildingHeights.ts` (teste compara com os
  modelos 3D); piloto automático sobe por cima de prédio alto; câmera para na parede.
- **Derrota com a partida em andamento** (`c19791a`): tela "Derrota" (`DefeatedOverlay`) em vez de mapa vazio; partida
  contra vários bots acaba quando todos os humanos perdem (`Room.humansOut`); derrotado que sai não gera "se rendeu".
- **KNPS — Kaiser Network Performance System** (`0ba2e67`, `e9c9709`; `docs/knps/`): permessage-deflate (~5% do
  tamanho), fila de saída limitada (só snapshot é descartável), snapshot extra no tick da ordem, laço de 10 ms, ping de
  rede medido pelo servidor (`net`), painel de conexão na barra superior, ping no lobby, várias regiões prontas para
  ligar (`KNPS-08`), faixas de ping em `/health`. `npx tsx scripts/knps-baseline.ts` mede o tráfego.
- **Reconexão rápida e render-se que sempre termina** (`60cf4f5`): pings sem resposta derrubam conexão morta (~10 s),
  tentativas 0,25 s/0,75 s/1,5 s…, reconecta ao voltar a rede ou a aba; rendição reenviada ao reconectar.
- **Drone de ataque com FPV** (`65e2694` em diante; `docs/DRONE_FPV.md`): Era Digital, Base Aérea; piloto automático
  ou controle opcional (mouse direção, WASD, Shift turbo, Espaço/Ctrl, clique explode, Esc sai), FOV 120, previsão no
  cliente com correção filtrada, buffer no relógio do servidor, som de turboélice.
- **Visual e aviação** (31/10–01/11): APC 8×8 com rajada de 30 mm, árvores balançando, caças +11,5% e rajadas
  longas, caças com canhão/metralhadora/mísseis, bombardeiro novo, cargueiros por era, drone de reconhecimento, Base
  Aérea 5×5, usina solar com reflexo, clima ocasional, jazida de petróleo reservada, obras sem bloquear estradas/saídas.

## 0.45 De onde continuar (08/11)

- **Próximos passos conversados com o usuário (08/11), sem decisão ainda:** domínio próprio (barato; deixa a tela do
  Google e a de pagamento confiáveis) → login com Google pelo Supabase (hoje só e-mail e senha, `AuthScreen`) →
  monetização. Para cobrar: servidor pago no Render (Virgínia), termos de uso e privacidade, Stripe (cartão e Pix) com
  webhook no servidor gravando `subscriptions.active`; o limite 4/6 nações já depende de `user.subscriber`. Falta o
  usuário decidir preço e o que a assinatura inclui. Pergunte por qual começar.
- **Conferir numa partida:** árvores somem sob prédio novo na mata; porto na praia; aviso de pesquisa concluída.
- **Texto sem tradução:** "Mensagem inválida." (`server/index.ts`) não está em `en.ts`/`es.ts` (apareceu como
  "Message inválida").
- **`sim-economia` (2,5,6 25):** 6 de 9 critérios passam; falham armazém ≥95%, primeira ofensiva entre 9 e 12 min e era
  3 até 22:00 — já falhavam antes das mudanças de 08/11.
- **Sons que ainda faltam:** lista no fim de `assets/sfx/CATALOGO.md`.
- **Navegador sem GPU no contêiner:** com swiftshader cada quadro leva segundos e o `performance.now()` salta ~25 s
  por avaliação; o relógio da trilha e da ameaça parece "pular". Confira o estado, não o tempo.

## 0. Transição anterior (30/10/2026) — histórico, o checklist atual é a seção 00

1. **Branch (da conta anterior):** `claude/serene-bell-7cjnhp`. Último commit desta conta: o da entrega "manual, handoff e relatório low
   poly" (ver `git log -3`). A árvore estava limpa e enviada ao GitHub, com `npm test` (468 testes), `npm run lint` e
   `npm run typecheck` passando. **Não** use a branch `ccr-0d806073-ne3r6d` nem outras `ccr-…`: o ambiente às vezes
   sugere uma branch nova, mas o usuário pediu para continuar nesta, sem merge e sem retroceder nada.
2. **Primeiro passo na conta nova:** `git fetch origin claude/serene-bell-7cjnhp && git checkout claude/serene-bell-7cjnhp
   && git pull`, depois `npm ci && npm test && npm run lint && npm run typecheck`. Se tudo passar, o estado é idêntico
   ao desta conta.
3. **Leia nesta ordem:** este arquivo → `CLAUDE.md` (regras e **diretriz visual low poly**) →
   `docs/BALANCEAMENTO_E_PROGRESSAO.md` (direção de design e tabela "Estado da implementação") → a página do sistema que
   for mexer (`docs/*.md`).
4. **Nada fica fora do repositório.** Tudo o que esta conta produziu está commitado: código, docs, guia em PDF e as
   **fontes** dele (`docs/guia/`), o relatório low poly e as fontes dele (`docs/relatorio_lowpoly/`). O scratchpad da
   conta antiga (logs de medição, capturas soltas) não é necessário para continuar.
5. **Não há pedido pela metade.** A última entrega foi concluída inteira (seção 6). O próximo passo é o que o usuário
   pedir; a seção 7 lista o que está aberto.

### Quem é quem

- **Usuário (diretor e responsável pelo projeto):** paga hospedagem e servidores, decide o rumo. Conversa em português,
  informal, manda prints e fotos de referência.
- **Co-diretor (irmão do usuário):** cuida principalmente do gráfico 3D. A direção visual definida pelo responsável é
  **low poly estilizado** (ver `docs/RELATORIO_LOW_POLY.pdf` e a diretriz no `CLAUDE.md`). Pedidos visuais são
  atendidos **dentro** dessa estética (luz, efeitos, animação, legibilidade, variantes de era), nunca puxando para o
  realismo nem copiando a aparência de outros jogos.

## 1. O projeto em uma frase

RTS geopolítico 3D no navegador, todo em português: cada jogador comanda um país real (dados do Banco Mundial/FMI) com
economia nacional, orçamento, diplomacia e um teatro de operações tático em tempo real (coleta, construções, tropas,
aviões, mísseis, eras). Cliente three.js + React/zustand; servidor Node autoritativo com a simulação determinística em
`shared/`; Supabase para contas e histórico.

## 2. Repositório, branch e deploy

- GitHub: `leoDevinicial/Nation-Commander`.
- **Branch padrão do repositório: `claude/serene-bell-7cjnhp`.** Todo o trabalho até 30/10 está nela. A conta atual
  trabalha em `claude/youthful-dijkstra-a45emp`, criada a partir dela (seção 0.1). Há outras branches antigas (`fase9-noticiario`,
  `fase10-nacoes`, `e2e-fotos`, `titulo-3d-modern-geopolitical-rts`, `ccr-…`) — não são a linha principal.
- Push na branch publica: o cliente vai para a Vercel (`vercel.json`) e o servidor para o Render (`render.yaml`, plano
  gratuito hiberna ~30–60 s). Ver `README.md`, seção de deploy.
- Não abrir pull request sem pedido explícito do usuário.
- Commits terminam com as linhas de atribuição que o ambiente pedir (Co-Authored-By / Claude-Session). Nunca colocar
  identificador de modelo em código, commits ou docs.

## 3. Regras de trabalho (do usuário e do `CLAUDE.md`)

- **Responder sempre em português.** O usuário escreve informalmente, manda prints do jogo e imagens de referência.
- **Nunca expor `SUPABASE_SERVICE_ROLE_KEY`** no cliente nem em commits. Supabase: projeto `vzzzfseliawtnodsysrn`
  (migrações em `supabase/migrations/`; as já aplicadas estão no banco).
- Antes de entregar: `npm test`, `npm run lint`, `npm run typecheck` — os três precisam passar.
- **Nunca rodar o prettier no arquivo inteiro** de arquivos existentes (`src/game/GameRuntime.ts` e
  `src/game/render/models/unitModels.ts` não seguem o prettier padrão; o diff explodiria). Em arquivos **novos**:
  `npx prettier --write --single-quote --print-width 180 <arquivo>`.
- A cada entrega: atualizar a tabela "Estado da implementação" no fim de `docs/BALANCEAMENTO_E_PROGRESSAO.md` e a página
  de docs do sistema mexido (uma página por sistema em `docs/`).
- Ao mexer em economia ou IA: rodar `npx tsx scripts/sim-economia.ts 1,2,3,4,5,6,7 25` (Normal) e, para o ritmo da IA,
  `npx tsx scripts/sim-economia.ts 1,2,3,4,5,6,7 30 easy,normal,hard,brutal` (uns 8 min; dá para rodar as quatro
  dificuldades em paralelo, uma por processo). Critérios: seções 5 e 5.1 de `docs/RECALIBRAGEM_RECURSOS.md`. O script
  liga a camada nacional como o servidor (`server/Room.ts`). Na última medição, os únicos critérios que falhavam eram
  dois casos isolados no Normal: num mapa a primeira ofensiva saiu aos 12:55, e numa IA (seed 3, jogador 0) a população
  trava no começo e os suprimentos enchem o armazém 28% do tempo. Todos os outros passavam nas 4 dificuldades.
- **Diretriz visual:** low poly estilizado, modelos gerados por código, leitura antes de detalhe, sem copiar o visual de
  outros jogos, até ~6 mil triângulos por modelo (regras completas no `CLAUDE.md` e no capítulo 7 do relatório low
  poly).
- Commits pequenos e descritivos em português, um por pedido do usuário; push logo depois.
- Ao final de cada pedido, responder ao usuário em português, curto, dizendo o que mudou e o que foi verificado (e o que
  **não** foi verificado).

## 4. Rodar e verificar

```bash
npm ci
ALLOW_GUESTS=true npx tsx watch server/index.ts   # servidor de jogo (ws://localhost:8787/ws)
npx vite --port 5173                              # cliente
npm test && npm run lint && npm run typecheck
```

- `.env.example` lista as variáveis (cliente `VITE_*`, servidor `SUPABASE_*`, `ALLOW_GUESTS`, `ALLOWED_ORIGINS`).
- Verificação no navegador: Playwright + Chromium já vêm no ambiente de nuvem (`require('playwright')`). Padrão usado:
  entrar como convidado (`#guest` + botão "Jogar"), "Operação contra a IA" ou "Modo Sandbox", "Iniciar Operação", esperar
  `window.__runtime.snapshot`; o runtime fica exposto em `window.__runtime` (seleção, `send(cmd)`,
  `localPlacementError`, `publishHud`). Lançar o Chromium com
  `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`; o SwiftShader é lento e às vezes reconecta —
  tire screenshots rápido.
- **Prévia de edifício pronta (usada em todos os redesenhos de 01/11):** `.audit/prev.html` + `.audit/nuclear.cjs`
  (locais, recrie se não existirem). A página lê `?t=<tipo>&d=<distância>&lv=<nível>`, cria
  `new BuildingVisual(1, t, 0, true, { center, cellSize: 2, mapWidth: 64, era, level })`, chama
  `v.update(0.1, 1, 1, false, cam, null, false)` (progresso 1 = obra pronta) e desenha 4 vistas (eras 1, 1, 1 e 4 no
  nível pedido). **Além do `fogUniforms`, defina `weatherUniforms.uGrime.value = grimeTexture(256)` e
  `weatherUniforms.uPanes.value = <textura branca>`**, senão tudo com clima (prédios, pedras) sai escuro. Com o vite na
  5173: `node .audit/nuclear.cjs saida.png <tipo> 6 1`. Use o mesmo bias de sombra do jogo (`bias -0.0006`,
  `normalBias 0.02`) para não ver "acne" que não existe no jogo. Para contar triângulos, um `zz_tri.ts` na raiz com
  `buildingModel(tipo, nível)` somando `base`, `detail`, `panels`, `moving` e `anims` (apague depois; o lint reclama dele).
- **Prévia de modelo 3D isolado** (o jeito mais rápido de iterar design): criar um `.html` temporário na raiz que importa o
  builder (`/src/game/render/models/...`), monta cena com luz e chão e renderiza; servir com `npx vite --port 5174` e
  tirar screenshot com Playwright. Apagar o `.html` antes do commit.
- **Folha de auditoria visual** (todos os edifícios ou unidades de uma era numa imagem): página temporária que cria
  `new BuildingVisual(id, type, 0, true, { center, cellSize: 2, mapWidth: 64, era })` (ou `new UnitVisual(id, type, 0,
  true, era)`) para cada tipo, enquadra pela `Box3` e desenha num `<canvas>` grande, 4 por linha. **Obrigatório na
  prévia:** os materiais do jogo leem o mapa da névoa de guerra (`fogUniforms` em `src/game/render/materials.ts`); sem
  ele tudo sai preto. Antes de renderizar:
  `const wt = new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1); wt.needsUpdate = true;
  fogUniforms.uFogMap.value = wt; fogUniforms.uFogSize.value.set(1000, 1000);`
- Rodar script TS que importa `three` direto: precisa estar dentro do repositório (ex.: `./zz_teste.ts`, apagar depois);
  no scratchpad o `three` não é encontrado.
- **Cuidado:** nunca usar `pkill -f` com um padrão que case com o próprio comando do shell (mata o shell). Matar por PID:
  `for p in $(ps aux | grep -E "vite --port 517[34]" | grep -v grep | awk '{print $2}'); do kill $p; done`.
- Transcrever áudio não funciona aqui (download de modelos bloqueado): peça o pedido por escrito.
- Para entrar como convidado no navegador, o cliente precisa de `VITE_ALLOW_GUESTS=true` e
  `VITE_GAME_SERVER_URL=ws://localhost:8787/ws` (`VITE_ALLOW_GUESTS=true VITE_GAME_SERVER_URL=ws://localhost:8787/ws npx
  vite --port 5173`), e o servidor de `ALLOW_GUESTS=true`. No Sandbox os recursos ficam sempre cheios: não dá para testar
  ali o que depende de armazém com espaço (por exemplo, a venda do mercado interno).
- **PDFs do projeto:** o guia do jogador sai de `docs/guia/` (`node pdf.cjs && python3 montar.py`, ver o README da
  pasta) e o relatório low poly de `docs/relatorio_lowpoly/` (mesmo processo). Ao mudar uma regra que aparece no guia,
  edite `docs/guia/guia.html` e regenere o PDF no mesmo commit.

## 5. Mapa do código

- `shared/sim/` — simulação tática determinística (20 ticks/s):
  - `config.ts` — unidades, construções, custos, terreno, depósitos. **Bloco `ECONOMY` no fim** multiplica os custos ao
    carregar (o valor usado é o escalado). **Custo crescente:** construir usa `buildingCost(type, existentes)` (+18% por
    edifício do tipo), nunca `BUILDINGS[t].cost` direto.
  - `Simulation.ts` — estado, comandos (`applyCommand`), coleta, trabalhadores (`staff`: ociosos entram em rodízio),
    combate, eras, snapshot.
  - `TacticalAI.ts` — IA tática (economia que reage ao gargalo, reservas, pesquisa, ondas, explorador, engenheiros,
    aviões).
  - `matchMap.ts` — gerador dos mapas das partidas (2–6 nações, simetria, tipos de mapa, kit de recursos por base com
    início garantido).
  - `eras.ts`, `air.ts`, `mines.ts`, `upgrades.ts`, `production.ts`, `placement.ts`, `report.ts`, `trade.ts`…
- `shared/strategic/` — camada nacional (economia, orçamento, diplomacia, decretos/facções).
- `server/` — `Room.ts` (lobby, bots, times, partida, salvamento), `handler.ts`, `messages.ts` (validação das mensagens).
- `src/game/` — `GameRuntime.ts` (runtime 3D), `render/` (visuais de unidades/edifícios, materiais, modelos em
  `render/models/`), `audio/`, `perf/` (KGPS/KAICS).
- `src/globe/` — globo diplomático (`GlobeView.ts`, satélite em `satelliteModel.ts`).
- `src/ui/` — HUD e telas (lobby `screens/LobbyScreen.tsx`, painel de comando `hud/CommandPanel.tsx`).
- `scripts/sim-economia.ts` — simulação IA×IA com a camada nacional; critérios de economia e de ritmo da IA por
  dificuldade (terceiro argumento: `easy,normal,hard,brutal`).
- `shared/sim/market.ts` — mercado interno (excedente → suprimentos) do Terminal Comercial.
- `shared/sim/difficulty.ts` — tudo o que muda entre Fácil, Normal, Difícil e Brutal (preparo, primeira ofensiva,
  exército mínimo, eras, orçamento de defesa do governo da IA, ondas, aviões, mísseis, minas).
- `shared/sim/drones.ts` — drone de ataque (voo, colisão pela `buildingHeights.ts`, ogiva, antiaérea);
  `src/game/render/DroneFpv.ts` — câmera FPV, OSD, previsão no cliente.
- `server/kac/` — anti-cheat (validação, ids opacos, diário, painel `/kac`); `docs/kac/`.
- `server/knps/` + `src/net/` (`GameClient.ts`, `netStats.ts`, `regions.ts`, `regionState.ts`, `regionFlow.ts`) — rede:
  compressão, fila, reconexão, medições, regiões; `docs/knps/`.
- `scripts/video/` — gravação de vídeo do jogo (ver o README da pasta).
- `docs/` — uma página por fase/sistema; `docs/AUDITORIA_ADENDO.md` diz o estado de cada fase.

### Modelos 3D (o usuário pede muito isso)

- Kit: `src/game/render/models/kit.ts` (`PartBuilder`: `box`, `cyl`, `sphere`, `side` (perfil XY extrudado em Z),
  `plan` (planta XZ extrudada em Y), `add`). Unidades têm camadas `body` (cor de vértice, recebe a pintura da era),
  `accent` (cor da facção do dono) e `glass`.
- Unidades: `render/models/unitModels.ts`; frente = +x. `unitModel(type, era)`; **variantes por era** em
  `ERA_BUILDERS` (hoje, na era 4 "Futuro Próximo": Lança-Foguetes 8×8, Artilharia 6×6 com torre, Tanque Moderno
  "Proryv"). `unitModelKey` decide quando trocar o modelo; `GameRuntime` refaz o visual quando a unidade é modernizada
  numa era que troca o veículo. `glow` no modelo = lentes acesas (`color: 'faction'` usa a cor do dono).
- Detalhes que devem seguir o jogador vão na camada `accent` (não usar vermelho fixo — o usuário pediu isso).
- Edifícios: `render/models/*.ts` + `render/BuildingVisuals.ts`; peças de era em `render/models/eraProps.ts`
  (radar, painéis solares, torre de telecomunicação, LED, drone de vigilância em `droneModel.ts`).
  **Peças de era sempre apoiadas no telhado real:** `roofSampler(this.parts)` (raio vertical contra as malhas do corpo)
  é passado a `buildEraProps`; nunca posicionar pela altura nominal `def.height` (foi isso que deixava painéis e
  mastros flutuando). Painéis solares só em telhado plano (tolerância 0,06, com margem de 0,3), com pés até o telhado;
  radar é parabólica aberta (`LatheGeometry`) em escala `size / 6` (mín. 0,55); mastro e radar usam `roofNear`
  (procura telhado indo do canto para o centro). Ao trocar de nível o modelo muda e as peças de era são refeitas.
- Altura dos cidadãos/recrutas (`render/CitizenLayer.ts`) e das peças no chão: `GameRuntime.groundHeight` (só o
  terreno; água −0,7, rocha/minério 0,9, lama −0,08).
- Thumbnails do menu (`render/Thumbnails.ts`) ainda usam o modelo da era 1.
- Onde fica cada prédio redesenhado em 01/11: `power.ts` (termelétrica, eólica, solar), `projects.ts` (nuclear e outros
  projetos), `military.ts` (centro de pesquisa), `ironDome.ts`, `chains.ts` (refinaria, siderúrgica, escola, hospital,
  delegacia), `industry.ts` (mina), `logistics.ts` (terminal comercial, porto, estação, vagões e veículos de carga),
  `buildingModels.ts` (armazém, fábrica, silo, poço, tanque, torre de vigilância), `details.ts` (detalhes de perto e os
  helpers do silo). Vegetação e vida: `render/Trees.ts`, `render/AmbientLife.ts`.

## 6. O que foi feito nesta sessão (mais recente primeiro)

- **KAC — Kaiser Anti Cheat, fases P1 e P2** (31/10, `docs/kac/`):
  - novas correções com teste adversarial:
    - KAC-05: ids de conta viram ids públicos (hash) na sala e no `welcome`;
    - KAC-07: o snapshot não cita alvo fora da visão;
    - KAC-11: decisões nacionais também esperam a pausa;
    - KAC-12: voo inimigo não revela a base aérea na névoa (`AirLayer` anima sem a base);
  - KAC-08: diário persistente em lotes (`server/kac/store.ts`, tabela `kac_events`, migração
    `20261101020000_kac_events.sql`, **ainda não rodada no banco**);
  - KAC-09: sinais de automação, só alerta (`server/kac/behavior.ts`);
  - relatório de integridade de cada partida em `matches.report.integrity` (`server/kac/integrity.ts`);
  - painel de leitura `GET /kac`, ligado só com `KAC_ADMIN_TOKEN` (`server/kac/admin.ts`);
  - política de sanções sem punição automática: `docs/kac/KAC_ENFORCEMENT_POLICY.md`;
  - KAC-06: ids de entidade, voo, míssil, mina e caravana passam por uma permutação secreta da partida
    (`server/kac/entityIds.ts`, chave em `RoomSave.idKey`). **Nada na simulação pode depender da ordem dos ids**: "mais
    antigo primeiro" usa a ordem de inserção de `Simulation.entities`;
  - aberto: KAC-04 (confirmar o IP no Render pelo "KAC resumo") e KAC-10 (uma instância).

- **KAC — Kaiser Anti Cheat, fase 0 e P0** (31/10, `docs/kac/`):
  - a auditoria confirmou servidor autoritativo (modelo A);
  - três falhas achadas e corrigidas, com testes adversariais em `server/kac.test.ts`:
    - KAC-01: sequestro de convidado pelo id que vazava na sala;
    - KAC-02: abuso da pausa entre humanos;
    - KAC-03: esgotar as salas do servidor sem limite por IP;
  - diário de eventos de segurança (`server/kac/journal.ts`);
  - riscos abertos e próximas etapas em `KAC_THREAT_MODEL.md` e `KAC_IMPLEMENTATION_ROADMAP.md`.

- **Chat da Comunidade** (31/10, `docs/COMUNIDADE_FEEDBACK.md`): botão 🗨 Comunidade no menu com chat global em tempo
  real (`server/communityChat.ts`, histórico de 80 mensagens em memória, limite de ritmo); o formulário virou o botão
  💬 Feedback (`FeedbackScreen`).

- **Comunidade e Feedback** (31/10, `docs/COMUNIDADE_FEEDBACK.md`): tela no menu com formulário de feedback
  (gravado pelo servidor na tabela `feedback`, migração `20261101000000_feedback.sql`), novidades das versões
  (`src/ui/changelog.ts`) e atalhos da comunidade (links por variáveis `VITE_COMMUNITY_*`).

- **Energia mais visível e ajuste fino** (31/10, `docs/REDE_ELETRICA.md`):
  - visibilidade:
    - ícone ⚡ vermelho piscando sobre a construção sem luz (snapshot `unpowered`, só para o dono);
    - ao posicionar, a área energizada aparece amarela no chão (`showPowerArea`) e o painel diz "Com energia aqui"
      ou "Sem energia aqui";
  - ajuste fino:
    - IA ergue a primeira solar ao chegar na Era Digital;
    - carvão 0,15 por ferro: sobra 300 a 580 aos 24 min;
    - critérios da `sim-economia` iguais (7 de 9).

- **Lobby** (31/10): nome da sala escolhido pelo anfitrião; "Vagas na sala" (4 grátis, 6 assinante); vaga aberta
  para jogador ou bot. Publicado com a tela de Salas Públicas.

- **Salas públicas no menu** (31/10, `docs/SALAS_PUBLICAS.md`): lista de salas multijogador abertas com vaga, botão de
  criar sala pública e a opção "Sala pública" no lobby.

- **Rede elétrica** (31/10, `docs/REDE_ELETRICA.md`):
  - carvão como recurso (sai das minas);
  - termelétrica, eólica e solar, e a nuclear e a hidrelétrica como fontes;
  - a energia anda pelas estradas (alcance de 4 células);
  - construções militares e industriais param sem luz; moradias com luz dão aprovação;
  - começo com termelétrica, estrada e postes;
  - a IA constrói usinas, liga os prédios à malha e ataca usinas inimigas;
  - `sim-economia` com `POWER_LOG=1` mostra a rede da IA minuto a minuto (7 de 9 critérios, como antes).

- **Clima, dia e noite** (31/10, `docs/CLIMA_DIA_NOITE.md`): neve se todas as nações forem da Europa, chuva e
  tempestades conforme a região, ciclo de dia e noite de 16 min com janelas acesas. Só visual e determinístico.

- **Vida ambiente** (31/10, `docs/VIDA_AMBIENTE.md`): bandos de pássaros e gaivotas e manadas de cervos que pastam e
  fogem de tropas e explosões. Só visual.

- **Aviões mais realistas** (31/10, depois da 1.0; `docs/FASE7_FORCA_AEREA_MISSEIS_AUDIO.md`, seção "Voo dos aviões e sons
  aéreos"):
  - decolagem pela pista, curva coordenada, pós-combustor e luzes de navegação;
  - trilhas de condensação e vapor nas asas (`Ribbon`), flares e rajadas de traçantes no combate aéreo;
  - sons novos de sobrevoo do caça e do bombardeiro, do canhão do caça, do assobio e do impacto das bombas.

- **Versão 1.0** (31/10, feedback do gerente):
  - obras com o dobro do tempo (`ECONOMY.buildTime`, Centro de Pesquisa ×1,3);
  - Base Aérea 4×4 com pista de ponta a ponta;
  - as aeronaves reais aparecem estacionadas nas vagas do pátio (`AirLayer.updateParked`, `AIRBASE_SLOTS`).
  - A rede elétrica ficou registrada como o próximo grande bloco (`docs/BALANCEAMENTO_E_PROGRESSAO.md`).
  - Publicada na `claude/serene-bell-7cjnhp` como versão 1.0.0.

- **Phalanx CIWS Móvel** (30/10, conta atual; `docs/CIWS.md`; **removido em 2.5.14**, a pedido do responsável): tropa nova da Era Digital (`ciws`, Fábrica, pesquisa
   Defesa de ponto). Gatling de 20 mm que derruba 40% de cada salva do Lança-Foguetes por perto e conta como defesa
   antiaérea. Modelo 8×8 fiel à foto do usuário (`buildCiws`, com casco facetado por `PartBuilder.convex`). Feixe de
   canos que gira, traçantes de interceptação (`RocketLayer.gunIntercept`) e som `gatling`. A IA usa o CIWS contra
   lança-foguetes. O guia em PDF foi regerado (30 páginas). Depois, a pedido do usuário, passou a ser o veículo
   mais caro da Era Digital (745 no total) e ganhou torre muito rápida (`turretSlew`). Depois: rajadas de 8 tiros com pausa de 2,5 s, dano 9,225 e som de
   rajada desenhado tiro a tiro.
- **Entrega de transição** (30/10): manual do jogador atualizado (`docs/GUIA_DO_JOGADOR.pdf`, 29 páginas: caravanas,
   +15% de produção por estrada, mercado interno, horário do primeiro ataque da IA por dificuldade), com as fontes em
   `docs/guia/`; este handoff; relatório `docs/RELATORIO_LOW_POLY.pdf` (fontes em `docs/relatorio_lowpoly/`) e a
   diretriz visual low poly no `CLAUDE.md`.
- **Mercado interno** no Terminal Comercial (`docs/MERCADO_INTERNO.md`, `shared/sim/market.ts`): vende comida,
   madeira, pedra, ferro e petróleo por suprimentos; o preço cai com as vendas e se recupera. A IA vende a sobra, e a
   era 3 dela passou para ~21 min no Normal.
- **Ritmo da IA por dificuldade** (`docs/DIFICULDADE_VETERANIA.md`, `docs/RECALIBRAGEM_RECURSOS.md` §5.1): primeira
   ofensiva com o que tiver na hora da dificuldade, exército mínimo, QG rumo à próxima era, impasses de cidadãos
   resolvidos, defesa nacional maior nos níveis altos. `scripts/sim-economia.ts` passou a ligar a camada nacional
   (terceiro argumento: dificuldades). A era 3 da IA continua tardia (22 a 28 min) porque os suprimentos viram o
   gargalo (resolvido depois com o mercado interno).
- **Caravanas só por estrada e IA construindo estradas** (`roadLink` em `shared/sim/caravans.ts`,
   `TacticalAI.planRoads`/`roadRoute`): sem estrada contínua até o QG a caravana fica parada; a IA pavimenta com Dijkstra.
- **Estradas em peças de asfalto** (`src/game/render/RoadLayer.ts`) e ferramenta marcar → confirmar (Construir/Enter).
- **Caravanas internas** QG ↔ prefeitura (`shared/sim/caravans.ts`, `docs/CARAVANAS.md`): uma por prefeitura,
   renda por chegada proporcional à rota, 30% mais rápidas na estrada, emboscadas e reposição; caminhão no `CargoLayer`
   e situação no painel da prefeitura.
- **Guia do jogador em PDF** (`docs/GUIA_DO_JOGADOR.pdf`, 27 páginas, linguagem simples, com capturas do jogo).
   Feito com HTML + Playwright (`page.pdf`) a partir de capturas em partida contra a IA e no Sandbox; os números são
   os do jogo em 30/10/2026. Se regras ou custos mudarem, o guia precisa ser refeito.
1. **Antiaérea Móvel do Futuro Próximo** (8×8 estilo Pantsir, `buildMobileAaFuture`) e **interceptação de
   salvas do Lança-Foguetes** em voo:
   - a regra fica em `ROCKET_INTERCEPT` e `Simulation.updateInterceptions`; gera o evento `salvo_intercepted`, com
     teste em `shared/test/military.test.ts`;
   - o visual fica em `RocketLayer.intercept`, com mísseis pequenos saindo dos casulos.
   Variantes de era 4 já feitas: Lança-Foguetes, Artilharia, Tanque Moderno e Antiaérea Móvel. Detalhes em
   `docs/ERAS.md`.
2. **Auditoria visual e estruturas flutuantes corrigidas:** peças de era (painéis solares, radar, torre de
   telecomunicação, LED) passaram a se apoiar no telhado real (`roofSampler`). Radar virou parabólica em escala.
   Folhas de todos os edifícios (eras 1, 3 e 4) e unidades (eras 1 e 4) revisadas sem outros erros visíveis.
   Pendente: o usuário viu cidadãos/recrutas que pareciam estar no teto do QG (print com bonecos de capacete azul
   perto da torre do QG na era 2); pela leitura do código eles ficam na altura do chão e não foi possível reproduzir —
   se ele mandar outro print, investigar (CitizenLayer: `doorPoint`, rota dos recrutas em volta do quartel, grid de
   ocupação).
3. Arquivo de passagem `docs/HANDOFF.md` (este) e link no `CLAUDE.md` e no README.
4. Detalhes vermelhos dos veículos da era 4 → cor da facção.
5. Tanque Moderno da era 4 (T-90M "Proryv", Shtora acesa) — `t90Future`.
6. Artilharia da era 4 (caminhão 6×6 com torre facetada) — `buildArtilleryFuture`.
7. Lança-Foguetes da era 4 (8×8 blindado, 12 tubos grandes) + sistema de variantes por era.
8. Drone de vigilância redesenhado (protetores octogonais, hélices girando).
9. Bots com país sorteado e escolhido pelo anfitrião (`set_bot_country`; com `seed` nos testes o sorteio é fixo).
10. Satélite do globo redesenhado (`satelliteModel.ts`).
11. **Recalibragem da coleta** (`docs/RECALIBRAGEM_RECURSOS.md`): 6 trabalhadores por coleta, QG 1,5/s, consumo de
    comida 0,04, cidadão 10 s, custo crescente +18%, IA que reage ao gargalo, início garantido no mapa, ondas menos
    suicidas, guarnição mínima, explorador em ronda. Os 6 critérios passam em 12 seeds.
12. **Economia cara** (`docs/ECONOMIA.md`): custos 1,25×–3× (`ECONOMY`), começo com 6 cidadãos + 1 Explorador, verba de
    obras inicial 25%, depósitos e armazéns maiores.
13. Antes disso: Centro Financeiro redesenhado, menu de construção em abas, aeronaves revelam o mapa, prefeitura como QG
    secundário, fronteiras inimigas só em terra explorada, lote 4 (até 4/6 nações, tipos de mapa, regiões por país),
    relatório pós-partida, cadeias produtivas, serviços, vitórias alternativas, estradas, engenheiro e minas, Grandes
    Projetos e Programa Espacial, eras, bônus por país e choque nuclear, etc. (ver tabela de estado).

Histórico completo de cada entrega: `git log --oneline` na branch de trabalho (seção 0.1) (um commit por pedido,
mensagens em português descrevendo o que mudou).

## 7. De onde continuar

### Estado em 01/11/2026, noite (leia isto primeiro)

Não há pedido em andamento. Tudo foi publicado (inclusive os redesenhos da seção 0.4). O usuário está no ritmo de
mandar um print por vez pedindo "melhorar o design" de um prédio ou elemento do mapa; siga o mesmo processo (ler o
modelo e os módulos de melhoria, prévia antes/depois, contar triângulos, testes, commit, mandar a imagem). Ainda **não**
redesenhados nesse ciclo: QG, quartel, casa, prefeitura, base aérea, silo de mísseis, bateria antiaérea, serraria,
pedreira, fazenda, usina solar, rede 5G, hidrelétrica, centro financeiro, centro espacial, armadilha antitanque e as
tropas.

Verificar no jogo de verdade (aqui só houve prévia isolada):
- árvores (custo ~35% maior por árvore na qualidade normal; se o KGPS acusar queda em florestas grandes, reduzir os
  cachos do carvalho ou usar `detail 0` no médio), pedras (escala `p.s * 1.3` em `Rocks.ts`) e pássaros;
- os arquivos `Rock*`/`Cliff*` do Nature Kit ficaram sem uso; foi oferecido apagá-los, sem resposta.

Pontos abertos anteriores, em ordem:

1. **Confirmar em produção o que só foi testado aqui** (o ambiente de nuvem não tem GPU nem a latência real):
   - drone FPV: suavidade e ausência de trancos (o usuário reclamou de trancos três vezes; a última correção não pôde
     ser medida aqui). Se ele disser que ainda trava, pergunte se é a cada poucos segundos (alguma rotina periódica)
     ou constante (custo por quadro ou rede);
   - compressão do WebSocket no Render (primeira vez em produção);
   - colisão do drone com o QG inimigo.
2. **Infraestrutura (decisão do usuário):** região Virgínia + plano pago quando monetizar; várias regiões já
   suportadas (`docs/knps/`). Ler `rttBuckets` em `/health` para decidir com dados.
3. **Nação derrotada:** as exigências das facções ("Sindicatos exigem…") continuam aparecendo para quem já perdeu;
   foi oferecido desligar, sem resposta do usuário.
4. **Vídeo:** foi oferecida versão vertical 9:16 (TikTok/Reels), cortes curtos por cena e versão menor para WhatsApp.
5. A IA não usa o drone de ataque; nomes de cidade aparecem por cima da câmera do drone (pequeno).
6. Itens antigos ainda válidos: lista abaixo (31/10).

### Próximo passo recomendado (31/10, depois da 1.1.0)

1. **Teste humano da rede elétrica e das salas públicas** (prioridade 1).
   - Ninguém jogou a 1.1 de verdade. Jogar 2 partidas (contra a IA e multijogador por sala pública) e anotar:
     - o alcance de 4 células da estrada fica claro?
     - o aviso de apagão aparece na hora certa?
     - a tela de salas atualiza?
     - o nome da sala aparece para quem entra?
   - Corrigir o que aparecer antes de qualquer conteúdo novo.
2. ~~Clareza visual da energia~~ e ~~ajuste fino~~: feitos em 31/10 (ícone ⚡ vermelho sobre prédios sem luz, área
   energizada amarela no chão ao posicionar e aviso no painel; solar na Era Digital; carvão 0,15 por ferro).
   - Ainda aberto: estrada destruída por bombardeio (hoje a estrada não é destruída) e um apagão curto de vez em
     quando na IA, quando o vento cai (some sozinho).
3. Jogar e observar se os números da energia (geração 24 da térmica, consumo dos prédios) parecem justos.
4. **Guia do jogador (PDF):** atualizar `docs/guia/` com:
   - carvão, usinas, energia pelas estradas e apagão;
   - salas públicas e nome da sala;
   - clima, dia e noite.
5. **Monetização preparada:**
   - o limite 4/6 nações já depende de `user.subscriber` no servidor;
   - falta a tela de assinatura e a gravação do status no Supabase.
6. **Depois:**
   - conteúdo naval (transporte, fragata, submarino) e os mapas Oceano Central e Arquipélago;
   - generais, espiões e Centros Regionais (direções em `docs/BALANCEAMENTO_E_PROGRESSAO.md`).

Migração `supabase/migrations/20261031000000_match_report.sql` aplicada no banco pelo usuário em 31/10 (relatório pós-partida gravado em `matches.report`).

**KAC (31/10):** migração `supabase/migrations/20261101020000_kac_events.sql` aplicada no banco pelo usuário em 31/10
(versão 1.2.0 publicada). Para o painel `/kac`, o usuário define `KAC_ADMIN_TOKEN` no Render. Depois de publicar a 1.2.0, ler o "KAC resumo" no log do Render para fechar o KAC-04
(próximas etapas em `docs/kac/KAC_IMPLEMENTATION_ROADMAP.md`).


Em 31/10: a rede elétrica foi feita (`docs/REDE_ELETRICA.md`); ainda sem partida humana de teste. Pontos abertos com o usuário: (1) um áudio antigo dele não pôde ser transcrito; pergunte
se ainda importa; (2) os bonecos que pareciam estar no teto do QG (ver o item 2 da lista numerada da seção 6); (3) a IA
do Fácil chega à era 3 tão cedo quanto a do Normal (gasta pouco com exército); foi oferecido atrasar a era dela, e o
usuário ainda não respondeu. Ideias pendentes e coisas conhecidas:

- **Pendente no design:** conteúdo naval de combate (transporte com desembarque, fragata, submarino, porta-aviões) e
  depois os mapas Oceano Central e Arquipélago. Outras direções em `docs/BALANCEAMENTO_E_PROGRESSAO.md` (Tropico:
  ministros, eleições; Rise of Nations: Centros Regionais com captura, generais, espiões, caminhão logístico, recursos
  raros, teto de comércio).
- O usuário está trocando os modelos da era "Futuro Próximo" um a um a partir de fotos de referência (sempre em low
  poly). Candidatos ainda
  sem variante de era 4: infantaria, APC, tanque, forças especiais, engenheiro, explorador, aviões e
  edifícios. Siga o padrão: builder novo em `unitModels.ts`, registrar em `ERA_BUILDERS`, prévia isolada, docs em
  `docs/ERAS.md`, detalhes na camada `accent`.
- Thumbnails do menu poderiam mostrar o modelo da era atual do jogador.
- Telhados em arco (quartel) e de duas águas (armazém, casa) ficam sem painel solar na Era Digital; se o usuário
  quiser painéis neles, criar uma variante inclinada que acompanhe a água do telhado.
- Exceção conhecida do início garantido: Rios e Pontes, 5 nações, perfil agrícola, seed 3 — a mina alcança 5 de 6 células.
- Partidas humanas contra a IA para validar a sensação da economia nova ainda não foram feitas.
- **Economia tardia:** resolvida em boa parte pelo mercado interno. O QG da IA travado no nível 7 pelo requisito de
  infraestrutura foi corrigido em 31/10: o governo da IA sobe a verba de infraestrutura até o índice passar 1,02.
- Mercado interno: vende e compra (a compra desde 31/10, ver `docs/MERCADO_INTERNO.md`). A IA ainda só vende.
- Os critérios de validação que ainda falham estão na seção 3 (dois casos isolados no Normal).
- Relatório pós-partida gravado no Supabase (`matches.report`) desde 31/10; a migração
  `20261031000000_match_report.sql` já foi aplicada (31/10).

## 8. Estilo de entrega que o usuário aprovou

- Mostrar imagens (prévia renderizada) quando o pedido é visual.
- Resposta final curta, em português, em tópicos: o que mudou, como verificar, o que não foi verificado.
- Fazer o pedido inteiro sem perguntar quando dá para decidir por padrão razoável; perguntar só quando algo é realmente
  ambíguo e muda o resultado.
