---
title: 平均注文単価
description: キャンセル以外の注文1件あたりの売上（経理部定義）。
tables: [fct_orders]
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
