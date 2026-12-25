// 指示で描いて、PNG に書き出して見るための道具（Docker の node で動かす）。
// 使い方：
//   npm run render -- svg 入力.svg 出力.png 幅      … SVG を PNG に
//   npm run render -- og 型(A|B|C) 出力.png [事例のid] … 共有用の画像を1枚（id が無ければサイト全体の画像）
//   npm run render -- icon 型(1|2|3) 出力.png 幅       … アイコンを1枚
import fs from 'node:fs';
import { renderOg, svgToPng, ogFromCase, OG_SITE } from './og.mjs';
import { load } from '../src/lib/data.mjs';
import { iconSvg } from './icons.mjs';

const [mode, a, b, c] = process.argv.slice(2);
if (mode === 'svg') {
  fs.writeFileSync(b, svgToPng(fs.readFileSync(a, 'utf8'), Number(c ?? 512)));
} else if (mode === 'og') {
  const cs = c ? load().cases.find((x) => x.id === c) : null;
  if (c && !cs) throw new Error(`事例が無い：${c}`);
  fs.writeFileSync(b, await renderOg(cs ? ogFromCase(cs) : OG_SITE, a));
} else if (mode === 'icon') {
  fs.writeFileSync(b, svgToPng(await iconSvg(a), Number(c ?? 180)));
} else {
  console.error('使い方：npm run render -- svg 入力.svg 出力.png 幅 ／ npm run render -- og A 出力.png [事例のid]');
  process.exit(1);
}
console.log('書き出した：', b);
