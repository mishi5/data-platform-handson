---
type: Table Context
title: data-platform-handson-1223.logs_database_staging.stg_app_logs
description: クレンジング済みのアプリケーションログ
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_staging/tables/stg_app_logs
tags:
  - bigquery
  - table-context
  - dbt-model
  - view
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/stg_app_logs.sql
    title: dbt のモデルの SQL
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/schema.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database_staging.stg_app_logs`

クレンジング済みのアプリケーションログ

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_staging.stg_app_logs`
- **種類:** ビュー（dbt `materialized: view`）
- **dbt のモデル:** `stg_app_logs`（[dbt_logs_analysis/models/staging/stg_app_logs.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/stg_app_logs.sql)）
- **説明の出典:** [dbt_logs_analysis/models/staging/schema.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/schema.yml)

## SQL の冒頭のコメント

> Staging: Application Logs
> BigQuery版（TIMESTAMPパーティション対応）

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `event_timestamp` | イベント発生時刻 | not_null |
| `log_level` | ログレベル（大文字に揃えたもの） | not_null; accepted_values: INFO, WARNING, ERROR |
| `event_action` | ユーザーの操作の種類（生ログの action） | - |
| `user_id` | ユーザーID | - |
| `session_id` | セッションID | - |
| `duration_ms` | 処理時間（ミリ秒） | - |
| `duration_sec` | 処理時間（秒。duration_ms を1000で割ったもの） | - |
| `error_type` | エラーの種類。log_level が ERROR の行だけ値があり、それ以外は NULL | - |
| `error_message` | エラーメッセージ。log_level が ERROR の行だけ値があり、それ以外は NULL | - |
| `client_ip` | クライアントIPアドレス（生ログの ip） | - |
| `endpoint` | リクエスト先のエンドポイント（URLパス） | - |

## 依存テーブル（dbt の ref / source）

- [`logs_database.app`](/assets/bigquery/data-platform-handson-1223/logs_database/app.md)

## このテーブルを参照する dbt のモデル

- [`logs_database_marts.mart_error_analysis`](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_error_analysis.md)
