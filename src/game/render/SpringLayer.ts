import * as THREE from 'three';
import { SPRING, springCenter, type SpringSite } from '../../../shared/sim/spring.ts';
import type { SpringView } from '../../../shared/sim/snapshot.ts';
import { accentMaterial, bodyMaterial, glassMaterial, withFog } from './materials.ts';
import { factionColor } from './palette.ts';
import { springStation } from './models/springStation.ts';

/**
 * Fonte Central no mapa (2.1.0, `docs/FONTE_CENTRAL.md`): a estação (`models/springStation.ts`) no centro exato do
 * Deserto e o anel da área de captura. Só visual; o estado vem do snapshot (`SpringView`):
 * - dono: bandeira e faixas na cor dele (sem dono, cinza) e o anel na cor dele;
 * - normal: as pontes dos decantadores giram, a água cheia e o verde vivo;
 * - manutenção: comportas descem, andaimes aparecem, as luzes âmbar piscam, as pontes param, a água baixa e turva
 *   e o verde amarela aos poucos (volta aos poucos depois);
 * - disputa: o anel pisca (só para quem vê a disputa).
 */
const RING_SEGMENTS = 96;
const WATER_CLEAR = new THREE.Color('#3d8c96');
const WATER_MURKY = new THREE.Color('#4f6a4c'); // turva, esverdeada: ainda se lê como água, não como concreto
/** O verde amarelado da manutenção (multiplica as cores de vértice). */
const GREEN_DRY = new THREE.Color(1.32, 0.98, 0.5);
const WHITE = new THREE.Color(1, 1, 1);
const NEUTRAL = '#a9a397';

export class SpringLayer {
  readonly group = new THREE.Group();
  private readonly accentMesh: THREE.Mesh;
  private readonly flagMesh: THREE.Mesh;
  private readonly flagBase: Float32Array;
  private readonly bridges: THREE.Mesh[] = [];
  private readonly gates: THREE.Mesh;
  private readonly scaffold: THREE.Mesh;
  private readonly water: THREE.Mesh;
  private readonly beacons: THREE.Mesh[] = [];
  private readonly ring: THREE.LineLoop;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly greenMat: THREE.MeshStandardMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly neutralMat: THREE.MeshStandardMaterial;
  private readonly ringMat: THREE.LineBasicMaterial;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly waterY: number;
  private readonly gateDrop: number;
  private owner = -2;
  /** 0 = normal, 1 = manutenção plena (anda devagar nos dois sentidos). */
  private maint = 0;
  private bridgeAngle = 0;

  constructor(site: SpringSite, cellSize: number, groundHeight: (x: number, z: number) => number) {
    const c = springCenter(site);
    const x = c.x * cellSize;
    const z = c.y * cellSize;
    this.group.name = 'central-spring';
    this.group.position.set(x, groundHeight(x, z), z);
    const m = springStation();
    this.waterY = m.waterY;
    this.gateDrop = m.gateDrop;
    for (const g of [m.body, m.accent, m.glass, m.water, m.green, m.bridge, m.gates, m.scaffold]) this.disposables.push(g);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
      return mesh;
    };
    add(m.body, bodyMaterial());
    this.neutralMat = withFog(new THREE.MeshStandardMaterial({ color: NEUTRAL, roughness: 0.7, metalness: 0.1 }), { weather: 0.4 });
    this.accentMesh = add(m.accent, this.neutralMat);
    add(m.glass, glassMaterial(), false);
    this.waterMat = withFog(new THREE.MeshStandardMaterial({ color: WATER_CLEAR.clone(), roughness: 0.1, metalness: 0.08, envMapIntensity: 1.3 }));
    this.water = add(m.water, this.waterMat, false);
    this.water.position.y = this.waterY;
    this.water.updateMatrix();
    this.greenMat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), { weather: 0.3 });
    add(m.green, this.greenMat, false);
    this.gates = add(m.gates, bodyMaterial());
    this.scaffold = add(m.scaffold, bodyMaterial());
    this.scaffold.visible = false;
    for (const cl of m.clarifiers) {
      const b = new THREE.Mesh(m.bridge, bodyMaterial());
      b.position.set(cl.x, 0, cl.z);
      b.castShadow = true;
      this.group.add(b);
      this.bridges.push(b);
    }
    // luzes âmbar (apagadas fora da manutenção)
    this.beaconMat = withFog(new THREE.MeshStandardMaterial({ color: '#7a5a1e', emissive: '#ffb21e', emissiveIntensity: 0, roughness: 0.4 }));
    const bGeo = new THREE.SphereGeometry(0.09, 8, 6);
    this.disposables.push(bGeo, this.beaconMat, this.neutralMat, this.waterMat, this.greenMat);
    for (const p of m.beacons) {
      const s = new THREE.Mesh(bGeo, this.beaconMat);
      s.position.set(...p);
      this.group.add(s);
      this.beacons.push(s);
    }
    // bandeira: pano com divisões para ondular (camada da cor do dono)
    const fg = new THREE.BoxGeometry(m.flag.w, m.flag.h, 0.02, 10, 1, 1);
    fg.translate(m.flag.w / 2, -m.flag.h / 2, 0);
    this.disposables.push(fg);
    this.flagBase = Float32Array.from(fg.getAttribute('position').array as ArrayLike<number>);
    this.flagMesh = new THREE.Mesh(fg, this.neutralMat);
    this.flagMesh.position.set(...m.flag.at);
    this.flagMesh.castShadow = true;
    this.group.add(this.flagMesh);
    // anel da área de captura, rente ao chão
    const r = (site.size / 2 + SPRING.captureCells) * cellSize;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const a = (i / RING_SEGMENTS) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.08, Math.sin(a) * r));
    }
    const rg = new THREE.BufferGeometry().setFromPoints(pts);
    this.ringMat = new THREE.LineBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.45, depthWrite: false });
    this.ring = new THREE.LineLoop(rg, this.ringMat);
    this.ring.renderOrder = 3;
    this.group.add(this.ring);
    this.disposables.push(rg, this.ringMat);
  }

  /**
   * Estado do snapshot (`undefined` antes do primeiro), o tempo (s) do quadro e se o centro já foi explorado (o anel
   * e as luzes não aparecem por cima da névoa).
   */
  update(view: SpringView | undefined, time: number, dt: number, seen = true): void {
    this.ring.visible = seen;
    for (const b of this.beacons) b.visible = seen;
    const owner = view?.owner ?? -1;
    if (owner !== this.owner) {
      this.owner = owner;
      const mat = owner >= 0 ? accentMaterial(owner) : this.neutralMat;
      this.accentMesh.material = mat;
      this.flagMesh.material = mat;
      this.flagMesh.visible = owner >= 0;
      this.ringMat.color.set(owner >= 0 ? factionColor(owner) : NEUTRAL);
    }
    // manutenção: entra em ~2 s, sai em ~4 s (a água enche e o verde volta devagar)
    const target = view?.maint !== undefined ? 1 : 0;
    this.maint += Math.sign(target - this.maint) * Math.min(Math.abs(target - this.maint), dt * (target ? 0.5 : 0.25));
    const k = this.maint;
    this.scaffold.visible = k > 0.02;
    this.gates.position.y = -this.gateDrop * k;
    this.gates.updateMatrix();
    this.water.position.y = this.waterY - 0.06 * k; // baixa um pouco: a superfície turva continua à vista
    this.water.updateMatrix();
    this.waterMat.color.copy(WATER_CLEAR).lerp(WATER_MURKY, k);
    this.greenMat.color.copy(WHITE).lerp(GREEN_DRY, k);
    // pontes dos decantadores: uma volta a cada ~40 s, param na manutenção
    this.bridgeAngle += dt * 0.16 * (1 - k);
    this.bridges.forEach((b, i) => (b.rotation.y = this.bridgeAngle + i * 1.3));
    // giroflex: dois piscos por segundo, alternando entre as luzes
    const blink = target ? (Math.sin(time * Math.PI * 4) > 0 ? 1 : 0.08) : 0;
    this.beaconMat.emissiveIntensity = blink * 2.4;
    // anel: pisca na disputa, mais forte na captura em andamento
    const st = view?.state;
    this.ringMat.opacity = st === 'contested' ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * 6)) : st === 'capturing' ? 0.7 : 0.4;
    if (this.flagMesh.visible) this.waveFlag(time);
  }

  private waveFlag(time: number): void {
    const pos = this.flagMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const base = this.flagBase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3]!;
      a[i * 3 + 2] = base[i * 3 + 2]! + Math.sin(x * 4.2 - time * 3.1) * 0.07 * x;
    }
    pos.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }
}
