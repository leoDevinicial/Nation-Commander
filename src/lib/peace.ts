import { warPreview, type NationId, type Treaty, type WarPreview } from '../../shared/strategic/Diplomacy.ts';
import { NPC_BASE_ID, type GeopoliticalView } from '../../shared/strategic/NationalSimulation.ts';

type PeaceView = Pick<GeopoliticalView, 'nations' | 'treaties' | 'wars'>;

const between = (a: NationId, b: NationId, x: NationId, y: NationId) => (a === x && b === y) || (a === y && b === x);

/** Aliança que vale no mapa (de time ou firmada na partida): as tropas podem entrar. */
const opensBorder = (t: Treaty): boolean => t.type === 'alliance' && (!!t.pact || !!t.team || t.endDay - t.startDay >= 1_000_000);

/**
 * País já encontrado com quem o jogador está em paz e sem aliança: ordem de entrar no território ou de atacar é recusada pelo
 * servidor (28/12). Só usa a visão diplomática do próprio jogador; país ainda não encontrado não é citado.
 */
export function atPeaceWith(view: PeaceView | null, me: NationId, other: NationId): boolean {
  if (!view || other < 0 || other === me) return false;
  const n = view.nations.find((x) => x.id === other);
  if (!n?.isPlayer || !n.known) return false;
  if (view.wars.some(([a, b]) => between(a, b, me, other))) return false;
  return !view.treaties.some((t) => between(t.a, t.b, me, other) && opensBorder(t));
}

/** Outra nação do mapa que não está em guerra com `me` (em paz, com pacto ou aliada): um toque nela mostra a ficha, não ataca. */
export function withoutWar(view: PeaceView | null, me: NationId, other: NationId): boolean {
  if (!view || other < 0 || other === me) return false;
  return view.nations.some((x) => x.id === other && x.isPlayer) && !view.wars.some(([a, b]) => between(a, b, me, other));
}

/** Estimativa da declaração de guerra com o que o governo do jogador conhece (a mesma regra do servidor). */
export function previewWar(
  view: GeopoliticalView,
  me: { slot: number; dayUsd: number; works: { fundUsd: number } },
  stock: { supplies: number; oil: number } | null,
  target: NationId,
): WarPreview {
  const f = view.nations.find((n) => n.id === target);
  return warPreview({
    actor: me.slot,
    target,
    actorDayUsd: me.dayUsd,
    actorFundUsd: me.works.fundUsd,
    theaterStock: stock,
    targetInTheater: !!f?.isPlayer,
    known: !!f?.known,
    atWar: view.wars.some(([a, b]) => between(a, b, me.slot, target)),
    treaties: view.treaties,
    isNpc: (id) => id >= NPC_BASE_ID,
    relationWith: (id) => view.relations.find((r) => r.b === id)?.value ?? 0,
  });
}
