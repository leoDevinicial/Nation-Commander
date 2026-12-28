import * as THREE from 'three';

/**
 * Luzes pontuais num bloco só (28/12, 3.8.0, só no computador). O three.js manda posição, cor, alcance e queda de cada luz a cada
 * troca de programa, em todos os passes: com 12 luzes e ~160 trocas, mais de quinhentos comandos por quadro, sempre com os mesmos
 * números. Aqui elas moram num buffer que todos os programas leem, escrito uma vez por câmera. Os números são os que o three.js
 * calculou, então a luz é a mesma.
 */
const DECL = 'uniform PointLight pointLights[ NUM_POINT_LIGHTS ];';
const BLOCK = 'layout( std140 ) uniform NcPointLights { PointLight pointLights[ NUM_POINT_LIGHTS ]; } ncPoint;\n\t#define pointLights ncPoint.pointLights';
/** `PointLight` em std140: posição (3) + folga, cor (3) + alcance, queda + folga. */
const STRIDE = 12;
const MAX = 64;

/** Troca a declaração das luzes pontuais no shader; devolve o mesmo texto se o three.js mudou de forma. */
export function pointLightBlock(chunk: string): string {
  return chunk.replace(DECL, BLOCK);
}

interface PointUniforms {
  position: THREE.Vector3;
  color: THREE.Color;
  distance: number;
  decay: number;
}

export class LightBlock {
  private readonly data = new Float32Array(MAX * STRIDE);
  private readonly gl: WebGL2RenderingContext;

  /** Antes de o primeiro material compilar. */
  static create(renderer: THREE.WebGLRenderer): LightBlock | null {
    const chunks = THREE.ShaderChunk as Record<string, string>;
    const next = pointLightBlock(chunks.lights_pars_begin!);
    if (!next.includes('NcPointLights')) return null;
    chunks.lights_pars_begin = next;
    return new LightBlock(renderer);
  }

  private constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.open();
    renderer.domElement.addEventListener('webglcontextrestored', () => this.open());
  }

  private open(): void {
    const { gl } = this;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, b);
    gl.bufferData(gl.UNIFORM_BUFFER, this.data, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, b);
  }

  /** Luzes já no espaço da câmera (`lights.state.point` do three.js). */
  write(points: readonly PointUniforms[]): void {
    const { data, gl } = this;
    const n = Math.min(points.length, MAX);
    let changed = false;
    const put = (i: number, v: number): void => {
      const x = Math.fround(v);
      if (data[i] === x) return;
      data[i] = x;
      changed = true;
    };
    for (let k = 0; k < n; k++) {
      const p = points[k]!;
      const o = k * STRIDE;
      put(o, p.position.x);
      put(o + 1, p.position.y);
      put(o + 2, p.position.z);
      put(o + 4, p.color.r);
      put(o + 5, p.color.g);
      put(o + 6, p.color.b);
      put(o + 7, p.distance);
      put(o + 8, p.decay);
    }
    if (changed) gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data, 0, n * STRIDE);
  }
}
