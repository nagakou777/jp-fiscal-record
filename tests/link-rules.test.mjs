// リンクの決まり（scripts/link-rules.mjs）：トップページだけのサイトへのリンクを替える
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLinkRules } from '../scripts/link-rules.mjs';

test('協会けんぽの個別ページへのリンクは、トップページへのリンクと URL の文字に替わる', () => {
  const out = applyLinkRules('<a href="https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/002">料率</a>');
  assert.match(out, /^料率（<a href="https:\/\/www\.kyoukaikenpo\.or\.jp\/">全国健康保険協会ホームページ<\/a>のページ：<span class="url-text">https:\/\/www\.kyoukaikenpo\.or\.jp\/about\/business\/insurance_rate\/002<\/span>）$/);
});

test('トップページへのリンクと、ほかのサイトへのリンクは変えない', () => {
  const a = '<a href="https://www.kyoukaikenpo.or.jp/">協会</a>';
  const b = '<a href="https://www.mhlw.go.jp/stf/x.html">厚労省</a>';
  const c = '<a href="https://web.archive.org/web/2024/https://www.kyoukaikenpo.or.jp/g7/">保存版</a>';
  assert.equal(applyLinkRules(a), a);
  assert.equal(applyLinkRules(b), b);
  assert.equal(applyLinkRules(c), c);
});
