# Primeira Batalha (27/12/2026, 3.5.0)

Batalha curta para quem chega: a base e as tropas já estão prontas, o inimigo vem em ondas e depois é a vez de
contra-atacar. O tutorial ensina; esta serve para dar vontade de continuar.

## Como é

1. **Segure a base.** Começa com 11 tropas, base montada e já em guerra. A primeira onda vem aos 25 s.
2. **Quatro ondas**, por lados diferentes (infantaria, blindados pelo flanco, tanques, tudo junto). Cada onda vencida
   traz reforço.
3. **Contra-ataque.** Os caças do jogador derrubam as torres do posto avançado e chega uma coluna blindada.
4. **Ataque final** ao Centro de Comando inimigo. Derrubou, venceu.

Duração na simulação, com sete países: de 3min42 a 4min41 para quem dá ordens o tempo todo e de 5min37 a 8min34 para
quem demora a reagir. São jogadores simulados: ainda falta medir com gente de verdade. Quem não faz nada segura as
ondas, mas não vence: a partida fica esperando o ataque.

## Regras

- Modo de sala `skirmish`, sem sala de espera, no navegador (Web Worker) como a partida contra a IA. Sem suporte a isso,
  roda no servidor.
- Mapa fixo (`SKIRMISH.seed`), Era Digital, sem rede elétrica nem combustível, obras 4× mais rápidas, Nação e Globo
  escondidos, sem modernização de tropa por tropa.
- A IA do inimigo fica desligada: quem manda nas tropas dele é o diretor.
- Não conta em patente, ranking nem histórico, não tem diário e não é salva.
- Nenhuma mensagem nova do cliente: só `create_room` com o modo, validado como os outros. O servidor manda
  `{ t: 'skirmish', view }`.
- Nada de contagem regressiva, missão ou prêmio: ao fim, "Jogar a partida completa", "Lutar de novo" e o menu.

## Onde está

| Parte | Arquivo |
|---|---|
| Números e textos | `shared/skirmish/script.ts` |
| Diretor | `server/skirmish/Director.ts` |
| Faixa na partida | `src/ui/hud/SkirmishOverlay.tsx`, `src/state/useSkirmishStore.ts` |
| Convite e cartão do menu | `src/ui/screens/MenuScreen.tsx`, `src/ui/components/StopQuestion.tsx` |
| Emendar outra partida ao fim | `src/app/nextMatch.ts` |
| Testes | `server/skirmish.test.ts` |

Ao mexer nos números ou no combate: `npx tsx scripts/sim-primeira-batalha.ts atento|distraido|parado [BRA,USA,...]`.
