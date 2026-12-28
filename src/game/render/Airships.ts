import * as THREE from 'three';
import type { AirView } from '../../../shared/sim/snapshot.ts';
import { factionColor } from './palette.ts';
import type { Effects } from './Effects.ts';
import { aircraftBodyMaterial, aircraftGlassMaterial, airshipMaterial } from './materials.ts';
import { AIRSHIP, airshipModel, airshipRadius } from './models/epochAirship.ts';
import { HANGAR_MOORS, SHED } from './models/epochAirshipHangar.ts';
import type { ModelLayers } from './models/kit.ts';
import { spring } from './squadGait.ts';
import { softShadowTexture } from './textures.ts';

/**
 * Zepelins no mapa (23/12, `docs/VEICULOS_EPOCA.md`, seção 11). Não voam como avião: saem do Hangar de Zepelins
 * (projeto, `models/epochAirshipHangar.ts`), viram devagar com o leme e dão voltas largas sobre o alvo. O primeiro mora
 * dentro do galpão: sai pela boca antes de subir e, na volta, desce na frente dela e entra de ré, puxado pela guarnição de
 * terra. O segundo fica no mastro ao lado. O mesmo desenho serve o voo e a espera (`moor`). Só visual: a posição vem do
 * servidor.
 *
 * - **Tamanho:** grandão, mas fica acima dos aviões e translúcido quando tapa o que o jogador comanda (`setFocus`).
 * - **Sombra:** mancha comprida no chão, que avisa que ele está chegando.
 * - **Avarias:** cada ponto de casco perdido é um rombo que solta fumaça.
 * - **Queda:** o fogo corre pelo tecido, a cauda cede, sobra o esqueleto, que bate no chão e fica fumegando.
 */
type Flight = AirView['flights'][number];
type Craft = AirView['aircraft'][number];

/** Altura do voo (os aviões cruzam a 10). */
export const AIRSHIP_ALT = 15.5;
/**
 * Tamanho no céu (28/12): duas vezes e meia o que cabe no galpão. Ele sai do hangar na medida da porta e cresce enquanto sobe, como o
 * Handley Page na corrida (`HANDLEY_PAD`); na volta, encolhe na descida. Só o desenho: alcance, vida e mira são do servidor.
 */
export const AIRSHIP_BIG = 2.5;
export const airshipSize = (alt: number): number => 1 + (AIRSHIP_BIG - 1) * smooth(4, AIRSHIP_ALT - 1.5, alt);
/** Rumo na amarração: proa para a boca do hangar (+z). */
const MOOR_HEADING = Math.PI / 2;
/** Quanto o centro do dirigível anda da amarração de dentro até a cauda passar da boca. */
const OUT = SHED.mouth - HANGAR_MOORS[0]!.z + AIRSHIP.length / 2 + 0.6;
/** Altura no corredor do hangar, pela distância já percorrida: sobe só o que o teto deixa. */
const laneAlt = (s: number): number => HANGAR_MOORS[0]!.alt + 1.25 * smooth(0.8, 5.5, s);
/** Curva máxima (rad/s): meia-volta em uns 8 s. */
const TURN = 0.4;
/** Volta sobre o alvo: raio e velocidade. */
const ORBIT_R = 6.4;
const ORBIT_V = 2.4;
/** Queda: segundos até o chão e quanto o esqueleto fica nele. */
const FALL_LIFE = 12.5;

interface Ship {
  owner: number;
  group: THREE.Group;
  /** pele e peças que somem no incêndio */
  skin: THREE.Group;
  frame: THREE.Mesh;
  mats: THREE.MeshStandardMaterial[];
  glass: THREE.MeshStandardMaterial;
  burn: { value: THREE.Vector2 };
  props: { node: THREE.Object3D; disc: THREE.Mesh }[];
  rudder: THREE.Object3D;
  elevator: THREE.Object3D;
  shadow: THREE.Mesh;
  ropes: THREE.Mesh[];
  pos: THREE.Vector3;
  heading: number;
  /** Tamanho desenhado agora (`airshipSize`); na queda fica o do golpe final. */
  size: number;
  turn: number;
  v: number;
  climb: number;
  pitch: { x: number; v: number };
  opacity: number;
  seed: number;
  t: number;
  /** voo atual (nulo = amarrado ou sumindo) */
  snap: Flight | null;
  at: { x: number; y: number; t: number };
  orbit: number;
  moor: { craft: number; base: number; slot: number } | null;
  /** dentro do corredor do hangar (saindo ou entrando de ré): a amarração em coordenadas do mapa; nulo = céu livre */
  lane: { x: number; z: number } | null;
  /** 1 = seguro pela guarnição no corredor do hangar: quase não balança nem empina, para não raspar no teto; 0 = livre */
  held: number;
  /** altura da amarração de onde saiu */
  low: number;
  /** segundos sem voo nem amarração (saiu da vista ou acabou de chegar) */
  loose: number;
  hull: number;
  smoke: number;
  /** motores: 0 (amarrado) a 1 (em voo) */
  throttle: number;
  /** queda: segundos desde o golpe final (−1 = voando) e se já bateu */
  fall: number;
  vy: number;
  grounded: number;
}

const angDiff = (a: number, b: number): number => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const smooth = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const tmp = new THREE.Vector3();

let discGeo: THREE.BufferGeometry | null = null;
let discMat: THREE.Material | null = null;
let shadowGeo: THREE.BufferGeometry | null = null;
let ropeGeo: THREE.BufferGeometry | null = null;
let ropeMat: THREE.Material | null = null;

export class Airships {
  readonly group = new THREE.Group();
  private readonly ships: Ship[] = [];
  private focus: { cam: THREE.Vector3; pts: { x: number; z: number }[] } | null = null;

  constructor(
    private readonly effects: Effects,
    private readonly mySlot: number,
    private readonly posOf: (id: number) => { x: number; y: number } | null,
    private readonly ground: (x: number, z: number) => number,
  ) {}

  get count(): number {
    return this.ships.length;
  }

  /** O que o jogador comanda agora (seleção e cursor): o zepelim que tapa um desses pontos fica translúcido. */
  setFocus(cam: THREE.Vector3, pts: { x: number; z: number }[]): void {
    this.focus = { cam, pts };
  }

  of(missionId: number): THREE.Group | null {
    return this.ships.find((s) => s.snap?.id === missionId)?.group ?? null;
  }

  position(missionId: number): { x: number; y: number } | null {
    const g = this.of(missionId);
    return g ? { x: g.position.x, y: g.position.z } : null;
  }

  /** `flights`: só os de zepelim; `list`: todas as aeronaves próprias; `T`: relógio estimado do servidor (s). */
  update(flights: Flight[], list: Craft[], T: number): void {
    for (const f of flights) {
      let s = this.ships.find((q) => q.snap?.id === f.id);
      if (!s) {
        const near = f.bx !== undefined && f.by !== undefined && f.state === 'outbound' && Math.hypot(f.x - f.bx, f.y - f.by) < 6;
        // estava amarrado nesta base: o mesmo dirigível solta os cabos e parte
        if (near && f.owner === this.mySlot) s = this.ships.find((q) => q.moor && q.fall < 0 && this.close(q.moor.base, f.bx!, f.by!) && list.find((a) => a.id === q.moor!.craft)?.state !== 'ready' && list.find((a) => a.id === q.moor!.craft)?.state !== 'maintenance');
        // voltou à vista antes de sumir de todo
        s ??= this.ships.find((q) => !q.snap && !q.moor && q.fall < 0 && q.owner === f.owner && Math.hypot(q.pos.x - f.x, q.pos.z - f.y) < 8);
        if (!s) {
          s = this.build(f.owner);
          s.heading = near ? MOOR_HEADING : f.heading;
          if (near) this.berth(s, f.bx!, f.by!, 0);
          else s.pos.set(f.x, AIRSHIP_ALT, f.y);
          s.v = near ? 0 : Math.hypot(f.vx ?? 0, f.vy ?? 0);
        }
        s.moor = null;
        s.orbit = Math.random() * 6.28;
      }
      if (f.state === 'over' && s.snap?.state !== 'over') s.orbit = Math.atan2(s.pos.z - f.y, s.pos.x - f.x);
      s.snap = f;
      s.at = { x: f.x, y: f.y, t: T };
      s.loose = 0;
      s.hull = f.hull ?? 1;
    }
    for (const s of this.ships) if (s.snap && !flights.some((f) => f.id === s.snap!.id)) s.snap = null;

    // amarrados: os próprios, prontos ou em manutenção (como os aviões do pátio)
    const kept = new Set<number>();
    for (const a of list) {
      if (a.type !== 'zeppelin' || a.state === 'building' || a.state === 'mission') continue;
      const at = this.posOf(a.baseId);
      if (!at) continue;
      kept.add(a.id);
      let s = this.ships.find((q) => q.moor?.craft === a.id);
      // a vaga é de cada dirigível: quando o do galpão sai, o do mastro não atravessa a parede para o lugar dele
      const slot = s?.moor?.slot ?? (this.ships.some((q) => q.moor?.base === a.baseId && q.moor.slot === 0 && list.some((c) => c.id === q.moor!.craft && c.state !== 'building' && c.state !== 'mission')) ? 1 : 0);
      if (!s) {
        // o que acabou de voltar assume a amarração, mesmo que o desenho ainda esteja a caminho; sem ele, já nasce amarrado
        s = this.ships.find((q) => !q.snap && !q.moor && q.fall < 0 && q.owner === this.mySlot && Math.hypot(q.pos.x - at.x, q.pos.z - at.y) < 60);
        if (!s) {
          s = this.build(this.mySlot);
          s.heading = MOOR_HEADING;
          this.berth(s, at.x, at.y, slot);
        }
      }
      s.moor = { craft: a.id, base: a.baseId, slot };
      s.loose = 0;
      if (a.state === 'ready') s.hull = 1;
    }
    for (const s of this.ships) if (s.moor && !kept.has(s.moor.craft)) s.moor = null;
  }

  private close(id: number, x: number, y: number): boolean {
    const p = this.posOf(id);
    return !!p && Math.hypot(p.x - x, p.y - y) < 1.5;
  }

  /** Põe o dirigível na amarração `slot` do hangar em (x, y). */
  private berth(s: Ship, x: number, y: number, slot: number): void {
    const m = HANGAR_MOORS[slot]!;
    s.pos.set(x + m.x, m.alt, y + m.z);
    s.low = m.alt;
    s.lane = slot === 0 ? { x: s.pos.x, z: s.pos.z } : null;
    s.held = s.lane ? 1 : 0;
  }

  /**
   * Amostras do dirigível para o pré-aquecimento da placa de vídeo: inteiro, com esqueleto, sombra e cabos (28/12). São duas, porque
   * a placa usa um programa para o casco opaco e outro para o translúcido (`setOpacity`); só com um, o outro era montado quando o
   * zepelim nascia e o jogo parava. Ficam fora da frota, senão sumiriam antes do primeiro desenho.
   */
  warmer(owner: number): THREE.Object3D {
    const g = new THREE.Group();
    for (const o of [1, 0.5]) {
      const s = this.build(owner);
      this.ships.pop();
      s.frame.visible = true;
      this.setOpacity(s, o);
      g.add(s.group, s.shadow, ...s.ropes);
    }
    return g;
  }

  private build(owner: number): Ship {
    const m = airshipModel();
    const burn = { value: new THREE.Vector2(0, -1) };
    const body = airshipMaterial({ burn });
    const accent = airshipMaterial({ burn, color: factionColor(owner) });
    const glass = (aircraftGlassMaterial() as THREE.MeshStandardMaterial).clone();
    const layer = (l: ModelLayers): THREE.Group => {
      const g = new THREE.Group();
      for (const [geo, mat] of [
        [l.body, body],
        [l.accent, accent],
        [l.glass, glass],
      ] as const)
        if (geo.getAttribute('position')) g.add(new THREE.Mesh(geo, mat));
      return g;
    };
    const group = new THREE.Group();
    const skin = layer(m.hull);
    const rudder = layer(m.rudder);
    const elevator = layer(m.elevator);
    rudder.position.x = elevator.position.x = m.hinge;
    // os lemes têm o zero na dobradiça: o fogo precisa saber onde eles ficam no casco (sem o atributo, vale 0)
    for (const g of [m.rudder.body, m.rudder.accent, m.elevator.body, m.elevator.accent]) {
      const p = g.getAttribute('position');
      if (p && !g.getAttribute('aBurnX')) g.setAttribute('aBurnX', new THREE.BufferAttribute(new Float32Array(p.count).fill(m.hinge), 1));
    }
    skin.add(rudder, elevator);
    discGeo ??= new THREE.CircleGeometry(1, 24).rotateY(Math.PI / 2);
    discMat ??= new THREE.MeshBasicMaterial({ color: '#c9b48c', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    const props = m.props.map((p) => {
      const node = layer(m.prop);
      node.position.set(...p.at);
      node.scale.setScalar(p.r);
      const disc = new THREE.Mesh(discGeo!, discMat!);
      disc.position.set(...p.at);
      disc.scale.setScalar(p.r * 0.98);
      skin.add(node, disc);
      return { node, disc };
    });
    const frame = new THREE.Mesh(m.frame.body, aircraftBodyMaterial());
    frame.visible = false;
    group.add(skin, frame);
    shadowGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: softShadowTexture(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    shadow.renderOrder = 1;
    ropeGeo ??= new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
    ropeMat ??= new THREE.MeshStandardMaterial({ color: '#4c4335', roughness: 0.95 });
    const ropes = [0, 1, 2].map(() => new THREE.Mesh(ropeGeo!, ropeMat!));
    this.group.add(group, shadow, ...ropes);
    const s: Ship = { owner, group, skin, frame, mats: [body, accent], glass, burn, props, rudder, elevator, shadow, ropes, pos: new THREE.Vector3(), heading: 0, size: 1, turn: 0, v: 0, climb: 0, pitch: { x: 0, v: 0 }, opacity: 1, seed: Math.random() * 10, t: 0, snap: null, at: { x: 0, y: 0, t: 0 }, orbit: 0, moor: null, lane: null, held: 0, low: AIRSHIP_ALT, loose: 0, hull: 1, smoke: 0, throttle: 0, fall: -1, vy: 0, grounded: 0 };
    this.ships.push(s);
    return s;
  }

  /** Motores ligados, para o som: onde estão, a altura e a força (0 a 1; nada em quem está amarrado ou caindo). */
  engines(): { x: number; y: number; alt: number; power: number }[] {
    return this.ships.filter((s) => s.fall < 0 && s.throttle > 0.02).map((s) => ({ x: s.pos.x, y: s.pos.z, alt: s.pos.y, power: s.throttle * Math.min(1, s.opacity * 4) }));
  }

  /** O zepelim de `owner` mais perto do ponto pega fogo e cai. Devolve onde foi atingido (nulo = não estava à vista). */
  shotDown(at: { x: number; y: number }, owner: number): THREE.Vector3 | null {
    let best: Ship | null = null;
    let bestD = 16;
    // primeiro os que voam; os amarrados só quando o hangar deles cai
    for (const tied of [false, true])
      for (const s of this.ships) {
        if (best && tied) break;
        if (s.owner !== owner || s.fall >= 0 || !!s.moor !== tied) continue;
        const d = Math.hypot(s.pos.x - at.x, s.pos.z - at.y) - (s.snap ? 0 : 4);
        if (d < bestD) [best, bestD] = [s, d];
      }
    if (!best) return null;
    const s: Ship = best;
    s.snap = null;
    s.moor = null;
    s.fall = 0;
    s.vy = 0;
    s.burn.value.set(-1.4 + (s.seed % 1) * 1.6, 0);
    s.frame.visible = true;
    return this.onHull(s, s.burn.value.x, 0.6, tmp).clone();
  }

  /** Estilhaço num rombo novo: clarão e fumaça no casco. */
  hit(missionId: number): void {
    const s = this.ships.find((q) => q.snap?.id === missionId);
    if (!s) return;
    const p = this.onHull(s, -2.4 + Math.random() * 5, Math.random() * 1.6 - 0.8, tmp);
    this.effects.flash(p.clone(), 0.5 * s.size, '#ffb060', 0.18);
    this.fire(p, 0.6 * s.size);
  }

  /** Fumaça preta da granada que explode ao lado do casco (tiro da antiaérea). */
  flak(missionId: number, to: { x: number; y: number }, hit: boolean): THREE.Vector3 {
    const s = this.ships.find((q) => q.snap?.id === missionId);
    const p = s ? this.onHull(s, -3.5 + Math.random() * 7, Math.random() * 3 - 1.5, new THREE.Vector3()) : new THREE.Vector3(to.x, AIRSHIP_ALT, to.y);
    if (!hit && s) p.add(tmp.copy(p).sub(s.group.position).setX(0).normalize().multiplyScalar((0.9 + Math.random() * 1.6) * s.size)).add(tmp.set(Math.random() - 0.5, 0, Math.random() - 0.5));
    return p;
  }

  /** De onde caem as bombas (nulo = o zepelim não está à vista). */
  bombBay(missionId: number): { at: THREE.Vector3; dir: number } | null {
    const s = this.ships.find((q) => q.snap?.id === missionId);
    return s ? { at: s.group.localToWorld(new THREE.Vector3(...airshipModel().bombs)), dir: s.heading } : null;
  }

  private onHull(s: Ship, x: number, a: number, out: THREE.Vector3): THREE.Vector3 {
    const r = airshipRadius(x);
    return s.group.localToWorld(out.set(x, Math.cos(a) * r, Math.sin(a) * r));
  }

  private fire(p: THREE.Vector3, k: number): void {
    this.effects.fire.emit({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 0.5, vy: 0.9 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.5, life: 0.5 + Math.random() * 0.35, s0: 0.45 * k, s1: 1.15 * k, grow: 0.5, drag: 1.4, lift: 1, windK: 0.4, r: 1, g: 1, b: 1, alpha: 0.9, fadeIn: 0.08, h0: 1, h1: 0.25, ext: 1.4 });
  }

  private puff(p: THREE.Vector3, k: number, tone: number, life: number, alpha: number): void {
    this.effects.smokeField.emit({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 0.3, vy: 0.5, vz: (Math.random() - 0.5) * 0.3, life, s0: 0.3 * k, s1: 1.7 * k, grow: 0.6, drag: 0.8, lift: 0.3, windK: 0.8, r: tone, g: tone * 0.97, b: tone * 0.94, r1: tone + 0.15, g1: tone + 0.15, b1: tone + 0.15, alpha });
  }

  frame(dt: number, T: number): void {
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const s = this.ships[i]!;
      s.t += dt;
      if (s.fall >= 0) this.frameFall(s, dt);
      else this.frameShip(s, dt, T);
      if (s.fall > FALL_LIFE || (s.fall < 0 && s.loose > 1.6)) {
        this.drop(s);
        this.ships.splice(i, 1);
      }
    }
  }

  private frameShip(s: Ship, dt: number, T: number): void {
    const f = s.snap;
    const moor = s.moor ? this.posOf(s.moor.base) : null;
    if (!f && !moor) s.loose += dt;
    let alt = AIRSHIP_ALT;
    let throttle = 1;
    let tied = 0;
    if (moor && s.moor) {
      // chega devagar, já de proa para +z, e desce: no mastro, direto; no galpão, na frente da boca, e só então entra de ré
      const m = HANGAR_MOORS[s.moor.slot]!;
      const [mx, mz] = [moor.x + m.x, moor.y + m.z];
      const shed = s.moor.slot === 0;
      if (shed && !s.lane && Math.hypot(mx - s.pos.x, mz + OUT - s.pos.z) < 0.35 && Math.abs(angDiff(MOOR_HEADING, s.heading)) < 0.06 && s.pos.y < laneAlt(OUT) + 0.1) s.lane = { x: mx, z: mz };
      const inside = shed && !!s.lane;
      const gate = shed && !inside;
      const [dx, dz] = [mx - s.pos.x, mz + (gate ? OUT : 0) - s.pos.z];
      const d = Math.hypot(dx, dz);
      const home = inside ? 1 : smooth(9, 2.5, d);
      const want = d > 0.05 ? Math.min(inside ? 1.5 : 2.6, d * 0.55) : 0;
      const k = 1 - Math.exp(-dt * 1.2);
      s.v += (want - s.v) * k;
      if (d > 1e-3) {
        s.pos.x += (dx / d) * Math.min(d, s.v * dt);
        s.pos.z += (dz / d) * Math.min(d, s.v * dt);
      }
      this.steer(s, home > 0.5 ? MOOR_HEADING : Math.atan2(dz, dx), dt);
      const low = shed ? laneAlt(gate ? OUT : s.pos.z - mz) : m.alt;
      alt = inside ? low : low + (AIRSHIP_ALT - low) * smooth(0.6, 7, d);
      tied = gate ? 0 : smooth(0.7, 0.25, d) * smooth(m.alt + 1, m.alt + 0.4, s.pos.y);
      s.low = m.alt;
      throttle = 1 - tied;
    } else if (f) {
      const h = Math.max(0, Math.min(1.5, T - s.at.t));
      let cx = s.at.x + (f.vx ?? 0) * h;
      let cy = s.at.y + (f.vy ?? 0) * h;
      let speed = Math.hypot(f.vx ?? 0, f.vy ?? 0);
      if (f.state === 'over') {
        // sobre o alvo: volta larga em torno dele, com o casco quase sempre em cima
        s.orbit += (dt * ORBIT_V) / ORBIT_R;
        cx += Math.cos(s.orbit) * ORBIT_R;
        cy += Math.sin(s.orbit) * ORBIT_R;
        speed = ORBIT_V;
      } else if (f.engaged) speed = 0.6;
      // ainda no galpão: anda reto até a cauda passar da boca, e só depois sobe e vira
      if (s.lane && s.pos.z - s.lane.z >= OUT) {
        s.low = laneAlt(OUT) - 1.6;
        s.lane = null;
      }
      const lane = s.lane;
      if (lane) alt = laneAlt(s.pos.z - lane.z);
      // logo que sai da amarração sobe antes de ganhar velocidade
      const up = smooth(s.low, s.low + 3.5, s.pos.y);
      const [dx, dz] = [cx - s.pos.x, cy - s.pos.z];
      const d = Math.hypot(dx, dz);
      if (d > 40) {
        s.pos.set(cx, AIRSHIP_ALT, cy);
        s.heading = f.heading;
        s.lane = null;
      } else if (lane) {
        this.steer(s, MOOR_HEADING, dt);
        s.v += (2.4 - s.v) * (1 - Math.exp(-dt * 0.8));
        s.pos.z += s.v * dt;
        s.pos.x += (lane.x - s.pos.x) * (1 - Math.exp(-dt * 2));
      } else if (dt > 0) {
        const want = d > 0.6 ? Math.atan2(dz, dx) : f.heading;
        const off = angDiff(want, s.heading);
        this.steer(s, want, dt);
        const ahead = Math.max(0, Math.cos(off));
        const goal = (speed * (0.45 + 0.55 * ahead) + Math.min(speed * 0.8 + 0.6, d * 0.35) * ahead * ahead) * up;
        s.v += (goal - s.v) * (1 - Math.exp(-dt * 0.9));
        s.pos.x += Math.cos(s.heading) * s.v * dt;
        s.pos.z += Math.sin(s.heading) * s.v * dt;
      }
    } else if (dt > 0) {
      s.pos.x += Math.cos(s.heading) * s.v * dt;
      s.pos.z += Math.sin(s.heading) * s.v * dt;
    }
    s.throttle = throttle;
    const k = { x: s.pos.y, v: s.climb };
    spring(k, alt, 0.55, 1, dt);
    s.pos.y = k.x;
    s.climb = k.v;
    // arfagem pela subida, com o balanço lento de quem é mais leve que o ar
    s.held += ((s.lane ? 1 : 0) - s.held) * (1 - Math.exp(-dt * 1.5));
    const free = 1 - 0.8 * s.held;
    spring(s.pitch, (Math.max(-0.2, Math.min(0.24, s.climb * 0.16)) + 0.018 * Math.sin(s.t * 0.42 + s.seed) * (1 - tied * 0.6)) * free, 1.1, 1, dt);
    const gy = this.ground(s.pos.x, s.pos.z);
    s.group.position.set(s.pos.x, s.pos.y + Math.max(0, gy) + 0.1 * free * Math.sin(s.t * 0.5 + s.seed * 2), s.pos.z);
    s.size = airshipSize(s.pos.y);
    s.group.scale.setScalar(s.size);
    s.group.rotation.set(0.02 * Math.sin(s.t * 0.33 + s.seed) - s.turn * 0.18, -s.heading, s.pitch.x, 'YZX');
    // leme e profundor trabalham a curva e a subida; as hélices param na amarração
    s.rudder.rotation.y = -Math.max(-0.5, Math.min(0.5, s.turn * 1.5));
    s.elevator.rotation.z = Math.max(-0.4, Math.min(0.4, -s.climb * 0.4));
    for (let i = 0; i < s.props.length; i++) {
      const p = s.props[i]!;
      p.node.rotation.x += dt * (4 + 26 * throttle) * throttle * (i % 2 ? -1 : 1);
      p.disc.visible = throttle > 0.4 && dt > 0;
    }
    // translúcido quando está entre a câmera e o que o jogador comanda
    const faded = this.covers(s) ? 0.26 : 1;
    const target = !f && !moor ? 0 : faded;
    s.opacity += (target - s.opacity) * (1 - Math.exp(-dt * (target < s.opacity ? 7 : 4)));
    this.setOpacity(s, s.opacity);
    this.shade(s, gy, 1);
    this.tie(s, tied, moor);
    // rombos: um fio de fumaça por ponto de casco perdido
    const holes = Math.round((1 - s.hull) * 5);
    s.smoke += dt * holes;
    if (s.smoke > 0.22) {
      s.smoke = 0;
      s.group.updateMatrixWorld();
      const n = Math.floor(Math.random() * holes);
      const p = this.onHull(s, [-1.6, 1.4, -2.8, 0.2, 2.6][n]!, [0.5, -0.7, -0.3, 0.9, 0.2][n]!, tmp);
      this.puff(p, 0.55 * s.size, 0.16, 2.6, 0.55);
      if (Math.random() < 0.35) this.fire(p, 0.4);
    }
  }

  private steer(s: Ship, want: number, dt: number): void {
    const goal = Math.max(-TURN, Math.min(TURN, angDiff(want, s.heading) * 0.7));
    s.turn += (goal - s.turn) * (1 - Math.exp(-dt * 1.1));
    s.heading += s.turn * dt;
  }

  /** A linha da câmera até um dos pontos em foco atravessa o casco? */
  private covers(s: Ship): boolean {
    if (!this.focus) return false;
    const { cam, pts } = this.focus;
    const [c, n] = [Math.cos(s.heading), Math.sin(s.heading)];
    for (const p of pts) {
      if (cam.y <= s.pos.y) continue;
      const k = (cam.y - s.pos.y) / cam.y;
      const [x, z] = [cam.x + (p.x - cam.x) * k - s.pos.x, cam.z + (p.z - cam.z) * k - s.pos.z];
      if (Math.abs(x * c + z * n) < (AIRSHIP.length / 2) * s.size + 0.8 && Math.abs(z * c - x * n) < 1.1 * s.size + 0.8) return true;
    }
    return false;
  }

  private setOpacity(s: Ship, o: number): void {
    for (const m of s.mats) {
      m.opacity = o;
      // opaco e inteiro, uma passada basta (a profundidade resolve); translúcido, o avesso é desenhado antes
      m.forceSinglePass = o > 0.998 && s.burn.value.y < 0;
    }
    s.glass.opacity = 0.62 * o;
  }

  private shade(s: Ship, gy: number, k: number): void {
    const h = Math.max(0, s.group.position.y - gy);
    s.shadow.position.set(s.pos.x, gy + 0.08, s.pos.z);
    s.shadow.rotation.y = -s.heading;
    s.shadow.scale.set(AIRSHIP.length * 1.12 * s.size, 1, 2.5 * s.size + h * 0.05);
    (s.shadow.material as THREE.MeshBasicMaterial).opacity = (0.5 - h * 0.008) * k * Math.min(1, s.loose > 0 ? s.opacity : 1);
  }

  /** Cabos da amarração: do nariz e das gôndolas até o chão da base. */
  private tie(s: Ship, on: number, base: { x: number; y: number } | null): void {
    const m = airshipModel();
    // no mastro, o nariz já está preso na cabeça dele: só os cabos das gôndolas
    const mast = s.moor?.slot === 1;
    const [c, n] = [Math.cos(s.heading), Math.sin(s.heading)];
    const from: [number, number, number][] = [
      [3.95, -0.45, 0],
      [m.guns[0]![0], -1.15, 0],
      [m.guns[1]![0], -1.05, 0],
    ];
    s.ropes.forEach((r, i) => {
      r.visible = on > 0.6 && !!base && !(mast && i === 0);
      if (!r.visible) return;
      s.group.updateMatrixWorld();
      const a = s.group.localToWorld(new THREE.Vector3(...from[i]!));
      const b = new THREE.Vector3(a.x + (i === 0 ? c * 0.6 : -n * (i === 1 ? 0.7 : -0.7)), 0, a.z + (i === 0 ? n * 0.6 : c * (i === 1 ? 0.7 : -0.7)));
      b.y = this.ground(b.x, b.z);
      r.position.copy(a).add(b).multiplyScalar(0.5);
      r.scale.y = a.distanceTo(b);
      r.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, a.sub(b).normalize());
    });
  }

  /** Queda em chamas: o fogo corre pelo tecido, a cauda cede e o esqueleto desce até o chão. */
  private frameFall(s: Ship, dt: number): void {
    s.fall += dt;
    const t = s.fall;
    const gy = this.ground(s.pos.x, s.pos.z);
    this.tie(s, 0, null);
    for (const p of s.props) p.disc.visible = false;
    s.burn.value.y = Math.max(0, t - 0.2) * 0.62 + Math.max(0, t - 2.6) * 0.75;
    const front = s.burn.value.y;
    if (!s.grounded) {
      // perde o gás aos poucos: demora a ceder e depois despenca
      s.vy -= (0.25 + 2.1 * smooth(0.8, 3.2, t)) * dt;
      s.vy *= 1 - dt * 0.22;
      s.v *= 1 - dt * 0.35;
      s.pos.y += s.vy * dt;
      s.pos.x += Math.cos(s.heading) * s.v * dt;
      s.pos.z += Math.sin(s.heading) * s.v * dt;
      spring(s.pitch, 0.5 * smooth(0.6, 3.2, t), 0.9, 1, dt);
      const low = gy + (0.55 + Math.sin(Math.abs(s.pitch.x)) * AIRSHIP.length * 0.4) * s.size;
      if (s.pos.y <= low) {
        s.pos.y = low;
        s.grounded = t;
        for (const x of [-3, -0.6, 2]) {
          const p = s.group.localToWorld(new THREE.Vector3(x, 0, 0)).setY(gy);
          this.effects.burst(p, x < -2 ? 'air_bomber' : 'air_crash', { scale: (x < -2 ? 1.2 : 1) * (0.6 + 0.4 * s.size) });
        }
      }
    } else {
      // assenta: a proa cai e a armação afunda um pouco
      const k = t - s.grounded;
      spring(s.pitch, 0.03, 2.2, 0.7, dt);
      s.pos.y += (gy + (0.42 - 1.15 * smooth(3.8, 6.4, k)) * s.size - s.pos.y) * (1 - Math.exp(-dt * 2.4));
    }
    s.group.position.copy(s.pos);
    s.group.rotation.set(0.25 * smooth(0.5, 4, t) * (s.seed > 5 ? 1 : -1), -s.heading, s.pitch.x, 'YZX');
    s.skin.visible = front < 7.5;
    // a cabine perde os vidros quando o fogo chega nela
    s.glass.visible = Math.abs(2.2 - s.burn.value.x) > front;
    this.setOpacity(s, Math.min(1, s.opacity + t * 2));
    this.shade(s, gy, 1 - smooth(1, 6, t));
    s.smoke += dt;
    if (s.smoke > 0.05) {
      s.group.updateMatrixWorld();
      const down = s.grounded ? t - s.grounded : 0;
      const heat = 1 - smooth(2.2, 5.8, down);
      s.smoke = down > 6 ? -9 : down > 3 ? -0.1 : 0;
      // línguas nas duas frentes do fogo e fumaça no trecho já queimado
      const x0 = s.burn.value.x;
      for (const side of [1, -1]) {
        const x = Math.max(-4.2, Math.min(4.2, x0 + side * front * (0.75 + Math.random() * 0.3)));
        if (heat > 0.05) this.fire(this.onHull(s, x, Math.random() * 2.4 - 1.2, tmp), (1.1 + Math.random() * 0.6) * (0.4 + 0.6 * heat) * s.size);
      }
      const span = Math.min(front, 4);
      const p = this.onHull(s, Math.max(-4.2, Math.min(4.2, x0 + (Math.random() * 2 - 1) * span)), Math.random() * 1.6 - 0.8, tmp);
      if (heat > 0.05) this.fire(p, 1.4 * heat * s.size);
      this.puff(p, 1.5 * s.size, 0.09, 4.5, 0.7 * (0.3 + 0.7 * heat));
    }
  }

  private drop(s: Ship): void {
    s.group.removeFromParent();
    s.shadow.removeFromParent();
    for (const r of s.ropes) r.removeFromParent();
    (s.shadow.material as THREE.Material).dispose();
    for (const m of [...s.mats, s.glass]) m.dispose();
  }

  dispose(): void {
    for (const s of this.ships) this.drop(s);
    this.ships.length = 0;
    this.group.removeFromParent();
  }
}

