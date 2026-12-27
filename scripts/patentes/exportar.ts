/**
 * Exporta modelos do jogo, montados e parados, para as insígnias das patentes (`forjar.py`, Blender).
 * Uso: npx tsx scripts/patentes/exportar.ts <pasta>   (gera <nome>.bin: 6 floats por vértice = posição + cor linear)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import type { UnitType } from '../../shared/sim/config.ts';
import { stillMachineGun } from '../../src/game/render/mgRig.ts';
import { airshipModel } from '../../src/game/render/models/epochAirship.ts';
import { turretOf } from '../../src/game/render/models/epochBattleship.ts';
import { COAST_1939, epochCoastGun16 } from '../../src/game/render/models/epochCoastGun16.ts';
import { coastStill } from '../../src/game/render/models/epochCoastGun.ts';
import { buildFortress } from '../../src/game/render/models/epochFortress.ts';
import { v2Model } from '../../src/game/render/models/epochRocket.ts';
import { setEpochArmies } from '../../src/game/render/models/epochSoldier.ts';
import { buildSnipe } from '../../src/game/render/models/epochAircraft.ts';
import type { AircraftBuild } from '../../src/game/render/models/aircraft.ts';
import { buildingModel } from '../../src/game/render/models/buildingModels.ts';
import type { ModelLayers } from '../../src/game/render/models/kit.ts';
import { missileModel } from '../../src/game/render/models/military.ts';
import { springStation } from '../../src/game/render/models/springStation.ts';
import { towedClassic, towedModern, type TowedGun } from '../../src/game/render/models/towedGuns.ts';
import { platePose } from '../../src/game/render/models/trackLoop.ts';
import { unitModel } from '../../src/game/render/models/unitModels.ts';

const out = process.argv[2]!;
mkdirSync(out, { recursive: true });
type V3 = [number, number, number];
const M = new THREE.MeshBasicMaterial();

function geo(g: THREE.Object3D, b: THREE.BufferGeometry | undefined, at: V3 = [0, 0, 0]): THREE.Mesh | null {
  if (!b?.getAttribute('position')?.count) return null;
  const m = new THREE.Mesh(b, M);
  m.position.set(...at);
  g.add(m);
  return m;
}
function add(g: THREE.Object3D, l: ModelLayers, at: V3 = [0, 0, 0]): void {
  for (const k of ['body', 'accent', 'glass'] as const) {
    const m = geo(g, l[k], at);
    if (m) m.userData.k = k;
  }
}
const sub = (g: THREE.Object3D, at: V3, z = 0, y = 0): THREE.Group => {
  const s = new THREE.Group();
  s.position.set(...at);
  s.rotation.order = 'YZX';
  s.rotation.set(0, y, z);
  g.add(s);
  return s;
};

function save(name: string, g: THREE.Object3D): void {
  g.updateMatrixWorld(true);
  const data: number[] = [];
  const v = new THREE.Vector3();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const b = (o.geometry as THREE.BufferGeometry).index ? (o.geometry as THREE.BufferGeometry).toNonIndexed() : (o.geometry as THREE.BufferGeometry);
    const [p, c] = [b.getAttribute('position'), b.getAttribute('color')];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const k = o.userData.k;
      data.push(v.x, v.y, v.z, ...(c && k !== 'accent' ? [c.getX(i), c.getY(i), c.getZ(i)] : k === 'glass' ? [0.02, 0.02, 0.02] : [0.5, 0.5, 0.5]));
    }
  });
  writeFileSync(`${out}/${name}.bin`, Buffer.from(new Float32Array(data).buffer));
  const box = new THREE.Box3().setFromObject(g);
  console.log(name.padEnd(12), String(data.length / 18).padStart(6), 'tri', box.min.toArray().map((x) => x.toFixed(2)).join(','), '|', box.max.toArray().map((x) => x.toFixed(2)).join(','));
}

function unit(type: UnitType, era: number, owner?: number): THREE.Group {
  const g = new THREE.Group();
  const m = unitModel(type, era, owner);
  add(g, m.hull);
  if (m.turret) add(g, m.turret, m.turretPivot);
  for (const n of m.guns ?? []) add(sub(g, [0, 1, 2].map((i) => m.turretPivot[i]! + n.pivot[i]!) as V3, n.elev), n.layers);
  for (const t of m.battery?.mounts ?? []) {
    const part = turretOf(m.battery!, t);
    const house = sub(g, t.at, 0, t.rest);
    add(house, part.house);
    add(sub(house, m.battery!.gunPivot, m.battery!.elev.fire * 0.5), part.guns);
  }
  for (const l of m.motion.treads?.links ?? []) {
    geo(g, l.top);
    geo(g, l.bottom);
  }
  const loop = m.motion.treads?.loop;
  const at = { x: 0, y: 0, angle: 0 };
  if (loop)
    for (const s of [-1, 1])
      for (let i = 0; i < loop.path.count; i++) {
        platePose(loop.path, i, 0, at);
        geo(sub(g, [at.x, at.y, s * loop.z], at.angle), loop.plate);
      }
  for (const w of m.motion.wheels) for (const a of w.at) geo(g, w.geo, a);
  if (m.mg)
    for (const p of stillMachineGun(m.mg)) {
      const s = new THREE.Group();
      add(s, p.layers);
      s.applyMatrix4(p.matrix);
      g.add(s);
    }
  return g;
}
function gun(t: TowedGun, fired: boolean, elev?: number): THREE.Group {
  const g = new THREE.Group();
  add(g, t.base);
  if (t.foot) add(g, t.foot.layers, [0, fired ? 0 : t.foot.travel, 0]);
  for (const r of t.trails) {
    const [y, z] = fired ? r.fired : r.travel;
    add(sub(g, r.hinge, z, y), r.layers);
  }
  if (!fired || !t.wheels.aside) t.wheels.tires.forEach((w, i) => geo(g, w, [t.wheels.axle[0], t.wheels.axle[1] + (fired ? t.wheels.raise : 0), (i ? 1 : -1) * t.wheels.z]));
  const up = sub(g, t.upper.pivot, 0, fired ? 0 : -t.upper.travel);
  add(up, t.upper.layers);
  const cr = sub(up, t.cradle.pivot, elev ?? (fired ? t.cradle.fired : t.cradle.travel));
  add(cr, t.cradle.layers);
  add(cr, t.barrel.layers);
  return g;
}
const plane = (a: AircraftBuild): THREE.Group => {
  const g = new THREE.Group();
  add(g, a.layers);
  for (const p of a.parts) if (!/gear|door|ramp/i.test(p.role)) add(g, p.layers, p.pivot);
  return g;
};
const one = (l: ModelLayers): THREE.Group => {
  const g = new THREE.Group();
  add(g, l);
  return g;
};

setEpochArmies(['W1-FRA', 'W2-FRA']);
save('ft17', unit('tank', 1, 0));
save('vickers', unit('machine_gun', 1, 0));
save('vickersarma', one(unitModel('machine_gun', 1, 0).mg!.gun));
save('minas', unit('battleship', 1, 0));
save('cerco', gun(unitModel('towed_artillery', 1, 0).towed!.gun, true));
save('pershing', unit('tank', 1, 1));
save('rei', unit('battleship', 1, 1));
save('lefh', gun(unitModel('towed_artillery', 1, 1).towed!.gun, true));
save('zepelim', one(airshipModel().hull));
save('b17', plane(buildFortress()));
save('snipe', plane(buildSnipe()));
save('v2', one(v2Model()));
save('missil', one(missileModel(2)));
save('d30', gun(towedClassic(), true, 0));
save('m777', gun(towedModern(), true));
save('m777reto', gun(towedModern(), true, 0));
save('m777cano', one(towedModern().barrel.layers));
{
  const t = unitModel('towed_artillery', 3).towed!;
  const g = unit('towed_artillery', 3);
  const car = gun(t.gun, false);
  car.rotation.y = t.gun.travelYaw;
  car.updateMatrix();
  const eye = new THREE.Vector3(...t.gun.hitch).applyMatrix4(car.matrix);
  car.position.set(t.pintle[0] - eye.x, t.pintle[1] - eye.y, t.pintle[2] - eye.z);
  g.add(car);
  save('comboio', g);
}
{
  const g = one(coastStill(COAST_1939, 0.35));
  save('costa', g);
  const tubo = one(COAST_1939.cradle());
  add(tubo, COAST_1939.tube());
  save('costacano', tubo);
  const c = one(epochCoastGun16().base);
  add(c, coastStill(COAST_1939, 0.35));
  save('costabase', c);
}
const building = (t: Parameters<typeof buildingModel>[0], era = 1) => {
  const m = buildingModel(t, 1, null, null, null, era);
  const g = one(m.base);
  if (m.detail) add(g, m.detail);
  if (m.moving) add(g, m.moving.layers, m.moving.pivot);
  return g;
};
save('torre', building('tower'));
{
  const g = new THREE.Group();
  geo(g, buildingModel('tower').base.glass);
  save('torrejanela', g);
}
save('ourico', building('tank_trap'));
{
  const s = springStation();
  const g = new THREE.Group();
  geo(g, s.body);
  geo(g, s.accent);
  save('fonte', g);
}
