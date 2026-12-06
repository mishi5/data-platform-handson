---
type: Table Context
title: data-platform-handson-1223.logs_database_marts.mart_url_performance_v2
description: 説明なし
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
---

# `data-platform-handson-1223.logs_database_marts.mart_url_performance_v2`

説明なし

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database_marts.mart_url_performance_v2`
- **種類:** テーブル（dbt `materialized: table`）
- **dbt のモデル:** `mart_url_performance_v2`（[dbt_logs_analysis/models/marts/mart_url_performance_v2.sql](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/marts/mart_url_performance_v2.sql)）
- **説明の出典:** なし（元の資料にテーブルの説明が無い）

## SQL の冒頭のコメント

> URL別パフォーマンス分析 v2（Macro活用版）

## 列

列の説明は dbt の YAML に無い。列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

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
