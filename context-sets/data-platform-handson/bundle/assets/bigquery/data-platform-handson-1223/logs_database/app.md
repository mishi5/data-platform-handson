---
type: Table Context
title: data-platform-handson-1223.logs_database.app
description: Application logs (JSON format)
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database/tables/app
tags:
  - bigquery
  - table-context
  - dbt-source
  - source
generated:
  by: context-sets/data-platform-handson/0.1.0
sources:
  - id: dbt-yaml
    resource: https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/sources.yml
    title: dbt の YAML（テーブルと列の説明）
---

# `data-platform-handson-1223.logs_database.app`

Application logs (JSON format)

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database.app`
- **種類:** テーブル（dbt の source。dbt の外で作られる）
- **dbt の source:** `source('raw', 'app')`
- **説明の出典:** [dbt_logs_analysis/models/staging/sources.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/sources.yml)

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `timestamp` | Event timestamp | - |
| `level` | Log level (INFO, WARNING, ERROR) | - |
| `action` | User action | - |

## このテーブルを参照する dbt のモデル

- [`logs_database_staging.stg_app_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_app_logs.md)
