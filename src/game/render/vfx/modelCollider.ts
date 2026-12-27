import * as THREE from 'three';

/**
 * Colisor de raios de um prédio (16/12). O `Raycaster` do three.js testa todos os triângulos de cada malha atravessada:
 * num modelo de ~6 mil triângulos, um estágio de dano (50–100 raios) chegava a 37 ms e a grade de alturas a 34 ms,
 * e a destruição engasgava. Aqui os triângulos ficam, no mundo, numa grade 3D uniforme; o raio anda célula a célula
 * (Amanatides–Woo) e só testa os triângulos das células por onde passa, parando no primeiro acerto.
 *
 * Montado uma vez por modelo (o prédio não se move). Só visual: dano, fogo e apoio dos pedaços.
 */
export interface ColliderHit {
  /** Distância ao longo do raio. */
  t: number;
  point: THREE.Vector3;
  /** Normal da face no mundo (sem orientação garantida: vire contra o raio se precisar). */
  normal: THREE.Vector3;
  /** Claridade da face (cor do vértice; 0,5 sem cor). */
  lum: number;
}

const EPS = 1e-7;

export class ModelCollider {
  /** Vértices dos triângulos (9 por triângulo), normais (3) e claridade (1). */
  private readonly tri: Float32Array;
  private readonly nrm: Float32Array;
  private readonly lum: Float32Array;
  private readonly min = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly cell = new THREE.Vector3();
  private readonly dims: [number, number, number];
  /** Células: início e quantidade na lista de índices. */
  private readonly start: Uint32Array;
  private readonly count: Uint32Array;
  private readonly items: Uint32Array;
  /** Carimbo por triângulo: o mesmo triângulo em várias células é testado uma vez por raio. */
  private readonly stamp: Uint32Array;
  private ray = 0;
  readonly triangles: number;

  private constructor(tri: Float32Array, nrm: Float32Array, lum: Float32Array) {
    this.tri = tri;
    this.nrm = nrm;
    this.lum = lum;
    const n = (this.triangles = tri.length / 9);
    const box = new THREE.Box3();
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tri.length; i++) {
      const v = tri[i]!;
      const k = i % 3;
      if (v < lo[k]!) lo[k] = v;
      if (v > hi[k]!) hi[k] = v;
    }
    box.min.fromArray(lo);
    box.max.fromArray(hi);
    if (n === 0) box.set(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
    box.expandByScalar(0.01);
    this.min.copy(box.min);
    box.getSize(this.size);
    // células de ~0,45 mundo, no máximo 24 por eixo
    const d = (s: number) => Math.max(1, Math.min(24, Math.ceil(s / 0.45)));
    this.dims = [d(this.size.x), d(this.size.y), d(this.size.z)];
    this.cell.set(this.size.x / this.dims[0], this.size.y / this.dims[1], this.size.z / this.dims[2]);
    const cells = this.dims[0] * this.dims[1] * this.dims[2];
    this.count = new Uint32Array(cells);
    this.start = new Uint32Array(cells);
    this.stamp = new Uint32Array(n);
    // duas passadas: conta e depois preenche (cada triângulo em todas as células da sua caixa, guardada entre uma e outra)
    const [X, Y, Z] = this.dims;
    const reach = new Uint8Array(n * 6);
    const [lx, ly, lz] = [this.min.x, this.min.y, this.min.z];
    const [sx, sy, sz] = [this.cell.x, this.cell.y, this.cell.z];
    const at = (v: number, low: number, step: number, dim: number): number => {
      const c = Math.floor((v - low) / step);
      return c < 0 ? 0 : c >= dim ? dim - 1 : c;
    };
    const count = this.count;
    for (let i = 0; i < n; i++) {
      const o = i * 9;
      const r = i * 6;
      const x0 = (reach[r] = at(Math.min(tri[o]!, tri[o + 3]!, tri[o + 6]!), lx, sx, X));
      const x1 = (reach[r + 1] = at(Math.max(tri[o]!, tri[o + 3]!, tri[o + 6]!), lx, sx, X));
      const y0 = (reach[r + 2] = at(Math.min(tri[o + 1]!, tri[o + 4]!, tri[o + 7]!), ly, sy, Y));
      const y1 = (reach[r + 3] = at(Math.max(tri[o + 1]!, tri[o + 4]!, tri[o + 7]!), ly, sy, Y));
      const z0 = (reach[r + 4] = at(Math.min(tri[o + 2]!, tri[o + 5]!, tri[o + 8]!), lz, sz, Z));
      const z1 = (reach[r + 5] = at(Math.max(tri[o + 2]!, tri[o + 5]!, tri[o + 8]!), lz, sz, Z));
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) count[(z * Y + y) * X + x]!++;
    }
    let acc = 0;
    for (let c = 0; c < cells; c++) {
      this.start[c] = acc;
      acc += count[c]!;
    }
    const items = (this.items = new Uint32Array(acc));
    const next = this.start.slice();
    for (let i = 0; i < n; i++) {
      const r = i * 6;
      for (let z = reach[r + 4]!; z <= reach[r + 5]!; z++)
        for (let y = reach[r + 2]!; y <= reach[r + 3]!; y++)
          for (let x = reach[r]!; x <= reach[r + 1]!; x++) items[next[(z * Y + y) * X + x]!++] = i;
    }
  }

  /** Junta os triângulos de todas as malhas de `root` no espaço do mundo (atualiza as matrizes antes). */
  static from(root: THREE.Object3D): ModelCollider {
    root.updateWorldMatrix(true, true);
    // conta antes para reservar o espaço certo (27/12: as listas que cresciam custavam a maior parte da montagem)
    let count = 0;
    root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      const pos = mesh.isMesh && mesh.geometry ? mesh.geometry.getAttribute('position') : null;
      if (pos) count += Math.floor((mesh.geometry.index?.count ?? pos.count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
    });
    const tri = new Float32Array(count * 9);
    const lums = new Float32Array(count);
    let n = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const geo = mesh.geometry;
      const pos = geo.getAttribute('position');
      if (!pos) return;
      const col = geo.getAttribute('color');
      const index = geo.index;
      const total = index ? index.count : pos.count;
      const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
      const copies = inst ? inst.count : 1;
      const m = new THREE.Matrix4();
      const im = new THREE.Matrix4();
      for (let k = 0; k < copies; k++) {
        m.copy(mesh.matrixWorld);
        if (inst) m.multiply((inst.getMatrixAt(k, im), im));
        const e = m.elements;
        for (let i = 0; i + 2 < total; i += 3) {
          const ia = index ? index.getX(i) : i;
          for (let k3 = 0; k3 < 3; k3++) {
            const v = index ? index.getX(i + k3) : i + k3;
            const x = pos.getX(v);
            const y = pos.getY(v);
            const z = pos.getZ(v);
            const o = n * 9 + k3 * 3;
            tri[o] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
            tri[o + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
            tri[o + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
          }
          lums[n++] = col ? 0.3 * col.getX(ia) + 0.59 * col.getY(ia) + 0.11 * col.getZ(ia) : 0.5;
        }
      }
    });
    const nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const o = i * 9;
      a.set(tri[o + 3]! - tri[o]!, tri[o + 4]! - tri[o + 1]!, tri[o + 5]! - tri[o + 2]!);
      b.set(tri[o + 6]! - tri[o]!, tri[o + 7]! - tri[o + 1]!, tri[o + 8]! - tri[o + 2]!);
      a.cross(b).normalize();
      nrm[i * 3] = a.x;
      nrm[i * 3 + 1] = a.y;
      nrm[i * 3 + 2] = a.z;
    }
    return new ModelCollider(tri, nrm, lums);
  }

  /** Primeiro triângulo no raio (origem e direção no mundo; a direção precisa ser unitária), até `far`. */
  raycast(o: THREE.Vector3, d: THREE.Vector3, far: number, out?: ColliderHit): ColliderHit | null {
    if (!this.triangles) return null;
    // entra na caixa da grade
    let t0 = 0;
    let t1 = far;
    for (let a = 0; a < 3; a++) {
      const oa = o.getComponent(a);
      const da = d.getComponent(a);
      const lo = this.min.getComponent(a);
      const hi = lo + this.size.getComponent(a);
      if (Math.abs(da) < EPS) {
        if (oa < lo || oa > hi) return null;
        continue;
      }
      let ta = (lo - oa) / da;
      let tb = (hi - oa) / da;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) return null;
    }
    const [X, Y, Z] = this.dims;
    const cell = [0, 0, 0];
    const step = [0, 0, 0];
    const tMax = [0, 0, 0];
    const tDelta = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const p = o.getComponent(a) + d.getComponent(a) * t0;
      const cs = this.cell.getComponent(a);
      const lo = this.min.getComponent(a);
      const dimA = this.dims[a]!;
      cell[a] = Math.max(0, Math.min(dimA - 1, Math.floor((p - lo) / cs)));
      const da = d.getComponent(a);
      if (da > EPS) {
        step[a] = 1;
        tMax[a] = (lo + (cell[a]! + 1) * cs - o.getComponent(a)) / da;
        tDelta[a] = cs / da;
      } else if (da < -EPS) {
        step[a] = -1;
        tMax[a] = (lo + cell[a]! * cs - o.getComponent(a)) / da;
        tDelta[a] = -cs / da;
      } else {
        step[a] = 0;
        tMax[a] = Infinity;
        tDelta[a] = Infinity;
      }
    }
    const stampId = ++this.ray;
    let best = Infinity;
    let bestI = -1;
    for (;;) {
      const c = (cell[2]! * Y + cell[1]!) * X + cell[0]!;
      const s = this.start[c]!;
      const e = s + this.count[c]!;
      for (let k = s; k < e; k++) {
        const i = this.items[k]!;
        if (this.stamp[i] === stampId) continue;
        this.stamp[i] = stampId;
        const t = this.hitTri(i, o, d);
        if (t >= 0 && t < best && t <= far) {
          best = t;
          bestI = i;
        }
      }
      // o acerto mais perto já está antes da saída desta célula: acabou
      const exit = Math.min(tMax[0]!, tMax[1]!, tMax[2]!);
      if (bestI >= 0 && best <= exit) break;
      if (exit > t1) break;
      const a = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
      cell[a]! += step[a]!;
      if (cell[a]! < 0 || cell[a]! >= (a === 0 ? X : a === 1 ? Y : Z)) break;
      tMax[a]! += tDelta[a]!;
    }
    if (bestI < 0) return null;
    const h = out ?? { t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), lum: 0.5 };
    h.t = best;
    h.point.copy(o).addScaledVector(d, best);
    h.normal.set(this.nrm[bestI * 3]!, this.nrm[bestI * 3 + 1]!, this.nrm[bestI * 3 + 2]!);
    h.lum = this.lum[bestI]!;
    return h;
  }

  /** Möller–Trumbore, dois lados; -1 sem acerto. */
  private hitTri(i: number, o: THREE.Vector3, d: THREE.Vector3): number {
    const T = this.tri;
    const k = i * 9;
    const ax = T[k]!,
      ay = T[k + 1]!,
      az = T[k + 2]!;
    const e1x = T[k + 3]! - ax,
      e1y = T[k + 4]! - ay,
      e1z = T[k + 5]! - az;
    const e2x = T[k + 6]! - ax,
      e2y = T[k + 7]! - ay,
      e2z = T[k + 8]! - az;
    const px = d.y * e2z - d.z * e2y,
      py = d.z * e2x - d.x * e2z,
      pz = d.x * e2y - d.y * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < EPS) return -1;
    const inv = 1 / det;
    const tx = o.x - ax,
      ty = o.y - ay,
      tz = o.z - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) return -1;
    const qx = ty * e1z - tz * e1y,
      qy = tz * e1x - tx * e1z,
      qz = tx * e1y - ty * e1x;
    const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (v < 0 || u + v > 1) return -1;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return t > EPS ? t : -1;
  }
}
