---
type: Table Context
title: data-platform-handson-1223.logs_database.access
description: Webアクセスログ（Nginx形式のログを1リクエスト1行にしたもの）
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

Webアクセスログ（Nginx形式のログを1リクエスト1行にしたもの）

## 概要

- **物理テーブル:** `data-platform-handson-1223.logs_database.access`
- **種類:** テーブル（dbt の source。dbt の外で作られる）
- **dbt の source:** `source('raw', 'access')`
- **説明の出典:** [dbt_logs_analysis/models/staging/sources.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/sources.yml)

## 列

dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。

| 列 | 説明 | dbt のテスト |
| :--- | :--- | :--- |
| `timestamp` | リクエストのタイムスタンプ（日単位パーティションの列） | - |
| `ip` | クライアントIPアドレス | - |
| `method` | HTTPメソッド（GET、POST など） | - |
| `url` | リクエストされたURL（Nginx のリクエスト行のパス。クエリ文字列を含みうる） | - |
| `status` | HTTPステータスコード | - |
| `size` | レスポンスサイズ（バイト） | - |
| `response_time` | レスポンスタイム（秒。Nginx ログの rt= の値） | - |

## このテーブルを参照する dbt のモデル

- [`logs_database_staging.stg_access_logs`](/assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs.md)
