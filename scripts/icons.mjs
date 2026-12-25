// サイトのアイコン（タブの小さな絵・ホーム画面のアイコン）を SVG で作る。型は3つ。使う型は DEFAULT_ICON。
// 1 二本の棒（税＝青、支出＝橙。共有用の画像の下の印と同じ）／2 「記」の字（黒地に白、下に青と橙の線）／3 階段の線（数字の動き）
// 見た目を変えたいときは、各型の関数を直す。PNG にするのは og.mjs の svgToPng。
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';

export const DEFAULT_ICON = '1';
export const ICONS = ['1', '2', '3'];
const BLUE = '#257de0', ORANGE = '#f47230', INK = '#191919';

const icon1 = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="#fff"/>
<rect x="13" y="10" width="17" height="44" rx="4" fill="${BLUE}"/>
<rect x="34" y="22" width="17" height="32" rx="4" fill="${ORANGE}"/>
</svg>`;

const icon3 = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><clipPath id="r"><rect width="64" height="64" rx="14"/></clipPath></defs>
<g clip-path="url(#r)"><rect width="64" height="64" fill="#fff"/><rect width="64" height="10" fill="${INK}"/></g>
<path d="M9 50 H22 V38 H36 V26 H48" fill="none" stroke="${BLUE}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="50" cy="26" r="7" fill="${ORANGE}"/>
<rect x="8" y="55" width="48" height="3" fill="${INK}"/>
</svg>`;

// 「記」は BIZ UDPゴシックの字の形を satori で線に直す（見る人の端末のフォントに頼らない）
async function icon2() {
  const root = path.resolve('.'); // プロジェクトの直下から数える（og.mjs と同じ）
  const data = fs.readFileSync(path.join(root, 'design/fonts/BIZUDPGothic-Bold.ttf'));
  const h = (style, ...children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
  return satori(
    h({ width: 64, height: 64, background: INK, borderRadius: 14, flexDirection: 'column', alignItems: 'center', fontFamily: 'UD' },
      h({ color: '#fff', fontSize: 42, fontWeight: 700, lineHeight: 1, marginTop: 6 }, '記'),
      h({ marginTop: 3, width: 44 }, h({ width: 22, height: 6, background: BLUE }), h({ width: 22, height: 6, background: ORANGE }))),
    { width: 64, height: 64, fonts: [{ name: 'UD', data, weight: 700, style: 'normal' }] },
  );
}

export async function iconSvg(v = DEFAULT_ICON) {
  return v === '1' ? icon1() : v === '2' ? icon2() : icon3();
}
