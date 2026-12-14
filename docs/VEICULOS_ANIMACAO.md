# Veículos motorizados: movimento, suspensão e chão (14/12, 1.8.21)

Reforma da animação dos veículos: tanque, carro de combate principal, blindado de transporte, artilharia
autopropulsada, lança-foguetes, antiaérea móvel e Phalanx móvel. **Só visual**: a posição e o rumo da simulação seguem
sendo a verdade. Nada muda em regra, velocidade, alcance ou combate, e nenhuma animação de arma foi criada (mira,
disparo e casulo seguem como eram).

## 1. Auditoria (o que havia antes)

| Peça | Estado em 13/12 | Problema |
|---|---|---|
| Rumo do casco | `body.rotation.y = -facing`, rumo interpolado entre snapshots | Na troca de waypoint e ao atacar (`u.facing` aponta para o alvo na hora) o casco girava inteiro em ~0,1 s |
| Altura | `group.position.y = 0` para toda tropa terrestre | Flutuava sobre a lama (−0,08) e não subia rampa nem costa |
| Suspensão | Um bloco genérico: rolagem e arfagem por curva e aceleração (só "esteira ou não"), mais um balanço senoidal | Mesmo comportamento para todos; balanço sem relação com o chão |
| Rodas de apoio (esteira) | Desenhadas no casco (estáticas); só três raios por cima giravam | O aro não girava nem subia |
| Roda dentada e tensora | No casco, estáticas | Não giravam com a esteira |
| Elos da esteira | Um par de malhas (superior e inferior) para os dois lados, deslocadas por `travel mod passo` | No giro parado a esteira ficava imóvel (o tanque "patinava") |
| Rodas (veículos sobre rodas) | Peça animada com o pivô no eixo, girando por `travel / r` | Sem esterço nem suspensão por roda |
| Rastro de esteira | Com o rumo da simulação | Desalinhado do casco desenhado na curva |
| Poeira | Nenhuma | — |

Hierarquia e pivôs: o grupo da unidade (posição) contém o `body` (rumo, depois arfagem e rolagem, ordem `YZX`),
com a torre, os canos e o casulo como filhos. O pivô do casco fica no chão, no centro do veículo, o certo para
inclinar sobre o plano das rodas. Corrigido: rodas de apoio, roda dentada e tensora viraram peças próprias com o
pivô no eixo; a esteira ganhou uma malha por lado.

## 2. Arquitetura

- `src/game/render/vehicleMotion.ts` faz só contas e não depende do three.js (testável):
  - `VEHICLE_PROFILES` traz um perfil por classe;
  - `vehicleClass(type, era)` diz a classe; a era 4 troca artilharia, lança-foguetes e antiaérea por versões sobre rodas;
  - `VehicleMotion.step()` avança a pose a cada quadro;
  - `vibration()` dá a vibração do motor e o ritmo da marcha.
- `UnitVisual` (`render/UnitVisuals.ts`) cria o `VehicleMotion` quando há classe e rodas, chama `step` antes de tudo
  que usa o rumo desenhado (`drawnFacing`) e aplica a pose:
  - altura do grupo;
  - arfagem e rolagem do `body`;
  - matrizes das rodas (suspensão e esterço);
  - deslocamento dos elos por lado.
- `GameRuntime.wireUnit` liga o chão (`vehicleGround`) e a poeira:
  - altura: a mesma `groundHeight` do terreno desenhado;
  - superfície: estrada, lama, grama ou seco (deserto, bioma árido, solo fértil);
  - poeira: `Effects.vehicleDust` no `smokeField`.
- Modelos (`render/models/unitModels.ts`):
  - `UnitMotion.wheels[].kind` vale `road` (roda de apoio), `drive` (motriz e tensora, presas ao casco) ou `tire` (rodas);
  - `UnitMotion.treads.links` tem uma entrada por lado.

### Como a pose é calculada

1. **Rumo com inércia:** uma mola crítica persegue o rumo da simulação, com giro máximo por classe (`yawRate`). O casco
   gira em arco, nunca no quadro. A posição não atrasa; só o rumo desenhado.
2. **Velocidade e aceleração** vêm do deslocamento ao longo do rumo desenhado, filtradas para que os pequenos trancos da
   interpolação entre snapshots não virem aceleração.
3. **Chão:** quatro amostras nas quinas dão a altura média e a inclinação do plano (rampa, lama, costa). Um relevo miúdo
   fixo no mundo (`bumpAt`) entra por superfície: liso na estrada, mais forte na lama e na grama.
4. **Chassi:** três molas de segunda ordem (arfagem, rolagem, altura) perseguem o plano do chão mais três respostas:
   - aceleração: a traseira afunda (`accelPitch`);
   - frenagem: a frente mergulha (`brakePitch`), invertido na ré;
   - curva: inclina para fora (`turnRoll`).
   Os limites ficam em `maxPitch` e `maxRoll`.
5. **Suspensão por roda:** cada roda segue o chão sob ela, menos o plano do casco, dentro do curso da mola (`travel`).
6. **Esteiras por lado:** o lado de dentro da curva anda menos; no giro parado, um lado anda para a frente e o outro para
   trás. Rodas de apoio, motriz e tensora giram pelo andado do seu lado.
7. **Esterço:** Ackermann aproximado (giro × entre-eixos ÷ velocidade). Esterçam só os eixos da frente (`steerAxles`),
   proporcionalmente à distância até o ponto de giro.
8. **Vibração:** o motor parado dá uma senoide pequena (`idle`). Em movimento, o ritmo vem dos elos passando (esteira)
   ou da banda do pneu (rodas). Fica presa ao movimento e some ao parar; não é sorteio.
9. **Poeira:** sai proporcional ao andado, atrás das rodas e esteiras de trás. Na lama vira um respingo escuro que cai;
   na estrada não sai nada; com o veículo parado, também não.

## 3. Perfis por classe

| Classe | Tração | Giro máx. | Caráter |
|---|---|---|---|
| `mbt` (carro de combate principal) | esteira | 1,1 rad/s | O mais pesado: molas duras e quase sem rolagem |
| `tank` | esteira | 1,3 | Pesado, um pouco mais vivo |
| `spg` (obuseiro de lagartas) | esteira | 0,9 | Torre alta atrás: a rolagem demora e assenta devagar |
| `spg_wheeled` (obuseiro 6×6, era 4) | rodas | 0,85 | Molas longas de caminhão, mergulho forte na frenagem |
| `mlrs` (lança-foguetes 6×6) | rodas | 0,95 | O que mais rola na curva (casulo alto) |
| `mlrs_heavy` (8×8, era 4) | rodas | 0,85 | Mais pesado e baixo, dois eixos de direção |
| `apc` | rodas | 1,9 | O mais leve: responde já e repica um pouco ao parar |
| `aa_tracked` (antiaérea de lagartas) | esteira | 1,5 | Médio e ágil |
| `aa_wheeled` (8×8, era 4) | rodas | 1,2 | Radar alto: rolagem contida |
| `ciws` (Phalanx móvel 8×8) | rodas | 0,9 | Plataforma rígida, quase não balança |

Os números completos estão em `VEHICLE_PROFILES`. O teste garante que nenhum perfil é cópia de outro e que o tipo de
tração do perfil bate com o modelo.

## 4. Validação

- **Testes** (`src/test/veiculos.test.ts`, 14 casos, todos os veículos em todas as eras em que o modelo muda):
  - estrutura:
    - rodas com o pivô no eixo;
    - esteira e rodas de apoio dos dois lados;
    - motriz e tensora animadas;
  - inércia do rumo: não vira no quadro e respeita o giro máximo;
  - esteiras opostas no giro parado;
  - arranque e frenagem: afunda a traseira e mergulha a frente; assenta em até 3,6 s e respeita o limite;
  - o pesado (MBT) atinge o pico depois do leve (blindado);
  - na curva: inclina para fora e esterça;
  - esteira não esterça;
  - rampa: arfagem do declive e altura a menos de 3 cm do chão;
  - lama: afunda e respinga;
  - com o veículo parado não sai poeira;
  - suspensão dentro do curso;
  - vibração parada abaixo de 0,003 rad;
  - salto de posição: assenta de novo.
- **Cena** (bancada temporária com o `UnitVisual` real e Chromium por software):
  - câmera de RTS e de perto;
  - reta, curva, giro parado, rampa e lama;
  - conferido: as rodas assentam e giram no lugar, as da frente esterçam sem cruzar o casco, e o tanque sobe a rampa inclinado e apoiado.
  - Não foi visto numa partida de verdade nem numa máquina com placa de vídeo.
- **Custo** (Node, 300 veículos, 600 quadros; varia ±30% entre rodadas):

  | Situação | Antes | Depois |
  |---|---|---|
  | Andando | ~1,8 µs por veículo | ~4–6 µs por veículo (~1,3–1,9 ms por quadro para os 300) |
  | Parados | ~1,1 µs | ~1,1–1,6 µs |

  - Os veículos parados reaproveitam o chão já amostrado e não refazem as matrizes das rodas.
  - Os veículos longe da câmera seguem animados a cada 2 quadros (KAICS).

## 5. Limites e o que ficou de fora

- O relevo miúdo (`bumpAt`) é calculado e não está desenhado no terreno: a malha do chão só tem um ruído de ±2,5 cm.
  Por isso a amplitude ficou na mesma ordem (2–3 cm).
- O contorno lateral da esteira continua no casco. A roda de apoio sobe no máximo 1,8–2,2 cm nas esteiras, então a
  esteira não "abraça" a roda.
- A infantaria continua em `y = 0` (fora do escopo; na lama ela segue rente ao nível do chão seco).
- Nada de operação de armas: a torre, o casulo e o Phalanx giram e atiram como antes.


## Motorista: vira primeiro, depois anda (14/12, 1.8.24)

Relato com vídeo: ao mandar o veículo para o lado, ele "era puxado". A simulação muda a posição na hora para a nova
direção, e o rumo desenhado (com inércia) vinha atrás, então o casco deslizava de lado.

Agora a posição desenhada também é do `VehicleMotion` (`pose.x`, `pose.z`, método `drive`):
- O veículo segue a posição da simulação andando só para a frente (ou em ré curta, quando o destino está logo atrás,
  `REVERSE_DIST`). A esteira gira no lugar até apontar (velocidade × cos³ do erro de rumo); a roda precisa rolar para
  virar (raio mínimo `TURN_RADIUS`, mais um giro lento de manobra `WHEEL_CREEP_TURN`). Giro até `yawRate × PIVOT_GAIN`.
- Velocidade até 1,25× a de cruzeiro da tropa (lembrada por uns segundos, para alcançar depois que a simulação para),
  com aceleração e frenagem limitadas. Perto do destino ("chegou", com histerese) encosta na posição real e assume o
  rumo da simulação (mira, desdobramento).
- Folga máxima `MAX_LAG + velocidade × LAG_PER_SPEED`, mais `TURN_LAG` enquanto ainda vira para o destino; a folga
  ganha na manobra só encolhe conforme o veículo alcança. Passou do limite, o resto vem de lado (raro). Salto maior
  que 5 unidades reposiciona.
- `UnitVisual.drawnXY` é onde o veículo está desenhado: alvo dos tiros, clique e seleção em caixa usam esse ponto.
  Regras, alcance e posição da simulação não mudam (só visual).

Medido (`5 u/s`, ordem a 90° e 180°): deslize de lado 1–9% do andado (antes, quase tudo no começo da manobra),
chegada cerca de 1 s depois da simulação. Teste "ordem para o lado" em `src/test/veiculos.test.ts`.

## Obediência e giro parado (16/12, 1.8.35)
Feedback em vídeo: o Lança-Foguetes com um soldado inimigo colado girava e corria sem parar, mesmo depois de "Parar".

- **Regra (simulação):** o recuo do alcance mínimo é um caminho só por alvo (`Simulation.backOff(..., once)`, `Unit.fled`):
  quem persegue não transforma o recuo numa fuga sem fim. Depois do recuo, parado ele fica; avançando atacando ele segue
  a marcha; com ordem de atacar, a ordem termina. "Parar" (`Unit.hold`) não recua até a próxima ordem. Teste
  "recua uma vez de quem persegue" em `shared/test/military.test.ts`.
- **Desenho:** parado, o motorista só manobra quando a simulação se afasta mais de `NUDGE_OUT` (0,9); empurrões curtos dos
  vizinhos são ajeitados no lugar (`NUDGE_*` em `vehicleMotion.ts`). Teste "parado atirando e empurrado pelos vizinhos".
