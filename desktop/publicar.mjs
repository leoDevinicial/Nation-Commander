// Publica a versão montada em desktop/game no bucket R2 das atualizações. Ver docs/VERSAO_DESKTOP.md, "Atualização".
// Uso: CLOUDFLARE_API_TOKEN=... node desktop/publicar.mjs [--canal stable] [--obrigatoria] [--teste]
// Ordem segura: primeiro os arquivos (pelo hash; o que já está lá não sobe de novo), depois o manifesto da versão e por
// último o canal, que é o que os launchers leem. Um envio que cai no meio não muda nada para os jogadores.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ACCOUNT = process.env.CF_ACCOUNT_ID || '501695711f91bbe7d62378ca7322753d';
const BUCKET = process.env.CF_R2_BUCKET || 'nations-commander-updates';
const PUBLIC = (process.env.NC_UPDATE_URL || 'https://pub-2ea16d9e24424080bc50ff192e7ce27c.r2.dev').replace(/\/+$/, '');
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || 'proxy';
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const CHANNEL = opt('--canal', 'stable');
const DRY = args.includes('--teste');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'game');
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/r2/buckets/${BUCKET}/objects`;

const shellMin = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'package.json'), 'utf8')).ncMinShell ?? '1.0.0';
const versionTs = fs.readFileSync(path.join(ROOT, '..', '..', 'shared', 'version.ts'), 'utf8');
const protocol = Number(/PROTOCOL_VERSION = (\d+)/.exec(versionTs)?.[1]);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.manifest.json'), 'utf8'));
const news = JSON.parse(fs.readFileSync(path.join(ROOT, '.launcher-news.json'), 'utf8'));

async function put(key, body, type, cache) {
  if (DRY) return;
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${API}/${key}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': type, ...(cache ? { 'Cache-Control': cache } : {}) },
      body,
    });
    if (r.ok) return;
    const text = await r.text();
    if (attempt >= 4 || r.status === 401 || r.status === 403) throw new Error(`PUT ${key}: HTTP ${r.status} ${text.slice(0, 300)}`);
    await new Promise((res) => setTimeout(res, 1500 * attempt));
  }
}
const exists = async (key) => (await fetch(`${PUBLIC}/${key}`, { method: 'HEAD' })).ok;

// 1. o canal anterior diz se o protocolo mudou (aí a atualização é obrigatória para jogar online)
let previous = null;
try {
  const r = await fetch(`${PUBLIC}/channels/${CHANNEL}.json?t=${Date.now()}`);
  if (r.ok) previous = await r.json();
} catch {}
const required = args.includes('--obrigatoria') || (previous?.protocol != null && previous.protocol !== protocol);

// 2. arquivos que ainda não estão no bucket
const byHash = new Map();
for (const f of manifest.files) if (!byHash.has(f.h)) byHash.set(f.h, f);
const missing = [];
const list = [...byHash.values()];
for (let i = 0; i < list.length; i += 16) {
  const batch = list.slice(i, i + 16);
  const flags = await Promise.all(batch.map((f) => exists(`files/${f.h}`)));
  batch.forEach((f, j) => !flags[j] && missing.push(f));
}
const bytes = missing.reduce((s, f) => s + f.s, 0);
console.log(`versão ${manifest.version} (protocolo ${protocol}): ${list.length} arquivos, faltam ${missing.length} (${(bytes / 1e6).toFixed(1)} MB)`);

let sent = 0;
const queue = [...missing];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const data = fs.readFileSync(path.join(ROOT, f.p));
      if (crypto.createHash('sha256').update(data).digest('hex') !== f.h) throw new Error(`${f.p} mudou desde o manifesto`);
      await put(`files/${f.h}`, data, 'application/octet-stream', 'public, max-age=31536000, immutable');
      sent += f.s;
      process.stdout.write(`\r  enviado ${(sent / 1e6).toFixed(1)} / ${(bytes / 1e6).toFixed(1)} MB   `);
    }
  }),
);
if (missing.length) process.stdout.write('\n');

// 3. manifesto da versão e, por último, o canal
const manifestKey = `versions/${manifest.version}/manifest.json`;
await put(manifestKey, JSON.stringify(manifest), 'application/json', 'public, max-age=31536000, immutable');
const channel = {
  version: manifest.version,
  protocol,
  required,
  minShell: shellMin,
  manifest: manifestKey,
  filesSha256: crypto.createHash('sha256').update(JSON.stringify(manifest.files)).digest('hex'),
  date: new Date().toISOString(),
  news,
};
await put(`channels/${CHANNEL}.json`, JSON.stringify(channel), 'application/json', 'no-cache');
console.log(`${DRY ? '[teste] ' : ''}canal ${CHANNEL} → ${manifest.version}${required ? ' (obrigatória)' : ''}`);
