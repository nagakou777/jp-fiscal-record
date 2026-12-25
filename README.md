# 日本の税金と支出「説明と実態」の記録

日本の税・社会保険料と、支出・給付について、「導入のときに何と説明され、実際どうなったか」を、一次資料の出典つきの年表・グラフで示す静的サイトです。

- サイト：https://nagakou777.github.io/jp-fiscal-record/
- 運営者：kouga7（個人）
- 誤りの報告・出典の追加：このリポジトリの [Issues](https://github.com/nagakou777/jp-fiscal-record/issues)。編集方針・訂正方針・AI の利用は、サイトの「このサイトについて」にあります。

## 中身
| 場所 | 中身 |
|---|---|
| `data/cases/<id>.yaml` | 事例（1件1ファイル）。出典は各ファイルの `sources` |
| `data/changes.yaml` | 訂正・更新の記録 |
| `data/rates/`・`data/burden/`・`data/revenue/`・`data/flow/` | グラフの数字（CSV）。`source_id` は `data/SOURCES.yaml` を参照 |
| `data/params/` | 計算機の年ごとのパラメータ |
| `data/rs/` | 事例に関係する予算事業（行政事業レビュー）。支出先の会社・団体の名前は記号に替えています |
| `data/SOURCES.yaml` | グラフ・表に使うデータの出典・利用条件・加工内容 |
| `src/` | サイト（Astro） |
| `scripts/` | データの型と検査、取り込み、画像の生成 |

## 動かし方（Docker）
```sh
docker compose run --rm node npm ci
docker compose run --rm node npm run validate   # データの検査
docker compose run --rm node npm test
docker compose run --rm node npm run build      # dist/ に作る
```

## ライセンス
- プログラム：MIT（`LICENSE`）
- 本サイトが作った文章・データ：CC BY 4.0
- 政府の資料・国会の発言・法令の条文など第三者の資料は、上のライセンスに含みません。各資料の利用条件に従い、出典と加工したことを表示しています
- フォント：BIZ UDPゴシック（`design/fonts/`、SIL Open Font License 1.1）
