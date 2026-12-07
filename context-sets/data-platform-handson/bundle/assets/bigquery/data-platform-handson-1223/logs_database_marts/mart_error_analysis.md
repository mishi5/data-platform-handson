---
type: Table Context
title: data-platform-handson-1223.logs_database_marts.mart_error_analysis
description: エラー分析テーブル
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_marts/tables/mart_error_analysis
tags:
  - bigquery
  - table-context
  - dbt-model
  - table
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_error_analysis.sql
    title: dbt のモデルの SQL
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database_marts.mart_error_analysis`

エラー分析テーブル

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_marts.mart_error_analysis`
- **種類:** テーブル（dbt `materialized: table`）
- **dbt のモデル:** `mart_error_analysis`（[dbt_logs_analysis/models/marts/mart_error_analysis.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_error_analysis.sql)）
- **説明の出典:** [dbt_logs_analysis/models/marts/schema.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml)

## SQL の冒頭のコメント

> エラー分析
> ビジネス用途: 障害対応、品質改善

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `date` | 発生日（UTC） | not_null |
| `hour` | 発生時刻の時（0〜23、UTC） | - |
| `error_source` | エラーソース（app_error: アプリケーションログの ERROR、http_error: アクセスログの 4xx・5xx） | accepted_values: app_error, http_error |
| `error_detail` | エラーの内容（app_error は error_type、http_error は「HTTP <ステータスコード>」） | - |
| `error_count` | エラー件数 | not_null |
| `affected_users` | エラーが起きた異なるユーザーIDの数（http_error はアクセスログにユーザーIDが無いため常に 0） | - |
| `affected_ips` | エラーが起きた異なるクライアントIPアドレスの数 | - |
| `cumulative_errors_today` | 同じ日の0時からその時までのエラー件数の累計（error_source・error_detail をまたいだ合計） | - |

## 依存テーブル（dbt の ref / source）

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)
- [`logs_database_staging.stg_app_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_app_logs.md)

## 使われている先（dbt の exposures）

[dbt_logs_analysis/models/marts/exposures.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/exposures.yml) に書かれた利用先。

### error_monitoring_alert（application、maturity: medium）

> エラー監視アラートシステム
>
> **機能:**
> - エラー率が5%を超えたらSlack通知
> - 特定エラータイプの集中検知
> - 時間帯別エラートレンド分析
>
> **SLA:** エラー検知から5分以内に通知
