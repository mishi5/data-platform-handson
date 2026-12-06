# データセット: data-platform-handson-1223.tech_news

- Terraform の `google_bigquery_dataset.tech_news` で定義（[news_pipeline/infra/bigquery.tf](https://github.com/mishi5/data-platform-handson/blob/main/news_pipeline/infra/bigquery.tf)）: 説明なし

* [article_chunks](/assets/bigquery/data-platform-handson-1223/tech_news/article_chunks.md) - 将来の RAG 検索用（現在は空）
* [deepdives](/assets/bigquery/data-platform-handson-1223/tech_news/deepdives.md) - 説明なし
* [favorites](/assets/bigquery/data-platform-handson-1223/tech_news/favorites.md) - 説明なし
* [notification_log](/assets/bigquery/data-platform-handson-1223/tech_news/notification_log.md) - Slack 通知済み article_id の記録
* [pipeline_logs](/assets/bigquery/data-platform-handson-1223/tech_news/pipeline_logs.md) - 説明なし
* [raw_articles](/assets/bigquery/data-platform-handson-1223/tech_news/raw_articles.md) - 収集した記事の原文（dedup の基準）。`content_status`（ok/pending/failed）と `retry_count` で本文取得リトライを管理
* [summaries](/assets/bigquery/data-platform-handson-1223/tech_news/summaries.md) - Claude 生成サマリー（importance_score 閾値以上のみ）。`scoring_version` でスコアロジックの版を管理（/recalculate で再採点）
