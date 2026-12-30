// Gera <pasta>/.manifest.json: cada arquivo do jogo com caminho, tamanho e sha256. Uso: node desktop/manifesto.mjs <pasta> <versão>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [root, version] = process.argv.slice(2);
if (!root || !version) {
  console.error('uso: node manifesto.mjs <pasta do jogo> <versão>');
  process.exit(1);
}
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.name !== '.manifest.json') {
      const data = fs.readFileSync(full);
      files.push({ p: path.relative(root, full).split(path.sep).join('/'), s: data.length, h: crypto.createHash('sha256').update(data).digest('hex') });
    }
  }
};
walk(root);
files.sort((a, b) => (a.p < b.p ? -1 : 1));
fs.writeFileSync(path.join(root, '.manifest.json'), JSON.stringify({ version, files }));
const total = files.reduce((s, f) => s + f.s, 0);
console.log(`manifesto ${version}: ${files.length} arquivos, ${(total / 1e6).toFixed(1)} MB`);
