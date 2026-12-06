---
type: Table Context
title: data-platform-handson-1223.logs_database.access
description: Web access logs (Nginx format)
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/logs_database/tables/access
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

# `data-platform-handson-1223.logs_database.access`

Web access logs (Nginx format)

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database.access`
- **種類:** テーブル（dbt の source。dbt の外で作られる）
- **dbt の source:** `source('raw', 'access')`
- **説明の出典:** [dbt_logs_analysis/models/staging/sources.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/sources.yml)

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `timestamp` | Request timestamp | - |
| `ip` | Client IP address | - |
| `status` | HTTP status code | - |
| `response_time` | Response time in seconds | - |

## このテーブルを参照する dbt のモデル

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)
