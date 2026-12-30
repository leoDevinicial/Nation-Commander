'use strict';
/** Só o que a página precisa saber do app: que está no computador e em qual sistema. */
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('ncDesktop', {
  shell: 'electron',
  platform: process.platform,
});
