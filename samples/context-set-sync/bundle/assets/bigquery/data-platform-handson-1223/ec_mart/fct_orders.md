---
type: Table Context
title: data-platform-handson-1223.ec_mart.fct_orders
description: 注文ファクト。1行が1注文。テストアカウントの注文は除外済み。キャンセルされた注文も含む。
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/ec_mart/tables/fct_orders
tags:
  - bigquery
  - table-context
  - incremental
generated:
  by: context-set-sync/0.1.0
sources:
  - id: table-docs
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/includes/table_docs.js
    title: テーブルと列の説明（Dataform includes）
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/fct_orders.sqlx
    title: テーブル定義（Dataform sqlx）
  - id: changelog
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/changelog/fct_orders.md
    title: 変更履歴
---

# `data-platform-handson-1223.ec_mart.fct_orders`

注文ファクト。1行が1注文。テストアカウントの注文は除外済み。キャンセルされた注文も含む。

## 概要

- **物理テーブル:** `data-platform-handson-1223.ec_mart.fct_orders`
- **種類:** インクリメンタルテーブル（Dataform `type: "incremental"`）
- **定義:** [dataform/definitions/marts/fct_orders.sqlx](https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/fct_orders.sqlx)

## 列

| 列 | 説明 |
| :--- | :--- |
| `order_id` | 注文ID。 |
| `customer_id` | 注文した顧客の ID。dim_customers.customer_id と結合する。 |
| `order_date` | 注文日（JST）。パーティション列。 |
| `ordered_at` | 注文日時（UTC）。 |
| `order_status` | 注文の状態（placed / shipped / cancelled / returned）。 |
| `sales_channel` | 注文経路（web / app）。app は 2025-10-01 以降の注文にだけ入る。 |
| `gross_amount` | 税込の受注金額。送料とクーポン値引きを含まない。 |
| `net_sales_amount` | 税抜の売上金額。order_date が 2026-04-01 以降の注文は返品額を差し引いている。 |
| `shipping_fee` | 送料（税込）。 |
| `coupon_discount_amount` | クーポンによる値引き額（税込）。 |

## 依存テーブル

- `customers`（この Context Set には含まない）
- `orders`（この Context Set には含まない）
- `returns`（この Context Set には含まない）

## 関係する指標とナレッジ

- [アクティブ顧客数](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Factive-customers?project=data-platform-handson-1223)
- [平均注文単価](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Faverage-order-value?project=data-platform-handson-1223)
- [売上](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Fnet-sales?project=data-platform-handson-1223)
- [テストアカウントを除外する](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fexclude-test-accounts?project=data-platform-handson-1223)
- [日別の売上は mv_daily_sales から取る](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fuse-mv-daily-sales?project=data-platform-handson-1223)
- [明細の合計と注文の金額は一致しない](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Forder-items-vs-orders?project=data-platform-handson-1223)

## 変更履歴

新しい順。数値の比較では「影響する期間」を確かめる。

### 2026-07-01 net_sales_amount から返品額を差し引くようにした

- 影響する期間: order_date が 2026-04-01 以降の行。2026-03-31 以前の行は返品額を差し引いていない（再計算していない）
- 数値の変化: 2026-04 以降の net_sales_amount が月合計で 2〜4% 下がった
- 理由: 経理部の月次決算の売上と合わせるため

> つまずき: 2026-03-31 以前と 2026-04-01 以降では net_sales_amount の定義が違う。期間をまたいで前年比などを出すと、定義変更による段差が混ざる。

### 2026-02-10 テストアカウントの注文を除外した

- 影響する期間: 全期間。過去分もすべて作り直した
- 数値の変化: 注文件数が全期間で約 0.3% 減った
- 理由: 社内の動作確認用の注文が売上に混ざっていたため

### 2025-10-01 アプリ経由の注文を取り込み始めた

- 影響する期間: 2025-09-30 以前の注文。この期間のアプリ経由の注文はテーブルに無い（取り込み元が無い）
- 数値の変化: 2025-10 以降の注文件数が約 15% 増えた
- 理由: アプリの注文データが基盤に連携されたため

> つまずき: sales_channel = 'app' の行は 2025-10-01 以降にしか無い。2025-09 以前を含む期間で経路別の推移を見ると、アプリが急に伸びたように見える。
