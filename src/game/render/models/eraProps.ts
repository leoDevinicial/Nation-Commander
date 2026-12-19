import * as THREE from 'three';
import type { BuildingType } from '../../../../shared/sim/config.ts';
import { eraAccentMaterial } from '../materials.ts';
import { sharedGeometry, sharedMaterial } from '../palette.ts';
import { buildDrone, type DroneParts } from './droneModel.ts';
import { HQ_ANCHORS, type EraAnchors } from './hq.ts';

/**
 * Peças que marcam a era de cada construção (lote 1, §3.1), por cima do modelo:
 * - Pós-Guerra Fria: radar giratório nas instalações militares e no QG;
 * - Era Digital: painéis solares nos telhados e torre de telecomunicação no QG e nas prefeituras;
 * - Futuro Próximo: faixa de LED na cor da facção no alto das paredes e um drone de vigilância
 *   pairando sobre o QG.
 * As peças das eras anteriores continuam (a nação evolui por camadas).
 */
export interface EraProps {
  group: THREE.Group;
  /** Partes animadas: o prato do radar gira; o drone circula, inclina nas curvas e gira as hélices. */
  radar: THREE.Object3D | null;
  drone: THREE.Object3D | null;
  droneParts: DroneParts | null;
}

// a bateria antiaérea tem radar próprio no modelo (13/12)
const RADAR_ON: BuildingType[] = ['hq', 'barracks', 'factory', 'tower', 'airbase', 'research_center'];
const SOLAR_ON: BuildingType[] = ['hq', 'barracks', 'factory', 'house', 'residential', 'warehouse', 'market', 'research_center', 'city_hall', 'rail_station', 'port', 'airbase'];
// o Centro de Comando já tem o mastro treliçado: na Era Digital ele ganha as antenas no próprio mastro (14/12)
const MAST_ON: BuildingType[] = ['city_hall'];

const steel = () => sharedMaterial('era-steel', () => new THREE.MeshStandardMaterial({ color: '#8e979f', roughness: 0.45, metalness: 0.75 }));
const dark = () => sharedMaterial('era-dark', () => new THREE.MeshStandardMaterial({ color: '#2b3137', roughness: 0.5, metalness: 0.5 }));
// células: azul-escuro fosco com um brilho de vidro (não espelho); moldura de alumínio por baixo aparece nas juntas
const panel = () => sharedMaterial('era-solar-cell', () => new THREE.MeshStandardMaterial({ color: '#1e3358', emissive: '#08142a', emissiveIntensity: 0.25, roughness: 0.32, metalness: 0.35 }));
const frame = () => sharedMaterial('era-solar-frame', () => new THREE.MeshStandardMaterial({ color: '#b4bcc3', roughness: 0.45, metalness: 0.6 }));
const white = () => sharedMaterial('era-white', () => new THREE.MeshStandardMaterial({ color: '#e7ebee', roughness: 0.5, metalness: 0.2 }));

const box = (k: string, w: number, h: number, d: number) => sharedGeometry(`era-box-${k}`, () => new THREE.BoxGeometry(w, h, d));

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Altura do telhado do modelo no ponto (x, z) do referencial do edifício, ou null fora do modelo. */
export type RoofSampler = (x: number, z: number) => number | null;

/** Lado da célula do mapa de alturas do telhado (unidades do modelo). */
const ROOF_CELL = 0.025;

/**
 * Amostrador de telhado contra as malhas do modelo (só o corpo, sem as peças de era). As peças de era se apoiam no
 * telhado real: o modelo de cada edifício tem forma e altura próprias (torres, platibandas, galpões menores que o
 * terreno), e a altura nominal do edifício deixava painéis e mastros flutuando.
 * 19/12: em vez de um raio por amostra (centenas de raios contra milhares de triângulos ao trocar de era), monta uma
 * vez um mapa de alturas: cada triângulo é rasterizado na grade de `ROOF_CELL`, e a célula guarda o ponto mais alto,
 * que é o que o raio de cima encontraria. Fora do modelo, null.
 */
export function roofSampler(root: THREE.Object3D): RoofSampler {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const meshes: { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position')) return;
    // invisível (ou dentro de algo invisível) não conta, como no raio
    for (let p: THREE.Object3D | null = mesh; p && p !== root.parent; p = p.parent) if (!p.visible) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(m));
    meshes.push({ geo: mesh.geometry, m });
  });
  if (meshes.length === 0 || box.isEmpty()) return () => null;
  const x0 = box.min.x;
  const z0 = box.min.z;
  const nx = Math.max(1, Math.ceil((box.max.x - x0) / ROOF_CELL) + 1);
  const nz = Math.max(1, Math.ceil((box.max.z - z0) / ROOF_CELL) + 1);
  const hmap = new Float32Array(nx * nz).fill(-Infinity);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (const { geo, m } of meshes) {
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex();
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      const ia = idx ? idx.getX(t) : t;
      const ib = idx ? idx.getX(t + 1) : t + 1;
      const ic = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(m);
      b.fromBufferAttribute(pos, ib).applyMatrix4(m);
      c.fromBufferAttribute(pos, ic).applyMatrix4(m);
      // projeção no plano xz: triângulo de pé (área nula) não tem topo
      const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(det) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / ROOF_CELL));
      const i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / ROOF_CELL));
      const k0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - z0) / ROOF_CELL));
      const k1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / ROOF_CELL));
      for (let k = k0; k <= k1; k++) {
        const pz = z0 + k * ROOF_CELL;
        for (let i = i0; i <= i1; i++) {
          const px = x0 + i * ROOF_CELL;
          const w1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / det;
          const w2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / det;
          const w3 = 1 - w1 - w2;
          if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
          const y = w1 * a.y + w2 * b.y + w3 * c.y;
          const j = k * nx + i;
          if (y > hmap[j]!) hmap[j] = y;
        }
      }
    }
  }
  return (x, z) => {
    const i = Math.round((x - x0) / ROOF_CELL);
    const k = Math.round((z - z0) / ROOF_CELL);
    if (i < 0 || k < 0 || i >= nx || k >= nz) return null;
    const y = hmap[k * nx + i]!;
    return y === -Infinity ? null : y;
  };
}

/** O ponto está num trecho plano de telhado: os vizinhos a `r` em volta ficam na mesma altura (nada de chaminé ou cumeeira). */
function flatAt(roofAt: RoofSampler, x: number, z: number, y: number, r: number, tol: number): boolean {
  for (const [dx, dz] of [
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ] as const) {
    const n = roofAt(x + dx, z + dz);
    if (n === null || Math.abs(n - y) > tol) return false;
  }
  return true;
}

/**
 * Ponto de telhado plano mais perto de (x, z), andando em direção ao centro (o canto pode cair fora do modelo). O trecho
 * precisa ser plano num raio `r` (a base da peça): sem isso o radar ia parar no topo da chaminé da fábrica.
 */
function roofNear(roofAt: RoofSampler, x: number, z: number, r = 0.25): { x: number; z: number; y: number } | null {
  // primeiro um trecho plano; sem nenhum (telhado em arco ou de duas águas), aceita inclinação suave. O topo de uma
  // chaminé nunca passa: em volta dele o telhado fica um metro ou mais abaixo
  for (const tol of [0.08, 0.3])
    for (let k = 0; k <= 10; k++) {
      const f = 1 - k * 0.1;
      const y = roofAt(x * f, z * f);
      if (y !== null && y > 0.2 && flatAt(roofAt, x * f, z * f, y, r, tol)) return { x: x * f, z: z * f, y };
    }
  return null;
}

// ------------------------------------------------------------------ painéis solares (19/12, refeitos)

/** Módulo fotovoltaico (largura × profundidade) e folga entre módulos: a moldura clara aparece nas juntas. */
const MOD_W = 0.3;
const MOD_D = 0.19;
const MOD_GAP = 0.018;

/**
 * Arranjo de `cols` × `rows` módulos deitado no plano local (x, z), com a face para +y: moldura de alumínio contínua por
 * baixo e uma placa de células por módulo, um pouco acima e menor. Visto de cima, lê como um painel de verdade (grade
 * de módulos com juntas claras), sem textura. Centro no meio do arranjo, base em y = 0.
 */
function solarArray(cols: number, rows: number): THREE.Group {
  const g = new THREE.Group();
  const w = cols * MOD_W + (cols + 1) * MOD_GAP;
  const d = rows * MOD_D + (rows + 1) * MOD_GAP;
  g.add(mesh(box(`pv-frame-${cols}x${rows}`, w, 0.03, d), frame(), 0, 0.015, 0));
  const cell = box('pv-cell', MOD_W, 0.012, MOD_D);
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const x = -w / 2 + MOD_GAP + MOD_W / 2 + i * (MOD_W + MOD_GAP);
      const z = -d / 2 + MOD_GAP + MOD_D / 2 + k * (MOD_D + MOD_GAP);
      g.add(mesh(cell, panel(), x, 0.034, z, false));
    }
  g.userData.size = [w, d];
  return g;
}

/**
 * Arranjo em cavalete sobre laje plana: inclinado `tilt` (borda de trás mais alta, face para −z), dois trilhos de base
 * apoiados na laje e pernas nos quatro cantos. `y` é a laje.
 */
function rackedArray(cols: number, rows: number, x: number, y: number, z: number, tilt: number): THREE.Group {
  const g = new THREE.Group();
  const a = solarArray(cols, rows);
  const [w, d] = a.userData.size as [number, number];
  const lift = 0.07;
  const rise = Math.sin(tilt) * d;
  const run = Math.cos(tilt) * d;
  a.position.set(0, lift + rise / 2, 0);
  a.rotation.x = -tilt;
  g.add(a);
  // trilhos de base (lastro) e pernas: a da frente curta, a de trás alcança a borda alta
  for (const xx of [-w * 0.38, w * 0.38]) {
    g.add(mesh(box(`pv-rail-${run.toFixed(2)}`, 0.035, 0.03, run + 0.08), frame(), xx, 0.015, 0, false));
    g.add(mesh(box('pv-leg-f', 0.025, lift, 0.025), dark(), xx, lift / 2, run / 2 - 0.02, false));
    g.add(mesh(box(`pv-leg-b-${rise.toFixed(2)}`, 0.025, lift + rise, 0.025), dark(), xx, (lift + rise) / 2, -run / 2 + 0.02, false));
  }
  g.position.set(x, y, z);
  return g;
}

/**
 * Arranjo rente a um telhado inclinado: apoiado no plano do telhado (y = y0 + gx·dx + gz·dz), a 4 cm dele, alinhado
 * às arestas do prédio. Como se faz em telhado de duas águas: o painel acompanha a água, sem cavalete.
 */
function flushArray(cols: number, rows: number, x: number, y: number, z: number, gx: number, gz: number): THREE.Group {
  const a = solarArray(cols, rows);
  const ex = new THREE.Vector3(1, gx, 0).normalize();
  const ez0 = new THREE.Vector3(0, gz, 1).normalize();
  const ey = new THREE.Vector3().crossVectors(ez0, ex).normalize();
  const ez = new THREE.Vector3().crossVectors(ex, ey).normalize();
  a.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez));
  a.position.set(x, y, z).addScaledVector(ey, 0.04);
  return a;
}

/**
 * Lugar para um arranjo de `w` × `d` centrado em (x, z): laje plana (`flat`) ou uma água de telhado plana e não muito
 * íngreme (`slope`, com o declive). Confere os cantos, o meio e uma margem em volta (nada de borda, cumeeira, torre ou
 * platibanda no meio do painel).
 */
function solarSpot(roof: RoofSampler, x: number, z: number, w: number, d: number): { y: number; gx: number; gz: number; flat: boolean } | null {
  const y0 = roof(x, z);
  if (y0 === null || y0 < 0.2) return null;
  const e = 0.08;
  const px = roof(x + e, z);
  const nx = roof(x - e, z);
  const pz = roof(x, z + e);
  const nz = roof(x, z - e);
  if (px === null || nx === null || pz === null || nz === null) return null;
  const gx = (px - nx) / (2 * e);
  const gz = (pz - nz) / (2 * e);
  // telhado íngreme demais (mais de ~40°) não recebe painel
  if (Math.hypot(gx, gz) > 0.85) return null;
  const m = 0.12;
  const hw = w / 2 + m;
  const hd = d / 2 + m;
  for (const [dx, dz] of [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
    [0, -hd],
    [0, hd],
    [-hw, 0],
    [hw, 0],
    [-hw / 2, 0],
    [hw / 2, 0],
  ] as const) {
    const y = roof(x + dx, z + dz);
    // o telhado segue o mesmo plano em toda a área (uma água só, sem degrau)
    if (y === null || Math.abs(y - (y0 + gx * dx + gz * dz)) > 0.035) return null;
  }
  const flat = Math.abs(gx) < 0.03 && Math.abs(gz) < 0.03;
  return { y: y0, gx, gz, flat };
}

/**
 * `ownSolar`: o modelo já traz painéis próprios (arquitetura evolutiva, estágio 4 ou 5) e a era não põe outros.
 * `anchors`: pontos do Centro de Comando do modelo em uso (os do Deserto, 19/12); sem eles, os de `HQ_ANCHORS`.
 */
export function buildEraProps(
  type: BuildingType,
  size: number,
  height: number,
  era: number,
  owner: number,
  roofAt: RoofSampler | null = null,
  ownSolar = false,
  anchors: EraAnchors | null = null,
): EraProps {
  const A = anchors ?? HQ_ANCHORS;
  const group = new THREE.Group();
  let radar: THREE.Object3D | null = null;
  let drone: THREE.Object3D | null = null;
  const half = size / 2;
  const top = height * 0.96;
  // sem amostrador (miniaturas): telhado plano na altura nominal, dentro de 3/4 do terreno
  const roof: RoofSampler = roofAt ?? ((x, z) => (Math.abs(x) <= half * 0.75 && Math.abs(z) <= half * 0.75 ? top : null));
  if (era >= 2 && RADAR_ON.includes(type)) {
    // mastro curto apoiado no telhado e prato parabólico que gira
    // Centro de Comando (14/12): o radar tem lugar desenhado no fundo da ala direita
    const at = type === 'hq' ? { x: A.radar[0], y: A.radar[1], z: A.radar[2] } : roofNear(roof, half * 0.55, -half * 0.55);
    if (at) {
      // escala com o edifício: em construções pequenas (torre, antiaérea) o prato não pode dominar o modelo
      const k = Math.max(0.55, Math.min(1, size / 6));
      const r = new THREE.Group();
      const mast = mesh(sharedGeometry('era-radar-mast', () => new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6)), steel(), at.x, at.y + 0.35 * k, at.z);
      mast.scale.setScalar(k);
      group.add(mast);
      const base = mesh(sharedGeometry('era-radar-base', () => new THREE.CylinderGeometry(0.14, 0.16, 0.06, 8)), dark(), at.x, at.y + 0.03, at.z);
      base.scale.setScalar(k);
      group.add(base);
      r.position.set(at.x, at.y + 0.75 * k, at.z);
      r.scale.setScalar(k);
      // prato parabólico aberto (as duas faces visíveis), inclinado para cima, com nervura e alimentador no foco
      const dish = mesh(
        sharedGeometry('era-radar-dish2', () => {
          const prof: THREE.Vector2[] = [];
          for (let i = 0; i <= 10; i++) {
            const rr = (i / 10) * 0.42;
            prof.push(new THREE.Vector2(rr, (rr * rr) / 0.9));
          }
          return new THREE.LatheGeometry(prof, 20).rotateX(Math.PI / 2);
        }),
        sharedMaterial('era-radar-white', () => new THREE.MeshStandardMaterial({ color: '#e7ebee', roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide })),
        0,
        0.05,
        0,
      );
      dish.rotation.x = -0.45;
      r.add(dish);
      r.add(mesh(sharedGeometry('era-radar-yoke', () => new THREE.BoxGeometry(0.08, 0.16, 0.08)), dark(), 0, -0.05, 0));
      const feed = mesh(sharedGeometry('era-radar-feed', () => new THREE.CylinderGeometry(0.02, 0.02, 0.36, 5).rotateX(Math.PI / 2)), dark(), 0, 0.14, 0.2);
      feed.rotation.x = -0.45;
      r.add(feed);
      group.add(r);
      radar = r;
    }
  }
  if (era >= 3 && type === 'hq') {
    // Centro de Comando: duas mesas de painéis no telhado da ala esquerda (lugar desenhado, entre as platibandas)
    for (const [x, y, z] of A.solar) group.add(rackedArray(3, 2, x, y, z, 0.38));
    // e antenas de setor (telefonia e enlace de dados) presas no alto do mastro treliçado
    const [mx, my, mz] = A.mastTop ?? [0, 0, 0];
    for (let i = 0; A.mastTop && i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const m = mesh(box('hq-sector', 0.08, 0.42, 0.14), white(), mx + Math.cos(a) * 0.16, my - 0.5, mz + Math.sin(a) * 0.16, false);
      m.rotation.y = -a;
      group.add(m);
    }
  }
  if (era >= 3 && SOLAR_ON.includes(type) && type !== 'hq' && size >= 2 && !ownSolar) {
    // arranjos de módulos em fileiras alinhadas: em laje plana, cavalete inclinado (face para −z); em telhado de duas
    // águas, rente à água. Procura pela grade do telhado, de trás para a frente, e só aceita trecho de um plano só com
    // margem em volta; os arranjos não se encostam e ficam na mesma fileira quando cabem.
    const want = Math.max(2, Math.min(4, Math.round(size / 1.6)));
    const cols = size >= 3 ? 3 : 2;
    const rows_ = 2;
    const w = cols * MOD_W + (cols + 1) * MOD_GAP;
    const d = rows_ * MOD_D + (rows_ + 1) * MOD_GAP;
    const tilt = 0.34;
    const lim = half * 0.82;
    const gap = 0.14;
    // a água voltada para a câmera e o sol (face para +z, o telhado desce para +z) ou laje plana; a água de trás não
    // recebe painel (de verdade ninguém põe painel na face sem sol)
    const usable = (sp: { gz: number; gx: number; flat: boolean } | null) => !!sp && (sp.flat || (sp.gz <= 0.02 && Math.abs(sp.gx) < 0.35));
    // em cada fileira (z), quantos arranjos cabem lado a lado e centrados no telhado
    type Row = { z: number; xs: number[]; spots: NonNullable<ReturnType<typeof solarSpot>>[] };
    const rowAt = (z: number): Row | null => {
      for (let k = want; k >= 1; k--) {
        const span = k * w + (k - 1) * gap;
        if (span > lim * 2) continue;
        // centro da fileira: o meio do prédio, ou um pouco para o lado se algo (torre, claraboia) estiver no meio
        for (const off of [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5]) {
          const xs = Array.from({ length: k }, (_, i) => off + (i - (k - 1) / 2) * (w + gap));
          if (xs.some((x) => Math.abs(x) + w / 2 > lim)) continue;
          const spots = xs.map((x) => solarSpot(roof, x, z, w, d));
          if (spots.every(usable)) return { z, xs, spots: spots as Row['spots'] };
        }
      }
      return null;
    };
    const rows: Row[] = [];
    for (let z = -lim + d / 2; z <= lim - d / 2; z += 0.1) {
      const r = rowAt(z);
      if (r) rows.push(r);
    }
    // a fileira com mais arranjos, a mais perto do meio do telhado em caso de empate; uma segunda fileira se ainda
    // faltar e couber sem encostar (cavalete: espaço para a sombra da de trás)
    const pick: Row[] = [];
    // laje: perto do meio; água inclinada: mais para baixo (perto do beiral), longe das claraboias e da cumeeira
    const score = (r: Row) => r.xs.length * 10 + (r.spots[0]!.flat ? -Math.abs(r.z) * 2 : r.z * 1.5);
    for (const r of [...rows].sort((p, q) => score(q) - score(p))) {
      if (pick.length === 0) pick.push(r);
      else if (pick[0]!.xs.length < want && Math.abs(r.z - pick[0]!.z) > d + 0.3 && r.xs.length >= pick[0]!.xs.length) {
        pick.push(r);
        break;
      }
    }
    for (const r of pick)
      r.xs.forEach((x, i) => {
        const sp = r.spots[i]!;
        group.add(sp.flat ? rackedArray(cols, rows_, x, sp.y, r.z, tilt) : flushArray(cols, rows_, x, sp.y, r.z, sp.gx, sp.gz));
      });
  }
  if (era >= 3 && MAST_ON.includes(type)) {
    // torre de telecomunicação treliçada com antenas, apoiada no telhado
    const at = roofNear(roof, -half * 0.6, -half * 0.5);
    if (at) {
      const h = 3.2;
      group.add(mesh(sharedGeometry('era-mast', () => new THREE.CylinderGeometry(0.06, 0.16, h, 4, 1, true)), steel(), at.x, at.y + h / 2, at.z));
      group.add(mesh(box('mast-foot', 0.36, 0.06, 0.36), dark(), at.x, at.y + 0.03, at.z));
      for (const y of [0.55, 0.75, 0.92]) group.add(mesh(box('mast-ant', 0.12, 0.42, 0.12), white(), at.x + 0.12, at.y + h * y, at.z, false));
      group.add(
        mesh(sharedGeometry('era-mast-light', () => new THREE.SphereGeometry(0.07, 6, 4)), sharedMaterial('era-beacon', () => new THREE.MeshBasicMaterial({ color: '#ff4a3a' })), at.x, at.y + h + 0.05, at.z, false),
      );
    }
  }
  if (era >= 4 && type === 'hq') {
    // Centro de Comando: faixas de LED desenhadas sob as cornijas das alas e na torre de operações
    const led = eraAccentMaterial(owner, 4);
    for (const [x, y, z, l, rot] of A.led) {
      const m = mesh(box(`led-${l.toFixed(2)}`, l, 0.045, 0.03), led, x, y, z, false);
      m.rotation.y = rot;
      group.add(m);
    }
  } else if (era >= 4 && size >= 2 && type !== 'farm') {
    // faixa de LED na cor da facção, rente às paredes reais do modelo (medidas pelo telhado), logo abaixo da borda
    const led = eraAccentMaterial(owner, 4);
    const edge = (dx: number, dz: number): number => {
      let last = 0;
      for (let k = 1; k <= 40; k++) {
        const d = (k / 40) * half * 1.2;
        if (roof(dx * d, dz * d) === null) break;
        last = d;
      }
      return last;
    };
    const ex = Math.min(edge(1, 0), edge(-1, 0));
    const ez = Math.min(edge(0, 1), edge(0, -1));
    const wallTop = Math.min(...[roof(ex * 0.9, 0), roof(-ex * 0.9, 0), roof(0, ez * 0.9), roof(0, -ez * 0.9)].map((y) => y ?? top));
    if (ex > 0.3 && ez > 0.3 && wallTop > 0.5) {
      const y = wallTop * 0.88;
      for (const [x, z, l, rot] of [
        [0, ez + 0.012, ex * 2, 0],
        [0, -ez - 0.012, ex * 2, 0],
        [ex + 0.012, 0, ez * 2, Math.PI / 2],
        [-ex - 0.012, 0, ez * 2, Math.PI / 2],
      ] as const) {
        const m = mesh(box(`led-${l.toFixed(2)}`, l, 0.045, 0.03), led, x, y, z, false);
        m.rotation.y = rot;
        group.add(m);
      }
    }
  }
  if (era >= 4 && type === 'hq') {
    // drone de vigilância: casco facetado, câmera, braços e rotores com protetor (droneModel.ts)
    const parts = buildDrone(owner);
    const d = parts.group;
    d.userData.drone = parts;
    if (A.drone) d.position.set(...A.drone);
    else d.position.set(0, height + 2.2, 0);
    group.add(d);
    drone = d;
  }
  return { group, radar, drone, droneParts: drone ? (drone.userData.drone as DroneParts) : null };
}
