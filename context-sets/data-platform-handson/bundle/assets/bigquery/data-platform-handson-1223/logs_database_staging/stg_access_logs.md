---
type: Table Context
title: data-platform-handson-1223.logs_database_staging.stg_access_logs
description: クレンジング済みのWebアクセスログ
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_staging/tables/stg_access_logs
tags:
  - bigquery
  - table-context
  - dbt-model
  - view
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/stg_access_logs.sql
    title: dbt のモデルの SQL
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/schema.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database_staging.stg_access_logs`

クレンジング済みのWebアクセスログ

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_staging.stg_access_logs`
- **種類:** ビュー（dbt `materialized: view`）
- **dbt のモデル:** `stg_access_logs`（[dbt_logs_analysis/models/staging/stg_access_logs.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/stg_access_logs.sql)）
- **説明の出典:** [dbt_logs_analysis/models/staging/schema.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/schema.yml)

## SQL の冒頭のコメント

> Staging: Access Logs
> BigQuery版（Macro使用）

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `request_timestamp` | リクエストのタイムスタンプ | not_null |
| `client_ip` | クライアントIPアドレス | not_null |
| `http_method` | HTTPメソッド（大文字に揃えたもの） | - |
| `url_path` | URLパス（full_url から ? 以降のクエリ文字列を除いたもの） | - |
| `full_url` | リクエストされたURL（生ログの url のまま。クエリ文字列を含みうる） | - |
| `status_code` | HTTPステータスコード | not_null; accepted_values: 200, 201, 204, 301, 302, 304, 400, 401, 403, 404, 500, 502, 503 |
| `status_category` | ステータスカテゴリ（200〜299: success、300〜399: redirect、400〜499: client_error、500〜599: server_error、それ以外: unknown） | accepted_values: success, redirect, client_error, server_error, unknown |
| `response_size_kb` | レスポンスサイズ（KB。生ログの size（バイト）を1024で割ったもの） | - |
| `response_time_sec` | レスポンスタイム（秒） | not_null |

## 依存テーブル（dbt の ref / source）

- [`logs_database.access`](/assets/bigquery/data-platform-handson-1223/logs_database/access.md)

## このテーブルを参照する dbt のモデル

- [`logs_database_marts.mart_error_analysis`](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_error_analysis.md)
- [`logs_database_marts.mart_url_performance`](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance.md)
- [`logs_database_marts.mart_url_performance_incremental`](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_incremental.md)
- [`logs_database_marts.mart_url_performance_v2`](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_v2.md)
