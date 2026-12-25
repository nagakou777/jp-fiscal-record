// ビルドのときにデータ（data/）を読む。最初に scripts/validate.mjs の検査を通し、エラーがあればビルドを止める。
// データの読み方を変えたいときはこのファイル。画面の部品はここの関数だけを使う。
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { parse as parseCsv } from 'csv-parse/sync';
import { validate } from '../../scripts/validate.mjs';
import { caseSchema } from '../../scripts/schema.mjs';

const DATA = path.resolve('data');
let cache = null;

const readYaml = (f) => YAML.parse(fs.readFileSync(path.join(DATA, f), 'utf8')) ?? [];
const readCsv = (f) => parseCsv(fs.readFileSync(path.join(DATA, f), 'utf8'), { columns: true, skip_empty_lines: true, trim: true, comment: '#' });

// YAML の折り返し（>-）で文の間に入った空白を消す（日本語の文では不要）。
// 改行は残す：事例の text（|-）の改行は段落の区切り（components/Paras.astro）
function tidy(v) {
  if (typeof v === 'string') return v.replace(/([。、」）])[ \t]+/g, '$1');
  if (Array.isArray(v)) return v.map(tidy);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]));
  return v;
}

export function load() {
  if (cache) return cache;
  const errors = validate(DATA);
  if (errors.length) throw new Error(`データの検査でエラー ${errors.length} 件：\n- ${errors.join('\n- ')}`);
  const cases = fs.readdirSync(path.join(DATA, 'cases')).filter((n) => n.endsWith('.yaml')).sort()
    .map((n) => tidy(caseSchema.parse(YAML.parse(fs.readFileSync(path.join(DATA, 'cases', n), 'utf8')))));
  cache = {
    cases,
    datasets: new Map(readYaml('SOURCES.yaml').map((d) => [d.id, d])),
    charts: new Map(readYaml('charts.yaml').map((c) => [c.id, c])),
    categories: new Map(readYaml('categories.yaml').map((c) => [c.id, c])),
    rates: readCsv('rates/rates.csv'),
    brackets: readCsv('rates/income_tax_brackets.csv'),
    burden: readCsv('burden/burden.csv'),
    flow: readCsv('flow/general_account.csv'),
    taxEst: readCsv('revenue/tax_estimate_vs_actual.csv'),
    bonds: readCsv('revenue/bond_issuance.csv'),
    taxItems: readCsv('revenue/tax_by_item.csv'),
    supp: readCsv('revenue/supplementary_budget.csv'),
    reserve: readCsv('revenue/reserve_funds.csv'),
    links: readYaml('links.yaml'),
    // 訂正・更新の記録（新しい順）
    changes: (fs.existsSync(path.join(DATA, 'changes.yaml')) ? readYaml('changes.yaml') : []).slice().sort((a, b) => b.date.localeCompare(a.date)),
    // 行政事業レビュー（scripts/import-rs.py が作る）。事例の rs_project_ids から引く
    rs: new Map((fs.existsSync(path.join(DATA, 'rs', 'projects.json'))
      ? JSON.parse(fs.readFileSync(path.join(DATA, 'rs', 'projects.json'), 'utf8')) : []).map((p) => [p.id, p])),
    rsAccounts: new Map((fs.existsSync(path.join(DATA, 'rs', 'accounts.json'))
      ? JSON.parse(fs.readFileSync(path.join(DATA, 'rs', 'accounts.json'), 'utf8')) : []).map((a) => [a.account, a])),
  };
  return cache;
}

// "1989-04-01" / "2004-10" / "1984" / "FY1981"（年度は4月始まり）→ 年の小数（グラフの横軸）
export function toYear(d) {
  const fy = /^FY(\d{4})$/.exec(d);
  if (fy) return Number(fy[1]) + 0.25;
  const [y, m = '1', day = '1'] = d.split('-');
  return Number(y) + (Number(m) - 1) / 12 + (Number(day) - 1) / 365;
}

// 画面に出す日付。"FY2026" → "2026年度"、"2025-12-31" → "2025年12月31日"
export function fmtDate(d) {
  if (!d) return '';
  const fy = /^FY(\d{4})$/.exec(d);
  if (fy) return `${fy[1]}年度`;
  const [y, m, day] = d.split('-');
  return `${y}年${m ? `${Number(m)}月` : ''}${day ? `${Number(day)}日` : ''}`;
}

// 並べ替え用のキー（年度は4月に置く）
// AI が全事例の数字を出典の本文と照らした日（2026-12-24 は、引いている国会の発言の要約の全部を会議録の本文と照合）。照らし直したらここを変える
export const AI_AUDIT_DATE = '2026-12-24';

export const sortKey = (d) => toYear(d);
// 確認状況の言葉（事例のページ・一覧・控除のページで使う）。「確認済み」とだけ書くと人が確かめたように読めるので、誰が確かめたかを必ず書く
export function checkLabel(c) {
  if (c.reviewed_by_human) return { ok: true, text: '人が確認済み', partial: c.open_points.length > 0 };
  return c.verification === '確認済み'
    ? { ok: true, text: 'AI が出典と照合・人は未確認', partial: c.open_points.length > 0 }
    : { ok: false, text: '要検証', partial: false };
}
// 今日（日本時間）の並べ替え用のキー。年表の「予定」の区切りと、最近の出来事に使う
export const todayKey = () => sortKey(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));

// 出典一覧の id から表示用の出典を引く（グラフ・表の下に出す）
export function chartSources(chartId) {
  const { charts, datasets } = load();
  const chart = charts.get(chartId);
  if (!chart) throw new Error(`グラフ ${chartId} が data/charts.yaml に登録されていない（出典の無いグラフは作れない）`);
  const sources = chart.source_ids.map((id) => {
    const d = datasets.get(id);
    if (!d || d.status !== '取得済み') throw new Error(`グラフ ${chartId} の出典 ${id} が取得済みでない`);
    return d;
  });
  return { chart, sources };
}

// サイト全体の最終確認日（事例の last_checked と資料の取得日の新しいほう）
export function lastChecked(list) {
  return [...list].filter(Boolean).sort().at(-1) ?? null;
}

// 給付金の事務費率（％）。事務費 ÷ 給付額。どちらかが無ければ null
// 事例の給付（1回目と、2回目以降の benefit_rounds）を並べて返す
export function benefitsOf(c) {
  return [c.benefit, ...(c.benefit_rounds ?? [])].filter(Boolean);
}
export function adminCostRatio(b) {
  const { payment_yen: p, admin_cost_yen: a } = b?.budget ?? {};
  return p && a != null ? (a / p) * 100 : null;
}
// 円を「12兆7,344億円」の形に（億円未満は切り捨て）
export function fmtYen(n) {
  if (n == null) return '—';
  const oku = Math.floor(n / 1e8), cho = Math.floor(oku / 1e4), rest = oku % 1e4;
  return (cho ? `${cho}兆` : '') + (rest || !cho ? `${rest.toLocaleString('ja-JP')}億` : '') + '円';
}

// 実際に使った事務費（執行）を「約934億円」の形に。億円未満は四捨五入（事例の本文の書き方とそろえる）
export const fmtAboutOku = (n) => `約${Math.round(n / 1e8).toLocaleString('ja-JP')}億円`;

// 行政事業レビューの金額（円）を「1,234億円」「5.2億円」「3,500万円」の形に
export function fmtRsYen(n) {
  if (n == null) return '—';
  if (Math.abs(n) >= 1e12) return fmtYen(n);
  if (Math.abs(n) >= 1e10) return `${Math.round(n / 1e8).toLocaleString('ja-JP')}億円`;
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}億円`;
  return `${Math.round(n / 1e4).toLocaleString('ja-JP')}万円`;
}
