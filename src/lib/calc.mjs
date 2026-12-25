// 税・保険料の概算。ブラウザでもテストでも同じ関数を使う。入力値は外に送らない。
// パラメータは data/params/YYYY.yaml・grades.csv・kyokai_kenpo_rates.csv（出典はそちら）。
//
// 直したいところ別の案内：
// - 給与所得控除の計算を変えたい → employmentDeduction
// - 配偶者・扶養の控除を変えたい → spouseDeduction / dependentDeductions
// - 税率表の当て方を変えたい → progressiveTax
// - 住民税の調整控除を変えたい → adjustmentCredit
// - 定率減税のような税額からの控除を変えたい → applyCredits
// - 住民税の税率（一律・累進）を変えたい → residentIncomeLevy
// - 社会保険料（会社員）を変えたい → employeeInsurance
// - 計算の全体の流れ → calculate

/** upto（以下）の段の表から、x が入る段を返す。upto が null の段は上限なし。 */
export function tierFor(tiers, x) {
  return tiers.find((t) => t.upto == null || x <= t.upto) ?? null;
}

/** 給与所得控除額。収入が控除額より少なければ収入まで。 */
export function employmentDeduction(p, income, { useSpecialMin = true } = {}) {
  if (income <= 0) return 0;
  const b = tierFor(p.brackets, income);
  let d = Math.floor(income * b.rate + b.plus);
  d = Math.max(d, p.min);
  if (useSpecialMin && p.special_min && income <= p.special_min.upto_income) d = Math.max(d, p.special_min.amount);
  return Math.min(d, income);
}

/** 給与の収入から給与所得の金額（1円未満切り捨て）。 */
export function salaryIncome(p, income, opts) {
  return Math.max(0, income - employmentDeduction(p, income, opts));
}

/**
 * 配偶者控除または配偶者特別控除の額。taxpayerIncome・spouseIncome はどちらも合計所得金額。
 * special_overlaps が true の年（2003年分まで）は、控除対象配偶者でも配偶者特別控除を重ねて受けられる。
 */
export function spouseDeduction(p, taxpayerIncome, spouseIncome, { elderly = false } = {}) {
  let deduction = 0;
  if (spouseIncome <= p.dependent_income_limit) {
    const t = tierFor(p.deduction_tiers, taxpayerIncome);
    if (t) deduction = elderly ? t.elderly : t.general;
    if (!p.special_overlaps) return t ? { kind: '配偶者控除', amount: deduction } : { kind: null, amount: 0 };
  }
  if (spouseIncome > p.special_income_limit) return { kind: deduction ? '配偶者控除' : null, amount: deduction };
  // その年の配偶者特別控除の表（またはその段）を一次資料で確かめられていないときは、計算できないと返す
  const row = p.special_table ? tierFor(p.special_table, spouseIncome) : null;
  if (!row || row.amount == null) return { kind: '配偶者特別控除', amount: null, unavailable: true };
  // 納税者の所得が900万円を超えると 2/3・1/3 にして、1万円未満を切り上げる（2018年分以後。年ごとの表は YYYY.yaml）
  const f = tierFor(p.special_factor, taxpayerIncome);
  const special = !f ? 0 : f.num === f.den ? row.amount : Math.ceil((row.amount * f.num) / f.den / 10000) * 10000;
  const kind = deduction && special ? '配偶者控除と配偶者特別控除' : deduction ? '配偶者控除' : special ? '配偶者特別控除' : null;
  return { kind, amount: deduction + special };
}

/** 扶養控除（子どもの年齢だけで判定。子どもに所得は無いものとする）。 */
export function dependentDeductions(p, ages) {
  let total = 0;
  const items = [];
  for (const age of ages) {
    let a = 0, label = null;
    if (age >= p.specific_min_age && age <= p.specific_max_age) { a = p.specific; label = '特定扶養親族'; }
    else if (age >= p.min_age) { a = p.general; label = '一般の扶養親族'; }
    if (a) { total += a; items.push({ age, label, amount: a }); }
  }
  return { total, items };
}

/** 超過累進の税率表で税額を計算する（taxable は丸め済み）。 */
export function progressiveTax(brackets, taxable) {
  let tax = 0, lower = 0;
  for (const b of brackets) {
    const upper = b.upto ?? Infinity;
    if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * b.rate;
    lower = upper;
    if (taxable <= upper) break;
  }
  return Math.floor(tax);
}

/** 標準報酬月額。grades は [{grade, standard_yen, lower_yen}] を等級の順に。 */
export function standardMonthly(grades, monthly) {
  let g = grades[0];
  for (const r of grades) if (monthly >= r.lower_yen) g = r;
  return g.standard_yen;
}

/** 会社員の社会保険料（本人負担、年額）。 */
export function employeeInsurance(params, grades, healthRate, input) {
  const si = params.social_insurance.employee;
  const monthly = input.income / 12;
  // 等級表を確かめられていない年（2000年）は、月給そのものに料率を掛ける。上限を超えるときは計算できない
  const noHealthGrades = si.health.no_grades && !grades.health.length;
  const healthOver = noHealthGrades && si.health.max_monthly != null && monthly > si.health.max_monthly;
  const h = noHealthGrades ? monthly : standardMonthly(grades.health, monthly);
  const pe = standardMonthly(grades.pension, monthly);
  const care = input.age >= si.care.min_age && input.age <= si.care.max_age;
  // 月額の端数処理（50銭の扱い）は会社ごとの処理があるので、年額にしてから1円未満を四捨五入する
  const half = (std, rate) => Math.round(((std * rate) / 2) * 12);
  const items = [
    { key: 'health', label: '健康保険', amount: healthOver ? null : half(h, healthRate / 100) },
  ];
  if (care) items.push({ key: 'care', label: '介護保険', amount: healthOver ? null : half(h, si.care.rate) });
  if (si.child_support) items.push({ key: 'child_support', label: '子ども・子育て支援金', amount: half(h, si.child_support.rate) });
  items.push({ key: 'pension', label: '厚生年金', amount: half(pe, si.pension.rate) });
  items.push({ key: 'employment', label: '雇用保険', amount: Math.round(input.income * si.employment.rate) });
  const unavailable = healthOver ? [`健康保険の等級表を確かめられておらず、月給が${si.health.max_monthly.toLocaleString('ja-JP')}円を超える場合は計算できません`] : [];
  return { items, total: unavailable.length ? null : items.reduce((s, x) => s + x.amount, 0), standard: { health: h, pension: pe }, unavailable };
}

/** 自営業の社会保険料：国民年金（定額）と、利用者が入れた国民健康保険料。 */
export function selfEmployedInsurance(params, input) {
  const np = params.social_insurance.self_employed.national_pension_monthly.amount * 12;
  const items = [{ key: 'national_pension', label: '国民年金', amount: np }];
  items.push({ key: 'nhi', label: '国民健康保険（入力した額）', amount: Math.max(0, Math.round(input.nhiAnnual ?? 0)) });
  return { items, total: items.reduce((s, x) => s + x.amount, 0), unavailable: [] };
}

/** 税額から差し引く控除（定率減税など）。credits は [{name, rate, cap}]。差し引いた額の内訳も返す。 */
export function applyCredits(credits, tax) {
  let rest = tax;
  const items = [];
  for (const c of credits ?? []) {
    const v = Math.min(Math.floor(rest * c.rate), c.cap ?? Infinity);
    items.push({ name: c.name, amount: v });
    rest -= v;
  }
  return { tax: Math.max(0, rest), items };
}

/** 住民税の所得割（調整控除の前）。rate は {prefecture, municipality}（一律）か {brackets}（累進、2006年度まで）。 */
export function residentIncomeLevy(rate, taxable) {
  if (rate.brackets) return progressiveTax(rate.brackets, taxable);
  return Math.floor(taxable * (rate.prefecture + rate.municipality));
}

/** 住民税の調整控除（道府県と市町村の合計。指定都市ではない場合）。 */
export function adjustmentCredit(ac, totalIncome, taxable, spouseKind, depItems) {
  if (ac.income_limit != null && totalIncome > ac.income_limit) return 0;
  let diff = ac.base;
  if (spouseKind === '配偶者控除') diff += tierFor(ac.spouse_tiers, totalIncome).general;
  for (const d of depItems) diff += d.label === '特定扶養親族' ? ac.dependent.specific : ac.dependent.general;
  const base = taxable <= ac.threshold ? Math.min(diff, taxable) : Math.max(diff - (taxable - ac.threshold), 50000);
  return Math.floor(base * ac.rate);
}

/** 1年分の概算。params は YYYY.yaml、grades は {health, pension}、healthRate は都道府県の料率（%）。 */
export function calculate(params, grades, healthRate, input) {
  const it = params.income_tax;
  const rt = params.resident_tax;
  const employee = input.work !== 'self';
  const ages = input.children ?? [];

  // 1. 社会保険料
  const ins = employee ? employeeInsurance(params, grades, healthRate, input) : selfEmployedInsurance(params, input);

  // 2. 所得（会社員は給与所得、自営業は入力を事業所得として扱う）
  const spouseIncomeOf = (opts) => (input.spouse?.has ? salaryIncome(it.employment_deduction, input.spouse.income ?? 0, opts) : null);
  let incomeIT = employee ? salaryIncome(it.employment_deduction, input.income) : Math.max(0, input.income);
  let incomeRT = employee
    ? salaryIncome(it.employment_deduction, input.income, { useSpecialMin: rt.employment_deduction_uses_special_min })
    : Math.max(0, input.income);
  const adj = it.income_adjustment;
  if (employee && adj && input.income > adj.threshold && ages.some((a) => a < adj.dependent_age_under)) {
    const v = Math.ceil((Math.min(input.income, adj.cap) - adj.threshold) * adj.rate);
    incomeIT = Math.max(0, incomeIT - v);
    if (rt.income_adjustment) incomeRT = Math.max(0, incomeRT - v);
  }

  // 3. 所得税
  const depIT = dependentDeductions(
    { ...it.dependents, specific_min_age: it.dependents.specific.min_age, specific_max_age: it.dependents.specific.max_age, specific: it.dependents.specific.amount },
    ages,
  );
  const spIT = input.spouse?.has ? spouseDeduction(it.spouse, incomeIT, spouseIncomeOf()) : { kind: null, amount: 0 };
  const basicIT = tierFor(it.basic_deduction.tiers, incomeIT).amount;
  const social = ins.total ?? 0;
  const dedIT = social + basicIT + (spIT.amount ?? 0) + depIT.total;
  const taxableIT = Math.max(0, Math.floor((incomeIT - dedIT) / it.rates.round_taxable_to) * it.rates.round_taxable_to);
  const baseTax = progressiveTax(it.rates.brackets, taxableIT);
  const surtaxes = it.surtaxes.map((s) => ({ name: s.name, amount: Math.floor(baseTax * s.rate) }));
  const creditsIT = applyCredits(it.credits, baseTax + surtaxes.reduce((a, s) => a + s.amount, 0));
  const incomeTax = Math.floor(creditsIT.tax / 100) * 100;

  // 4. 住民税（標準税率。非課税の基準・指定都市の税率配分は扱わない）
  const depRT = dependentDeductions(
    { min_age: it.dependents.min_age, specific_min_age: it.dependents.specific.min_age, specific_max_age: it.dependents.specific.max_age, general: rt.dependents.general, specific: rt.dependents.specific },
    ages,
  );
  const spRT = input.spouse?.has
    ? spouseDeduction(rt.spouse, incomeRT, spouseIncomeOf({ useSpecialMin: rt.employment_deduction_uses_special_min }))
    : { kind: null, amount: 0 };
  const basicRT = tierFor(rt.basic_deduction.tiers, incomeRT).amount;
  const dedRT = social + basicRT + (spRT.amount ?? 0) + depRT.total;
  const taxableRT = Math.max(0, Math.floor((incomeRT - dedRT) / 1000) * 1000);
  const credit = taxableRT > 0 && rt.adjustment_credit ? adjustmentCredit(rt.adjustment_credit, incomeRT, taxableRT, spRT.kind, depRT.items) : 0;
  const levyBeforeCredits = Math.max(0, Math.floor((residentIncomeLevy(rt.rate, taxableRT) - credit) / 100) * 100);
  // 定率減税（2006年度まで）は100円未満を丸めたあとの所得割から差し引く（2000年の答申の計算の例：163,000円→138,550円）
  const creditsRT = applyCredits(rt.credits, levyBeforeCredits);
  const incomeLevy = creditsRT.tax;
  const perCapita = rt.per_capita.reduce((a, x) => a + x.amount, 0);
  const residentTax = incomeLevy + perCapita;

  const unavailable = [...ins.unavailable];
  if (spIT.unavailable) unavailable.push('所得税の配偶者特別控除の表を一次資料で確かめられていないので、この条件では計算できません');
  if (spRT.unavailable) unavailable.push('住民税の配偶者特別控除の表を一次資料で確かめられていないので、この条件では計算できません');
  // 確かめられていない表を使う項目があるときは、その税と合計を null にする（画面では「計算できない」と出す）
  // 社会保険料が計算できないと、社会保険料控除も決まらないので、税も計算できない
  const itTotal = spIT.unavailable || ins.total == null ? null : incomeTax;
  const rtTotal = spRT.unavailable || ins.total == null ? null : residentTax;
  const total = itTotal == null || rtTotal == null ? null : itTotal + rtTotal + ins.total;
  return {
    unavailable,
    year: params.year,
    insurance: ins,
    incomeTax: { total: itTotal, base: baseTax, surtaxes, credits: creditsIT.items, taxable: taxableIT, income: incomeIT, deductions: { social: ins.total, basic: basicIT, spouse: spIT, dependents: depIT } },
    residentTax: { total: rtTotal, incomeLevy, perCapita, credit, credits: creditsRT.items, taxable: taxableRT, income: incomeRT, deductions: { social: ins.total, basic: basicRT, spouse: spRT, dependents: depRT } },
    total,
    takeHome: total == null ? null : input.income - total,
    burdenRate: total == null || input.income <= 0 ? null : total / input.income,
  };
}

/**
 * 賃金の伸び（毎月勤労統計の年平均の前年比をつないだ倍率）。to 年の年収を from 年の水準に直すときは、年収 ÷ factor。
 * growth は [{year, yoy_pct}]。データの最後の年より後は伸びが無いものとし、lastYear で知らせる。
 */
export function wageFactor(growth, from, to) {
  const byYear = new Map(growth.map((g) => [Number(g.year), Number(g.yoy_pct)]));
  const lastYear = Math.max(...byYear.keys());
  let f = 1;
  for (let y = from + 1; y <= Math.min(to, lastYear); y++) {
    if (!byYear.has(y)) return { factor: null, lastYear };
    f *= 1 + byYear.get(y) / 100;
  }
  return { factor: f, lastYear };
}

/**
 * 消費税の概算（参考）。家計調査の年間収入五分位の、1か月の支出から逆算する。
 * 消費税がかからない・かかるか分からない費目を除き、税込みの額に含まれる税を「額×税率÷(100+税率)」で出して12倍する。
 *   除く費目：家賃地代、保健医療サービス、授業料等、こづかい（使途不明）、交際費（贈与金を含む）、仕送り金
 *   軽減税率：食料から酒類と外食を除いた額（軽減税率が無い年は標準税率）
 * どの費目を除くかを変えたいときはこの関数。rows は household_spending.csv の行（surveyYear の5行）。
 */
export function consumptionTaxEstimate(ct, rows, income) {
  const qs = rows.filter((r) => Number(r.survey_year) === Number(ct.survey_year)).sort((a, b) => a.quintile - b.quintile);
  if (qs.length !== 5) return null;
  const q = qs.find((r) => (r.upper_yen === '' || r.upper_yen == null || income < Number(r.upper_yen))) ?? qs[4];
  const n = (k) => Number(q[k]);
  const excluded = n('rent') + n('medical_services') + n('tuition') + n('pocket_money') + n('social') + n('remittance');
  const reducedBase = ct.reduced_pct == null ? 0 : n('food') - n('alcohol') - n('eating_out');
  const standardBase = n('consumption') - excluded - reducedBase;
  const inTax = (amount, pct) => (amount * pct) / (100 + pct);
  const monthly = inTax(standardBase, ct.standard_pct) + (ct.reduced_pct == null ? 0 : inTax(reducedBase, ct.reduced_pct));
  return {
    surveyYear: Number(ct.survey_year),
    quintile: Number(q.quintile),
    lower: q.lower_yen === '' ? null : Number(q.lower_yen),
    upper: q.upper_yen === '' ? null : Number(q.upper_yen),
    monthlySpending: n('consumption'),
    annual: Math.round(monthly * 12),
  };
}
