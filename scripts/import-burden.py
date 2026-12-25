#!/usr/bin/env python3
"""財務省「国民負担率（対国民所得比）の推移」の PDF（raw/）から data/burden/burden.csv を作る。

使い方：scripts/fetch-raw.sh で raw/ に取り直してから、python3 scripts/import-burden.py
PDF の表の読み取りには pdftotext（poppler）を使う。表の列が変わったら COLUMNS を直す。
"""
import csv, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PDF = ROOT / 'raw' / 'mof-national-burden-ratio-fy2026.pdf'
OUT = ROOT / 'data' / 'burden' / 'burden.csv'
SOURCE_ID = 'ds-mof-national-burden-ratio-fy2026'
# 表の左からの列（年度の西暦のあと）
COLUMNS = ['national_tax', 'general_account_tax', 'local_tax', 'tax_burden', 'social_security_burden',
           'national_burden', 'fiscal_deficit', 'potential_burden', 'national_income_trillion_yen',
           'national_burden_gdp', 'gdp_trillion_yen']
# 表の注2：令和6年度までは実績、令和7年度は実績見込み、令和8年度は見通し
def kind(year):
    return '実績' if year <= 2024 else '実績見込み' if year == 2025 else '見通し'

text = subprocess.run(['pdftotext', '-layout', str(PDF), '-'], capture_output=True, text=True, check=True).stdout
rows = []
for line in text.splitlines():
    m = re.match(r'^\s*\S*\s+((?:19|20)\d\d)\s+(.*)$', line)
    if not m:
        continue
    nums = m.group(2).split()
    if len(nums) != len(COLUMNS) or not all(re.fullmatch(r'\d+(\.\d+)?', n) for n in nums):
        sys.exit(f'列の数か書式が違う行：{line}')
    year = int(m.group(1))
    rows.append([f'FY{year}', *nums, kind(year), SOURCE_ID])

years = [int(r[0][2:]) for r in rows]
if years != list(range(years[0], years[-1] + 1)):
    sys.exit('年度が連続していない')
# 表の中の足し算（③＝①＋②、⑤＝③＋④、⑦＝⑤＋⑥）を確かめる（四捨五入のずれは0.1まで許す）
for r in rows:
    v = dict(zip(COLUMNS, map(float, r[1:12])))
    for total, parts in [('tax_burden', ['national_tax', 'local_tax']), ('national_burden', ['tax_burden', 'social_security_burden']), ('potential_burden', ['national_burden', 'fiscal_deficit'])]:
        if abs(v[total] - sum(v[p] for p in parts)) > 0.11:
            sys.exit(f'{r[0]}: {total} が内訳の合計と合わない')

OUT.parent.mkdir(exist_ok=True)
with OUT.open('w', newline='') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow(['fiscal_year', *COLUMNS, 'kind', 'source_id'])
    w.writerows(rows)
print(f'{OUT.relative_to(ROOT)}：{len(rows)}行（FY{years[0]}〜FY{years[-1]}）')
