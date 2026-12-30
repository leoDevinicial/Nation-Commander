'use strict';
/**
 * O que a página sabe do app. O jogo só recebe `ncDesktop` (que está no computador e em qual sistema); o launcher
 * (`/__launcher/`) recebe também `ncLauncher`, e o processo principal confere o endereço de quem chama.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ncDesktop', {
  shell: 'electron',
  platform: process.platform,
  /** Volta ao launcher (para atualizar ou trocar de opção). */
  launcher: () => ipcRenderer.invoke('nc:launcher'),
});

function cmp(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

if (location.pathname.startsWith('/__launcher/')) {
  contextBridge.exposeInMainWorld('ncLauncher', {
    info: () => ipcRenderer.invoke('nc:info'),
    news: () => ipcRenderer.invoke('nc:news'),
    check: () => ipcRenderer.invoke('nc:check'),
    update: () => ipcRenderer.invoke('nc:update'),
    verify: () => ipcRenderer.invoke('nc:verify'),
    ping: () => ipcRenderer.invoke('nc:ping'),
    play: (opts) => ipcRenderer.invoke('nc:play', opts),
    open: (what) => ipcRenderer.invoke('nc:open', what),
    cmp,
    onProgress: (cb) => ipcRenderer.on('nc:progress', (_e, p) => cb(p)),
  });
}
