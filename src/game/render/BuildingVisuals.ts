import { ARCH, type ArchStyle } from '../../../shared/sim/architecture.ts';
import { BuildingDamage, damageBudget, damageStage, type Break } from './buildingDamage.ts';
import { ModelCollider } from './vfx/modelCollider.ts';
import { eucalyptusCell } from './models/production.ts';
import * as THREE from 'three';
import { BUILDINGS, type BuildingType } from '../../../shared/sim/config.ts';
import { HealthBar, selectionRing } from './HealthBar.ts';
import { eraLayerMaterial, groundMaterial, accentMaterial, buildingBodyMaterial, epochUniforms, withFog, type BodyTone } from './materials.ts';
import type { EraAnchors } from './models/hq.ts';
import { cinematicSmokeTexture, volumetricSmokeTexture } from './textures.ts';
import { animRestPivot, buildingModel, type BuildingModel, type LocalStyle, type ModelAnim } from './models/buildingModels.ts';
import { PUMP, pumpPose } from './models/pumpjack.ts';
import { cropCell } from './models/crops.ts';
import { epochDerrick } from './models/epochWorks.ts';
import { buildEraProps, roofSampler, type EraProps } from './models/eraProps.ts';
import { SpaceLaunch } from './SpaceLaunch.ts';
import type { SpecId } from '../../../shared/sim/upgrades.ts';
import { C, PartBuilder, type ModelLayers } from './models/kit.ts';
import { box, cyl, factionColor, mat, mesh, sharedMaterial } from './palette.ts';
import { findFireAnchors, type FireAnchor } from './vfx/fireAnchors.ts';
import { SurfaceField } from './vfx/surfaceField.ts';
import { ChimneySmoke } from './ChimneySmoke.ts';
import { SolidBatch } from './SolidBatch.ts';

export function layerMeshes(l: ModelLayers, owner: number, era = 1, tone: BodyTone | null = null): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const [geo, layer] of [
    [l.body, 'body'],
    [l.accent, 'accent'],
    [l.glass, 'glass'],
  ] as const) {
    if (!geo.getAttribute('position')) continue;
    const m = new THREE.Mesh(geo, eraLayerMaterial(layer, owner, era, tone));
    // a camada fica marcada para a troca de aparência quando a nação muda de era
    m.userData.layer = layer;
    m.userData.tone = tone;
    m.castShadow = true;
    m.receiveShadow = true;
    out.push(m);
  }
  return out;
}

/**
 * Painel fotovoltaico: vidro azul-escuro sobre as células, liso e um pouco metálico, então o sol do jogo brilha nele
 * de acordo com o ângulo entre o sol, o painel e a câmera (reflexo especular), sem textura fotográfica.
 */
function solarPanelMaterial(): THREE.Material {
  return sharedMaterial('solar-panel', () => {
    const m = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.45, envMapIntensity: 1.3 }));
    // reflexo 15% mais fraco (16/12): o brilho do sol no painel ofuscava a usina de perto
    const fog = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (shader, renderer) => {
      fog(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        reflectedLight.directSpecular *= ${SOLAR_GLARE.toFixed(2)};
        reflectedLight.indirectSpecular *= ${SOLAR_GLARE.toFixed(2)};`,
      );
    };
    const key = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => key() + '-solar' + SOLAR_GLARE;
    return m;
  });
}

/** Força do reflexo do painel solar (1 = vidro liso; 0,85 desde 16/12). */
export const SOLAR_GLARE = 0.85;

export interface BuildingVisualOptions {
  center: THREE.Vector2;
  cellSize: number;
  mapWidth: number;
  /** Células de recurso reivindicadas (só para edifícios próprios de coleta). */
  claims?: number[];
  /** Efeitos decorativos (fumaça) — desligados no preset Mobile/Baixo. */
  effects?: boolean;
  /** Ultra: fumaça volumétrica. */
  ultra?: boolean;
  /** Ultra+: fumaça densa e dispersa pelo vento (mais partículas, maiores e mais suaves). */
  cinematic?: boolean;
  /** Nível e especialização iniciais (Fase 4). */
  level?: number;
  spec?: SpecId | null;
  /** Era da nação dona (aparência das construções). */
  era?: number;
  /** Grande Guerra: a guerra do país do dono (1 = 1914, 2 = 1939), que escolhe o modelo no lugar da era. */
  war?: number;
  /** Distância da câmera a partir da qual as peças pequenas dos módulos somem (LOD). */
  lodDistance?: number;
  /** Giro do modelo em torno de y (ex.: porto com o cais virado para a água). */
  facing?: number;
  /** Lado em células, quando difere do padrão do tipo (`sizeOf`). */
  size?: number;
  /** Jeito local da nação dona: tradição do mapa Deserto (`models/desertStyle.ts`) ou região da Grande Guerra (`models/europeHomes.ts`). */
  tradition?: LocalStyle | null;
  /** Arquitetura evolutiva (18/12): estágio e estilo iniciais (casa, residencial, fazenda e escola). */
  arch?: { stage: number; style: ArchStyle } | null;
}

/** Distância padrão do LOD dos módulos de melhoria. */
const DEFAULT_LOD = 80;
/** Ciclos do cavalo-mecânico: ≈ 13 golpes por minuto, como um poço real. */
const PUMP_SPEED = 1.4;

/** Qualidade da fumaça: simples (Mobile/Equilibrado/Alto), volumétrica (Ultra) e cinematográfica (Ultra+). */
export type SmokeMode = 'basic' | 'volumetric' | 'cinematic';

/** Direção do vento (horizontal) compartilhada por toda a fumaça. */
const WIND_X = 0.94;
const WIND_Z = 0.34;

/** Fumaça contínua de chaminé: sprites reciclados, subindo, crescendo e sumindo. */
class Smoke {
  readonly group = new THREE.Group();
  private readonly puffs: { s: THREE.Sprite; phase: number; m: THREE.SpriteMaterial; spin: number; seed: number; side: number; lift: number }[] = [];

  /** Fumaça simples: todas as baforadas num desenho só. */
  private readonly simple: ChimneySmoke | null = null;

  constructor(
    tops: [number, number, number][],
    private readonly mode: SmokeMode = 'basic',
  ) {
    if (mode === 'basic') {
      this.simple = new ChimneySmoke(tops);
      this.group.add(this.simple.mesh);
      return;
    }
    const count = mode === 'cinematic' ? 30 : 16;
    const map = mode === 'cinematic' ? cinematicSmokeTexture() : volumetricSmokeTexture();
    for (const [x, y, z] of tops) {
      for (let i = 0; i < count; i++) {
        const m = new THREE.SpriteMaterial({ map, color: '#8d8f90', transparent: true, depthWrite: false, opacity: 0 });
        const sp = new THREE.Sprite(m);
        sp.position.set(x, y, z);
        sp.userData.origin = [x, y, z];
        this.group.add(sp);
        this.puffs.push({
          s: sp,
          phase: i / count,
          m,
          spin: (Math.random() - 0.5) * 0.6,
          seed: Math.random() * 10,
          // cada partícula se abre para um lado da pluma e sobe um pouco diferente
          side: (Math.random() - 0.5) * 2,
          lift: 0.8 + Math.random() * 0.4,
        });
      }
    }
  }

  update(dt: number): void {
    this.simple?.update(dt);
    for (const p of this.puffs) {
      const [x, y, z] = p.s.userData.origin as [number, number, number];
      if (this.mode === 'cinematic') {
        // vida longa: a pluma sobe, deita com o vento e se espalha em um véu largo e ralo
        p.phase = (p.phase + dt * 0.07) % 1;
        const t = p.phase;
        const drift = Math.pow(t, 1.45) * 7.5;
        const spread = Math.pow(t, 1.2) * 2.4 * p.side;
        const turbX = Math.sin(t * 7 + p.seed) * 0.45 * t + Math.sin(t * 17 + p.seed * 2) * 0.12 * t;
        const turbZ = Math.cos(t * 6 + p.seed) * 0.4 * t;
        p.s.position.set(
          x + drift * WIND_X - spread * WIND_Z + turbX,
          y + Math.pow(t, 0.55) * 5.2 * p.lift,
          z + drift * WIND_Z + spread * WIND_X + turbZ,
        );
        const sc = 0.6 + Math.pow(t, 0.75) * 6.5;
        p.s.scale.set(sc, sc * 0.92, sc);
        p.m.rotation += p.spin * dt * 0.6;
        // sai escura e quente perto da chaminé, clareia ao subir e fica levemente azulada ao dispersar
        const c = 0.34 + t * 0.4;
        p.m.color.setRGB(c, c * 0.995, c * (0.97 + t * 0.05));
        // muitas partículas finas e sobrepostas: transições suaves, sem "bolhas" visíveis
        p.m.opacity = Math.min(1, t * 6) * Math.pow(1 - t, 1.6) * 0.52;
      } else {
        p.phase = (p.phase + dt * 0.11) % 1;
        const t = p.phase;
        // pluma: sobe rápido na saída e é dobrada pelo vento (deriva cresce com t^1,6), com turbulência
        const drift = Math.pow(t, 1.6);
        const turb = Math.sin(t * 9 + p.seed) * 0.25 * t;
        p.s.position.set(x + drift * 4.5 + turb, y + Math.sqrt(t) * 4.2, z + drift * 1.6 + Math.cos(t * 7 + p.seed) * 0.2 * t);
        const sc = 0.45 + Math.pow(t, 0.8) * 4.2;
        p.s.scale.set(sc, sc, sc);
        p.m.rotation += p.spin * dt;
        // sai escura e quente, clareia e se dissipa
        const c = 0.38 + t * 0.32;
        p.m.color.setRGB(c, c * 0.99, c * 0.97);
        p.m.opacity = Math.min(1, t * 8) * Math.pow(1 - t, 1.3) * 0.85;
      }
    }
  }

  dispose(): void {
    this.simple?.dispose();
    for (const p of this.puffs) p.m.dispose();
  }
}

/** Rotação das hélices do drone de vigilância (rad/s): rápida, mas abaixo do ponto em que as pás piscam a 60 fps. */
const DRONE_ROTOR_SPEED = 22;

export class BuildingVisual {
  readonly group = new THREE.Group();
  private readonly model = new THREE.Group();
  /** Corpo do modelo no nível atual (base + módulos de melhoria). */
  private readonly parts = new THREE.Group();
  /** Peças pequenas dos módulos (somem em zoom distante). */
  private readonly detail = new THREE.Group();
  private readonly scaffold: THREE.Group;
  private crane: THREE.Group | null = null;
  private readonly ring: THREE.Mesh;
  readonly hp: HealthBar;
  private readonly rally: THREE.Group;
  private moving: THREE.Group | null = null;
  private movingKind: 'spin' | 'rock' | 'saw' | 'pump' | null = null;
  /** Cavalo-mecânico: manivela, bielas e haste animadas com o balancim. */
  private pump: { crank: THREE.Group; pitman: THREE.Group; rod: THREE.Group; pivot: [number, number, number]; crankPivot: [number, number, number]; rodY: number } | null = null;
  private fields: THREE.Mesh | null = null;
  private claimKey = '';
  /** Partes animadas genéricas (serras, toras, guindaste, polias...). */
  private anims: { group: THREE.Group; anim: ModelAnim }[] = [];
  /** Folhas da tampa do silo, abertura atual (0 fechada, 1 aberta) e o alvo. */
  private readonly hatch: { group: THREE.Group; side: 1 | -1 }[] = [];
  /**
   * Portão de enrolar da fábrica (14/12): 1 aberto, 0 fechado. Fecha enquanto produz e abre para o veículo novo sair
   * (`openShutter`); parada, a fábrica fica de portão aberto.
   */
  private shutter: THREE.Group | null = null;
  private shutterK = 1;
  private shutterHold = 0;
  private producing = false;
  private hatchK = 0;
  private hatchWant = 0;
  private smoke: Smoke | null = null;
  private smokeKey = '';
  private t = Math.random() * 10;
  private level = 1;
  private spec: SpecId | null = null;
  /** Era da nação dona: materiais e peças de telhado (radar, painéis, LED, drone). */
  private era = 1;
  private eraProps: EraProps | null = null;
  /** Brilho da troca de era (1 → 0). */
  private eraFlash = 0;
  private height = 1;
  private readonly size: number;
  private readonly lod: number;
  remembered = false;
  /** Deterioração por estágio (a cada 25% de vida perdida), assentada no lado dos impactos; ver `buildingDamage.ts`. */
  private damage: BuildingDamage | null = null;
  private damageStage = 0;

  /** Impacto no prédio vindo de (x, z) no mundo; `roof` quando caiu de cima (bomba, míssil). */
  noteHit(x: number, z: number, roof = false): void {
    (this.damage ??= this.newDamage()).noteHit(x, z, roof);
  }

  private newDamage(): BuildingDamage {
    // altura lida na hora: o telhado muda com o nível
    const size = () => this.size;
    const height = () => this.height;
    return new BuildingDamage({
      id: this.id,
      group: this.group,
      targets: this.parts,
      collider: () => this.collider,
      get footprint() {
        return size();
      },
      get roofHeight() {
        return height();
      },
    });
  }

  private batched = false;

  /**
   * Prédios iguais desenhados juntos (25/12): com `batch`, as peças do modelo entram no lote deste quadro; sem ele, voltam
   * a ser desenhadas por conta própria. O andaime e o guindaste também; a lavoura e o dano são únicos de cada prédio.
   * `aside` (computador): prédio fora do quadro, que só a sombra e o reflexo alcançam, em lotes à parte.
   */
  toBatch(batch: SolidBatch | null, aside: SolidBatch | null = null): void {
    for (const o of [this.model, this.scaffold, this.crane]) {
      if (!o) continue;
      if (batch) batch.add(o);
      else if (aside) aside.add(o, true);
      else if (this.batched) SolidBatch.release(o);
    }
    this.batched = (batch ?? aside) !== null;
  }

  /** Giro do modelo (a frente dele é +z) e o giro para onde ele está indo. */
  private facingWant = 0;

  get facing(): number {
    return this.facingWant;
  }

  /** Vira o prédio para outro lado (a estrada chegou por ali), num movimento curto. */
  setFacing(turn: number): void {
    if (turn === this.facingWant) return;
    this.facingWant = turn;
    this.buildSmoke();
  }

  /** Um passo do giro; verdadeiro enquanto o prédio se mexe (a sombra guardada precisa ser refeita). */
  stepFacing(dt: number): boolean {
    const r = this.model.rotation;
    if (r.y === this.facingWant) return false;
    let d = (this.facingWant - r.y) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    else if (d < -Math.PI) d += Math.PI * 2;
    r.y += d * (1 - Math.exp(-dt * 9));
    if (Math.abs(d) < 0.01) {
      r.y = this.facingWant;
      // o que foi medido no modelo parado (raios do dano, fogo e altura do topo) vale para o lado antigo
      this.col = null;
      this.anchors = null;
      this.surface = null;
      this.damage?.refresh();
    }
    return true;
  }

  /** Bocas das chaminés no mundo (a fumaça não gira com o modelo: o vento dela é o do mapa), para o giro `turn`. */
  private smokeTops(tops: [number, number, number][], turn: number): [number, number, number][] {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return tops.map(([x, y, z]) => [x * c + z * s, y, z * c - x * s]);
  }

  /** Peças do corpo do modelo (cores do prédio para o entulho). */
  get bodyParts(): THREE.Object3D {
    return this.parts;
  }

  /** Pontos que um estágio novo de dano acabou de quebrar (de onde caem pedaços), ou null. */
  takeBreaks(): Break[] | null {
    return this.damage?.takeBreaks() ?? null;
  }

  /**
   * Entrega o modelo (com o dano que tinha) para o desabamento (`vfx/Collapse.ts`): sai daqui sem ser descartado (as
   * geometrias do modelo são compartilhadas; as do dano passam a ser do desabamento).
   */
  detachForCollapse(): { model: THREE.Group; extras: THREE.Mesh[]; dir: number | null; height: number } {
    this.toBatch(null);
    this.model.removeFromParent();
    const extras = this.damage?.detachMeshes() ?? [];
    for (const e of extras) e.removeFromParent();
    const dir = this.damage?.lastAngle ?? null;
    return { model: this.model, extras, dir, height: this.height };
  }

  /** Estágio de dano desenhado (0 a 3). */
  get damageLevel(): number {
    return this.damageStage;
  }

  /** Colisor do modelo (16/12): um por modelo, divide os raios do dano, do fogo e da grade de altura. */
  private col: ModelCollider | null = null;
  private colScale = 1;

  private get collider(): ModelCollider {
    // na obra o modelo cresce em altura: o colisor é refeito quando ela mudou
    if (this.col && Math.abs(this.model.scale.y - this.colScale) < 0.01) return this.col;
    this.group.updateMatrixWorld(true);
    this.colScale = this.model.scale.y;
    return (this.col = ModelCollider.from(this.parts));
  }

  /** O modelo tapa a linha que sai de `from` na direção `dir` (unitária), até `far`? */
  blocks(from: THREE.Vector3, dir: THREE.Vector3, far: number): boolean {
    return this.collider.raycast(from, dir, far) !== null;
  }

  /** Pontos do fogo (16/12): achados por raio contra o modelo; refeitos quando o modelo muda. */
  private anchors: FireAnchor[] | null = null;

  /**
   * Onde o incêndio se apoia: no topo real do modelo, do lado dos golpes. Calculado uma vez por modelo (o fogo só
   * começa com o prédio a 60% de vida, então o lado atingido já é conhecido). Com `allow` falso e nada guardado, não
   * calcula (o `GameRuntime` deixa poucos por quadro; ~0,1 ms cada com o colisor, mais a montagem dele).
   */
  /** Altura real do topo (16/12), para os pedaços que caem no prédio; refeita quando o modelo muda. */
  private surface: SurfaceField | null = null;

  /**
   * Altura do modelo em (x, z) no mundo: -1 fora do prédio; null se a grade ainda não existe e `allow` é falso (o
   * `GameRuntime` deixa montar poucas por quadro; ~0,1 ms com o colisor).
   */
  surfaceAt(x: number, z: number, allow: boolean): number | null {
    if (!this.surface) {
      if (!allow) return null;
      this.group.updateMatrixWorld(true);
      this.surface = SurfaceField.build(this.collider, this.group.position, this.size, this.height);
    }
    return this.surface.at(x, z);
  }

  /** A grade de altura já existe para o modelo atual. */
  get hasSurface(): boolean {
    return this.surface !== null;
  }

  /** Os pontos do fogo já foram calculados para o modelo atual. */
  get hasFireAnchors(): boolean {
    return this.anchors !== null;
  }

  fireAnchors(allow = true): FireAnchor[] | undefined {
    if (!this.anchors) {
      if (!allow) return undefined;
      this.group.updateMatrixWorld(true);
      this.anchors = findFireAnchors(this.collider, this.group.position, this.size, this.height, this.id, this.damage?.lastAngle ?? null);
    }
    return this.anchors;
  }

  /** Lado do prédio no mundo (para o incêndio, ver `FireLayer`). */
  get footprint(): number {
    return this.size;
  }

  /** Altura do telhado no nível atual. */
  get roofHeight(): number {
    return this.height;
  }

  constructor(
    readonly id: number,
    readonly type: BuildingType,
    readonly owner: number,
    friendly: boolean,
    private readonly opts: BuildingVisualOptions,
  ) {
    this.size = (opts.size ?? BUILDINGS[type].size) * opts.cellSize;
    this.lod = opts.lodDistance ?? DEFAULT_LOD;
    this.group.position.set(opts.center.x, 0, opts.center.y);
    this.group.add(this.model);
    this.model.add(this.parts, this.detail);
    if (opts.facing) this.model.rotation.y = this.facingWant = opts.facing;
    this.level = opts.level ?? 1;
    this.spec = opts.spec ?? null;
    this.era = opts.era ?? 1;
    this.archSel = opts.arch ?? null;
    const def = buildingModel(type, this.level, this.spec, opts.tradition ?? null, this.archSel, this.modelEra);
    if (def.moving) {
      this.moving = new THREE.Group();
      this.moving.position.set(...def.moving.pivot);
      for (const m of layerMeshes(def.moving.layers, owner, this.era)) this.moving.add(m);
      this.model.add(this.moving);
      this.movingKind = def.moving.kind;
      if (def.pump) {
        const part = (l: ModelLayers, at: [number, number, number]) => {
          const g = new THREE.Group();
          g.position.set(...at);
          for (const m of layerMeshes(l, owner, this.era)) g.add(m);
          this.model.add(g);
          return g;
        };
        this.pump = {
          crank: part(def.pump.crank, def.pump.crankPivot),
          pitman: part(def.pump.pitman, [0, 0, 0]),
          rod: part(def.pump.rod, def.pump.rodPivot),
          pivot: def.moving.pivot,
          crankPivot: def.pump.crankPivot,
          rodY: def.pump.rodPivot[1],
        };
        this.posePump(0);
      }
    }
    if (def.anims) {
      for (const anim of def.anims) {
        const group = new THREE.Group();
        group.position.set(...anim.pivot);
        for (const m of layerMeshes(anim.layers, owner, this.era)) group.add(m);
        const parent = anim.parent !== undefined ? this.anims[anim.parent]?.group : undefined;
        (parent ?? this.model).add(group);
        this.anims.push({ group, anim });
      }
      this.poseAnims(0);
    }
    if (def.shutter) {
      this.shutter = new THREE.Group();
      this.shutter.position.set(...def.shutter.pivot);
      for (const m of layerMeshes(def.shutter.layers, owner, this.era)) this.shutter.add(m);
      this.model.add(this.shutter);
      this.poseShutter();
    }
    for (const h of def.hatch ?? []) {
      const group = new THREE.Group();
      group.position.set(...h.pivot);
      for (const m of layerMeshes(h.layers, owner, this.era)) group.add(m);
      this.model.add(group);
      this.hatch.push({ group, side: h.side });
    }
    this.claimKey = (opts.claims ?? []).join(',');
    this.claims = opts.claims ?? [];
    this.fieldsDue = this.claims.length > 0 && BUILDINGS[type].gather?.terrain !== null;
    this.scaffold = buildScaffold(this.size, def.height);
    this.group.add(this.scaffold);
    this.ring = selectionRing(this.size * 0.72, friendly ? '#8fe0a4' : '#ff8a7a');
    this.group.add(this.ring);
    this.hp = new HealthBar(Math.min(this.size * 0.6, 2.6), def.height + 0.6);
    this.group.add(this.hp.group);
    this.applyModel(def);
    if (this.era > 1) this.rebuildEraProps();
    this.rally = buildRallyFlag(owner);
    this.group.userData.entityId = id;
  }

  /** Fábrica produzindo (fila com algo em andamento): o portão fica fechado, exceto quando um veículo sai. */
  setProducing(producing: boolean): void {
    this.producing = producing;
  }

  /** Abre o portão por `seconds` (o veículo novo está saindo). Devolve quanto falta para ficar todo aberto (s). */
  openShutter(seconds: number): number {
    if (!this.shutter) return 0;
    this.shutterHold = Math.max(this.shutterHold, seconds);
    return (1 - this.shutterK) / 1.25;
  }

  private poseShutter(): void {
    if (!this.shutter) return;
    // a folha enrola no tambor: encolhe para cima (o pivô está no tambor)
    const e = this.shutterK * this.shutterK * (3 - 2 * this.shutterK);
    this.shutter.scale.y = Math.max(0.02, 1 - e);
    this.shutter.visible = e < 0.98;
  }

  /** Programa Espacial: foguete na plataforma e toda a sequência do lançamento (ver `SpaceLaunch`). */
  private launch: SpaceLaunch | null = null;

  /**
   * Estado do lançamento vindo da simulação: contagem, subida ou (depois do satélite em órbita) plataforma vazia.
   * A sequência anda num relógio próprio, corrigido por este progresso.
   */
  setLaunch(launch: { phase: 'countdown' | 'ascent'; progress: number } | undefined, satellite: boolean): void {
    if (this.type !== 'space_center') return;
    if (!this.launch) {
      this.launch = new SpaceLaunch(this.owner, this.opts.cinematic || this.opts.ultra ? 380 : 190);
      this.model.add(this.launch.group);
    }
    this.launch.setState(launch ? launch.phase : satellite ? 'gone' : 'idle', launch?.progress ?? 0);
  }

  /** Chama do lançamento: posição no mundo e força (0 = apagada), para a luz da reserva do runtime. */
  launchFlame(out: THREE.Vector3): number {
    if (!this.launch || !this.launch.group.visible || this.launch.flame.power <= 0.01) return 0;
    this.model.updateWorldMatrix(true, false);
    out.copy(this.launch.flame.pos).applyMatrix4(this.model.matrixWorld);
    return this.launch.flame.power;
  }

  /** Tremor de câmera pedido pelo lançamento em andamento (0..1). */
  get launchRumble(): number {
    return this.launch?.rumble ?? 0;
  }

  /** O que escolhe o modelo: a guerra do país, na Grande Guerra (a era do jogador fica em 1), ou a era. */
  private get modelEra(): number {
    return this.opts.war ?? this.era;
  }

  /** Virada para 1939: o prédio tem outro modelo nessa guerra? (as peças móveis só nascem com o visual, então ele é refeito) */
  outdated(war: number | undefined): boolean {
    if (war === undefined || war === this.opts.war) return false;
    if (buildingModel(this.type, this.level, this.spec, this.opts.tradition ?? null, this.archSel, war).base !== this.modelBase) return true;
    this.opts.war = war;
    return false;
  }

  /** Troca a aparência quando a nação dona muda de era (com um brilho curto de transição). */
  setEra(era: number): void {
    if (era === this.era) return;
    const first = this.eraProps === null && this.era === 1;
    this.era = era;
    this.model.traverse((o) => {
      const layer = o.userData.layer as 'body' | 'accent' | 'glass' | undefined;
      if (layer && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = eraLayerMaterial(layer, this.owner, era, (o.userData.tone as BodyTone | null) ?? null);
    });
    // modelo que muda com a era (Centro de Comando do Deserto no Futuro Próximo, 19/12)
    const def = buildingModel(this.type, this.level, this.spec, this.opts.tradition ?? null, this.archSel, this.modelEra);
    if (def.base !== this.modelBase) this.applyModel(def);
    this.rebuildEraProps();
    if (!first) this.eraFlash = 1;
  }

  private rebuildEraProps(): void {
    if (this.eraProps) this.eraProps.group.removeFromParent();
    // as peças se apoiam no telhado real do modelo (amostrado nas malhas do corpo)
    // (prédio da Grande Guerra: a segunda era já é outro modelo, sem peças modernas)
    this.eraProps = this.era > 1 && this.tone !== 'epoch' ? buildEraProps(this.type, this.size, this.height, this.era, this.owner, roofSampler(this.parts), (this.archSel?.stage ?? 0) >= 4, this.eraAnchors) : null;
    if (this.eraProps) this.model.add(this.eraProps.group);
  }

  /** Troca o modelo quando o nível ou a especialização mudam (o mesmo valor da simulação). */
  setVariant(level: number, spec: SpecId | null): void {
    if (level === this.level && spec === this.spec) return;
    this.level = level;
    this.spec = spec;
    this.applyModel(buildingModel(this.type, level, spec, this.opts.tradition ?? null, this.archSel, this.modelEra));
  }

  /** Estágio e estilo da arquitetura evolutiva (18/12) em uso, a reforma pendente e o tempo que falta dela. */
  private archSel: { stage: number; style: ArchStyle } | null = null;
  /** Modelo em uso (as geometrias são do cache: comparar diz se a troca de era mudou o modelo), os pontos das peças de era e o tom do corpo. */
  private modelBase: ModelLayers | null = null;
  private eraAnchors: EraAnchors | null = null;
  private tone: BodyTone | null = null;
  private archPending: { stage: number; style: ArchStyle } | null = null;
  private renovation = 0;

  /**
   * Novo estágio ou estilo vindo da simulação. Subida de estágio é uma reforma: andaime por alguns segundos e então o
   * modelo novo. Troca de estilo pelo dono e queda de estágio (cidade bombardeada) trocam na hora.
   */
  setArch(stage: number, style: ArchStyle): void {
    const want = this.archPending ?? this.archSel;
    if (want && want.stage === stage && want.style.f === style.f && want.style.r === style.r && want.style.p === style.p) return;
    const rising = !!this.archSel && stage > this.archSel.stage;
    if (rising && !this.remembered) {
      this.archPending = { stage, style };
      if (this.renovation <= 0) this.renovation = ARCH.renovationSeconds;
      return;
    }
    this.archPending = null;
    this.renovation = 0;
    this.archSel = { stage, style };
    this.applyModel(buildingModel(this.type, this.level, this.spec, this.opts.tradition ?? null, this.archSel, this.modelEra));
  }

  /** Reforma em andamento (andaime). */
  get renovating(): boolean {
    return this.renovation > 0;
  }

  private stepRenovation(dt: number): void {
    if (this.renovation <= 0) return;
    this.renovation -= dt;
    if (this.renovation > 0 || !this.archPending) return;
    this.archSel = this.archPending;
    this.archPending = null;
    this.eraFlash = 1;
    this.applyModel(buildingModel(this.type, this.level, this.spec, this.opts.tradition ?? null, this.archSel, this.modelEra));
  }

  private applyModel(def: BuildingModel): void {
    // as geometrias são compartilhadas (cache por nível/especialização): só os meshes são trocados
    this.anchors = null;
    this.surface = null;
    this.col = null;
    this.parts.clear();
    this.detail.clear();
    this.modelBase = def.base;
    this.eraAnchors = def.eraAnchors ?? null;
    this.tone = def.tone ?? null;
    for (const m of layerMeshes(def.base, this.owner, this.era, this.tone)) this.parts.add(m);
    if (def.panels?.body.getAttribute('position')) {
      // mesas de painéis com um leve giro próprio de cada usina (o reflexo do sol muda de uma para outra)
      const panels = new THREE.Mesh(def.panels.body, solarPanelMaterial());
      panels.castShadow = true;
      panels.receiveShadow = true;
      this.parts.add(panels);
    }
    if (def.ground) {
      const ground = new THREE.Mesh(def.ground.body, groundMaterial());
      ground.receiveShadow = true;
      this.parts.add(ground);
    }
    if (def.detail)
      for (const m of layerMeshes(def.detail, this.owner, this.era, this.tone)) {
        m.castShadow = false;
        this.detail.add(m);
      }
    this.height = def.height;
    this.hp.group.position.y = def.height + 0.6;
    // modelo novo (nível, era): o mesmo dano assentado de novo na forma nova
    this.damage?.refresh();
    // peças da era acompanham o novo telhado do modelo (forma e altura mudam com o nível)
    if (this.era > 1 && this.eraProps) this.rebuildEraProps();
    this.smokeWhenProducing = def.smokeWhenProducing === true;
    this.smokeFrom = def.smoke ?? null;
    this.buildSmoke();
  }

  private smokeFrom: [number, number, number][] | null = null;

  private buildSmoke(): void {
    const tops = this.smokeFrom && this.smokeTops(this.smokeFrom, this.facingWant);
    const key = JSON.stringify(tops ?? []);
    if (key !== this.smokeKey) {
      this.smokeKey = key;
      if (this.smoke) {
        this.smoke.group.removeFromParent();
        this.smoke.dispose();
        this.smoke = null;
      }
      if (tops && this.opts.effects) {
        this.smoke = new Smoke(tops, this.opts.cinematic ? 'cinematic' : this.opts.ultra ? 'volumetric' : 'basic');
        this.group.add(this.smoke.group);
      }
    }
  }

  /** Tampa do silo: abre para o míssil subir e fecha depois do lançamento. */
  setHatch(open: boolean): void {
    this.hatchWant = open ? 1 : 0;
  }

  /** Abertura atual da tampa (0..1). */
  get hatchOpen(): number {
    return this.hatchK;
  }

  /** O marcador de reunião é filho da cena, não do edifício. */
  get rallyObject(): THREE.Object3D {
    return this.rally;
  }

  setSelected(v: boolean): void {
    this.ring.visible = v;
  }

  private cityTag: THREE.Sprite | null = null;
  private cityText: string | undefined;

  private powerIcon: THREE.Sprite | null = null;
  private powerT = 0;

  /** Sem energia: raio vermelho piscando acima da construção (só o dono vê; some quando a luz volta). */
  /** A lista de células da coleta mudou (um edifício novo ocupou parte da lavoura): refaz o desenho dos campos. */
  setClaims(claims: number[] | undefined): void {
    const key = (claims ?? []).join(',');
    if (key === this.claimKey) return;
    this.claimKey = key;
    // os campos antigos ficam até os novos estarem prontos
    this.claims = claims ?? [];
    this.fieldsWork = null;
    this.fieldsDue = this.claims.length > 0 && BUILDINGS[this.type].gather?.terrain !== null;
    if (!this.fieldsDue) this.dropFields();
  }

  private claims: readonly number[] = [];
  private fieldsDue = false;
  /** Campos em montagem: um canteiro por vez (uma lavoura inteira levava dezenas de milissegundos num quadro só, 27/12). */
  private fieldsWork: { b: PartBuilder; next: number } | null = null;

  /**
   * Próximo canteiro a montar com antecedência: os campos só aparecem com a obra pronta, então nascem na folga dos quadros durante
   * ela (`ModelQueue`). Devolve a chave do pedido, ou null.
   */
  get fieldsKey(): string | null {
    return this.fieldsDue ? `campos|${this.id}|${this.claimKey}|${this.fieldsWork?.next ?? 0}` : null;
  }

  /** Monta mais um canteiro; no último, os campos novos entram no lugar dos antigos. */
  stepFields(): void {
    if (!this.fieldsDue) return;
    const w = (this.fieldsWork ??= { b: new PartBuilder(), next: 0 });
    if (w.next < this.claims.length) claimMarker(w.b, this.type, this.opts, this.group.position, this.claims[w.next++]!);
    if (w.next < this.claims.length) return;
    this.fieldsDue = false;
    this.fieldsWork = null;
    this.dropFields();
    if (w.b.isEmpty) return;
    this.fields = new THREE.Mesh(w.b.build(), buildingBodyMaterial());
    this.fields.receiveShadow = true;
    this.fields.visible = false;
    this.group.add(this.fields);
  }

  private dropFields(): void {
    this.fields?.removeFromParent();
    this.fields?.geometry.dispose();
    this.fields = null;
  }

  /** Modelo da reforma em andamento, para ficar pronto antes de o andaime sair (27/12). */
  get nextModel(): { key: string; build: () => void } | null {
    const a = this.archPending;
    if (!a) return null;
    return {
      key: `reforma|${this.type}|${this.level}|${this.spec}|${a.stage}|${a.style.f}|${a.style.r}|${a.style.p}|${this.modelEra}|${this.opts.tradition}`,
      build: () => buildingModel(this.type, this.level, this.spec, this.opts.tradition ?? null, a, this.modelEra),
    };
  }

  setUnpowered(on: boolean): void {
    if (on === !!this.powerIcon) return;
    if (!on) {
      this.powerIcon!.material.dispose();
      this.powerIcon!.removeFromParent();
      this.powerIcon = null;
      return;
    }
    this.powerIcon = new THREE.Sprite(new THREE.SpriteMaterial({ map: boltTexture(), transparent: true, depthTest: false, depthWrite: false }));
    this.powerIcon.renderOrder = 20;
    this.powerIcon.scale.setScalar(1.1);
    this.powerIcon.position.y = this.height + 1.9;
    this.group.add(this.powerIcon);
  }

  /** Placa com o nome da cidade acima da prefeitura (e da capital, no QG). */
  setCity(name: string | undefined): void {
    if (name === this.cityText) return;
    this.cityText = name;
    if (this.cityTag) {
      this.cityTag.material.map?.dispose();
      this.cityTag.material.dispose();
      this.cityTag.removeFromParent();
      this.cityTag = null;
    }
    if (!name) return;
    this.cityTag = nameTag(name, factionColor(this.owner), this.type === 'hq');
    this.cityTag.position.y = this.height + 1.1;
    this.group.add(this.cityTag);
  }

  /** Ritmo das máquinas (0 parado, 1 normal) e o tempo de animação acumulado nesse ritmo. */
  private workRate = 1;
  private smokeWhenProducing = false;
  // fase inicial própria: construções iguais não ficam em sincronia perfeita
  private workT = Math.random() * 100;

  update(
    dt: number,
    progress: number,
    hpFraction: number,
    showHp: boolean,
    camera: THREE.Camera,
    rally: THREE.Vector2 | null,
    showRally: boolean,
    upgrading = false,
    active = true,
  ): void {
    this.t += dt;
    if (this.powerIcon) {
      // pisca devagar e pulsa um pouco, para chamar atenção sem cansar
      this.powerT += dt;
      const on = Math.sin(this.powerT * 4) > -0.35;
      this.powerIcon.material.opacity = on ? 1 : 0.25;
      this.powerIcon.scale.setScalar(1.05 + 0.12 * Math.max(0, Math.sin(this.powerT * 8)));
    }
    // as máquinas acompanham o funcionamento: param devagar sem trabalhadores, sem pagar a
    // manutenção, com o depósito esgotado ou o armazém cheio, e voltam a girar suaves
    this.workRate += ((active ? 1 : 0) - this.workRate) * (1 - Math.exp(-dt * 1.6));
    if (Math.abs(this.workRate - (active ? 1 : 0)) < 1e-3) this.workRate = active ? 1 : 0;
    this.workT += dt * this.workRate;
    const done = progress >= 1;
    this.stepRenovation(dt);
    // andaimes na construção, nas obras de melhoria e na reforma da arquitetura; guindaste só nas melhorias
    this.scaffold.visible = !done || upgrading || this.renovation > 0;
    if (upgrading && !this.crane) {
      this.crane = buildCrane(this.size, this.height);
      this.group.add(this.crane);
    }
    if (this.crane) {
      this.crane.visible = upgrading && !this.remembered;
      if (this.crane.visible) (this.crane.userData.jib as THREE.Object3D).rotation.y += dt * 0.35;
    }
    this.model.scale.y = done ? 1 : 0.12 + progress * 0.88;
    // LOD: peças pequenas só de perto
    this.detail.visible = camera.position.distanceTo(this.group.position) < this.lod;
    if (done && this.fieldsDue) {
      const until = performance.now() + FIELDS_MS;
      do this.stepFields();
      while (this.fieldsDue && performance.now() < until);
    }
    if (this.fields) this.fields.visible = done;
    if (this.smoke) {
      this.smoke.group.visible = done && !this.remembered && this.workRate > 0.05 && (!this.smokeWhenProducing || this.producing);
      if (this.smoke.group.visible) this.smoke.update(dt);
    }
    if (done && this.moving && !this.remembered) {
      if (this.movingKind === 'spin') this.moving.rotation.y += dt * 0.7 * this.workRate;
      else if (this.movingKind === 'rock') this.moving.rotation.z = Math.sin(this.workT * 2.2) * 0.32;
      else if (this.movingKind === 'saw') this.moving.rotation.z += dt * 18 * this.workRate;
      else if (this.movingKind === 'pump') this.posePump(this.workT * PUMP_SPEED);
    }
    if (done && this.anims.length && !this.remembered) this.poseAnims(this.workT);
    if (this.hatch.length) {
      // abre em ~0,7 s (motor hidráulico) e fecha mais devagar; começa e termina suave
      const step = dt * (this.hatchWant > this.hatchK ? 1.5 : 0.8);
      this.hatchK = this.hatchWant > this.hatchK ? Math.min(this.hatchWant, this.hatchK + step) : Math.max(this.hatchWant, this.hatchK - step);
      const e = this.hatchK * this.hatchK * (3 - 2 * this.hatchK);
      for (const h of this.hatch) h.group.rotation.z = -h.side * 1.52 * e;
    }
    if (this.shutter) {
      // portão de enrolar: abre em ~0,8 s e desce em ~1,5 s
      this.shutterHold = Math.max(0, this.shutterHold - dt);
      const want = this.shutterHold > 0 || !this.producing || !done ? 1 : 0;
      if (want !== this.shutterK) {
        const step = dt * (want > this.shutterK ? 1.25 : 0.65);
        this.shutterK = want > this.shutterK ? Math.min(want, this.shutterK + step) : Math.max(want, this.shutterK - step);
        this.poseShutter();
      }
    }
    if (this.cityTag) this.cityTag.position.y = this.height + 1.1;
    if (this.launch) {
      this.launch.group.visible = done && !this.remembered;
      if (this.launch.group.visible) this.launch.update(dt);
    }
    if (this.eraProps && done && !this.remembered) {
      if (this.eraProps.radar) this.eraProps.radar.rotation.y += dt * 1.1;
      const d = this.eraProps.drone;
      if (d) {
        const a = this.t * 0.45;
        // com heliponto (Deserto, 19/12), paira sobre ele num círculo curto; sem ele, faz a ronda em volta do prédio
        const pad = this.eraAnchors?.drone;
        if (pad) d.position.set(pad[0] + Math.cos(a) * 0.35, pad[1] + Math.sin(this.t * 1.7) * 0.12, pad[2] + Math.sin(a) * 0.35);
        else d.position.set(Math.cos(a) * this.size * 0.7, this.height + 2.2 + Math.sin(this.t * 1.7) * 0.2, Math.sin(a) * this.size * 0.7);
        // frente (+Z) na direção do voo; inclina para dentro da curva e baixa o nariz, com leve oscilação
        d.rotation.y = -a;
        d.rotation.z = 0.16 + Math.sin(this.t * 1.3) * 0.03;
        d.rotation.x = 0.07 + Math.sin(this.t * 1.7 + 1) * 0.02;
        const parts = this.eraProps.droneParts;
        if (parts) {
          // hélices em rotação contínua (sentidos alternados, como num quadricóptero real); o disco translúcido
          // por baixo das pás dá a sensação de velocidade sem o efeito estroboscópico
          parts.rotors.forEach((r, i) => (r.rotation.y += dt * DRONE_ROTOR_SPEED * (i === 0 || i === 3 ? 1 : -1)));
        }
      }
    }
    if (this.eraProps) this.eraProps.group.visible = done;
    if (this.eraFlash > 0) {
      // transição de era: o modelo pulsa levemente e volta ao tamanho
      this.eraFlash = Math.max(0, this.eraFlash - dt * 0.8);
      const k = 1 + Math.sin(this.eraFlash * Math.PI) * 0.06;
      this.model.scale.x = this.model.scale.z = k;
    }
    // deterioração: só no prédio pronto (na obra, o andaime já diz o estado)
    // arame não quebra em pedaços de parede
    const stage = done && !BUILDINGS[this.type].wire ? damageStage(hpFraction, this.damageStage) : 0;
    // subir de estágio monta peças (um prédio e um estágio por quadro: um míssil que tira 75% de uma vez espalha as três
    // montagens em três quadros, em vez de travar um); descer só tira
    if (stage !== this.damageStage && (stage < this.damageStage || damageBudget.left-- > 0)) {
      const next = stage < this.damageStage ? stage : this.damageStage + 1;
      this.damage ??= this.newDamage();
      this.damage.setStage(next);
      this.damageStage = next;
    }
    this.hp.set(hpFraction);
    this.hp.tick(dt, showHp && !this.remembered);
    if (this.hp.group.visible) this.hp.face(camera);
    this.rally.visible = showRally && rally !== null;
    if (rally) this.rally.position.set(rally.x, 0, rally.y);
  }

  /** Pose de cada parte animada no instante t (s). */
  private poseAnims(t: number): void {
    for (const { group, anim } of this.anims) {
      const m = anim.motion;
      const [px, py, pz] = anim.pivot;
      switch (m.kind) {
        case 'spin': {
          // com rajadas, o ângulo é a integral de speed·(1 + gust·cos(w·t + fase)): acelera e desacelera sem trancos
          const w = m.gustSpeed ?? 0.4;
          const gust = m.gust ? ((m.speed * m.gust) / w) * Math.sin(t * w + (m.phase ?? 0)) : 0;
          group.rotation[m.axis] = t * m.speed + gust;
          break;
        }
        case 'swing':
          group.rotation[m.axis] = m.amp * Math.sin(t * m.speed + (m.phase ?? 0));
          break;
        case 'bob':
          group.position.y = py + m.amp * Math.sin(t * m.speed + (m.phase ?? 0));
          break;
        case 'slide': {
          const f = (((t * m.speed) / m.length + (m.phase ?? 0)) % 1 + 1) % 1;
          const d = f * m.length;
          group.position.set(px + m.dir[0] * d, py + m.dir[1] * d, pz + m.dir[2] * d);
          const fade = m.fade ?? 0;
          group.scale.setScalar(fade > 0 ? Math.max(0.001, Math.min(1, f / fade, (1 - f) / fade)) : 1);
          break;
        }
        case 'shuttle': {
          const d = m.length * (0.5 - 0.5 * Math.cos(t * m.speed + (m.phase ?? 0)));
          group.position.set(px + m.dir[0] * d, py + m.dir[1] * d, pz + m.dir[2] * d);
          break;
        }
      }
    }
  }

  /** Cinemática do cavalo-mecânico na fase `w` (radianos): balancim, manivela, haste e bielas juntos. */
  private posePump(w: number): void {
    const p = this.pump;
    if (!p || !this.moving) return;
    const theta = PUMP.amp * Math.sin(w);
    const phi = w + Math.PI;
    this.moving.rotation.z = theta;
    p.crank.rotation.z = phi;
    const pose = pumpPose(p.pivot, p.crankPivot, theta, phi);
    p.rod.position.y = p.rodY + pose.rodDy;
    p.pitman.position.set(...pose.pitmanPos);
    p.pitman.rotation.z = pose.pitmanRotZ;
    p.pitman.scale.y = pose.pitmanLen;
  }

  dispose(): void {
    this.setCity(undefined);
    this.hp.dispose();
    this.damage?.dispose();
    this.smoke?.dispose();
    // sequência do lançamento espacial: foguete, luz e as centenas de partículas de fumaça
    this.launch?.dispose();
    this.fields?.geometry.dispose();
    if (this.crane) this.crane.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.rally.removeFromParent();
    this.group.removeFromParent();
  }
}

/**
 * Placa de nome (sprite com textura de texto): faixa escura translúcida com o nome em branco e um
 * filete na cor da nação; a capital ganha uma estrela. Tamanho fixo no mundo (some ao longe).
 */
export function nameTag(text: string, color: THREE.ColorRepresentation, capital: boolean): THREE.Sprite {
  const label = capital ? `★ ${text}` : text;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '600 44px system-ui, sans-serif';
  let w = 300;
  if (ctx) {
    ctx.font = font;
    w = Math.ceil(ctx.measureText(label).width) + 48;
  }
  canvas.width = w;
  canvas.height = 76;
  if (ctx) {
    ctx.fillStyle = 'rgba(16, 20, 24, 0.62)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 64, 14);
    ctx.fill();
    ctx.fillStyle = new THREE.Color(color).getStyle();
    ctx.fillRect(14, 56, w - 28, 6);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4f1e8';
    ctx.fillText(label, w / 2, 31);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  const h = 1.1;
  sprite.scale.set((h * canvas.width) / canvas.height, h, 1);
  sprite.renderOrder = 20;
  sprite.name = 'city-tag';
  return sprite;
}

/** Madeira das obras de 1914 (andaime e guindaste). */
const timber = () => sharedMaterial('epoch-timber', () => withFog(new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.95, metalness: 0 })));
const atEpoch = () => epochUniforms.uEpoch.value > 0;
const craneMaterial = () => (atEpoch() ? timber() : sharedMaterial('crane', () => withFog(new THREE.MeshStandardMaterial({ color: '#d9a640', roughness: 0.6, metalness: 0.35 }))));
const scaffoldMaterial = () => (atEpoch() ? timber() : sharedMaterial('scaffold', () => withFog(new THREE.MeshStandardMaterial({ color: '#d9a640', roughness: 0.7, metalness: 0.3 }))));

/** Guindaste de obra (torre treliçada com lança giratória) para as melhorias; em 1914, o de madeira com estais. */
function buildCrane(size: number, height: number): THREE.Group {
  if (atEpoch()) return epochDerrick(size, height, timber(), mat.metal());
  const g = new THREE.Group();
  const material = craneMaterial();
  const h = Math.max(2.6, height + 1.2);
  const x = size * 0.38;
  const z = -size * 0.38;
  g.add(mesh(box(0.14, h, 0.14), material, x, h / 2, z));
  for (let y = 0.5; y < h - 0.3; y += 0.5) g.add(mesh(box(0.2, 0.03, 0.03), material, x, y, z));
  const jib = new THREE.Group();
  jib.position.set(x, h, z);
  jib.add(mesh(box(size * 0.95, 0.08, 0.08), material, -size * 0.32, 0, 0));
  jib.add(mesh(box(0.35, 0.18, 0.18), mat.metal(), size * 0.18, -0.05, 0));
  jib.add(mesh(cyl(0.01, 0.01, h * 0.55, 4), mat.metal(), -size * 0.6, -h * 0.27, 0));
  g.add(jib);
  g.userData.jib = jib;
  return g;
}

/** Materiais da planta na mão do jogador: corpo, cor da nação e vidro, translúcidos. */
function ghostMaterials(owner: number): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const look = { transparent: true, opacity: 0.68, emissive: '#2f9a52', emissiveIntensity: 0.55, roughness: 0.6, metalness: 0.1 };
  return [
    new THREE.MeshStandardMaterial({ ...look, vertexColors: true }),
    new THREE.MeshStandardMaterial({ ...look, color: factionColor(owner) }),
    new THREE.MeshStandardMaterial({ ...look, color: '#4d6270' }),
  ];
}

/** Área com energia, desenhada no chão enquanto a planta está na mão. */
export const powerAreaMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: '#f2d24c', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });

/** O mesmo programa das luzes de navegação dos navios (acendem só à noite) e dos faróis das tropas. */
const lampMaterial = () => sharedMaterial('warm-lamp', () => new THREE.MeshBasicMaterial({ toneMapped: false }));

/**
 * Uma peça mínima de cada material que uma obra pode estrear no meio da partida (corpo, cor da nação e vidro das eras, chão do
 * modelo, painel solar, andaime, guindaste), mais a planta e a área de energia, para a placa de vídeo já ter os programas prontos quando o jogador constrói.
 */
export function buildingWarmers(owner: number, eras: readonly number[], tones: readonly (BodyTone | null)[]): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(0.5), 3));
  const all = new Set<THREE.Material>([groundMaterial(), solarPanelMaterial(), scaffoldMaterial(), craneMaterial(), mat.metal(), lampMaterial()]);
  for (const era of eras) for (const tone of tones) for (const layer of ['body', 'accent', 'glass'] as const) all.add(eraLayerMaterial(layer, owner, era, tone));
  for (const material of all) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  for (const material of [...ghostMaterials(owner), mat.ghostOk()]) g.add(new THREE.Mesh(geo, material));
  // a área de energia não tem normais nem cor: para a placa, é outro programa
  const flat = new THREE.BufferGeometry();
  flat.setAttribute('position', geo.getAttribute('position').clone());
  flat.setIndex(geo.index!.clone());
  g.add(new THREE.Mesh(flat, powerAreaMaterial()));
  return g;
}

/** Tempo por quadro para montar os campos de uma obra já pronta (ms). */
const FIELDS_MS = 5;

/** Marca numa célula explorada: lavoura (fazenda), tocos (serraria), corte (pedreira). */
function claimMarker(b: PartBuilder, type: BuildingType, opts: BuildingVisualOptions, origin: THREE.Vector3, i: number): void {
  const cs = opts.cellSize;
  const x = ((i % opts.mapWidth) + 0.5) * cs - origin.x;
  const z = (Math.floor(i / opts.mapWidth) + 0.5) * cs - origin.z;
  if (type === 'farm') {
    cropCell(b, x, z, cs, i);
  } else if (type === 'sawmill') {
    b.cyl(0.13, 0.15, 0.16, C.woodDark, [x + 0.3, 0.08, z - 0.2], undefined, 6);
    b.cyl(0.11, 0.13, 0.14, C.woodDark, [x - 0.35, 0.07, z + 0.3], undefined, 6);
  } else if (type === 'quarry') {
    b.box(0.5, 0.3, 0.4, C.stone, [x, 0.15, z]);
  } else if (type === 'mine') {
    b.box(0.4, 0.25, 0.35, '#7b4630', [x, 0.55, z]);
  } else if (type === 'eucalyptus_forest') {
    eucalyptusCell(b, x, z, cs, i);
  }
}

function buildScaffold(size: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const material = scaffoldMaterial();
  const h = Math.min(2.6, height * 0.7);
  const half = size / 2.2;
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(cyl(0.05, 0.05, h, 4), material, x * half, h / 2, z * half));
  for (const y of [h * 0.33, h * 0.66, h]) {
    g.add(mesh(box(size * 0.9, 0.05, 0.05), material, 0, y, half));
    g.add(mesh(box(size * 0.9, 0.05, 0.05), material, 0, y, -half));
    g.add(mesh(box(0.05, 0.05, size * 0.9), material, half, y, 0));
    g.add(mesh(box(0.05, 0.05, size * 0.9), material, -half, y, 0));
  }
  return g;
}

function buildRallyFlag(owner: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.03, 0.03, 1.6, 5), mat.metal(), 0, 0.8, 0, false));
  g.add(mesh(box(0.55, 0.32, 0.02), accentMaterial(owner), 0.28, 1.45, 0, false));
  g.visible = false;
  return g;
}

/**
 * Prévia de posicionamento: o edifício pronto, translúcido como um holograma, sobre uma base na
 * área ocupada — verde quando a posição é válida, vermelha quando não. A geometria é a do modelo
 * real (cache compartilhado); só os materiais pertencem à prévia.
 */
export class PlacementGhost {
  readonly group = new THREE.Group();
  private readonly base: THREE.Mesh;
  private readonly mats: THREE.MeshStandardMaterial[];
  private valid = true;

  constructor(type: BuildingType, cellSize: number, owner: number, tradition: LocalStyle | null = null, size = BUILDINGS[type].size, war = 1) {
    const s = size * cellSize;
    this.base = new THREE.Mesh(new THREE.BoxGeometry(s, 0.08, s), mat.ghostOk());
    this.base.position.y = 0.05;
    this.base.renderOrder = 5;
    this.group.add(this.base);
    const [body, accent, glass] = ghostMaterials(owner);
    this.mats = [body, accent, glass];
    const model = buildingModel(type, 1, null, tradition, null, war);
    const parts: [ModelLayers, [number, number, number] | null][] = [[model.base, null]];
    if (model.detail) parts.push([model.detail, null]);
    if (model.ground) parts.push([model.ground, null]);
    if (model.still) parts.push([model.still, null]);
    if (model.moving) parts.push([model.moving.layers, model.moving.pivot]);
    if (model.pump) parts.push([model.pump.crank, model.pump.crankPivot], [model.pump.rod, model.pump.rodPivot]);
    if (model.anims) model.anims.forEach((x, i) => parts.push([x.layers, animRestPivot(model.anims!, i)]));
    for (const h of model.hatch ?? []) parts.push([h.layers, h.pivot]);
    for (const [l, at] of parts)
      for (const [geo, m] of [
        [l.body, body],
        [l.accent, accent],
        [l.glass, glass],
      ] as const) {
        if (!geo.getAttribute('position')) continue;
        const mesh = new THREE.Mesh(geo, m);
        if (at) mesh.position.set(...at);
        mesh.renderOrder = 6;
        this.group.add(mesh);
      }
  }

  /** Lado para onde o prédio vai olhar (a estrada mais perto). */
  setFacing(turn: number): void {
    this.group.rotation.y = turn;
  }

  setValid(ok: boolean): void {
    if (ok === this.valid) return;
    this.valid = ok;
    this.base.material = ok ? mat.ghostOk() : mat.ghostBad();
    for (const m of this.mats) m.emissive.set(ok ? '#2f9a52' : '#b8322a');
  }

  dispose(): void {
    this.base.geometry.dispose();
    for (const m of this.mats) m.dispose();
    this.group.removeFromParent();
  }
}

/** Foguete lançador: corpo branco, propulsores laterais, aletas, faixa na cor da facção, chama e fumaça. */

let boltTex: THREE.CanvasTexture | null = null;
/** Ícone de falta de energia: raio branco num disco vermelho com borda escura (lê de longe, em qualquer fundo). */
function boltTexture(): THREE.CanvasTexture {
  if (boltTex) return boltTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1a0d0b';
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#d8342a';
  g.beginPath();
  g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff6d8';
  g.beginPath();
  for (const [x, y] of [
    [36, 8],
    [18, 36],
    [30, 36],
    [26, 56],
    [46, 26],
    [34, 26],
    [40, 8],
  ] as const)
    g.lineTo(x, y);
  g.closePath();
  g.fill();
  boltTex = new THREE.CanvasTexture(c);
  boltTex.colorSpace = THREE.SRGBColorSpace;
  return boltTex;
}
