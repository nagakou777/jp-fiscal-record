// データの型の定義。サイト（Astro）とバリデーションの両方がここを使う。
// 項目を足す・変えるときは、このファイルと README の「データの置き場所」を一緒に直す。
import { z } from 'zod';

// 日付は文字列。"1974" / "2025-12" / "2025-12-31" / "FY2009"（年度）
export const DATE_RE = /^(\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?|FY\d{4})$/;
const dateStr = z.string().regex(DATE_RE, '日付の書式が違う（"1974" "2025-12" "2025-12-31" "FY2009" のいずれか）');
const dayStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日付は "YYYY-MM-DD"');

// 公的機関：国の役所ではない公的な機関（協会けんぽなどの公法人）。政党資料：与党・野党の文書。政府の決定ではないので、一次資料に数えない
export const PRIMARY_TYPES = ['法律', '政府資料', '国会会議録', '会計検査院', '統計', '公的機関'];
export const SOURCE_TYPES = [...PRIMARY_TYPES, '政党資料', '報道', 'シンクタンク', '地方自治体'];
export const STATUSES = ['継続中', '終了', '廃止', '変更済み', '予定(法案)', '予定(成立済み・未施行)', '廃案'];
export const BILL_STATUSES = ['提出', '衆院可決', '参院可決', '成立', '公布', '施行', '修正可決', '継続審議', '廃案', '撤回'];
export const ROLES = ['期限', '税率', '使途', '対象', '創設', '廃止', 'その他'];

const sourceIds = z.array(z.string()).default([]);

// 本文の1か所（事実・説明・指摘）。text が空なら未記入、text があれば source_ids が要る（validate.mjs で検査）
const textBlock = z.object({
  text: z.string().nullable().default(null),
  source_ids: sourceIds,
});

const source = z.object({
  id: z.string().regex(/^s\d+$/, '事例の出典の id は s1, s2, …'),
  type: z.enum(SOURCE_TYPES),
  publisher: z.string().nullable(),
  title: z.string().nullable(),
  date: dateStr.nullable(),
  url: z.string().url().nullable(),
  accessed: dayStr.nullable(),
  archive_url: z.string().url().nullable().default(null),
});

const revision = z.object({
  amending_law: z.string().nullable(),
  amending_law_number: z.string().nullable(),
  promulgated: dayStr.nullable(),
  effective: dayStr.nullable(),
  before: z.string().nullable(),
  after: z.string().nullable(),
  summary: z.string().nullable(),
  diff_url: z.string().url().nullable().default(null),
  source_ids: sourceIds,
});

const legalBasis = z.object({
  law_id: z.string().nullable(),
  law_title: z.string().nullable(),
  law_number: z.string().nullable(),
  article: z.string().nullable(),
  role: z.enum(ROLES),
  revisions: z.array(revision).default([]),
});

// 金額は円。事務費率は src/lib/data.mjs の adminCostRatio() だけで計算する（事務費 ÷ 給付額。同じ種類の数字どうし）
const yen = z.number().int().nonnegative().nullable();
const benefitSchema = z.object({
  name: z.string().min(1),
  fiscal_year: dateStr,
  target: z.string().min(1),
  amount_per: z.string().min(1), // 例 "1人10万円"
  budget: z.object({ kind: z.enum(['予算', '執行']), payment_yen: yen, admin_cost_yen: yen, source_ids: sourceIds }),
  // admin_cost_yen：実際に使った事務費（執行）。分かったときだけ。出典は admin_source_ids
  paid: z.object({ amount_yen: yen, as_of: dayStr, source_ids: sourceIds,
    admin_cost_yen: yen.optional(), admin_note: z.string().optional(), admin_source_ids: sourceIds.optional() }).nullable().default(null),
  lead_time: textBlock, // 支給開始までの期間。分からなければ text を null
}).strict();

export const caseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  summary: z.string().min(1),
  summary_source_ids: sourceIds, // 一行要約の数字の出典
  side: z.enum(['tax', 'spending']),
  category: z.array(z.string()).min(1),
  tax_type: z.string().nullable().default(null),
  status: z.enum(STATUSES),
  bill_status: z.enum(BILL_STATUSES).nullable().default(null),
  verification: z.enum(['確認済み', '要検証']),
  reviewed_by_human: z.boolean(),
  // 本文に「まだ確かめていない」と書いた点（短い言葉で）。1つでもあれば、画面に「一部未確認」と出す
  open_points: z.array(z.string().min(1)).default([]),
  original_claim: textBlock,
  current_state: textBlock.extend({ as_of: dayStr.nullable().default(null) }),
  // 政府側の説明。見つからないときは text を空にし、not_found に調べた日と資料を書く
  government_rationale: textBlock.extend({
    not_found: z.object({ checked_on: dayStr, searched: z.string().min(1) }).nullable().default(null),
  }),
  criticisms: z.array(textBlock).default([]),
  timeline: z.array(z.object({ date: dateStr, event: z.string().min(1), source_ids: sourceIds })).default([]),
  legal_basis: z.array(legalBasis).default([]),
  rs_project_ids: z.array(z.string()).default([]),
  // 特別会計の勘定（「会計/勘定」。勘定が無ければ「会計/」）。使途が法律で決まっている税・負担金だけに付ける
  rs_accounts: z.array(z.string()).default([]),
  // rs_accounts の会計に入る税・負担金の徴収が始まった年度。これより前の年度の数字があるときだけ、「徴収が始まる前」の注記を出す
  rs_levy_start: z.number().int().nullable().default(null),
  // 予算事業の支出先の上に出す注意（事例の指摘と、下に出る支出先が別の会社のときなど）
  rs_note: z.string().nullable().default(null),
  // 給付金の数字（給付金ページの比較表）。給付金でない事例は null
  benefit: benefitSchema.nullable().default(null),
  // 同じ事例で何回も給付したとき（例：住民税非課税世帯への給付）、2回目以降を回ごとに書く。比較表には1回ずつ並ぶ
  benefit_rounds: z.array(benefitSchema).default([]),
  // 期間の図（当初の説明・計画の期間と、実際の期間を横の帯で並べる）。to が null は「続いている／終わりが決まっていない」
  periods: z.object({
    title: z.string().min(1),
    note: z.string().nullable().default(null),
    rows: z.array(z.object({
      label: z.string().min(1),
      bars: z.array(z.object({
        from: z.number().int(), to: z.number().int().nullable(),
        kind: z.enum(['説明', '実際', '予定']), text: z.string().min(1),
      }).strict()).min(1),
    }).strict()).min(1),
    source_ids: sourceIds,
  }).strict().nullable().default(null),
  // トップの「説明と実態」のカード（当初の説明 → 実際）。数字は事例の本文と同じ出典で確かめたものだけ。無い事例は null
  hook: z.object({
    label: z.string().min(1),
    order: z.number().int(), // トップでの並び（小さいほど先）
    // heading は数字の上の小見出し（省略すると「当初の説明」「実際」）
    before: z.object({ heading: z.string().default('当初の説明'), value: z.string().min(1), caption: z.string().min(1) }).strict(),
    after: z.object({ heading: z.string().default('実際'), value: z.string().min(1), caption: z.string().min(1) }).strict(),
    source_ids: sourceIds,
  }).strict().nullable().default(null),
  sources: z.array(source).default([]),
  last_checked: dayStr,
}).strict();

export const datasetSchema = z.object({
  id: z.string().regex(/^ds-[a-z0-9-]+$/),
  name: z.string().min(1),
  publisher: z.string().min(1),
  url: z.string().url(),
  status: z.enum(['予定', '取得済み']),
  accessed: dayStr.nullable(),
  license: z.string().min(1),
  license_url: z.string().url().nullable(),
  attribution: z.string().min(1),
  notes: z.string().nullable().default(null),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  processing: z.string().nullable(),
}).strict();

// グラフ・表の登録（data/charts.yaml）。ここに無いグラフはサイトで描けない（src の部品が検査する）
// 訂正・更新の記録（data/changes.yaml。決まりは /about の訂正方針）。/about の更新履歴と、事例のページの訂正の枠・変更の記録に出す。
// 書く場合：数字・日付・事実の誤りを直した（訂正）、新しい事実を足した・状態が変わった（更新）。
// 書かない場合：誤字・言い回し・見た目だけの変更、リンク切れの直し（git の履歴で追える）。
export const changeSchema = z.object({
  date: dayStr,
  kind: z.enum(['訂正', '更新']),
  case_id: z.string().nullable().default(null), // サイト全体の変更は null
  text: z.string().min(1),                     // 何を直した・足したか
  before: z.string().nullable().default(null), // 訂正の前（訂正では必須）
  after: z.string().nullable().default(null),  // 訂正の後（訂正では必須）
}).strict();

export const chartSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  // 図の見出し：図から分かることの一文（英国政府の図の指針。数字は図のデータと同じもの）。title は副題になる
  headline: z.string().nullable().default(null),
  page: z.string().min(1),
  source_ids: z.array(z.string()).min(1, 'グラフには出典が要る'),
  processing: z.string().min(1, 'グラフには加工内容が要る'),
  // 図の元データの CSV（data/ からの道のり。例：rates/rates.csv）。図の下に「データ（CSV）」のリンクを出す
  data_files: z.array(z.string().regex(/\.csv$/)).default([]),
}).strict();

export const categorySchema = z.object({
  id: z.string(),
  side: z.enum(['tax', 'spending']),
  label: z.string(),
}).strict();
