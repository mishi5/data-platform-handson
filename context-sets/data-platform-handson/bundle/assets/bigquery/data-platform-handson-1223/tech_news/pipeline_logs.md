---
type: Table Context
title: data-platform-handson-1223.tech_news.pipeline_logs
description: 説明なし
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/pipeline_logs
tags:
  - bigquery
  - table-context
  - terraform
  - table
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf
    title: Terraform の定義
  - id: code
    resource: https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/collector/bq_client.py
    title: テーブルを読み書きするコード
---

# `data-platform-handson-1223.tech_news.pipeline_logs`

説明なし

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.pipeline_logs`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.pipeline_logs`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** なし（元の資料にテーブルの説明が無い）

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `run_id` | STRING | REQUIRED |
| `triggered_by` | STRING | REQUIRED |
| `started_at` | TIMESTAMP | REQUIRED |
| `finished_at` | TIMESTAMP | NULLABLE |
| `articles_fetched` | INT64 | NULLABLE |
| `new_articles` | INT64 | NULLABLE |
| `summaries_generated` | INT64 | NULLABLE |
| `notified_count` | INT64 | NULLABLE |
| `error_count` | INT64 | NULLABLE |
| `status` | STRING | REQUIRED |
| `error_message` | STRING | NULLABLE |
| `keywords` | STRING | REPEATED |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `insert_pipeline_log` | 書き込み | - | パイプライン実行ログを pipeline_logs テーブルに挿入する。 |
