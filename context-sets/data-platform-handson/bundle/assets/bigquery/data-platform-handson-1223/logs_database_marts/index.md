# データセット: data-platform-handson-1223.logs_database_marts

- dbt のモデルが作るテーブル（[dbt_logs_analysis/dbt_project.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/dbt_project.yml) の設定でこのデータセットに置かれる）

* [mart_error_analysis](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_error_analysis.md) - エラー分析テーブル
* [mart_url_performance](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance.md) - URL別パフォーマンス分析テーブル（自動デプロイテスト）
* [mart_url_performance_incremental](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_incremental.md) - mart_url_performance_v2 と同じ集計を増分で積み上げるテーブル。初回は過去30日分を集計し、以降は前回までの最大の date より後の日だけを追加する
* [mart_url_performance_v2](/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_v2.md) - URL別・日別のレスポンスタイム統計（パーセンタイル付き）とエラー件数。実行時点から過去30日分のアクセスログを集計する
