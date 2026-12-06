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

- [`ec_mart.dim_customers`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fdim_customers?project=data-platform-handson-1223)
- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)
