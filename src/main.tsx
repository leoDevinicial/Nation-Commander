import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { initAuth, wireGameClient } from './app/session.ts';
import { installClientDiag, noteDomRepair, setDiagBeacon } from './lib/clientDiag.ts';
import { remoteUrl } from './net/localMode.ts';
import { httpBase } from './net/regions.ts';
import { captureInvite } from './lib/invite.ts';
import { watchStaleChunks } from './lib/freshPage.ts';
import { installDomGuard } from './lib/domGuard.ts';
import { ErrorBoundary } from './ui/components/ErrorBoundary.tsx';
// identidade "Sala de Situação" (05/11): fontes livres (OFL) embutidas, sem depender das do sistema
import '@fontsource/barlow-semi-condensed/latin-400.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import './ui/fonts.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/b612/latin-400.css';
import '@fontsource/b612/latin-700.css';
import './index.css';
import { initEpoch } from './ui/epoch/epoch.ts';
import { initI18n } from './i18n/index.ts';

/** Kaiser Analysis Panel: só por link direto (/painel#chave); não conecta ao jogo nem faz login, e só é baixado ali. */
const StatsPage = lazy(() => import('./ui/screens/StatsPage.tsx').then((m) => ({ default: m.StatsPage })));
// antes do React: tradutor do navegador e extensões trocam nós da página (22/12)
installDomGuard(Node.prototype, noteDomRepair);
const statsPage = location.pathname.replace(/\/+$/, '') === '/painel';
if (!statsPage) {
  // convite direto para a sala (23/11): /sala/ABCDE
  watchStaleChunks();
  captureInvite();
  wireGameClient();
  initAuth();
  setDiagBeacon(() => httpBase(remoteUrl()));
  installClientDiag();
  initEpoch();
  // Safari: sem um ouvinte de toque na página, o botão apertado não muda; e a pinça num painel ampliava o site inteiro
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

createRoot(document.getElementById('root')!).render(<StrictMode>{statsPage ? <Suspense fallback={null}><StatsPage /></Suspense> : <ErrorBoundary><App /></ErrorBoundary>}</StrictMode>);
if (!statsPage) void initI18n();
