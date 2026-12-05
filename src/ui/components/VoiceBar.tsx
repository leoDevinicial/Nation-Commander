import { Headphones, Mic, MicOff, PhoneOff } from 'lucide-react';
import type { ChatChannel } from '../../../shared/protocol.ts';
import { joinVoice, leaveVoice, setVoiceMuted, useVoiceStore, voiceSupported } from '../../net/voice.ts';

/**
 * Barra de voz (05/12): entrar no canal de todos ou no dos aliados (no modo time, o time), trocar, sair e o mudo do
 * microfone. Mostra quem está no canal e se a ligação com cada um já saiu.
 */
export function VoiceBar({ alliesLabel, compact }: { alliesLabel: string; compact?: boolean }) {
  const { channel, muted, members, links, error, joining } = useVoiceStore();
  if (!voiceSupported()) return null;
  const label = (c: ChatChannel) => (c === 'all' ? 'Todos' : alliesLabel);
  const inMine = channel ? members.filter((m) => m.channel === channel) : [];
  const counts = { all: members.filter((m) => m.channel === 'all').length, allies: members.filter((m) => m.channel === 'allies').length };
  return (
    <div className="border-b border-ink-700 px-2 py-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Headphones size={13} className={channel ? 'text-signal-green' : 'text-ink-400'} aria-hidden />
        <span className="nc-kicker">Voz</span>
        {(['all', 'allies'] as const).map((c) => (
          <button
            key={c}
            className={`rounded-[3px] border px-1.5 py-0.5 ${channel === c ? 'border-signal-green/60 bg-signal-green/10 text-signal-green' : 'border-ink-700 text-ink-200 hover:border-ink-500'}`}
            disabled={joining || channel === c}
            onClick={() => void joinVoice(c)}
            title={channel === c ? `Você está no canal ${label(c)}` : `Entrar no canal de voz ${label(c)}`}
          >
            {label(c)}
            {counts[c] > 0 && <span className="nc-num ml-1 text-ink-400">{counts[c]}</span>}
          </button>
        ))}
        {channel && (
          <>
            <button
              className={`ml-auto rounded-[3px] border px-1.5 py-0.5 ${muted ? 'border-red-400/60 text-red-300' : 'border-ink-700 text-ink-200 hover:border-ink-500'}`}
              onClick={() => setVoiceMuted(!muted)}
              aria-pressed={muted}
              title={muted ? 'Ligar o microfone' : 'Mutar o microfone'}
              aria-label={muted ? 'Ligar o microfone' : 'Mutar o microfone'}
            >
              {muted ? <MicOff size={13} aria-hidden /> : <Mic size={13} aria-hidden />}
            </button>
            <button className="rounded-[3px] border border-ink-700 px-1.5 py-0.5 text-ink-200 hover:border-red-400/60 hover:text-red-300" onClick={leaveVoice} title="Sair da voz" aria-label="Sair da voz">
              <PhoneOff size={13} aria-hidden />
            </button>
          </>
        )}
      </div>
      {channel && !compact && (
        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-ink-300">
          {inMine.map((m) => (
            <span key={m.slot} className="flex items-center gap-1" translate="no">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${links[m.slot] === 'ok' ? 'bg-signal-green' : links[m.slot] === 'failed' ? 'bg-red-400' : links[m.slot] === 'connecting' ? 'bg-brass-400' : 'bg-ink-400'}`}
                title={links[m.slot] === 'failed' ? 'Sem ligação de áudio com este jogador (rede bloqueou)' : undefined}
              />
              {m.name}
            </span>
          ))}
        </div>
      )}
      {error && <div className="mt-1 text-red-300">{error}</div>}
    </div>
  );
}

/** Com o chat fechado e na voz (05/12): o mudo e a saída ficam à mão, ao lado do botão do chat. */
export function VoiceMini() {
  const { channel, muted, members } = useVoiceStore();
  if (!channel) return null;
  const n = members.filter((m) => m.channel === channel).length;
  return (
    <div className="flex items-center gap-1">
      <span className="nc-num flex items-center gap-1 text-[11px] text-signal-green" title="Pessoas no seu canal de voz">
        <Headphones size={13} aria-hidden /> {n}
      </span>
      <button className={`btn px-2 py-1 text-xs ${muted ? 'text-red-300' : ''}`} onClick={() => setVoiceMuted(!muted)} aria-pressed={muted} aria-label={muted ? 'Ligar o microfone' : 'Mutar o microfone'} title={muted ? 'Ligar o microfone' : 'Mutar o microfone'}>
        {muted ? <MicOff size={15} aria-hidden /> : <Mic size={15} aria-hidden />}
      </button>
      <button className="btn px-2 py-1 text-xs" onClick={leaveVoice} aria-label="Sair da voz" title="Sair da voz">
        <PhoneOff size={15} aria-hidden />
      </button>
    </div>
  );
}
