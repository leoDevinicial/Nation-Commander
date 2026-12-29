# Primeira partida (29/12/2026, 3.8.3)

O painel mostrou que 6 das 10 primeiras partidas registradas desde 25/12 foram contra a IA e as 6 acabaram com a página fechada (4 delas em 28/12, entre 18 e 93 s).
Nenhum registro passou pela Batalha Rápida, que era um aviso pequeno embaixo do botão grande.

## O que mudou

- **Menu:** em quem nunca abriu partida no aparelho (`matchesPlayed() === 0` e Batalha Rápida não vista), o botão grande é a Batalha Rápida; "Jogar contra a IA" fica ao lado.
  Depois da primeira partida, o menu volta ao de sempre.
- **Menu descoberto:** nessa primeira visita as janelas de novidades e do Discord não abrem; aparecem na seguinte.
- **Fácil:** a sala contra a IA criada pelo menu nas três primeiras partidas nasce no Fácil (`askEasy`/`takeEasy`). Aparece escolhido na sala e dá para trocar.
- **Três objetivos**, um de cada vez (`FirstGoals`): Serraria, Fazenda, Base Militar. Cada um diz o porquê, marca um bom lugar no mapa (`GameRuntime.goalSite`), destaca o
  botão certo (`Spotlight`, o mesmo do tutorial) e, sem recursos, mostra quanto falta. Concluídos ou dispensados no X, não voltam. Sem prêmio, prazo nem contagem.

## Por que a serraria vem primeiro

Começo: 150 de madeira e 200 de suprimentos. A fazenda custa 95 de madeira e a Base Militar, 200. Na simulação (3 sementes, Fácil), sem serraria a madeira parou em 55 e a
Base Militar não saiu em 10 minutos; com ela, a obra começou aos 95 s. A serraria só custa suprimentos, que entram sozinhos: dá para fazê-la mesmo depois de gastar a madeira errado.

## Medir depois

O relatório de saída diz onde a pessoa estava: `at` termina em `, objetivo n/3` (`noteGoal`). Comparar o tempo e o modo das primeiras partidas antes e depois da 3.8.3.
A conta é por aparelho: jogador antigo em aparelho novo também vê (e dispensa num toque). Testes em `src/test/primeiraPartida.test.ts`.
