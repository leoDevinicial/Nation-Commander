import * as THREE from 'three';
import { WATER, disturbanceHeight, gerstnerOffset, type Disturbance, type DisturbanceKind } from './waves.ts';
import type { WaterFx } from './WaterFx.ts';

/**
 * Estado do mar consultado pelo jogo (14/12): altura, normal e velocidade da superfície em qualquer ponto do mundo, e
 * as perturbações locais. Lê as mesmas texturas (solo e costa) e as mesmas constantes (`waves.ts`) que o shader da
 * água, então o navio flutua na onda que está desenhada. Uma instância por cena (`waterField`), configurada por
 * `createWater` e com o relógio dado pelo runtime a cada quadro.
 *
 * Divisão: aqui é a física aproximada da água (consulta). O desenho fica em `Water.ts`, a espuma em `FoamField` e os
 * borrifos e bolhas em `WaterFx`. Nada aqui depende de partícula ou de espuma.
 */

interface Sampler {
  data: ArrayLike<number>;
  w: number;
  h: number;
}

const v3 = { x: 0, y: 0, z: 0 };

/** Submarinos que abrem a "janela" na água (os primeiros do quadro; o runtime manda os mais perto da câmera). */
export const WATER_SUBS = 8;
/** Clarões de explosão que iluminam a superfície ao mesmo tempo. */
export const WATER_FLASHES = 4;
/** Navios que deformam a malha (onda de proa, cavado, braços de Kelvin): os mais perto da câmera. */
export const WATER_SHIPS = 12;

export class WaterField {
  /** Relógio da água (s): o mesmo `uTime` do shader. */
  time = 0;
  /** Ondas na malha (Alto e acima). Sem ela o plano é liso e o barco só balança de leve (`flatFactor`). */
  wavesOn = false;
  /** Estado do mar atual (multiplica as amplitudes; segue o tempo devagar). */
  readonly uniforms = {
    uSea: { value: WATER.sea.clear as number },
    uDist: { value: Array.from({ length: WATER.maxDisturbances }, () => new THREE.Vector4()) },
    uDistK: { value: Array.from({ length: WATER.maxDisturbances }, () => new THREE.Vector4()) },
    uDistD: { value: new Array<number>(WATER.maxDisturbances).fill(0) },
    /** Submarinos submersos perto da câmera: x, z, cos e sen do rumo; e comprimento, boca e profundidade (0–1). */
    uSubs: { value: Array.from({ length: WATER_SUBS }, () => new THREE.Vector4()) },
    uSubK: { value: Array.from({ length: WATER_SUBS }, () => new THREE.Vector3()) },
    uSubCount: { value: 0 },
    /** Cascos na superfície (13/12): x, z, cos e sen do rumo; e comprimento, boca, marcha (0–1) e amplitude. */
    uShips: { value: Array.from({ length: WATER_SHIPS }, () => new THREE.Vector4()) },
    uShipK: { value: Array.from({ length: WATER_SHIPS }, () => new THREE.Vector4()) },
    uShipCount: { value: 0 },
    /** Clarões sobre a água (13/12): x, z, nascimento e força; a superfície acende e apaga em ~1 s. */
    uFlash: { value: Array.from({ length: WATER_FLASHES }, () => new THREE.Vector4()) },
  };
  private flashNext = 0;
  private subN = 0;
  private shipN = 0;
  /** Distância de cada casco marcado até o centro da vista (o mais longe cede a vaga). */
  private readonly shipD = new Float32Array(WATER_SHIPS);
  /** Centro da vista (a câmera do RTS olha para cá); os cascos mais perto dele deformam a água. */
  viewX = 0;
  viewZ = 0;
  /** Sem malha de ondas: fração das ondas que o casco ainda sente (o barco não fica duro num plano). */
  static readonly flatFactor = 0.3;
  /** Depuração: sondas dos cascos deste quadro (x, y, z em sequência); null com a depuração desligada. */
  debugProbes: number[] | null = null;
  /** Efeitos (espuma, borrifo, bolhas); null fora de partida (miniaturas, testes de regra). */
  fx: WaterFx | null = null;
  private W = 1;
  private H = 1;
  private ground: Sampler | null = null;
  private shore: Sampler | null = null;
  private readonly dist: (Disturbance | null)[] = new Array(WATER.maxDisturbances).fill(null);
  private next = 0;
  /** Células de água do mapa (para saber se um ponto é mar); null = tudo água. */
  private waterCells: { data: ArrayLike<number>; w: number; h: number; cell: number; water: number } | null = null;

  /** Liga o campo ao mapa atual (tamanho e as texturas que o shader também lê). */
  attach(o: { W: number; H: number; wavesOn: boolean; ground?: THREE.DataTexture | null; groundRes?: THREE.Vector2; shore?: THREE.DataTexture | null }): void {
    this.W = o.W;
    this.H = o.H;
    this.wavesOn = o.wavesOn;
    this.ground = o.ground && o.groundRes ? { data: o.ground.image.data as ArrayLike<number>, w: o.groundRes.x, h: o.groundRes.y } : null;
    this.shore = o.shore ? { data: o.shore.image.data as ArrayLike<number>, w: o.shore.image.width, h: o.shore.image.height } : null;
    this.clearDisturbances();
  }

  /** Terreno do mapa (para `isWater`). */
  setMap(map: { width: number; height: number; cellSize: number; terrain: ArrayLike<number> }, water: number): void {
    this.waterCells = { data: map.terrain, w: map.width, h: map.height, cell: map.cellSize, water };
  }

  /** O ponto do mundo cai numa célula de água. */
  isWater(x: number, z: number): boolean {
    const m = this.waterCells;
    if (!m) return false;
    const cx = Math.floor(x / m.cell);
    const cz = Math.floor(z / m.cell);
    if (cx < 0 || cz < 0 || cx >= m.w || cz >= m.h) return false;
    return m.data[cz * m.w + cx] === m.water;
  }

  /** Estado do mar pelo tempo (chuva e tempestade, 0–1); segue devagar, como o mar de verdade. */
  setWeather(rain: number, storm: number, dt: number): void {
    const s = WATER.sea;
    const want = storm > 0.05 ? s.rain + (s.storm - s.rain) * Math.min(1, storm) : s.clear + (s.rain - s.clear) * Math.min(1, rain);
    const u = this.uniforms.uSea;
    u.value += (want - u.value) * (1 - Math.exp(-dt * WATER.sea.follow));
  }

  // ------------------------------------------------------------------ consulta

  /** Altura do solo no ponto (mesma leitura do shader: textura de 8 bits, filtro bilinear nos vértices). */
  groundAt(x: number, z: number): number {
    const g = this.ground;
    if (!g) return -10;
    const v = bilinear(g, (x / this.W) * (g.w - 1), (z / this.H) * (g.h - 1));
    return WATER.ground.min + (v / 255) * (WATER.ground.max - WATER.ground.min);
  }

  /** Distância normalizada até a costa (0 na margem, 1 em mar aberto). */
  private offshore(x: number, z: number): number {
    const s = this.shore;
    if (!s) return 0.6;
    return bilinear(s, (x / this.W) * s.w - 0.5, (z / this.H) * s.h - 0.5) / 255;
  }

  /** Multiplicador das amplitudes no ponto: calma no raso × mar aberto × estado do mar (igual ao vertex shader). */
  waveScale(x: number, z: number): number {
    const depth = WATER.level - this.groundAt(x, z);
    const calm = smoothstep(WATER.calm.from, WATER.calm.to, depth);
    const o = WATER.openSea;
    const open = o.near + (o.far - o.near) * smoothstep(0, 0.5, this.offshore(x, z));
    return calm * open * this.uniforms.uSea.value * (this.wavesOn ? 1 : WaterField.flatFactor);
  }

  /**
   * Altura da superfície no ponto do mundo. Gerstner também anda na horizontal: o vértice que está sobre (x, z) saiu
   * de outro ponto em repouso; duas iterações acham esse ponto (erro < 1 mm na escala do jogo).
   */
  height(x: number, z: number): number {
    const sc = this.waveScale(x, z);
    let px = x;
    let pz = z;
    for (let i = 0; i < 2; i++) {
      gerstnerOffset(px, pz, this.time, sc, v3);
      px = x - v3.x;
      pz = z - v3.z;
    }
    gerstnerOffset(px, pz, this.time, sc, v3);
    return WATER.level + v3.y + this.disturbance(x, z) * (this.wavesOn ? 1 : WaterField.flatFactor);
  }

  /** Normal da superfície (diferenças finitas da própria altura). */
  normal(x: number, z: number, out: THREE.Vector3, e = 0.25): THREE.Vector3 {
    const hx = this.height(x + e, z) - this.height(x - e, z);
    const hz = this.height(x, z + e) - this.height(x, z - e);
    return out.set(-hx / (2 * e), 1, -hz / (2 * e)).normalize();
  }

  /** Velocidade vertical da superfície (u/s) no ponto. */
  verticalVelocity(x: number, z: number, dt = 1 / 30): number {
    const t = this.time;
    const h1 = this.height(x, z);
    this.time = t - dt;
    const h0 = this.height(x, z);
    this.time = t;
    return (h1 - h0) / dt;
  }

  /** Soma das perturbações locais no ponto. */
  disturbance(x: number, z: number): number {
    let h = 0;
    for (const d of this.dist) if (d) h += disturbanceHeight(Math.hypot(x - d.x, z - d.z), this.time - d.t0, d.amp, d.def);
    return h;
  }

  /** Submarino submerso neste quadro: a água por cima fica mais clara e deixa ver o casco escuro por baixo. */
  markSub(x: number, z: number, facing: number, length: number, beam: number, depth: number): void {
    if (this.subN >= WATER_SUBS || depth < 0.02) return;
    this.uniforms.uSubs.value[this.subN]!.set(x, z, Math.cos(facing), Math.sin(facing));
    this.uniforms.uSubK.value[this.subN]!.set(length, beam, depth);
    this.subN++;
  }

  /**
   * Casco na superfície neste quadro (13/12): a água em volta dele se deforma no shader (lombada na proa, cavado no
   * costado e na popa, cristas do "V" de Kelvin), mais com a marcha e com o tamanho. Só desenho: a flutuação dos
   * navios continua lendo `height`, sem a deformação do próprio casco.
   */
  markShip(x: number, z: number, facing: number, length: number, beam: number, speed: number): void {
    const v = Math.min(1, Math.abs(speed) / 4);
    if (v < 0.03) return;
    const dist = Math.hypot(x - this.viewX, z - this.viewZ);
    let i = this.shipN;
    if (i >= WATER_SHIPS) {
      // cheio: troca o mais longe da vista, se este estiver mais perto
      let far = 0;
      for (let j = 1; j < WATER_SHIPS; j++) if (this.shipD[j]! > this.shipD[far]!) far = j;
      if (this.shipD[far]! <= dist) return;
      i = far;
    } else this.shipN++;
    this.shipD[i] = dist;
    this.uniforms.uShips.value[i]!.set(x, z, Math.cos(facing), Math.sin(facing));
    // amplitude cresce com a boca (o porta-aviões empurra muito mais água que o pesqueiro)
    this.uniforms.uShipK.value[i]!.set(length, beam, v, 0.036 + 0.05 * Math.sqrt(beam));
  }

  /** Fecha o quadro: o shader recebe os submarinos e os cascos marcados e as listas recomeçam. */
  endFrame(): void {
    this.uniforms.uSubCount.value = this.subN;
    this.subN = 0;
    this.uniforms.uShipCount.value = this.shipN;
    this.shipN = 0;
  }

  /** Clarão de explosão sobre a água em (x, z): a superfície em volta pega a luz e apaga devagar (só desenho). */
  flash(x: number, z: number, strength: number): void {
    this.uniforms.uFlash.value[this.flashNext]!.set(x, z, this.time, strength);
    this.flashNext = (this.flashNext + 1) % WATER_FLASHES;
  }

  // ------------------------------------------------------------------ perturbações

  /** Abre uma perturbação local (anel e domo) em (x, z); a mais antiga dá lugar quando as vagas acabam. */
  disturb(x: number, z: number, kind: DisturbanceKind, amp: number): void {
    const def = WATER.disturbance[kind];
    // reaproveita a vaga que já sumiu, senão a mais antiga
    let slot = -1;
    for (let i = 0; i < this.dist.length; i++) {
      const d = this.dist[i];
      if (!d || Math.abs(d.amp) * Math.exp(-(this.time - d.t0) * d.def.damp) < 0.002) {
        slot = i;
        break;
      }
    }
    if (slot < 0) {
      slot = this.next;
      this.next = (this.next + 1) % this.dist.length;
    }
    this.dist[slot] = { x, z, t0: this.time, amp, def };
    this.uniforms.uDist.value[slot]!.set(x, z, this.time, amp);
    this.uniforms.uDistK.value[slot]!.set(def.speed, def.k, def.damp, def.width);
    this.uniforms.uDistD.value[slot] = def.dome;
  }

  /** Perturbações vivas (para o modo de depuração). */
  activeDisturbances(): readonly Disturbance[] {
    return this.dist.filter((d): d is Disturbance => !!d && Math.abs(d.amp) * Math.exp(-(this.time - d.t0) * d.def.damp) >= 0.002);
  }

  clearDisturbances(): void {
    this.dist.fill(null);
    for (const v of this.uniforms.uDist.value) v.set(0, 0, 0, 0);
    for (const v of this.uniforms.uFlash.value) v.set(0, 0, 0, 0);
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Leitura bilinear em coordenadas de texel (centro do texel i em i), presa na borda, como o filtro da GPU. */
function bilinear(s: Sampler, tx: number, ty: number): number {
  const x = Math.min(s.w - 1, Math.max(0, tx));
  const y = Math.min(s.h - 1, Math.max(0, ty));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(s.w - 1, x0 + 1);
  const y1 = Math.min(s.h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const a = s.data[y0 * s.w + x0]! * (1 - fx) + s.data[y0 * s.w + x1]! * fx;
  const b = s.data[y1 * s.w + x0]! * (1 - fx) + s.data[y1 * s.w + x1]! * fx;
  return a * (1 - fy) + b * fy;
}

/** O campo da partida atual. */
export const waterField = new WaterField();
