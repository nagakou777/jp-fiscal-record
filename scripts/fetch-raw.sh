#!/bin/sh
# SOURCES.yaml の「取得済み」の資料を raw/ に取り直し、sha256 を表示する（raw/ は Git に入れない）。
# 資料を足すときは、下の一覧に「ファイル名 URL」を1行足し、SOURCES.yaml の sha256 と照らす。
# 国会会議録 API への連続アクセスを避けるため、1件ごとに3秒あける。
set -eu
cd "$(dirname "$0")/.."
mkdir -p raw
while read -r name url; do
  [ -z "$name" ] && continue
  case "$name" in \#*) continue ;; esac
  curl -sSf -m 120 -A "Mozilla/5.0" -o "raw/$name" "$url"
  sha256sum "raw/$name"
  sleep 3
done <<'LIST'
mof-income-tax-rate-structure.pdf https://www.mof.go.jp/tax_policy/summary/income/b02_2.pdf
egov-shohizei-ho-20191001.json https://laws.e-gov.go.jp/api/2/law_data/363AC0000000108_20191001_431AC0000000006?response_format=json&law_full_text_format=json
egov-shohizei-ho-20180410.json https://laws.e-gov.go.jp/api/2/law_data/363AC0000000108_20180410_430AC0000000007?response_format=json&law_full_text_format=json
egov-shohizei-ho-20261101.json https://laws.e-gov.go.jp/api/2/law_data/363AC0000000108_20261101_507AC0000000013?response_format=json&law_full_text_format=json
egov-chihozei-ho-20191001.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20191001_431AC0000000002?response_format=json&law_full_text_format=json
egov-chihozei-ho-20190914.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20190914_501AC0000000037?response_format=json&law_full_text_format=json
egov-fukko-zaigen-20261201.json https://laws.e-gov.go.jp/api/2/law_data/423AC0000000117_20261201_508AC0000000012?response_format=json&law_full_text_format=json
egov-fukko-zaigen-20270101.json https://laws.e-gov.go.jp/api/2/law_data/423AC0000000117_20270101_508AC0000000012?response_format=json&law_full_text_format=json
egov-boei-zaigen-20270101.json https://laws.e-gov.go.jp/api/2/law_data/505AC0000000069_20270101_508AC0000000012?response_format=json&law_full_text_format=json
shugiin-bill-222-1-text.htm https://www.shugiin.go.jp/internet/itdb_gian.nsf/html/gian/honbun/houan/g22209001.htm
shugiin-bill-222-1-keika.htm https://www.shugiin.go.jp/internet/itdb_gian.nsf/html/gian/keika/1DE342E.htm
kokkai-19881224-053.json https://kokkai.ndl.go.jp/api/speech?issueID=111315254X01619881224&speechNumber=53&recordPacking=json
kokkai-19941111-013.json https://kokkai.ndl.go.jp/api/speech?issueID=113115254X00719941111&speechNumber=13&recordPacking=json
kokkai-19840330-073.json https://kokkai.ndl.go.jp/api/speech?issueID=110114629X00819840330&speechNumber=73&recordPacking=json
mof-corporate-tax-rate-history.pdf https://www.mof.go.jp/tax_policy/summary/corporation/082.pdf
mof-inheritance-deduction-history.pdf https://www.mof.go.jp/tax_policy/summary/property/142.pdf
mof-inheritance-rate-structure.pdf https://www.mof.go.jp/tax_policy/summary/property/146.pdf
egov-hojinzei-ho-20261001.json https://laws.e-gov.go.jp/api/2/law_data/340AC0000000034_20261001_508AC0000000012?response_format=json&law_full_text_format=json
egov-sozokuzei-ho-20260401.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000073_20260401_506AC0000000008?response_format=json&law_full_text_format=json
egov-chihozei-ho-20261124.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20261124_508AC0000000002?response_format=json&law_full_text_format=json
egov-kosei-nenkin-ho-20261201.json https://laws.e-gov.go.jp/api/2/law_data/329AC0000000115_20261201_507AC0000000074?response_format=json&law_full_text_format=json
mof-national-burden-ratio-fy2026.pdf https://www.mof.go.jp/policy/budget/topics/futanritsu/sy202603a.pdf
mof-budget-fy2026-gaisan.pdf https://www.mof.go.jp/policy/budget/budger_workflow/budget/fy2026/seifuan2026/03.pdf
mof-basic-data-202604-tax.pdf https://www.mof.go.jp/policy/budget/fiscal_condition/basic_data/202604/sy202604c.pdf
mof-basic-data-202604-bonds.pdf https://www.mof.go.jp/policy/budget/fiscal_condition/basic_data/202604/sy202604f.pdf
mof-tax-revenue-by-item.xls https://www.mof.go.jp/tax_policy/summary/condition/zeisyu.xls
egov-shotokuzei-ho-20200101.json https://laws.e-gov.go.jp/api/2/law_data/340AC0000000033_20200101_430AC0000000007?response_format=json&law_full_text_format=json
egov-shotokuzei-ho-20261201.json https://laws.e-gov.go.jp/api/2/law_data/340AC0000000033_20261201_508AC0000000012?response_format=json&law_full_text_format=json
egov-sotokuho-20261201.json https://laws.e-gov.go.jp/api/2/law_data/332AC0000000026_20261201_508AC0000000012?response_format=json&law_full_text_format=json
egov-chihozei-ho-20210401.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20210401_503AC1000000019?response_format=json&law_full_text_format=json
egov-chihozei-ho-20270416.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20270416_508AC0000000059?response_format=json&law_full_text_format=json
egov-fukko-chihozei-tokurei.json https://laws.e-gov.go.jp/api/2/law_data/423AC0000000118_20111202_000000000000000?response_format=json&law_full_text_format=json
egov-shinrin-kankyozei-ho-20260401.json https://laws.e-gov.go.jp/api/2/law_data/431AC0000000003_20260401_508AC0000000002?response_format=json&law_full_text_format=json
egov-kenko-hoken-ho-20200401.json https://laws.e-gov.go.jp/api/2/law_data/211AC0000000070_20200401_502AC0000000008?response_format=json&law_full_text_format=json
egov-kenko-hoken-ho-20261001.json https://laws.e-gov.go.jp/api/2/law_data/211AC0000000070_20261001_507AC0000000087?response_format=json&law_full_text_format=json
egov-kosei-nenkin-ho-20200401.json https://laws.e-gov.go.jp/api/2/law_data/329AC0000000115_20200401_502AC0000000008?response_format=json&law_full_text_format=json
kyokai-kenpo-rates-fy2020.htm https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r02/index.html
kyokai-kenpo-rates-fy2026.htm https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r08/index.html
nenkin-kosei-premium-table-fy2026.pdf https://www.nenkin.go.jp/service/kounen/hokenryo/ryogaku/ryogakuhyo/20200825.files/R08ryougaku.pdf
mhlw-koyo-rate-fy2020.pdf https://jsite.mhlw.go.jp/kumamoto-roudoukyoku/content/contents/000636186.pdf
mhlw-koyo-rate-fy2026.pdf https://www.mhlw.go.jp/content/001692566.pdf
nenkin-kokunen-premium-history.htm https://www.nenkin.go.jp/service/kokunen/hokenryo/hensen.html
egov-sotokuho-20200101.json https://laws.e-gov.go.jp/api/2/law_data/332AC0000000026_20200101_501AC0000000016?response_format=json&law_full_text_format=json
zeicho-20101109-income-tax-1.pdf https://www.cao.go.jp/zei-cho/history/2009-2012/gijiroku/zeicho/2010/__icsFiles/afieldfile/2010/11/24/22zen8kai3-1.pdf
zeicho-20101109-income-tax-2.pdf https://www.cao.go.jp/zei-cho/history/2009-2012/gijiroku/zeicho/2010/__icsFiles/afieldfile/2010/11/24/22zen8kai3-2.pdf
zeicho-20101109-resident-tax.pdf https://www.cao.go.jp/zei-cho/history/2009-2012/gijiroku/zeicho/2010/__icsFiles/afieldfile/2010/11/24/22zen8kai4.pdf
zeicho-2000-kintowari.html https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/p151.html
soumu-h16-chihozei-kaisei.html https://www.soumu.go.jp/news/031224b.html
kyokai-kenpo-premium-fy2010.htm https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/premium_prefectures/h22/index.html
mhlw-koyo-rate-fy2010.pdf https://www.mhlw.go.jp/bunya/koyou/koyouhoken11/dl/05.pdf
nenkin-kosei-grade-history.pdf https://www.nenkin.go.jp/service/kounen/hokenryo/ryogaku/20140710.files/standard_insurance_2.pdf
mhlw-maikin-long-term-t7.xls https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032189720&fileKind=4
stat-kakei-2010-t2.xls https://www.e-stat.go.jp/stat-search/file-download?statInfId=000009797166&fileKind=0
stat-kakei-2020-t2.xls https://www.e-stat.go.jp/stat-search/file-download?statInfId=000032106558&fileKind=4
stat-kakei-2025-t2.xlsx https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040424627&fileKind=4
stat-kakei-2025-bounds.xlsx https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040424641&fileKind=4
zeicho-2000-honbun.html https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/zeicho.html
zeicho-2000-p093.gif https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/img/p093.gif
zeicho-2000-p096.gif https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/img/p096.gif
zeicho-2000-p098.gif https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/img/p098.gif
zeicho-2000-p103a.html https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/p103a.html
zeicho-2000-p103b.html https://www.cao.go.jp/zei-cho/history/1996-2009/etc/2000/p103b.html
kokkai-19911217-063.json https://kokkai.ndl.go.jp/api/speech?issueID=112214889X00219911217&speechNumber=63&recordPacking=json
kokkai-19970523-005.json https://kokkai.ndl.go.jp/api/speech?issueID=114015254X02719970523&speechNumber=5&recordPacking=json
kokkai-20020625-003.json https://kokkai.ndl.go.jp/api/speech?issueID=115414260X01420020625&speechNumber=3&recordPacking=json
kokkai-20000203-068.json https://kokkai.ndl.go.jp/api/speech?issueID=114714333X00120000203&speechNumber=68&recordPacking=json
kyokai-kenpo-rate-history-2024.html https://web.archive.org/web/20240703034313id_/https://www.kyoukaikenpo.or.jp/g7/cat330/hokenryouritunohennsenn/
sia-2001-ki08.htm https://web.archive.org/web/20010221231852id_/http://www.sia.go.jp:80/outline/iryo/kiso/ki08.htm
mhlw-koyo-genjo-20250123.pdf https://www.mhlw.go.jp/content/11601000/001381942.pdf
egov-chihozei-ho-20180101.json https://laws.e-gov.go.jp/api/2/law_data/325AC0000000226_20180101_429AC0000000002?response_format=json&law_full_text_format=json
nenkin-kosei-rate-history.pdf https://www.nenkin.go.jp/service/kounen/hokenryo/ryogaku/20140710.files/kouseinennkinnhokennryourituhyou.pdf
kyokai-kenpo-rate-history-2024.html https://web.archive.org/web/20240703034313/https://www.kyoukaikenpo.or.jp/g7/cat330/hokenryouritunohennsenn/
kyokai-kenpo-care-rate-2026.htm https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/002
kokkai-20260514-333.json https://kokkai.ndl.go.jp/api/speech?issueID=122114260X00520260514&speechNumber=333&recordPacking=json
jbaudit-r05-supplementary-budget.htm https://report.jbaudit.go.jp/org/r05/2023-r05-0546-0.htm
mof-basic-data-202604-initial.pdf https://www.mof.go.jp/policy/budget/fiscal_condition/basic_data/202604/sy202604d.pdf
mof-zaisei-stat-19b.xlsx https://www.mof.go.jp/policy/budget/reference/statistics/19b.xlsx
mof-zaisei-stat-15.xlsx https://www.mof.go.jp/policy/budget/reference/statistics/15.xlsx
kokkai-20241212-010.json https://kokkai.ndl.go.jp/api/speech?issueID=121605254X00620241212&speechNumber=10&recordPacking=json
kokkai-20251211-006.json https://kokkai.ndl.go.jp/api/speech?issueID=121905254X00820251211&speechNumber=6&recordPacking=json
kokkai-20260604-006.json https://kokkai.ndl.go.jp/api/speech?issueID=122105254X02320260604&speechNumber=6&recordPacking=json
jbaudit-20230915-reserve-zenbun.pdf https://report.jbaudit.go.jp/org/pdf/050915_zenbun.pdf
mof-kessan-setsumei-r04.pdf https://www.mof.go.jp/policy/budget/budger_workflow/account/fy2022/kessan_04_zenntaibann.pdf
mof-kessan-setsumei-r05.pdf https://www.mof.go.jp/policy/budget/budger_workflow/account/fy2023/kessan_05_zenntaibann.pdf
mof-kessan-setsumei-r06.pdf https://www.mof.go.jp/policy/budget/budger_workflow/account/fy2024/kessan_06_zenntaibann.pdf
mof-kessan-setsumei-r07.pdf https://www.mof.go.jp/policy/budget/budger_workflow/account/fy2025/kessan_07_zenntaibann.pdf
mof-zaiseishi-h1-12-4-2-7.pdf https://www.mof.go.jp/pri/publication/policy_history/series/h1-12/4_2_7.pdf
kokkai-19740306-005.json https://kokkai.ndl.go.jp/api/speech?issueID=107215254X01219740306&speechNumber=5&recordPacking=json
kokkai-19760329-009.json https://kokkai.ndl.go.jp/api/speech?issueID=107704629X00419760329&speechNumber=9&recordPacking=json
kokkai-19790221-002.json https://kokkai.ndl.go.jp/api/speech?issueID=108704629X00519790221&speechNumber=2&recordPacking=json
kokkai-20080516-112.json https://kokkai.ndl.go.jp/api/speech?issueID=116914103X00720080516&speechNumber=112&recordPacking=json
egov-sochi-20251205.json https://laws.e-gov.go.jp/api/2/law_data/332AC0000000026_20251205_507AC1000000081?response_format=json&law_full_text_format=json
egov-sochi-20251231.json https://laws.e-gov.go.jp/api/2/law_data/332AC0000000026_20251231_507AC1000000081?response_format=json&law_full_text_format=json
egov-kihatsuyu-zei-20260525.json https://laws.e-gov.go.jp/api/2/law_data/332AC0000000055_20260525_506AC0000000052?response_format=json&law_full_text_format=json
egov-chiho-kihatsuyu-20260401.json https://laws.e-gov.go.jp/api/2/law_data/330AC0000000104_20260401_508AC0000000012?response_format=json&law_full_text_format=json
egov-shohizei-shien-20270401.json https://laws.e-gov.go.jp/api/2/law_data/508AC0000000102_20270401_000000000000000?response_format=json&law_full_text_format=json
sangiin-bill-222-1.htm https://www.sangiin.go.jp/japanese/joho1/kousei/gian/222/meisai/m222080222001.htm
kokkai-20260313-026.json https://kokkai.ndl.go.jp/api/speech?issueID=122105254X00620260313&speechNumber=26&recordPacking=json
kokkai-20260407-005.json https://kokkai.ndl.go.jp/api/speech?issueID=122115254X00820260407&speechNumber=5&recordPacking=json
kokkai-20260407-020.json https://kokkai.ndl.go.jp/api/speech?issueID=122115254X00820260407&speechNumber=20&recordPacking=json
mof-budget-fy2027-gaisan.pdf https://www.mof.go.jp/policy/budget/budger_workflow/budget/fy2027/seifuan2027/03.pdf
mof-budget-fy2027-point.pdf https://www.mof.go.jp/policy/budget/budger_workflow/budget/fy2027/seifuan2027/01.pdf
mof-budget-fy2026-hosei2.pdf https://www.mof.go.jp/policy/budget/budger_workflow/budget/fy2026/hosei261225b.pdf
LIST
