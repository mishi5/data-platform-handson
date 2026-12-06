---
type: Table Context
title: data-platform-handson-1223.logs_database_marts.mart_url_performance
description: URL別パフォーマンス分析テーブル（自動デプロイテスト）
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_marts/tables/mart_url_performance
tags:
  - bigquery
  - table-context
  - dbt-model
  - table
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance.sql
    title: dbt のモデルの SQL
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database_marts.mart_url_performance`

URL別パフォーマンス分析テーブル（自動デプロイテスト）

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_marts.mart_url_performance`
- **種類:** テーブル（dbt `materialized: table`）
- **dbt のモデル:** `mart_url_performance`（[dbt_logs_analysis/models/marts/mart_url_performance.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance.sql)）
- **説明の出典:** [dbt_logs_analysis/models/marts/schema.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml)

## SQL の冒頭のコメント

> URL別パフォーマンス分析
> ビジネス用途: パフォーマンス監視、ボトルネック特定

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `url_path` | URLパス | not_null |
| `date` | 集計日 | not_null |
| `total_requests` | 総リクエスト数 | not_null |
| `error_rate_percent` | エラー率（%） | not_null |

## 依存テーブル（dbt の ref / source）

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)
