import * as THREE from 'three';

/**
 * Números de dano das tropas (19/12): só visual. O valor é a queda de vida que o cliente já recebe no snapshot (a regra
 * e a vida não mudam aqui).
 *
 * Desenho: algarismos da Barlow Semi Condensed num atlas único, com contorno escuro fino e sombra curta, e todos os
 * números da tela numa só malha instanciada (uma chamada de desenho). Tamanho fixo em pixels: o número tem a mesma
 * leitura em qualquer zoom.
 *
 * Movimento: surge com uma escala curta (passa um pouco do tamanho e assenta), sobe devagar desacelerando, deriva um
 * pouco para o lado e some em fade. Golpes seguidos na mesma tropa somam no mesmo número, que dá um "toque" (cresce e
 * volta) em vez de empilhar outro. Números que se encontram na tela se afastam na vertical, suavemente.
 *
 * Cores contidas: branco quente no dano causado, coral nas tropas do jogador, âmbar no golpe que derruba.
 */

export type DamageKind = 'dealt' | 'taken' | 'kill';

/** Algarismos no atlas e a altura da célula (px do atlas). */
const GLYPHS = '0123456789';
const CELL_W = 72;
const CELL_H = 112;
const FONT_PX = 92;
const MAX_NUMBERS = 64;
const MAX_DIGITS = 5;
const MAX_GLYPHS = MAX_NUMBERS * MAX_DIGITS;

/** Duração (s), altura do número (px de tela) e cor de cada tipo. */
const STYLE: Record<DamageKind, { life: number; px: number; color: THREE.Color }> = {
  dealt: { life: 1.05, px: 18, color: new THREE.Color('#f5efe4') },
  taken: { life: 1.05, px: 18, color: new THREE.Color('#ff7a68') },
  kill: { life: 1.3, px: 21, color: new THREE.Color('#ffc857') },
};
/** Golpe que soma ao número ainda novo da mesma tropa (s). */
const MERGE_WINDOW = 0.42;

interface Num {
  active: boolean;
  unit: number;
  value: number;
  kind: DamageKind;
  /** Fração da vida máxima que o golpe tirou (golpe grande fica um pouco maior). */
  weight: number;
  pos: THREE.Vector3;
  age: number;
  life: number;
  born: number;
  bump: number;
  side: number;
  /** Afastamento vertical para não cobrir outro número (px), suavizado. */
  stack: number;
  sx: number;
  sy: number;
  w: number;
  h: number;
  onScreen: boolean;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
/** Saída com um passo curto além do fim (≈6%). */
const easeOutBack = (t: number) => {
  const c = 1.2;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec2 iOff;
attribute vec2 iSize;
attribute vec2 iUv;
attribute vec4 iCol;
uniform vec2 uRes;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0);
  vec2 px = iOff + position.xy * iSize;
  c.xy += px * 2.0 / uRes * c.w;
  gl_Position = c;
  vUv = vec2(iUv.x + (position.x + 0.5) * iUv.y, position.y + 0.5);
  vCol = iCol;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 t = texture2D(uMap, vUv);
  // atlas: vermelho = preenchimento, alfa = preenchimento + contorno; o contorno fica escuro, o miolo na cor
  vec3 rgb = mix(vec3(0.035, 0.04, 0.05), vCol.rgb, t.r);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(rgb, a);
  #include <colorspace_fragment>
}`;

export class DamageNumbers {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private readonly tex: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly nums: Num[] = [];
  /** Largura de cada algarismo (fração da célula) e o avanço até o próximo (px do atlas). */
  private readonly adv = new Float32Array(GLYPHS.length);
  private readonly aPos: THREE.InstancedBufferAttribute;
  private readonly aOff: THREE.InstancedBufferAttribute;
  private readonly aSize: THREE.InstancedBufferAttribute;
  private readonly aUv: THREE.InstancedBufferAttribute;
  private readonly aCol: THREE.InstancedBufferAttribute;
  private readonly order: Num[] = [];
  private readonly v = new THREE.Vector3();
  private clock = 0;
  private count = 0;

  constructor(scene: THREE.Scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CELL_W * GLYPHS.length;
    this.canvas.height = CELL_H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.anisotropy = 4;
    this.paint();
    // a fonte é embutida (@fontsource); se ainda não carregou, o atlas é refeito quando ela chegar
    document.fonts?.load(`700 ${FONT_PX}px "Barlow Semi Condensed"`).then(
      () => this.paint(),
      () => undefined,
    );

    const base = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX_GLYPHS * n), n).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', (this.aPos = attr(3)));
    this.geo.setAttribute('iOff', (this.aOff = attr(2)));
    this.geo.setAttribute('iSize', (this.aSize = attr(2)));
    this.geo.setAttribute('iUv', (this.aUv = attr(2)));
    this.geo.setAttribute('iCol', (this.aCol = attr(4)));
    this.geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uMap: { value: this.tex }, uRes: { value: new THREE.Vector2(1, 1) } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    this.mesh.visible = false;
    scene.add(this.mesh);
    for (let i = 0; i < MAX_NUMBERS; i++)
      this.nums.push({
        active: false,
        unit: -1,
        value: 0,
        kind: 'dealt',
        weight: 0,
        pos: new THREE.Vector3(),
        age: 0,
        life: 1,
        born: 0,
        bump: 0,
        side: 0,
        stack: 0,
        sx: 0,
        sy: 0,
        w: 0,
        h: 0,
        onScreen: false,
      });
  }

  /** Desenha o atlas: contorno escuro arredondado e sombra curta no alfa, preenchimento no vermelho. */
  private paint(): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.font = `700 ${FONT_PX}px "Barlow Semi Condensed", "Barlow Condensed", "Arial Narrow", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = 0; i < GLYPHS.length; i++) {
      const ch = GLYPHS[i]!;
      const x = i * CELL_W + CELL_W / 2;
      const y = CELL_H / 2 + 4;
      this.adv[i] = ctx.measureText(ch).width;
      // sombra: borrão escuro um pouco abaixo (só alfa; o vermelho fica 0 = cor do contorno)
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 3;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = 11;
      ctx.strokeText(ch, x, y);
      ctx.restore();
      ctx.fillStyle = '#ff0000';
      ctx.fillText(ch, x, y);
    }
    this.tex.needsUpdate = true;
  }

  /**
   * Golpe numa tropa: `value` de vida tirada, em `pos` (mundo, acima da barra de vida). Golpes seguidos da mesma tropa
   * somam no número ainda novo dela.
   */
  add(unit: number, value: number, pos: THREE.Vector3, kind: DamageKind, weight: number): void {
    if (!(value > 0)) return;
    let oldest: Num | null = null;
    let free: Num | null = null;
    for (const n of this.nums) {
      if (n.active && n.unit === unit && n.age < MERGE_WINDOW && (n.kind === kind || kind === 'kill')) {
        n.value += value;
        n.weight += weight;
        if (kind === 'kill' && n.kind !== 'kill') {
          n.kind = 'kill';
          n.life = STYLE.kill.life;
        }
        // o número dá um toque e ganha tempo de leitura (sem voltar no tempo: a subida segue de onde está)
        n.bump = 1;
        n.life = Math.max(n.life, n.age + STYLE[n.kind].life * 0.75);
        return;
      }
      if (!n.active) free ??= n;
      else if (!oldest || n.born < oldest.born) oldest = n;
    }
    const n = free ?? oldest!;
    n.active = true;
    n.unit = unit;
    n.value = value;
    n.kind = kind;
    n.weight = weight;
    n.pos.copy(pos);
    n.age = 0;
    n.life = STYLE[kind].life;
    n.born = this.clock++;
    n.bump = 0;
    // deriva lateral pequena, alternando, para golpes vizinhos abrirem leque
    n.side = ((n.born * 0.618) % 1) * 2 - 1;
    // ainda sem lugar: no primeiro quadro ele já nasce no vão livre (sem passar por cima de outro)
    n.stack = NaN;
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    let any = false;
    for (const n of this.nums) {
      if (!n.active) continue;
      n.age += dt;
      if (n.age >= n.life) {
        n.active = false;
        continue;
      }
      n.bump *= Math.exp(-dt * 13);
      any = true;
    }
    if (!any) {
      if (this.mesh.visible) {
        this.mesh.visible = false;
        this.geo.instanceCount = 0;
      }
      return;
    }
    this.mesh.visible = true;
    this.mat.uniforms.uRes!.value.set(width, height);

    // tela: posição projetada, tamanho e caixa de cada número
    const order = this.order;
    order.length = 0;
    for (const n of this.nums) {
      if (!n.active) continue;
      this.v.copy(n.pos).project(camera);
      n.onScreen = this.v.z < 1 && Math.abs(this.v.x) < 1.2 && Math.abs(this.v.y) < 1.2;
      if (!n.onScreen) continue;
      n.sx = (this.v.x * 0.5 + 0.5) * width;
      n.sy = (this.v.y * 0.5 + 0.5) * height;
      const st = STYLE[n.kind];
      n.h = st.px * (1 + Math.min(0.22, n.weight * 0.6));
      n.w = this.textWidth(Math.round(n.value)) * (n.h / FONT_PX) + 6;
      order.push(n);
    }
    // afasta na vertical os que se encontram (mais antigos ficam, os novos sobem por cima); suave, sem pulo
    order.sort((a, b) => a.born - b.born);
    const k = 1 - Math.exp(-dt * 16);
    for (let i = 0; i < order.length; i++) {
      const n = order[i]!;
      let want = 0;
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let j = 0; j < i; j++) {
          const o = order[j]!;
          const oy = o.sy + o.stack + this.rise(o);
          const ny = n.sy + want + this.rise(n);
          if (Math.abs(o.sx - n.sx) < (o.w + n.w) * 0.5 && Math.abs(oy - ny) < (o.h + n.h) * 0.5) {
            want = oy + (o.h + n.h) * 0.5 + 1 - n.sy - this.rise(n);
            moved = true;
          }
        }
        if (!moved) break;
      }
      // subir para sair de cima de outro é na hora (o alvo anda contínuo); voltar para baixo é suave
      n.stack = Number.isNaN(n.stack) || want > n.stack ? want : n.stack + (want - n.stack) * k;
    }

    // algarismos
    let g = 0;
    const pos = this.aPos.array as Float32Array;
    const off = this.aOff.array as Float32Array;
    const size = this.aSize.array as Float32Array;
    const uv = this.aUv.array as Float32Array;
    const col = this.aCol.array as Float32Array;
    for (const n of order) {
      const st = STYLE[n.kind];
      const t = Math.min(1, n.age / 1.05);
      const appear = Math.min(1, n.age / 0.17);
      const pop = 0.72 + 0.28 * easeOutBack(appear);
      const scale = pop * (1 + 0.16 * n.bump * n.bump);
      const fadeIn = Math.min(1, n.age / 0.07);
      const out = Math.max(0, (n.age - (n.life - 0.36)) / 0.36);
      const alpha = fadeIn * (1 - out * out);
      const k2 = (n.h * scale) / FONT_PX;
      const text = String(Math.round(n.value));
      const total = this.textWidth(text) * k2;
      let x = -total / 2 + n.side * 7 * easeOutCubic(t);
      const y = this.rise(n) + n.stack;
      for (let c = 0; c < text.length && g < MAX_GLYPHS; c++) {
        const d = text.charCodeAt(c) - 48;
        const adv = this.adv[d]! * k2;
        pos[g * 3] = n.pos.x;
        pos[g * 3 + 1] = n.pos.y;
        pos[g * 3 + 2] = n.pos.z;
        off[g * 2] = x + adv / 2;
        off[g * 2 + 1] = y;
        size[g * 2] = CELL_W * k2;
        size[g * 2 + 1] = CELL_H * k2;
        uv[g * 2] = d / GLYPHS.length;
        uv[g * 2 + 1] = 1 / GLYPHS.length;
        col[g * 4] = st.color.r;
        col[g * 4 + 1] = st.color.g;
        col[g * 4 + 2] = st.color.b;
        col[g * 4 + 3] = alpha;
        x += adv;
        g++;
      }
    }
    this.count = g;
    this.geo.instanceCount = g;
    for (const a of [this.aPos, this.aOff, this.aSize, this.aUv, this.aCol]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, g * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** Quanto o número já subiu (px): rápido no começo, assentando. */
  private rise(n: Num): number {
    return 10 + 26 * easeOutCubic(Math.min(1, n.age / 1.05));
  }

  private textWidth(v: number | string): number {
    const s = typeof v === 'string' ? v : String(v);
    let w = 0;
    for (let i = 0; i < s.length; i++) w += this.adv[s.charCodeAt(i) - 48] ?? 0;
    return w;
  }

  /** Números na tela agora (testes e medição). */
  get glyphs(): number {
    return this.count;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
