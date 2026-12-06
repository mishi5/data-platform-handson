---
type: Knowledge Base
title: 日別の売上は mv_daily_sales から取る
description: 日別・注文経路別の売上と注文件数は、fct_orders を集計せずに mv_daily_sales を使う。
tags:
  - knowledge
generated:
  by: context-set-sync/0.1.0
sources:
  - id: analysis-knowledge
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/knowledge/analysis-knowledge.md
    title: 分析ナレッジ集
---

# 日別の売上は mv_daily_sales から取る

日別・注文経路別の売上と注文件数は、fct_orders を集計せずに mv_daily_sales を使う。
スキャン量が小さく、キャンセルの除外も済んでいる。

mv_daily_sales はマテリアライズドビューのため、BigQuery のコンソールにはテーブルと列の説明が表示されない。
説明はこの Context Set（Dataform の includes/table_docs.js が元）を見る。

## 関係するテーブル

- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)
- [`ec_mart.mv_daily_sales`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fmv_daily_sales?project=data-platform-handson-1223)
