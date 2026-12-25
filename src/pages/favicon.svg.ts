// タブの小さな絵。型は scripts/icons.mjs の DEFAULT_ICON。
import { iconSvg } from '../../scripts/icons.mjs';
export async function GET() {
  return new Response(await iconSvg(), { headers: { 'Content-Type': 'image/svg+xml' } });
}
