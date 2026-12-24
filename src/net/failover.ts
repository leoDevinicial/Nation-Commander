import { useAppStore } from '../state/useAppStore.ts';
import { gameClient } from './client.ts';
import { AUTH_CLOSE, ELSEWHERE_CLOSE, PROTOCOL_CLOSE, REPLACED_CLOSE } from './GameClient.ts';
import { LOCAL_URL } from './localSocket.ts';
import { httpBase } from './regions.ts';
import { multiRegion } from './regionState.ts';
import { SERVER_CANDIDATES, nextServer } from './servers.ts';

/**
 * Alternância entre o servidor principal (Railway) e a reserva (Render), 22/11 (`servers.ts`).
 *
 * 24/12: até a 2.7.1, 20 s sem conexão bastavam para trocar de servidor, mesmo quando o problema era a rede do próprio
 * jogador. Quem ficava meio minuto sem Wi-Fi voltava na reserva, que abria uma cópia da partida pelo salvamento: os
 * amigos seguiam na partida de verdade e o viam como caído até perder por abandono. Agora, antes de trocar, sonda os dois
 * (`/knps/ping`) e só troca se o atual não responde **e** o outro responde. Nenhum responde: a rede é que caiu, e insiste
 * no atual. O servidor também se protege: a partida viva tem dono e o outro recusa abri-la (`RoomManager`, 4010).
 *
 * Na reserva e fora de uma sala, volta ao principal assim que ele responde (a cada minuto e antes de criar ou entrar numa
 * sala: quem está na reserva não enxerga as salas dos outros). Com várias regiões (`VITE_GAME_SERVERS`), não faz nada.
 */
const FAIL_AFTER_MS = 12_000;
/** Entre duas sondagens com a conexão caída. */
const CHECK_EVERY_MS = 5_000;
const PROBE_EVERY_MS = 60_000;
/** No meio de uma sala, o atual precisa falhar esta quantidade de sondagens seguidas. */
const ROOM_VERDICTS = 2;

const enabled = SERVER_CANDIDATES.length > 1 && !multiRegion;
let downSince: number | null = null;
let checkedAt = 0;
let verdicts = 0;
let busy = false;

const inRoom = () => !!useAppStore.getState().room;

export async function serverAlive(url: string, timeoutMs = 4000, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${httpBase(url)}/knps/ping`, { cache: 'no-store', signal: ctl.signal });
    return res.ok || res.status === 204;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Para qual servidor passar, ou null para insistir no atual. */
export async function pickServer(o: {
  current: string;
  candidates: readonly string[];
  online: boolean;
  lastClose: number | null;
  alive: (url: string) => Promise<boolean>;
}): Promise<string | null> {
  // sem rede no aparelho, ou recusado pela conta: trocar de servidor não resolve
  if (!o.online || o.lastClose === REPLACED_CLOSE || o.lastClose === AUTH_CLOSE) return null;
  const next = nextServer(o.candidates, o.current);
  if (next === o.current) return null;
  const [here, there] = await Promise.all([o.alive(o.current), o.alive(next)]);
  if (!there) return null;
  // a partida está viva lá, ou este servidor está noutra versão
  if (o.lastClose === ELSEWHERE_CLOSE || o.lastClose === PROTOCOL_CLOSE) return next;
  return here ? null : next;
}

async function check(): Promise<void> {
  const url = gameClient.serverUrl;
  if (busy || url === LOCAL_URL || !SERVER_CANDIDATES.includes(url)) return;
  busy = true;
  checkedAt = Date.now();
  try {
    const lastClose = gameClient.lastCloseCode;
    const to = await pickServer({ current: url, candidates: SERVER_CANDIDATES, online: navigator.onLine !== false, lastClose, alive: serverAlive });
    // a conexão voltou (ou o jogador trocou) enquanto sondava
    if (gameClient.serverUrl !== url || gameClient.status === 'connected' || gameClient.status === 'idle') return;
    if (!to) {
      verdicts = 0;
      return;
    }
    if (lastClose !== ELSEWHERE_CLOSE && inRoom() && ++verdicts < ROOM_VERDICTS) return;
    verdicts = 0;
    downSince = null;
    await gameClient.switchTo(to);
  } finally {
    busy = false;
  }
}

/** Fora de uma sala e na reserva, com o principal de pé: volta para ele. */
export async function preferPrimary(): Promise<void> {
  const url = gameClient.serverUrl;
  if (!enabled || busy || url === LOCAL_URL || url === SERVER_CANDIDATES[0] || inRoom()) return;
  busy = true;
  try {
    if ((await serverAlive(SERVER_CANDIDATES[0]!)) && !inRoom() && gameClient.serverUrl === url) await gameClient.switchTo(SERVER_CANDIDATES[0]!);
  } finally {
    busy = false;
  }
}

if (enabled) {
  gameClient.onStatus((st) => {
    if (st === 'connected') {
      downSince = null;
      verdicts = 0;
    } else if (st !== 'idle') {
      downSince ??= Date.now();
      // a partida está no outro servidor: vai para lá sem esperar
      if (st === 'reconnecting' && gameClient.lastCloseCode === ELSEWHERE_CLOSE && Date.now() - checkedAt > CHECK_EVERY_MS) void check();
    }
  });

  setInterval(() => {
    if (gameClient.status === 'connected' || gameClient.status === 'idle') return;
    const now = Date.now();
    downSince ??= now;
    if (now - downSince >= FAIL_AFTER_MS && now - checkedAt >= CHECK_EVERY_MS) void check();
  }, 2000);

  setInterval(() => {
    if (gameClient.status === 'connected') void preferPrimary();
  }, PROBE_EVERY_MS);
}
