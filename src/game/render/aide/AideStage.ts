/**
 * O ajudante de ordens em cena (29/12, `docs/AJUDANTE_DE_ORDENS.md`): estúdio próprio, desenhado pelo mesmo renderizador do jogo (nenhum contexto a
 * mais). Em tela cheia ele ocupa o lugar do quadro do mapa; no retrato, entra num retângulo por cima do quadro pronto.
 */
import * as THREE from 'three';
import type { Clip } from '../../audio/AudioService.ts';
import { Acting, readLips, type Direction, type Track } from './acting.ts';
import { Bust } from './Bust.ts';
import { LIPS } from './lips.ts';

/** Tomadas de tela cheia: o cumprimento e o clarão com a guerra declarada. */
export type AideShot = 'greet' | 'alarm';
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** O clarão espera a imagem abrir depois do corte (s). */
const FLASH_AT = 0.2;
/** Pausa entre duas falas em sequência, quando o som está travado e só a legenda corre. */
const GAP = 0.18;
/** O retrato abre e fecha em tanto (s) e fica mais um pouco depois da fala. */
const OPEN_S = 0.22;
const LINGER_S = 0.7;
const FOV = 24;
const HALF = Math.tan((FOV * Math.PI) / 360);

type P2 = readonly [number, number];
/** Fundo do retrato durante as ordens. */
const BOOTH = new THREE.Color('#151d26');

export class AideStage {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  private readonly key = new THREE.DirectionalLight('#ffe2bd', 3.4);
  private readonly rim = new THREE.DirectionalLight('#8fc0ff', 2.2);
  private readonly blast = new THREE.PointLight('#ff8a3c', 0, 40, 1.6);
  private readonly dawn = new THREE.Group();
  private readonly war = new THREE.Group();
  private readonly flash = new THREE.Mesh(
    new THREE.CircleGeometry(1, 9),
    new THREE.MeshBasicMaterial({
      color: '#ffb65c',
      toneMapped: false,
      transparent: true,
    }),
  );
  private readonly embers: THREE.InstancedMesh;
  private readonly bust: Bust;
  private readonly acting = new Acting();
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tracks = new Map<string, Track>();
  private readonly dir: Direction = {
    line: null,
    track: null,
    at: 0,
    stage: null,
    shock: Infinity,
    still: false,
  };

  shot: AideShot | null = null;
  /** Retrato aberto também em silêncio. */
  hold = false;
  private shotAt = 0;
  private line: {
    clips: readonly Clip[];
    since: number;
    heard: number;
  } | null = null;
  private quietAt = -Infinity;
  private open = 0;

  /** `voice`: a gravação que se ouve agora e o segundo dela. */
  constructor(
    private readonly gl: THREE.WebGLRenderer,
    accent: string,
    private readonly voice: () => { id: string; at: number } | null,
    private readonly still: boolean,
  ) {
    const { scene, key, rim } = this;
    scene.background = BOOTH;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -3.2,
      right: 3.2,
      top: 2.6,
      bottom: -3.8,
      near: 1,
      far: 20,
    });
    key.shadow.bias = -0.004;
    key.position.set(-5, 5, 6.5);
    rim.position.set(6, 2.5, -4);
    this.blast.position.set(6.5, 0.4, 3.6);
    scene.add(key, rim, new THREE.HemisphereLight('#b9c9dc', '#6a4f3c', 1.5), this.blast);
    this.buildScenery();
    this.bust = new Bust(accent);
    scene.add(this.bust.root);
    this.embers = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.03), new THREE.MeshBasicMaterial({ color: '#ff9d4a', toneMapped: false }), 26);
    this.embers.frustumCulled = false;
    scene.add(this.embers);
  }

  /** Prepara tudo atrás da cobertura de carregamento: programas da placa e o primeiro desenho, num canto de um pixel. */
  async warm(): Promise<void> {
    this.update(performance.now(), 1 / 60);
    this.frame(1, 1);
    // os dois fundos entram uma vez, para nenhum programa surgir no meio da cena
    this.dawn.visible = this.war.visible = this.embers.visible = true;
    await this.with(() => this.gl.compileAsync(this.scene, this.cam));
    this.paint({ x: 0, y: 0, w: 1, h: 1 }, 1);
  }

  /** Começa a dizer as falas, na ordem. A voz é tocada por quem chama; aqui entra o rosto. */
  say(clips: readonly Clip[], lang: string): void {
    this.line = clips.length ? { clips, since: performance.now(), heard: 0 } : null;
    for (const c of clips) {
      const l = LIPS[lang]?.[c.id];
      if (l) this.tracks.set(c.id, readLips(l));
      else this.tracks.delete(c.id);
    }
  }

  play(shot: AideShot | null): void {
    this.shot = shot;
    this.shotAt = performance.now();
  }

  /** Falando agora, ou acabou de falar. */
  get talking(): boolean {
    return this.hold || this.line !== null || performance.now() - this.quietAt < LINGER_S * 1000;
  }

  update(now: number, dt: number): void {
    const said = this.speech(now);
    const { dir, shot } = this;
    const s = shot ? (now - this.shotAt) / 1000 : Infinity;
    const track = said ? (this.tracks.get(said.id) ?? null) : null;
    dir.still = this.still;
    dir.line = track ? said!.id : null;
    dir.track = track;
    dir.at = said?.at ?? 0;
    dir.stage = null;
    dir.shock = Infinity;
    if (shot === 'greet') {
      // olhava o campo; percebe quem chegou e vira
      if (s < 0.32) dir.stage = { yaw: 0.7, gazeX: 0.12, squint: 0.35, browR: 0.1 };
    } else if (shot === 'alarm') {
      dir.shock = s - FLASH_AT;
      // depois do clarão procura de onde veio e só então encara e avisa
      if (s < FLASH_AT + 0.16) dir.stage = { smileL: 0, smileR: 0, squint: 0.15 };
      else if (s < FLASH_AT + 0.56) dir.stage = { yaw: 0.5, gazeX: 0.25, smileL: 0, smileR: 0 };
      else if (s > 2.45) dir.stage = { yaw: 0.45, gazeX: 0.3 };
    }
    const step = Math.min(dt, 0.1);
    const a = this.acting;
    a.step(step, dir);
    const h = a.head;
    this.turn.set(h.pitch, h.yaw, h.roll);
    // a cabeça gira na base do crânio; os ombros acompanham de leve
    const { skull, body, root } = this.bust;
    skull.rotation.copy(this.turn);
    skull.position.set(0, -0.95, -0.25).add(this.pivot.set(0, 0.95, 0.25).applyEuler(this.turn));
    skull.position.y += h.lift * 0.35;
    body.position.y = h.lift;
    body.rotation.y = h.yaw * 0.22;
    root.position.z = h.lean;
    root.rotation.x = h.lean * 0.12;
    this.bust.pose(a.mouth, a.look);

    const war = shot === 'alarm';
    const boom = war && s > FLASH_AT ? Math.exp(-(s - FLASH_AT) * (this.still ? 6 : 2.6)) : 0;
    this.blast.intensity = (war ? 14 * (0.75 + 0.25 * Math.sin(now / 77) * Math.sin(now / 137)) : 0) + (this.still ? 60 : 210) * boom;
    this.key.intensity = war ? 1.9 : 3.4;
    this.rim.intensity = war ? 1.5 : 2.2;
    this.dawn.visible = shot === 'greet';
    this.war.visible = war;
    this.flash.scale.setScalar(war ? 1.2 + 7 * boom * (1 - boom * 0.55) : 0.001);
    (this.flash.material as THREE.MeshBasicMaterial).opacity = Math.min(1, boom * 1.6);
    this.shake = this.still ? 0 : boom * 0.07;
    this.drift(now / 1000, war && s > 0.2 && !this.still);
    this.open = Math.min(1, Math.max(0, this.open + (this.talking && !shot ? step : -step) / OPEN_S));
  }

  private readonly pivot = new THREE.Vector3();
  private shake = 0;

  /** Desenha em tela cheia, no lugar do mapa. `w`, `h` em px da página. */
  drawFull(now: number, w: number, h: number): void {
    const s = (now - this.shotAt) / 1000;
    this.frame(w, h, s);
    this.paint(null, h);
  }

  /** Desenha o retrato por cima do quadro do mapa, abrindo do meio como um obturador. Devolve se há o que ver. */
  drawInset(box: Box, h: number): boolean {
    if (this.open <= 0.01 || box.w < 8) return false;
    const k = this.open * this.open * (3 - 2 * this.open);
    this.frame(box.w, box.h);
    this.paint(box, h, k);
    return true;
  }

  get insetOpen(): number {
    return this.open;
  }

  dispose(): void {
    this.bust.dispose();
    for (const o of [this.embers, this.flash, ...this.dawn.children, ...this.war.children] as THREE.Mesh[]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.embers.dispose();
    this.key.shadow.map?.dispose();
  }

  /** O que se ouve agora; com o som travado, a fala corre pelo relógio, junto com a legenda. */
  private speech(now: number): { id: string; at: number } | null {
    const l = this.line;
    if (!l) return null;
    const v = this.voice();
    if (v && l.clips.some((c) => c.id === v.id)) {
      l.heard = now;
      return v;
    }
    let at = (now - l.since) / 1000 - 0.45;
    const all = l.clips.reduce((n, c) => n + (this.tracks.get(c.id)?.secs ?? 0) + GAP, 0);
    if (l.heard ? now - l.heard > 600 : at > all) {
      this.line = null;
      this.quietAt = now;
      return null;
    }
    // já se ouviu a voz: entre uma fala e outra, ele espera de boca fechada. Antes disso, dá um instante para o som chegar
    if (l.heard || at < 0) return null;
    for (const c of l.clips) {
      const secs = this.tracks.get(c.id)?.secs ?? 0;
      if (at < secs) return { id: c.id, at };
      at -= secs + GAP;
    }
    return null;
  }

  /** Enquadra o busto na proporção pedida: em pé, mais longe; deitado, com ele fora do centro. */
  private frame(w: number, h: number, s = 0): void {
    const { cam } = this;
    const aspect = w / h;
    const full = this.shot !== null;
    // em tela cheia cabe o capacete com folga; no retrato, só o rosto
    const wide = full ? 2.75 : 2.3;
    const tall = full ? 3.9 : 2.85;
    let d = Math.max(tall / (2 * HALF), wide / (2 * HALF * aspect));
    let ang = full ? 0 : -0.3;
    let tx = 0;
    let ty = full ? -0.42 : -0.1;
    if (full) {
      const k = this.still ? 0.5 : Math.min(1, s / 3.4);
      if (this.shot === 'greet') {
        d *= 1.08 - 0.1 * k;
        ang = -0.5 + 0.16 * k;
      } else {
        d *= 1 - 0.09 * k;
        ty += 0.1;
        ang = 0.3 - 0.1 * k;
      }
      // deitado, as faixas de cinema comem um pouco de cima e de baixo
      if (aspect > 1.2) {
        tx = this.shot === 'greet' ? 0.7 : -0.6;
        d *= 1.2;
        ty += 0.12;
      }
      // em pé sobra altura: o rosto fica acima do meio, com o casaco embaixo
      const spare = d * 2 * HALF - tall;
      ty -= spare * 0.1;
    }
    cam.position.set(tx + Math.sin(ang) * d + Math.sin(s * 71) * this.shake, ty + 0.25 + Math.sin(s * 83 + 1) * this.shake, Math.cos(ang) * d);
    cam.lookAt(tx, ty, 0.2);
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }

  /** Roda com as sombras e o tom deste estúdio, e devolve o renderizador como o jogo deixou. */
  private with<R>(run: () => R): R {
    const { gl } = this;
    const keep = {
      on: gl.shadowMap.enabled,
      due: gl.shadowMap.needsUpdate,
      exp: gl.toneMappingExposure,
      map: gl.toneMapping,
      clear: gl.autoClear,
      to: gl.getRenderTarget(),
    };
    gl.shadowMap.enabled = true;
    gl.shadowMap.needsUpdate = true;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.02;
    gl.setRenderTarget(null);
    try {
      return run();
    } finally {
      gl.setRenderTarget(keep.to);
      gl.shadowMap.enabled = keep.on;
      gl.shadowMap.needsUpdate = keep.due;
      gl.toneMappingExposure = keep.exp;
      gl.toneMapping = keep.map;
      gl.autoClear = keep.clear;
    }
  }

  private readonly view = new THREE.Vector4();

  private paint(box: Box | null, h: number, k = 1): void {
    const { gl, view } = this;
    this.with(() => {
      if (!box) return gl.render(this.scene, this.cam);
      gl.getViewport(view);
      const y = h - box.y - box.h;
      gl.setViewport(box.x, y, box.w, box.h);
      gl.setScissor(box.x, y + (box.h * (1 - k)) / 2, box.w, box.h * k);
      gl.setScissorTest(true);
      gl.autoClear = true;
      gl.render(this.scene, this.cam);
      gl.setScissorTest(false);
      gl.setViewport(view);
    });
  }

  private readonly spot = new THREE.Object3D();
  /** Brasas que o vento leva, longe do rosto. */
  private drift(t: number, on: boolean): void {
    this.embers.visible = on;
    if (!on) return;
    const o = this.spot;
    for (let i = 0; i < this.embers.count; i++) {
      const r = (k: number): number => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      const run = (t * (0.6 + r(1) * 0.9) + r(2) * 9) % 9;
      o.position.set(4.5 - run, 2.4 - r(3) * 4.8 + run * 0.12, -2.4 + r(4) * 1.6);
      o.rotation.set(t * 2.5 + i, t * 0.6, i);
      o.scale.setScalar(0.5 + r(5));
      o.updateMatrix();
      this.embers.setMatrixAt(i, o.matrix);
    }
    this.embers.instanceMatrix.needsUpdate = true;
  }

  /** Fundo de cartaz, em cores chapadas: a alvorada sobre as serras e, na guerra, o mesmo horizonte em chamas. */
  private buildScenery(): void {
    const flat = (color: string, z: number, pts: readonly P2[], to: THREE.Group): void => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      m.position.z = z;
      to.add(m);
    };
    const W = 34;
    const bands = (to: THREE.Group, rows: readonly (readonly [string, number, number])[]): void => rows.forEach(([c, top, low]) => flat(c, -30, [[-W, low], [W, low], [W, top], [-W, top]], to)); // prettier-ignore
    const ridge = (to: THREE.Group, c: string, z: number, line: readonly number[]): void => {
      const step = (W * 2) / (line.length - 1);
      flat(c, z, [[-W, -16], ...line.map((y, i) => [-W + i * step, y] as const), [W, -16]], to);
    };
    const disc = (r: number, x: number, y: number, n = 18): P2[] =>
      Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);
    const { dawn, war } = this;
    bands(dawn, [['#3d566b', 16, 6.2], ['#5f7582', 6.2, 3.2], ['#93938e', 3.2, 0.8], ['#c9a583', 0.8, -1.2], ['#e2b483', -1.2, -16]]); // prettier-ignore
    flat('#ecc795', -29.8, disc(3.1, -6.4, -0.6), dawn);
    flat('#fbe6bd', -29.6, disc(2.2, -6.4, -0.6), dawn);
    ridge(dawn, '#a08a7c', -29, [-1.6, -0.4, -1.4, 0.3, -0.8, -1.8, -0.9, 0.9, -0.4, -1.5, -0.2, 1.1, -0.7, -1.6, -0.6, -1.4]);
    ridge(dawn, '#6e6a68', -28, [-2.6, -1.9, -3, -2.2, -3.1, -2.4, -3.3, -2.6, -1.8, -2.9, -2.3, -3.2, -1.9, -2.7, -2.1, -3]);
    ridge(dawn, '#3f4549', -27, [-3.8, -4.4, -3.9, -4.6, -4.1, -4.5, -4, -4.7, -4.2, -3.8, -4.5, -4.1, -4.6, -4, -4.3, -3.9]);
    // quartel ao longe: torre, antena e galpões
    for (const b of [[-11.6, -10.9, -1.9], [-10.9, -8.6, -3.2], [6.9, 9.4, -3.1], [9.7, 10.3, -1.5], [12.4, 15, -3.3]] as const) flat('#3f4549', -26.9, [[b[0], -6], [b[1], -6], [b[1], b[2]], [b[0], b[2]]], dawn); // prettier-ignore
    flat(
      '#3f4549',
      -26.9,
      [
        [9.94, -1.6],
        [10.06, -1.6],
        [10.02, 0.9],
        [9.98, 0.9],
      ],
      dawn,
    );

    bands(war, [['#171b26', 16, 6.2], ['#2a2530', 6.2, 3.2], ['#4b2c30', 3.2, 0.8], ['#83382c', 0.8, -1.2], ['#c65a2c', -1.2, -16]]); // prettier-ignore
    this.flash.position.set(9.5, -0.6, -28.7);
    war.add(this.flash);
    ridge(war, '#4a2628', -29, [-1.6, -0.4, -1.4, 0.3, -0.8, -1.8, -0.9, 0.9, -0.4, -1.5, -0.2, 1.1, -0.7, -1.6, -0.6, -1.4]);
    // colunas de fumaça, em blocos
    for (const [x, k] of [[9.5, 1], [-12, 0.75], [15.5, 0.6]] as const) flat('#1f1b23', -28.5, ([[-0.5, -5], [0.5, -5], [0.9, -1.5], [2, 0.6], [1.7, 2.6], [3.4, 4.4], [2.9, 7.4], [4.6, 10], [0.6, 11], [-0.2, 8], [-1.3, 6.2], [-0.4, 3.8], [-1.2, 1.6], [-0.3, -0.6]] as const).map(([a, b]) => [x + a * k, -3 + (b + 3) * k] as const), war); // prettier-ignore
    ridge(war, '#141419', -27, [-3.4, -4.2, -3.6, -4.4, -3.9, -4.3, -3.8, -4.5, -4, -3.6, -4.3, -3.9, -4.4, -3.8, -4.1, -3.7]);
    // o cartaz fica de frente para a câmera de cada tomada
    dawn.rotation.y = -0.42;
    war.rotation.y = 0.24;
    this.scene.add(dawn, war);
  }
}
