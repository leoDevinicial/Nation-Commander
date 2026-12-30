'use strict';
/**
 * Nations Commander para computador (Electron). Ver `docs/VERSAO_DESKTOP.md`.
 *
 * A janela abre o endereço do site, mas os arquivos saem do disco (`lib/serve.cjs`): o jogo, o servidor de jogo e o
 * Supabase veem a mesma origem do site. Sem Node na página (isolamento, sandbox); links de fora abrem no navegador.
 */
const path = require('node:path');
const { app, BrowserWindow, Menu, net, session, shell } = require('electron');
const { localResponse } = require('./lib/serve.cjs');
const windowState = require('./lib/windowState.cjs');

const SITE_HOST = 'nationcommander.vercel.app';
const SITE = `https://${SITE_HOST}`;
const SCHEME = 'nationscommander';
const PARTITION = 'persist:nations-commander';
const GAME_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, 'game');

/** Permissões que o jogo usa: microfone do chat de voz, tela cheia, travar o cursor e copiar o código da sala. */
const ALLOWED_PERMISSIONS = new Set(['media', 'fullscreen', 'pointerLock', 'clipboard-sanitized-write']);

// placa de vídeo dedicada, como o site pede ao navegador (`powerPreference: 'high-performance'`)
app.commandLine.appendSwitch('force_high_performance_gpu');

let win = null;

/** Endereço do site para um link `nationscommander://sala/CÓDIGO` (convite) ou null. */
function deepLinkUrl(argv) {
  const link = argv.find((a) => typeof a === 'string' && a.startsWith(`${SCHEME}://`));
  if (!link) return null;
  const m = /^nationscommander:\/\/(?:sala|room)\/([A-Za-z0-9-]{1,16})\/?$/.exec(link);
  return m ? `${SITE}/sala/${m[1].toUpperCase()}` : null;
}

function isSite(url) {
  try {
    return new URL(url).host === SITE_HOST;
  } catch {
    return false;
  }
}

function openOutside(url) {
  if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) void shell.openExternal(url);
}

function setupSession() {
  const ses = session.fromPartition(PARTITION);
  ses.protocol.handle('https', (request) => {
    const url = new URL(request.url);
    if (url.host !== SITE_HOST || url.pathname.startsWith('/api/')) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }
    return localResponse(GAME_ROOT, url.pathname, request.headers.get('range'));
  });
  ses.setPermissionRequestHandler((_wc, permission, done) => done(ALLOWED_PERMISSIONS.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
  return ses;
}

function createWindow(ses, startUrl) {
  const state = windowState.load();
  win = new BrowserWindow({
    title: 'Nations Commander',
    ...(state.bounds ?? { width: 1600, height: 900 }),
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0b0f14',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      session: ses,
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  windowState.track(win);
  win.once('ready-to-show', () => {
    if (state.maximized) win.maximize();
    if (state.fullscreen) win.setFullScreen(true);
    win.show();
  });

  const wc = win.webContents;
  // a janela só navega pelo jogo; o resto (Patreon, Discord, manual) abre no navegador
  wc.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!isSite(url)) {
      e.preventDefault();
      openOutside(url);
    }
  });
  wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    } else if (input.key === 'F12' && !app.isPackaged) {
      wc.toggleDevTools();
    }
  });
  wc.on('render-process-gone', (_e, details) => {
    if (details.reason !== 'clean-exit') wc.reload();
  });

  void win.loadURL(startUrl ?? `${SITE}/`);
  win.on('closed', () => (win = null));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // convite aberto com o jogo já aberto: leva a janela para a sala
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const url = deepLinkUrl(argv);
    if (url) void win.loadURL(url);
  });
  // macOS entrega o link por evento
  app.on('open-url', (e, link) => {
    e.preventDefault();
    const url = deepLinkUrl([link]);
    if (url && win) void win.loadURL(url);
  });

  if (process.defaultApp) {
    app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1] ?? '.')]);
  } else {
    app.setAsDefaultProtocolClient(SCHEME);
  }

  // sem menu (nem Alt): os atalhos são os do jogo
  Menu.setApplicationMenu(null);

  void app.whenReady().then(() => {
    const ses = setupSession();
    createWindow(ses, deepLinkUrl(process.argv));
    app.on('activate', () => {
      if (!win) createWindow(ses);
    });
  });

  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-navigate', (ev, url) => {
      if (!isSite(url)) ev.preventDefault();
    });
  });

  app.on('window-all-closed', () => app.quit());
}

