import { GAME_TITLE, GAME_VERSION } from '../../../shared/version.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { Shell } from '../components/Shell.tsx';

/** Trilha do mapa Deserto e as inspirações culturais de cada faixa, como o autor as listou (`docs/TRILHA_SONORA.md`). */
const DESERT_TRACKS: [string, string][] = [
  ['Mahtob', 'Quirguistão, Tajiquistão e Arábia Saudita.'],
  ['Zawal', 'Líbia, Egito e Meridiano.'],
  ['Ẓufār', 'Brunei, Bahrein e Omã.'],
  ['Uzaq Yollar', 'Azerbaijão, Turcomenistão e Kuwait.'],
  ['Rihla', 'Iêmen, Síria e Iraque.'],
];

export function CreditsScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  return (
    <Shell title="Créditos e fontes" back={() => setScreen('menu')}>
      <div className="space-y-3 text-sm text-ink-200">
        <p>
          <strong>{GAME_TITLE}</strong> · versão {GAME_VERSION}
        </p>
        <p>
          Unidades, construções, terreno e efeitos são geometrias procedurais criadas no próprio projeto. Vegetação, rochas e penhascos: Nature Kit
          da GoBKit (CC0). Globo: fronteiras simplificadas do Natural Earth 1:110m (domínio público), empacotadas pelo <code>world-atlas</code>{' '}
          (ISC) — não são cartografia exata nem posição oficial sobre fronteiras disputadas.
        </p>
        <p>
          Trilha sonora original do jogo: Architect of the Horizon e The Last Perimeter (construção), The War Board (combate) e Strike at Zero (ataque
          massivo e guerra nuclear).
        </p>
        <div>
          <h2 className="label">Trilha sonora oficial do Deserto</h2>
          <ul className="space-y-1">
            {DESERT_TRACKS.map(([name, places]) => (
              <li key={name}>
                <strong translate="no">{name}</strong>: <span>{places}</span>
              </li>
            ))}
          </ul>
        </div>
        <p>
          Tecnologia: Three.js, React, Vite, Tailwind CSS, Zustand, Supabase e Node.js com <code>ws</code> — todos sob licenças de código
          aberto (MIT/Apache-2.0).
        </p>
        <div>
          <h2 className="label">Dados de referência</h2>
          <p>
            Indicadores dos países: FMI — World Economic Outlook (dívida, saldo fiscal, inflação, crescimento, desemprego) e Banco Mundial — World Development Indicators (CC BY 4.0), incluindo séries que ele redistribui da OIT
            (desemprego), SIPRI (gasto militar), IISS (efetivo), UNESCO (educação, P&amp;D) e OMS (saúde). Cada valor mostra o ano e a série de
            origem. Chefes de Estado e de governo: registro editorial em 01/01/2026. Detalhes em <code>docs/DATA_SOURCES.md</code>.
          </p>
        </div>
        <p className="text-xs text-ink-400">
          Os acontecimentos da partida são uma linha histórica alternativa produzida pela simulação, não previsões do mundo real.
        </p>
      </div>
    </Shell>
  );
}
