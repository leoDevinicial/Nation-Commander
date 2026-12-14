import * as THREE from "three";
import { rngOf, seedOf } from "../buildingDamage.ts";
import { ModelCollider, type ColliderHit } from "./modelCollider.ts";

/**
 * Pontos onde o fogo de um prédio se apoia (16/12). Antes os focos eram sorteados num disco em volta do centro, a
 * 82–97% de uma altura fixa do tipo: em telhado curvo, de duas águas, torre, pátio ou vão aberto, a chama ficava no
 * ar. Agora cada ponto sai de um raio vertical contra o próprio modelo: o fogo nasce numa superfície que existe.
 *
 * Coordenadas relativas ao centro do prédio (x, z) e altura absoluta (y), como os focos do `FireLayer`.
 */
export interface FireAnchor {
  x: number;
  y: number;
  z: number;
}

const hitOut: ColliderHit = { t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), lum: 0.5 };
const from = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);
const nrm = new THREE.Vector3();

/**
 * Procura até `max` pontos de apoio no topo do modelo. `bias` (ângulo no plano xz, de onde vieram os golpes) puxa o
 * foco principal para o lado atingido. Determinístico pela semente do prédio. Sem telhado nenhum (torre, painel, mastro), o
 * fogo vai para o piso da base.
 */
export function findFireAnchors(
  targets: THREE.Object3D | ModelCollider,
  center: THREE.Vector3,
  footprint: number,
  top: number,
  id: number,
  bias: number | null,
  max = 5,
): FireAnchor[] {
  const col = targets instanceof ModelCollider ? targets : ModelCollider.from(targets);
  const r = rngOf(seedOf(id, 9191));
  const half = footprint / 2;
  const hits: { a: FireAnchor; score: number }[] = [];
  const floor: FireAnchor[] = [];
  const tries = 16;
  for (let i = 0; i < tries; i++) {
    // metade das tentativas no lado dos golpes, o resto espalhado (espiral dourada)
    const side = bias !== null && i < tries / 2;
    const ang = side ? bias + (r() - 0.5) * 2.2 : i * 2.39996 + r() * 0.5;
    const rad = half * (i === 0 ? 0.12 : 0.18 + r() * 0.62);
    from.set(
      center.x + Math.cos(ang) * rad,
      top + 6,
      center.z + Math.sin(ang) * rad,
    );
    const hit = col.raycast(from, down, top + 8, hitOut);
    if (!hit) continue;
    // a face atingida de cima encara o céu (o colisor não garante o lado da normal)
    nrm.copy(hit.normal).normalize();
    if (nrm.y < 0) nrm.negate();
    // fogo assenta em superfície que encara o céu (telhado, laje, cobertura) e acima do piso
    if (nrm.y < 0.35 || hit.point.y < 0.35) {
      // sem telhado (torres, painéis, mastros): guarda o piso como reserva
      if (nrm.y >= 0.35)
        floor.push({
          x: hit.point.x - center.x,
          y: hit.point.y,
          z: hit.point.z - center.z,
        });
      continue;
    }
    const a = {
      x: hit.point.x - center.x,
      y: hit.point.y,
      z: hit.point.z - center.z,
    };
    const toward =
      bias === null
        ? 0
        : Math.cos(Math.atan2(a.z, a.x) - bias) *
          Math.min(1, Math.hypot(a.x, a.z) / (half * 0.5));
    hits.push({
      a,
      score: a.y / Math.max(0.5, top) + toward * 0.6 + r() * 0.15,
    });
  }
  hits.sort((p, q) => q.score - p.score);
  // o melhor ponto é o foco principal; os demais precisam ficar afastados entre si (incêndio espalhado, não empilhado)
  const out: FireAnchor[] = [];
  const gap = footprint * 0.16;
  for (const h of hits) {
    if (out.length >= max) break;
    if (out.some((o) => Math.hypot(o.x - h.a.x, o.z - h.a.z) < gap)) continue;
    out.push(h.a);
  }
  // nada com cara de telhado: o fogo queima na base (piso do modelo ou o chão), nunca no ar
  if (!out.length) {
    for (let i = 0; i < Math.min(3, max); i++) {
      const f = floor[i];
      const ang = i * 2.39996 + 0.7;
      out.push(
        f ?? {
          x: Math.cos(ang) * half * 0.35,
          y: 0.08,
          z: Math.sin(ang) * half * 0.35,
        },
      );
    }
  }
  return out;
}
