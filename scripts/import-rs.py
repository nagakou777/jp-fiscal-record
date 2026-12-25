#!/usr/bin/env python3
"""行政事業レビューの CSV（raw/rs/<シート年度>/*.zip）から、事例に結びつけた予算事業だけを軽量な JSON にする。

使い方：python3 scripts/import-rs.py 2026 2025   （新しいシート年度を先に）
出力：
  data/rs/projects.json   事業ごとの概要・予算の推移・支出先（ブロック上位。会社などの名前は mask_payees.py で記号にする）・ブロックのつながり・根拠法令
  data/rs/accounts.json   特別会計（勘定）ごとの、レビュー対象の事業の予算現額・執行額の合計と上位の事業（事例の rs_accounts）
  data/rs/MANIFEST.csv    取り込んだ ZIP と sha256（SOURCES.yaml の ds-rssystem-* の sha256 はこのファイルのハッシュ）

どの事業を取り込むかは data/cases/*.yaml の rs_project_ids で決まる。
予算事業IDが年度で変わったときは data/rs_id_map.csv（old_id,new_id,note）で読み替える。
年度の扱い：シート年度（review_year）と予算年度（budget_year）を分けて持つ。予算年度ごとに、いちばん新しいシートの値を使う。
列名が変わったら、下の COLS を直す。
"""
import csv, glob, hashlib, io, json, os, sys, unicodedata, zipfile

import yaml

from mask_payees import mask_projects

ROOT = os.path.join(os.path.dirname(__file__), '..')
COLS = {
    'id': '予算事業ID', 'name': '事業名', 'ministry': '府省庁', 'bureau': '局・庁',
    'purpose': '事業の目的', 'outline': '事業の概要', 'start': '事業開始年度', 'end': '事業終了（予定）年度',
    'major': '主要経費', 'url': '事業概要URL',
    'by': '予算年度', 'initial': '当初予算（一般会計・特別会計合計）', 'supp': '補正予算（一般会計・特別会計合計）',
    'carry': '前年度から繰越し（一般会計・特別会計合計）', 'reserve': '予備費等（一般会計・特別会計合計）',
    'total': '計（一般会計・特別会計歳出予算現額合計）', 'exec': '執行額（一般会計・特別会計合計）', 'rate': '執行率',
}


def read(year, prefix):
    """シート年度 year の、ファイル番号 prefix（例 '2-1'）の CSV を行の辞書のリストで返す。"""
    paths = [p for p in glob.glob(os.path.join(ROOT, 'raw', 'rs', str(year), '*.zip')) if os.path.basename(p).startswith(prefix + '_')]
    if not paths:
        return []
    zf = zipfile.ZipFile(paths[0])
    return list(csv.DictReader(io.StringIO(zf.read(zf.namelist()[0]).decode('utf-8-sig'))))


def nfkc(s):
    """全角英数を半角に（支出先名の表記ゆれ）。"""
    return unicodedata.normalize('NFKC', s or '').strip()


def num(s):
    s = (s or '').strip()
    return int(float(s)) if s else None


def acct_key(kaikei, kanjo):
    """会計名の表記ゆれ（「東日本大震災復興」と「東日本大震災復興特別会計」）をそろえて「会計/勘定」にする。"""
    k = (kaikei or '').strip()
    if not k.endswith('特別会計') and k and k != '一般会計':
        k += '特別会計'
    return f"{k}/{(kanjo or '').strip()}"


def wanted_accounts():
    acc = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'data', 'cases', '*.yaml'))):
        c = yaml.safe_load(open(p, encoding='utf-8'))
        for a in c.get('rs_accounts') or []:
            acc.setdefault(a, []).append(c['id'])
    return acc


def accounts(years, wanted):
    """勘定ごと・予算年度ごとに、事業の歳出予算現額・執行額を足す。予算年度ごとに新しいシートの行を使う。"""
    seen = {}  # (事業ID, 予算年度, 会計/勘定) -> 行
    names = {}
    for y in years:
        for r in read(y, '2-1'):
            k = acct_key(r['会計'], r['勘定'])
            # シートの年度の前年度（執行額）と当年度（予算）だけを使う。それより古い年度の勘定別の列は欠けていることが多い
            if k not in wanted or not r[COLS['by']] or int(r[COLS['by']]) < y - 1:
                continue
            key = (r[COLS['id']], r[COLS['by']], k)
            if key not in seen:
                seen[key] = (y, r)
                names.setdefault(r[COLS['id']], (r[COLS['name']], r[COLS['ministry']]))
    out = {}
    for (pid, by, k), (y, r) in seen.items():
        a = out.setdefault(k, {'account': k, 'cases': sorted(set(wanted[k])), 'years': {}})
        yr = a['years'].setdefault(by, {'budget_year': int(by), 'projects': 0, 'total': 0, 'executed': 0, 'has_exec': False, 'review_years': set(), 'top': []})
        tot, ex = num(r['歳出予算現額']), num(r['執行額'])
        if tot is None and ex is None:
            continue
        yr['projects'] += 1
        yr['total'] += tot or 0
        if ex is not None:
            yr['executed'] = (yr['executed'] or 0) + ex
            yr['has_exec'] = True
        yr['review_years'].add(y)
        yr['top'].append({'id': pid, 'name': names[pid][0], 'ministry': names[pid][1], 'total': tot, 'executed': ex})
    for a in out.values():
        a['years'] = {k: v for k, v in a['years'].items() if v['projects'] and (v['total'] or v['has_exec'])}
        for yr in a['years'].values():
            if not yr.pop('has_exec'):
                yr['executed'] = None
            yr['review_years'] = sorted(yr['review_years'])
            yr['top'] = sorted(yr['top'], key=lambda t: -((t['executed'] if t['executed'] is not None else t['total']) or 0))[:10]
        a['years'] = sorted(a['years'].values(), key=lambda v: v['budget_year'])
    return [out[k] for k in sorted(out)]


def wanted_ids():
    ids = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'data', 'cases', '*.yaml'))):
        c = yaml.safe_load(open(p, encoding='utf-8'))
        for i in c.get('rs_project_ids') or []:
            ids.setdefault(str(i), []).append(c['id'])
    mp = os.path.join(ROOT, 'data', 'rs_id_map.csv')
    alias = {}
    if os.path.exists(mp):
        for r in csv.DictReader(open(mp, encoding='utf-8')):
            alias[r['old_id']] = r['new_id']
    return ids, alias


def main(years):
    ids, alias = wanted_ids()
    out = {}
    manifest = []
    for y in years:  # 新しいシート年度から
        for p in sorted(glob.glob(os.path.join(ROOT, 'raw', 'rs', str(y), '*.zip'))):
            manifest.append((os.path.relpath(p, ROOT), hashlib.sha256(open(p, 'rb').read()).hexdigest()))
        rid = lambda r: alias.get(r[COLS['id']], r[COLS['id']])
        for r in read(y, '1-2'):
            i = rid(r)
            if i in ids and i not in out:
                out[i] = {
                    'id': i, 'review_year': y, 'name': r[COLS['name']], 'ministry': r[COLS['ministry']],
                    'bureau': r[COLS['bureau']], 'purpose': r[COLS['purpose']], 'outline': r[COLS['outline']],
                    'start_year': r[COLS['start']] or None, 'end_year': r[COLS['end']] or None,
                    'major_expense': r[COLS['major']], 'url': r[COLS['url']] or None,
                    'cases': sorted(set(ids[i])), 'budgets': {}, 'laws': [], 'blocks': [], 'links': [],
                }
        for r in read(y, '2-1'):
            i = rid(r)
            if i in out and r[COLS['by']] and r[COLS['by']] not in out[i]['budgets']:
                out[i]['budgets'][r[COLS['by']]] = {
                    'budget_year': int(r[COLS['by']]), 'review_year': y,
                    'initial': num(r[COLS['initial']]), 'supplementary': num(r[COLS['supp']]),
                    'carried_over': num(r[COLS['carry']]), 'reserve_etc': num(r[COLS['reserve']]),
                    'total': num(r[COLS['total']]), 'executed': num(r[COLS['exec']]),
                    'execution_rate': float(r[COLS['rate']]) if r[COLS['rate']] else None,
                }
        # 支出先・つながり・根拠法令は、その事業のいちばん新しいシートだけ
        fresh = {i for i, v in out.items() if v['review_year'] == y}
        laws = {}
        for r in read(y, '1-3'):
            i = rid(r)
            if i in fresh and r['法令名']:
                laws.setdefault(i, {})[(r['法令名'], r['条'])] = {'law_title': r['法令名'], 'law_id': r['法令ID'] or None, 'article': r['条'] or None}
        for i, v in laws.items():
            out[i]['laws'] = list(v.values())
        blocks = {}
        for r in read(y, '5-1'):
            i = rid(r)
            if i not in fresh or not r['支出先ブロック番号']:
                continue
            b = blocks.setdefault(i, {}).setdefault(r['支出先ブロック番号'], {
                'block': r['支出先ブロック番号'], 'name': nfkc(r['支出先ブロック名']), 'role': r['事業を行う上での役割'],
                'count': num(r['支出先の数']), 'total': num(r['ブロックの合計支出額']), 'payees': {}})
            if r['支出先名'] and r['その他支出先'] != 'TRUE':
                pe = b['payees'].setdefault((r['支出先名'], r['法人番号']), {
                    'name': nfkc(r['支出先名']), 'corporate_number': r['法人番号'] or None,
                    'amount': num(r['支出先の合計支出額']), 'contracts': []})
                if r['契約概要'] or r['契約方式等']:
                    pe['contracts'].append({'summary': r['契約概要'], 'amount': num(r['金額']), 'method': r['契約方式等'] or None,
                                            'bidders': num(r['入札者数']), 'winning_rate': r['落札率（％）'] or None})
        for i, bs in blocks.items():
            for b in bs.values():
                b['payees'] = sorted(b['payees'].values(), key=lambda x: -(x['amount'] or 0))
            out[i]['blocks'] = sorted(bs.values(), key=lambda b: b['block'])
        for r in read(y, '5-2'):
            i = rid(r)
            if i in fresh and r['支出先の支出先ブロック']:
                out[i]['links'].append({'from': r['支出元の支出先ブロック'] or '国', 'to': r['支出先の支出先ブロック'],
                                        'note': r['資金の流れの補足情報'] or None})
    for v in out.values():
        v['budgets'] = sorted(v['budgets'].values(), key=lambda b: b['budget_year'])
    acc_wanted = wanted_accounts()
    acc = accounts(years, acc_wanted)
    with open(os.path.join(ROOT, 'data', 'rs', 'accounts.json'), 'w', encoding='utf-8') as f:
        json.dump(acc, f, ensure_ascii=False, indent=1)
    print('勘定：', [(a['account'], len(a['years'])) for a in acc], '見つからなかった勘定：', sorted(set(acc_wanted) - {a['account'] for a in acc}))
    missing = sorted(set(ids) - set(out))
    os.makedirs(os.path.join(ROOT, 'data', 'rs'), exist_ok=True)
    projects = sorted(out.values(), key=lambda v: int(v['id']))
    hidden = mask_projects(projects)
    # 伏せた名前の一覧。公開する物に残っていないかの点検に使う（Git に入れない）
    deny = os.path.join(ROOT, '.publishdeny.local')
    mark = '# ここから下は手で足した語（scripts/import-rs.py は消さない）\n'
    own = open(deny, encoding='utf-8').read().partition(mark)[2] if os.path.exists(deny) else ''
    with open(deny, 'w', encoding='utf-8') as f:
        f.write('# 支出先の、伏せた名前と法人番号（scripts/import-rs.py が作る）\n' + ''.join(s + '\n' for s in sorted(hidden)))
        extra = os.path.join(ROOT, 'docs', '公開', '追加の禁止の語.txt')  # 支出先の表の外で伏せた名前
        if os.path.exists(extra):
            f.write(open(extra, encoding='utf-8').read())
        f.write(mark + own)
    with open(os.path.join(ROOT, 'data', 'rs', 'projects.json'), 'w', encoding='utf-8') as f:
        json.dump(projects, f, ensure_ascii=False, indent=1)
    mpath = os.path.join(ROOT, 'data', 'rs', 'MANIFEST.csv')
    with open(mpath, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f); w.writerow(['file', 'sha256']); w.writerows(manifest)
    print(f'{len(out)} 事業を書いた。見つからなかった ID：{missing}')
    print('MANIFEST sha256', hashlib.sha256(open(mpath, 'rb').read()).hexdigest())


if __name__ == '__main__':
    main([int(a) for a in sys.argv[1:]] or [2026, 2025])
