---
type: Knowledge Base
title: テストアカウントを除外する
description: fct_orders はテストアカウントの注文を除外済み（2026-02-10 以降、全期間）。
tags:
  - knowledge
generated:
  by: context-set-sync/0.1.0
sources:
  - id: analysis-knowledge
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/knowledge/analysis-knowledge.md
    title: 分析ナレッジ集
---

# テストアカウントを除外する

fct_orders はテストアカウントの注文を除外済み（2026-02-10 以降、全期間）。
一方 dim_customers にはテストアカウントが残っているので、顧客数を数えるときは `is_test_account = false` で除く。

> つまずき: dim_customers だけで顧客数を数えると、テストアカウント（約 200 件）が混ざる。

## 関係するテーブル

- [`ec_mart.dim_customers`](/assets/bigquery/data-platform-handson-1223/ec_mart/dim_customers.md)
- [`ec_mart.fct_orders`](/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md)
