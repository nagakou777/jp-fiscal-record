// SNS で共有したときの画像（OGP、1200×630）を作る。satori で SVG にし、resvg で PNG にする。
// 型（variant）は3つ：A 見出し／B 数字カード（事例の hook を使う）／C 色の帯。使う型は DEFAULT_VARIANT。
// 見た目を変えたいときは、各型の関数（variantA など）を直す。フォントは design/fonts の BIZ UDPゴシック（OFL）。
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

export const DEFAULT_VARIANT = 'A';
export const VARIANTS = ['A', 'B', 'C'];

// ビルドのときはファイルの場所が変わるので、プロジェクトの直下（npm を動かす場所）から数える
const root = path.resolve('.');
const font = (f) => fs.readFileSync(path.join(root, 'design/fonts', f));
let fonts;
const getFonts = () => (fonts ??= [
  { name: 'UD', data: font('BIZUDPGothic-Regular.ttf'), weight: 400, style: 'normal' },
  { name: 'UD', data: font('BIZUDPGothic-Bold.ttf'), weight: 700, style: 'normal' },
]);

const C = { text: '#191919', text2: '#5c5c5c', rule: '#dedede', surface: '#f6f6f4', tax: '#257de0', spending: '#f47230' };
const SITE = '税金と支出の記録';

// 小さな要素の組み立て（React を使わずに satori の形で書く）
const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c !== null && c !== undefined && c !== false) } });
const sideLabel = (side) => (side === 'tax' ? '税・保険料' : side === 'spending' ? '支出' : null);
const sideColor = (side) => (side === 'spending' ? C.spending : C.tax);
// 題の長さで文字の大きさを変える（3行に収める）
const titleSize = (t) => (t.length <= 14 ? 76 : t.length <= 24 ? 64 : t.length <= 36 ? 54 : 46);

const footer = (side) => h('div', { alignItems: 'center', justifyContent: 'space-between', width: 1056, fontSize: 30, color: C.text2 },
  h('div', { alignItems: 'center', gap: 14 },
    h('div', { width: 14, height: 34, background: C.tax, borderRadius: 3 }),
    h('div', { width: 14, height: 34, background: C.spending, borderRadius: 3, marginLeft: -8 }),
    h('div', { fontWeight: 700, color: C.text }, SITE)),
  sideLabel(side) && h('div', { border: `3px solid ${sideColor(side)}`, color: sideColor(side), borderRadius: 8, padding: '2px 16px', fontWeight: 700 }, sideLabel(side)));

// 中身の幅（左右に 72px の余白）。satori では幅を決めないと文字が折り返さない
const inner = (style, ...children) => h('div', { flexDirection: 'column', width: 1056, marginLeft: 72, ...style }, ...children);

// A：見出し。上に太い黒の線（サイトの見出しと同じ）、題を大きく
function variantA({ title, sub, side }) {
  return h('div', { width: 1200, height: 630, background: '#fff', flexDirection: 'column', fontFamily: 'UD', color: C.text },
    h('div', { height: 14, background: C.text, width: 1200 }),
    inner({ height: 616, paddingTop: 64, paddingBottom: 56 },
      h('div', { fontSize: titleSize(title), fontWeight: 700, lineHeight: 1.3, flexGrow: 1 }, title),
      sub && h('div', { fontSize: 30, color: C.text2, marginBottom: 36, lineHeight: 1.5 }, sub),
      footer(side)));
}

// B：数字カード。事例に hook（説明と今の数字）があれば、左右に大きく並べる。無ければ A と同じ
function variantB(o) {
  const { hook, side } = o;
  if (!hook) return variantA(o);
  const card = (head, value, color) => h('div', { flexDirection: 'column', width: 480, background: C.surface, borderRadius: 16, padding: '24px 32px', borderTop: `10px solid ${color}` },
    h('div', { fontSize: 28, color: C.text2 }, head),
    h('div', { fontSize: value.length <= 4 ? 84 : value.length <= 6 ? 64 : 52, fontWeight: 700, lineHeight: 1.2, marginTop: 8 }, value));
  return h('div', { width: 1200, height: 630, background: '#fff', fontFamily: 'UD', color: C.text },
    inner({ height: 630, paddingTop: 56, paddingBottom: 56 },
      h('div', { fontSize: hook.label.length > 20 ? 44 : 52, fontWeight: 700, lineHeight: 1.3, marginBottom: 32 }, hook.label),
      h('div', { alignItems: 'center', justifyContent: 'space-between', flexGrow: 1 },
        card(hook.before.heading ?? '当初の説明', hook.before.value, '#9a9a9a'),
        h('div', { fontSize: 60, color: C.text2 }, '→'),
        card(hook.after.heading ?? 'その後', hook.after.value, sideColor(side))),
      h('div', { height: 32 }),
      footer(side)));
}

// C：色の帯。左に税（青）・支出（橙）の太い帯、うすい灰色の地
function variantC({ title, sub, side }) {
  return h('div', { width: 1200, height: 630, background: C.surface, fontFamily: 'UD', color: C.text },
    h('div', { width: 40, height: 630, background: side ? sideColor(side) : C.tax }),
    !side && h('div', { width: 40, height: 630, background: C.spending }),
    h('div', { flexDirection: 'column', flex: 1, padding: '64px 64px 56px' },
      h('div', { fontSize: 30, fontWeight: 700, color: side ? sideColor(side) : C.text2, marginBottom: 20 }, sideLabel(side) ?? '国の税・保険料と支出の記録'),
      h('div', { fontSize: titleSize(title), fontWeight: 700, lineHeight: 1.3, flexGrow: 1 }, title),
      sub && h('div', { fontSize: 30, color: C.text2, marginBottom: 36, lineHeight: 1.5 }, sub),
      h('div', { fontSize: 30, fontWeight: 700 }, SITE)));
}

const BUILD = { A: variantA, B: variantB, C: variantC };

// o：{ title, sub?, side?: 'tax'|'spending', hook? }
export async function renderOg(o, variant = DEFAULT_VARIANT) {
  const svg = await satori(BUILD[variant](o), { width: 1200, height: 630, fonts: getFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

// 事例から画像の中身を作る（題は hook の名前を優先。短い方が読める）
export const ogFromCase = (c) => ({ title: c.hook?.label ?? c.title, sub: null, side: c.side, hook: c.hook ?? null });
export const OG_SITE = { title: '税金と支出の記録', sub: '国の税・保険料と支出について、当初の説明とその後を、国会の答弁と公的な資料で記録します', side: null };

// SVG を PNG にする（アイコン用。npm run render -- 入力.svg 出力.png 幅）
export function svgToPng(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}
