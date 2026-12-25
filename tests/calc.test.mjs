// 計算機の単体テスト。期待値は条文の手順で手計算した値（計算の過程はコメント）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCalcParams, loadHouseholdSpending, loadWageGrowth } from '../src/lib/params.mjs';
import { calculate, employmentDeduction, progressiveTax, spouseDeduction, standardMonthly, wageFactor, consumptionTaxEstimate, applyCredits, residentIncomeLevy } from '../src/lib/calc.mjs';

const Y = loadCalcParams();
const run = (y, input) => calculate(Y[y].params, Y[y].grades, Y[y].healthRates[input.prefecture], input);
const single = { income: 5_000_000, work: 'employee', age: 35, prefecture: '東京都', children: [] };

test('年ごとのパラメータがそろっている', () => {
  for (const y of ['2010', '2020', '2026']) assert.equal(Object.keys(Y[y].healthRates).length, 47);
  assert.equal(Y['2010'].grades.health.length, 47);
  assert.equal(Y['2010'].grades.pension.length, 30);
  assert.equal(Y['2020'].grades.health.length, 50);
  assert.equal(Y['2020'].grades.pension.at(-1).standard_yen, 620000);
  assert.equal(Y['2026'].grades.pension.at(-1).standard_yen, 650000);
});

test('給与所得控除：2020年と2026年の最低額・特例', () => {
  const e20 = Y['2020'].params.income_tax.employment_deduction;
  const e26 = Y['2026'].params.income_tax.employment_deduction;
  assert.equal(employmentDeduction(e20, 1_000_000), 550000); // 40%−10万=30万 < 55万
  assert.equal(employmentDeduction(e20, 1_800_000), 620000); // 72万−10万
  assert.equal(employmentDeduction(e26, 2_000_000), 740000); // 30%+8万=68万 → 最低69万 → 特例74万
  assert.equal(employmentDeduction(e26, 2_000_000, { useSpecialMin: false }), 690000);
  assert.equal(employmentDeduction(e26, 5_000_000), 1440000); // 20%+44万
  assert.equal(employmentDeduction(e26, 9_000_000), 1950000);
});

test('税率表：超過累進', () => {
  const b = Y['2026'].params.income_tax.rates.brackets;
  assert.equal(progressiveTax(b, 1_796_000), 89800);
  assert.equal(progressiveTax(b, 2_372_000), 139700); // 97,500 + 422,000×10%
  assert.equal(progressiveTax(b, 7_000_000), 974000); // 速算表：700万×23%−636,000
});

test('標準報酬月額：等級の下限で決まり、上限で止まる', () => {
  const g = Y['2026'].grades;
  assert.equal(standardMonthly(g.health, 416_667), 410000);
  assert.equal(standardMonthly(g.pension, 2_000_000), 650000);
  assert.equal(standardMonthly(Y['2020'].grades.pension, 2_000_000), 620000);
});

test('配偶者特別控除：納税者の所得が950万円超なら1/3（1万円未満切り上げ）', () => {
  const sp = Y['2026'].params.income_tax.spouse;
  assert.deepEqual(spouseDeduction(sp, 5_000_000, 500_000), { kind: '配偶者控除', amount: 380000 });
  assert.deepEqual(spouseDeduction(sp, 5_000_000, 1_000_000), { kind: '配偶者特別控除', amount: 360000 });
  assert.deepEqual(spouseDeduction(sp, 9_600_000, 1_000_000), { kind: '配偶者特別控除', amount: 120000 }); // 36万/3
  assert.deepEqual(spouseDeduction(sp, 10_500_000, 0), { kind: null, amount: 0 });
});

// 2026年・東京・35歳・単身・年収500万円（賞与なし）
// 社会保険：標準報酬41万。健康 41万×9.85%/2×12=242,310、支援金 471.5×12=5,658、
//           厚生年金 37,515×12=450,180、雇用 500万×0.5%=25,000 → 計723,148（年額にしてから四捨五入）
// 所得税：給与所得 356万。基礎控除104万。課税 356万−723,160−104万=1,796,852→1,796,000。税89,800×1.021=91,685→91,600
// 住民税：基礎控除43万。課税 2,406,852→2,406,000。×10%=240,600。調整控除 5万×5%=2,500。238,100+均等割5,000=243,100
test('2026年の単身・年収500万円', () => {
  const r = run('2026', single);
  assert.equal(r.insurance.total, 723148);
  assert.equal(r.incomeTax.total, 91600);
  assert.equal(r.residentTax.total, 243100);
  assert.equal(r.total, 1057848);
});

// 2020年・同じ条件。健康 41万×9.87%/2×12=242,802、厚生年金450,180、雇用15,000 → 計707,982
// 所得税：基礎控除48万。課税 2,372,018→2,372,000。139,700×1.021=142,633→142,600
// 住民税：課税 2,422,018→2,422,000。242,200−2,500=239,700。均等割5,000（復興特例を含む）→244,700
test('2020年の単身・年収500万円', () => {
  const r = run('2020', single);
  assert.equal(r.insurance.total, 707982);
  assert.equal(r.incomeTax.total, 142600);
  assert.equal(r.residentTax.total, 244700);
  assert.equal(r.total, 1095282);
});

// 年収900万円・子ども（10歳・17歳）・44歳：所得金額調整控除（子が23歳未満）と介護保険がかかる
test('所得金額調整控除と介護保険', () => {
  const r = run('2026', { income: 9_000_000, work: 'employee', age: 44, prefecture: '東京都', children: [10, 17] });
  assert.equal(r.incomeTax.income, 9_000_000 - 1_950_000 - 50_000); // (900万−850万)×10%
  assert.equal(r.residentTax.income, 9_000_000 - 1_950_000 - 50_000); // 住民税も所得税の計算の例による（地方税法第313条第2項）
  assert.ok(r.insurance.items.some((x) => x.key === 'care'));
  assert.equal(r.incomeTax.deductions.dependents.total, 380000); // 17歳だけ（16歳以上）
});

// 年収1,000万円・45歳・配偶者（収入0円）・子10歳・東京。見つかった誤り（住民税に所得金額調整控除を入れていなかった）の再計算
// 給与所得：1,000万−195万−調整控除15万（(1,000万−850万)×10%）＝790万
// 2026年の住民税：所得790万−（社会保険料＋基礎控除43万＋配偶者控除33万）。調整控除は所得から（5万＋5万−(課税所得−200万)）→下限5万×5%＝2,500円
test('所得金額調整控除：年収1,000万円・配偶者・子10歳の住民税', () => {
  const input = { income: 10_000_000, work: 'employee', age: 45, prefecture: '東京都', spouse: { has: true, income: 0 }, children: [10] };
  for (const [y, expected] of [['2020', 587300], ['2026', 581800]]) {
    const r = run(y, input);
    assert.equal(r.residentTax.income, 7_900_000);
    const taxable = Math.floor((7_900_000 - r.insurance.total - 430_000 - 330_000) / 1000) * 1000;
    assert.equal(r.residentTax.taxable, taxable);
    assert.equal(r.residentTax.total, Math.floor((taxable * 0.1 - 2500) / 100) * 100 + 5000);
    assert.equal(r.residentTax.total, expected);
  }
  // 子が23歳以上なら調整控除は無い
  assert.equal(run('2026', { ...input, children: [23] }).residentTax.income, 8_050_000);
});

test('2026年の給与所得控除の特例（最低74万円）は住民税にも使う', () => {
  const r = run('2026', { ...single, income: 2_000_000 });
  assert.equal(r.incomeTax.income, 1_260_000);
  assert.equal(r.residentTax.income, 1_260_000);
  assert.equal(run('2026', { ...single, income: 2_300_000 }).residentTax.income, 2_300_000 - 770_000); // 特例の外：30%＋8万円
});

// 2010年・東京・35歳・単身・年収500万円（料率 9.32%、厚生年金 15.704%、雇用 0.6%）
// 社会保険：健康 41万×9.32%/2×12=229,272、厚生年金 41万×15.704%/2×12=386,318、雇用30,000 → 645,590
// 所得税：給与所得控除 500万×20%+54万=154万 → 給与所得346万。基礎控除38万。課税 2,434,410→2,434,000。税 97,500+48,400=145,900
// 住民税：基礎控除33万。課税 2,484,410→2,484,000。248,400−調整控除2,500=245,900。均等割4,000 → 249,900
test('2010年の単身・年収500万円', () => {
  const r = run('2010', single);
  assert.equal(r.insurance.total, 645590);
  assert.equal(r.incomeTax.total, 145900);
  assert.equal(r.residentTax.total, 249900);
  assert.equal(r.total, 1041390);
});

test('2010年：15歳以下の子も扶養控除、住民税の配偶者特別控除は計算できない', () => {
  const r = run('2010', { ...single, children: [5, 17] });
  assert.equal(r.incomeTax.deductions.dependents.total, 380000 + 630000);
  const s = run('2010', { ...single, spouse: { has: true, income: 1_200_000 } }); // 所得55万
  assert.equal(s.incomeTax.deductions.spouse.amount, 210000);
  assert.equal(s.residentTax.total, null);
  assert.equal(s.unavailable.length, 1);
  assert.match(s.unavailable[0], /^住民税の配偶者特別控除/);
});

test('賃金の伸び：前年比をつなぐ', () => {
  const g = loadWageGrowth();
  const { factor, lastYear } = wageFactor(g, 2020, 2026);
  assert.equal(lastYear, 2025);
  // 2021 0.3%、2022 2.0%、2023 1.2%、2024 2.8%、2025 2.3%
  assert.ok(Math.abs(factor - 1.003 * 1.02 * 1.012 * 1.028 * 1.023) < 1e-12);
  assert.equal(wageFactor(g, 2026, 2026).factor, 1);
});

test('消費税の概算：年収500万円は2025年の第Ⅱ五分位（343万〜493万円）でなく第Ⅲ五分位', () => {
  const rows = loadHouseholdSpending();
  const c = consumptionTaxEstimate(Y['2026'].params.consumption_tax, rows, 5_000_000);
  assert.equal(c.quintile, 3);
  // 第Ⅲ五分位：消費支出296,386、除く費目 8,794+7,807+7,898+5,378+15,591+3,581=49,049、
  // 軽減 86,294−3,595−12,934=69,765、標準 296,386−49,049−69,765=177,572
  const m = (177572 * 10) / 110 + (69765 * 8) / 108;
  assert.equal(c.annual, Math.round(m * 12));
});

test('消費税の概算：2010年は軽減税率が無く、すべて5%', () => {
  const rows = loadHouseholdSpending();
  const c = consumptionTaxEstimate(Y['2010'].params.consumption_tax, rows, 3_000_000);
  assert.equal(c.quintile, 1);
  const base = 195742 - (9804 + 5680 + 2463 + 5916 + 17223 + 1158);
  assert.equal(c.annual, Math.round(((base * 5) / 105) * 12));
});

// 2000年：税制調査会「わが国税制の現状と課題」（2000年7月）本文の計算の例を再現する。
// 夫婦子2人（子の1人は特定扶養）、給与収入700万円、社会保険料控除70万円（答申の近似式の額）。
test('2000年：答申の計算の例（給与収入700万円）', () => {
  const p = Y['2000'].params;
  const it = p.income_tax, rt = p.resident_tax;
  assert.equal(employmentDeduction(it.employment_deduction, 7_000_000), 1_900_000);
  const income = 5_100_000;
  const sp = spouseDeduction(it.spouse, income, 0);
  assert.equal(sp.amount, 760000); // 配偶者控除38万円＋配偶者特別控除38万円
  // 所得税：510万−(70+38+76+38+63)万 = 225万 → 22.5万円、定率減税20% → 18万円
  const taxableIT = income - (700000 + 380000 + 760000 + 380000 + 630000);
  assert.equal(taxableIT, 2_250_000);
  const baseIT = progressiveTax(it.rates.brackets, taxableIT);
  assert.equal(baseIT, 225000);
  assert.equal(applyCredits(it.credits, baseIT).tax, 180000);
  // 住民税：510万−(70+33+66+33+45)万 = 263万 → 16.3万円、定率減税15% → 13万8,550円
  assert.equal(spouseDeduction(rt.spouse, income, 0).amount, 660000);
  const taxableRT = income - (700000 + 330000 + 660000 + 330000 + 450000);
  assert.equal(taxableRT, 2_630_000);
  const levy = residentIncomeLevy(rt.rate, taxableRT);
  assert.equal(levy, 163000);
  assert.equal(applyCredits(rt.credits, levy).tax, 138550);
});

test('2000年：給与収入1,000万円の例（定率減税の上限）', () => {
  const p = Y['2000'].params;
  // 所得税：課税所得471万円 → 61万2,000円 → 定率減税後48万9,600円
  const baseIT = progressiveTax(p.income_tax.rates.brackets, 4_710_000);
  assert.equal(baseIT, 612000);
  assert.equal(applyCredits(p.income_tax.credits, baseIT).tax, 489600);
  // 住民税：給与所得780万円−控除271万円（社会保険料94万円を含む）=509万円 → 40.9万円 → 上限4万円を引いて36.9万円
  const levy = residentIncomeLevy(p.resident_tax.rate, 5_090_000);
  assert.equal(levy, 409000);
  assert.equal(applyCredits(p.resident_tax.credits, levy).tax, 369000);
});

test('2000年：配偶者特別控除の段（配偶者の給与収入から65万円を引いた所得で判定）', () => {
  const s = Y['2000'].params.income_tax.spouse;
  assert.equal(spouseDeduction(s, 5_000_000, 1_000_000 - 650000).amount, 380000 + 30000); // 給与100〜103万円
  assert.equal(spouseDeduction(s, 5_000_000, 1_040_000 - 650000).amount, 380000); // 給与103〜105万円：特別控除だけ38万円
  assert.equal(spouseDeduction(s, 5_000_000, 1_400_000 - 650000).amount, 30000); // 給与140〜141万円
  assert.equal(spouseDeduction(s, 12_000_000, 0).amount, 380000); // 所得1,000万円超は配偶者控除だけ（仮定）
});

test('2000年：会社員は健康保険を月給×8.5%で出し、上限を超えると計算しない', () => {
  const r = run('2000', single); // 月給416,666.67円
  const h = r.insurance.items.find((x) => x.key === 'health');
  assert.equal(h.amount, Math.round(((5_000_000 / 12) * 0.085) / 2 * 12)); // 212,500
  const pe = r.insurance.items.find((x) => x.key === 'pension');
  assert.equal(pe.amount, Math.round(((410000 * 0.1735) / 2) * 12)); // 等級41万円
  assert.ok(r.total != null);
  const hi = run('2000', { ...single, income: 12_000_000 }); // 月給100万円 > 98万円
  assert.equal(hi.total, null);
});
