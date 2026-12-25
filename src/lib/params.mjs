// 計算機のパラメータを data/params/ から読み、年ごとにまとめる（ビルドとテストで使う。ブラウザには結果の JSON を渡す）。
// 年を足すときは data/params/YYYY.yaml を置き、grades.csv・kyokai_kenpo_rates.csv にその年の行を足す。
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { parse as parseCsv } from 'csv-parse/sync';

export function loadCalcParams(dataDir = path.resolve('data')) {
  const dir = path.join(dataDir, 'params');
  const csv = (f) => parseCsv(fs.readFileSync(path.join(dir, f), 'utf8'), { columns: true, skip_empty_lines: true, trim: true, comment: '#' });
  const grades = csv('grades.csv');
  const rates = csv('kyokai_kenpo_rates.csv');
  const prefectures = [...new Set(rates.map((r) => r.prefecture))];
  const years = {};
  for (const f of fs.readdirSync(dir).filter((n) => /^\d{4}\.yaml$/.test(n)).sort()) {
    const params = YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const y = String(params.year);
    const g = (table) => grades.filter((r) => r.year === y && r.table === table)
      .map((r) => ({ grade: Number(r.grade), standard_yen: Number(r.standard_yen), lower_yen: Number(r.lower_yen) }))
      .sort((a, b) => a.grade - b.grade);
    const fy = params.social_insurance?.employee?.health?.fiscal_year;
    years[y] = {
      params,
      grades: { health: g('health'), pension: g('pension') },
      // 全国一律の料率の年（政府管掌健康保険、2008年9月まで）は、どの都道府県も同じ料率にする
      healthRates: params.social_insurance?.employee?.health?.national_rate != null
        ? Object.fromEntries(prefectures.map((p) => [p, Number(params.social_insurance.employee.health.national_rate)]))
        : Object.fromEntries(rates.filter((r) => r.fiscal_year === fy).map((r) => [r.prefecture, Number(r.health_rate)])),
    };
  }
  return years;
}

/** 賃金の伸び（data/params/wage_growth.csv）。 */
export function loadWageGrowth(dataDir = path.resolve('data')) {
  return parseCsv(fs.readFileSync(path.join(dataDir, 'params', 'wage_growth.csv'), 'utf8'), { columns: true, skip_empty_lines: true, trim: true, comment: '#' })
    .map((r) => ({ year: Number(r.year), yoy_pct: Number(r.yoy_pct) }));
}

/** 家計調査の年間収入五分位の支出（data/params/household_spending.csv）。 */
export function loadHouseholdSpending(dataDir = path.resolve('data')) {
  return parseCsv(fs.readFileSync(path.join(dataDir, 'params', 'household_spending.csv'), 'utf8'), { columns: true, skip_empty_lines: true, trim: true, comment: '#' })
    .map((r) => ({ ...r, quintile: Number(r.quintile) }));
}
