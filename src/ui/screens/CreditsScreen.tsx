import { GAME_TITLE, GAME_VERSION } from '../../../shared/version.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { Shell } from '../components/Shell.tsx';

/** Trilha do mapa Deserto: cada faixa, o que o nome quer dizer, quando toca e de onde vem a inspiração (`docs/TRILHA_SONORA.md`). */
const DESERT_TRACKS: [string, string][] = [
  ['Mahtob', '("luar", em tajique), construção: inspirada no Quirguistão, no Tajiquistão e na Arábia Saudita. As referências são as cordas dedilhadas das montanhas da Ásia Central e as escalas da música tradicional da Península Arábica.'],
  ['Ẓufār', '(o nome árabe da região de Dhofar, em Omã), construção: inspirada em Brunei, no Bahrein e em Omã. As referências são as canções do mar dos antigos pescadores e mergulhadores de pérolas do Golfo, os ritmos do litoral de Omã e a música malaia de Brunei.'],
  ['Uzaq Yollar', '("caminhos distantes", em azerbaijano), construção: inspirada no Azerbaijão, no Turcomenistão e no Kuwait. As referências são o mugham azerbaijano, as cordas do dutar turcomeno e o ritmo das canções populares do Kuwait. É a única faixa com voz.'],
  ['Zawal', '(em árabe, o momento em que o sol passa do meio-dia), combate: inspirada em Líbia, Egito e Meridiano. As referências são a percussão e as flautas de cana do norte da África e as orquestras de cordas do Cairo do século XX.'],
  ['Rihla', '("viagem", em árabe), ataque massivo: inspirada no Iêmen, na Síria e no Iraque. As referências são o canto e o alaúde de Sanaa, a tradição musical de Alepo e o maqam iraquiano.'],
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
          da GoBKit (CC0). Globo e planeta do menu: relevo ETOPO1 da NOAA e fronteiras simplificadas do Natural Earth (domínio público), empacotadas pelo <code>world-atlas</code>{' '}
          (ISC) — não são cartografia exata nem posição oficial sobre fronteiras disputadas.
        </p>
        <div className="space-y-2">
          <h2 className="label">Trilha sonora original do jogo</h2>
          <p>
            Menu: Nations Commander, tocada com os sons do MuseScore General (MIT, © Frank Wen, Michael Cowgill e S. Christian Collins, com partes CC0 e em domínio público) e gravações CC0.
          </p>
          <p>
            Todos os mapas: Architect of the Horizon e The Last Perimeter (construção), The War Board (combate) e Strike at Zero (ataque massivo e
            guerra nuclear).
          </p>
          <p>
            Mapa Deserto: cinco faixas que só tocam nele. Cada uma parte da música de alguns países como inspiração: são composições novas, sem
            trechos de canções existentes, e não representam governo, povo, causa nem crença de ninguém.
          </p>
          <ul className="space-y-1.5 pl-3">
            {DESERT_TRACKS.map(([name, about]) => (
              <li key={name}>
                <strong translate="no">{name}</strong> <span>{about}</span>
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
