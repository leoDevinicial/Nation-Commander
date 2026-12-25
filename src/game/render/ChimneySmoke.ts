import * as THREE from 'three';
import { sharedMaterial } from './palette.ts';
import { smokeTexture } from './textures.ts';

/**
 * Fumaça simples das chaminés (Equilibrado e Alto) num desenho só por prédio (25/12). Eram sete sprites por chaminé, cada
 * um com o seu material e a sua chamada: numa base com indústria passavam de cem por quadro. Aqui as baforadas são
 * instâncias do mesmo quadrado, com a conta do sprite do three.js (sempre de frente para a câmera, mesmo tamanho e mesma
 * névoa). Todas têm a mesma cor e textura, então a ordem entre elas não muda o resultado da transparência.
 */
export const PUFFS_PER_CHIMNEY = 7;

function smokeMaterial(): THREE.SpriteMaterial {
  return sharedMaterial('chimney-smoke', () => {
    const m = new THREE.SpriteMaterial({ map: smokeTexture(), color: '#8d8f90', transparent: true, depthWrite: false });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('uniform vec2 center;', 'const vec2 center = vec2(0.5);\nattribute vec4 aPuff;\nattribute float aAlpha;\nvarying float vAlpha;')
        .replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vAlpha = aAlpha;\nvec4 mvPosition = modelViewMatrix * vec4( aPuff.xyz, 1.0 );')
        .replace('length( modelMatrix[ 1 ].xyz ) );', 'length( modelMatrix[ 1 ].xyz ) ) * aPuff.w;');
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform float opacity;', 'uniform float opacity;\nvarying float vAlpha;')
        .replace('vec4( diffuse, opacity )', 'vec4( diffuse, opacity * vAlpha )');
    };
    m.customProgramCacheKey = () => 'nc-chimney-smoke';
    return m;
  }) as THREE.SpriteMaterial;
}

export class ChimneySmoke {
  readonly mesh: THREE.Mesh;
  private readonly puff: THREE.InstancedBufferAttribute;
  private readonly alpha: THREE.InstancedBufferAttribute;
  private readonly tops: [number, number, number][];
  private t = 0;

  constructor(tops: [number, number, number][]) {
    const n = tops.length * PUFFS_PER_CHIMNEY;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.instanceCount = n;
    this.puff = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    geo.setAttribute('aPuff', this.puff);
    geo.setAttribute('aAlpha', this.alpha);
    this.mesh = new THREE.Mesh(geo, smokeMaterial());
    this.mesh.name = 'chimney-smoke';
    // no meio da pluma: é por este ponto que o three.js ordena a fumaça com o resto do que é transparente
    const mid = new THREE.Vector3();
    for (const [x, y, z] of tops) mid.add(new THREE.Vector3(x + 1.1, y + 1.6, z + 0.4));
    mid.divideScalar(Math.max(1, tops.length));
    this.mesh.position.copy(mid);
    this.tops = tops.map(([x, y, z]) => [x - mid.x, y - mid.y, z - mid.z]);
    const box = new THREE.Box3();
    for (const [x, y, z] of this.tops) box.expandByPoint(new THREE.Vector3(x, y, z)).expandByPoint(new THREE.Vector3(x + 2.2, y + 3.2, z + 0.8));
    // baforada mais larga: 2,9 de lado
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    geo.boundingSphere.radius += 2.1;
  }

  update(dt: number): void {
    this.t = (this.t + dt * 0.16) % 1;
    const p = this.puff.array as Float32Array;
    const a = this.alpha.array as Float32Array;
    let k = 0;
    for (const [x, y, z] of this.tops)
      for (let i = 0; i < PUFFS_PER_CHIMNEY; i++, k++) {
        const t = (this.t + i / PUFFS_PER_CHIMNEY) % 1;
        // sobe e é levada pelo vento, abrindo-se
        p[k * 4] = x + t * 2.2;
        p[k * 4 + 1] = y + t * 3.2;
        p[k * 4 + 2] = z + t * 0.8;
        p[k * 4 + 3] = 0.5 + t * 2.4;
        a[k] = Math.sin(t * Math.PI) * 0.55;
      }
    this.puff.needsUpdate = true;
    this.alpha.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
