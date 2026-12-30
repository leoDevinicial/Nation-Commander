'use strict';
/** Lembra tamanho, posição e tela cheia da janela entre uma abertura e outra (`janela.json` na pasta do usuário). */
const fs = require('node:fs');
const path = require('node:path');
const { app, screen } = require('electron');

const file = () => path.join(app.getPath('userData'), 'janela.json');

function load() {
  try {
    const s = JSON.parse(fs.readFileSync(file(), 'utf8'));
    const area = screen.getDisplayMatching(s.bounds).workArea;
    const visible =
      s.bounds.x < area.x + area.width - 100 && s.bounds.y < area.y + area.height - 100 && s.bounds.x + s.bounds.width > area.x + 100;
    return visible ? s : { maximized: true };
  } catch {
    return { maximized: true };
  }
}

function track(win) {
  const save = () => {
    if (win.isDestroyed()) return;
    const state = { bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
    try {
      fs.writeFileSync(file(), JSON.stringify(state));
    } catch {
      /* sem gravar, abre maximizada na próxima */
    }
  };
  win.on('close', save);
}

module.exports = { load, track };
