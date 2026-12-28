import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { buildingWarmers } from "../game/render/BuildingVisuals.ts";
import { CityTraffic } from "../game/render/CityTraffic.ts";
import { eraLayerMaterial, groundMaterial } from "../game/render/materials.ts";
import { RoadPreview } from "../game/render/RoadPreview.ts";

vi.mock("../game/render/textures.ts", async (importOriginal) => {
  const { Texture } = await import("three");
  return {
    ...(await importOriginal<typeof import("../game/render/textures.ts")>()),
    softShadowTexture: () => new Texture(),
  };
});

describe("programas de vídeo prontos antes da primeira obra", () => {
  it("traz os materiais de todas as eras, do chão e da planta", () => {
    const mats = new Set(
      buildingWarmers(0, [1, 2, 3, 4], [null]).children.map(
        (o) => (o as THREE.Mesh).material as THREE.Material,
      ),
    );
    for (const era of [1, 2, 3, 4])
      for (const layer of ["body", "accent", "glass"] as const)
        expect(mats.has(eraLayerMaterial(layer, 0, era))).toBe(true);
    expect(mats.has(groundMaterial())).toBe(true);
    expect(
      [...mats].filter((m) => m.transparent).length,
    ).toBeGreaterThanOrEqual(5);
  });

  it.each([false, true])(
    "carros e prévia da estrada já nascem com cor por instância (época %s)",
    (epoch) => {
      const t = new CityTraffic(2, 8, 8, () => 0, 4, epoch);
      const coloured = t.group.children.filter(
        (o) => (o as THREE.InstancedMesh).instanceColor,
      ).length;
      expect(coloured).toBeGreaterThan(epoch ? 3 : 0);
      expect(new RoadPreview(2, () => 0).mesh.instanceColor).not.toBeNull();
    },
  );
});
