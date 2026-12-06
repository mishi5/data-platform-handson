---
type: Table Context
title: data-platform-handson-1223.tech_news.article_chunks
description: 将来の RAG 検索用（現在は空）
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/tech_news/tables/article_chunks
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
---

# `data-platform-handson-1223.tech_news.article_chunks`

将来の RAG 検索用（現在は空）

## 概要

- **物理テーブル:** `data-platform-handson-1223.tech_news.article_chunks`
- **種類:** テーブル（Terraform `google_bigquery_table`）
- **定義:** `google_bigquery_table.article_chunks`（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）
- **説明の出典:** [news_pipeline/README.md](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/README.md)

## 列

| 列 | 型 | モード |
| :--- | :--- | :--- |
| `chunk_id` | STRING | REQUIRED |
| `article_id` | STRING | REQUIRED |
| `chunk_text` | STRING | NULLABLE |
| `embedding` | FLOAT64 | REPEATED |

列の説明は [news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf) に無い（列名・型・モードだけ）。
