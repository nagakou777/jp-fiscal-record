"""行政事業レビューの支出先の名前を記号に替える（会社は「A社」、社団・組合・個人などは「A団体」「A（個人など）」）。

- 国の機関・地方公共団体・独立行政法人・国公立の施設の名前はそのまま。
- 同じ相手は、全部の事業を通して同じ記号（法人番号、無ければ名前で見分ける）。
- 法人番号・契約の件名は、名前が分かってしまうので data/rs/projects.json に残さない（画面にも出していない）。
- 元の名前は出典（行政事業レビュー見える化サイト）にある。
名前を伏せる・伏せないの決まりを変えたいとき：is_public
記号の付け方を変えたいとき：symbol
使い方：import-rs.py が呼ぶ。伏せた名前の一覧（点検用、Git に入れない）だけを作り直すとき：python3 scripts/import-rs.py を流す
"""
import re

COMPANY = re.compile(r"会社|株式会|\(株\)|\(有\)|\(同\)|銀行|公司|Ltd|Inc|LLC|Corp|GmbH|Limited|S\.A|PLC", re.I)
PRIVATE = re.compile(r"会社|法人|組合|協議会|委員会|\(株\)|\(有\)|協会|商工会|連合会|実行委|プロジェクト")
PUBLIC_END = re.compile(r"(省|庁|都|道|府|県|市|区|町|村|局|環境事務所|管理事務所|税関|教育委員会)$")
PUBLIC_WORD = re.compile(r"独立行政法人|国立大学法人|公立大学法人|^(県|市|都|府|道)立|(都|道|府|県|市|区|町|村)立")
# ブロックの名前で、相手の種類だけを書いたもの（名前ではない）
GENERIC = re.compile(r"^(○○|\(仮\)|中間執行団体|出張者|受託業者|地上取扱|地方公共団体|地方整備局|地方環境事務所|在外公館|小売事業者|文化財所有者|"
                     r"博物館等|民間|登録DMO|空港ビル会社|空港会社|航空会社|補助者|都道府県|鉄軌道|鉄道事業者|大学|個人)")


def norm(s):
    return re.sub(r"\s+", "", s)


def split_hoka(name):
    """「○○株式会社ほか」を、名前と「ほか…」に分ける。"""
    m = re.match(r"^(.*?)\s*((?:ほか|など).*)$", name)
    return (m.group(1), m.group(2)) if m and m.group(1) else (name, "")


def is_public(name, number=None):
    if number and number != "9999999999999" and number[1:5] == "0000":
        return True  # 法人番号の2〜5桁目が 0000 は、国の機関・地方公共団体
    if PUBLIC_WORD.search(name) and not COMPANY.search(name) and not re.search("社団法人|財団法人", name):
        return True
    return bool(PUBLIC_END.search(name)) and not PRIVATE.search(name)


def symbol(n):
    s = ""
    n += 1
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def mask_projects(projects):
    """projects を書き換え、伏せた名前と法人番号の集合を返す。支出先を画面に出す事業（事業の少ない事例）から先に記号を付ける。"""
    count = {}
    for p in projects:
        for c in p["cases"]:
            count[c] = count.get(c, 0) + 1
    order = sorted(projects, key=lambda p: (min(count[c] for c in p["cases"]), int(p["id"])))
    numbers, given, hidden, kinds = {}, {}, set(), {}
    for p in order:
        for b in p["blocks"]:
            for x in b["payees"]:
                n = x.get("corporate_number")
                if n and n != "9999999999999":
                    numbers.setdefault(norm(x["name"]), n)

    def mask(name, number=None):
        number = None if number == "9999999999999" else number or numbers.get(norm(name))
        if is_public(name, number) or GENERIC.search(name):
            return name
        key = number or norm(name)
        if key not in given:
            kind = "社" if COMPANY.search(name) else "団体" if PRIVATE.search(name) or number else "（個人・団体など）"
            given[key] = symbol(kinds.setdefault(kind, 0)) + kind
            kinds[kind] += 1
        hidden.add(name)
        if number:
            hidden.add(number)
        return given[key]

    for p in order:
        for b in p["blocks"]:
            head, tail = split_hoka(b["name"])
            if not GENERIC.search(b["name"]):
                b["name"] = mask(head) + tail
            for x in b["payees"]:
                x["name"] = mask(x["name"], x.pop("corporate_number", None))
                x.pop("contracts", None)
    # 役割・概要・資金の流れの補足の文に、伏せた名前が出てくる所も替える（長い名前から）
    names = sorted((n for n in hidden if not n.isdigit() and len(n) >= 4), key=len, reverse=True)
    for p in projects:
        for d, k in [(p, "purpose"), (p, "outline")] + [(b, "role") for b in p["blocks"]] + [(l, "note") for l in p["links"]]:
            for n in names:
                if d.get(k) and n in d[k]:
                    d[k] = d[k].replace(n, given[numbers.get(norm(n)) or norm(n)])
    return hidden
