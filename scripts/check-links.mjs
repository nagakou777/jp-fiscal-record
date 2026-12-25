// ビルドした dist/ の中のサイト内リンク（/jp-fiscal-record/…）が、実在するページ・ファイルを指しているかを確かめる。
// 外部リンクは見ない（公開の前に別に確かめる）。使い方：npm run build && node scripts/check-links.mjs
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const BASE = '/jp-fiscal-record';
const files = [];
const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p); } };
walk(DIST);

const exists = (href) => {
  const clean = decodeURIComponent(href.split('#')[0].split('?')[0]).slice(BASE.length) || '/';
  const p = path.join(DIST, clean);
  return fs.existsSync(clean.endsWith('/') ? path.join(p, 'index.html') : p);
};
const broken = [];
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const h = m[1];
    if (h.startsWith(BASE) && !exists(h)) broken.push(`${path.relative(DIST, f)} → ${h}`);
    if (h.startsWith('/') && !h.startsWith(BASE) && !h.startsWith('//')) broken.push(`${path.relative(DIST, f)} → ${h}（base が付いていない）`);
  }
}
if (broken.length) { console.error(`切れたサイト内リンク ${broken.length} 件：\n- ${broken.join('\n- ')}`); process.exit(1); }
console.log(`サイト内リンクの切れなし（${files.length}ページ）`);
