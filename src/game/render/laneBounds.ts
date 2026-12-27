import * as THREE from 'three';

/** Folga (unidades do mapa) para o que o shader desloca: pano, vento, recuo. */
const SLACK = 1;

/**
 * Esfera que envolve o que um lote desenha neste quadro (27/12). Com ela o three.js descarta o lote inteiro nos passes em que
 * nada dele aparece: o reflexo da água é apertado no pedaço da tela em que há água, e antes desenhava as peças da cidade toda.
 * A esfera só cresce para fora; o que ela descarta a placa de vídeo já jogaria fora ponto por ponto.
 */
export class LaneBounds {
  readonly sphere = new THREE.Sphere();
  private x0 = Infinity;
  private y0 = Infinity;
  private z0 = Infinity;
  private x1 = -Infinity;
  private y1 = -Infinity;
  private z1 = -Infinity;

  begin(): void {
    this.x0 = this.y0 = this.z0 = Infinity;
    this.x1 = this.y1 = this.z1 = -Infinity;
  }

  /** Esfera de centro (x, y, z) e raio r, já no mundo. */
  add(x: number, y: number, z: number, r: number): void {
    if (x - r < this.x0) this.x0 = x - r;
    if (y - r < this.y0) this.y0 = y - r;
    if (z - r < this.z0) this.z0 = z - r;
    if (x + r > this.x1) this.x1 = x + r;
    if (y + r > this.y1) this.y1 = y + r;
    if (z + r > this.z1) this.z1 = z + r;
  }

  /** Esfera `s` da peça levada pela matriz de mundo `m`. */
  addSphere(s: THREE.Sphere, m: ArrayLike<number>): void {
    const { x, y, z } = s.center;
    const sx = m[0]! * m[0]! + m[1]! * m[1]! + m[2]! * m[2]!;
    const sy = m[4]! * m[4]! + m[5]! * m[5]! + m[6]! * m[6]!;
    const sz = m[8]! * m[8]! + m[9]! * m[9]! + m[10]! * m[10]!;
    this.add(m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!, s.radius * Math.sqrt(Math.max(sx, sy, sz)));
  }

  /** Fecha a conta do quadro na esfera. */
  end(): void {
    const dx = this.x1 - this.x0;
    const dy = this.y1 - this.y0;
    const dz = this.z1 - this.z0;
    this.sphere.center.set((this.x0 + this.x1) / 2, (this.y0 + this.y1) / 2, (this.z0 + this.z1) / 2);
    this.sphere.radius = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2 + SLACK;
  }
}
