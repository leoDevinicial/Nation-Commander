import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

// texturas de brilho são desenhadas em canvas (não existe no Node): aqui basta uma textura vazia
vi.mock("../game/render/textures.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../game/render/textures.ts")>()),
  glowTexture: () => new THREE.Texture(),
  streakTexture: () => new THREE.Texture(),
}));
import { BUILDINGS } from "../../shared/sim/config.ts";
import { BuildingVisual } from "../game/render/BuildingVisuals.ts";
import { FireLayer } from "../game/render/FireLayer.ts";
import { UnitVisual, WRECK_SINK } from "../game/render/UnitVisuals.ts";
import { BuildingCollapse } from "../game/render/vfx/Collapse.ts";
import { findFireAnchors } from "../game/render/vfx/fireAnchors.ts";
import { FLARE_PRESETS } from "../game/render/vfx/LensFlares.ts";
import { ParticleField } from "../game/render/vfx/ParticleField.ts";
import { RubbleField } from "../game/render/vfx/RubbleField.ts";

/** Altura da superfície do modelo logo abaixo de (x, z), olhando de cima. */
function surfaceBelow(targets: THREE.Object3D, x: number, z: number): number {
  const ray = new THREE.Raycaster(
    new THREE.Vector3(x, 60, z),
    new THREE.Vector3(0, -1, 0),
  );
  return ray.intersectObject(targets, true)[0]?.point.y ?? 0;
}

const visual = (type: keyof typeof BUILDINGS, id = 77) => {
  const v = new BuildingVisual(id, type, 0, true, {
    center: new THREE.Vector2(0, 0),
    cellSize: 2,
    mapWidth: 64,
  });
  v.group.updateMatrixWorld(true);
  return v;
};

describe("fogo apoiado na superfície (16/12)", () => {
  it("em todo tipo de prédio, cada foco nasce numa superfície do modelo, nunca no ar", () => {
    for (const type of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[]) {
      const v = visual(type);
      const an = v.fireAnchors()!;
      expect(an.length, type).toBeGreaterThan(0);
      const parts = v.bodyParts;
      for (const a of an) {
        const below = surfaceBelow(parts, a.x, a.z);
        // o foco está na superfície que se vê de cima (ou no piso da base, para quem não tem telhado)
        expect(
          a.y - below,
          `${type} (${a.x.toFixed(2)}, ${a.z.toFixed(2)})`,
        ).toBeLessThan(0.06);
      }
    }
  });

  it("o método antigo (altura fixa do tipo) deixava a chama muito acima do QG; o novo não", () => {
    const v = visual("hq");
    // antigo: 82–97% da altura do tipo num disco em volta do centro
    const oldY = v.roofHeight * 0.9;
    const off = v.footprint * 0.3;
    expect(oldY - surfaceBelow(v.bodyParts, off, 0)).toBeGreaterThan(1);
    for (const a of v.fireAnchors()!)
      expect(a.y).toBeLessThanOrEqual(
        surfaceBelow(v.bodyParts, a.x, a.z) + 0.06,
      );
  });

  it("determinístico pelo prédio e puxado para o lado dos golpes", () => {
    const a = visual("residential", 5).fireAnchors();
    const b = visual("residential", 5).fireAnchors();
    expect(b).toEqual(a);
    const parts = visual("factory", 9).bodyParts;
    const east = findFireAnchors(parts, new THREE.Vector3(), 6, 4, 9, 0);
    const west = findFireAnchors(parts, new THREE.Vector3(), 6, 4, 9, Math.PI);
    expect(east[0]!.x).toBeGreaterThan(west[0]!.x);
  });

  it("o incêndio usa os pontos dados e os segue quando eles se movem", () => {
    const scene = new THREE.Scene();
    const fires = new FireLayer(scene, "basic", 0);
    const cam = new THREE.PerspectiveCamera();
    const anchors = [{ x: 0.5, y: 2, z: 0 }];
    const site = { id: 1, x: 10, z: 10, size: 4, height: 6, level: 1, anchors };
    const baseY = () => {
      const f = fires as unknown as {
        flameAttr: { base: { array: Float32Array } };
        flames: { count: number };
      };
      expect(f.flames.count).toBeGreaterThan(0);
      return f.flameAttr.base.array[1]!;
    };
    for (let i = 0; i < 60; i++) fires.update(1 / 30, [site], cam, 0);
    expect(Math.abs(baseY() - 2)).toBeLessThan(0.3);
    anchors[0]!.y = 0.4;
    fires.update(1 / 30, [site], cam, 0);
    expect(Math.abs(baseY() - 0.4)).toBeLessThan(0.3);
    fires.dispose();
  });

  it("fogo no chão se apoia no que existe embaixo (monte, carcaça, terreno)", () => {
    const scene = new THREE.Scene();
    const fires = new FireLayer(scene, "basic", 0);
    const cam = new THREE.PerspectiveCamera();
    let ground = 1.5;
    fires.support = () => ground;
    fires.ignite(0, 0, "vehicle", 30, 1, 0.55);
    const minBase = () => {
      const f = fires as unknown as {
        flameAttr: { base: { array: Float32Array } };
        flames: { count: number };
      };
      let m = Infinity;
      for (let i = 0; i < f.flames.count; i++)
        m = Math.min(m, f.flameAttr.base.array[i * 4 + 1]!);
      return m;
    };
    for (let i = 0; i < 60; i++) fires.update(1 / 30, [], cam, 0);
    expect(minBase()).toBeGreaterThan(1.4);
    // a carcaça afundou: o fogo desce para o chão (nada fica no ar)
    ground = 0;
    for (let i = 0; i < 30; i++) fires.update(1 / 30, [], cam, 0);
    expect(minBase()).toBeLessThan(0.3);
    fires.dispose();
  });

  it("desabamento: um ponto do telhado desce com a queda e deixa de existir no fim", () => {
    const v = visual("barracks", 3);
    const rest = v.fireAnchors()![0]!;
    const { model, extras, dir, height } = v.detachForCollapse();
    const col = new BuildingCollapse({
      id: 3,
      x: 0,
      z: 0,
      size: v.footprint,
      height,
      dir,
      model,
      extras,
      rubble: new RubbleField(),
    });
    const out = { x: 0, y: 0, z: 0 };
    expect(col.follow(rest, out)).toBe(true);
    expect(out.y).toBeCloseTo(rest.y, 1);
    for (let i = 0; i < 90; i++) col.update(1 / 60);
    col.follow(rest, out);
    expect(out.y).toBeLessThan(rest.y - 0.3);
    for (let i = 0; i < 600; i++) col.update(1 / 60);
    expect(col.progress).toBe(1);
    expect(col.follow(rest, out)).toBe(false);
    col.dispose();
  });

  it("a carcaça do veículo fica no chão enquanto o fogo dela queima", () => {
    const u = new UnitVisual(1, "tank", 0, true);
    expect(u.wreckTop).toBe(0);
    u.beginDeath();
    let t = 0;
    while (u.updateDeath(0.1)) t += 0.1;
    expect(t).toBeGreaterThan(WRECK_SINK);
    const w = new UnitVisual(2, "tank", 0, true);
    w.beginDeath();
    for (let i = 0; i < 100; i++) w.updateDeath(0.1);
    expect(w.wreckTop).toBeGreaterThan(0.3);
    u.dispose();
    w.dispose();
  });
});

describe("destruição mexe no ar e flare de explosão (16/12)", () => {
  it("o golpe de ar empurra para fora a fumaça perto e não mexe na longe", () => {
    const f = new ParticleField("smoke", 16);
    const base = {
      y: 1,
      life: 5,
      s0: 1,
      s1: 2,
      r: 0.5,
      g: 0.5,
      b: 0.5,
      alpha: 1,
      drag: 0,
    };
    f.emit({ ...base, x: 1, z: 0 });
    f.emit({ ...base, x: 40, z: 0 });
    f.impulse(0, 1, 0, 5, 2);
    const st = (f as unknown as { state: Float32Array }).state;
    const STRIDE = st.length / 16;
    expect(st[3]!).toBeGreaterThan(0.5);
    expect(st[STRIDE + 3]!).toBe(0);
    f.dispose();
  });

  it("perfil de flare de explosão: curto, discreto e com poucos reflexos", () => {
    const b = FLARE_PRESETS.blast;
    expect(b.ghosts.length).toBeLessThanOrEqual(2);
    expect(b.glare.size).toBeLessThan(FLARE_PRESETS.silo.glare.size);
    expect(b.release).toBeGreaterThan(FLARE_PRESETS.space.release);
  });
});
