import { BUILDINGS, UNITS, type UnitType } from './config.ts';
import type { EpochWar } from './epochArsenal.ts';
import type { Entity } from './types.ts';

/**
 * Quem pode atingir quem (03/11): submarino só é atingido por outro submarino (nem torres, nem área, nem mísseis); o
 * submarino só ataca navios e plataformas de petróleo; o navio de guerra (fragata) atira em navios e construções, nunca em tropas em terra.
 * `attacker` null = torre, míssil ou outro efeito que não é unidade. Na Grande Guerra (`epoch`), a fragata é o
 * contratorpedeiro: atinge também o submarino, com cargas de profundidade (`DEPTH_CHARGE`).
 */
export function canHit(attacker: UnitType | null, e: Entity, epoch: EpochWar = false): boolean {
  const t = e.kind === 'unit' ? UNITS[e.type] : null;
  if (t?.submarine) return attacker !== null && (!!UNITS[attacker].submarine || (!!epoch && attacker === 'frigate'));
  if (attacker === null) return true;
  const a = UNITS[attacker];
  // (3.6.0) a plataforma de petróleo fica na água: o torpedo a alcança
  if (a.submarine) return !!t?.naval || (e.kind === 'building' && !!BUILDINGS[e.type].offshore);
  if (a.shipsAndCoast) return e.kind === 'building' || !!t?.naval;
  return true;
}
