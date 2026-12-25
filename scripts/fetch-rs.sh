#!/bin/sh
# 行政事業レビュー見える化サイトの CSV（年度別 ZIP）を raw/rs/<シート年度>/ に取り、sha256 を出す。
# 使い方：./scripts/fetch-rs.sh 2026 2025
# URL はサイトのプログラムで組み立てている形（https://rssystem.go.jp/files/<年度>/rs/<ファイル名>.zip。2026-12-07 確認）。
# 取り込むファイルを変えたいときは下の FILES。名前の {Y} はシート年度に置き換わる。
set -eu
cd "$(dirname "$0")/.."
FILES="1-1_RS_{Y}_基本情報_組織情報
1-2_RS_{Y}_基本情報_事業概要等
1-3_RS_{Y}_基本情報_政策・施策、法令等
2-1_RS_{Y}_予算・執行_サマリ
5-1_RS_{Y}_支出先_支出情報
5-2_RS_{Y}_支出先_支出ブロックのつながり
5-3_RS_{Y}_支出先_費目・使途"
for Y in "$@"; do
  mkdir -p "raw/rs/$Y"
  echo "$FILES" | while IFS= read -r f; do
    name=$(echo "$f" | sed "s/{Y}/$Y/")
    url="https://rssystem.go.jp/files/$Y/rs/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$name").zip"
    curl -sf -m 120 -A "Mozilla/5.0" -o "raw/rs/$Y/$name.zip" "$url"
    sha256sum "raw/rs/$Y/$name.zip"
    sleep 2
  done
done
