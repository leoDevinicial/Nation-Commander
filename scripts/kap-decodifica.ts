/**
 * Decodificador de pilha do Kaiser Analysis Panel (24/12): transforma a posição do código publicado
 * ("GameScreen-DhQUwyEe.js:675:44074") no arquivo e na linha de verdade.
 *
 *   npx tsx scripts/kap-decodifica.ts "<trecho do erro>" --versao 2.7.2 [--commit <hash>]
 *
 * Acha o commit em que a versão estava no ar, monta o site dela numa pasta temporária com os mapas de código e procura a
 * posição. Os mapas ficam só nesta máquina: publicar o site com eles entregaria o código comentado a todos.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { originalPositionFor, sourceContentFor, TraceMap } from '@jridgewell/trace-mapping';

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const text = args[0] ?? '';
const version = opt('--versao');
const places = [...text.matchAll(/([\w.-]+)-([\w-]{8})\.js:(\d+):(\d+)/g)].map((m) => ({ base: m[1]!, hash: m[2]!, line: Number(m[3]), col: Number(m[4]) }));
if (!places.length || (!version && !opt('--commit'))) {
  console.error('Uso: npx tsx scripts/kap-decodifica.ts "GameScreen-DhQUwyEe.js:675:44074" --versao 2.7.2');
  process.exit(1);
}
const root = resolve(import.meta.dirname, '..');
const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** Último commit publicado com a versão; sem a branch publicada por perto, procura em todas. */
function commitOf(v: string): string | null {
  for (const ref of ['origin/claude/serene-bell-7cjnhp', '--all']) {
    try {
      // quem trocou para a versão e quem trocou dela para a seguinte: vale o último commit antes da troca
      const list = git('log', '--format=%H', ref, '--', 'shared/version.ts').split('\n').filter(Boolean);
      const i = list.findIndex((c) => git('show', `${c}:shared/version.ts`).includes(`'${v}'`));
      if (i < 0) continue;
      if (ref === '--all') return list[i]!;
      const next = list[i - 1];
      return next ? git('rev-parse', `${next}^`) : git('rev-parse', ref);
    } catch {
      // a branch não está neste clone
    }
  }
  return null;
}

const commit = opt('--commit') ?? commitOf(version!);
if (!commit) {
  console.error(`Não achei a versão ${version} no histórico deste clone (rode "git fetch origin claude/serene-bell-7cjnhp").`);
  process.exit(1);
}
const SITE = 'https://nationcommander.vercel.app/assets/';
interface Place {
  line: number;
  col: number;
}
/**
 * O site publicado sai com outro nome de arquivo (as variáveis da Vercel entram no código) e as posições andam um pouco.
 * Enquanto a versão estiver no ar, o trecho em volta da posição é lido do site e procurado no arquivo montado aqui.
 */
async function anchor(name: string, p: Place, local: string): Promise<Place> {
  try {
    const res = await fetch(SITE + name);
    const code = res.ok && /javascript/.test(res.headers.get('content-type') ?? '') ? (await res.text()).split('\n')[p.line - 1] : undefined;
    for (const n of code ? [120, 60, 30, 16] : []) {
      const from = Math.max(0, p.col - 1 - n);
      const piece = code!.slice(from, p.col - 1 + n);
      const i = piece.length >= 16 ? local.indexOf(piece) : -1;
      if (i < 0 || local.indexOf(piece, i + 1) >= 0) continue;
      const before = local.slice(0, i + (p.col - 1 - from));
      console.log('  (posição conferida com o código publicado)');
      return { line: before.split('\n').length, col: before.length - before.lastIndexOf('\n') };
    }
  } catch {
    // sem rede: vale a posição como veio
  }
  console.log('  (aproximado: esta versão não está mais no ar para conferir; as variáveis da Vercel mudam as posições)');
  return p;
}

const dir = mkdtempSync(join(tmpdir(), 'kap-'));
const tree = join(dir, 'site');
try {
  git('worktree', 'add', '--detach', tree, commit);
  symlinkSync(join(root, 'node_modules'), join(tree, 'node_modules'), 'dir');
  console.log(`Montando a versão ${version ?? ''} (${commit.slice(0, 7)})…`);
  execFileSync('npx', ['vite', 'build', '--sourcemap', '--logLevel', 'error'], { cwd: tree, stdio: ['ignore', 'ignore', 'inherit'] });
  const assets = join(tree, 'dist/assets');
  const files = readdirSync(assets);
  for (const p of places) {
    const exact = `${p.base}-${p.hash}.js`;
    const file = files.includes(exact) ? exact : files.find((f) => f.startsWith(`${p.base}-`) && f.endsWith('.js') && f.length === exact.length);
    console.log(`\n${exact}:${p.line}:${p.col}`);
    if (!file || !existsSync(join(assets, `${file}.map`))) {
      console.log('  arquivo não encontrado nesta versão');
      continue;
    }
    const map = new TraceMap(readFileSync(join(assets, `${file}.map`), 'utf8'));
    const pos = file === exact ? p : await anchor(exact, p, readFileSync(join(assets, file), 'utf8'));
    const at = originalPositionFor(map, { line: pos.line, column: pos.col - 1 });
    if (!at.source || at.line === null) {
      console.log('  posição sem correspondência');
      continue;
    }
    console.log(`  ${at.source.replace(/^(\.\.\/)+/, '').replace(root.slice(1) + '/', '')}:${at.line}${at.name ? ` (${at.name})` : ''}`);
    const lines = (sourceContentFor(map, at.source) ?? '').split('\n');
    for (let l = Math.max(1, at.line - 3); l <= Math.min(lines.length, at.line + 3); l++) console.log(`  ${l === at.line ? '>' : ' '} ${String(l).padStart(5)} ${lines[l - 1]!.slice(0, 160)}`);
  }
} finally {
  try {
    git('worktree', 'remove', '--force', tree);
  } catch {
    // já não existe
  }
  rmSync(dir, { recursive: true, force: true });
}
