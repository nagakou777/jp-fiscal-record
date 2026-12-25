// データのバリデーション。エラーが1件でもあれば終了コード1。
// 使い方：node scripts/validate.mjs [データのフォルダ。省略時は data]
//
// 検査を足す・変えたいとき：
//   事例の中身の検査 → checkCase
//   CSV の検査       → checkCsv
//   グラフの登録     → checkCharts
//   データセット     → checkDatasets
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { parse as parseCsv } from 'csv-parse/sync';
import { caseSchema, datasetSchema, chartSchema, categorySchema, changeSchema, DATE_RE, PRIMARY_TYPES } from './schema.mjs';

export function validate(dataDir) {
  const errors = [];
  const err = (file, msg) => errors.push(`${path.relative(process.cwd(), file)}: ${msg}`);

  const readYaml = (file) => {
    try { return parseYaml(fs.readFileSync(file, 'utf8')); }
    catch (e) { err(file, `YAML を読めない（${e.message.split('\n')[0]}）`); return null; }
  };
  const zodErrors = (file, result) => {
    for (const i of result.error.issues) err(file, `${i.path.join('.') || '(全体)'}: ${i.message}`);
  };

  const datasets = checkDatasets(path.join(dataDir, 'SOURCES.yaml'));
  const categories = checkCategories(path.join(dataDir, 'categories.yaml'));
  checkCharts(path.join(dataDir, 'charts.yaml'));
  // 行政事業レビューの取り込み結果（無ければ ID の検査はしない）
  const rsFile = path.join(dataDir, 'rs', 'projects.json');
  const rsIds = fs.existsSync(rsFile) ? new Set(JSON.parse(fs.readFileSync(rsFile, 'utf8')).map((p) => String(p.id))) : null;

  // 支出先の会社の名前と法人番号が残っていないか（scripts/mask_payees.py で記号に替える決まり）
  if (fs.existsSync(rsFile)) {
    for (const p of JSON.parse(fs.readFileSync(rsFile, 'utf8'))) for (const b of p.blocks ?? []) {
      for (const x of [b, ...(b.payees ?? [])]) {
        if (/株式会|有限会社|合同会社|社団法人|財団法人|\(株\)/.test(x.name) || x.corporate_number) err(rsFile, `事業 ${p.id}: 支出先の名前が伏せられていない（${x.name}）`);
      }
    }
  }

  const casesDir = path.join(dataDir, 'cases');
  if (fs.existsSync(casesDir)) {
    for (const f of fs.readdirSync(casesDir).filter((n) => n.endsWith('.yaml')).sort()) {
      checkCase(path.join(casesDir, f));
    }
  }
  checkChanges(path.join(dataDir, 'changes.yaml'), casesDir);
  const paramsDir = path.join(dataDir, 'params');
  if (fs.existsSync(paramsDir)) {
    for (const f of fs.readdirSync(paramsDir).filter((n) => /^\d{4}\.yaml$/.test(n)).sort()) checkParams(path.join(paramsDir, f));
  }
  for (const dir of ['rates', 'params', 'burden', 'flow', 'revenue']) {
    const d = path.join(dataDir, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((n) => n.endsWith('.csv')).sort()) checkCsv(path.join(d, f));
  }
  return errors;

  function checkDatasets(file) {
    const ids = new Map();
    const raw = fs.existsSync(file) ? readYaml(file) : [];
    for (const [n, d] of (raw ?? []).entries()) {
      const r = datasetSchema.safeParse(d);
      if (!r.success) { zodErrors(`${file}#${n}`, r); continue; }
      if (ids.has(r.data.id)) err(file, `id が重複：${r.data.id}`);
      if (r.data.status === '取得済み') {
        for (const k of ['accessed', 'sha256', 'processing']) {
          if (!r.data[k]) err(file, `${r.data.id}: 取得済みなのに ${k} が無い`);
        }
      }
      ids.set(r.data.id, r.data);
    }
    return ids;
  }

  // 訂正には前後の内容が要る（黙って書き換えない）。case_id は実在する事例
  function checkChanges(file, casesDir) {
    if (!fs.existsSync(file)) return;
    const ids = new Set(fs.existsSync(casesDir) ? fs.readdirSync(casesDir).filter((n) => n.endsWith('.yaml')).map((n) => n.replace(/\.yaml$/, '')) : []);
    for (const [n, c] of (readYaml(file) ?? []).entries()) {
      const r = changeSchema.safeParse(c);
      if (!r.success) { zodErrors(`${file}#${n}`, r); continue; }
      if (r.data.kind === '訂正' && (!r.data.before || !r.data.after)) err(file, `#${n}: 訂正には before と after（訂正の前後の内容）が要る`);
      if (r.data.case_id && !ids.has(r.data.case_id)) err(file, `#${n}: 事例 ${r.data.case_id} が無い`);
    }
  }

  function checkCategories(file) {
    const ids = new Set();
    for (const c of readYaml(file) ?? []) {
      const r = categorySchema.safeParse(c);
      if (!r.success) zodErrors(file, r); else ids.add(r.data.id);
    }
    return ids;
  }

  function checkCharts(file) {
    if (!fs.existsSync(file)) return;
    for (const [n, c] of (readYaml(file) ?? []).entries()) {
      const r = chartSchema.safeParse(c);
      if (!r.success) { zodErrors(`${file}#${n}`, r); continue; }
      for (const id of r.data.source_ids) {
        const ds = datasets.get(id);
        if (!ds) err(file, `${r.data.id}: 出典 ${id} が SOURCES.yaml に無い`);
        else if (ds.status !== '取得済み') err(file, `${r.data.id}: 出典 ${id} はまだ取得していない（取得日が表示できない）`);
      }
      for (const f of r.data.data_files) {
        if (!fs.existsSync(path.join(dataDir, f))) err(file, `${r.data.id}: データの CSV ${f} が data/ に無い`);
      }
    }
  }

  function checkCase(file) {
    const raw = readYaml(file);
    if (!raw) return;
    const r = caseSchema.safeParse(raw);
    if (!r.success) { zodErrors(file, r); return; }
    const c = r.data;

    if (path.basename(file, '.yaml') !== c.id) err(file, `ファイル名と id が違う（${c.id}）`);
    for (const cat of c.category) if (!categories.has(cat)) err(file, `category ${cat} が categories.yaml に無い`);

    // 出典の参照切れ
    const srcIds = new Set();
    for (const s of c.sources) {
      if (srcIds.has(s.id)) err(file, `出典の id が重複：${s.id}`);
      srcIds.add(s.id);
      if (s.url && !s.accessed) err(file, `出典 ${s.id}: URL があるのに取得日（accessed）が無い`);
    }
    const refs = [];
    const block = (where, b) => {
      for (const id of b.source_ids) refs.push([where, id]);
      // 出典のない記述
      if (b.text && b.text.trim() && b.source_ids.length === 0) err(file, `${where}: 出典のない記述`);
    };
    block('summary', { text: null, source_ids: c.summary_source_ids });
    if (c.periods) {
      for (const id of c.periods.source_ids) refs.push(['periods', id]);
      if (!c.periods.source_ids.length) err(file, 'periods: 期間の図に出典が無い');
      for (const r of c.periods.rows) for (const bar of r.bars) if (bar.to != null && bar.to < bar.from) err(file, `periods: ${r.label} の期間が逆（${bar.from}〜${bar.to}）`);
    }
    if (c.hook) {
      for (const id of c.hook.source_ids) refs.push(['hook', id]);
      if (!c.hook.source_ids.length) err(file, 'hook: トップのカードに出典が無い');
    }
    if (/\d/.test(c.summary) && c.summary_source_ids.length === 0) err(file, 'summary: 数字があるのに出典（summary_source_ids）が無い');
    block('original_claim', c.original_claim);
    block('current_state', c.current_state);
    block('government_rationale', c.government_rationale);
    c.criticisms.forEach((b, i) => block(`criticisms[${i}]`, b));
    c.timeline.forEach((t, i) => {
      for (const id of t.source_ids) refs.push([`timeline[${i}]`, id]);
      if (t.source_ids.length === 0) err(file, `timeline[${i}] ${t.date}: 出典のない出来事`);
    });
    c.legal_basis.forEach((lb, i) => lb.revisions.forEach((rv, j) => {
      for (const id of rv.source_ids) refs.push([`legal_basis[${i}].revisions[${j}]`, id]);
    }));
    // 給付金の数字：金額があれば出典が要る
    for (const [bi, b] of [c.benefit, ...c.benefit_rounds].filter(Boolean).entries()) {
      for (const id of b.budget.source_ids) refs.push(['benefit.budget', id]);
      if ((b.budget.payment_yen != null || b.budget.admin_cost_yen != null) && !b.budget.source_ids.length) err(file, 'benefit.budget: 金額があるのに出典が無い');
      if (b.paid) {
        for (const id of b.paid.source_ids) refs.push(['benefit.paid', id]);
        if (!b.paid.source_ids.length) err(file, 'benefit.paid: 出典が無い');
      }
      if (b.paid?.admin_source_ids) for (const id of b.paid.admin_source_ids) refs.push(['benefit.paid.admin', id]);
      if (b.paid?.admin_cost_yen != null && !b.paid.admin_source_ids?.length) err(file, `benefit[${bi}].paid: 事務費の執行額に出典が無い`);
      block('benefit.lead_time', b.lead_time);
      if (c.side !== 'spending') err(file, 'benefit は支出側（side: spending）の事例だけに書く');
    }
    // 行政事業レビューの事業ID：取り込み済みのデータ（data/rs/projects.json）にあるか
    if (rsIds && c.rs_project_ids.length) {
      for (const id of c.rs_project_ids) if (!rsIds.has(String(id))) err(file, `rs_project_ids: ${id} が data/rs/projects.json に無い（scripts/import-rs.py を流し直す）`);
    }
    const accFile = path.join(dataDir, 'rs', 'accounts.json');
    if (c.rs_accounts.length && fs.existsSync(accFile)) {
      const accs = new Set(JSON.parse(fs.readFileSync(accFile, 'utf8')).map((a) => a.account));
      for (const a of c.rs_accounts) if (!accs.has(a)) err(file, `rs_accounts: ${a} が data/rs/accounts.json に無い（scripts/import-rs.py を流し直す）`);
    }
    for (const [where, id] of refs) if (!srcIds.has(id)) err(file, `${where}: 出典 ${id} が sources に無い（参照切れ）`);

    // 政府側の説明：本文か「確認できなかった」の記録のどちらか
    const gr = c.government_rationale;
    if (!(gr.text && gr.text.trim()) && !gr.not_found) {
      err(file, 'government_rationale: 政府側の説明も、「確認できなかった」の記録（not_found）も無い');
    }

    // 「現在」の記述には確認日
    if (c.current_state.text && !c.current_state.as_of) err(file, 'current_state: 確認日（as_of）が無い');
    // 予定の事例には確認日
    if (c.status.startsWith('予定') && !c.current_state.as_of) err(file, `status が ${c.status} なのに確認日（current_state.as_of）が無い`);

    // 本文に「確かめていない」と書いた事例には open_points が要る（画面で「一部未確認」と出すため）
    const body = [c.summary, c.original_claim.text, c.current_state.text, c.government_rationale.text, ...c.criticisms.map((x) => x.text),
      ...[c.benefit, ...c.benefit_rounds].filter(Boolean).flatMap((b) => [b.lead_time.text, b.paid?.admin_note])].filter(Boolean).join('\n');
    if (/確かめていない|未確認|まだ行っていない/.test(body) && !c.open_points.length) err(file, '本文に「まだ確かめていない」とあるのに open_points が無い');

    // 確認済みなら、一次資料の出典（URL と取得日つき）が要る
    if (c.verification === '確認済み') {
      const ok = c.sources.some((s) => PRIMARY_TYPES.includes(s.type) && s.url && s.accessed);
      if (!ok) err(file, '確認済みなのに、URL と取得日のある一次資料の出典が無い');
    }

    // 根拠条文（16-3）：施行日は公布日以後、期限の改正は年表に同じ日付の出来事
    const dates = new Set(c.timeline.map((t) => t.date));
    c.legal_basis.forEach((lb, i) => lb.revisions.forEach((rv, j) => {
      if (rv.promulgated && rv.effective && rv.effective < rv.promulgated) {
        err(file, `legal_basis[${i}].revisions[${j}]: 施行日が公布日より前`);
      }
      if (lb.role === '期限' && rv.effective && !dates.has(rv.effective)) {
        err(file, `legal_basis[${i}].revisions[${j}]: 期限の改正（施行 ${rv.effective}）と同じ日付の出来事が年表に無い`);
      }
    }));
  }

  // 計算機のパラメータ（data/params/YYYY.yaml）：決まった区分に出典（source）があり、出典が SOURCES.yaml にあること
  function checkParams(file) {
    let p;
    try { p = readYaml(file); } catch (e) { err(file, `YAML を読めない（${e.message}）`); return; }
    if (`${p?.year}.yaml` !== path.basename(file)) err(file, 'year がファイル名と違う');
    const need = [
      ['income_tax', ['employment_deduction', 'basic_deduction', 'spouse', 'dependents', 'rates']],
      ['social_insurance.employee', ['health', 'care', 'pension', 'employment']],
    ];
    for (const [base, keys] of need) {
      const o = base.split('.').reduce((a, k) => a?.[k], p);
      if (!o) { err(file, `${base} が無い`); continue; }
      for (const k of keys) if (!o[k]?.source?.length) err(file, `${base}.${k}: 出典（source）が無い`);
    }
    if (!p?.resident_tax?.source?.length) err(file, 'resident_tax: 出典（source）が無い');
    for (const s of p?.income_tax?.surtaxes ?? []) if (!s.source?.length) err(file, `付加税 ${s.name}: 出典が無い`);
    (function walk(o, where) {
      if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${where}[${i}]`));
      if (!o || typeof o !== 'object') return;
      for (const id of o.source ?? []) if (!datasets.has(id)) err(file, `${where}: 出典 ${id} が SOURCES.yaml に無い（参照切れ）`);
      for (const [k, v] of Object.entries(o)) if (k !== 'source') walk(v, where ? `${where}.${k}` : k);
    })(p, '');
  }

  function checkCsv(file) {
    let rows;
    try { rows = parseCsv(fs.readFileSync(file, 'utf8'), { columns: true, skip_empty_lines: true, trim: true, comment: '#' }); }
    catch (e) { err(file, `CSV を読めない（${e.message}）`); return; }
    rows.forEach((row, i) => {
      const line = `${i + 2}行目`;
      if (!('source_id' in row)) { if (i === 0) err(file, 'source_id の列が無い'); return; }
      // 出典が複数のときは ; で区切る（例：ds-egov-shohizei-ho;ds-kokkai-19881224-053）
      const ids = (row.source_id ?? '').split(';').map((s) => s.trim()).filter(Boolean);
      if (!ids.length) err(file, `${line}: 出典（source_id）が無い`);
      for (const id of ids) {
        if (!datasets.has(id)) err(file, `${line}: 出典 ${id} が SOURCES.yaml に無い（参照切れ）`);
      }
      // ほかの出典の列（例：boundary_source_id）も参照切れを見る
      for (const [k, v] of Object.entries(row)) {
        if (k !== 'source_id' && k.endsWith('_source_id') && v && !datasets.has(v)) err(file, `${line}: ${k} の ${v} が SOURCES.yaml に無い（参照切れ）`);
      }
      for (const k of ['effective_date', 'effective_year', 'fiscal_year']) {
        if (k in row && !DATE_RE.test(row[k])) err(file, `${line}: ${k} の書式が違う（${row[k]}）`);
      }
    });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] ?? 'data';
  const errors = validate(dir);
  if (errors.length) {
    console.error(`エラー ${errors.length} 件`);
    for (const e of errors) console.error(`- ${e}`);
    process.exit(1);
  }
  console.log('エラーなし');
}
