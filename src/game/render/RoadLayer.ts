import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { withFog } from './materials.ts';
import { PartBuilder, layers } from './models/kit.ts';
import { strut } from './models/rigging.ts';
import { BURY, epochTunnelPortal } from './models/epochWorks.ts';

interface RoadPaint {
  asphalt: string;
  sidewalk: string;
  curb: string;
  /** Faixas pintadas (rua e rodovia), canteiro de concreto, guard-rail e placa: só no jogo normal. */
  marks: boolean;
  /** Rodovia (02/11): asfalto mais escuro. */
  highway: string;
}
const MODERN: RoadPaint = { asphalt: '#1f2227', sidewalk: '#8e8b84', curb: '#c3bfb5', marks: true, highway: '#18191c' };
/** Grande Guerra (24/12): macadame de pedra britada, passeio de terra batida e guia de pedra, sem pintura nenhuma. */
const EPOCH: RoadPaint = { asphalt: '#6b5f4b', sidewalk: '#7b6c4d', curb: '#9a9384', marks: false, highway: '#766952' };
const PAINT = '#efeee8';
const HW_BARRIER = '#b8b4aa';
const HW_RAIL = '#9aa2a8';
const HW_SIGN = '#2f7a46';
const HW_EDGE = '#f1e7b0';

/** Largura da calçada (com meio-fio) nas bordas sem estrada vizinha, em fração da célula. */
const SIDEWALK_FRAC = 0.15;
/** Quanto o asfalto fica acima do chão (cobre o pequeno ruído de altura do terreno). */
const LIFT = 0.05;
/** Subdivisões da placa de asfalto por lado de célula. */
const PLATE_SEG = 4;

/**
 * Estradas construídas pelos jogadores (lote 3, seção 1), desenhadas como peças de asfalto por
 * célula que se encaixam sozinhas pelas vizinhas (N, L, S, O):
 * - reta: faixa central tracejada e calçada com meio-fio dos dois lados;
 * - curva: a faixa central dobra de uma saída para a outra;
 * - fim de linha: a faixa vai só até a saída;
 * - cruzamento em T ou em cruz: faixas de pedestres em cada saída e calçada nos cantos.
 * A estrada de terra que o mapa gera conta como vizinha (o asfalto encosta nela sem calçada).
 * A malha inteira é refeita quando o conjunto de estradas muda (acontece pouco).
 *
 * Relevo (02/11, bug das estradas em degraus no morro): as peças são montadas sem altura e, no fim, cada vértice é
 * posto sobre o chão (`drape`), na mesma malha do terreno (`sub` subdivisões por célula, com interpolação bilinear
 * entre os vértices dela). Células vizinhas compartilham a altura das bordas, então a estrada sobe e desce o morro
 * contínua, sem placas flutuando nem enterradas. O asfalto é uma placa subdividida para acompanhar a curva dentro
 * da célula.
 */
/** Meio-fio: largura (mundo) e alturas da calçada e do meio-fio (as mesmas das peças retas). */
const CURB_W = 0.05;
const WALK_H = 0.06;
const CURB_H = 0.07;

/** Divisões do eixo curvo das células de passagem pela quina. */
const CURVE_SEG = 10;

/** Saída de uma célula desenhada em faixa (16/12): direção unitária no plano xz e comprimento do centro até a borda. */
interface RibbonExit {
  ux: number;
  uz: number;
  len: number;
}

/** Ponto onde a borda (deslocada `r`) da saída `i` encontra a da saída seguinte `j` (no sentido do ângulo). */
function miter(i: RibbonExit, j: RibbonExit, r: number): [number, number] {
  // lado "para a frente" de i: normal +90°; lado "para trás" de j: normal −90°
  const ax = -i.uz * r;
  const az = i.ux * r;
  const bx = j.uz * r;
  const bz = -j.ux * r;
  const det = i.ux * -j.uz - i.uz * -j.ux;
  if (Math.abs(det) < 1e-6) return [ax, az];
  // a + t·ui = b + s·uj
  const dx = bx - ax;
  const dz = bz - az;
  const t = (dx * -j.uz - dz * -j.ux) / det;
  return [ax + i.ux * t, az + i.uz * t];
}

/**
 * Polígono (x, z) do mundo em geometria deitada: placa (altura 0) ou bloco de altura `h`. Os triângulos são divididos
 * até lados de `maxEdge`, para o `drape` deitar a peça no relevo como faz com a placa subdividida das retas.
 */
function flat(points: readonly (readonly [number, number])[], h: number, maxEdge: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = h > 0 ? new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
  g.deleteAttribute('uv');
  g.rotateX(-Math.PI / 2);
  return new TessellateModifier(maxEdge, 6).modify(g.index ? g.toNonIndexed() : g);
}

/**
 * Saídas na diagonal (23/11): vizinha pela quina que não está ligada por nenhum dos dois lados (senão a ligação já
 * passa pelos lados, como num quarteirão de 2×2).
 */
export function diagonalExits(c: { n: boolean; s: boolean; w: boolean; e: boolean }, d: { nw: boolean; ne: boolean; sw: boolean; se: boolean }): [number, number][] {
  const out: [number, number][] = [];
  if (d.ne && !c.n && !c.e) out.push([1, -1]);
  if (d.nw && !c.n && !c.w) out.push([-1, -1]);
  if (d.se && !c.s && !c.e) out.push([1, 1]);
  if (d.sw && !c.s && !c.w) out.push([-1, 1]);
  return out;
}

/** Até quantas luminárias acendem à noite (instâncias). */
const MAX_LAMPS = 600;

export class RoadLayer {
  private readonly look: RoadPaint;
  readonly mesh: THREE.Mesh;
  /**
   * Iluminação pública (05/11): cada poste da rua tem uma luminária sobre a pista; à noite a lâmpada brilha e deixa uma
   * poça de luz quente no asfalto. Sem luz de verdade (seria pesado demais): brilho aditivo que acompanha a noite.
   */
  readonly lights = new THREE.Group();
  private readonly bulbs: THREE.InstancedMesh;
  private readonly pools: THREE.InstancedMesh;
  private lampAt: { head: THREE.Vector3; ground: THREE.Vector3 }[] = [];
  private nightLevel = -1;

  constructor(
    private readonly cellSize: number,
    private readonly width: number,
    private readonly height: number,
    private readonly heightAt: (x: number, z: number) => number,
    /** Subdivisões por célula da malha do terreno (1, 2 ou 4, conforme a qualidade). */
    private readonly sub = 1,
    epoch = false,
  ) {
    this.look = epoch ? EPOCH : MODERN;
    // material próprio: asfalto fosco com pouco desgaste (o dos edifícios suja demais e puxa para o marrom)
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, envMapIntensity: 0.4 }), { weather: 0.25 }));
    this.mesh.receiveShadow = true;
    this.mesh.name = 'player-roads';
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe2a4', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), bulbMat, MAX_LAMPS);
    const poolMat = new THREE.MeshBasicMaterial({ color: '#ffb45c', map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, MAX_LAMPS);
    for (const m of [this.bulbs, this.pools]) {
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 2;
    }
    this.lights.add(this.pools, this.bulbs);
    this.lights.name = 'street-lights';
    this.lights.visible = false;
  }

  /** Acompanha a noite (0 de dia, 1 de noite): as lâmpadas acendem no entardecer e apagam no amanhecer. */
  setNight(night: number): void {
    const on = THREE.MathUtils.smoothstep(night, 0.15, 0.6);
    const q = Math.round(on * 40) / 40;
    if (q === this.nightLevel) return;
    this.nightLevel = q;
    this.lights.visible = q > 0;
    (this.bulbs.material as THREE.MeshBasicMaterial).opacity = q;
    (this.pools.material as THREE.MeshBasicMaterial).opacity = q * 0.4;
  }

  private placeLights(): void {
    const n = Math.min(MAX_LAMPS, this.lampAt.length);
    const m = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const r = this.cellSize * 1.15;
    for (let k = 0; k < n; k++) {
      const l = this.lampAt[k]!;
      this.bulbs.setMatrixAt(k, m.makeTranslation(l.head.x, l.head.y, l.head.z));
      this.pools.setMatrixAt(k, m.compose(l.ground, q, scale.set(r * 2, 1, r * 2)));
    }
    this.bulbs.count = n;
    this.pools.count = n;
    this.bulbs.instanceMatrix.needsUpdate = true;
    this.pools.instanceMatrix.needsUpdate = true;
  }

  /**
   * Refaz as peças. `paved` são as células com asfalto do jogador; `isRoad` diz se uma célula é
   * estrada de qualquer tipo (inclusive a de terra do mapa), para o encaixe.
   */
  set(paved: ReadonlySet<number>, isRoad: (i: number) => boolean, highways: ReadonlySet<number> = new Set(), tunnels: ReadonlySet<number> = new Set()): void {
    const l = layers();
    const b = l.body;
    const W = this.width;
    const road = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < W && cy < this.height && isRoad(cy * W + cx);
    // células só na diagonal (sem vizinha pelo lado): sem poste (cairia na pista)
    const diagonalOnly = new Set<number>();
    const portals: THREE.BufferGeometry[] = [];
    for (const i of paved) {
      const cx = i % W;
      const cy = Math.floor(i / W);
      // túnel (23/11): por dentro da montanha não se desenha nada; a boca fica na vizinha de fora
      if (tunnels.has(i)) continue;
      const c = { n: road(cx, cy - 1), s: road(cx, cy + 1), w: road(cx - 1, cy), e: road(cx + 1, cy) };
      for (const [dx, dy, side] of [
        [0, -1, 'n'],
        [0, 1, 's'],
        [-1, 0, 'w'],
        [1, 0, 'e'],
      ] as const)
        if (c[side] && tunnels.has((cy + dy) * W + cx + dx)) portals.push(this.portal(cx, cy, dx, dy));
      if (highways.has(i)) {
        this.highwayTile(b, cx, cy, c);
        continue;
      }
      const d = { nw: road(cx - 1, cy - 1), ne: road(cx + 1, cy - 1), sw: road(cx - 1, cy + 1), se: road(cx + 1, cy + 1) };
      const diag = diagonalExits(c, d);
      if (diag.length) {
        // com saída pela quina, a célula inteira vira uma faixa contínua (pista, calçada e meio-fio do mesmo
        // corte das retas, emendados em esquadro): a diagonal não é mais uma placa por cima da peça reta
        if (!c.n && !c.s && !c.w && !c.e) diagonalOnly.add(i);
        this.ribbonTile(b, cx, cy, c, diag);
        continue;
      }
      this.tile(b, cx, cy, c, d);
    }
    // a rodovia não leva energia: sem postes nas células dela
    this.lampAt = [];
    this.poles(b, new Set([...paved].filter((i) => !highways.has(i) && !tunnels.has(i) && !diagonalOnly.has(i))), road);
    let geo = l.build().body;
    this.drape(geo);
    if (portals.length) {
      const all = geo.getAttribute('position') ? [geo, ...portals] : portals;
      const merged = mergeGeometries(all, false);
      if (merged) {
        for (const g of all) g.dispose();
        geo = merged;
        geo.computeBoundingSphere();
      }
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    this.placeLights();
  }

  /** Altura da malha do terreno em (x, z): interpolação bilinear dos vértices da grade (passo célula / `sub`). */
  private meshHeight(x: number, z: number): number {
    const step = this.cellSize / this.sub;
    const gx = x / step;
    const gz = z / step;
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const fx = gx - x0;
    const fz = gz - z0;
    const h = (i: number, j: number) => this.heightAt(i * step, j * step);
    const a = h(x0, z0) * (1 - fx) + h(x0 + 1, z0) * fx;
    const c = h(x0, z0 + 1) * (1 - fx) + h(x0 + 1, z0 + 1) * fx;
    return a * (1 - fz) + c * fz;
  }

  /** Põe cada vértice (montado com o chão em y = 0) sobre o relevo. */
  private drape(geo: THREE.BufferGeometry): void {
    const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const cache = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const k = `${Math.round(x * 100)},${Math.round(z * 100)}`;
      let g = cache.get(k);
      if (g === undefined) cache.set(k, (g = this.meshHeight(x, z) + LIFT));
      pos.setY(i, pos.getY(i) + g);
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  }

  /**
   * Rede elétrica: postes de madeira na calçada a cada três células de asfalto (cruzeta, isoladores) e os fios entre
   * postes vizinhos da mesma rua, com uma leve barriga no meio.
   */
  private poles(b: PartBuilder, paved: ReadonlySet<number>, road: (cx: number, cy: number) => boolean): void {
    const W = this.width;
    const cs = this.cellSize;
    const tops = new Map<number, THREE.Vector3>();
    for (const i of paved) {
      const cx = i % W;
      const cy = Math.floor(i / W);
      if ((cx + cy) % 3 !== 0) continue;
      // o poste fica do lado em que não há estrada vizinha (na calçada); rua cercada dos dois lados: no canto
      const horizontal = road(cx - 1, cy) || road(cx + 1, cy);
      // cruzamentos e curvas: sem poste (cairia dentro da pista); a linha segue nas retas
      if (horizontal && (road(cx, cy - 1) || road(cx, cy + 1))) continue;
      const side = horizontal ? (road(cx, cy - 1) ? 1 : -1) : road(cx - 1, cy) ? 1 : -1;
      const x = (cx + 0.5) * cs + (horizontal ? 0 : side * cs * 0.42);
      const z = (cy + 0.5) * cs + (horizontal ? side * cs * 0.42 : 0);
      const g = 0; // posto sobre o relevo no `drape`
      const H = 1.55;
      b.cyl(0.035, 0.05, H, '#6b5038', [x, g + H / 2, z], undefined, 6);
      // cruzeta perpendicular à rua, com três isoladores
      const arm: [number, number] = horizontal ? [0, 1] : [1, 0];
      b.box(horizontal ? 0.04 : 0.5, 0.04, horizontal ? 0.5 : 0.04, '#5a432f', [x, g + H - 0.08, z]);
      for (const k of [-0.2, 0, 0.2]) b.cyl(0.018, 0.022, 0.07, '#cfd6d8', [x + arm[0] * k, g + H - 0.02, z + arm[1] * k], undefined, 5);
      tops.set(i, new THREE.Vector3(x, g + H - 0.01, z));
      // luminária: braço curvo do poste para cima da pista e a cúpula com a lâmpada embaixo
      const reach = cs * 0.3;
      const hx = horizontal ? x : x - side * reach;
      const hz = horizontal ? z - side * reach : z;
      strut(b, [x, g + H - 0.2, z], [(x + hx) / 2, g + H + 0.08, (z + hz) / 2], 0.018, '#3a3d42');
      strut(b, [(x + hx) / 2, g + H + 0.08, (z + hz) / 2], [hx, g + H + 0.02, hz], 0.018, '#3a3d42');
      b.box(horizontal ? 0.14 : 0.22, 0.06, horizontal ? 0.22 : 0.14, '#2f3236', [hx, g + H, hz]);
      b.box(horizontal ? 0.1 : 0.16, 0.02, horizontal ? 0.16 : 0.1, '#f3e6c2', [hx, g + H - 0.035, hz]);
      const ground = this.meshHeight(hx, hz) + LIFT;
      this.lampAt.push({ head: new THREE.Vector3(hx, ground + H - 0.06, hz), ground: new THREE.Vector3(hx, ground + 0.03, hz) });
    }
    // fios: liga cada poste ao próximo da mesma linha ou coluna (3 células adiante), se a estrada segue entre eles
    for (const [i, p] of tops) {
      const cx = i % W;
      const cy = Math.floor(i / W);
      for (const [dx, dy] of [
        [3, 0],
        [0, 3],
      ] as const) {
        const j = (cy + dy) * W + (cx + dx);
        const q = cy + dy < this.height && cx + dx >= 0 && cx + dx < W ? tops.get(j) : undefined;
        if (!q || (!road(cx + Math.sign(dx), cy) && !road(cx, cy + Math.sign(dy)))) continue;
        const mid = p.clone().lerp(q, 0.5);
        mid.y -= 0.12;
        for (const [a, c] of [
          [p, mid],
          [mid, q],
        ] as const) {
          strut(b, [a.x, a.y, a.z], [c.x, c.y, c.z], 0.015, '#1d1f22');
        }
      }
    }
  }

  /**
   * Célula com estrada na diagonal (16/12; antes, 23/11, uma placa inclinada por cima da peça reta): a pista é desenhada
   * como faixa a partir do centro até cada saída (meio da borda nas retas, quina nas diagonais), com o mesmo corte da
   * peça reta (pista de 70% da célula, calçada de 15% e meio-fio de cada lado). Entre duas saídas vizinhas, calçada e
   * meio-fio dobram em esquadro (ponto de encontro das bordas); a vizinha pela quina começa na mesma quina com o mesmo
   * corte, então a diagonal segue contínua, e a vizinha reta encaixa na borda como em qualquer peça reta.
   */
  private ribbonTile(b: PartBuilder, cx: number, cy: number, c: { n: boolean; s: boolean; w: boolean; e: boolean }, diag: readonly (readonly [number, number])[]): void {
    const cs = this.cellSize;
    const x = (cx + 0.5) * cs;
    const z = (cy + 0.5) * cs;
    const sw = cs * SIDEWALK_FRAC;
    const a = cs / 2 - sw;
    // lado máximo dos triângulos: o passo da malha do terreno (mesma divisão da placa das retas)
    const edge = cs / Math.max(this.sub, PLATE_SEG);
    const exits: RibbonExit[] = [];
    if (c.n) exits.push({ ux: 0, uz: -1, len: cs / 2 });
    if (c.s) exits.push({ ux: 0, uz: 1, len: cs / 2 });
    if (c.w) exits.push({ ux: -1, uz: 0, len: cs / 2 });
    if (c.e) exits.push({ ux: 1, uz: 0, len: cs / 2 });
    for (const [dx, dy] of diag) exits.push({ ux: dx / Math.SQRT2, uz: dy / Math.SQRT2, len: (cs * Math.SQRT2) / 2 });
    exits.sort((p, q) => Math.atan2(p.uz, p.ux) - Math.atan2(q.uz, q.ux));
    // passagem com duas saídas (diagonal reta ou dobra de 45°): a pista segue uma curva suave de uma saída à outra,
    // sem o cotovelo com bico no centro da célula (o "V" de duas diagonais em 90° fica no esquadro)
    if (exits.length === 2 && exits[0]!.ux * exits[1]!.ux + exits[0]!.uz * exits[1]!.uz < -0.5) {
      this.curveTile(b, x, z, exits[0]!, exits[1]!, edge);
      return;
    }
    // fim de linha: um toco do outro lado, fechado por calçada
    const dead = exits.length === 1 ? exits[0]! : null;
    if (dead) exits.push({ ux: -dead.ux, uz: -dead.uz, len: 0 });
    const n = exits.length;
    const end = (e: RibbonExit, r: number, side: 1 | -1): [number, number] => [x + e.ux * e.len - e.uz * r * side, z + e.uz * e.len + e.ux * r * side];
    const at = (p: [number, number]): [number, number] => [x + p[0], z + p[1]];
    // pista: as bordas de cada saída e os cantos entre elas
    const pave: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const e = exits[k]!;
      const next = exits[(k + 1) % n]!;
      pave.push(end(e, a, -1), end(e, a, 1), at(miter(e, next, a)));
    }
    b.add(flat(pave, 0, edge), this.look.asphalt, { pos: [0, 0.002, 0] });
    // calçada e meio-fio entre cada par de saídas vizinhas
    const band = (e: RibbonExit, next: RibbonExit, r1: number, r2: number): [number, number][] => [end(e, r1, 1), at(miter(e, next, r1)), end(next, r1, -1), end(next, r2, -1), at(miter(e, next, r2)), end(e, r2, 1)];
    for (let k = 0; k < n; k++) {
      const e = exits[k]!;
      const next = exits[(k + 1) % n]!;
      b.add(flat(band(e, next, a, a + sw), WALK_H, edge), this.look.sidewalk);
      b.add(flat(band(e, next, a, a + CURB_W), CURB_H, edge), this.look.curb);
    }
    if (dead) {
      // toco: calçada de ponta a ponta atrás do centro
      const o = exits[1]!;
      const px = -o.uz;
      const pz = o.ux;
      const R = a + sw;
      const q = (r: number, t: number): [number, number] => [x + px * r + o.ux * t, z + pz * r + o.uz * t];
      b.add(flat([q(-R, 0), q(R, 0), q(R, sw), q(-R, sw)], WALK_H, edge), this.look.sidewalk);
      b.add(flat([q(-a, 0), q(a, 0), q(a, CURB_W), q(-a, CURB_W)], CURB_H, edge), this.look.curb);
    }
    if (!this.look.marks) return;
    // faixa central tracejada em cada saída (nas retas, no mesmo lugar das peças retas)
    for (const e of exits) {
      if (!e.len) continue;
      const ang = -Math.atan2(e.uz, e.ux);
      // reta: um traço no meio da meia-célula (como a peça reta); diagonal: dois ao longo da meia-diagonal
      const marks = e.len > cs * 0.6 ? [0.3, 0.75] : [0.5];
      for (const t of marks) b.box(cs * 0.2, 0.01, 0.07, PAINT, [x + e.ux * e.len * t, 0.014, z + e.uz * e.len * t], [0, ang, 0]);
    }
  }

  /**
   * Célula de passagem com saída pela quina (16/12, 2.0.9): o eixo é uma curva de Bézier da borda da saída `a`, pelo
   * centro, até a borda da saída `b`; a tangente nas pontas é a direção da saída, então a vizinha (reta ou diagonal)
   * encaixa sem quebra. Pista, calçada e meio-fio são faixas paralelas ao eixo, com o mesmo corte das peças retas; numa
   * diagonal reta a curva vira uma linha. Os traços da faixa central seguem o comprimento do eixo, no passo das retas.
   */
  private curveTile(b: PartBuilder, x: number, z: number, ea: RibbonExit, eb: RibbonExit, edge: number): void {
    const cs = this.cellSize;
    const sw = cs * SIDEWALK_FRAC;
    const a = cs / 2 - sw;
    const p0x = x + ea.ux * ea.len;
    const p0z = z + ea.uz * ea.len;
    const p2x = x + eb.ux * eb.len;
    const p2z = z + eb.uz * eb.len;
    const N = CURVE_SEG;
    // pontos do eixo, tangente unitária e comprimento acumulado
    const axis: { x: number; z: number; tx: number; tz: number; s: number }[] = [];
    let s = 0;
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      const u = 1 - t;
      const px = u * u * p0x + 2 * u * t * x + t * t * p2x;
      const pz = u * u * p0z + 2 * u * t * z + t * t * p2z;
      let tx = 2 * u * (x - p0x) + 2 * t * (p2x - x);
      let tz = 2 * u * (z - p0z) + 2 * t * (p2z - z);
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      if (k) s += Math.hypot(px - axis[k - 1]!.x, pz - axis[k - 1]!.z);
      axis.push({ x: px, z: pz, tx, tz, s });
    }
    // ponto do eixo deslocado `r` para o lado (normal +90° da tangente)
    const off = (p: (typeof axis)[number], r: number): [number, number] => [p.x - p.tz * r, p.z + p.tx * r];
    const strip = (r1: number, r2: number): [number, number][] => [...axis.map((p) => off(p, r1)), ...axis.map((p) => off(p, r2)).reverse()];
    b.add(flat(strip(-a, a), 0, edge), this.look.asphalt, { pos: [0, 0.002, 0] });
    for (const side of [-1, 1]) {
      b.add(flat(strip(side * a, side * (a + sw)), WALK_H, edge), this.look.sidewalk);
      b.add(flat(strip(side * a, side * (a + CURB_W)), CURB_H, edge), this.look.curb);
    }
    if (!this.look.marks) return;
    // faixa central: traços no passo das retas (dois por célula reta), centrados no comprimento do eixo
    const L = s;
    const n = Math.max(1, Math.round(L / (cs / 2)));
    for (let k = 0; k < n; k++) {
      const target = ((k + 0.5) / n) * L;
      let j = 1;
      while (j < N && axis[j]!.s < target) j++;
      const p = axis[j - 1]!;
      const q = axis[j]!;
      const f = (target - p.s) / Math.max(1e-6, q.s - p.s);
      const tx = p.tx + (q.tx - p.tx) * f;
      const tz = p.tz + (q.tz - p.tz) * f;
      b.box(cs * 0.2, 0.01, 0.07, PAINT, [p.x + (q.x - p.x) * f, 0.014, p.z + (q.z - p.z) * f], [0, -Math.atan2(tz, tx), 0]);
    }
  }

  /**
   * Boca de túnel (23/11) na borda da célula (cx, cy) voltada para (dx, dy), onde a estrada entra na montanha: portal
   * de concreto com o vão escuro e uma testeira que some dentro da rocha. Fica reta, na altura da pista, com a base
   * enterrada (24/12): assentada vértice por vértice, ela entortava na encosta.
   */
  private portal(cx: number, cy: number, dx: number, dy: number): THREE.BufferGeometry {
    const cs = this.cellSize;
    const ex = (cx + 0.5 + dx * 0.5) * cs;
    const ez = (cy + 0.5 + dy * 0.5) * cs;
    const b = new PartBuilder();
    if (this.look === EPOCH) epochTunnelPortal(b, ex, ez, dx, dy);
    else this.concretePortal(b, ex, ez, dx, dy);
    return b.build().translate(0, this.meshHeight(ex, ez) + LIFT, 0);
  }

  private concretePortal(b: PartBuilder, ex: number, ez: number, dx: number, dy: number): void {
    const cs = this.cellSize;
    const along = dx !== 0; // a estrada corre em x: o portal fica no plano yz
    const span = cs * 0.86;
    const H = 1.15;
    const t = 0.18;
    const sz = (a: number, c: number): [number, number, number] => (along ? [c, H, a] : [a, H, c]);
    // vão escuro (a entrada) e o teto do túnel recuado
    const [vx, , vz] = sz(span - 0.3, 0.04);
    b.box(vx, H - 0.15 + BURY, vz, '#0b0c0e', [ex + dx * 0.05, (H - 0.15 - BURY) / 2, ez + dy * 0.05]);
    // pilares, viga e testeira de concreto
    for (const side of [-1, 1]) {
      const o = (span / 2 - 0.08) * side;
      const [px, , pz] = sz(0.16, t + 0.06);
      b.box(px, H + BURY, pz, '#a7a39a', [ex + (along ? 0 : o), (H - BURY) / 2, ez + (along ? o : 0)]);
    }
    const [lx, , lz] = sz(span + 0.1, t + 0.1);
    b.box(lx, 0.22, lz, '#b9b5ab', [ex, H + 0.05, ez]);
    const [hx, , hz] = sz(span + 0.5, 0.5);
    b.box(hx, 0.9, hz, '#8e8a80', [ex + dx * 0.3, H + 0.55, ez + dy * 0.3]);
    // faixas amarelas e pretas na viga (aviso de altura)
    for (let k = -2; k <= 2; k++) {
      const o = k * (span / 6);
      const [sx, , szz] = sz(span / 12, t + 0.12);
      b.box(sx, 0.2, szz, k % 2 === 0 ? '#e0b43c' : '#1d1f22', [ex - dx * 0.02 + (along ? 0 : o), H + 0.05, ez - dy * 0.02 + (along ? o : 0)]);
    }
  }

  private tile(b: PartBuilder, cx: number, cy: number, c: { n: boolean; s: boolean; w: boolean; e: boolean }, d: { nw: boolean; ne: boolean; sw: boolean; se: boolean }): void {
    const cs = this.cellSize;
    const half = cs / 2;
    const x = (cx + 0.5) * cs;
    const z = (cy + 0.5) * cs;
    // placa de asfalto subdividida, montada no chão (y = 0); o `drape` a deita sobre o relevo
    const h = 0;
    b.add(new THREE.PlaneGeometry(cs, cs, PLATE_SEG, PLATE_SEG).rotateX(-Math.PI / 2), this.look.asphalt, { pos: [x, 0, z] });

    const sw = cs * SIDEWALK_FRAC;
    const top = h + 0.012;
    const walk = (w: number, dz: number, px: number, pz: number) => {
      b.box(w, 0.06, dz, this.look.sidewalk, [px, h + 0.03, pz]);
    };
    // calçadas e meio-fio nas bordas sem vizinha (comprimento total da borda)
    if (!c.n) {
      walk(cs, sw, x, z - half + sw / 2);
      b.box(cs, 0.07, 0.05, this.look.curb, [x, h + 0.035, z - half + sw]);
    }
    if (!c.s) {
      walk(cs, sw, x, z + half - sw / 2);
      b.box(cs, 0.07, 0.05, this.look.curb, [x, h + 0.035, z + half - sw]);
    }
    if (!c.w) {
      walk(sw, cs, x - half + sw / 2, z);
      b.box(0.05, 0.07, cs, this.look.curb, [x - half + sw, h + 0.035, z]);
    }
    if (!c.e) {
      walk(sw, cs, x + half - sw / 2, z);
      b.box(0.05, 0.07, cs, this.look.curb, [x + half - sw, h + 0.035, z]);
    }
    // cantos de calçada onde duas saídas vizinhas se encontram (curva, T e cruz)
    const corner = (sx: number, sz: number) => walk(sw, sw, x + sx * (half - sw / 2), z + sz * (half - sw / 2));
    if (c.n && c.w && !d.nw) corner(-1, -1);
    if (c.n && c.e && !d.ne) corner(1, -1);
    if (c.s && c.w && !d.sw) corner(-1, 1);
    if (c.s && c.e && !d.se) corner(1, 1);

    // pintura
    if (!this.look.marks) return;
    const exits = [c.n, c.s, c.w, c.e].filter(Boolean).length;
    const dashL = cs * 0.2;
    const dashW = 0.07;
    const dashNS = (dz: number) => b.box(dashW, 0.01, dashL, PAINT, [x, top, z + dz]);
    const dashWE = (dx: number) => b.box(dashL, 0.01, dashW, PAINT, [x + dx, top, z]);
    if (exits >= 3) {
      // faixas de pedestres em cada saída
      const lane = cs - 2 * sw - 0.16;
      const n = 5;
      const stripe = lane / (n * 2 - 1);
      const off = half - cs * 0.17;
      for (let k = 0; k < n; k++) {
        const t = -lane / 2 + stripe / 2 + k * stripe * 2;
        if (c.n) b.box(stripe, 0.01, cs * 0.16, PAINT, [x + t, top, z - off]);
        if (c.s) b.box(stripe, 0.01, cs * 0.16, PAINT, [x + t, top, z + off]);
        if (c.w) b.box(cs * 0.16, 0.01, stripe, PAINT, [x - off, top, z + t]);
        if (c.e) b.box(cs * 0.16, 0.01, stripe, PAINT, [x + off, top, z + t]);
      }
      return;
    }
    const q = cs * 0.25;
    if (exits === 0) return;
    const straightNS = c.n && c.s;
    const straightWE = c.w && c.e;
    if (straightNS) {
      dashNS(-q);
      dashNS(q);
    } else if (straightWE) {
      dashWE(-q);
      dashWE(q);
    } else {
      // curva ou fim de linha: um traço do centro para cada saída
      if (c.n) dashNS(-q);
      if (c.s) dashNS(q);
      if (c.w) dashWE(-q);
      if (c.e) dashWE(q);
    }
  }

  /**
   * Rodovia: pista dupla sem calçada. Nas retas, canteiro central de concreto, faixas tracejadas de cada lado, linhas
   * de borda e guard-rail onde não há vizinha; de tempos em tempos uma placa verde. Em curvas e cruzamentos fica só o
   * asfalto com as linhas de borda (o canteiro abre para o trevo).
   */
  private highwayTile(b: PartBuilder, cx: number, cy: number, c: { n: boolean; s: boolean; w: boolean; e: boolean }): void {
    const cs = this.cellSize;
    const half = cs / 2;
    const x = (cx + 0.5) * cs;
    const z = (cy + 0.5) * cs;
    const top = 0.014;
    b.add(new THREE.PlaneGeometry(cs, cs, PLATE_SEG, PLATE_SEG).rotateX(-Math.PI / 2), this.look.highway, { pos: [x, 0, z] });
    const straightNS = c.n && c.s && !c.w && !c.e;
    const straightWE = c.w && c.e && !c.n && !c.s;
    const endNS = !c.w && !c.e && (c.n || c.s);
    const endWE = !c.n && !c.s && (c.w || c.e);
    const ns = straightNS || endNS;
    const we = straightWE || endWE;
    // estrada principal de 1914: só a guia de pedra nas bordas
    if (!this.look.marks) {
      const e = half - 0.05;
      if (!c.n) b.box(cs, 0.05, 0.08, this.look.curb, [x, 0.025, z - e]);
      if (!c.s) b.box(cs, 0.05, 0.08, this.look.curb, [x, 0.025, z + e]);
      if (!c.w) b.box(0.08, 0.05, cs, this.look.curb, [x - e, 0.025, z]);
      if (!c.e) b.box(0.08, 0.05, cs, this.look.curb, [x + e, 0.025, z]);
      return;
    }
    // guard-rail e linha de borda nas bordas sem vizinha
    const rail = (horizontal: boolean, off: number) => {
      const len = cs;
      if (horizontal) {
        b.box(len, 0.05, 0.03, HW_RAIL, [x, 0.17, z + off]);
        for (const k of [-0.75, -0.25, 0.25, 0.75]) b.box(0.035, 0.18, 0.035, HW_RAIL, [x + k * half, 0.09, z + off]);
        b.box(len, 0.008, 0.05, HW_EDGE, [x, top, z + off * 0.86]);
      } else {
        b.box(0.03, 0.05, len, HW_RAIL, [x + off, 0.17, z]);
        for (const k of [-0.75, -0.25, 0.25, 0.75]) b.box(0.035, 0.18, 0.035, HW_RAIL, [x + off, 0.09, z + k * half]);
        b.box(0.05, 0.008, len, HW_EDGE, [x + off * 0.86, top, z]);
      }
    };
    const edge = half - 0.06;
    if (!c.n) rail(true, -edge);
    if (!c.s) rail(true, edge);
    if (!c.w) rail(false, -edge);
    if (!c.e) rail(false, edge);
    if (!ns && !we) return;
    // canteiro central de concreto (barreira baixa) e uma faixa tracejada em cada pista
    const dashL = cs * 0.22;
    if (ns) {
      b.box(0.14, 0.13, cs, HW_BARRIER, [x, 0.065, z]);
      b.box(0.07, 0.03, cs, '#d6d2c8', [x, 0.14, z]);
      for (const lane of [-1, 1]) for (const dz of [-0.25, 0.25]) b.box(0.05, 0.008, dashL, PAINT, [x + lane * cs * 0.26, top, z + dz * cs]);
    } else {
      b.box(cs, 0.13, 0.14, HW_BARRIER, [x, 0.065, z]);
      b.box(cs, 0.03, 0.07, '#d6d2c8', [x, 0.14, z]);
      for (const lane of [-1, 1]) for (const dx of [-0.25, 0.25]) b.box(dashL, 0.008, 0.05, PAINT, [x + dx * cs, top, z + lane * cs * 0.26]);
    }
    // placa verde de tempos em tempos, no canteiro (poste e painel)
    if ((cx * 7 + cy * 13) % 9 === 0) {
      const H = 1.05;
      b.box(0.06, H, 0.06, HW_RAIL, [x, H / 2, z]);
      if (ns) b.box(0.55, 0.3, 0.04, HW_SIGN, [x, H, z]);
      else b.box(0.04, 0.3, 0.55, HW_SIGN, [x, H, z]);
      if (ns) b.box(0.42, 0.03, 0.045, '#e9efe9', [x, H + 0.04, z]);
      else b.box(0.045, 0.03, 0.42, '#e9efe9', [x, H + 0.04, z]);
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    for (const m of [this.bulbs, this.pools]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.mesh.removeFromParent();
  }
}

let poolTex: THREE.Texture | null = null;
/** Mancha radial macia para a poça de luz no chão (gerada uma vez). */
function poolTexture(): THREE.Texture {
  if (poolTex) return poolTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  poolTex = new THREE.CanvasTexture(c);
  return poolTex;
}
