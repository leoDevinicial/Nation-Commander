import { MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_CHAT_LENGTH, type ChatChannel } from '../../../shared/protocol.ts';
import { gameClient } from '../../net/client.ts';
import { isLocal } from '../../net/localMode.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { VoiceBar } from './VoiceBar.tsx';

/**
 * `fill` (16/11, lobby novo): ocupa a altura do painel onde está, sem moldura nem título próprios.
 * Abas (05/12): "Todos" e "Aliados" (no modo time, "Time"); a mensagem vai para o canal da aba aberta e a barra de voz
 * fica em cima. Com um só humano na sala (contra a IA), sem abas nem voz.
 */
export function ChatBox({ compact, fill }: { compact?: boolean; fill?: boolean }) {
  const chat = useAppStore((s) => s.chat);
  const room = useAppStore((s) => s.room);
  const [text, setText] = useState('');
  const [tab, setTab] = useState<ChatChannel>('all');
  const listRef = useRef<HTMLDivElement>(null);
  const humans = room?.players.filter((p) => !p.isAI).length ?? 0;
  const social = humans >= 2 && !isLocal();
  const teamMode = !!room?.players.some((p) => p.team);
  const alliesLabel = teamMode ? 'Time' : 'Aliados';
  const channel: ChatChannel = social ? tab : 'all';
  const shown = chat.filter((c) => (channel === 'allies' ? c.channel === 'allies' || c.system : c.channel !== 'allies'));
  const unreadAllies = social && tab === 'all' ? chat.slice(-5).some((c) => c.channel === 'allies') : false;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat, tab]);
  return (
    <div className={`flex flex-col ${fill ? 'h-full min-h-0' : `rounded-[3px] border border-ink-700 bg-ink-950 ${compact ? (social ? 'h-64' : 'h-40') : 'h-72'}`}`}>
      {!compact && !fill && (
        <div className="flex items-center gap-1.5 border-b border-ink-700 px-2 py-1.5">
          <MessageSquare size={12} className="text-brass-400" aria-hidden />
          <span className="nc-kicker">Canal da sala</span>
        </div>
      )}
      {social && (
        <>
          <VoiceBar alliesLabel={alliesLabel} compact={compact} />
          <div className="flex border-b border-ink-700 text-xs" role="tablist" aria-label="Canal do chat">
            {(['all', 'allies'] as const).map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={tab === c}
                className={`flex-1 px-2 py-1 font-semibold ${tab === c ? 'border-b-2 border-brass-400 text-brass-400' : 'text-ink-400 hover:text-ink-200'}`}
                onClick={() => setTab(c)}
              >
                {c === 'all' ? 'Todos' : alliesLabel}
                {c === 'allies' && unreadAllies && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-brass-400 align-middle" />}
              </button>
            ))}
          </div>
        </>
      )}
      <div ref={listRef} className="flex-1 space-y-1 overflow-y-auto p-2 text-xs" aria-live="polite">
        {shown.length === 0 && <div className="text-ink-400">Sem mensagens.</div>}
        {shown.map((c) => (
          <div key={c.id} className={c.system ? 'text-ink-400 italic' : 'text-ink-200'}>
            {!c.system && (
              <span className={`font-semibold ${c.channel === 'allies' ? 'text-signal-green' : 'text-brass-400'}`} translate="no">
                {c.from}:{' '}
              </span>
            )}
            {c.system ? c.text : <span translate="no">{c.text}</span>}
          </div>
        ))}
      </div>
      <form
        className="flex border-t border-ink-700"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (t && gameClient.send(channel === 'allies' ? { t: 'chat', text: t, channel } : { t: 'chat', text: t })) setText('');
        }}
      >
        <input
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-xs outline-none"
          placeholder={channel === 'allies' ? `Mensagem para ${alliesLabel === 'Time' ? 'o time' : 'os aliados'}…` : 'Mensagem…'}
          aria-label="Mensagem de chat"
          value={text}
          maxLength={MAX_CHAT_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
        <button className="px-3 text-xs text-brass-400 hover:text-ink-100">Enviar</button>
      </form>
    </div>
  );
}
