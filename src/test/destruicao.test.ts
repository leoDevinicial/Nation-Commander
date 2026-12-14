import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { RubbleField } from "../game/render/vfx/RubbleField.ts";
import { BuildingCollapse, ruinGeometry } from "../game/render/vfx/Collapse.ts";
import { rngOf } from "../game/render/buildingDamage.ts";

const gray = new THREE.Color(0.5, 0.5, 0.5);
/** Posição do pedaço `i` (lida da matriz da instância). */
function at(f: RubbleField, i: number): THREE.Vector3 {
  const m = new THREE.Matrix4();
  f.mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m);
}

describe("pedaços com física", () => {
  it("caem, quicam cada vez mais baixo e param no chão", () => {
    const f = new RubbleField(8);
    f.spawn(
      { x: 0, y: 4, z: 0, vx: 1, vy: 0, vz: 0, size: 0.3, color: gray },
      rngOf(1),
    );
    const peaks: number[] = [];
    let prevY = 4;
    let rising = false;
    let peak = 0;
    for (let k = 0; k < 400; k++) {
      f.update(1 / 60, () => 0);
      const y = at(f, 0).y;
      if (y > prevY && !rising) {
        rising = true;
        peak = y;
      }
      if (rising) peak = Math.max(peak, y);
      if (rising && y < prevY) {
        peaks.push(peak);
        rising = false;
      }
      prevY = y;
      expect(y).toBeGreaterThan(-0.01);
    }
    // quicou ao menos uma vez, cada quique abaixo do anterior, e parou perto do chão
    expect(peaks.length).toBeGreaterThan(0);
    for (let i = 1; i < peaks.length; i++)
      expect(peaks[i]!).toBeLessThan(peaks[i - 1]!);
    expect(peaks[0]!).toBeLessThan(4 * 0.2);
    expect(at(f, 0).y).toBeLessThan(0.3);
    // andou para o lado (velocidade inicial) mas o atrito o segurou
    expect(at(f, 0).x).toBeGreaterThan(0.3);
    expect(at(f, 0).x).toBeLessThan(3);
  });

  it("fica no telhado em que cai e some depois do tempo de repouso", () => {
    const f = new RubbleField(4);
    const roof = (x: number) => (Math.abs(x) < 1 ? 2 : 0);
    f.spawn(
      { x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 0, size: 0.3, color: gray, rest: 1 },
      rngOf(2),
    );
    for (let k = 0; k < 180; k++) f.update(1 / 60, roof);
    expect(at(f, 0).y).toBeGreaterThan(1.95);
    expect(f.active).toBe(1);
    for (let k = 0; k < 60 * 6; k++) f.update(1 / 60, roof);
    expect(f.active).toBe(0);
  });

  it("cheio, reaproveita o mais antigo", () => {
    const f = new RubbleField(3);
    for (let i = 0; i < 5; i++)
      f.spawn({ x: i, y: 1, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2, color: gray });
    f.update(1 / 60, () => 0);
    expect(f.active).toBe(3);
  });
});

describe("desabamento", () => {
  function scene(dir: number | null) {
    const model = new THREE.Group();
    model.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(3, 3, 3),
        new THREE.MeshStandardMaterial({ color: "#8899aa" }),
      ),
    );
    const rubble = new RubbleField(120);
    const dust: number[] = [];
    const c = new BuildingCollapse({
      id: 31,
      x: 10,
      z: 10,
      size: 4,
      height: 3,
      dir,
      model,
      extras: [],
      rubble,
      dust: (x) => dust.push(x),
    });
    return { c, model, rubble, dust };
  }

  it("tomba para o lado do impacto, afunda, solta pedaços e poeira e deixa a ruína", () => {
    const { c, model, rubble, dust } = scene(0);
    let tilted = false;
    for (let k = 0; k < 60 * 1.6; k++) {
      c.update(1 / 60);
      rubble.update(1 / 60, () => 0);
    }
    // topo do modelo (em mundo) deslocado para +x (lado do impacto) e abaixo da altura original
    c.group.updateMatrixWorld(true);
    const top = model.localToWorld(new THREE.Vector3(0, 3, 0));
    if (top.x > 10.3) tilted = true;
    expect(tilted).toBe(true);
    expect(top.y).toBeLessThan(3);
    expect(rubble.active).toBeGreaterThan(5);
    expect(dust.length).toBeGreaterThan(0);
    for (let k = 0; k < 60 * 3; k++) c.update(1 / 60);
    // o modelo saiu de cena; a ruína ficou, com altura de apoio no meio
    expect(model.parent?.parent ?? null).toBeNull();
    expect(c.groundAt(10, 10)).toBeGreaterThan(0.1);
    expect(c.covers(11, 11, 1)).toBe(true);
    expect(c.covers(20, 20, 1)).toBe(false);
  });

  it("a ruína some depois do tempo dela", () => {
    const { c } = scene(null);
    let alive = true;
    for (let k = 0; k < 200 && alive; k++) alive = c.update(1);
    expect(alive).toBe(false);
  });

  it("ruína determinística pela semente do prédio", () => {
    const pal = [[0.4, 0.4, 0.4] as const];
    const a = ruinGeometry(5, 4, 3, pal)!.getAttribute("position").array;
    const b = ruinGeometry(5, 4, 3, pal)!.getAttribute("position").array;
    const c = ruinGeometry(6, 4, 3, pal)!.getAttribute("position").array;
    expect(Array.from(b)).toEqual(Array.from(a));
    expect(Array.from(c)).not.toEqual(Array.from(a));
    // orçamento de um prédio pequeno
    expect(a.length / 9).toBeLessThan(3000);
  });
});
