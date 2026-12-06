---
type: Table Context
title: data-platform-handson-1223.ec_mart.mv_daily_sales
description: 日別・注文経路別の売上集計（マテリアライズドビュー）。キャンセルされた注文を除く。
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/ec_mart/tables/mv_daily_sales
tags:
  - bigquery
  - table-context
  - materialized-view
generated:
  by: context-set-sync/0.1.0
sources:
  - id: table-docs
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/includes/table_docs.js
    title: テーブルと列の説明（Dataform includes）
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/mv_daily_sales.sqlx
    title: テーブル定義（Dataform sqlx）
  - id: changelog
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/changelog/mv_daily_sales.md
    title: 変更履歴
---

# `data-platform-handson-1223.ec_mart.mv_daily_sales`

日別・注文経路別の売上集計（マテリアライズドビュー）。キャンセルされた注文を除く。

## 概要

- **物理テーブル:** `data-platform-handson-1223.ec_mart.mv_daily_sales`
- **種類:** マテリアライズドビュー（Dataform `type: "view"`, `materialized: true`）
- **定義:** [dataform/definitions/marts/mv_daily_sales.sqlx](https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/mv_daily_sales.sqlx)

## 列

| 列 | 説明 |
| :--- | :--- |
| `sales_date` | 売上日（JST）。fct_orders.order_date と同じ。 |
| `sales_channel` | 注文経路（web / app）。 |
| `orders` | 注文件数。 |
| `gross_amount` | 税込の受注金額の合計。 |
| `net_sales_amount` | 税抜の売上金額の合計。 |

## 依存テーブル

- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)

## 関係する指標とナレッジ

- [売上](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Fnet-sales?project=data-platform-handson-1223)
- [日別の売上は mv_daily_sales から取る](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fuse-mv-daily-sales?project=data-platform-handson-1223)
- [セール期間の前年比は曜日をそろえる](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fcampaign-yoy-comparison?project=data-platform-handson-1223)

## 変更履歴

新しい順。数値の比較では「影響する期間」を確かめる。

### 2026-07-01 上流の fct_orders の返品控除に追随した

- 影響する期間: sales_date が 2026-04-01 以降の行
- 数値の変化: fct_orders と同じ（net_sales_amount が下がる）
- 理由: マテリアライズドビューのため、上流の変更がそのまま反映される

### 2026-03-15 売上日の基準を UTC から JST に変えた

- 影響する期間: 全期間。ビューを作り直したため過去分も JST 基準になった
- 数値の変化: 日別の注文件数と金額が、日付の境目（JST 0:00〜9:00 の注文）の分だけ前後の日に移った
- 理由: 社内の日次報告（JST）と日付を合わせるため

> つまずき: 2026-03-15 より前に書き出したダッシュボードやスプレッドシートの日別の数値は UTC 基準なので、今の mv_daily_sales とは日ごとに合わない（月合計は一致する）。
