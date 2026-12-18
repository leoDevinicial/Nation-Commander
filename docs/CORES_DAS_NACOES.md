# Cores das nações escolhidas pelo jogador (2.4.0, 18/12)

Sugestão da comunidade (Fireknight886, agradecido no changelog da 2.4.0): cada jogador escolhe a cor que o representa
na partida. As seções 1 e 2 são a análise e o plano; a seção 3 diz o que foi feito e onde ficou cada coisa.

## 1. O que existe hoje

- **Uma fonte só para a cor.** `src/game/factions.ts` tem `FACTION_COLORS` (6 cores fixas) e `factionColor(slot)`.
  Todo o jogo passa por ela: 29 chamadas, entre materiais 3D, território, minimapa, barra de cima, lobby, resultados,
  gráficos e Fonte Central. A cor depende só da vaga (slot), não de uma escolha.
- **Os modelos já separam a identificação.** Prédios, veículos, navios, aeronaves e soldados têm a camada `accent`
  (faixas, bandeiras, insígnias, braçadeira, patch do ombro, placa da casa) desenhada com `accentMaterial(slot)`,
  um material compartilhado por nação. Uniformes e cascos ficam na camada `body` (cores de vértice). Pintar o
  soldado inteiro nunca acontece: só o `accent` muda. Na era 4 há `eraAccentMaterial` (o mesmo tom, com brilho de LED).
- **Território** (`render/TerritoryLayer.ts`): textura com a cor do dono por célula e a linha da fronteira na mesma
  cor. Minimapa (`ui/hud/Minimap.tsx`) desenha prédios, tropas e território com `factionColor`.
- **Diplomacia** já tem indicadores próprios (guerra, pacto, aliança), separados da cor da nação.
- **Risco encontrado:** os materiais ficam em cache pela vaga (`accent-${slot}`) e só são limpos ao sair da partida.
  Se a cor passar a vir de uma escolha, a chave do cache tem de ser a cor, não a vaga; senão uma partida pode herdar
  a cor da anterior.
- **Sala e partida:** `RoomPlayerInfo` (lobby) leva vaga, país, time e pronto; o servidor monta a simulação a partir
  disso (`Room.start`). Não há campo de cor.

## 2. Plano

### 2.1 Paleta (`shared/colors.ts`)
Nove cores com id fixo (o id viaja e fica salvo, nunca o hexadecimal): laranja, azul, vermelho, verde, roxo, preto,
branco, cinza e amarelo. Cada uma com tom principal, tom escuro (sombras e era 4) e tom de contorno. Tons escolhidos
para se distinguirem entre si e do terreno (verde da nação mais azulado que a grama; amarelo mais quente que a
areia; preto em grafite, não em preto puro, para não sumir na sombra). Adicionar cor = acrescentar uma linha.

### 2.2 Escolha no lobby
- `RoomPlayerInfo.color` (id). Mensagem nova `set_color`, validada no servidor (KAC): só a própria vaga (o anfitrião
  escolhe a dos bots), id da paleta e **exclusiva**: duas nações nunca têm a mesma cor; a ocupada aparece riscada.
- Sem escolha, cada um recebe a primeira livre na ordem atual (quem não mexer vê o jogo como hoje).
- Cartão no lobby: amostras das 9 cores, a escolhida marcada, as ocupadas com o nome de quem usa, e uma prévia (bandeira
  e um soldado com a braçadeira na cor). Pode trocar até o início.

### 2.3 Na partida
- A cor de cada vaga vai na simulação (`PlayerState.color`), então chega no snapshot, sobrevive a reconexão, entrada
  tardia (bot assumido) e ao salvamento. Partida salva antiga sem o campo: cores de hoje pela vaga.
- `factionColor(slot)` passa a ler o mapa da partida atual (preenchido ao receber o snapshot), sem mudar as 29 chamadas.
  Materiais em cache pela cor. Nenhum material novo por unidade: o custo de desenho fica igual (KGPS/KAICS sem mudança).

### 2.4 Contraste (preto, branco, cinza, amarelo)
- Território: a linha de fronteira ganha um contorno de contraste (claro nas cores escuras, escuro nas claras), e a
  tinta do chão continua translúcida para o terreno, rios e estradas seguirem legíveis.
- Minimapa e marcadores: ícone com borda de contraste; a barra de cima e o lobby mostram sigla + cor (nunca só cor).
- Seleção, aliado e inimigo continuam com os indicadores que já existem (anel de seleção, ícones de relação), não com
  a cor da nação.
- Verificação: bancada com as 9 cores sobre grama, areia, neve, rocha e água, de dia e à noite.

### 2.5 Fases
1. Paleta, campo na sala e na simulação, `set_color` com KAC, salvamento e testes.
2. Cartão de escolha no lobby com prévia; bots com cor.
3. Jogo: `factionColor` pela partida, cache pela cor, contornos de contraste no território, minimapa e marcadores.
4. Bancada das 9 cores em terrenos e luz, partida real com 4 cores (incluindo preto e branco), reconexão e salvar.
5. Traduções, guia, changelog e documentação.

Muda o protocolo da sala e a simulação: **publicar exige atualizar o Railway**.

## 3. Implementado (2.4.0)

- **Paleta** em `shared/colors.ts`: `NATION_COLORS` (id, nome, `hex`, `dark`, `outline`, `ink` = cor da sigla,
  `lowContrast`), `DEFAULT_COLOR_ORDER` (azul, vermelho, verde, amarelo, roxo, laranja, branco, cinza, preto) e
  `resolveColors` (escolhidas primeiro; os demais, pela ordem das vagas, na primeira livre).
- **Onde a cor mora:** na sala, não na simulação (diferente do plano 2.3; a regra nunca lê a cor). `RoomPlayer.pickedColor`;
  `RoomPlayerInfo.color` (efetiva) e `colorPicked` saem em `Room.publicPlayers()`, no lobby, no `match_start` (também o
  da reconexão) e no `match_end`. No início (`beginMatch`) a cor de cada um fica fixa. Salvamento: `RoomSave.players[].color`;
  salvamento antigo sem ela volta com a ordem automática.
- **Mensagem `set_color`** (`slot`, `color` ou `null` = automática): o parser só aceita id da paleta e vaga 0..5; o
  `Room.setColor` confere o dono pela conexão (a própria vaga; a de um bot só pelo anfitrião), só no lobby, e recusa a
  cor **escolhida** por outra nação. A automática de quem não escolheu pode ser pega: essa nação passa à próxima livre.
- **Cliente:** `src/game/factions.ts` guarda a cor de cada vaga da partida (`setFactionColors`, chamado no `match_start`
  antes de a cena montar e no `match_end`); `factionColor`/`factionInfo`/`factionColorId` atendem as chamadas de sempre.
  Os materiais em cache são **por cor** (`accent-<id>`, `accent-<id>-e4`, `faction-<id>-*`, o acento da `AirLayer`): um
  material por cor, nunca um por unidade; outra partida nunca herda a cor da anterior.
- **Contraste:** fronteira com fio de contorno nas cores `lowContrast` (`TerritoryLayer`, `quad` em duas faixas);
  minimapa com contorno nos prédios e nas tropas dessas cores, e seleção por tamanho e moldura (nunca só branco);
  insígnias com sigla escura nas cores claras e contorno (`NationBadge`, `nationBadgeStyle` na barra de cima e no painel
  nacional).
- **Lobby:** `src/ui/components/ColorPicker.tsx` (abre por cima da página com portal, porque a vaga tem `clip-path`):
  nove amostras com nome, a escolhida marcada, as escolhidas por outros riscadas com o nome de quem usa, "Automática"
  e prévia (bandeira e soldado de braçadeira). Vagas dos outros mostram amostra + nome da cor.
- **Testes:** `shared/test/colors.test.ts` (paleta, contraste do contorno e da sigla, resolução), `server/room.test.ts`
  ("cores das nações": exclusividade, KAC, partida, salvamento novo e antigo), `src/test/coresNacoes.test.ts`
  (material por cor). Visto no navegador: lobby com branco, preto e amarelo e a partida com a nação branca.
- Muda o servidor: publicar exige atualizar o Railway (cliente novo com servidor antigo não manda `set_color` válido
  para ele, e as cores voltam à ordem automática).
