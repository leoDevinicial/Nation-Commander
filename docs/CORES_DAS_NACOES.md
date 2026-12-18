# Cores das nações escolhidas pelo jogador (análise e plano, 18/12)

Sugestão da comunidade (Fireknight886): cada jogador escolhe a cor que o representa na partida. Este documento é a
análise do que existe hoje e o plano. **Nada foi implementado ainda.**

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
