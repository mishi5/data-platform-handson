---
type: Context Set
title: EC 分析コンテキスト
description: 架空の EC サイトの分析用 Context Set。注文（fct_orders）・注文明細（fct_order_items）・顧客（dim_customers）・日別売上（mv_daily_sales）の各テーブルの説明と変更履歴、売上・アクティブ顧客数・平均注文単価の指標定義、分析ナレッジを収める。部門で定義が違う「売上」の使い分けや、期間をまたぐ比較で数値がずれる変更点に答える。
generated:
  by: context-set-sync/0.1.0
---
# EC 分析コンテキスト

架空の EC サイトの分析用 Context Set。注文（fct_orders）・注文明細（fct_order_items）・顧客（dim_customers）・日別売上（mv_daily_sales）の各テーブルの説明と変更履歴、売上・アクティブ顧客数・平均注文単価の指標定義、分析ナレッジを収める。部門で定義が違う「売上」の使い分けや、期間をまたぐ比較で数値がずれる変更点に答える。

## つまずきやすい点（Top traps）

数値を出す前に確かめる。詳しくはリンク先の文書を読む。

1. 「売上」と言われたら経理部定義（税抜・返品控除後の net_sales_amount）か、営業部定義（税込・受注ベースの gross_amount）かを確かめる。部門をまたぐ比較で取り違えると 10% 以上ずれる。（[売上](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Fnet-sales?project=data-platform-handson-1223)）
2. 退会者を除くときは withdrawn_at IS NULL ではなく is_withdrawn = false を使う。withdrawn_at だけで判定すると、2026-05-20 より前の退会者が残る。（[dim_customers の変更履歴（2026-05-20）](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fdim_customers?project=data-platform-handson-1223)）
3. 2026-03-31 以前と 2026-04-01 以降では net_sales_amount の定義が違う。期間をまたいで前年比などを出すと、定義変更による段差が混ざる。（[fct_orders の変更履歴（2026-07-01）](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)）
4. sales_channel = 'app' の行は 2025-10-01 以降にしか無い。2025-09 以前を含む期間で経路別の推移を見ると、アプリが急に伸びたように見える。（[fct_orders の変更履歴（2025-10-01）](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)）
5. 2026-03-15 より前に書き出したダッシュボードやスプレッドシートの日別の数値は UTC 基準なので、今の mv_daily_sales とは日ごとに合わない（月合計は一致する）。（[mv_daily_sales の変更履歴（2026-03-15）](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fmv_daily_sales?project=data-platform-handson-1223)）
6. dim_customers だけで顧客数を数えると、テストアカウント（約 200 件）が混ざる。（[テストアカウントを除外する](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fexclude-test-accounts?project=data-platform-handson-1223)）
7. 商品カテゴリ別の売上を fct_order_items から出すと、fct_orders から出した売上合計と合わない。差は注文後の価格修正の分で、全体の 0.1% 程度。（[明細の合計と注文の金額は一致しない](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Forder-items-vs-orders?project=data-platform-handson-1223)）

## 目次

* [データ資産](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets?project=data-platform-handson-1223) - BigQuery のテーブル文書（列の説明・変更履歴）
* [業務文書と指標](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents?project=data-platform-handson-1223) - 指標定義と分析ナレッジ
