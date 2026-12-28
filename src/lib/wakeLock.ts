/**
 * Tela acesa durante a partida (Mobile Update, 28/12). No celular, assistir a uma batalha sem tocar apagava a tela, e com ela a conexão.
 * O pedido vale enquanto a página está à vista; o navegador solta sozinho ao esconder, e aqui ele é refeito na volta.
 */
export function keepAwake(): () => void {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return () => {};
  let lock: WakeLockSentinel | null = null;
  let stopped = false;
  let asking = false;
  const ask = () => {
    if (stopped || asking || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    asking = true;
    navigator.wakeLock
      .request('screen')
      .then((l) => {
        lock = l;
        if (stopped) void l.release();
      })
      // economia de energia ou navegador que recusa: segue como antes
      .catch(() => {})
      .finally(() => (asking = false));
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', ask);
    if (lock && !lock.released) void lock.release();
  };
}
