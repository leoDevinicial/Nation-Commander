/**
 * Abertura jogável (29/12, `docs/ABERTURA_JOGAVEL.md`): conduz a cena e os três primeiros comandos de quem nunca jogou, dentro da
 * Batalha Rápida. Cada passo tem um prazo e anda sozinho: ninguém fica preso. Só usa as portas normais do diretor.
 */
import { TICK_RATE } from '../../shared/sim/config.ts';
import type { EntityId, Unit, Vec2 } from '../../shared/sim/types.ts';
import type { TutorialFact } from '../../shared/tutorial/script.ts';
import { OPENING as O, OPENING_STEPS, OPENING_TEXT, type OpeningStep, type OpeningView } from '../../shared/skirmish/opening.ts';
import { SKIRMISH as S } from '../../shared/skirmish/script.ts';
import type { SkirmishDirector } from './Director.ts';

export class Opening {
  step: OpeningStep = 'scene';
  /** Escolheu continuar: a batalha segue da segunda onda. */
  over = false;
  private since = 0;
  private patrol: EntityId[] = [];
  private group: EntityId[] = [];
  private pressed = false;
  /** A cena já aparece na tela do jogador. */
  private rolling = false;
  /** Infantarias que já existiam ao pedir reforços, e as que chegaram depois. */
  private before = new Set<EntityId>();
  private fresh = new Set<EntityId>();

  constructor(private readonly d: SkirmishDirector) {}

  setup(): void {
    const { d } = this;
    this.patrol = d.deploy(d.enemy, O.patrol.force, d.toward(O.patrol.from));
    this.reveal(d.toward((O.patrol.from + O.patrol.to) / 2), 24);
  }

  /** Pedidos da tela, já conferidos pela sala: a cena acabou, o mapa andou até o anel, continuar a batalha. */
  input(msg: { fact?: TutorialFact; skip?: 'step' | 'chapter' }): void {
    if (this.step === 'scene' && msg.fact === 'scene_on') this.roll();
    else if (this.step === 'scene' && msg.skip === 'step') this.go('order');
    else if (this.step === 'look' && msg.fact === 'camera_moved') this.go('reinforce');
    else if (this.step === 'choice' && msg.skip === 'step') this.over = true;
  }

  tick(): void {
    const { d } = this;
    const s = this.seconds();
    const patrol = d.alive(this.patrol);
    const group = d.alive(this.group);
    switch (this.step) {
      case 'scene':
        this.reveal(d.toward((O.patrol.from + O.patrol.to) / 2), 24);
        if (s >= (this.rolling ? O.sceneMax : O.loadMax)) this.go('order');
        return;
      case 'order':
        if (!patrol.length) return this.go('look');
        this.reveal(d.center(patrol), 10);
        if (s >= O.patrolAdvance) d.press(patrol);
        return;
      case 'look':
        this.reveal(this.flank(), 14);
        if (s >= O.lookMax) this.go('reinforce');
        return;
      case 'reinforce': {
        if (group.length) this.reveal(d.center(group), 10);
        for (const u of d.sim.units) if (u.owner === d.human && u.type === 'infantry' && !this.before.has(u.id)) this.fresh.add(u.id);
        if (this.called() >= O.reinforce) this.go('stand');
        else if (s >= O.reinforceMax) {
          d.arrive({ infantry: O.reinforce });
          this.go('stand');
        }
        return;
      }
      case 'stand':
        if (!group.length || s >= S.waveMax) return this.go('choice');
        this.reveal(d.center(group), 10);
        d.press(group, !this.pressed);
        this.pressed = true;
        return;
      case 'choice':
        return;
    }
  }

  marks(): Vec2[] {
    const { d } = this;
    const at = (us: Unit[]) => (us.length ? [d.center(us)] : []);
    switch (this.step) {
      case 'order':
        return at(d.alive(this.patrol));
      case 'look':
        return [this.flank()];
      case 'reinforce':
        return d.sim.buildings.filter((b) => b.owner === d.human && b.type === 'barracks').slice(0, 1).map((b) => ({ ...b.pos }));
      case 'stand':
        return at(d.alive(this.group));
      default:
        return [];
    }
  }

  text(): { title: string; text: string } {
    return OPENING_TEXT[this.step];
  }

  view(): OpeningView {
    const { d } = this;
    const at = (p: Vec2) => ({ x: Math.round(p.x), y: Math.round(p.y) });
    return {
      step: this.step,
      stuck: this.seconds() >= O.stuckAfter,
      progress: this.step === 'reinforce' ? { have: Math.min(O.reinforce, this.called()), need: O.reinforce } : null,
      scene: this.step === 'scene' ? { home: at(d.toward(0)), army: at(d.toward(11)), enemy: at(d.toward(O.patrol.from)), halt: at(d.toward(O.patrol.to)) } : null,
    };
  }

  /** Ainda há tropa da abertura viva (a onda passou do prazo): segue com a batalha. */
  leftovers(): EntityId[] {
    return this.d.alive([...this.patrol, ...this.group]).map((u) => u.id);
  }

  private roll(): void {
    if (this.rolling) return;
    this.rolling = true;
    this.since = this.d.sim.tick;
    const to = this.d.toward(O.patrol.to);
    this.d.sim.applyCommand(this.d.enemy, { type: 'move', unitIds: this.patrol, x: to.x, y: to.y });
  }

  private go(step: OpeningStep): void {
    const { d } = this;
    if (OPENING_STEPS.indexOf(step) <= OPENING_STEPS.indexOf(this.step)) return;
    if (step === 'order') this.roll();
    this.step = step;
    this.since = d.sim.tick;
    if (step === 'look') this.group = d.deploy(d.enemy, S.waves[0]!.force, this.flank());
    if (step === 'reinforce') this.before = new Set(d.sim.units.filter((u) => u.owner === d.human).map((u) => u.id));
  }

  private seconds(): number {
    return (this.d.sim.tick - this.since) / TICK_RATE;
  }

  private called(): number {
    const { d } = this;
    const queued = d.sim.buildings.reduce((n, b) => n + (b.owner === d.human ? b.queue.filter((q) => q.unitType === 'infantry').length : 0), 0);
    return this.fresh.size + queued;
  }

  private flank(): Vec2 {
    return this.d.toward(O.flank.ahead, O.flank.side);
  }

  /** O que a abertura mostra fica à vista enquanto importa (renovado a cada conta do diretor). */
  private reveal(pos: Vec2, radius: number): void {
    this.d.sim.air.reveals.push({ owner: this.d.human, pos, radius, untilTick: this.d.sim.tick + TICK_RATE });
  }
}
