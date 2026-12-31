# Fluidez (31/12): EM ANDAMENTO, não publicar ainda

Pedido: fluidez, sem mudar resolução, HUD, sistemas, gráficos, detalhes nem física.

Feito:
- `render/instanceArena.ts`: matrizes dos lotes em poucas páginas, um envio inteiro cada (`replaceWhole`), usado por `SolidBatch`, `SquadBatch` e `QuadBatch`.
- Sem envio à placa quando nada mudou: esteiras, fogo, foguetes, domo, borrifo, trânsito, fronteiras. Partículas num buffer só.
- `worldMatrices.ts`: objeto parado não refaz a matriz. `FoamField`: mar sem espuma não gasta o passe. (Os dois ainda sem medição nem teste próprio.)

Falta:
- `TopBar`: dica (`title`) e barrinha reescritas sem necessidade; `Minimap`: redesenha mesmo parado; `updatePlates`: usar `this.sized`.
- Teste de `updateVisibleWorld` com troca de pai, retirada e volta, e `updateWorldMatrix` no meio; teste do `FoamField`.
- Comparar a imagem com a 3.11.0 num quadro parado (jogo normal, Grande Guerra e Deserto), medir de novo e rodar todos os testes e o lint.
- Versão, novidades (4 línguas), CLAUDE.md e handoff.
