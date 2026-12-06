---
type: Context Set
title: data-platform-handson のログ分析と技術ニュースのテーブル
description: プロジェクト data-platform-handson-1223 の BigQuery テーブルの説明。Web アクセスログとアプリケーションログを dbt で整形・集計するデータセット（logs_database の生ログ、logs_database_staging のビュー、logs_database_marts の URL 別パフォーマンスとエラー分析）と、技術ニュースを収集・要約して Slack に通知するパイプラインのデータセット（tech_news の記事・要約・通知履歴・お気に入りなど）を収める。説明はリポジトリの dbt の YAML と SQL、Terraform、news_pipeline の README とコードから変換したもので、元の資料に説明が無いテーブルや列は「説明なし」としている。
generated:
  by: context-sets/data-platform-handson/0.1.0
---
# data-platform-handson のログ分析と技術ニュースのテーブル

プロジェクト data-platform-handson-1223 の BigQuery テーブルの説明。Web アクセスログとアプリケーションログを dbt で整形・集計するデータセット（logs_database の生ログ、logs_database_staging のビュー、logs_database_marts の URL 別パフォーマンスとエラー分析）と、技術ニュースを収集・要約して Slack に通知するパイプラインのデータセット（tech_news の記事・要約・通知履歴・お気に入りなど）を収める。説明はリポジトリの dbt の YAML と SQL、Terraform、news_pipeline の README とコードから変換したもので、元の資料に説明が無いテーブルや列は「説明なし」としている。

## この Context Set に載せていないテーブル

同じデータセットにあるが、リポジトリに定義や説明が無いため文書にしていないテーブル。

- `data-platform-handson-1223.logs_database.access_backup`: リポジトリに定義も説明も無い（dbt の sources にも Terraform にも無い）
- `data-platform-handson-1223.logs_database.app_backup`: リポジトリに定義も説明も無い（dbt の sources にも Terraform にも無い）
- `data-platform-handson-1223.tech_news.summaries_claude_relevance_v3`: news_pipeline/scripts/backfill_jev_relevance.py が summaries の relevance_score を付け直す前の値を退避した表（同スクリプトの BACKUP_TABLE）。Terraform に定義が無い
- `data-platform-handson-1223.tech_news.tech_news_weekly_usage`: リポジトリに定義も説明も無い

## 目次

* [データ資産](/assets/index.md) - BigQuery のテーブル文書（説明・列・依存関係・使われ方）
