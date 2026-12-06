---
type: Knowledge Base
title: セール期間の前年比は曜日をそろえる
description: 年末セールなどの前年比は、日付ではなく曜日をそろえた期間（364 日前）と比べる。
tags:
  - knowledge
generated:
  by: context-set-sync/0.1.0
sources:
  - id: analysis-knowledge
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/knowledge/analysis-knowledge.md
    title: 分析ナレッジ集
---

# セール期間の前年比は曜日をそろえる

年末セールなどの前年比は、日付ではなく曜日をそろえた期間（364 日前）と比べる。
週末の売上が平日の約 1.8 倍あるため、日付で比べると週末の日数の差がそのまま前年比に出る。

## 関係するテーブル

- [`ec_mart.mv_daily_sales`](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/assets%2Fbigquery%2Fdata-platform-handson-1223%2Fec_mart%2Fmv_daily_sales?project=data-platform-handson-1223)
