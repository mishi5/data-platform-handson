---
type: Table Context
title: data-platform-handson-1223.tech_news.favorites
description: 説明なし
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/favorites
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

# `data-platform-handson-1223.tech_news.favorites`

説明なし

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.favorites`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.favorites`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** なし（元の資料にテーブルの説明が無い）

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `article_id` | STRING | REQUIRED |
| `favorited_at` | TIMESTAMP | REQUIRED |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。

## 読み書きするコード（`news_pipeline/collector/bq_client.py`）

関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。

| 関数 | 操作 | 一緒に参照するテーブル | 説明 |
| :--- | :--- | :--- | :--- |
| `get_favorites` | 読み取り | [`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | お気に入り記事一覧を返す（summariesと結合）。 |
| `delete_favorite` | 書き込み | - | お気に入りから記事を削除する。 |
| `insert_favorite` | 書き込み | - | 記事をお気に入りテーブルに追加する。 |
| `get_favorite_tag_counts` | 読み取り | [`tech_news.summaries`](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) | お気に入り記事に多いタグを出現数降順で返す（スコアリングのパーソナライズ用）。 |
| `is_favorited` | 読み取り | - | 記事がすでにお気に入り済みか確認する。 |
