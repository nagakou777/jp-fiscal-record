// GitHub Pages では URL にリポジトリ名が入る（https://nagakou777.github.io/jp-fiscal-record/）。
// 内部リンクは src/lib/url.mjs の u() で base を付ける。
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://nagakou777.github.io',
  base: '/jp-fiscal-record',
  trailingSlash: 'always',
});
