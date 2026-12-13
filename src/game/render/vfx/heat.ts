import * as THREE from 'three';

/**
 * Ar quente (VFX, 13/12): fontes de calor que o passe de acabamento usa para entortar de leve o fundo logo acima do
 * fogo. Só com o pós-processamento ligado, e no máximo `MAX_HEAT` fontes (as mais fortes perto da câmera). Contido:
 * alguns pixels de deslocamento, nunca um borrão.
 */
export const MAX_HEAT = 6;

export interface HeatSource {
  x: number;
  y: number;
  z: number;
  /** Raio do ar quente no mundo. */
  radius: number;
  /** 0..1. */
  strength: number;
  /** Uso interno da ordenação. */
  rank?: number;
}

/** Fontes deste quadro (o fogo e as explosões preenchem; o pós-processamento lê e esvazia). */
export const heatSources: HeatSource[] = [];

interface Transient extends HeatSource {
  age: number;
  life: number;
}
const transients: Transient[] = [];

/** Calor passageiro (o ar sobre uma explosão), que se apaga em `life` segundos. */
export function addHeat(x: number, y: number, z: number, radius: number, strength: number, life: number): void {
  if (transients.length > 24) transients.shift();
  transients.push({ x, y, z, radius, strength, age: 0, life });
}

/** Avança os passageiros e os junta às fontes do quadro. */
export function stepHeat(dt: number): void {
  for (let i = transients.length - 1; i >= 0; i--) {
    const h = transients[i]!;
    h.age += dt;
    if (h.age >= h.life) {
      transients.splice(i, 1);
      continue;
    }
    const k = h.age / h.life;
    heatSources.push({ x: h.x, y: h.y + k * h.radius * 0.6, z: h.z, radius: h.radius * (1 + k * 0.5), strength: h.strength * Math.min(1, k * 8) * (1 - k) });
  }
}

const tmp = new THREE.Vector3();
const tmpR = new THREE.Vector3();

/**
 * Projeta as fontes na tela para o passe: `out` recebe (x, y, raio na tela, força) em coordenadas 0..1 da tela, só
 * para as fontes à frente da câmera; as mais fortes primeiro. Esvazia `heatSources`.
 */
export function projectHeat(camera: THREE.Camera, aspect: number, out: THREE.Vector4[]): number {
  // as mais fortes (pesadas pela distância) primeiro, sem alocar: ordena a própria lista no lugar
  const cam = camera.position;
  for (const h of heatSources) h.rank = h.strength / Math.max(1, cam.distanceTo(tmp.set(h.x, h.y, h.z)) * 0.05);
  heatSources.sort(byRank);
  let n = 0;
  const camRight = tmpR.setFromMatrixColumn(camera.matrixWorld, 0);
  for (const h of heatSources) {
    if (n >= out.length) break;
    tmp.set(h.x, h.y, h.z).project(camera);
    if (tmp.z > 1 || tmp.z < -1 || Math.abs(tmp.x) > 1.3 || Math.abs(tmp.y) > 1.3) continue;
    const cx = tmp.x;
    const cy = tmp.y;
    // raio na tela: projeta um ponto deslocado para o lado na distância do raio
    tmp.set(h.x, h.y, h.z).addScaledVector(camRight, h.radius).project(camera);
    const r = Math.abs(tmp.x - cx) * 0.5;
    if (r < 0.004) continue;
    out[n]!.set(cx * 0.5 + 0.5, cy * 0.5 + 0.5, r * aspect, h.strength);
    n++;
  }
  heatSources.length = 0;
  return n;
}

const byRank = (a: HeatSource, b: HeatSource): number => (b.rank ?? 0) - (a.rank ?? 0);
