---
type: Knowledge Base
title: 明細の合計と注文の金額は一致しない
description: fct_order_items.line_amount の注文ごとの合計は、fct_orders.gross_amount と一致しないことがある。
tags:
  - knowledge
generated:
  by: context-set-sync/0.1.0
sources:
  - id: analysis-knowledge
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/knowledge/analysis-knowledge.md
    title: 分析ナレッジ集
---

# 明細の合計と注文の金額は一致しない

fct_order_items.line_amount の注文ごとの合計は、fct_orders.gross_amount と一致しないことがある。
明細は注文時点の単価で計算し、注文側は決済時点の金額を持つため、注文後の価格修正があるとずれる。

> つまずき: 商品カテゴリ別の売上を fct_order_items から出すと、fct_orders から出した売上合計と合わない。差は注文後の価格修正の分で、全体の 0.1% 程度。

## 関係するテーブル

- [`ec_mart.fct_order_items`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_order_items?project=data-platform-handson-1223)
- [`ec_mart.fct_orders`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Ffct_orders?project=data-platform-handson-1223)
