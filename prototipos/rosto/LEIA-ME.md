# Protótipo: rosto facetado com músculos (29/12/2026)

Amostra pedida pelo responsável. **O jogo não importa nada daqui**; as tropas seguem sem rosto (decisão de arte da seção 8 de `docs/INFANTARIA_EFEITOS_E_GPU.md`) até ele aprovar.

- `face.ts`: volume da cabeça (soma suave de elipsoides e cápsulas), malha com anéis nos olhos e na boca assentada nele, 17 grupos de músculos, maxilar em dobradiça e pálpebra que gira em volta do olho.
- `head.ts`: pele (normal entre a da faceta e a lisa, luz que entra na sombra, sangue: faceta apertada avermelha, esticada clareia), olhos com íris funda e córnea, dentes, sobrancelhas em tufos, capacete e colete.
- `main.ts`: atuação do vídeo (fala pelos sons e pela intensidade da gravação, olhar, piscadas, molas) e três pessoas (`PEOPLE`).

Medidas: rosto ~1,4 mil triângulos; busto inteiro ~8,7 mil (o orçamento de uma tropa do jogo é ~6 mil para a esquadra toda, então isto é para cenas de perto).
Montar: `npx esbuild prototipos/rosto/main.ts --bundle --format=iife`; a página precisa de `window.ENERGY` (intensidade das falas, 100 por segundo) e `window.ATK` (trechos da segunda fala).
