import { Cpu, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { classifyGpu, gpuLabel, probeGpu } from '../../lib/gpuInfo.ts';

const KIND_TEXT = {
  dedicated: 'placa dedicada',
  integrated: 'gráfico integrado',
  software: 'sem aceleração de hardware',
  mobile: 'GPU do aparelho',
  unknown: 'não identificada',
} as const;

/**
 * Placa de vídeo que o navegador está usando (06/12). Em notebooks com duas placas, o Windows costuma deixar o
 * navegador na integrada; aqui o jogador vê qual está em uso e, se for a integrada ou o desenho por software,
 * como mandar o navegador para a dedicada.
 */
export function GpuCard() {
  const [name] = useState(probeGpu);
  const kind = classifyGpu(name);
  const warn = kind === 'integrated' || kind === 'software';
  return (
    <div className={`rounded-[3px] border px-2.5 py-2 text-xs ${warn ? 'border-brass-400/50 bg-brass-400/10' : 'border-ink-700 bg-ink-900/40'}`}>
      <div className="flex items-center gap-2 text-ink-200">
        <Cpu size={14} className={warn ? 'text-signal-amber' : 'text-ink-400'} aria-hidden />
        <span>
          Placa de vídeo em uso:{' '}
          <b className="text-ink-100" translate="no">
            {gpuLabel(name)}
          </b>{' '}
          <span className="text-ink-400">({KIND_TEXT[kind]})</span>
        </span>
      </div>
      {kind === 'software' && (
        <div className="mt-1.5 space-y-1 text-ink-300">
          <p>
            <TriangleAlert size={12} className="inline-block align-[-2px] text-brass-400" aria-hidden /> O navegador está desenhando sem a placa de vídeo, e o jogo fica muito lento. Ligue a
            aceleração de hardware:
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>
              Chrome e Edge: Configurações → Sistema → <b>Usar aceleração de hardware quando disponível</b>, e reinicie o navegador.
            </li>
            <li>Firefox: Configurações → Geral → Desempenho → desmarque &quot;Usar configurações recomendadas&quot; e marque a aceleração de hardware.</li>
            <li>Se continuar, atualize o driver da placa de vídeo.</li>
          </ul>
        </div>
      )}
      {kind === 'integrated' && (
        <div className="mt-1.5 space-y-1 text-ink-300">
          <p>
            Tem uma placa NVIDIA ou AMD dedicada? Em notebooks, o Windows costuma deixar o navegador na integrada. O jogo já pede a dedicada, mas quem decide é o sistema:
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>
              Windows 10/11: Configurações → Sistema → Tela → <b>Elementos gráficos</b> → escolha o navegador (ou adicione o .exe dele) → Opções → <b>Alto desempenho</b>.
            </li>
            <li>
              Painel de Controle NVIDIA: Gerenciar as configurações 3D → Configurações do programa → navegador → <b>Processador NVIDIA de alto desempenho</b>.
            </li>
            <li>Feche o navegador por completo (todas as janelas) e abra de novo. A placa nova aparece aqui.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
