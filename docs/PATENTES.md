# Patentes do jogador (conceito, 27/12)

**Estado: só desenho. Nada disto está no jogo.** Imagens em `docs/patentes/` (`00-quadro.jpg` tem todas).

## As 26 patentes
| Nº | Patente | Metal | Do jogo | O que muda no grau |
|---|---|---|---|---|
| 1–2 | Sentinela I · II | ferro bruto | torre de guarda, furo de bala | a luz da torre acende |
| 3–4 | Guardião I · II | aço e ferro | obstáculo antitanque | chapa rebitada no cruzamento |
| 5–6 | Veterano I · II | aço riscado | T26 Pershing, elos de esteira | um elo novo, de latão |
| 7–9 | Baluarte I · II · III | aço em camadas | canhão de costa de 16 pol., mapa Montanhoso | racha; no III, remendo |
| 10–11 | Capitão I · II | aço temperado | Renault FT-17 | mais uma divisa |
| 12–13 | Armistício I · II | bronze de canhão | zepelim, Vickers | a marca das 11 horas acende |
| 14–15 | Versalhes I · II | bronze e prata | obuseiro de 9,2 pol., mapa Europa | mais um grampo |
| 16–17 | Marechal I · II | prata escura | King George V, B-17, canos do M777 | cintas de ouro |
| 18–19 | Uzaq Yollar I · II | latão lixado | caminhão com o M777, mapa Deserto | o aro do sol entra em brasa |
| 20–21 | Grão-Mestre I · II | latão e aço negro | D-30 visto de cima (a agulha da bússola) | as lanças de aço viram ouro |
| 22–23 | Vestfália I · II | prata maciça | ponte, mapa Rios e Pontes | a pedra de ouro fecha a ponte |
| 24–25 | Soberano I · II | ouro velho | oito V-2 como pontas da coroa | brasa nas fendas |
| 26 | Nations Commander | aço negro e ouro | planeta, satélite, doze lâminas | única |

História (inventada para o jogo), o **Primeiro Aço**: a placa do primeiro posto, com um furo de bala, volta à forja a cada patente.
O furo aparece aberto na Sentinela, no Guardião, na Vestfália, no Soberano e no centro do mundo do Nations Commander.

## Decidido em conversa com o responsável
- Só contam partidas online entre humanos; contra a IA e sandbox não dão experiência. Bônus só no torneio diário, nunca por horário.
- A patente não cai. Nomes sérios, ligados ao jogo, às músicas e à diplomacia; não homenageiam jogadores.
- O grau muda a insígnia de forma singela (mesma silhueta, um detalhe) e aparece nos frisos da plaqueta.
- Quanto maior a patente, mais experientes os adversários.
- Sugerido, ainda sem confirmação: patente só de prestígio (sem vantagem na partida), medalhas para o jogo solo, nível de habilidade
  escondido para escolher adversários e quantas partidas cada patente pede.

## Como refazer as imagens
Os modelos vêm do próprio código do jogo; o metal e a luz são do Blender (Cycles, em Python).
1. `npx tsx scripts/patentes/exportar.ts <pecas>` exporta os modelos montados.
2. Continentes: `land-110m.json` e `land-50m.json` do `world-atlas` em listas de polígonos (`terra110m.json`, `terra50m.json`; `topojson-client`).
3. Python 3.11 com `bpy==4.5.0 numpy pillow shapely`: `PECAS=<pecas> TERRA=<pasta> python scripts/patentes/forjar.py <saida> todas 960 30`
   (~20 min em 4 núcleos, dividindo os ids em 4 processos; prévia: `460 16`).
4. `python scripts/patentes/brilho.py <saida> <pronto>` (halo da brasa) e `node scripts/patentes/pranchas.mjs <pronto> <pranchas>`.

As insígnias soltas, com fundo transparente (960 px), estão em `docs/patentes/insignias/`.

Sem bandeira nem símbolo de exército real, como no resto do jogo.
