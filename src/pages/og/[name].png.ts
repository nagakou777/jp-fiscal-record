// 共有したときの画像（OGP）をページごとに作る。site.png はサイト全体、ほかは事例の id。型は scripts/og.mjs の DEFAULT_VARIANT。
import { load } from '../../lib/data.mjs';
import { renderOg, ogFromCase, OG_SITE } from '../../../scripts/og.mjs';

export function getStaticPaths() {
  const { cases } = load();
  return [{ params: { name: 'site' }, props: { o: OG_SITE } }, ...cases.map((c) => ({ params: { name: c.id }, props: { o: ogFromCase(c) } }))];
}
export async function GET({ props }: { props: { o: any } }) {
  return new Response(await renderOg(props.o), { headers: { 'Content-Type': 'image/png' } });
}
