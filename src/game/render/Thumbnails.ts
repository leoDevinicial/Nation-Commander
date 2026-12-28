import { cellPixels, SheetCutter, shotsNow } from './thumbSheet.ts';
import type { EpochStyle } from './models/europeHomes.ts';
import { stillMachineGun } from './mgRig.ts';
import * as THREE from 'three';
import { BUILDINGS, UNITS, type BuildingType, type UnitType } from '../../../shared/sim/config.ts';
import { animRestPivot, buildingModel } from './models/buildingModels.ts';
import { turretOf } from './models/epochBattleship.ts';
import { epochArmyOf } from './models/epochSoldier.ts';
import { stillSoldiers } from './models/soldiers.ts';
import { citizenModel, recruitModel, unitModel, unitModelKey } from './models/unitModels.ts';
import type { ModelLayers } from './models/kit.ts';
import { platePose } from './models/trackLoop.ts';
import { factionColor } from './palette.ts';

/** Chave de miniatura: tipo de edifício, de unidade, ou 'citizen' / 'recruit'. */
export type ThumbKey = BuildingType | UnitType | 'citizen' | 'recruit';

const SIZE = 160;
const plateAt = { x: 0, y: 0, angle: 0 };

type AddLayers = (group: THREE.Group, l: ModelLayers, at?: [number, number, number]) => void;

/**
 * Peças de uma tropa em repouso (casco, torre, canos, casulo, esteiras, rodas e soldados com a arma à frente), para as
 * miniaturas e o ícone da placa. `solo` deixa só o primeiro soldado da esquadra.
 */
function unitPieces(g: THREE.Group, type: UnitType, add: AddLayers, body: THREE.Material, solo: boolean, owner?: number): void {
  const m = unitModel(type, 1, owner);
  add(g, m.hull);
  if (m.turret) add(g, m.turret, m.turretPivot);
  for (const gun of m.guns ?? []) {
    // canos: peças próprias presas à torre, com a elevação do modelo
    const mount = new THREE.Group();
    mount.position.set(m.turretPivot[0] + gun.pivot[0], m.turretPivot[1] + gun.pivot[1], m.turretPivot[2] + gun.pivot[2]);
    mount.rotation.z = gun.elev;
    add(mount, gun.layers);
    g.add(mount);
  }
  for (const t of m.battery?.mounts ?? []) {
    // encouraçado: as torres na posição de repouso
    const part = turretOf(m.battery!, t);
    const house = new THREE.Group();
    house.position.set(...t.at);
    house.rotation.y = t.rest;
    add(house, part.house);
    const guns = new THREE.Group();
    guns.position.set(...m.battery!.gunPivot);
    guns.rotation.z = m.battery!.elev.rest;
    add(guns, part.guns);
    house.add(guns);
    g.add(house);
  }
  if (m.ramp) {
    const ramp = new THREE.Group();
    ramp.position.set(...m.ramp.hinge);
    ramp.rotation.z = m.ramp.up;
    add(ramp, m.ramp.layers);
    g.add(ramp);
  }
  if (m.pod) {
    // casulo de foguetes erguido, como no disparo
    const pod = new THREE.Group();
    pod.position.set(m.turretPivot[0] + m.pod.hinge[0], m.turretPivot[1] + m.pod.hinge[1], m.turretPivot[2] + m.pod.hinge[2]);
    pod.rotation.z = m.pod.raised * 0.7;
    add(pod, m.pod.layers);
    g.add(pod);
  }
  if (m.towed) {
    // Obuseiro Rebocado: a peça engatada atrás do caminhão, na pose de marcha (olhal no gancho)
    const gun = m.towed.gun;
    const car = new THREE.Group();
    car.rotation.y = gun.travelYaw;
    add(car, gun.base);
    if (gun.foot) {
      const foot = new THREE.Group();
      foot.position.y = gun.foot.travel;
      add(foot, gun.foot.layers);
      car.add(foot);
    }
    for (const t of gun.trails) {
      const tr = new THREE.Group();
      tr.position.set(...t.hinge);
      tr.rotation.order = 'YZX';
      tr.rotation.y = t.travel[0];
      tr.rotation.z = t.travel[1];
      add(tr, t.layers);
      car.add(tr);
    }
    gun.wheels.tires.forEach((geo, i) => {
      const w = new THREE.Mesh(geo, body);
      w.position.set(gun.wheels.axle[0], gun.wheels.axle[1], (i === 0 ? -1 : 1) * gun.wheels.z);
      car.add(w);
    });
    const upper = new THREE.Group();
    upper.position.set(...gun.upper.pivot);
    upper.rotation.y = -gun.upper.travel;
    add(upper, gun.upper.layers);
    const cradle = new THREE.Group();
    cradle.position.set(...gun.cradle.pivot);
    cradle.rotation.z = gun.cradle.travel;
    add(cradle, gun.cradle.layers);
    add(cradle, gun.barrel.layers);
    upper.add(cradle);
    car.add(upper);
    car.updateMatrix();
    const eye = new THREE.Vector3(...gun.hitch).applyMatrix4(car.matrix);
    car.position.set(m.towed.pintle[0] - eye.x, m.towed.pintle[1] - eye.y, m.towed.pintle[2] - eye.z);
    g.add(car);
  }
  // peças animadas em repouso: esteiras, rodas e pernas
  const still = (geo: THREE.BufferGeometry, at: [number, number, number] = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geo, body);
    mesh.position.set(...at);
    g.add(mesh);
  };
  for (const l of m.motion.treads?.links ?? []) {
    still(l.top);
    still(l.bottom);
  }
  const loop = m.motion.treads?.loop;
  if (loop)
    for (const s of [-1, 1])
      for (let i = 0; i < loop.path.count; i++) {
        platePose(loop.path, i, 0, plateAt);
        const p = new THREE.Mesh(loop.plate, body);
        p.position.set(plateAt.x, plateAt.y, s * loop.z);
        p.rotation.z = plateAt.angle;
        g.add(p);
      }
  for (const w of m.motion.wheels) for (const at of w.at) still(w.geo, at);
  // Equipe de Metralhadora: a arma montada no tripé diz mais que os dois soldados
  if (m.mg) {
    for (const p of stillMachineGun(m.mg)) {
      const sub = new THREE.Group();
      add(sub, p.layers);
      sub.applyMatrix4(p.matrix);
      g.add(sub);
    }
    return;
  }
  // soldados parados, com a arma à frente
  for (const p of stillSoldiers(solo && m.motion.soldiers ? { ...m.motion.soldiers, soldiers: m.motion.soldiers.soldiers.slice(0, 1) } : m.motion.soldiers)) {
    const sub = new THREE.Group();
    add(sub, p.layers);
    sub.applyMatrix4(p.matrix);
    g.add(sub);
  }
}

/** Miniaturas por quadro: poucas de cada vez, para a geração nunca segurar um quadro. */
const THUMBS_PER_FRAME = 4;
/** Lado da folha: as miniaturas se juntam nela e voltam da placa numa leitura só (28/12; antes, uma leitura cada uma). */
const SHEET = 4;
let thumbUrls: string[] = [];

const nextFrame = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => ok()));

/** PNG do canvas sem segurar o laço (o navegador codifica fora dele); sem `toBlob`, cai no `toDataURL`. */
const encode = (canvas: HTMLCanvasElement): Promise<string> =>
  new Promise((ok) => {
    if (typeof canvas.toBlob !== 'function' || typeof URL.createObjectURL !== 'function') {
      ok(canvas.toDataURL('image/png'));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        ok(canvas.toDataURL('image/png'));
        return;
      }
      const url = URL.createObjectURL(blob);
      thumbUrls.push(url);
      ok(url);
    }, 'image/png');
  });

/** Copia os pixels do alvo para o canvas; `cell` é o quadrado dentro de uma folha de `sheet` por lado. */
const blit = (canvas: HTMLCanvasElement, px: Uint8Array, size: number, cell = 0, sheet = 1): void => {
  // na CPU de propósito: com o canvas na placa de vídeo, virar PNG pararia o jogo à espera dela
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.createImageData(size, size);
  cellPixels(img.data, px, size, cell, sheet);
  ctx.putImageData(img, 0, 0);
};

/**
 * Miniaturas 3D dos botões do HUD, renderizadas uma vez por partida com os próprios modelos do
 * jogo (mesmo nível de detalhe do preset), na cor da facção do jogador. Usa o renderizador da
 * partida com um alvo fora da tela — sem abrir um segundo contexto WebGL — e devolve imagens PNG
 * que os botões mostram como imagem comum.
 * 19/12: poucas por quadro e leitura dos pixels sem esperar a placa de vídeo (antes, as 69 de uma vez seguravam a
 * entrada na partida por centenas de milissegundos). As imagens são as mesmas.
 * 28/12: `rush` diz se a cena ainda está coberta; depois de aberta, é uma por quadro. O PNG sai de um Web Worker.
 */
export async function renderThumbnails(renderer: THREE.WebGLRenderer, slot: number, alive: () => boolean = () => true, epoch: EpochStyle | null = null, rush: () => boolean = () => true): Promise<Partial<Record<ThumbKey, string>>> {
  const out: Partial<Record<ThumbKey, string>> = {};
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const sheet = new THREE.WebGLRenderTarget(SIZE * SHEET, SIZE * SHEET, { depthBuffer: false });
  sheet.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.initRenderTarget(sheet);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#dfe9f2', '#4a4436', 1.6));
  const sun = new THREE.DirectionalLight('#fff2dc', 2.4);
  sun.position.set(4, 7, 5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  const mats = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }),
    accent: new THREE.MeshStandardMaterial({ color: factionColor(slot), roughness: 0.55, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: '#4d6270', roughness: 0.2, metalness: 0.6, emissive: '#0f1d26' }),
  };

  const add = (group: THREE.Group, l: ModelLayers, at?: [number, number, number]) => {
    for (const [geo, m] of [
      [l.body, mats.body],
      [l.accent, mats.accent],
      [l.glass, mats.glass],
    ] as const) {
      if (!geo.getAttribute('position')) continue;
      const mesh = new THREE.Mesh(geo, m);
      if (at) mesh.position.set(...at);
      group.add(mesh);
    }
  };

  // a fila: cada item monta o modelo só na hora de fotografar
  const shots: [ThumbKey, () => THREE.Group][] = [];
  for (const type of Object.keys(BUILDINGS) as BuildingType[]) {
    shots.push([
      type,
      () => {
        const m = buildingModel(type, 1, null, epoch, epoch ? { stage: 2, style: { f: 0, r: 0, p: 0 } } : null, epoch ? (epochArmyOf(slot)?.war ?? 1) : 1);
        const g = new THREE.Group();
        add(g, m.base);
        if (m.detail) add(g, m.detail);
        if (m.ground) add(g, m.ground);
        if (m.still) add(g, m.still);
        if (m.moving) add(g, m.moving.layers, m.moving.pivot);
        if (m.anims) m.anims.forEach((x, i) => add(g, x.layers, animRestPivot(m.anims!, i)));
        for (const h of m.hatch ?? []) add(g, h.layers, h.pivot);
        if (m.pump) {
          add(g, m.pump.crank, m.pump.crankPivot);
          add(g, m.pump.rod, m.pump.rodPivot);
        }
        // ninho de metralhadora: a arma montada lá dentro (na partida, vem com a dupla)
        const mg = type === 'mg_nest' ? unitModel('machine_gun', 1, slot).mg : undefined;
        for (const p of mg ? stillMachineGun(mg) : []) {
          const sub = new THREE.Group();
          add(sub, p.layers);
          sub.applyMatrix4(p.matrix);
          sub.position.y += 0.1;
          g.add(sub);
        }
        return g;
      },
    ]);
  }
  for (const type of Object.keys(UNITS) as UnitType[]) {
    if (UNITS[type].epochOnly && !epoch) continue;
    shots.push([
      type,
      () => {
        const g = new THREE.Group();
        unitPieces(g, type, (to, l, at) => add(to, l, at), mats.body, false, slot);
        // frente (+x) virada para a câmera
        g.rotation.y = -0.35;
        return g;
      },
    ]);
  }
  for (const [key, make] of [
    ['citizen', () => citizenModel(epoch !== null)],
    ['recruit', () => recruitModel(slot)],
  ] as const) {
    shots.push([
      key,
      () => {
        const g = new THREE.Group();
        add(g, make());
        g.rotation.y = -0.6;
        return g;
      },
    ]);
  }

  // fotografa uma miniatura e a cola na folha (o mesmo alvo pode ser reusado em seguida, os comandos andam em ordem)
  const at = new THREE.Vector2();
  const shoot = (group: THREE.Group, cell: number): void => {
    scene.add(group);
    // enquadra pelo volume do modelo, vista de três quartos de cima (como a câmera do jogo)
    const box = new THREE.Box3().setFromObject(group);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const dir = new THREE.Vector3(1.05, 0.95, 1.25).normalize();
    const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.02;
    camera.position.copy(sphere.center).addScaledVector(dir, dist);
    camera.lookAt(sphere.center);
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.copyTextureToTexture(rt.texture, sheet.texture, null, at.set((cell % SHEET) * SIZE, Math.floor(cell / SHEET) * SIZE));
    scene.remove(group);
  };

  const reads: Promise<void>[] = [];
  let keys: ThumbKey[] = [];
  const cutter = new SheetCutter(() => new Worker(new URL('./thumbs.worker.ts', import.meta.url), { type: 'module' }));
  try {
    for (let i = 0, n = 0; i < shots.length; i += n) {
      if (i > 0) await nextFrame();
      if (!alive()) break;
      n = shotsNow(rush(), THUMBS_PER_FRAME, keys.length, SHEET * SHEET);
      const prev = { target: renderer.getRenderTarget(), toneMapping: renderer.toneMapping, autoClear: renderer.autoClear };
      const clear = new THREE.Color();
      renderer.getClearColor(clear);
      const prevAlpha = renderer.getClearAlpha();
      try {
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.autoClear = false;
        for (const [key, make] of shots.slice(i, i + n)) {
          shoot(make(), keys.length);
          keys.push(key);
        }
        if (keys.length === SHEET * SHEET || i + n >= shots.length) {
          const full = keys;
          keys = [];
          const side = SIZE * SHEET;
          const px = new Uint8Array(side * side * 4);
          reads.push(
            renderer.readRenderTargetPixelsAsync(sheet, 0, 0, side, side, px).then(async () => {
              const urls = await cutter.cut(px, SIZE, SHEET, full.length);
              if (urls) {
                for (const [cell, key] of full.entries()) out[key] = urls[cell]!;
                return;
              }
              // sem o worker (navegador antigo): a folha vira imagem na página, aos poucos
              for (const [cell, key] of full.entries()) {
                if (cell && (!rush() || cell % THUMBS_PER_FRAME === 0)) await nextFrame();
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = SIZE;
                blit(canvas, px, SIZE, cell, SHEET);
                out[key] = await encode(canvas);
              }
            }),
          );
        }
      } finally {
        renderer.setRenderTarget(prev.target);
        renderer.toneMapping = prev.toneMapping;
        renderer.autoClear = prev.autoClear;
        renderer.setClearColor(clear, prevAlpha);
      }
    }
    await Promise.all(reads);
  } finally {
    cutter.close();
    rt.dispose();
    sheet.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }
  return out;
}

/** Solta as imagens da partida anterior (chamado quando um conjunto novo de miniaturas substitui o velho). */
export function releaseThumbnails(keep: Partial<Record<string, string>>): void {
  const live = new Set(Object.values(keep));
  const old = thumbUrls.filter((u) => !live.has(u));
  thumbUrls = thumbUrls.filter((u) => live.has(u));
  for (const u of old) URL.revokeObjectURL(u);
}

const ICON = 128;
/** Pela chave do modelo: na Grande Guerra, a mesma tropa muda de farda com o país. */
const icons = new Map<string, HTMLCanvasElement>();
/** Ícones pedidos à placa de vídeo e ainda não lidos (null = a leitura falhou: sem ícone para o tipo). */
const pendingIcons = new Map<string, Promise<void> | null>();

/**
 * Ícone da placa da tropa (2.5.5): silhueta clara do próprio modelo vista de lado, frente para a direita (um soldado só
 * nas esquadras), num cinza de luz suave e sem a cor da nação. Renderizado uma vez por tipo com o renderizador da
 * partida, num alvo fora da tela.
 * 19/12: os pixels são lidos sem esperar a placa de vídeo; até chegarem (um ou dois quadros), devolve null e a placa
 * desenha sem o ícone, redesenhando quando ele chega.
 */
export function unitIcon(renderer: THREE.WebGLRenderer, type: UnitType, owner?: number): HTMLCanvasElement | null {
  const key = unitModelKey(type, 1, owner);
  const hit = icons.get(key);
  if (hit) return hit;
  if (pendingIcons.has(key)) return null;
  const rt = new THREE.WebGLRenderTarget(ICON, ICON, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#6a6e74', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(2, 6, 5);
  scene.add(sun);
  const mat = new THREE.MeshLambertMaterial({ color: '#b9bec4' });
  const g = new THREE.Group();
  const add: AddLayers = (to, l, at) => {
    for (const geo of [l.body, l.accent, l.glass]) {
      if (!geo.getAttribute('position')) continue;
      const mesh = new THREE.Mesh(geo, mat);
      if (at) mesh.position.set(...at);
      to.add(mesh);
    }
  };
  unitPieces(g, type, add, mat, true, owner);
  scene.add(g);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  // de lado (frente +x à direita), um pouco de cima; ortográfica para a silhueta não deformar
  const half = Math.max(size.x, size.y * 1.05, size.z * 0.6) * 0.56;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 100);
  camera.position.copy(center).add(new THREE.Vector3(0.12, 0.22, 1).normalize().multiplyScalar(20));
  camera.lookAt(center);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ICON;
  const prev = { target: renderer.getRenderTarget(), toneMapping: renderer.toneMapping, autoClear: renderer.autoClear };
  const clear = new THREE.Color();
  renderer.getClearColor(clear);
  const prevAlpha = renderer.getClearAlpha();
  const px = new Uint8Array(ICON * ICON * 4);
  let read: Promise<unknown>;
  try {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    read = renderer.readRenderTargetPixelsAsync(rt, 0, 0, ICON, ICON, px);
  } catch (err) {
    rt.dispose();
    mat.dispose();
    throw err;
  } finally {
    renderer.setRenderTarget(prev.target);
    renderer.toneMapping = prev.toneMapping;
    renderer.autoClear = prev.autoClear;
    renderer.setClearColor(clear, prevAlpha);
  }
  const job = read
    .then(() => {
      blit(canvas, px, ICON);
      icons.set(key, canvas);
      pendingIcons.delete(key);
    })
    .catch((err: unknown) => {
      pendingIcons.set(key, null);
      console.warn('Ícone da placa indisponível', type, err);
    })
    .finally(() => {
      rt.dispose();
      mat.dispose();
    });
  pendingIcons.set(key, job);
  return null;
}
