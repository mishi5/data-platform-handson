# 分析ナレッジ集

分析でつまずいた点と、その避け方をまとめる。1つの見出し（##）に1つのナレッジを書き、
見出しの直後に HTML コメントで ID と関係するテーブルを書く。

- `id`: 英小文字・数字・ハイフン。Context Set の文書 ID になるので、一度決めたら変えない
- `tables`: 関係するテーブル名（カンマ区切り）。`_links.yaml` のリンクになる

## テストアカウントを除外する

<!-- id: exclude-test-accounts; tables: dim_customers, fct_orders -->

fct_orders はテストアカウントの注文を除外済み（2026-02-10 以降、全期間）。
一方 dim_customers にはテストアカウントが残っているので、顧客数を数えるときは `is_test_account = false` で除く。

> つまずき: dim_customers だけで顧客数を数えると、テストアカウント（約 200 件）が混ざる。

## 日別の売上は mv_daily_sales から取る

<!-- id: use-mv-daily-sales; tables: mv_daily_sales, fct_orders -->

日別・注文経路別の売上と注文件数は、fct_orders を集計せずに mv_daily_sales を使う。
スキャン量が小さく、キャンセルの除外も済んでいる。

mv_daily_sales はマテリアライズドビューのため、BigQuery のコンソールにはテーブルと列の説明が表示されない。
説明はこの Context Set（Dataform の includes/table_docs.js が元）を見る。

## 明細の合計と注文の金額は一致しない

<!-- id: order-items-vs-orders; tables: fct_order_items, fct_orders -->

fct_order_items.line_amount の注文ごとの合計は、fct_orders.gross_amount と一致しないことがある。
明細は注文時点の単価で計算し、注文側は決済時点の金額を持つため、注文後の価格修正があるとずれる。

> つまずき: 商品カテゴリ別の売上を fct_order_items から出すと、fct_orders から出した売上合計と合わない。差は注文後の価格修正の分で、全体の 0.1% 程度。

## セール期間の前年比は曜日をそろえる

<!-- id: campaign-yoy-comparison; tables: mv_daily_sales -->

年末セールなどの前年比は、日付ではなく曜日をそろえた期間（364 日前）と比べる。
週末の売上が平日の約 1.8 倍あるため、日付で比べると週末の日数の差がそのまま前年比に出る。
