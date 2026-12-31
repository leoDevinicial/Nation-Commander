# Identidade de campanha: menu e interface da partida (31/12, 3.11.0)

Pedido do responsável: menu e HUD "totalmente com o estilo novo do jogo, com a seriedade nova e uma imersão muito maior, em vez daquele azul marinho escuro com
amarelo". Substitui a identidade "Sala de Situação" de 05/11 (`docs/ui_maquete/`). A Grande Guerra continua com a pele própria (`src/ui/epoch/epoch.css`).

## A ideia

O mundo do jogo já tinha virado gente e lugar (abertura, General Henderson, o quartel do filme), e a interface ainda parecia um site. Agora o menu é um **lugar** e a
interface da partida é **equipamento**.

- **Menu:** a sala de operações à noite. O planeta paira sobre a mesa de situação, as partidas são uma lista de ordens (a principal acesa) e as novidades são uma folha
  de papel em cima da mesa. Nada de título com chamada, cartões iguais lado a lado nem caixa por cima do planeta.
- **Partida:** um console encaixado na tela. A barra de cima vai de ponta a ponta e o minimapa com o painel de comando encosta no canto de baixo.

## Regras

| O quê | Como |
| --- | --- |
| Superfície | chapa cinza-oliva fosca e opaca (`--plate`, `public/menu/chapa.webp`), quina de cima iluminada. Sem canto chanfrado, colchete nem brilho |
| Chapa dentro de chapa | rebaixo escuro (`--well`), nunca outra chapa |
| Texto | cor de osso (`ink-100` a `ink-500`), Barlow; rótulo em letra comum, sem maiúsculas espaçadas e sem traço na frente |
| Números | B612 (letra feita para painel de avião, livre), algarismos de mesma largura |
| Comando | lona clara (`brass-400`, o nome da cor ficou do estilo antigo); tecla ligada e botão principal cheios nessa cor, um só por tela |
| Aviso e perigo | laranja (`signal-amber`) só avisa; vermelho só perigo ou inimigo; verde só o que vai bem. Nunca `brass` para avisar |
| Cor da nação | só para a nação: faixa, plaqueta, contorno no mapa |
| Recursos | cores fixas de sempre (`RESOURCE_STYLE`) |
| Título | Michroma, a mesma letra da abertura, só no nome do jogo |

## Onde está

- Cores e peças: `src/index.css` (`@theme`, `.panel`, `.nc-frame`, `.btn`, `.cmd-card`, "HUD encaixada", "menu").
- Encaixe nas bordas: só com `:root:not([data-epoch])`, pelas classes `.ep-top` e `.hud-dock`. No celular em pé o painel continua como era.
- Sala: `public/menu/sala.webp` (30 KB), feita em Blender por `scripts/menu/sala.py` com as peças do cenário do General; depois do render, a imagem é clareada com
  `1 - (1 - x)^1,45`. Pinturas da chapa: `scripts/menu/chapa.py`.
- Planeta sobre a mesa: `src/globe/framing.ts`; a sala entra quando a abertura termina (`GlobeBackdrop`). As cores do planeta e da mesa da abertura saíram do ouro e do azul
  para luz de lâmpada (`BRASS` e `STEEL` em `radarScene.ts`).
- Menu: `MenuScreen.tsx` (`Order` = uma linha da lista). No toque a explicação de cada ordem fica sempre à vista.
