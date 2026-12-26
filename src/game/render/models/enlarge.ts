import * as THREE from 'three';
import type { ModelLayers } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import type { UnitModel } from './unitModels.ts';

/**
 * Veículos de terra da Grande Guerra maiores (26/12, pedido do responsável: "manter o design, mas aumentar o tamanho").
 * O desenho é o mesmo, em cada peça e proporção; só a escala muda. Tudo o que o modelo mede cresce junto (pivôs, bocas,
 * rodas, esteira, reboque), então a animação, a poeira, o clarão e o contato com o chão continuam no lugar. Só visual: o
 * raio da tropa na simulação, o alcance e a velocidade são os de antes.
 */
export const EPOCH_VEHICLE_SIZE = 1.3;

/** Amplia o modelo `m` (recém-montado). As geometrias são dele; pontos e medidas viram cópias, porque muitos são constantes do arquivo do veículo. */
export function enlarge(m: UnitModel, k: number): void {
  const done = new Set<THREE.BufferGeometry>();
  const geo = (g: THREE.BufferGeometry | null | undefined) => {
    if (!g || done.has(g) || !g.getAttribute('position')) return;
    done.add(g);
    g.scale(k, k, k);
  };
  const lay = (l: ModelLayers | null | undefined) => {
    if (l) for (const g of [l.body, l.accent, l.glass]) geo(g);
  };
  const x = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k];
  lay(m.hull);
  lay(m.turret);
  m.turretPivot = x(m.turretPivot);
  m.muzzle = x(m.muzzle);
  m.exhaust = m.exhaust && x(m.exhaust);
  m.guns = m.guns?.map((g) => (lay(g.layers), { ...g, pivot: x(g.pivot), muzzle: x(g.muzzle), recoil: g.recoil * k }));
  if (m.pod) {
    lay(m.pod.layers);
    m.pod = { ...m.pod, hinge: x(m.pod.hinge), tubes: m.pod.tubes.map(x) };
  }
  m.glow = m.glow?.map((g) => ({ ...g, at: x(g.at), r: g.r * k }));
  m.launchers = m.launchers?.map(x);
  if (m.driver) {
    const d = m.driver;
    m.driver = { ...d, hip: x(d.hip), scale: d.scale * k, control: { ...d.control, at: x(d.control.at), r: d.control.r * k }, gear: d.gear && { at: x(d.gear.at), r: d.gear.r * k } };
  }
  let t = m.motion.treads;
  if (t) {
    t = { ...t, pitch: t.pitch * k, gauge: t.gauge * k, width: t.width * k, length: t.length * k };
    t.links = t.links.map((l) => (geo(l.top), geo(l.bottom), { ...l, z: l.z * k }));
    if (t.loop) {
      const { path, plate, z } = t.loop;
      geo(plate);
      t.loop = { plate, z: z * k, path: { ...path, pts: path.pts.map(([a, b]) => [a * k, b * k] as const), acc: path.acc.map((a) => a * k), length: path.length * k, pitch: path.pitch * k } };
    }
  }
  m.motion = { ...m.motion, treads: t, wheels: m.motion.wheels.map((w) => (geo(w.geo), { ...w, at: w.at.map(x), r: w.r * k })) };
  if (m.towed) {
    const g = m.towed.gun;
    for (const l of [g.base, g.foot?.layers, g.upper.layers, g.cradle.layers, g.barrel.layers, g.ammo, ...g.trails.map((a) => a.layers)]) lay(l);
    const w = g.wheels;
    w.tires.forEach(geo);
    m.towed = {
      ...m.towed,
      pintle: x(m.towed.pintle),
      tailgate: x(m.towed.tailgate),
      gun: {
        ...g,
        foot: g.foot && { ...g.foot, travel: g.foot.travel * k },
        wheels: { ...w, axle: x(w.axle), r: w.r * k, w: w.w * k, z: w.z * k, raise: w.raise * k, aside: w.aside && [w.aside[0] * k, w.aside[1] * k] },
        lift: g.lift && g.lift * k,
        trails: g.trails.map((a) => ({ ...a, hinge: x(a.hinge), stow: a.stow && a.stow * k })),
        upper: { ...g.upper, pivot: x(g.upper.pivot) },
        cradle: { ...g.cradle, pivot: x(g.cradle.pivot) },
        barrel: { ...g.barrel, muzzle: x(g.barrel.muzzle), recoil: g.barrel.recoil * k },
        hitch: x(g.hitch),
        stations: g.stations.map(([a, b, yaw]) => [a * k, b * k, yaw]),
      },
    };
  }
  m.size = k;
}
