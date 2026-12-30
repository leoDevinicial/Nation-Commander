'use strict';
/**
 * Serve o build do jogo do disco como se fosse o site (`https://nationcommander.vercel.app`).
 *
 * O app intercepta as requisições https desse endereço e responde com os arquivos locais. Para o servidor de jogo, o
 * Supabase e os convites a página tem a mesma origem do site, então nada muda no servidor (`ALLOWED_ORIGINS`) nem no
 * código do jogo. `/api/*` (funções da Vercel, como o `/api/geo` do idioma) segue para a internet.
 */
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

/** Caminho do arquivo pedido dentro de `root`, ou null se sair dela. */
function resolveInside(root, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const file = path.resolve(root, '.' + path.posix.normalize('/' + rel));
  return file === root || file.startsWith(root + path.sep) ? file : null;
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Resposta para `pathname`: o arquivo, a versão em Opus de uma trilha em WAV (o app leva a música comprimida) ou,
 * para rotas da página (`/sala/CÓDIGO`, `/painel`), o `index.html`.
 */
function localResponse(root, pathname, rangeHeader) {
  let file = resolveInside(root, pathname);
  if (!file) return new Response('Proibido', { status: 403 });
  if (!isFile(file) && file.endsWith('.wav') && isFile(file.slice(0, -4) + '.ogg')) file = file.slice(0, -4) + '.ogg';
  if (!isFile(file)) {
    if (path.extname(pathname)) return new Response('Não encontrado', { status: 404 });
    file = path.join(root, 'index.html');
  }
  const type = MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  const size = fs.statSync(file).size;
  const cache = file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': cache };
  // pedaços (o <video> do filme e a música pedem por faixa de bytes)
  const m = rangeHeader && /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    const body = Readable.toWeb(fs.createReadStream(file, { start, end }));
    return new Response(body, {
      status: 206,
      headers: { ...headers, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${size}` },
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { ...headers, 'content-length': String(size) } });
}

module.exports = { localResponse, resolveInside, MIME };
