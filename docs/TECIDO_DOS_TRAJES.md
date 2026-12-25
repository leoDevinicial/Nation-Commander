# Tecido dos trajes de atirador (25/12)

Só no modo Grande Guerra e só visual: nenhuma regra lê nem muda por causa disto. **Não publicar** (atualização surpresa).
Pedido do responsável: auditoria → pesquisa → protótipo → validação → expansão, começando pelos dois trajes que já existem
(o macacão camuflado francês de 1914 e o Tarnhemd Sumpfmuster 43 de 1939).

## 1. Auditoria: como era

| Ponto | Situação antes |
|---|---|
| Movimento | Cada peça (tronco, capuz, braço, antebraço, coxa, canela) era rígida, presa ao osso. As dobras estavam só na forma parada |
| Saia do Tarnhemd | Rígida no tronco, com uma aba colada em cada coxa para não abrir buraco. No joelho no chão, a coxa furava o pano |
| Estampa, trama e relevo | Já feitos no shader (`withCamo`), sem imagem nenhuma |
| Chuva, neve e poeira | Já existiam para todas as tropas (`withFog`), mas o pano molhado **brilhava** como telhado |
| Desempenho | Esquadras em lote (`SquadBatch`), tropas fora do quadro sem desenho, animação distante em ritmo menor (KAICS) |

## 2. Pesquisa histórica

O que se confirma e o que não. Onde só há descrição de colecionador ou de vendedor, está dito.

| Traje | O que as fontes dizem | Certeza |
|---|---|---|
| França, 1914 | [Louis Guingot](https://en.wikipedia.org/wiki/Louis_Guingot) fez em 1914 um protótipo de farda camuflada, que o exército recusou. O macacão com capuz do jogo segue as fotos do responsável; não achamos a ficha do museu | Protótipo: boa. O traje exato e quem o usou: **incerta**. Tratar como experimental, nunca como farda comum |
| Reino Unido, 1ª Guerra | O [Imperial War Museums](https://www.iwm.org.uk/history/first-world-war/british-camouflage-from-the-first-world-war) tem um artigo sobre a camuflagem britânica; um [blog que cita o acervo](https://laststandonzombieisland.com/2017/09/16/the-brits-really-dug-camo-for-their-snipers/first-world-war-period-british-army-snipers-camouflage-robe-ghille/) descreve um roupão largo de lona pintada, com capuz e máscara. O [ghillie](https://en.wikipedia.org/wiki/Ghillie_suit) vem dos Lovat Scouts | Média: o site do museu bloqueou a leitura daqui |
| Alemanha, 2ª Guerra | O [Sumpftarnmuster](https://en.wikipedia.org/wiki/Sumpftarnmuster) sai em 1943, derivado do [Splittermuster](https://en.wikipedia.org/wiki/Splittermuster) de 1931; túnica por cima da farda, algumas com avesso branco | Estampa: boa. Véu preso ao capuz como peça "de atirador": só [descrição de vendedor](https://regimentals.co.uk/shop.php?code=92442) |
| União Soviética, 2ª Guerra | Traje camuflado de 1938 em padrão "ameba", de algodão, para atiradores, batedores e sapadores ([Camopedia](https://camopedia.org/index.php/USSR), [Musée de l'Armée](https://www.musee-armee.fr/fileadmin/user_upload/Documents/Support-Visite-Fiches-Objets/Fiches-1939-1945/MA_fiche-objet-elite.pdf)) | Boa. Capuz: não confirmado |
| Reino Unido, 2ª Guerra | [Denison smock](https://en.wikipedia.org/wiki/Denison_smock): nasce para paraquedistas (1942) e também vai para pelotões de batedores e atiradores | Boa |

Os números de `FABRICS` são de desenho, afinados no olho. **Não são medidas de tecido real.**

## 3. Como funciona

Simular a malha inteira de cada soldado não cabe num RTS no navegador. A solução é híbrida:

1. **Molas por soldado** (`src/game/render/drape.ts`, `SoldierDrape`). Um ponto solto em cada peça segue o osso com o atraso do
   material: fica para trás ao sair, passa à frente ao parar e só depois assenta. A saia são quatro panos (frente e costas, direita e
   esquerda) que caem pela gravidade e são **empurrados pela coxa**; quando ela desce, o pano cai no tempo dele.
2. **Costura por vértice** (atributo `aCloth`): folga (0 preso, 1 solto), altura do vinco e quanto é saia. Quem diz é a própria peça,
   em `Cloth.slack` (`epochCloth.ts`): presa no ombro, no punho e na cintura; solta no meio da manga, no papo do peito e na barra.
3. **Deformação na placa de vídeo** (`withDrape`, `materials.ts`): o pano sai para o lado que puxa e, do outro, encosta no corpo. O
   vinco cresce quando a junta dobra e escurece no fundo. A sombra usa o mesmo movimento (`drapeDepthMaterial`), e a estampa fica
   presa ao pano.

Só entra em peça com `aCloth`. O resto do jogo usa os mesmos programas de vídeo de antes, sem nada disto (testado).

| Material | Onde | Jeito |
|---|---|---|
| `canvas`, lona pintada | macacão de 1914 | armada, poucos vincos fundos, assenta logo |
| `cotton`, algodão | Tarnhemd de 1939 | leve, responde ao passo, balança antes de parar |
| `wool`, lã grossa | ninguém ainda: referência da comparação | pende mais, demora a sair e a parar, quase não balança |

**Para vestir outra peça:** `fabric` no `SniperSuit` e uma função `slack` em cada retalho. Sem `fabric`, nada muda.

Junto disto: pano molhado escurece, mas **não brilha** mais; o alto da coxa afina debaixo da túnica; a aba colada na coxa saiu.

## 4. Validação

Sequência filmada nos dois trajes, antes e depois: parado, sair, andar, parar, virar, ajoelhar e mirar, levantar; e a queda.

- **Contato:** o pano nunca entra na coxa (limite testado quadro a quadro). Com o joelho no chão, a saia deita sobre a coxa erguida.
- **Estabilidade:** testado de 144 a 2 quadros por segundo e com salto de posição, sem tremer nem estourar.
- **Custo** (nesta máquina, 60 soldados): **5,6 µs** por soldado em 1914 e **3,4 µs** em 1939, a cada quadro. Uma nação tem até 3
  duplas, ou seja, uns 0,03 ms. Não justifica um nível de qualidade próprio; o ritmo menor de longe já vale para as molas.
- **Triângulos por dupla:** 6.226 (1914) e 4.992 (1939); o teto é 6.300.
- Testes: `src/test/tecido.test.ts` e `src/test/atiradorEpoca.test.ts`.
- **Não verificado:** partida de verdade com muitas tropas, celular e placa integrada.

## 5. O que não seguimos do pedido, e por quê

- **Mapas PBR e textura fotográfica:** contrariam a diretriz low poly do projeto. O relevo e a trama seguem feitos no shader.
- **Simulação completa da malha e colisão do pano com pano:** cara demais por soldado. A manga ainda pode encostar no peito.
- **Vento:** o pano reage ao movimento do corpo, não ao vento do mapa.
- **Todos os trajes de uma vez:** o próprio documento pede protótipo antes. O mesmo traje segue valendo para todos os países.

## 6. Expansão proposta (nada disto foi feito)

1. **Atiradores de 1939 por país:** Denison britânico e "ameba" soviético, os dois com fonte boa; Tarnhemd só para a Alemanha.
2. **Atirador britânico de 1914:** roupão de lona com capuz, se houver foto de acervo.
3. **Capotes de lã** da infantaria (França, Rússia...): o material já existe; exige medir, porque são muito mais soldados.
4. **Neve:** avesso branco do Tarnhemd nos mapas de neve.
