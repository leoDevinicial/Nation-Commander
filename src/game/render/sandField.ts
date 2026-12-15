import * as THREE from 'three';

/**
 * Areia que guarda o que passa por ela (16/12, 1.8.43; só no mapa Deserto, só visual). Uma textura cobre o mapa
 * inteiro com, em cada texel, quanto a areia afundou (R), quanto se amontoou (G) e quanto foi revolvida (B). O
 * shader do chão (`SAND_NORMAL_GLSL`, `SAND_COLOR_GLSL`) tira dela uma normal (a borda da cratera e o sulco pegam luz
 * e sombra de verdade) e escurece a areia revolvida, mais úmida e sem as ondulações do vento.
 *
 * - Explosão (`crater`): bacia, borda levantada e raios de areia jogada para fora, maiores com a força.
 * - Veículo (`ruts`): dois sulcos com a areia empurrada para os lados; esteira mais larga e funda que roda.
 * - Infantaria (`step`): trilha leve de pisadas de cada soldado; a esquadra que passa sempre pelo mesmo lugar abre
 *   um caminho batido.
 * - O vento apaga tudo aos poucos (`update`): a areia revolvida clareia em ~1 min, sulcos e crateras somem em
 *   alguns minutos. Só os blocos tocados são percorridos e reenviados à placa (linhas de `addUpdateRange`).
 */

/** Lado do bloco (texels) para o trabalho do vento e o envio à placa. */
const TILE = 32;
/** Acima de tantos blocos mudados, a textura vai inteira para a placa. */
const FULL_UPLOAD = 48;
/** Maior lado da textura (texels). */
const MAX_TEX = 1024;

export class SandField {
  readonly texture: THREE.DataTexture;
  readonly size: number;
  /** Unidades de mundo por texel. */
  readonly res: number;
  private readonly data: Uint8Array;
  private readonly tilesX: number;
  /** Blocos com alguma marca (o vento passa por eles). */
  private readonly active = new Set<number>();
  /** Blocos mudados desde o último envio. */
  private readonly dirty = new Set<number>();
  private windAcc = 0;

  constructor(
    readonly worldW: number,
    readonly worldH: number,
    res = 0.25,
  ) {
    const side = Math.max(worldW, worldH);
    this.res = Math.max(res, side / MAX_TEX);
    this.size = Math.ceil(side / this.res / TILE) * TILE;
    this.tilesX = this.size / TILE;
    this.data = new Uint8Array(this.size * this.size * 4);
    this.texture = new THREE.DataTexture(this.data, this.size, this.size, THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** Tamanho do mundo coberto pela textura (o shader usa para achar o texel). */
  get span(): number {
    return this.size * this.res;
  }

  /** Valores do texel sob (x, z): afundado, amontoado, revolvido (0..255). Para os testes e a bancada. */
  sample(x: number, z: number): [number, number, number] {
    const ix = Math.floor(x / this.res);
    const iz = Math.floor(z / this.res);
    if (ix < 0 || iz < 0 || ix >= this.size || iz >= this.size) return [0, 0, 0];
    const k = (iz * this.size + ix) * 4;
    return [this.data[k]!, this.data[k + 1]!, this.data[k + 2]!];
  }

  /**
   * Aplica `fn` em cada texel dentro do retângulo (mundo) e marca os blocos. `fn(wx, wz)` devolve o quanto somar em
   * cada canal (pode ser negativo: o fundo da cratera come a areia que estava amontoada).
   */
  private paint(x0: number, z0: number, x1: number, z1: number, fn: (wx: number, wz: number) => [number, number, number] | null): void {
    const s = this.size;
    const ix0 = Math.max(0, Math.floor(x0 / this.res));
    const iz0 = Math.max(0, Math.floor(z0 / this.res));
    const ix1 = Math.min(s - 1, Math.ceil(x1 / this.res));
    const iz1 = Math.min(s - 1, Math.ceil(z1 / this.res));
    if (ix1 < ix0 || iz1 < iz0) return;
    const d = this.data;
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = (iz + 0.5) * this.res;
      for (let ix = ix0; ix <= ix1; ix++) {
        const v = fn((ix + 0.5) * this.res, wz);
        if (!v) continue;
        const k = (iz * s + ix) * 4;
        // afundar tira o monte que havia ali e vice-versa (a areia é uma só)
        let dep = d[k]! + v[0];
        let pile = d[k + 1]! + v[1];
        const m = Math.min(dep, pile);
        if (m > 0 && (v[0] > 0 || v[1] > 0)) {
          dep -= m;
          pile -= m;
        }
        d[k] = clamp255(dep);
        d[k + 1] = clamp255(pile);
        d[k + 2] = clamp255(d[k + 2]! + v[2]);
      }
    }
    for (let ty = Math.floor(iz0 / TILE); ty <= Math.floor(iz1 / TILE); ty++)
      for (let tx = Math.floor(ix0 / TILE); tx <= Math.floor(ix1 / TILE); tx++) {
        const t = ty * this.tilesX + tx;
        this.active.add(t);
        this.dirty.add(t);
      }
  }

  /**
   * Cratera de explosão de raio `r` (mundo): bacia funda no meio, borda levantada logo fora, e raios de areia jogada
   * até ~2,8 r, irregulares (cada explosão tem sua semente). `power` 0..1 escala a profundidade.
   */
  crater(x: number, z: number, r: number, power = 1): void {
    const seed = Math.random() * 100;
    const R = r * 2.8;
    const p = Math.min(1, 0.45 + 0.55 * power);
    this.paint(x - R, z - R, x + R, z + R, (wx, wz) => {
      const dx = wx - x;
      const dz = wz - z;
      const d = Math.hypot(dx, dz) / r;
      if (d > 2.8) return null;
      const a = Math.atan2(dz, dx);
      // borda irregular: o raio da cratera varia com o ângulo
      const wob = 1 + 0.12 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 7 + seed * 1.7);
      const q = d / wob;
      if (q < 1) {
        // bacia: fundo quase chato e parede íngreme perto da borda (a areia escorre até o ângulo de repouso)
        const bowl = 1 - q * q * q;
        return [Math.round(230 * p * bowl), 0, 200];
      }
      if (q < 1.45) {
        // borda: crista logo na beira do buraco, que cai depressa para fora
        const t = (q - 1) / 0.45;
        const rim = Math.min(1, t * 8) * Math.exp(-t * 3.2);
        return [0, Math.round(200 * p * rim), Math.round(110 * (1 - t * 0.6))];
      }
      // raios de areia jogada: faixas no ângulo, finas e afinando com a distância
      const rays = Math.max(0, Math.sin(a * 9 + seed * 2.3) * 0.6 + Math.sin(a * 17 + seed) * 0.4);
      const fall = 1 - (q - 1.45) / 1.35;
      if (fall <= 0) return null;
      const ej = rays * fall * fall;
      return [0, Math.round(95 * p * ej), Math.round(150 * fall * (0.3 + 0.7 * rays))];
    });
  }

  /**
   * Sulcos de veículo num trecho: duas faixas de largura `width`, separadas por `gauge` (do centro a cada sulco), de
   * comprimento `len`, no rumo `facing`. A areia sai para os lados (dois cordões baixos). `depth` 0..1.
   */
  ruts(x: number, z: number, facing: number, gauge: number, width: number, len: number, depth: number): void {
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    const ext = gauge + width + this.res * 2;
    const R = Math.hypot(len / 2, ext) + this.res;
    // sulco mais fino que o texel (pneu): alarga até cobrir um texel
    const hw = Math.max(width / 2, this.res * 0.6);
    this.paint(x - R, z - R, x + R, z + R, (wx, wz) => {
      const dx = wx - x;
      const dz = wz - z;
      const along = dx * c + dz * s;
      if (Math.abs(along) > len / 2 + this.res) return null;
      const across = Math.abs(-dx * s + dz * c);
      const off = Math.abs(across - gauge);
      if (off < hw) {
        const k = 1 - (off / hw) ** 2;
        return [Math.round(90 * depth * k), 0, Math.round(90 * k)];
      }
      const berm = Math.max(hw * 0.9, this.res * 1.1);
      if (off < hw + berm) {
        const t = (off - hw) / berm;
        return [0, Math.round(45 * depth * Math.sin(t * Math.PI)), Math.round(30 * (1 - t))];
      }
      return null;
    });
  }

  /** Pisada (trilha leve): um amassado pequeno e revolvido em (x, z). */
  step(x: number, z: number, r = 0.14): void {
    // a pisada é menor que o texel: alarga até pegar pelo menos um texel e afunda menos (mesma areia deslocada)
    const re = Math.max(r, this.res * 0.85);
    const w = Math.min(1, (r / re) ** 2);
    this.paint(x - re, z - re, x + re, z + re, (wx, wz) => {
      const q = Math.hypot(wx - x, wz - z) / re;
      if (q > 1) return null;
      const k = 1 - q * q;
      return [Math.max(1, Math.round(22 * k * w)), 0, Math.round(40 * k)];
    });
  }

  /**
   * Vento: a areia revolvida clareia rápido (~1 min) e o relevo das marcas assenta devagar (alguns minutos). Cada
   * bloco marcado recebe um passo por segundo, mas o trabalho é dividido entre os quadros (uma volta por segundo),
   * para não pesar num quadro só com o mapa todo marcado. Blocos que zeram saem da lista.
   */
  update(dt: number): void {
    if (dt <= 0) return;
    if (!this.queue.length) {
      if (!this.active.size) return;
      this.windAcc += dt;
      if (this.windAcc < 1) return;
      this.windAcc = 0;
      this.queue = [...this.active];
      this.round = this.queue.length;
    }
    // a volta inteira em ~1 s de quadros
    let n = Math.max(1, Math.ceil(this.round * Math.min(1, dt)));
    while (n-- > 0 && this.queue.length) this.settleTile(this.queue.pop()!);
  }

  private queue: number[] = [];
  private round = 0;

  private settleTile(t: number): void {
    const d = this.data;
    const s = this.size;
    const tx = t % this.tilesX;
    const ty = (t - tx) / this.tilesX;
    let any = false;
    for (let iz = ty * TILE; iz < (ty + 1) * TILE; iz++) {
      let k = (iz * s + tx * TILE) * 4;
      for (let i = 0; i < TILE; i++, k += 4) {
        const a = d[k]!;
        const b = d[k + 1]!;
        const c = d[k + 2]!;
        if (!(a | b | c)) continue;
        d[k] = settle(a, 0.012);
        d[k + 1] = settle(b, 0.016);
        d[k + 2] = settle(c, 0.05);
        any = true;
      }
    }
    this.dirty.add(t);
    if (!any) this.active.delete(t);
  }

  /**
   * Envia à placa só o que mudou. O three.js manda cada faixa como uma linha só (`texSubImage2D` de altura 1), então
   * uma faixa nunca pode passar do fim da linha: a 1.8.45 mandava 32 linhas numa faixa, o WebGL recusava a chamada e
   * nenhuma marca chegava à placa (corrigido na 2.0.4). Agora vai uma faixa por linha de cada fileira de blocos, do
   * primeiro ao último bloco mudado da fileira: 32 chamadas por fileira, em vez de 32 por bloco.
   */
  flush(): void {
    if (!this.dirty.size) return;
    const s = this.size;
    if (this.dirty.size > FULL_UPLOAD) {
      this.texture.clearUpdateRanges();
      this.dirty.clear();
      this.texture.needsUpdate = true;
      return;
    }
    const rows = new Map<number, [number, number]>();
    for (const t of this.dirty) {
      const tx = t % this.tilesX;
      const ty = (t - tx) / this.tilesX;
      const r = rows.get(ty);
      if (r) {
        r[0] = Math.min(r[0], tx);
        r[1] = Math.max(r[1], tx);
      } else rows.set(ty, [tx, tx]);
    }
    for (const [ty, [x0, x1]] of rows) {
      const len = (x1 - x0 + 1) * TILE * 4;
      for (let iz = ty * TILE; iz < (ty + 1) * TILE; iz++) this.texture.addUpdateRange((iz * s + x0 * TILE) * 4, len);
    }
    this.dirty.clear();
    this.texture.needsUpdate = true;
  }

  /** Blocos com marcas agora (para a bancada e os testes). */
  get activeTiles(): number {
    return this.active.size;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Assenta `v` por um segundo de vento: perde uma fração e no mínimo 1. */
function settle(v: number, frac: number): number {
  v -= Math.max(1, Math.round(v * frac));
  return v < 0 ? 0 : v;
}

/**
 * GLSL (uniformes `uSand`, `uSandSpan`, `uSandTexel`): relevo das marcas. `ncSandH(uv)` é a altura (monte − buraco).
 * Entra no começo do fragment shader do chão. As variáveis `nc*` são globais do shader: o bloco de cor do deserto
 * (`DESERT_GROUND_GLSL`) as preenche e o bloco da normal (`SAND_NORMAL_GLSL`) as lê.
 */
export const SAND_COMMON_GLSL = /* glsl */ `
  float ncSandSoft = 0.0; float ncSandC = 0.0; float ncSandChurn = 0.0; float ncErg = 0.0; float ncDuneS = 0.0; float ncDuneK = 0.0; float ncRipPh = 0.0;
  uniform sampler2D uSand; uniform float uSandSpan; uniform float uSandTexel; uniform float uWindTime;
  float ncSandH(vec2 p) { vec4 s = texture2D(uSand, p / uSandSpan); return s.g * 0.55 - s.r; }
`;

/**
 * Normal das marcas (depois de `normal_fragment_maps`): inclina a normal pelo gradiente da altura, em espaço de
 * mundo e passado para o da câmera. `ncSandSoft` (0..1) é quanto o chão é areia (estrada e rocha não marcam).
 */
export const SAND_NORMAL_GLSL = /* glsl */ `
  {
    float e = uSandTexel * uSandSpan;
    // diferença central (2.0.4, como antes da 1.8.45: a para a frente deslocava a borda das marcas meio texel e
    // deixava o relevo mais duro); o centro e a areia revolvida vêm da leitura da cor
    vec2 g = vec2(0.0);
    float churnN = ncSandChurn;
    if (ncSandSoft > 0.0) {
      float hR = ncSandH(vFogXZ + vec2(e, 0.0));
      float hL = ncSandH(vFogXZ - vec2(e, 0.0));
      float hU = ncSandH(vFogXZ + vec2(0.0, e));
      float hD = ncSandH(vFogXZ - vec2(0.0, e));
      // marcas: profundidade de até ~1 unidade (cratera funda), sulco de ~0,2 (inclinação = diferença / distância)
      g = vec2(hR - hL, hU - hD) * (0.5 / e);
    }
    // duna: encosta longa ao vento e face de deslizamento curta (o mesmo dente de serra da cor), ~1,2 de altura
    vec2 wd = vec2(0.86, 0.51);
    float duneSlope = (ncDuneS < 0.8 ? 1.0 / 0.8 : -1.0 / 0.2) * (1.2 / 11.0) * ncDuneK;
    g += wd * duneSlope * ncErg;
    // ondulações do vento: relevo fino que pega o sol rasante; somem onde a areia foi revolvida
    g += vec2(0.47, 0.88) * cos(ncRipPh) * 0.11 * ncErg * (1.0 - churnN);
    g *= ncSandSoft;
    vec3 tilt = (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz;
    normal = normalize(normal + tilt);
  }
`;

/**
 * Cor das marcas (no fim do `color_fragment` do Deserto): areia revolvida mais escura e quente (úmida por baixo), o
 * fundo da cratera um pouco mais ainda; as ondulações do vento somem onde a areia foi mexida.
 */
export const SAND_COLOR_GLSL = /* glsl */ `
  {
    vec4 sm = texture2D(uSand, vFogXZ / uSandSpan);
    ncSandC = sm.g * 0.55 - sm.r;
    ncSandChurn = sm.b;
    float churn = sm.b * ncSandSoft;
    // revolvida: mais escura e quente (a areia de baixo, úmida, sem o branqueado do sol); fundo do buraco na sombra;
    // monte (borda da cratera, cordão do sulco) pega o sol e clareia
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.68, 0.58), churn);
    diffuseColor.rgb *= 1.0 - sm.r * 0.32 * ncSandSoft;
    diffuseColor.rgb *= 1.0 + sm.g * 0.22 * ncSandSoft;
    // areia ao vento: faixas claras e finas que correm rente ao chão na direção do vento (a mesma dos efeitos),
    // em rajadas que vão e vêm; só nas dunas
    vec2 wdir = vec2(0.94, 0.34);
    vec2 wq = vec2(dot(vFogXZ, wdir) - uWindTime * 2.4, dot(vFogXZ, vec2(-wdir.y, wdir.x)));
    if (ncErg * ncSandSoft > 0.0) {
      float streak = smoothstep(0.58, 0.9, ncDN(vec2(wq.x * 0.3, wq.y * 2.4))) * smoothstep(0.45, 0.75, ncDN(vFogXZ * 0.035 - wdir * uWindTime * 0.08));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.93, 0.78), streak * 0.2 * ncErg * ncSandSoft);
    }
  }
`;
