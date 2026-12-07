---
type: Table Context
title: data-platform-handson-1223.logs_database_marts.mart_url_performance_v2
description: URL別・日別のレスポンスタイム統計（パーセンタイル付き）とエラー件数。実行時点から過去30日分のアクセスログを集計する
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_marts/tables/mart_url_performance_v2
tags:
  - bigquery
  - table-context
  - dbt-model
  - table
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance_v2.sql
    title: dbt のモデルの SQL
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database_marts.mart_url_performance_v2`

URL別・日別のレスポンスタイム統計（パーセンタイル付き）とエラー件数。実行時点から過去30日分のアクセスログを集計する

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_marts.mart_url_performance_v2`
- **種類:** テーブル（dbt `materialized: table`）
- **dbt のモデル:** `mart_url_performance_v2`（[dbt_logs_analysis/models/marts/mart_url_performance_v2.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance_v2.sql)）
- **説明の出典:** [dbt_logs_analysis/models/marts/schema.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/schema.yml)

## SQL の冒頭のコメント

> URL別パフォーマンス分析 v2（Macro活用版）

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `url_path` | URLパス | - |
| `date` | 集計日（UTC） | - |
| `total_requests` | 総リクエスト数 | - |
| `unique_visitors` | 異なるクライアントIPアドレスの数 | - |
| `avg_response_time_sec` | レスポンスタイムの平均（秒、小数3桁） | - |
| `min_response_time_sec` | レスポンスタイムの最小（秒、小数3桁） | - |
| `max_response_time_sec` | レスポンスタイムの最大（秒、小数3桁） | - |
| `stddev_response_time_sec` | レスポンスタイムの標準偏差（秒、小数3桁） | - |
| `p50_response_time_sec` | レスポンスタイムの50パーセンタイル（中央値、秒。APPROX_QUANTILES による近似値） | - |
| `p90_response_time_sec` | レスポンスタイムの90パーセンタイル（秒。APPROX_QUANTILES による近似値） | - |
| `p95_response_time_sec` | レスポンスタイムの95パーセンタイル（秒。APPROX_QUANTILES による近似値） | - |
| `p99_response_time_sec` | レスポンスタイムの99パーセンタイル（秒。APPROX_QUANTILES による近似値） | - |
| `avg_response_size_kb` | レスポンスサイズの平均（KB、小数2桁） | - |
| `error_count` | ステータスコードが400以上のリクエスト数 | - |
| `server_error_count` | ステータスコードが500以上のリクエスト数 | - |
| `client_error_count` | ステータスコードが400〜499のリクエスト数 | - |
| `error_rate_percent` | エラー率（%）。error_count を総リクエスト数で割った値（小数2桁） | - |

## 依存テーブル（dbt の ref / source）

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)

## 使われている先（dbt の exposures）

[dbt_logs_analysis/models/marts/exposures.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/exposures.yml) に書かれた利用先。

### weekly_performance_report（notebook、maturity: high）

> 週次パフォーマンスレポート（Jupyter Notebook）
>
> **内容:**
> - URL別パフォーマンストレンド分析
> - 前週比較
> - 改善推奨事項の自動生成
>
> **配信先:** 経営層、エンジニアリング責任者
