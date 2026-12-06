---
type: Table Context
title: data-platform-handson-1223.tech_news.notification_log
description: Slack 通知済み article_id の記録
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/notification_log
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
  - id: description
    resource: https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/README.md
    title: テーブルの説明
  - id: code
    resource: https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/collector/bq_client.py
    title: テーブルを読み書きするコード
---

# `data-platform-handson-1223.tech_news.notification_log`

Slack 通知済み article_id の記録

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.notification_log`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.notification_log`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** [news_pipeline/README.md](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/README.md)

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `article_id` | STRING | REQUIRED |
| `notified_at` | TIMESTAMP | REQUIRED |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `get_unnotified_summaries` | 読み取り | [`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md)、[`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | notification_log に記録されていないサマリーを返す（未通知分）。 |
| `mark_summaries_notified` | 書き込み | - | 通知済み article_id を notification_log にストリーミング挿入する。 |
