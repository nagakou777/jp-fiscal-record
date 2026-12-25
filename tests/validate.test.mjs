// バリデーションの試験。正しいデータで0件、壊したデータで狙ったエラーが出ることを確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stringify } from 'yaml';
import { validate } from '../scripts/validate.mjs';

const DS = [{
  id: 'ds-test', name: '試験用', publisher: '試験', url: 'https://example.go.jp/', status: '取得済み',
  accessed: '2026-12-06', license: 'PDL1.0', license_url: null, attribution: '出典：試験',
  notes: null, sha256: 'a'.repeat(64), processing: '列を抜き出した',
}];
const CATS = [{ id: 'p1-extended', side: 'tax', label: '延長' }];

function goodCase() {
  return {
    id: 'sample', title: '見本', summary: '見本の事例', side: 'tax', category: ['p1-extended'],
    status: '継続中', verification: '確認済み', reviewed_by_human: false,
    original_claim: { text: '当初の説明', source_ids: ['s1'] },
    current_state: { text: '現在の状態', as_of: '2026-12-06', source_ids: ['s1'] },
    government_rationale: { text: '政府の説明', source_ids: ['s1'] },
    criticisms: [],
    timeline: [{ date: 'FY2009', event: '出来事', source_ids: ['s1'] }],
    sources: [{ id: 's1', type: '法律', publisher: 'e-Gov', title: '見本法', date: '2018-04-18',
      url: 'https://laws.e-gov.go.jp/law/430AC0000000016', accessed: '2026-12-06' }],
    last_checked: '2026-12-06',
  };
}

function makeDir(c, { csv, charts } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'jfr-'));
  fs.mkdirSync(path.join(d, 'cases'));
  fs.mkdirSync(path.join(d, 'rates'));
  fs.writeFileSync(path.join(d, 'SOURCES.yaml'), stringify(DS));
  fs.writeFileSync(path.join(d, 'categories.yaml'), stringify(CATS));
  if (charts) fs.writeFileSync(path.join(d, 'charts.yaml'), stringify(charts));
  if (c) fs.writeFileSync(path.join(d, 'cases', `${c.id}.yaml`), stringify(c));
  if (csv) fs.writeFileSync(path.join(d, 'rates', 'rates.csv'), csv);
  return d;
}
const has = (errors, s) => assert.ok(errors.some((e) => e.includes(s)), `「${s}」が無い：\n${errors.join('\n')}`);

test('正しいデータはエラー0件', () => {
  const csv = 'effective_date,tax,rate_total,source_id\n1989-04-01,消費税,3,ds-test\n';
  const charts = [{ id: 'c1', title: 'g', page: '/tax/rates', source_ids: ['ds-test'], processing: 'そのまま' }];
  assert.deepEqual(validate(makeDir(goodCase(), { csv, charts })), []);
});

test('出典のない記述', () => {
  const c = goodCase(); c.criticisms = [{ text: '指摘', source_ids: [] }];
  has(validate(makeDir(c)), '出典のない記述');
});

test('source_ids の参照切れ', () => {
  const c = goodCase(); c.timeline[0].source_ids = ['s9'];
  has(validate(makeDir(c)), '参照切れ');
});

test('CSV の source_id の参照切れと空', () => {
  const csv = 'effective_date,tax,source_id\n1989-04-01,消費税,ds-none\n1997-04-01,消費税,\n';
  const e = validate(makeDir(goodCase(), { csv }));
  has(e, 'ds-none が SOURCES.yaml に無い');
  has(e, '出典（source_id）が無い');
});

test('CSV の source_id は ; で複数書ける（1つでも切れていればエラー）', () => {
  const ok = 'effective_date,tax,source_id\n1989-04-01,消費税,ds-test; ds-test\n';
  assert.deepEqual(validate(makeDir(goodCase(), { csv: ok })), []);
  const ng = 'effective_date,tax,source_id\n1989-04-01,消費税,ds-test;ds-none\n';
  has(validate(makeDir(goodCase(), { csv: ng })), 'ds-none が SOURCES.yaml に無い');
});

test('出典表示のないグラフ', () => {
  const charts = [{ id: 'c1', title: 'g', page: '/x', source_ids: [], processing: '' }];
  has(validate(makeDir(goodCase(), { charts })), 'グラフには出典が要る');
});

test('日付の書式違反（YAML の日付型・CSV）', () => {
  const c = goodCase(); c.timeline[0].date = '2009/4';
  has(validate(makeDir(c)), '日付の書式が違う');
  const csv = 'effective_date,tax,source_id\nH1,消費税,ds-test\n';
  has(validate(makeDir(goodCase(), { csv })), 'effective_date の書式が違う');
});

test('確認済みなのに一次資料が無い', () => {
  const c = goodCase(); c.sources[0].type = '報道';
  has(validate(makeDir(c)), '一次資料の出典が無い');
});

test('政党資料は一次資料に数えない／公的機関は数える', () => {
  const c = goodCase(); c.sources[0].type = '政党資料';
  has(validate(makeDir(c)), '一次資料の出典が無い');
  c.sources[0].type = '公的機関';
  assert.deepEqual(validate(makeDir(c)), []);
});

test('予定なのに確認日が無い', () => {
  const c = goodCase(); c.status = '予定(法案)'; c.current_state = { text: null, source_ids: [] };
  has(validate(makeDir(c)), '確認日（current_state.as_of）が無い');
});

test('政府側の説明が無い／確認できなかった記録なら通る', () => {
  const c = goodCase(); c.government_rationale = { text: null, source_ids: [] };
  has(validate(makeDir(c)), '政府側の説明も');
  c.government_rationale.not_found = { checked_on: '2026-12-06', searched: '国会会議録' };
  assert.deepEqual(validate(makeDir(c)), []);
});

test('数字のある要約に出典が無い', () => {
  const c = goodCase(); c.summary = '2年の予定で導入された';
  has(validate(makeDir(c)), '数字があるのに出典');
});

test('期限の改正と年表の食い違い', () => {
  const c = goodCase();
  c.legal_basis = [{ law_id: 'x', law_title: 'x', law_number: 'x', article: '附則第1条', role: '期限',
    revisions: [{ amending_law: 'y', amending_law_number: 'y', promulgated: '2026-03-31', effective: '2026-07-01',
      before: 'a', after: 'b', summary: 'c', source_ids: ['s1'] }] }];
  has(validate(makeDir(c)), '同じ日付の出来事が年表に無い');
  c.legal_basis[0].revisions[0].effective = '2026-01-01';
  has(validate(makeDir(c)), '施行日が公布日より前');
});

test('給付金の数字：金額に出典が無い／税の事例に書いた', () => {
  const benefit = { name: '見本給付', fiscal_year: 'FY2020', target: '全員', amount_per: '1人1万円',
    budget: { kind: '予算', payment_yen: 100, admin_cost_yen: 1, source_ids: [] }, lead_time: { text: null, source_ids: [] } };
  const errors = validate(makeDir({ ...goodCase(), benefit }));
  has(errors, 'benefit.budget: 金額があるのに出典が無い');
  has(errors, 'benefit は支出側');
});

test('事務費率は 事務費 ÷ 給付額', async () => {
  const { adminCostRatio, fmtYen } = await import('../src/lib/data.mjs');
  assert.equal(adminCostRatio({ budget: { payment_yen: 1_957_000_000_000, admin_cost_yen: 82_500_000_000 } }).toFixed(1), '4.2');
  assert.equal(adminCostRatio({ budget: { payment_yen: null, admin_cost_yen: 1 } }), null);
  assert.equal(fmtYen(12_734_414_000_000), '12兆7,344億円');
  assert.equal(fmtYen(82_500_000_000), '825億円');
});

test('rs_project_ids が取り込み済みのデータに無い', () => {
  const d = makeDir({ ...goodCase(), rs_project_ids: ['999'] });
  fs.mkdirSync(path.join(d, 'rs'));
  fs.writeFileSync(path.join(d, 'rs', 'projects.json'), JSON.stringify([{ id: '1' }]));
  has(validate(d), 'rs_project_ids: 999');
});

test('訂正の記録に前後の内容が無いとエラー、事例が無い case_id もエラー', () => {
  const d = makeDir(goodCase());
  fs.writeFileSync(path.join(d, 'changes.yaml'), stringify([
    { date: '2026-12-08', kind: '更新', case_id: 'sample', text: '経緯を足した' },
    { date: '2026-12-08', kind: '訂正', case_id: 'sample', text: '税率を直した' },
    { date: '2026-12-08', kind: '更新', case_id: 'nothing', text: 'x' },
  ]));
  const errors = validate(d);
  assert.equal(errors.filter((e) => e.includes('before と after')).length, 1);
  assert.equal(errors.filter((e) => e.includes('事例 nothing が無い')).length, 1);
  assert.equal(errors.length, 2);
});

test('支出先の会社の名前が伏せられていなければエラー', () => {
  const d = makeDir(goodCase());
  fs.mkdirSync(path.join(d, 'rs'));
  const write = (payee) => fs.writeFileSync(path.join(d, 'rs', 'projects.json'), JSON.stringify([{ id: '1', blocks: [{ block: 'A', name: 'A社', payees: [payee] }] }]));
  write({ name: 'A社', amount: 1 });
  assert.deepEqual(validate(d), []);
  write({ name: '見本株式会社', amount: 1 });
  has(validate(d), '伏せられていない');
  write({ name: 'A社', corporate_number: '1234567890123', amount: 1 });
  has(validate(d), '伏せられていない');
});
