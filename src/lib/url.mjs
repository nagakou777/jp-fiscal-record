// サイト内のリンクに base（/jp-fiscal-record）を付ける。u('/tax/rates/') → /jp-fiscal-record/tax/rates/
export const u = (p) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${p}`;
// 運営者の表示名と、連絡先（GitHub の Issues だけ）。GitHub の置き場所が変わったら REPO_URL と astro.config.mjs の site を直す
export const OPERATOR = 'kouga7';
export const REPO_URL = 'https://github.com/nagakou777/jp-fiscal-record';
// 一覧のページ。GitHub に登録していない人も見られる（書くには登録が要る）
export const ISSUES_URL = `${REPO_URL}/issues`;
