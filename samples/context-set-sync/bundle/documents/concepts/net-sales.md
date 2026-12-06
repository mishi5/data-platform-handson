---
type: Concept
title: 売上
description: 「売上」の定義。経理部と営業部で定義が違うため、両方の定義と使い分けを示す。
tags:
  - concept
  - metric
generated:
  by: context-set-sync/0.1.0
sources:
  - id: metric-definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/metrics/net-sales.md
    title: "指標定義: 売上"
owner: 経理部（定義の管理）、営業企画部（受注ベースの指標の管理）
---

# 売上

## 定義

社内では「売上」が2つの意味で使われている。**特に断りが無い場合は経理部の定義を使う。**

| 呼び方 | 管理部門 | 計算 | 使う列 |
|---|---|---|---|
| 売上（経理部定義・既定） | 経理部 | 税抜。キャンセルを除き、返品額を差し引く | `fct_orders.net_sales_amount` |
| 受注額（営業部定義） | 営業企画部 | 税込。キャンセルを除く。返品は差し引かない | `fct_orders.gross_amount` |

どちらも送料とクーポン値引きを含まない。

## 計算

経理部定義（既定）:

```sql
SELECT SUM(net_sales_amount) AS net_sales
FROM `example-ec-dwh.ec_mart.fct_orders`
WHERE order_status != 'cancelled'
```

営業部定義:

```sql
SELECT SUM(gross_amount) AS gross_sales
FROM `example-ec-dwh.ec_mart.fct_orders`
WHERE order_status != 'cancelled'
```

日別の推移を見るだけなら `mv_daily_sales` の同名の列を合計すればよい（キャンセルは除外済み）。

## 注意

- 返品の差し引きは order_date が 2026-04-01 以降の注文にだけ適用している（fct_orders の変更履歴を参照）。
- 営業部の週次報告の「売上」は受注額（税込）なので、経理部の月次決算の売上より 10% 以上大きく出る。

> つまずき: 「売上」と言われたら経理部定義（税抜・返品控除後の net_sales_amount）か、営業部定義（税込・受注ベースの gross_amount）かを確かめる。部門をまたぐ比較で取り違えると 10% 以上ずれる。

## 関係するテーブル

- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)
- [`ec_mart.mv_daily_sales`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fmv_daily_sales?project=data-platform-handson-1223)
