# Nitidez no celular (3.6.1, 28/12)

Pedido do responsável: a imagem do celular menos pixelada, sem perder fluidez. **Só cliente e só celular** (toque + tela curta, `currentDeviceClass`); no computador nada muda.

## O que havia
No Mobile/Baixo o jogo desenhava 1 pixel por pixel CSS, sem suavização de bordas. Numa tela de densidade 3 isso é 1/9 dos pixels, esticados.

## O que mudou
- **Bordas suavizadas** (4 amostras) no Mobile/Baixo do celular, menos em aparelho que informa 2 GB de memória ou menos.
- **Resolução com teto pela tela** (`src/lib/sharpness.ts`): até 1,3 milhão de pixels por quadro, no máximo 2×. Num celular comum dá 1,6 a 2×; no Equilibrado, a base segue 1,25×.
- **Sobe com prova** (`KnobSpec.rest` no KAICS): a partida começa na densidade de antes e o KGPS sobe em até 3 degraus. Cada um só fica se a mediana subir no máximo 12% e o p95, 25%.
  Isso é além da meta de 30 quadros: quem joga a 60 continua a 60. Um degrau que pesou só é tentado de novo depois de 4 min.
- **Cede na batalha** (`Kgps.dropExtras`): com a mediana 25% acima do melhor ritmo da partida por duas janelas, os degraus extras saem de uma vez. Se não eram eles o motivo, voltam.
- **Aprende**: a partida seguinte já começa no nível que serviu. Com a qualidade adaptativa desligada, fica na densidade do preset.
- **Sem piscar**: trocar a resolução apaga a tela, e isso era feito depois de desenhar. Agora é antes (`perfNext`, no começo do quadro).
- **Menu e globo da diplomacia**: até 1,5× (750 mil pixels). No menu, `PaceGuard` volta para a densidade antiga se o aparelho não der conta.

Os níveis abaixo da base são os mesmos de antes: aparelho fraco desce como sempre desceu.

## Conferido
Celular emulado (densidade 3, 750×340 px CSS): de 750×340 para 1490×675 pixels, subindo sozinho em cerca de 32 s de partida, sem erro do WebGL. Testes em `src/test/nitidez.test.ts`.
**Falta aparelho de verdade**: a máquina de teste não tem placa de vídeo, então o custo na placa, o calor e a bateria não foram medidos.

## Para quem mexer
Nível acima de `rest` nunca conta como redução no painel nem na fidelidade. Efeito com tamanho em pixels precisa acompanhar a resolução (`FireLayer.setPixelScale`).

## Correção da 3.6.2 (28/12)
Relato: "lagou bastante". No painel, um celular (Mali-G615, Ultra+) fazia 70 quadros na 3.6.0 e abriu a 6 na 3.6.1 (partida de 7 s, amostra curta).
- **Causa**: a 3.6.1 pôs `+nitidez` na chave do ajuste aprendido (`presetKey`), e todo celular recomeçou da qualidade cheia. Os níveis antigos da resolução têm os mesmos números
  (os extras entram depois), então a chave não precisava mudar. Voltou a ser a de antes, e o aprendido até a 3.6.0 vale de novo.
- **Primeira partida** em Alto, Ultra ou Ultra+ no celular: sem ajuste aprendido, começa perto de 1,25 px por px CSS (`phoneStart`, `Kgps.firstRun`) e sobe com folga.
- **Regra**: não mudar a chave do ajuste aprendido sem necessidade.

## Entrada leve (3.6.3, 28/12)
Relato: "entra e dá FPS alto, entra outra vez e fica a 5 ou 6, depois volta a mais de 100".
- **Leitura do painel**: as entradas a 6 e 9 quadros eram em Ultra+; depois de recarregar a página no meio da partida, o modo leve passou para o Baixo, que roda acima de 60. Nenhum registro era da 3.6.2.
- **Correção do que está acima**: a qualidade gravada junto da partida era a do momento do envio, não a da partida, então os "70 quadros na 3.6.0 em Ultra+" não estão provados. Medições antigas
  do mesmo aparelho em Ultra+ (3.0.1 e 3.1.2) davam de 5 a 31 quadros: o Ultra+ já era pesado ali. O aviso `play` agora leva a qualidade da partida (`q`).
- **O que mudou**: `phoneStart` põe todos os ajustes de vídeo no piso, não só a resolução; `keepPace` faz toda subida no celular obedecer ao ritmo; `collapseSamples` encurta a janela em colapso
  (na simulação, de 15 s para 12 s ou menos). Simulação em `src/test/nitidez.test.ts`; falta o aparelho de verdade.
