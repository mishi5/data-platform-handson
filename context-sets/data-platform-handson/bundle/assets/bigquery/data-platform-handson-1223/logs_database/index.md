# データセット: data-platform-handson-1223.logs_database

- dbt の source `raw`（[dbt_logs_analysis/models/staging/sources.yml](https://github.com/mishi5/data-platform-handson/blob/main/dbt_logs_analysis/models/staging/sources.yml)）: 生ログ（Lambda が S3 に出力した Parquet を bq load で読み込んだもの）

* [access](/assets/bigquery/data-platform-handson-1223/logs_database/access.md) - Webアクセスログ（Nginx形式のログを1リクエスト1行にしたもの）
* [app](/assets/bigquery/data-platform-handson-1223/logs_database/app.md) - アプリケーションログ（JSON形式のログを1イベント1行にしたもの）
