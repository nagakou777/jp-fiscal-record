// スマホのホーム画面に置いたときのアイコン（180×180）。
import { iconSvg } from '../../scripts/icons.mjs';
import { svgToPng } from '../../scripts/og.mjs';
export async function GET() {
  return new Response(svgToPng(await iconSvg(), 180), { headers: { 'Content-Type': 'image/png' } });
}
