// Notícias do launcher: as últimas versões do changelog do jogo, com as traduções dos dicionários.
// Uso (da raiz): npx tsx desktop/noticias.ts <saída.json>
import fs from 'node:fs';
import { CHANGELOG } from '../src/ui/changelog.ts';
import { EN } from '../src/i18n/en.ts';
import { ES } from '../src/i18n/es.ts';
import { FR } from '../src/i18n/fr.ts';

const tr = (pt: string) => ({ pt, en: EN[pt] ?? pt, es: ES[pt] ?? pt, fr: FR[pt] ?? pt });
const news = CHANGELOG.slice(0, 8).map((c) => ({
  version: c.version,
  date: c.date,
  title: c.title ? tr(c.title) : null,
  items: c.items.map(tr),
}));
fs.writeFileSync(process.argv[2] ?? 'news.json', JSON.stringify(news));
console.log(`notícias: ${news.length} versões`);
