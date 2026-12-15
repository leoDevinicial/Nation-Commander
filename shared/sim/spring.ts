/**
 * Fonte Central (17/12, 2.1.0; `docs/FONTE_CENTRAL.md`): estação de tratamento e bombeamento de água que já vem no centro
 * exato do mapa Deserto. Ninguém constrói nem demole; ela é disputada. Quem a controla recebe comida todo dia (o recurso
 * escasso do Deserto). Não vale vitória.
 *
 * Regras:
 * - **posse por presença**: tropas de combate em terra a até `captureCells` células do bloco. Um só lado (nação com
 *   os aliados e o time dela) presente e diferente do dono toma a posse em `captureSeconds`; dois lados presentes =
 *   contestada (a captura para e a fonte não rende). O dono presente segura a posse. A posse é de uma nação só (a que
 *   tiver mais tropas no lado que tomou).
 * - **fora de qualquer território**: o bloco e a faixa de captura nunca entram na fronteira de ninguém (senão a
 *   primeira nação a chegar perto trancaria o acesso das outras).
 * - **comida**: `foodPerSecond` para o dono, só com a posse firme (sem contestação) e fora da manutenção; vai para
 *   o estoque como a colheita (respeita os silos).
 * - **energia própria**: a subestação do complexo; não depende da rede de ninguém.
 * - **manutenção**: tropas nunca a danificam. Só por ordem direta: míssil (ou ogiva) caindo no bloco e sabotagem de
 *   espião. Entra em manutenção (sem comida) por `maintSeconds` (`nuclearSeconds` com ogiva); cidadãos do dono a até
 *   `repairCells` células aceleram (como o reparo dos prédios). Depois de voltar, `guardSeconds` de proteção contra
 *   novo ataque. Sempre volta: nada a destrói.
 *
 * Determinístico; o salvamento guarda o estado (`SpringSave`). Só existe nos mapas que trazem `MapData.spring`.
 */
import { TICK_RATE, UNITS } from './config.ts';
import type { Cell, MapData, SimEvent, Slot, Unit, Vec2 } from './types.ts';

export const SPRING = {
  /** Lado do bloco em células (par: o centro do bloco cai no centro exato do mapa, que tem lado par). */
  size: 8,
  /** Raio da área limpa em volta do centro (células): planície sem rocha, mata, água nem jazida. */
  clearCells: 13,
  /** Alcance da captura além do círculo do bloco (células; o círculo tem raio de meio lado, a partir do centro). */
  captureCells: 4,
  /** Tempo para tomar a posse com um só lado presente (segundos). */
  captureSeconds: 30,
  /** Comida por segundo para o dono (uma fazenda cheia em solo fértil rende ~4,2/s; no Deserto, bem menos). */
  foodPerSecond: 2.4,
  /** Manutenção depois de um míssil ou sabotagem (segundos, sem cidadãos ajudando). */
  maintSeconds: 180,
  /** Manutenção depois de uma ogiva nuclear (segundos). */
  nuclearSeconds: 420,
  /** Cada cidadão do dono perto (até `repairers`) soma esta fração à velocidade da manutenção (4 → 3×). */
  repairPerCitizen: 0.5,
  repairers: 4,
  /** Distância dos cidadãos que ajudam, além do círculo do bloco (células). */
  repairCells: 3,
  /** Distância além do círculo do bloco em que um míssil ainda o atinge (células). */
  strikeCells: 2,
  /** Proteção contra novo ataque depois de voltar da manutenção (segundos). */
  guardSeconds: 60,
} as const;

/** Onde fica o bloco: célula do canto (mín x, mín y) e o lado. */
export interface SpringSite {
  cx: number;
  cy: number;
  size: number;
}

/** Bloco no centro exato de um mapa quadrado de lado `size` (par). */
export function springSite(mapSize: number): SpringSite {
  const s = SPRING.size;
  const c = (mapSize - s) / 2;
  return { cx: Math.floor(c), cy: Math.floor(c), size: s };
}

/** Centro do bloco em coordenadas de célula (fracionárias). */
export function springCenter(site: SpringSite): { x: number; y: number } {
  return { x: site.cx + site.size / 2, y: site.cy + site.size / 2 };
}

/** A célula pertence ao bloco. */
export function inSpring(site: SpringSite, cx: number, cy: number): boolean {
  return cx >= site.cx && cy >= site.cy && cx < site.cx + site.size && cy < site.cy + site.size;
}

/**
 * Distância (células) de um ponto (coordenadas de célula fracionárias) ao círculo do bloco (raio = meio lado, a partir
 * do centro); 0 ou negativo dentro. É a medida da captura, da ajuda dos cidadãos e da faixa neutra: um círculo, para
 * que nenhum lado chegue mais perto pela face do quadrado do que outro pela quina (3, 5 e 6 nações).
 */
export function springGap(site: SpringSite, x: number, y: number): number {
  const c = springCenter(site);
  return Math.hypot(x - c.x, y - c.y) - site.size / 2;
}

/** Células que nunca entram na fronteira de ninguém (bloco + faixa de captura + 1 de folga). */
export function springNeutralCells(site: SpringSite, width: number, height: number): number[] {
  const out: number[] = [];
  const r = SPRING.captureCells + 1;
  for (let y = Math.max(0, site.cy - r - 2); y <= Math.min(height - 1, site.cy + site.size + r + 1); y++)
    for (let x = Math.max(0, site.cx - r - 2); x <= Math.min(width - 1, site.cx + site.size + r + 1); x++)
      if (springGap(site, x + 0.5, y + 0.5) <= r) out.push(y * width + x);
  return out;
}

/** Células do bloco (ocupadas na grade). */
export function springCells(site: SpringSite): Cell[] {
  const out: Cell[] = [];
  for (let y = site.cy; y < site.cy + site.size; y++) for (let x = site.cx; x < site.cx + site.size; x++) out.push({ cx: x, cy: y });
  return out;
}

// ------------------------------------------------------------------ regra

/** Id especial das células do bloco na grade (como os lotes do zoneamento): intransponíveis e sem obra em cima. */
export const SPRING_OCCUPANT = -9;

/** Por que a fonte entrou em manutenção. */
export type SpringCause = 'missile' | 'nuclear' | 'sabotage';

/**
 * Situação da posse (a cada segundo):
 * - `idle`: ninguém disputando (com dono, rende; sem dono, espera);
 * - `held`: o lado do dono está presente e ninguém em guerra com ele (rende);
 * - `capturing`: um lado sem o dono avança a captura (não rende);
 * - `contested`: lados em guerra presentes ao mesmo tempo (a captura para e não rende).
 */
export type SpringState = 'idle' | 'held' | 'capturing' | 'contested';

export interface SpringSave {
  owner: Slot | -1;
  state: SpringState;
  /** Quem avança a captura (-1 = ninguém) e quanto já avançou (ticks). */
  claimant: Slot | -1;
  progress: number;
  /** Manutenção: trabalho restante e total (ticks de velocidade 1), e a causa. */
  maint: number;
  maintTotal: number;
  cause?: SpringCause;
  /** Proteção contra novo ataque até este tick. */
  guardUntil: number;
  /** Cidadãos pedidos pelo dono para a manutenção e os que estão nela (`Simulation.staff`). */
  crewTarget: number;
  crew: number;
  /** Comida fracionária ainda não entregue. */
  acc: number;
  /** Comida entregue ao dono atual desde que tomou (painel). */
  delivered?: number;
}

/** O que a fonte precisa da simulação. */
export interface SpringHost {
  readonly tick: number;
  readonly map: MapData;
  readonly units: readonly Unit[];
  readonly players: readonly { defeated: boolean }[];
  hostile(a: Slot, b: Slot): boolean;
  allied(a: Slot, b: Slot): boolean;
  sameTeam(a: Slot, b: Slot): boolean;
  /** Põe comida no estoque do jogador (respeita os silos); devolve o quanto entrou. */
  springFood(slot: Slot, amount: number): number;
  /** Redistribui os cidadãos do jogador (a equipe da manutenção sai dos empregos, como no reparo). */
  staff(slot: Slot): void;
  emitTrade(e: SimEvent): void;
}

/** Tropa que conta na posse: de terra, viva e à vista (o espião não toma nada: ele se revelaria). */
export function springCounts(u: Unit): boolean {
  const d = UNITS[u.type];
  return u.hp > 0 && !d.naval && !d.stealth;
}

export class SpringSystem {
  readonly site: SpringSite | null;
  owner: Slot | -1 = -1;
  state: SpringState = 'idle';
  claimant: Slot | -1 = -1;
  progress = 0;
  maint = 0;
  maintTotal = 0;
  cause: SpringCause | undefined;
  guardUntil = 0;
  crewTarget = 0;
  crew = 0;
  private acc = 0;
  /** Comida entregue ao dono atual desde que tomou. */
  delivered = 0;
  /** Células neutras (bloco + faixa de captura), calculadas uma vez. */
  readonly neutral: readonly number[];

  constructor(private readonly host: SpringHost) {
    this.site = host.map.spring ?? null;
    this.neutral = this.site ? springNeutralCells(this.site, host.map.width, host.map.height) : [];
  }

  get active(): boolean {
    return this.site !== null;
  }

  /** Centro do bloco em coordenadas de mundo. */
  center(): Vec2 | null {
    if (!this.site) return null;
    const c = springCenter(this.site);
    const cs = this.host.map.cellSize;
    return { x: c.x * cs, y: c.y * cs };
  }

  /** Ponto (mundo) a até `cells` células além do círculo do bloco. */
  near(p: Vec2, cells: number): boolean {
    if (!this.site) return false;
    const cs = this.host.map.cellSize;
    return springGap(this.site, p.x / cs, p.y / cs) <= cells;
  }

  /** Ponto (mundo) a `cells` células além do círculo do bloco, do lado de `from` (aonde mandar uma tropa). */
  approach(from: Vec2, cells: number): Vec2 {
    const c = this.center()!;
    const cs = this.host.map.cellSize;
    const d = Math.hypot(from.x - c.x, from.y - c.y) || 1;
    const r = (this.site!.size / 2 + cells) * cs;
    return { x: c.x + ((from.x - c.x) / d) * r, y: c.y + ((from.y - c.y) / d) * r };
  }

  /**
   * Um míssil (ou ogiva) caindo em `p` atinge o bloco: a até `strikeCells` além do círculo. Medida fixa, igual para
   * todo míssil, para a mira (`prepareBlocker`) e o impacto concordarem.
   */
  hitBy(p: Vec2): boolean {
    if (!this.site) return false;
    const cs = this.host.map.cellSize;
    return springGap(this.site, p.x / cs, p.y / cs) <= SPRING.strikeCells;
  }

  /** Mesmo lado: a própria nação, aliados e o time. */
  friendly(a: Slot, b: Slot): boolean {
    return a === b || this.host.allied(a, b) || this.host.sameTeam(a, b);
  }

  /** A fonte rende agora (dono, sem manutenção, sem disputa). */
  get producing(): boolean {
    return this.owner >= 0 && this.maint <= 0 && (this.state === 'idle' || this.state === 'held') && this.progress === 0;
  }

  /** Velocidade da manutenção (1 sem equipe; 3 com quatro cidadãos). */
  get maintRate(): number {
    return 1 + SPRING.repairPerCitizen * Math.min(SPRING.repairers, this.crew);
  }

  /** Equipe que o jogador manda à manutenção (só o dono, só durante ela). Devolve o motivo da recusa. */
  setCrew(slot: Slot, count: number): string | null {
    if (!this.site) return 'Não há Fonte Central neste mapa';
    if (this.owner !== slot) return 'A Fonte Central não é sua';
    if (count > 0 && this.maint <= 0) return 'A Fonte Central não está em manutenção';
    this.crewTarget = Math.max(0, Math.min(SPRING.repairers, Math.floor(count)));
    this.host.staff(slot);
    if (this.crewTarget > 0 && this.crew === 0) return 'Nenhum cidadão disponível para a manutenção';
    return null;
  }

  /** Cidadãos que a equipe quer do jogador agora (chamado por `Simulation.staff`). */
  crewWanted(slot: Slot): number {
    return this.owner === slot && this.maint > 0 ? this.crewTarget : 0;
  }

  /**
   * Ataque por ordem direta (míssil, ogiva ou espião). Só vale contra uma fonte com dono, por quem está em guerra com
   * ele e fora da proteção; ogiva durante a manutenção a estende até a duração nuclear. Devolve se pegou.
   */
  strike(by: Slot, cause: SpringCause): boolean {
    if (!this.site || this.owner < 0 || this.friendly(by, this.owner) || !this.host.hostile(by, this.owner)) return false;
    const work = (cause === 'nuclear' ? SPRING.nuclearSeconds : SPRING.maintSeconds) * TICK_RATE;
    if (this.maint > 0) {
      if (work <= this.maint) return false;
      this.maint = work;
      this.maintTotal = work;
    } else {
      if (this.host.tick < this.guardUntil) return false;
      this.maint = work;
      this.maintTotal = work;
    }
    this.cause = cause;
    this.emit('maintenance', { cause, ...(cause === 'sabotage' ? {} : { by }) });
    return true;
  }

  /** Um segundo de jogo: posse, manutenção e comida (`Simulation.step` chama a cada `TICK_RATE` ticks). */
  stepSecond(): void {
    if (!this.site) return;
    const h = this.host;
    // dono derrotado: a fonte volta a ficar sem dono
    if (this.owner >= 0 && h.players[this.owner]?.defeated) this.setOwner(-1);
    this.updatePossession();
    if (this.maint > 0) {
      this.maint -= TICK_RATE * this.maintRate;
      if (this.maint <= 0) {
        this.maint = 0;
        this.maintTotal = 0;
        this.cause = undefined;
        this.guardUntil = h.tick + SPRING.guardSeconds * TICK_RATE;
        this.crewTarget = 0;
        if (this.owner >= 0) h.staff(this.owner);
        this.emit('restored', {});
      }
    }
    if (this.producing) {
      this.acc += SPRING.foodPerSecond;
      const n = Math.floor(this.acc);
      if (n > 0) {
        this.acc -= n;
        this.delivered += h.springFood(this.owner as Slot, n);
      }
    }
  }

  private updatePossession(): void {
    const h = this.host;
    // nações presentes na faixa, na ordem em que aparecem (determinística), com o número de tropas
    const present = new Map<Slot, number>();
    const cs = h.map.cellSize;
    const site = this.site!;
    for (const u of h.units) {
      if (!springCounts(u) || h.players[u.owner]?.defeated) continue;
      if (springGap(site, u.pos.x / cs, u.pos.y / cs) > SPRING.captureCells) continue;
      present.set(u.owner, (present.get(u.owner) ?? 0) + 1);
    }
    const nations = [...present.keys()];
    const before = this.state;
    const o = this.owner;
    const holder = o >= 0 && nations.some((s) => this.friendly(s, o));
    if (holder) {
      // o lado do dono segura; só quem está em guerra com ele disputa
      const contested = nations.some((s) => !this.friendly(s, o) && h.hostile(s, o));
      this.state = contested ? 'contested' : 'held';
      if (!contested) {
        this.progress = 0;
        this.claimant = -1;
      }
    } else if (!nations.length) {
      // ninguém: a captura que tinha começado se desfaz no mesmo ritmo
      this.progress = Math.max(0, this.progress - TICK_RATE);
      if (this.progress === 0) this.claimant = -1;
      this.state = this.progress > 0 ? 'capturing' : 'idle';
    } else if (nations.some((a, i) => nations.some((b, j) => j > i && h.hostile(a, b)))) {
      this.state = 'contested';
    } else {
      // um só lado (ou nações em paz): avança quem tem mais tropas; troca de lado zera o progresso
      let best = nations[0]!;
      for (const s of nations) if (present.get(s)! > present.get(best)!) best = s;
      if (this.claimant < 0 || !this.friendly(best, this.claimant)) this.progress = 0;
      this.claimant = best;
      this.progress += TICK_RATE;
      this.state = 'capturing';
      if (this.progress >= SPRING.captureSeconds * TICK_RATE) {
        const prev = this.owner;
        this.setOwner(best);
        this.state = 'held';
        this.emit('captured', prev >= 0 ? { prev } : {});
      }
    }
    // aviso ao dono quando a fonte começa a ser tomada ou disputada (só a ele, e sem dizer por quem)
    if (o >= 0 && o === this.owner && (this.state === 'capturing' || this.state === 'contested') && before !== 'capturing' && before !== 'contested')
      this.emit('threatened', {});
  }

  private setOwner(slot: Slot | -1): void {
    const prev = this.owner;
    this.owner = slot;
    this.progress = 0;
    this.claimant = -1;
    this.acc = 0;
    this.delivered = 0;
    this.crewTarget = 0;
    if (prev >= 0) this.host.staff(prev);
    this.crew = 0;
  }

  private emit(phase: SpringPhase, extra: { prev?: Slot; by?: Slot; cause?: SpringCause }): void {
    const c = this.center()!;
    this.host.emitTrade({ type: 'spring', tick: this.host.tick, phase, owner: this.owner, ...extra, pos: c });
  }

  toSave(): SpringSave {
    return {
      owner: this.owner,
      state: this.state,
      claimant: this.claimant,
      progress: this.progress,
      maint: this.maint,
      maintTotal: this.maintTotal,
      ...(this.cause ? { cause: this.cause } : {}),
      guardUntil: this.guardUntil,
      crewTarget: this.crewTarget,
      crew: this.crew,
      acc: this.acc,
      ...(this.delivered ? { delivered: this.delivered } : {}),
    };
  }

  load(s: SpringSave | undefined): void {
    if (!s || !this.site) return;
    this.owner = s.owner;
    this.state = s.state;
    this.claimant = s.claimant;
    this.progress = s.progress;
    this.maint = s.maint;
    this.maintTotal = s.maintTotal;
    this.cause = s.cause;
    this.guardUntil = s.guardUntil;
    this.crewTarget = s.crewTarget;
    this.crew = s.crew;
    this.acc = s.acc;
    this.delivered = s.delivered ?? 0;
  }
}

export type SpringPhase = 'captured' | 'threatened' | 'maintenance' | 'restored';
