---
type: Concept
title: 平均注文単価
description: キャンセル以外の注文1件あたりの売上（経理部定義）。
tags:
  - concept
  - metric
generated:
  by: context-set-sync/0.1.0
sources:
  - id: metric-definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/metrics/average-order-value.md
    title: "指標定義: 平均注文単価"
owner: 経理部
---

# 平均注文単価

## 定義

売上（経理部定義）をキャンセル以外の注文件数で割った値。売上の定義は「売上」の文書を参照。

## 計算

```sql
SELECT SAFE_DIVIDE(SUM(net_sales_amount), COUNT(*)) AS average_order_value
FROM `example-ec-dwh.ec_mart.fct_orders`
WHERE order_status != 'cancelled'
```

## 関係するテーブル

- [`ec_mart.fct_orders`](/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md)
