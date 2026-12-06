---
type: Table Context
title: data-platform-handson-1223.tech_news.deepdives
description: 説明なし
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/deepdives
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

# `data-platform-handson-1223.tech_news.deepdives`

説明なし

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.deepdives`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.deepdives`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** なし（元の資料にテーブルの説明が無い）

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `article_id` | STRING | REQUIRED |
| `deepdive_text` | STRING | REQUIRED |
| `created_at` | TIMESTAMP | REQUIRED |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `get_deepdive` | 読み取り | - | 既存の深堀り結果を取得。なければ None。 |
| `insert_deepdive` | 書き込み | - | 深堀り結果を deepdives テーブルに保存する。 |
| `get_top_undived_article` | 読み取り | [`tech_news.raw_articles`](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md)、[`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | 深堀り未実施の記事の中でimportance_score最上位のものを返す。 |
