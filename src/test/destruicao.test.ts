import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { RubbleField } from "../game/render/vfx/RubbleField.ts";
import { BuildingCollapse, RUIN_LIFE, ruinGeometry } from "../game/render/vfx/Collapse.ts";
import { EXPLOSIONS } from "../game/render/vfx/explosions.ts";
import { rngOf } from "../game/render/buildingDamage.ts";
import { SurfaceField } from "../game/render/vfx/surfaceField.ts";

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
      {
        x: 0,
        y: 5,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.3,
        color: gray,
        rest: 1,
      },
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
      f.spawn({
        x: i,
        y: 1,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.2,
        color: gray,
      });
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

  it("a ruína afunda aos poucos, some em cerca de um minuto e meio e o fogo do rescaldo acaba antes", () => {
    const { c } = scene(0);
    let t = 0;
    let steps = 0;
    let last = 0;
    while (c.update(0.1) && t < 300) {
      t += 0.1;
      const y = Math.min(...c.group.children.map((o) => o.position.y));
      if (t > 10 && y < last - 1e-4) steps++;
      if (t > 10) last = y;
    }
    expect(t).toBeGreaterThan(80);
    expect(t).toBeLessThan(105);
    expect(steps).toBeGreaterThan(30);
    for (const e of Object.values(EXPLOSIONS)) if (e?.residual?.fire === "ruin") expect(e.residual.life * 1.15).toBeLessThan(RUIN_LIFE);
  });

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

describe("apoio real dos pedaços (16/12)", () => {
  // um prédio de dois andares: base larga baixa (1 de altura) e torre estreita alta (3)
  const building = () => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4));
    base.position.y = 0.5;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3, 1.6));
    tower.position.y = 1.5;
    g.add(base, tower);
    g.updateMatrixWorld(true);
    return g;
  };
  /** Apoio como o do jogo: o chão e a superfície do prédio que está embaixo do pedaço. */
  const supportOf =
    (field: SurfaceField | null) =>
    (x: number, z: number, y = Infinity) => {
      const s = field ? field.at(x, z) : -1;
      return s >= 0 && s <= y + 0.25 ? s : 0;
    };

  it("a grade segue o modelo: torre alta no meio, base baixa em volta, -1 fora", () => {
    const f = SurfaceField.build(building(), new THREE.Vector3(), 4, 3);
    expect(f.at(0, 0)).toBeCloseTo(3, 1);
    expect(f.at(1.6, 1.6)).toBeCloseTo(1, 1);
    expect(f.at(3, 0)).toBe(-1);
  });

  it("no QG a grade fica bem abaixo da caixa antiga na altura do tipo (os blocos paravam no ar)", async () => {
    const { BuildingVisual } =
      await import("../game/render/BuildingVisuals.ts");
    const v = new BuildingVisual(1, "hq", 0, true, {
      center: new THREE.Vector2(0, 0),
      cellSize: 2,
      mapWidth: 64,
    });
    const wing = v.surfaceAt(v.footprint * 0.38, 0, true)!;
    expect(wing).toBeGreaterThanOrEqual(0);
    expect(v.roofHeight * 0.85 - wing).toBeGreaterThan(1.5);
  });

  it("quem cai de cima para no telhado; quem está ao lado da parede, abaixo dele, vai até o chão", () => {
    const field = SurfaceField.build(building(), new THREE.Vector3(), 4, 3);
    const f = new RubbleField(8);
    f.spawn(
      { x: 0.2, y: 5, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2, color: gray },
      rngOf(2),
    );
    // a 0,5 da torre, à meia altura dela: embaixo é a base (1), não o topo da torre (3)
    f.spawn(
      { x: 0.75, y: 2, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2, color: gray },
      rngOf(3),
    );
    for (let k = 0; k < 300; k++) f.update(1 / 60, supportOf(field));
    expect(at(f, 0).y).toBeGreaterThan(2.9);
    expect(at(f, 1).y).toBeGreaterThan(0.95);
    expect(at(f, 1).y).toBeLessThan(1.3);
  });

  it("parado num prédio que sumiu, volta a cair", () => {
    const field = SurfaceField.build(building(), new THREE.Vector3(), 4, 3);
    let support = supportOf(field);
    const f = new RubbleField(8);
    f.spawn(
      {
        x: 1.5,
        y: 2,
        z: 1.5,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.2,
        color: gray,
        rest: 30,
      },
      rngOf(4),
    );
    for (let k = 0; k < 120; k++)
      f.update(1 / 60, (x, z, y) => support(x, z, y));
    expect(at(f, 0).y).toBeGreaterThan(0.95);
    support = supportOf(null);
    for (let k = 0; k < 120; k++)
      f.update(1 / 60, (x, z, y) => support(x, z, y));
    expect(at(f, 0).y).toBeLessThan(0.3);
  });

  it("no chão o pedaço desliza e rola um pouco antes de parar; choque forte avisa (poeira e lascas)", () => {
    const f = new RubbleField(8);
    const hits: number[] = [];
    f.onImpact = (_x, _y, _z, speed) => hits.push(speed);
    f.spawn(
      { x: 0, y: 0.1, z: 0, vx: 2, vy: 0, vz: 0, size: 0.25, color: gray },
      rngOf(5),
    );
    f.spawn(
      { x: 5, y: 3, z: 0, vx: 0, vy: -2, vz: 0, size: 0.25, color: gray },
      rngOf(6),
    );
    for (let k = 0; k < 240; k++) f.update(1 / 60, () => 0);
    expect(at(f, 0).x).toBeGreaterThan(0.15);
    expect(hits.length).toBeGreaterThan(0);
  });
});
