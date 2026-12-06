---
type: Table Context
title: data-platform-handson-1223.tech_news.summaries
description: Claude 生成サマリー（importance_score 閾値以上のみ）。`scoring_version` でスコアロジックの版を管理（/recalculate で再採点）
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/summaries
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

# `data-platform-handson-1223.tech_news.summaries`

Claude 生成サマリー（importance_score 閾値以上のみ）。`scoring_version` でスコアロジックの版を管理（/recalculate で再採点）

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.summaries`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.summaries`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** [news_pipeline/README.md](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/README.md)

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `article_id` | STRING | REQUIRED |
| `title` | STRING | REQUIRED |
| `url` | STRING | REQUIRED |
| `source` | STRING | REQUIRED |
| `summary` | STRING | NULLABLE |
| `tags` | STRING | REPEATED |
| `importance_score` | FLOAT64 | NULLABLE |
| `relevance_score` | FLOAT64 | NULLABLE |
| `scoring_version` | INT64 | NULLABLE |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `get_existing_summary_ids` | 読み取り | - | summaries に保存済みの article_id セットを返す（dedup 用）。 |
| `get_unnotified_summaries` | 読み取り | [`tech_news.notification_log`](/assets/bigquery/data-platform-handson-1223/tech_news/notification_log.md)、[`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) | notification_log に記録されていないサマリーを返す（未通知分）。 |
| `insert_summaries` | 書き込み | - | Claude 生成サマリーを summaries テーブルに挿入する。 |
| `get_outdated_summaries` | 読み取り | [`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) | scoring_version が古い（NULL含む）summaries を本文付きで返す。 |
| `update_summary_score` | 書き込み | - | summaries の importance_score と scoring_version を DML UPDATE で更新する。 |
| `get_unsummarized_articles` | 読み取り | [`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) | 本文はあるのに summaries が無い記事（orphan）を古い順で返す。 |
| `get_article_by_id` | 読み取り | [`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) | 先頭8文字のIDプレフィックスで記事を取得。summaries + raw_articles を JOIN。 |
| `get_top_undived_article` | 読み取り | [`tech_news.deepdives`](/assets/bigquery/data-platform-handson-1223/tech_news/deepdives.md)、[`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) | 深堀り未実施の記事の中でimportance_score最上位のものを返す。 |
| `get_favorites` | 読み取り | [`tech_news.favorites`](/assets/bigquery/data-platform-handson-1223/tech_news/favorites.md) | お気に入り記事一覧を返す（summariesと結合）。 |
| `get_favorite_tag_counts` | 読み取り | [`tech_news.favorites`](/assets/bigquery/data-platform-handson-1223/tech_news/favorites.md) | お気に入り記事に多いタグを出現数降順で返す（スコアリングのパーソナライズ用）。 |
