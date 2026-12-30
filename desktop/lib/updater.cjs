'use strict';
/**
 * Atualização do jogo pelo R2 (ver docs/VERSAO_DESKTOP.md, "Atualização").
 *
 * No bucket: `channels/stable.json` (versão nova, manifesto, notícias), `versions/<v>/manifest.json` (cada arquivo com
 * caminho, tamanho e sha256) e `files/<sha256>` (o conteúdo, guardado pelo hash: um arquivo que não mudou entre versões
 * não é baixado de novo). No disco do jogador: o jogo que veio no pacote (`resources/game`, com `.manifest.json`) e as
 * versões baixadas em `<userData>/versions/<v>`. Uma versão só vale depois de todos os arquivos conferidos; até lá a
 * anterior segue em uso.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { app, net } = require('electron');

const UPDATE_BASE = (process.env.NC_UPDATE_URL || 'https://pub-2ea16d9e24424080bc50ff192e7ce27c.r2.dev').replace(/\/+$/, '');
const CHANNEL = process.env.NC_UPDATE_CHANNEL || 'stable';
const MANIFEST = '.manifest.json';
const PARALLEL = 6;

const bundledRoot = () => (app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, '..', 'game'));
const versionsDir = () => path.join(app.getPath('userData'), 'versions');
const statePath = () => path.join(app.getPath('userData'), 'versao.json');

/** 3.10.3 > 3.9.12: compara número a número. */
function cmpVersion(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Versão que o jogo usa agora: a baixada mais nova que estiver completa, ou a do pacote. */
function activeGame() {
  const bundled = readJson(path.join(bundledRoot(), MANIFEST));
  const bundledInfo = { version: bundled?.version ?? '0.0.0', root: bundledRoot(), manifest: bundled, source: 'pacote' };
  const state = readJson(statePath());
  if (state?.current) {
    const root = path.join(versionsDir(), state.current);
    const m = readJson(path.join(root, MANIFEST));
    if (m && m.version === state.current && cmpVersion(m.version, bundledInfo.version) >= 0) {
      return { version: m.version, root, manifest: m, source: 'baixada' };
    }
  }
  return bundledInfo;
}

const NOT_FOUND = Symbol('404');

async function fetchJson(url, timeoutMs = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await net.fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (r.status === 404) return NOT_FOUND;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** O que o canal oferece: versão, notícias e se a casca é nova o bastante. Null sem internet; `{ none: true }` sem canal. */
async function checkChannel() {
  try {
    const ch = await fetchJson(`${UPDATE_BASE}/channels/${CHANNEL}.json?t=${Date.now()}`);
    if (ch === NOT_FOUND) return { none: true };
    if (!ch || typeof ch.version !== 'string' || typeof ch.manifest !== 'string') return null;
    return ch;
  } catch {
    return null;
  }
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (d) => h.update(d))
      .on('error', reject)
      .on('end', () => resolve(h.digest('hex')));
  });
}

async function downloadTo(hash, size, dest, onBytes) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await net.fetch(`${UPDATE_BASE}/files/${hash}`, { cache: 'no-store' });
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
      const h = crypto.createHash('sha256');
      const out = fs.createWriteStream(dest);
      let got = 0;
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        h.update(value);
        got += value.length;
        onBytes(value.length);
        if (!out.write(value)) await new Promise((res) => out.once('drain', res));
      }
      await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
      if (got !== size || h.digest('hex') !== hash) throw new Error('arquivo diferente do manifesto');
      return;
    } catch (e) {
      await fsp.rm(dest, { force: true });
      if (attempt >= 3) throw new Error(`falha ao baixar ${hash.slice(0, 12)}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 800 * attempt));
    }
  }
}

/**
 * Instala a versão do canal. Arquivos que a versão em uso já tem (mesmo hash) são copiados do disco; o resto vem do
 * bucket e é conferido pelo sha256. `onProgress({ phase, done, total })` em bytes.
 */
async function install(channel, onProgress, damaged = []) {
  const manifest = await fetchJson(`${UPDATE_BASE}/${channel.manifest}`, 20000);
  if (manifest === NOT_FOUND) throw new Error('manifesto não encontrado');
  // o canal diz o hash da lista de arquivos: um manifesto trocado no caminho não passa
  const listHash = crypto.createHash('sha256').update(JSON.stringify(manifest.files)).digest('hex');
  if (listHash !== channel.filesSha256) throw new Error('manifesto não confere com o canal');
  if (manifest.version !== channel.version || !Array.isArray(manifest.files)) throw new Error('manifesto inválido');

  const current = activeGame();
  const broken = new Set(damaged);
  const have = new Map(
    (current.manifest?.files ?? []).filter((f) => !broken.has(f.p)).map((f) => [f.h, path.join(current.root, f.p)]),
  );
  const target = path.join(versionsDir(), manifest.version);
  const partial = `${target}.parcial`;
  await fsp.rm(partial, { recursive: true, force: true });
  await fsp.mkdir(partial, { recursive: true });

  const toDownload = manifest.files.filter((f) => !have.has(f.h));
  const total = toDownload.reduce((s, f) => s + f.s, 0);
  let done = 0;
  onProgress({ phase: 'baixando', done, total, files: toDownload.length });

  const queue = [...manifest.files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const dest = path.join(partial, f.p);
      if (!dest.startsWith(partial + path.sep)) throw new Error('caminho inválido no manifesto');
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      const local = have.get(f.h);
      if (local) {
        await fsp.copyFile(local, dest);
      } else {
        await downloadTo(f.h, f.s, dest, (n) => {
          done += n;
          onProgress({ phase: 'baixando', done, total, files: toDownload.length });
        });
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));

  await fsp.writeFile(path.join(partial, MANIFEST), JSON.stringify(manifest));
  await fsp.rm(target, { recursive: true, force: true });
  await fsp.rename(partial, target);
  await fsp.writeFile(statePath(), JSON.stringify({ current: manifest.version, at: new Date().toISOString() }));
  onProgress({ phase: 'pronto', done: total, total });
  await pruneVersions(manifest.version, current.source === 'baixada' ? current.version : null);
  return activeGame();
}

/** Fica só a versão nova e a anterior (para voltar se precisar). */
async function pruneVersions(keep, previous) {
  let names = [];
  try {
    names = await fsp.readdir(versionsDir());
  } catch {
    return;
  }
  await Promise.all(
    names
      .filter((n) => n !== keep && n !== previous)
      .map((n) => fsp.rm(path.join(versionsDir(), n), { recursive: true, force: true })),
  );
}

/** Confere cada arquivo da versão em uso pelo hash. Devolve os que não batem. */
async function verify(onProgress) {
  const g = activeGame();
  if (!g.manifest) return { ok: false, bad: ['manifesto'], game: g };
  const bad = [];
  let done = 0;
  const total = g.manifest.files.length;
  for (const f of g.manifest.files) {
    const file = path.join(g.root, f.p);
    const ok = fs.existsSync(file) && fs.statSync(file).size === f.s && (await sha256File(file)) === f.h;
    if (!ok) bad.push(f.p);
    onProgress({ phase: 'conferindo', done: ++done, total });
  }
  return { ok: bad.length === 0, bad, game: g };
}

/** Faz a versão em uso voltar a ser baixada inteira na próxima atualização (depois de arquivos estragados). */
async function forget() {
  await fsp.rm(statePath(), { force: true });
}

module.exports = { UPDATE_BASE, CHANNEL, activeGame, checkChannel, install, verify, forget, cmpVersion, sha256File, MANIFEST };
