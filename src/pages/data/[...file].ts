// 図・表の元データの CSV を、サイトから落とせるように書き出す（参考：Tax Foundation の「データをダウンロード」）。
// data/ の下の CSV を、同じ道のりで /data/... に置く（例：data/rates/rates.csv → /jp-fiscal-record/data/rates/rates.csv）。
// 行政事業レビュー（rs/）は量が多く、元のサイトから取れるので出さない。出す・出さないを変えたいときは DIRS。
// 先頭に BOM を付ける（Excel で開いたときに日本語が化けないように）。# で始まる行は出典・注の説明。
// source_id の列がある CSV には、出典の名前（source_name）と URL（source_url）の列を source_id のすぐ後ろに足して書き出す
// （参考：リニアのトンネルのデータページ。手元の data/ の CSV は変えない）。複数の出典は「 / 」でつなぐ。
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { load } from '../../lib/data.mjs';

const DATA = path.resolve('data');
const DIRS = ['rates', 'burden', 'flow', 'revenue', 'params'];

export function getStaticPaths() {
  return DIRS.flatMap((d) => fs.existsSync(path.join(DATA, d))
    ? fs.readdirSync(path.join(DATA, d)).filter((n) => n.endsWith('.csv')).map((n) => ({ params: { file: `${d}/${n}` } }))
    : []);
}

const q = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function withSources(text: string, datasets: Map<string, { name: string; url: string }>): string {
  const lines = text.split(/\r?\n/);
  const comments = lines.filter((l) => l.startsWith('#'));
  const rows: string[][] = parse(lines.filter((l) => !l.startsWith('#')).join('\n'), { skip_empty_lines: true, relax_column_count: true });
  const at = rows[0]?.indexOf('source_id') ?? -1;
  if (at < 0) return text;
  const out = rows.map((r, i) => {
    if (i === 0) return [...r.slice(0, at + 1), 'source_name', 'source_url', ...r.slice(at + 1)];
    const ids = (r[at] ?? '').split(';').map((x) => x.trim()).filter(Boolean);
    const ds = ids.map((id) => datasets.get(id));
    return [...r.slice(0, at + 1), ds.map((d) => d?.name ?? '').join(' / '), ds.map((d) => d?.url ?? '').join(' / '), ...r.slice(at + 1)];
  });
  return [...comments, '# source_name・source_url：source_id の出典の名前と URL（data/SOURCES.yaml から足した）', ...out.map((r) => r.map(q).join(','))].join('\n') + '\n';
}

export function GET({ params }: { params: { file: string } }) {
  const { datasets } = load();
  const body = '﻿' + withSources(fs.readFileSync(path.join(DATA, params.file), 'utf8'), datasets);
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
}
