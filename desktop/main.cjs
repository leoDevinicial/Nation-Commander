'use strict';
/**
 * Nations Commander para computador (Electron). Ver `docs/VERSAO_DESKTOP.md`.
 *
 * A janela abre o endereço do site, mas os arquivos saem do disco (`lib/serve.cjs`): o jogo, o servidor de jogo e o
 * Supabase veem a mesma origem do site. Sem Node na página (isolamento, sandbox); links de fora abrem no navegador.
 */
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, net, session, shell } = require('electron');
const { localResponse } = require('./lib/serve.cjs');
const updater = require('./lib/updater.cjs');
const windowState = require('./lib/windowState.cjs');

const SITE_HOST = 'nationcommander.vercel.app';
const SITE = `https://${SITE_HOST}`;
const SCHEME = 'nationscommander';
const PARTITION = 'persist:nations-commander';
const LAUNCHER_ROOT = path.join(__dirname, 'launcher');
const LAUNCHER = `${SITE}/__launcher/`;
const LINKS = {
  site: SITE,
  discord: 'https://discord.gg/pqZqTG8QXB',
  patreon: 'https://patreon.com/NationsCommander',
};
/** Servidores mostrados no launcher (os mesmos de `src/net/servers.ts`). */
const SERVERS = [
  { name: 'Principal', health: 'https://nation-commander-server-production.up.railway.app/health' },
  { name: 'Reserva', health: 'https://nation-commander-server.onrender.com/health' },
];

/** Pasta do jogo em uso: a versão baixada mais nova, ou a do pacote. Troca só ao voltar ao launcher. */
let game = updater.activeGame();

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

/** No launcher, guarda o convite para o Jogar; já no jogo, vai direto para a sala. */
function openInvite(url) {
  if (!url) return;
  if (!win || win.webContents.getURL().startsWith(LAUNCHER)) pendingInvite = url;
  else void win.loadURL(url);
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
    if (url.pathname.startsWith('/__launcher/')) {
      if (url.pathname === '/__launcher/icon.png') return localResponse(path.join(__dirname, 'build'), '/icon.png', null);
      return localResponse(LAUNCHER_ROOT, url.pathname.slice('/__launcher'.length), null);
    }
    return localResponse(game.root, url.pathname, request.headers.get('range'));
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

  void win.loadURL(startUrl ?? LAUNCHER);
  win.on('closed', () => (win = null));
}

/** Só o launcher fala com o atualizador; o jogo só pode pedir para voltar a ele. */
function fromLauncher(e) {
  try {
    const u = new URL(e.senderFrame.url);
    return u.host === SITE_HOST && u.pathname.startsWith('/__launcher/');
  } catch {
    return false;
  }
}

let busy = false;
let damaged = [];

function setupIpc() {
  const guarded = (channel, fn) =>
    ipcMain.handle(channel, (e, ...args) => {
      if (!fromLauncher(e)) throw new Error('não permitido');
      return fn(e, ...args);
    });

  guarded('nc:info', () => ({
    version: game.version,
    source: game.source,
    shell: app.getVersion(),
    platform: `${process.platform}-${process.arch}`,
  }));
  guarded('nc:news', () => {
    try {
      return JSON.parse(fs.readFileSync(path.join(game.root, '.launcher-news.json'), 'utf8'));
    } catch {
      return [];
    }
  });
  guarded('nc:check', () => updater.checkChannel());
  guarded('nc:update', async (e) => {
    if (busy) throw new Error('já em andamento');
    busy = true;
    try {
      const channel = await updater.checkChannel();
      if (!channel || channel.none) throw new Error('sem conexão com o servidor de atualizações');
      game = await updater.install(channel, (p) => e.sender.send('nc:progress', p), damaged);
      damaged = [];
      return { version: game.version };
    } finally {
      busy = false;
    }
  });
  guarded('nc:verify', async (e) => {
    const r = await updater.verify((p) => e.sender.send('nc:progress', p));
    damaged = r.bad;
    if (!r.ok) await updater.forget();
    game = updater.activeGame();
    return { ok: r.ok, bad: r.bad };
  });
  guarded('nc:ping', () =>
    Promise.all(
      SERVERS.map(async (s) => {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 8000);
        try {
          // o primeiro pedido abre a conexão; o tempo que vale é o do segundo, como o ping da partida
          const r = await net.fetch(s.health, { signal: ctl.signal, cache: 'no-store' });
          const body = r.ok ? await r.json() : null;
          const t0 = Date.now();
          await (await net.fetch(s.health, { signal: ctl.signal, cache: 'no-store' })).arrayBuffer();
          return { name: s.name, ok: !!body?.ok, ms: Date.now() - t0, version: body?.version ?? null };
        } catch {
          return { name: s.name, ok: false, ms: null };
        } finally {
          clearTimeout(timer);
        }
      }),
    ),
  );
  guarded('nc:play', (e, opts) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    game = updater.activeGame();
    if (opts?.fullscreen && w && !w.isFullScreen()) w.setFullScreen(true);
    void e.sender.loadURL(pendingInvite ?? `${SITE}/`);
    pendingInvite = null;
  });
  guarded('nc:open', (_e, what) => {
    if (LINKS[what]) void shell.openExternal(LINKS[what]);
  });
  // o jogo pode pedir para voltar ao launcher (nunca o contrário)
  ipcMain.handle('nc:launcher', (e) => {
    if (new URL(e.senderFrame.url).host !== SITE_HOST) return;
    void e.sender.loadURL(LAUNCHER);
  });
}

/** Convite recebido antes de apertar Jogar: o Jogar abre direto na sala. */
let pendingInvite = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // convite aberto com o jogo já aberto: leva a janela para a sala
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    openInvite(deepLinkUrl(argv));
  });
  // macOS entrega o link por evento
  app.on('open-url', (e, link) => {
    e.preventDefault();
    openInvite(deepLinkUrl([link]));
  });

  if (process.defaultApp) {
    app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1] ?? '.')]);
  } else {
    app.setAsDefaultProtocolClient(SCHEME);
  }

  setupIpc();

  // sem menu (nem Alt): os atalhos são os do jogo
  Menu.setApplicationMenu(null);

  void app.whenReady().then(() => {
    const ses = setupSession();
    pendingInvite = deepLinkUrl(process.argv);
    createWindow(ses);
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

