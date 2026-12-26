# Efeitos e animações da Grande Guerra (26/12)

Explosões, som e reação das tropas mais cinematográficos, **só no modo Grande Guerra** (1914 e 1939). Tudo é visual e som: nenhuma regra lê
isto. Com `Effects.epoch = false` (jogo normal) nada aqui roda.

## Explosões

- `render/vfx/epochBlast.ts`: camadas por cima do preset (`EPOCH_LAYERS`): dedos de terra, torrões que caem e levantam poeira onde batem, anel de choque
  e véu de poeira que fica. `EPOCH_SWAP` troca o preset do jogo pelo da época.
- `render/vfx/explosions.ts`: presets `shell`, `shell_big`, `wreck`, `epoch_building_*` (pó de tijolo), `epoch_ship`, `epoch_magazine` e `epoch_crash`.
  A fumaça dessas é preta: `cool` apaga o brilho do fogo em ~1,5 s, senão a nuvem fica laranja por segundos.
- `render/CraterField.ts`: crateras desenhadas num lote só, com relevo no shader. Tiro no mesmo buraco não empilha.
- `Effects.shipBlast`: navio grande explode em sequência, com o paiol no meio. `v2Impact`: o impacto vem antes do ronco (`lateRoar`), porque o V-2 era
  mais rápido que o som.
- `Effects.gunBlast` (sopro da boca da peça), `strafe` (rajada do avião no chão), `bulletHit`, `horizonFlash` e `haze` (artilharia e bruma ao longe).
- `Effects.viewScale`: na câmera alta a explosão cresce até 60%; a cratera não.

## Tropas, câmera e som

- Quem está perto se encolhe (`UnitVisual.flinch`); quem morre no estouro é jogado para longe dele (`soldierThrown`). Sem sangue.
- Câmera: `epochShakeAmount` (chega mais longe que o tranco normal). Grão de filme e tranco na imagem no `FinishPass`; nada disso com movimento reduzido.
- `AudioService`: assobio da granada que vem (`incoming`), terra caindo (`earthRain`), apito do oficial na ordem de ataque (`officerWhistle`), ouvido
  abafado no estouro perto (`concussion`). São sintetizados.

## Custo

A quantidade segue o perfil gráfico, e as explosões rareiam sozinhas quando o lote de fumaça enche (`room`). O FPS em placa de vídeo real **não foi
medido**: o ambiente de desenvolvimento desenha por software.

**Teste:** `src/test/efeitosEpoca.test.ts`.
