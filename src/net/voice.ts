import { create } from 'zustand';
import type { ChatChannel, VoiceMember, VoiceSignal } from '../../shared/protocol.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { gameClient } from './client.ts';

/**
 * Voz na partida (05/12): canais "todos" e "aliados" (no modo time, o time). O áudio vai direto entre os navegadores
 * (WebRTC, malha: cada um liga para cada outro do mesmo canal); o servidor de jogo só repassa a sinalização e decide
 * quem pode se ouvir (`Room.sameVoice`). Entrar pede o microfone; sair desliga tudo; o mudo só corta o próprio envio.
 *
 * Sem servidor TURN: em redes muito fechadas (alguns 4G e redes de empresa) a ligação direta pode não sair; aí o
 * membro aparece no canal mas o áudio não chega (`VoicePeer.state = 'failed'`).
 */
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };

export interface VoiceState {
  channel: ChatChannel | null;
  muted: boolean;
  members: VoiceMember[];
  /** Estado da ligação com cada membro (slot → conectando, ok ou falhou). */
  links: Record<number, 'connecting' | 'ok' | 'failed'>;
  error: string | null;
  joining: boolean;
}

export const useVoiceStore = create<VoiceState>(() => ({ channel: null, muted: false, members: [], links: {}, error: null, joining: false }));

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  /** Candidatos que chegaram antes da descrição remota. */
  pending: RTCIceCandidateInit[];
  restarts: number;
}

const peers = new Map<number, Peer>();
let stream: MediaStream | null = null;
/** A conexão com o servidor caiu com a voz ligada: ele tirou a gente do canal; na volta, entra de novo (24/12). */
let rejoining = false;
/** Ligação que falhou é refeita no máximo tantas vezes por jogador. */
const MAX_RESTARTS = 3;

export const voiceSupported = (): boolean => typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/** Meu slot na sala atual. */
function mySlot(): number | null {
  const s = useAppStore.getState();
  if (s.match) return s.match.yourSlot;
  const me = s.serverUser?.id;
  return s.room?.players.find((p) => p.userId === me)?.slot ?? null;
}

function setLink(slot: number, v: VoiceState['links'][number] | null): void {
  useVoiceStore.setState((s) => {
    const links = { ...s.links };
    if (v) links[slot] = v;
    else delete links[slot];
    return { links };
  });
}

/** Entra num canal (ou troca de canal). Pede o microfone na primeira vez. */
export async function joinVoice(channel: ChatChannel): Promise<void> {
  if (!voiceSupported()) {
    useVoiceStore.setState({ error: 'Este navegador não tem voz (WebRTC)' });
    return;
  }
  useVoiceStore.setState({ joining: true, error: null });
  try {
    stream ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  } catch {
    useVoiceStore.setState({ joining: false, error: 'Sem acesso ao microfone: libere o microfone para este site nas permissões do navegador' });
    return;
  }
  for (const t of stream.getAudioTracks()) t.enabled = !useVoiceStore.getState().muted;
  closeAll();
  useVoiceStore.setState({ channel, joining: false });
  gameClient.send({ t: 'voice_join', channel });
}

/** Sai da voz: avisa o servidor, fecha as ligações e solta o microfone. */
export function leaveVoice(): void {
  if (useVoiceStore.getState().channel) gameClient.send({ t: 'voice_leave' });
  closeAll();
  for (const t of stream?.getTracks() ?? []) t.stop();
  stream = null;
  useVoiceStore.setState({ channel: null, members: [], links: {} });
}

export function setVoiceMuted(muted: boolean): void {
  for (const t of stream?.getAudioTracks() ?? []) t.enabled = !muted;
  useVoiceStore.setState({ muted });
}

function closeAll(): void {
  for (const slot of [...peers.keys()]) closePeer(slot);
}

function closePeer(slot: number): void {
  const p = peers.get(slot);
  if (!p) return;
  p.pc.close();
  p.audio.srcObject = null;
  p.audio.remove();
  peers.delete(slot);
  setLink(slot, null);
}

function sendSignal(to: number, data: VoiceSignal): void {
  gameClient.send({ t: 'voice_signal', to, data });
}

function openPeer(slot: number): Peer {
  const pc = new RTCPeerConnection(ICE);
  const audio = document.createElement('audio');
  audio.autoplay = true;
  audio.style.display = 'none';
  document.body.appendChild(audio);
  const peer: Peer = { pc, audio, pending: [], restarts: 0 };
  for (const t of stream?.getAudioTracks() ?? []) pc.addTrack(t, stream!);
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
    void audio.play().catch(() => undefined);
  };
  pc.onicecandidate = (e) => {
    if (e.candidate) sendSignal(slot, { candidate: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } });
  };
  pc.onconnectionstatechange = () => {
    const s = pc.connectionState;
    setLink(slot, s === 'connected' ? 'ok' : s === 'failed' ? 'failed' : 'connecting');
    if (s === 'connected') peer.restarts = 0;
    // a rede de um dos dois mudou (Wi-Fi para 4G): quem fez a oferta procura outro caminho
    else if (s === 'failed' && (mySlot() ?? slot) < slot && peer.restarts++ < MAX_RESTARTS) offer(slot, peer, true);
  };
  peers.set(slot, peer);
  setLink(slot, 'connecting');
  return peer;
}

function offer(slot: number, { pc }: Peer, restart = false): void {
  void pc
    .createOffer(restart ? { iceRestart: true } : {})
    .then((o) => pc.setLocalDescription(o))
    .then(() => pc.localDescription && sendSignal(slot, { sdp: { type: 'offer', sdp: pc.localDescription.sdp } }))
    .catch(() => setLink(slot, 'failed'));
}

/** Lista nova do servidor: liga para quem está no meu canal, desliga quem saiu. Quem tem o slot menor faz a oferta. */
export function onVoiceState(members: VoiceMember[]): void {
  useVoiceStore.setState({ members });
  const mine = useVoiceStore.getState().channel;
  const me = mySlot();
  if (!mine || me === null) return;
  // o servidor tirou a gente do canal (queda, saída da sala): fecha tudo
  if (members.some((m) => m.slot === me && m.channel === mine)) rejoining = false;
  else {
    closeAll();
    if (rejoining) return;
    for (const t of stream?.getTracks() ?? []) t.stop();
    stream = null;
    useVoiceStore.setState({ channel: null, links: {} });
    return;
  }
  const want = new Set(members.filter((m) => m.channel === mine && m.slot !== me).map((m) => m.slot));
  for (const slot of [...peers.keys()]) if (!want.has(slot)) closePeer(slot);
  for (const slot of want) {
    if (peers.has(slot) || me > slot) continue;
    offer(slot, openPeer(slot));
  }
}

export async function onVoiceSignal(from: number, data: VoiceSignal): Promise<void> {
  if (!useVoiceStore.getState().channel) return;
  try {
    if ('sdp' in data) {
      const peer = peers.get(from) ?? openPeer(from);
      await peer.pc.setRemoteDescription(data.sdp);
      for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c);
      if (data.sdp.type === 'offer') {
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        if (peer.pc.localDescription) sendSignal(from, { sdp: { type: 'answer', sdp: peer.pc.localDescription.sdp } });
      }
    } else {
      const peer = peers.get(from);
      if (!peer) return;
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate);
      else peer.pending.push(data.candidate);
    }
  } catch {
    setLink(from, 'failed');
  }
}

// queda do servidor de jogo com a voz ligada: o microfone continua com a gente e, na volta, entra no mesmo canal
gameClient.onStatus((st) => {
  const { channel } = useVoiceStore.getState();
  if (!channel) return;
  if (st === 'reconnecting') rejoining = true;
  else if (st === 'connected' && rejoining) gameClient.send({ t: 'voice_join', channel });
});

// saiu da sala ou a partida acabou: sai da voz
useAppStore.subscribe((s, prev) => {
  if (prev.room && !s.room && useVoiceStore.getState().channel) leaveVoice();
});
