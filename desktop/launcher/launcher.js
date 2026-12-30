'use strict';
/* Launcher: notícias, conta, servidores, versão e o botão Jogar. Fala com o processo principal por `window.ncLauncher`. */
(() => {
  const L = window.ncLauncher;
  const $ = (id) => document.getElementById(id);

  // ---- idioma (o mesmo do jogo: `nc.lang.v1`) ----
  const STRINGS = {
    en: {
      'Sala de Situação': 'Situation Room', Site: 'Website', Novidades: 'News', 'Carregando…': 'Loading…',
      Comandante: 'Commander', Servidores: 'Servers', Versão: 'Version', Instalada: 'Installed', 'Mais recente': 'Latest',
      Jogar: 'Play', Atualizar: 'Update', 'Abrir em tela cheia': 'Start in fullscreen', 'Verificar arquivos': 'Verify files',
      'Sem conta conectada': 'Not signed in', 'Você entra no jogo, no menu inicial.': 'You sign in from the game’s main menu.',
      'Conectado': 'Signed in', 'Principal': 'Main', 'Reserva': 'Backup', 'fora do ar': 'offline', 'verificando…': 'checking…',
      'Atualizado.': 'Up to date.', 'Versão nova disponível.': 'New version available.',
      'Sem internet: dá para jogar contra a IA com a versão instalada.': 'No internet: you can play against the AI with the installed version.',
      'Baixando': 'Downloading', 'Conferindo': 'Verifying', 'Atualização concluída.': 'Update complete.',
      'A atualização falhou: {0}': 'Update failed: {0}', 'Todos os arquivos conferem.': 'All files check out.',
      '{0} arquivo(s) com problema. Clique em Atualizar para baixar de novo.': '{0} file(s) are damaged. Click Update to download them again.',
      'Esta versão do jogo precisa de um launcher mais novo. Baixe a nova versão pelo app do itch.io.': 'This game version needs a newer launcher. Get the new version from the itch.io app.',
      'A atualização é obrigatória para jogar online.': 'This update is required to play online.',
      'Atualizar para verificar': 'Re-download', 'Pacote instalado': 'installed package', 'Atualização baixada': 'downloaded update',
      'Recarregar': 'Reload',
    },
    es: {
      'Sala de Situação': 'Sala de Situación', Site: 'Sitio', Novidades: 'Novedades', 'Carregando…': 'Cargando…',
      Comandante: 'Comandante', Servidores: 'Servidores', Versão: 'Versión', Instalada: 'Instalada', 'Mais recente': 'Más reciente',
      Jogar: 'Jugar', Atualizar: 'Actualizar', 'Abrir em tela cheia': 'Abrir en pantalla completa', 'Verificar arquivos': 'Verificar archivos',
      'Sem conta conectada': 'Sin cuenta conectada', 'Você entra no jogo, no menu inicial.': 'Inicias sesión en el menú principal del juego.',
      'Conectado': 'Conectado', 'Principal': 'Principal', 'Reserva': 'Reserva', 'fora do ar': 'fuera de línea', 'verificando…': 'verificando…',
      'Atualizado.': 'Actualizado.', 'Versão nova disponível.': 'Nueva versión disponible.',
      'Sem internet: dá para jogar contra a IA com a versão instalada.': 'Sin internet: puedes jugar contra la IA con la versión instalada.',
      'Baixando': 'Descargando', 'Conferindo': 'Verificando', 'Atualização concluída.': 'Actualización completada.',
      'A atualização falhou: {0}': 'La actualización falló: {0}', 'Todos os arquivos conferem.': 'Todos los archivos están bien.',
      '{0} arquivo(s) com problema. Clique em Atualizar para baixar de novo.': '{0} archivo(s) dañados. Haz clic en Actualizar para descargarlos de nuevo.',
      'Esta versão do jogo precisa de um launcher mais novo. Baixe a nova versão pelo app do itch.io.': 'Esta versión del juego necesita un launcher más nuevo. Descárgalo desde la app de itch.io.',
      'A atualização é obrigatória para jogar online.': 'La actualización es obligatoria para jugar en línea.',
      'Atualizar para verificar': 'Volver a descargar', 'Pacote instalado': 'paquete instalado', 'Atualização baixada': 'actualización descargada',
      'Recarregar': 'Recargar',
    },
    fr: {
      'Sala de Situação': 'Salle de situation', Site: 'Site', Novidades: 'Nouveautés', 'Carregando…': 'Chargement…',
      Comandante: 'Commandant', Servidores: 'Serveurs', Versão: 'Version', Instalada: 'Installée', 'Mais recente': 'Dernière',
      Jogar: 'Jouer', Atualizar: 'Mettre à jour', 'Abrir em tela cheia': 'Ouvrir en plein écran', 'Verificar arquivos': 'Vérifier les fichiers',
      'Sem conta conectada': 'Aucun compte connecté', 'Você entra no jogo, no menu inicial.': 'Connectez-vous depuis le menu principal du jeu.',
      'Conectado': 'Connecté', 'Principal': 'Principal', 'Reserva': 'Secours', 'fora do ar': 'hors ligne', 'verificando…': 'vérification…',
      'Atualizado.': 'À jour.', 'Versão nova disponível.': 'Nouvelle version disponible.',
      'Sem internet: dá para jogar contra a IA com a versão instalada.': 'Pas d’internet : vous pouvez jouer contre l’IA avec la version installée.',
      'Baixando': 'Téléchargement', 'Conferindo': 'Vérification', 'Atualização concluída.': 'Mise à jour terminée.',
      'A atualização falhou: {0}': 'La mise à jour a échoué : {0}', 'Todos os arquivos conferem.': 'Tous les fichiers sont intacts.',
      '{0} arquivo(s) com problema. Clique em Atualizar para baixar de novo.': '{0} fichier(s) endommagé(s). Cliquez sur Mettre à jour pour les retélécharger.',
      'Esta versão do jogo precisa de um launcher mais novo. Baixe a nova versão pelo app do itch.io.': 'Cette version du jeu demande un launcher plus récent. Téléchargez-le depuis l’app itch.io.',
      'A atualização é obrigatória para jogar online.': 'Cette mise à jour est obligatoire pour jouer en ligne.',
      'Atualizar para verificar': 'Retélécharger', 'Pacote instalado': 'paquet installé', 'Atualização baixada': 'mise à jour téléchargée',
      'Recarregar': 'Recharger',
    },
  };
  const LANG_KEY = 'nc.lang.v1';
  let lang = 'pt';
  try {
    const saved = JSON.parse(localStorage.getItem(LANG_KEY) || '{}');
    if (STRINGS[saved.lang] || saved.lang === 'pt') lang = saved.lang;
    else lang = (navigator.language || 'pt').slice(0, 2) in STRINGS ? navigator.language.slice(0, 2) : 'pt';
  } catch {}
  const t = (pt, ...args) => {
    let s = (STRINGS[lang] && STRINGS[lang][pt]) || pt;
    args.forEach((a, i) => (s = s.replace(`{${i}}`, String(a))));
    return s;
  };
  const applyLang = () => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
    document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)));
    $('lang').value = lang;
  };
  $('lang').addEventListener('change', (e) => {
    lang = e.target.value;
    try {
      const saved = JSON.parse(localStorage.getItem(LANG_KEY) || '{}');
      localStorage.setItem(LANG_KEY, JSON.stringify({ ...saved, lang, chosen: true }));
    } catch {}
    applyLang();
    renderNews();
    renderState();
    renderServers();
    renderAccount();
  });

  // ---- conta: a sessão do Supabase que o jogo guardou (mesma origem) ----
  function renderAccount() {
    let user = null;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!/^sb-.*-auth-token$/.test(k)) continue;
      try {
        user = JSON.parse(localStorage.getItem(k)).user;
      } catch {}
    }
    const name = user && (user.user_metadata?.display_name || user.user_metadata?.username);
    $('account-name').textContent = name || t('Sem conta conectada');
    $('account-note').textContent = name ? t('Conectado') : t('Você entra no jogo, no menu inicial.');
    $('avatar').textContent = name ? name[0].toUpperCase() : '?';
  }

  // ---- notícias ----
  let news = [];
  const pick = (v) => (v && (v[lang] || v.pt)) || '';
  function renderNews() {
    const box = $('news');
    box.textContent = '';
    for (const n of news) {
      const e = document.createElement('article');
      e.className = 'entry';
      const head = document.createElement('div');
      head.className = 'entry-head';
      const v = document.createElement('span');
      v.className = 'entry-version';
      v.textContent = `v${n.version}`;
      const d = document.createElement('span');
      d.className = 'entry-date';
      d.textContent = n.date;
      head.append(v, d);
      e.append(head);
      if (n.title) {
        const h = document.createElement('div');
        h.className = 'entry-title';
        h.textContent = pick(n.title);
        e.append(h);
      }
      const ul = document.createElement('ul');
      for (const it of n.items) {
        const li = document.createElement('li');
        li.textContent = pick(it);
        ul.append(li);
      }
      e.append(ul);
      box.append(e);
    }
  }

  // ---- servidores ----
  let servers = null;
  function renderServers() {
    const ul = $('servers');
    ul.textContent = '';
    const list = servers || [{ name: 'Principal' }, { name: 'Reserva' }];
    for (const s of list) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'dot' + (s.ok == null ? '' : !s.ok ? ' off' : s.ms > 250 ? ' slow' : ' ok');
      const name = document.createElement('span');
      name.textContent = t(s.name);
      const ping = document.createElement('span');
      ping.className = 'ping';
      ping.textContent = s.ok == null ? t('verificando…') : s.ok ? `${s.ms} ms` : t('fora do ar');
      li.append(dot, name, ping);
      ul.append(li);
    }
  }
  async function ping() {
    servers = null;
    renderServers();
    servers = await L.ping();
    renderServers();
  }
  $('reping').addEventListener('click', ping);

  // ---- versão e atualização ----
  const state = { info: null, channel: undefined, busy: false, note: null, noteKind: '', needsUpdate: false, blocked: false };
  function renderState() {
    const { info, channel } = state;
    $('v-installed').textContent = info ? info.version : '—';
    $('v-latest').textContent = channel ? channel.version : channel === null ? '—' : '…';
    const note = $('update-note');
    note.textContent = state.note ? t(...state.note) : '';
    note.className = 'update-note ' + state.noteKind;
    const play = $('play');
    play.disabled = state.busy || !info || state.blocked;
    $('play-label').textContent = state.needsUpdate ? t('Atualizar') : t('Jogar');
    $('verify').disabled = state.busy;
    $('footer-left').textContent = info ? `${info.source === 'pacote' ? t('Pacote instalado') : t('Atualização baixada')} · launcher ${info.shell} · ${info.platform}` : '';
  }
  /** Guarda o texto em português e os valores: a troca de idioma traduz de novo. */
  function setNote(note, kind = '') {
    state.note = note;
    state.noteKind = kind;
    renderState();
  }

  async function refresh() {
    state.info = await L.info();
    state.channel = undefined;
    renderState();
    const found = await L.check();
    // nada publicado ainda: a versão instalada é a mais recente
    const channel = found && found.none ? { version: state.info.version } : found;
    state.channel = channel;
    state.blocked = false;
    state.needsUpdate = false;
    if (!channel) {
      setNote(['Sem internet: dá para jogar contra a IA com a versão instalada.'], 'warn');
    } else if (channel.minShell && L.cmp(state.info.shell, channel.minShell) < 0) {
      state.blocked = L.cmp(state.info.version, channel.version) < 0 && channel.required;
      setNote(['Esta versão do jogo precisa de um launcher mais novo. Baixe a nova versão pelo app do itch.io.'], 'bad');
    } else if (L.cmp(channel.version, state.info.version) > 0) {
      state.needsUpdate = true;
      setNote([channel.required ? 'A atualização é obrigatória para jogar online.' : 'Versão nova disponível.'], 'warn');
    } else {
      setNote(['Atualizado.'], 'good');
    }
    if (channel && Array.isArray(channel.news) && channel.news.length) {
      news = channel.news;
      renderNews();
    }
  }

  const mb = (b) => (b / 1e6).toFixed(1);
  L.onProgress((p) => {
    $('progress').hidden = false;
    const frac = p.total ? p.done / p.total : 1;
    $('progress-fill').style.width = `${Math.round(frac * 100)}%`;
    $('progress-text').textContent =
      p.phase === 'conferindo'
        ? `${t('Conferindo')} ${p.done}/${p.total}`
        : `${t('Baixando')} ${mb(p.done)} / ${mb(p.total)} MB`;
  });

  async function runUpdate() {
    state.busy = true;
    renderState();
    try {
      await L.update();
      $('progress').hidden = true;
      await refresh();
      setNote(['Atualização concluída.'], 'good');
    } catch (e) {
      const why = String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
      setNote(['A atualização falhou: {0}', why], 'bad');
    } finally {
      state.busy = false;
      renderState();
    }
  }

  $('play').addEventListener('click', async () => {
    if (state.needsUpdate) return runUpdate();
    localStorage.setItem('nc.launcher.full', $('opt-full').checked ? '1' : '0');
    await L.play({ fullscreen: $('opt-full').checked });
  });

  $('verify').addEventListener('click', async () => {
    state.busy = true;
    renderState();
    try {
      const r = await L.verify();
      $('progress').hidden = true;
      if (r.ok) setNote(['Todos os arquivos conferem.'], 'good');
      else {
        state.needsUpdate = !!state.channel;
        setNote(['{0} arquivo(s) com problema. Clique em Atualizar para baixar de novo.', r.bad.length], 'bad');
      }
    } finally {
      state.busy = false;
      renderState();
    }
  });

  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => L.open(b.dataset.open)));
  $('opt-full').checked = localStorage.getItem('nc.launcher.full') === '1';
  window.addEventListener('focus', renderAccount);

  // ---- início ----
  applyLang();
  renderAccount();
  renderServers();
  void (async () => {
    news = (await L.news()) || [];
    renderNews();
    await refresh();
  })();
  void ping();
  $('footer-right').textContent = '© Nations Commander';
})();
