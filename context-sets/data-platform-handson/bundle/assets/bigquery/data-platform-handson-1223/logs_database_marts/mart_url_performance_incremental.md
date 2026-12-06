---
type: Table Context
title: data-platform-handson-1223.logs_database_marts.mart_url_performance_incremental
description: 説明なし
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database_marts/tables/mart_url_performance_incremental
tags:
  - bigquery
  - table-context
  - dbt-model
  - incremental
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance_incremental.sql
    title: dbt のモデルの SQL
---

# `data-platform-handson-1223.logs_database_marts.mart_url_performance_incremental`

説明なし

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_marts.mart_url_performance_incremental`
- **種類:** 増分テーブル（dbt `materialized: incremental`）
- **dbt のモデル:** `mart_url_performance_incremental`（[dbt_logs_analysis/models/marts/mart_url_performance_incremental.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance_incremental.sql)）
- **説明の出典:** なし（元の資料にテーブルの説明が無い）

## SQL の冒頭のコメント

> URL別パフォーマンス分析（Incremental版）
> Macroを活用した効率的な増分更新

## 増分の設定（dbt の config）

- `unique_key`: `['url_path', 'date']`
- `partition_by`: `{ 'field': 'date', 'data_type': 'date' }`
- `on_schema_change`: `sync_all_columns`

## 列

列の説明は dbt の YAML に無い。列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

## 依存テーブル（dbt の ref / source）

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)

## 使われている先（dbt の exposures）

[dbt_logs_analysis/models/marts/exposures.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/exposures.yml) に書かれた利用先。

### url_performance_dashboard（dashboard、maturity: high）

> URL別パフォーマンス監視ダッシュボード
>
> **目的:**
> - レスポンスタイムの監視
> - エラー率のトラッキング
> - ボトルネックURLの特定
>
> **更新頻度:** 毎日1回（日次バッチ）
>
> **利用者:**
> - SREチーム: パフォーマンス監視
> - プロダクトチーム: ユーザー体験改善

### weekly_performance_report（notebook、maturity: high）

> 週次パフォーマンスレポート（Jupyter Notebook）
>
> **内容:**
> - URL別パフォーマンストレンド分析
> - 前週比較
> - 改善推奨事項の自動生成
>
> **配信先:** 経営層、エンジニアリング責任者
