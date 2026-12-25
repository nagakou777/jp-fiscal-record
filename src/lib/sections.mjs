// サイトの各ページの「何が分かるか」（トップ・/tax/・/spending/ の入口で使う）。ページを足したらここにも足す。
export const SECTIONS = {
  tax: {
    title: '入ってくるお金（税・保険料）',
    pages: [
      { path: '/tax/cases/', title: '税の事例', q: '期限付きで始まった税や、使い道が決まっていた税は、その後どうなった？' },
      { path: '/tax/rates/', title: '税率の推移', q: '消費税・所得税・法人税・相続税・住民税・年金保険料の率は、いつ、どう変わった？' },
      { path: '/tax/deductions/', title: '控除・保険料の変化', q: '控除や社会保険料が変わって、手取りはどう変わった？' },
      { path: '/tax/revenue/', title: '税収の内訳と見積もり', q: '税収はどの税から入っている？見積もりと実績はどれだけ違った？' },
      { path: '/tax/burden/', title: '国民負担率', q: '税と社会保険料の負担は、所得のどれくらい？' },
      { path: '/calculator/', title: '手取り・負担の計算機', q: '同じ年収でも、2000年・2010年・2020年と今とで、税と保険料はいくら違う？' },
    ],
  },
  spending: {
    title: '出ていくお金（支出）',
    pages: [
      { path: '/spending/flow/', title: '国の予算の大枠', q: '国の一般会計は、何に使われている？借金はいくら？' },
      { path: '/spending/cases/', title: '支出の事例', q: '会計検査院や国会で問題を指摘された支出は？' },
      { path: '/spending/benefits/', title: '給付金の比較表', q: '給付金はいくら配られ、事務費はいくらかかった？' },
      { path: '/spending/subsidies/', title: '価格補助金', q: 'ガソリンや電気・ガスの補助に、いくら使われた？' },
      { path: '/spending/rs/', title: '行政事業レビューのデータ', q: '事例に関係する国の事業の予算と、お金を受け取った先は？' },
    ],
  },
};
