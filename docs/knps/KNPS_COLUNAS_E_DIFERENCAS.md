# KNPS: colunas e diferenças por dentro dos campos (27/12, 3.3.1)

Medido com `npx tsx scripts/knps-banda.ts <min> <exército> 0` (`WIRE=1` mede o formato anterior), por jogador e por hora:

| Partida | Na rede, antes | Agora | Compressão pelo servidor, antes | Agora | Sem compressão, antes | Agora |
|---|---|---|---|---|---|---|
| Batalha pesada (2 × 250 tropas) | 41 MB | **27 MB** | 66 MB | 54 MB | 116 MB | 79 MB |
| Partida comum (~26 tropas) | 7 MB | **4 MB** | 25 MB | 15 MB | 72 MB | 25 MB |

É medição em laboratório: a mesma partida, com os bytes comprimidos como o WebSocket faz. Não reduz o ping; reduz o que passa pela rede.

## O que pesava
- `national` (~28 KB) ia inteiro a cada segundo; quase só a data e alguns números da nação mudavam.
- `trade` ia inteiro quase 10 vezes por segundo, porque o estoque vendável muda sempre.
- As tropas iam em registros, com campos diferentes misturados, o que a compressão aproveita mal.

## O que mudou
1. `shared/net/patch.ts`: `diffJson`/`applyJson`. O `national` é diferença da mensagem anterior **daquela conexão** (`NationalEncoder` na `Connection`,
   `NationalDecoder` no `GameClient`), numerada (`i`) e inteira a cada 30. No snapshot, campo persistente grande que já existia vai em `n`.
2. `shared/net/wire.ts` versão 2: tropas em colunas (campos, ids, x, y, direção, vida).

O jogo continua recebendo a mensagem inteira, idêntica: nenhuma regra, frequência ou névoa mudou.

## Compatibilidade
Só para quem diz `wire: 2` no `hello`. Navegador antigo recebe o formato antigo; servidor antigo ignora o campo e o navegador novo lê o formato antigo.
Site e servidor podem ser publicados em qualquer ordem.

Testes: `server/wireDiferencas.test.ts` (o que o navegador remonta tem de ser igual ao que o servidor tinha).
