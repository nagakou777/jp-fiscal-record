// SVG のアイコンを使えないブラウザ向けの 32×32。
import { iconSvg } from '../../scripts/icons.mjs';
import { svgToPng } from '../../scripts/og.mjs';
export async function GET() {
  return new Response(svgToPng(await iconSvg(), 32), { headers: { 'Content-Type': 'image/png' } });
}
