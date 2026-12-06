---
type: Table Context
title: data-platform-handson-1223.tech_news.raw_articles
description: 収集した記事の原文（dedup の基準）。`content_status`（ok/pending/failed）と `retry_count` で本文取得リトライを管理
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/raw_articles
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

# `data-platform-handson-1223.tech_news.raw_articles`

収集した記事の原文（dedup の基準）。`content_status`（ok/pending/failed）と `retry_count` で本文取得リトライを管理

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.raw_articles`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.raw_articles`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** [news_pipeline/README.md](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/README.md)

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `article_id` | STRING | REQUIRED |
| `title` | STRING | REQUIRED |
| `url` | STRING | REQUIRED |
| `source` | STRING | REQUIRED |
| `published_at` | TIMESTAMP | NULLABLE |
| `collected_at` | TIMESTAMP | REQUIRED |
| `content` | STRING | NULLABLE |
| `content_status` | STRING | NULLABLE |
| `retry_count` | INT64 | NULLABLE |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `get_existing_urls` | 読み取り | - | raw_articles に保存済みの全 URL セットを返す（dedup 用）。 |
| `get_unnotified_summaries` | 読み取り | [`tech_news.notification_log`](/assets/bigquery/data-platform-handson-1223/tech_news/notification_log.md)、[`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | notification_log に記録されていないサマリーを返す（未通知分）。 |
| `insert_raw_articles` | 書き込み | - | 記事メタデータと本文を raw_articles テーブルに挿入する。 |
| `get_pending_articles` | 読み取り | - | 本文未取得（content_status='pending'）かつリトライ上限未満の記事を返す。 |
| `update_article_content` | 書き込み | - | pending 記事の本文・ステータス・retry_count を DML UPDATE で更新する。 |
| `get_outdated_summaries` | 読み取り | [`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | scoring_version が古い（NULL含む）summaries を本文付きで返す。 |
| `get_unsummarized_articles` | 読み取り | [`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | 本文はあるのに summaries が無い記事（orphan）を古い順で返す。 |
| `mark_article_summarized` | 書き込み | - | 再要約したが閾値未満だった記事を content_status='summarized'（終端）にする。 |
| `get_article_by_id` | 読み取り | [`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | 先頭8文字のIDプレフィックスで記事を取得。summaries + raw_articles を JOIN。 |
| `get_top_undived_article` | 読み取り | [`tech_news.deepdives`](/assets/bigquery/data-platform-handson-1223/tech_news/deepdives.md)、[`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | 深堀り未実施の記事の中でimportance_score最上位のものを返す。 |
