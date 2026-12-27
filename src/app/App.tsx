import { lazy, startTransition, Suspense, useEffect, useState } from 'react';
import { useAppStore } from '../state/useAppStore.ts';
import { AuthScreen } from '../ui/screens/AuthScreen.tsx';
import { CreditsScreen } from '../ui/screens/CreditsScreen.tsx';
import { LobbyScreen } from '../ui/screens/LobbyScreen.tsx';
import { IntroOverlay } from '../ui/screens/IntroOverlay.tsx';
import { ManualScreen } from '../ui/screens/ManualScreen.tsx';
import { MenuScreen } from '../ui/screens/MenuScreen.tsx';
import { RoomsScreen } from '../ui/screens/RoomsScreen.tsx';
import { FeedbackScreen } from '../ui/screens/FeedbackScreen.tsx';
import { CommunityScreen } from '../ui/screens/CommunityScreen.tsx';
import { RankingScreen } from '../ui/screens/RankingScreen.tsx';
import { ProfileScreen } from '../ui/screens/ProfileScreen.tsx';
import { SettingsScreen } from '../ui/screens/SettingsScreen.tsx';
import { Toasts } from '../ui/components/Toasts.tsx';
import { ConnectionAlert } from '../ui/components/ConnectionAlert.tsx';
import { watchMenuMusic } from '../ui/menuMusic.ts';
import { GlobeBackdrop } from '../ui/components/GlobeBackdrop.tsx';

// Three.js e a cena 3D só são carregados ao entrar numa partida
const RankScreen = lazy(() => import('../ui/ranks/RankScreen.tsx').then((m) => ({ default: m.RankScreen })));
const GameScreen = lazy(() => import('../ui/screens/GameScreen.tsx').then((m) => ({ default: m.GameScreen })));

export function App() {
  const screen = useAppStore((s) => s.screen);
  // durante a abertura as telas nem montam: o manual/menu entra junto com o fade da abertura
  const intro = useAppStore((s) => s.intro);
  // a montagem da tela é repartida em pedaços curtos (transição do React): inteira, ela travava a mesa de radar bem quando se fecha no planeta
  const [shown, setShown] = useState(intro !== 'play');
  useEffect(() => {
    if (intro !== 'play') startTransition(() => setShown(true));
  }, [intro]);
  useEffect(watchMenuMusic, []);
  const show = shown && intro !== 'play';
  return (
    <>
      {/* um único globo para todas as telas fora da partida: não é recriado ao navegar */}
      {screen !== 'game' && <GlobeBackdrop layout={screen === 'menu' || screen === 'auth' ? 'hero' : 'center'} dim={screen !== 'menu' && screen !== 'auth'} />}
      {/* na saída da abertura a tela entra quando a mesa de radar já se fechou no planeta */}
      <div className={`h-full ${intro === 'out' ? 'menu-enter' : ''}`}>
        {screen === 'auth' && show && <AuthScreen />}
        {screen === 'manual' && show && <ManualScreen />}
        {screen === 'menu' && show && <MenuScreen />}
        {screen === 'lobby' && show && <LobbyScreen />}
        {screen === 'game' && (
          <Suspense fallback={<div className="flex h-full items-center justify-center text-ink-400">Preparando o teatro de operações…</div>}>
            <GameScreen />
          </Suspense>
        )}
        {screen === 'profile' && show && <ProfileScreen />}
        {screen === 'settings' && show && <SettingsScreen />}
        {screen === 'credits' && show && <CreditsScreen />}
        {screen === 'rooms' && show && <RoomsScreen />}
        {screen === 'feedback' && show && <FeedbackScreen />}
        {screen === 'community' && show && <CommunityScreen />}
        {screen === 'ranking' && show && <RankingScreen />}
        {screen === 'ranks' && show && (
          <Suspense fallback={null}>
            <RankScreen />
          </Suspense>
        )}
      </div>
      {intro !== 'off' && <IntroOverlay />}
      {(screen === 'game' || screen === 'lobby') && <ConnectionAlert />}
      <Toasts />
    </>
  );
}
