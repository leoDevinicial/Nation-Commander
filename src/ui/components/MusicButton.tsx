import { Music, VolumeX } from 'lucide-react';
import { useSettingsStore } from '../../state/useSettingsStore.ts';

/** Liga e desliga a música direto no menu (a mesma opção da tecla M na partida). */
export function MusicButton() {
  const off = useSettingsStore((s) => s.musicMuted);
  const update = useSettingsStore((s) => s.update);
  const label = off ? 'Ligar a música' : 'Silenciar a música';
  return (
    <button className={`nc-icon-btn ${off ? 'text-ink-400' : ''}`} onClick={() => update({ musicMuted: !off })} title={label} aria-label={label} aria-pressed={off}>
      {off ? <VolumeX size={15} aria-hidden /> : <Music size={15} aria-hidden />}
    </button>
  );
}
