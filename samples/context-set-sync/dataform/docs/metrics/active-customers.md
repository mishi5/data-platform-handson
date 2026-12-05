---
title: アクティブ顧客数
description: 基準日までの直近90日間に1回以上注文した顧客の数。退会者とテストアカウントを除く。
tables: [fct_orders, dim_customers]
owner: CRM 推進部
---

# アクティブ顧客数

## 定義

基準日を含む直近90日間に、キャンセル以外の注文が1件以上ある顧客の数。退会済みの顧客とテストアカウントは除く。

## 計算

```sql
SELECT COUNT(DISTINCT o.customer_id) AS active_customers
FROM `example-ec-dwh.ec_mart.fct_orders` AS o
INNER JOIN `example-ec-dwh.ec_mart.dim_customers` AS c USING (customer_id)
WHERE o.order_date BETWEEN DATE_SUB(DATE '2026-11-30', INTERVAL 89 DAY) AND DATE '2026-11-30'
  AND o.order_status != 'cancelled'
  AND c.is_withdrawn = false
  AND c.is_test_account = false
```

## 注意

- 退会者の除外には `is_withdrawn` を使う（dim_customers の変更履歴を参照）。
