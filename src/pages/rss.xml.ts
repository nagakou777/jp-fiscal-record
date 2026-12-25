// 年表の新しい出来事を RSS で配信する（参考：OWID）。追加の部品は使わず、ここで XML を組み立てる。
// 載せるのは、日付が日まで分かっていて、ビルドした日までの出来事（新しい順に30件）。件数を変えたいときは LIMIT。
import { load } from '../lib/data.mjs';

const LIMIT = 30;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }: { site: URL }) {
  const base = new URL(import.meta.env.BASE_URL, site).href.replace(/\/$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const items = load().cases
    .flatMap((c) => c.timeline.map((t, i) => ({ ...t, c, i })))
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, LIMIT);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>税金と支出の記録（年表の新しい出来事）</title>
<link>${base}/timeline/</link>
<description>日本の税と支出の事例の年表から、日付の新しい出来事を順に。出典は各事例のページにあります。</description>
<language>ja</language>
${items.map((e) => {
  const url = `${base}/${e.c.side}/cases/${e.c.id}/`;
  return `<item>
<title>${esc(`${e.c.hook?.label ?? e.c.title}：${e.event}`)}</title>
<link>${url}</link>
<guid isPermaLink="false">${esc(`${e.c.id}-${e.date}-${e.i}`)}</guid>
<pubDate>${new Date(`${e.date}T00:00:00+09:00`).toUTCString()}</pubDate>
<description>${esc(`${e.date.replace(/-/g, '/')} ${e.event}（${e.c.title}）`)}</description>
</item>`;
}).join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
