// 出典元のサイトの「リンクの決まり」をビルド後の HTML に当てる。
// 「リンクはトップページに」と決めているサイトへの個別ページのリンクは、トップページへのリンクに替え、
// 個別ページの URL は文字だけで添える（読者が資料を探せるように）。
// サイトを足す・外すときは TOP_ONLY を直す。ビルドのあと（npm run build）に動く。
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// ホスト名 → トップページの URL と、名前（リンクの文字に使う）
export const TOP_ONLY = {
  'www.kyoukaikenpo.or.jp': { top: 'https://www.kyoukaikenpo.or.jp/', name: '全国健康保険協会ホームページ' },
};

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// <a href="https://www.kyoukaikenpo.or.jp/..."> … </a> を、トップページへのリンク＋個別ページの URL（文字）に替える
export function applyLinkRules(html) {
  return html.replace(/<a([^>]*?)href="(https?:\/\/([^/"]+)(\/[^"]*)?)"([^>]*)>([\s\S]*?)<\/a>/g, (m, pre, url, host, path, post, inner) => {
    const rule = TOP_ONLY[host];
    if (!rule || url === rule.top || !path || path === '/') return m;
    return `${inner}（<a${pre}href="${rule.top}"${post}>${rule.name}</a>のページ：<span class="url-text">${esc(url.replace(/&amp;/g, '&'))}</span>）`;
  });
}

function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.html')) {
      const s = readFileSync(p, 'utf8');
      const t = applyLinkRules(s);
      if (t !== s) writeFileSync(p, t);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  walk(process.argv[2] ?? 'dist');
  console.log('リンクの決まりを当てた（トップページだけのサイト：' + Object.keys(TOP_ONLY).join('、') + '）');
}
