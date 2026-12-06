---
type: Table Context
title: data-platform-handson-1223.ec_mart.fct_order_items
description: 注文明細ファクト。1行が注文内の1商品。fct_orders に存在する注文の明細だけを持つ。
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/ec_mart/tables/fct_order_items
tags:
  - bigquery
  - table-context
  - table
generated:
  by: context-set-sync/0.1.0
sources:
  - id: table-docs
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/includes/table_docs.js
    title: テーブルと列の説明（Dataform includes）
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/fct_order_items.sqlx
    title: テーブル定義（Dataform sqlx）
---

# `data-platform-handson-1223.ec_mart.fct_order_items`

注文明細ファクト。1行が注文内の1商品。fct_orders に存在する注文の明細だけを持つ。

## 概要

- **物理テーブル:** `data-platform-handson-1223.ec_mart.fct_order_items`
- **種類:** テーブル（Dataform `type: "table"`）
- **定義:** [dataform/definitions/marts/fct_order_items.sqlx](https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/fct_order_items.sqlx)

## 列

| 列 | 説明 |
| :--- | :--- |
| `order_id` | 注文ID。fct_orders.order_id と結合する。 |
| `line_no` | 注文内の明細番号（1始まり）。 |
| `product_id` | 商品ID。 |
| `category` | 商品カテゴリ（注文時点の分類）。 |
| `quantity` | 数量。 |
| `unit_price` | 税込の販売単価。 |
| `line_amount` | 明細金額（quantity × unit_price）。送料とクーポン値引きを含まない。 |

## 依存テーブル

- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)
- `order_items`（この Context Set には含まない）

## 関係する指標とナレッジ

- [明細の合計と注文の金額は一致しない](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Forder-items-vs-orders?project=data-platform-handson-1223)
