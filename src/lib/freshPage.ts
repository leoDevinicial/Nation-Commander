const KEY = 'nc.reload.v1';
/** Uma recarga automática por motivo a cada tanto (ms): se não resolveu, repetir só prenderia o jogador num laço. */
const EVERY_MS = 10 * 60_000;

/**
 * Recarrega a página uma vez para pegar a versão nova (24/12). Quem estava com o jogo aberto quando saiu uma atualização
 * ficava com a página velha: o servidor a recusava ("versão desatualizada") ou uma parte do jogo não carregava mais. A
 * partida em andamento continua de onde está. Devolve se vai recarregar.
 */
export function reloadForUpdate(reason: string, now = Date.now(), reload: () => void = () => location.reload()): boolean {
  try {
    const last = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, number>;
    if (now - (last[reason] ?? -Infinity) < EVERY_MS) return false;
    sessionStorage.setItem(KEY, JSON.stringify({ ...last, [reason]: now }));
  } catch {
    // sem armazenamento não dá para saber se já recarregou: não arrisca o laço
    return false;
  }
  reload();
  return true;
}

/** Parte do jogo que não carregou (o arquivo da versão antiga saiu do ar): recarrega. */
export function watchStaleChunks(): void {
  window.addEventListener('vite:preloadError', (e) => {
    if (navigator.onLine !== false && reloadForUpdate('arquivo')) e.preventDefault();
  });
}
