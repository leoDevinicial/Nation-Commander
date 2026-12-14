import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  BuildingDamage,
  damageStage,
  rngOf,
  seedOf,
} from "../game/render/buildingDamage.ts";

/** Prédio de teste: caixa 4×3×4 com centro em (10, 0, 20). */
function building(id = 7) {
  const group = new THREE.Group();
  group.position.set(10, 0, 20);
  const targets = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3, 3.6));
  box.position.y = 1.5;
  targets.add(box);
  group.add(targets);
  const dmg = new BuildingDamage({
    id,
    group,
    targets,
    footprint: 4,
    roofHeight: 3,
  });
  return { group, dmg };
}

/** Posições (coordenadas do prédio) de todos os triângulos do dano. */
function verts(group: THREE.Group): number[] {
  const out: number[] = [];
  for (const c of group.children)
    if (c.name.startsWith("dano"))
      out.push(
        ...((c as THREE.Mesh).geometry.getAttribute("position")
          .array as Float32Array),
      );
  return out;
}

describe("deterioração dos prédios", () => {
  it("um estágio a cada 25% de vida perdida, com folga no reparo", () => {
    expect(damageStage(1)).toBe(0);
    expect(damageStage(0.76)).toBe(0);
    expect(damageStage(0.75)).toBe(1);
    expect(damageStage(0.5)).toBe(2);
    expect(damageStage(0.25)).toBe(3);
    expect(damageStage(0.02)).toBe(3);
    // reparo: em 0,76 ainda segura o estágio 1; acima da folga, volta a 0
    expect(damageStage(0.76, 1)).toBe(1);
    expect(damageStage(0.8, 1)).toBe(0);
  });

  it("semente determinística", () => {
    const a = rngOf(seedOf(5, 2, 1));
    const b = rngOf(seedOf(5, 2, 1));
    const c = rngOf(seedOf(6, 2, 1));
    const xa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xa);
    expect([c(), c(), c()]).not.toEqual(xa);
  });

  it("o dano fica no lado de onde veio o impacto", () => {
    for (const [sx, sz, axis, sign] of [
      [30, 20, 0, 1],
      [-10, 20, 0, -1],
      [10, 40, 2, 1],
    ] as const) {
      const { group, dmg } = building();
      dmg.noteHit(sx, sz);
      dmg.setStage(2);
      const v = verts(group);
      expect(v.length).toBeGreaterThan(0);
      // centro do dano no eixo do impacto: do lado certo
      let sum = 0;
      for (let i = axis; i < v.length; i += 3) sum += v[i]!;
      expect(Math.sign(sum / (v.length / 3))).toBe(sign);
    }
  });

  it("mesmos impactos → mesmo dano (e refazer o modelo refaz igual)", () => {
    const one = building(42);
    const two = building(42);
    for (const b of [one, two]) {
      b.dmg.noteHit(30, 25);
      b.dmg.setStage(1);
      b.dmg.noteHit(10, 60);
      b.dmg.setStage(3);
    }
    const v1 = verts(one.group);
    expect(verts(two.group)).toEqual(v1);
    one.dmg.refresh();
    expect(verts(one.group)).toEqual(v1);
    // outro prédio (outra semente): variação diferente
    const other = building(43);
    other.dmg.noteHit(30, 25);
    other.dmg.setStage(1);
    other.dmg.noteHit(10, 60);
    other.dmg.setStage(3);
    expect(verts(other.group)).not.toEqual(v1);
  });

  it("progride a cada estágio e o reparo tira o que sobrou", () => {
    const { group, dmg } = building();
    dmg.noteHit(30, 20);
    const sizes: number[] = [];
    for (const s of [1, 2, 3]) {
      dmg.setStage(s);
      sizes.push(verts(group).length);
    }
    expect(sizes[1]!).toBeGreaterThan(sizes[0]!);
    expect(sizes[2]!).toBeGreaterThan(sizes[1]!);
    // orçamento: o estágio 3 inteiro fica bem abaixo do de um prédio (~6 mil triângulos)
    expect(dmg.triangles).toBeLessThan(2500);
    dmg.setStage(1);
    expect(verts(group).length).toBe(sizes[0]);
    dmg.setStage(0);
    expect(verts(group).length).toBe(0);
  });

  it("sem impacto visto, o lado sai da semente do prédio (sempre o mesmo)", () => {
    const a = building(9);
    const b = building(9);
    a.dmg.setStage(2);
    b.dmg.setStage(2);
    expect(verts(a.group).length).toBeGreaterThan(0);
    expect(verts(b.group)).toEqual(verts(a.group));
  });
});
