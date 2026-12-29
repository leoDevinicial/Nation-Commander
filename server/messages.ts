import { parseDiagContext, SERVER_EVENTS } from '../shared/kap/telemetry.ts';
import { TUTORIAL_FACTS, type TutorialFact } from '../shared/tutorial/script.ts';
import { isDecreeId } from '../shared/strategic/policies.ts';
import { isMapType } from '../shared/sim/matchMap.ts';
import { isDifficulty } from '../shared/sim/difficulty.ts';
import { isCountryId } from '../shared/data/countries.ts';
import { isNationColorId } from '../shared/colors.ts';
import { CLIENT_DIAG_KINDS, type ClientDevice, type ClientDiagKind, MAX_COMMUNITY_LENGTH, REPORT_REASONS, type ReportReason, FEEDBACK_CATEGORIES, GAME_SPEEDS, MAX_CHAT_LENGTH, type ClientMessage, type FeedbackCategory, type GameSpeed, type VoiceSignal } from '../shared/protocol.ts';
import { parseCommand } from '../shared/sim/commands.ts';
import { BUDGET_KEYS, type Budget } from '../shared/strategic/NationalSimulation.ts';
import { AREA_KEYS, type Areas } from '../shared/strategic/areas.ts';
import { TECHNOLOGIES, type TechId } from '../shared/strategic/technologies.ts';
import type { DiplomaticAction } from '../shared/strategic/Diplomacy.ts';

/** Tamanho máximo de uma mensagem do navegador (bytes); acima disso o WebSocket fecha a conexão. */
export const MAX_CLIENT_MESSAGE = 64 * 1024;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const ROOM_CODE = /^[A-Z0-9]{5}$/;
const GUEST_ID = /^[a-zA-Z0-9-]{8,64}$/;

/** Valida mensagens do cliente. Qualquer campo inesperado ou malformado → null. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(data) || typeof data.t !== 'string') return null;
  switch (data.t) {
    case 'hello': {
      if (typeof data.protocol !== 'number') return null;
      const token = typeof data.token === 'string' && data.token.length < 4096 ? data.token : null;
      const guestId = typeof data.guestId === 'string' && GUEST_ID.test(data.guestId) ? data.guestId : undefined;
      const guestName = typeof data.guestName === 'string' ? sanitizeName(data.guestName) : undefined;
      const r = data.resume as { tick?: unknown; key?: unknown } | undefined;
      const resume =
        r && typeof r === 'object' && Number.isInteger(r.tick) && (r.tick as number) >= 0 && typeof r.key === 'string' && r.key.length <= 40
          ? { tick: r.tick as number, key: r.key }
          : undefined;
      return {
        t: 'hello',
        protocol: data.protocol,
        token,
        guestId,
        guestName,
        ...(data.inflate === true ? { inflate: true as const } : {}),
        ...(data.bin === true ? { bin: true as const } : {}),
        ...(data.wire === 2 ? { wire: 2 as const } : {}),
        ...(resume ? { resume } : {}),
      };
    }
    case 'away':
      return typeof data.on === 'boolean' ? { t: 'away', on: data.on } : null;
    case 'view': {
      if (data.rect === null) return { t: 'view', rect: null };
      const r = data.rect;
      if (!Array.isArray(r) || r.length !== 4 || !r.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5)) return null;
      const [x0, y0, x1, y1] = r as number[];
      // retângulo vazio (câmera ainda montando, logo depois de recarregar): vale como "sem área", não como mensagem inválida
      if (x1! <= x0! || y1! <= y0!) return { t: 'view', rect: null };
      return { t: 'view', rect: [x0!, y0!, x1!, y1!] };
    }
    case 'create_room':
      if ((data.mode !== 'pvp' && data.mode !== 'vs_ai' && data.mode !== 'sandbox' && data.mode !== 'tutorial' && data.mode !== 'skirmish') || !isCountryId(data.countryId)) return null;
      return { t: 'create_room', mode: data.mode, countryId: data.countryId, ...(data.isPublic === true && data.mode === 'pvp' ? { isPublic: true } : {}), ...(data.opening === true && data.mode === 'skirmish' ? { opening: true } : {}) };
    case 'list_rooms':
      return { t: 'list_rooms' };
    case 'community_join':
      return { t: 'community_join' };
    case 'community_leave':
      return { t: 'community_leave' };
    case 'community_say': {
      if (typeof data.text !== 'string') return null;
      // eslint-disable-next-line no-control-regex -- remove caracteres de controle do chat
      const text = data.text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_COMMUNITY_LENGTH);
      return text ? { t: 'community_say', text } : null;
    }
    case 'community_report':
      return Number.isInteger(data.id) && REPORT_REASONS.includes(data.reason as ReportReason) ? { t: 'community_report', id: data.id as number, reason: data.reason as ReportReason } : null;
    case 'community_mod': {
      if (!Number.isInteger(data.id) || (data.action !== 'delete' && data.action !== 'mute')) return null;
      const minutes = typeof data.minutes === 'number' && Number.isFinite(data.minutes) ? data.minutes : undefined;
      return { t: 'community_mod', action: data.action, id: data.id as number, ...(minutes !== undefined ? { minutes } : {}) };
    }
    case 'feedback': {
      if (!FEEDBACK_CATEGORIES.includes(data.category as FeedbackCategory) || typeof data.message !== 'string') return null;
      // eslint-disable-next-line no-control-regex -- remove caracteres de controle (mantém as quebras de linha)
      const message = data.message.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 2000);
      if (message.length < 5) return null;
      const rating = typeof data.rating === 'number' && Number.isInteger(data.rating) && data.rating >= 1 && data.rating <= 5 ? data.rating : undefined;
      return { t: 'feedback', category: data.category as FeedbackCategory, message, ...(rating !== undefined ? { rating } : {}) };
    }
    case 'client_diag': {
      if (!CLIENT_DIAG_KINDS.includes(data.kind as ClientDiagKind)) return null;
      const detail = diagText(data.detail, 600);
      if (detail && isServerEvent(detail)) return null;
      const device = parseDevice(data.device);
      return { t: 'client_diag', kind: data.kind as ClientDiagKind, ...(detail ? { detail } : {}), ...(device ? { device } : {}), ...(data.inMatch === true ? { inMatch: true } : {}) };
    }
    case 'join_room': {
      const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
      if (!ROOM_CODE.test(code) || !isCountryId(data.countryId)) return null;
      return { t: 'join_room', code, countryId: data.countryId };
    }
    case 'leave_room':
      return { t: 'leave_room' };
    case 'set_country':
      return isCountryId(data.countryId) ? { t: 'set_country', countryId: data.countryId } : null;
    case 'set_ready':
      return typeof data.ready === 'boolean' ? { t: 'set_ready', ready: data.ready } : null;
    case 'start':
      return { t: 'start' };
    case 'set_room': {
      const maxPlayers = typeof data.maxPlayers === 'number' && Number.isInteger(data.maxPlayers) && data.maxPlayers >= 2 && data.maxPlayers <= 6 ? data.maxPlayers : undefined;
      const mapType = data.mapType === 'random' || isMapType(data.mapType) ? data.mapType : undefined;
      const isPublic = typeof data.isPublic === 'boolean' ? data.isPublic : undefined;
      const name = typeof data.name === 'string' ? sanitizeRoomName(data.name) : undefined;
      const victoryMode = data.victoryMode === 'territory' || data.victoryMode === 'elimination' ? data.victoryMode : undefined;
      const globalEvents = typeof data.globalEvents === 'boolean' ? data.globalEvents : undefined;
      const epoch = data.epoch === 0 || data.epoch === 1 ? data.epoch : undefined;
      if (epoch === undefined && maxPlayers === undefined && mapType === undefined && isPublic === undefined && name === undefined && victoryMode === undefined && globalEvents === undefined) return null;
      return {
        t: 'set_room',
        ...(maxPlayers !== undefined ? { maxPlayers } : {}),
        ...(mapType !== undefined ? { mapType } : {}),
        ...(isPublic !== undefined ? { isPublic } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(victoryMode !== undefined ? { victoryMode } : {}),
        ...(globalEvents !== undefined ? { globalEvents } : {}),
        ...(epoch !== undefined ? { epoch } : {}),
      };
    }
    case 'add_bot':
      return { t: 'add_bot' };
    case 'remove_bot':
      return typeof data.slot === 'number' && Number.isInteger(data.slot) && data.slot >= 0 && data.slot < 6 ? { t: 'remove_bot', slot: data.slot } : null;
    case 'set_bot_country': {
      if (typeof data.slot !== 'number' || !Number.isInteger(data.slot) || data.slot < 0 || data.slot >= 6) return null;
      return data.countryId === 'random' || isCountryId(data.countryId) ? { t: 'set_bot_country', slot: data.slot, countryId: data.countryId } : null;
    }
    case 'set_team': {
      if (typeof data.slot !== 'number' || !Number.isInteger(data.slot) || data.slot < 0 || data.slot >= 6) return null;
      const team = data.team === null ? null : typeof data.team === 'number' && Number.isInteger(data.team) && data.team >= 1 && data.team <= 3 ? data.team : undefined;
      return team === undefined ? null : { t: 'set_team', slot: data.slot, team };
    }
    case 'set_color': {
      if (typeof data.slot !== 'number' || !Number.isInteger(data.slot) || data.slot < 0 || data.slot >= 6) return null;
      if (data.color !== null && !isNationColorId(data.color)) return null;
      return { t: 'set_color', slot: data.slot, color: data.color };
    }
    case 'cmd': {
      const cmd = parseCommand(data.cmd);
      if (!cmd) return null;
      // ordem da batalha local não é numerada (fila própria, sem reenvio)
      if (data.scope === 'battle') return { t: 'cmd', cmd, scope: 'battle' };
      const seq = orderSeq(data.seq);
      if (seq === null) return null;
      return seq === undefined ? { t: 'cmd', cmd } : { t: 'cmd', cmd, seq };
    }
    case 'national': {
      const seq = orderSeq(data.seq);
      if (seq === null) return null;
      const n = parseNational(data);
      return n && seq !== undefined ? { ...n, seq } : n;
    }
    case 'set_balance':
      // 16/11: só paridade (a "Escala real" saiu); o pedido antigo vira paridade
      return data.mode === 'parity' || data.mode === 'realistic' ? { t: 'set_balance', mode: 'parity' } : null;
    case 'set_difficulty':
      return isDifficulty(data.difficulty) ? { t: 'set_difficulty', difficulty: data.difficulty } : null;
    case 'pause':
      return typeof data.paused === 'boolean' ? { t: 'pause', paused: data.paused } : null;
    case 'speed':
      return GAME_SPEEDS.includes(data.speed as GameSpeed) ? { t: 'speed', speed: data.speed as GameSpeed } : null;
    case 'surrender':
      return { t: 'surrender' };
    case 'suspend':
      return data.action === 'request' || data.action === 'accept' || data.action === 'decline' ? { t: 'suspend', action: data.action } : null;
    case 'epoch_path':
      // só as peças que a virada oferece passam; quem pode escolher é conferido na sala
      return data.key === 'AUT' || data.key === 'HUN' ? { t: 'epoch_path', key: data.key } : null;
    case 'sandbox_epoch':
      return { t: 'sandbox_epoch' };
    case 'epoch_ready':
      return { t: 'epoch_ready' };
    case 'saved_list':
      return { t: 'saved_list' };
    case 'tournament':
      return { t: 'tournament' };
    case 'rank':
      return { t: 'rank' };
    case 'tournament_signup':
      return typeof data.on === 'boolean' ? { t: 'tournament_signup', on: data.on } : null;
    case 'tournament_enter':
      return isCountryId(data.countryId) ? { t: 'tournament_enter', countryId: data.countryId } : null;
    case 'saved_resume':
    case 'saved_delete':
      return typeof data.code === 'string' && /^[A-Z0-9]{5}$/.test(data.code) ? { t: data.t, code: data.code } : null;
    case 'tutorial':
      if (data.skip === 'step' || data.skip === 'chapter') return { t: 'tutorial', skip: data.skip };
      return TUTORIAL_FACTS.includes(data.fact as TutorialFact) ? { t: 'tutorial', fact: data.fact as TutorialFact } : null;
    case 'chat': {
      if (typeof data.text !== 'string') return null;
      // eslint-disable-next-line no-control-regex -- remove caracteres de controle do chat
      const text = data.text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_CHAT_LENGTH);
      if (!text) return null;
      return data.channel === 'allies' ? { t: 'chat', text, channel: 'allies' } : { t: 'chat', text };
    }
    case 'voice_join':
      return data.channel === 'all' || data.channel === 'allies' ? { t: 'voice_join', channel: data.channel } : null;
    case 'voice_leave':
      return { t: 'voice_leave' };
    case 'voice_signal': {
      const sig = parseVoiceSignal(data.data);
      return Number.isInteger(data.to) && (data.to as number) >= 0 && (data.to as number) < 8 && sig ? { t: 'voice_signal', to: data.to as number, data: sig } : null;
    }
    case 'ping':
      return typeof data.n === 'number' ? { t: 'ping', n: data.n } : null;
    case 'local_match':
      // a forma do resultado é conferida no handler (`server/local/localMatch.ts`)
      return typeof data.id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(data.id) && typeof data.rec === 'object' && data.rec !== null ? { t: 'local_match', id: data.id, rec: data.rec } : null;
    default:
      return null;
  }
}

const isNationId = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000;

/** Valida a forma de uma ação diplomática; regras (prazo, relação, guerra) ficam na simulação. */
export function parseDiplomaticAction(raw: unknown): DiplomaticAction | null {
  if (!isObj(raw)) return null;
  switch (raw.type) {
    case 'establish_contact':
      return isNationId(raw.partner) ? { type: 'establish_contact', partner: raw.partner } : null;
    case 'declare_war':
      return isNationId(raw.target) ? { type: 'declare_war', target: raw.target } : null;
    case 'propose':
      return (raw.treaty === 'trade' || raw.treaty === 'alliance' || raw.treaty === 'nonaggression') && isNationId(raw.partner) ? { type: 'propose', treaty: raw.treaty, partner: raw.partner } : null;
    case 'answer_offer':
      return Number.isInteger(raw.offerId) && (raw.offerId as number) > 0 && typeof raw.accept === 'boolean' ? { type: 'answer_offer', offerId: raw.offerId as number, accept: raw.accept } : null;
    case 'request_sanctions':
      return isNationId(raw.partner) && isNationId(raw.target) ? { type: 'request_sanctions', partner: raw.partner, target: raw.target } : null;
    case 'impose_sanctions':
    case 'lift_sanctions':
      return isNationId(raw.target) ? { type: raw.type, target: raw.target } : null;
    case 'send_aid':
      return isNationId(raw.partner) && typeof raw.pctGdp === 'number' && Number.isFinite(raw.pctGdp) && raw.pctGdp > 0 && raw.pctGdp <= 0.5
        ? { type: 'send_aid', partner: raw.partner, pctGdp: raw.pctGdp }
        : null;
    case 'send_money':
      return isNationId(raw.partner) && typeof raw.usd === 'number' && Number.isFinite(raw.usd) && raw.usd > 0 && raw.usd <= 1e12
        ? { type: 'send_money', partner: raw.partner, usd: raw.usd }
        : null;
    case 'set_mission':
      return isNationId(raw.partner) && typeof raw.active === 'boolean' ? { type: 'set_mission', partner: raw.partner, active: raw.active } : null;
    case 'cancel_treaty':
      return Number.isInteger(raw.treatyId) && (raw.treatyId as number) > 0 ? { type: 'cancel_treaty', treatyId: raw.treatyId as number } : null;
    default:
      return null;
  }
}

/** Nome de sala: letras, números, espaço e pontuação simples, até 32 caracteres (vazio volta ao padrão). */
export function sanitizeRoomName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}_ .,!?'()#&+-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

/** Texto livre do diagnóstico: sem caracteres de controle e com teto de tamanho (vai para o log e o banco). */
function diagText(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex -- remove caracteres de controle (mantém as quebras de linha)
  const clean = v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
  return clean || undefined;
}

function diagNumber(v: unknown, max: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max ? Math.round(v * 10) / 10 : undefined;
}

/** Aparelho do diagnóstico: só os campos conhecidos, cada um validado e curto. */
function parseDevice(v: unknown): ClientDevice | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Record<string, unknown>;
  const out: ClientDevice = {};
  const gpu = diagText(d.gpu, 160);
  if (gpu) out.gpu = gpu;
  const memoryGb = diagNumber(d.memoryGb, 1024);
  if (memoryGb !== undefined) out.memoryGb = memoryGb;
  const cores = diagNumber(d.cores, 512);
  if (cores !== undefined) out.cores = Math.round(cores);
  const screen = diagText(d.screen, 40);
  if (screen) out.screen = screen;
  if (typeof d.touch === 'boolean') out.touch = d.touch;
  const quality = diagText(d.quality, 20);
  if (quality) out.quality = quality;
  const userAgent = diagText(d.userAgent, 300);
  if (userAgent) out.userAgent = userAgent;
  const ctx = parseDiagContext(d.ctx);
  if (ctx) out.ctx = ctx;
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeName(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 20);
  return clean.length >= 2 ? clean : 'Convidado';
}

/** Sinalização da voz (05/12): só a forma esperada, com tamanho limitado (o servidor não interpreta o conteúdo). */
export function parseVoiceSignal(raw: unknown): VoiceSignal | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sdp = r.sdp as Record<string, unknown> | undefined;
  if (sdp && typeof sdp === 'object') {
    if ((sdp.type !== 'offer' && sdp.type !== 'answer') || typeof sdp.sdp !== 'string' || sdp.sdp.length > 20_000) return null;
    return { sdp: { type: sdp.type, sdp: sdp.sdp } };
  }
  const c = r.candidate as Record<string, unknown> | undefined;
  if (c && typeof c === 'object') {
    if (typeof c.candidate !== 'string' || c.candidate.length > 2_000) return null;
    const mid = typeof c.sdpMid === 'string' && c.sdpMid.length <= 64 ? c.sdpMid : null;
    const idx = Number.isInteger(c.sdpMLineIndex) && (c.sdpMLineIndex as number) >= 0 && (c.sdpMLineIndex as number) < 64 ? (c.sdpMLineIndex as number) : null;
    return { candidate: { candidate: c.candidate, sdpMid: mid, sdpMLineIndex: idx } };
  }
  return null;
}

/** Decisão do governo (`national`), já validada; null se inválida. */
function parseNational(data: Record<string, unknown>): Extract<ClientMessage, { t: 'national' }> | null {
  const cmd = isObj(data.cmd) ? data.cmd : null;
  if (!cmd) return null;
  if (cmd.type === 'set_budget' && isObj(cmd.budget)) {
    const budget = {} as Budget;
    for (const k of BUDGET_KEYS) {
      const v = cmd.budget[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      budget[k] = v;
    }
    return { t: 'national', cmd: { type: 'set_budget', budget } };
  }
  if (cmd.type === 'set_areas' && isObj(cmd.areas)) {
    const areas: Partial<Areas> = {};
    for (const k of AREA_KEYS) {
      const v = cmd.areas[k];
      if (v === undefined) continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      areas[k] = v;
    }
    return Object.keys(areas).length ? { t: 'national', cmd: { type: 'set_areas', areas } } : null;
  }
  if (cmd.type === 'diplomacy') {
    const action = parseDiplomaticAction(cmd.action);
    return action ? { t: 'national', cmd: { type: 'diplomacy', action } } : null;
  }
  if (cmd.type === 'decree') return isDecreeId(cmd.id) && typeof cmd.active === 'boolean' ? { t: 'national', cmd: { type: 'decree', id: cmd.id, active: cmd.active } } : null;
  if (cmd.type === 'request_respond') return typeof cmd.accept === 'boolean' ? { t: 'national', cmd: { type: 'request_respond', accept: cmd.accept } } : null;
  if (cmd.type === 'set_research') {
    if (cmd.techId === null) return { t: 'national', cmd: { type: 'set_research', techId: null } };
    if (typeof cmd.techId === 'string' && Object.hasOwn(TECHNOLOGIES, cmd.techId)) {
      return { t: 'national', cmd: { type: 'set_research', techId: cmd.techId as TechId } };
    }
  }
  return null;
}

/** `seq` da ordem: ausente (undefined), inteiro de 1 a 2^31-1, ou inválido (null, a mensagem é recusada). */
/** Registro que só o servidor pode gravar (queda e volta): o navegador não pode inventar um. */
function isServerEvent(detail: string): boolean {
  try {
    const j = JSON.parse(detail) as { ev?: unknown } | null;
    return SERVER_EVENTS.includes(String(j?.ev));
  } catch {
    return false;
  }
}

function orderSeq(v: unknown): number | undefined | null {
  if (v === undefined) return undefined;
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 0x7fffffff ? v : null;
}
