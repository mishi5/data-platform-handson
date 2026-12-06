---
type: Table Context
title: data-platform-handson-1223.ec_mart.dim_customers
description: 顧客マスタ。1行が1顧客。退会した顧客とテストアカウントも含む。
resource: projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/ec_mart/tables/dim_customers
tags:
  - bigquery
  - table-context
  - table
generated:
  by: context-set-sync/0.1.0
sources:
  - id: table-docs
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/includes/table_docs.js
    title: テーブルと列の説明（Dataform includes）
  - id: definition
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/dim_customers.sqlx
    title: テーブル定義（Dataform sqlx）
  - id: changelog
    resource: https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/docs/changelog/dim_customers.md
    title: 変更履歴
---

# `data-platform-handson-1223.ec_mart.dim_customers`

顧客マスタ。1行が1顧客。退会した顧客とテストアカウントも含む。

## 概要

- **物理テーブル:** `data-platform-handson-1223.ec_mart.dim_customers`
- **種類:** テーブル（Dataform `type: "table"`）
- **定義:** [dataform/definitions/marts/dim_customers.sqlx](https://github.com/mishi5/data-platform-handson/blob/main/samples/context-set-sync/dataform/definitions/marts/dim_customers.sqlx)

## 列

| 列 | 説明 |
| :--- | :--- |
| `customer_id` | 顧客ID。会員登録時に採番される。 |
| `registered_at` | 会員登録日時（UTC）。 |
| `prefecture` | 登録住所の都道府県。未入力の場合は NULL。 |
| `member_rank` | 会員ランク（regular / silver / gold）。毎月1日に前月までの購入額で更新される。 |
| `is_withdrawn` | 退会済みなら true。 |
| `withdrawn_at` | 退会日時（UTC）。2026-05-20 より前に退会した顧客は旧システムから移行したため NULL。 |
| `is_test_account` | 社内の動作確認用アカウントなら true。 |

## 依存テーブル

- `customers`（この Context Set には含まない）

## 関係する指標とナレッジ

- [アクティブ顧客数](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Factive-customers?project=data-platform-handson-1223)
- [テストアカウントを除外する](https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fknowledge%2Fexclude-test-accounts?project=data-platform-handson-1223)

## 変更履歴

新しい順。数値の比較では「影響する期間」を確かめる。

### 2026-05-20 退会の列（is_withdrawn / withdrawn_at）を追加した

- 影響する期間: 2026-05-20 より前に退会した顧客。is_withdrawn は正しいが、withdrawn_at は NULL（旧システムに退会日時が無かった）
- 数値の変化: なし（列の追加のみ）
- 理由: アクティブ顧客数から退会者を除くため

> つまずき: 退会者を除くときは withdrawn_at IS NULL ではなく is_withdrawn = false を使う。withdrawn_at だけで判定すると、2026-05-20 より前の退会者が残る。
