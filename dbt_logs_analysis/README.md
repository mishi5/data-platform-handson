Welcome to your new dbt project!

### Using the starter project

Try running the following commands:
- dbt run
- dbt test


### Resources:
- Learn more about dbt [in the docs](https://docs.getdbt.com/docs/introduction)
- Check out [Discourse](https://discourse.getdbt.com/) for commonly asked questions and answers
- Join the [chat](https://community.getdbt.com/) on Slack for live discussions and support
- Find [dbt events](https://events.getdbt.com) near you
- Check out [the blog](https://blog.getdbt.com/) for the latest news on dbt's development and best practices

### テーブルと列の説明（BigQuery の description）

- dbt のモデル（`logs_database_staging`・`logs_database_marts`）は、`models/*/schema.yml` の説明を正とする。`dbt_project.yml` の `+persist_docs`（`relation`・`columns`）で、`dbt run` / `dbt build` のたびに BigQuery のテーブルと列の説明に書き直される。列を足したら `schema.yml` にも説明を書く。
- 生ログ（`logs_database.access`・`app`）は dbt が作るテーブルではないので persist_docs が効かず、作っている仕組み（Phase 2 手順4の `bq load`）にも説明を持たせる場所が無い。`models/staging/sources.yml` の説明を正とし、BigQuery には同じ文を直接付けている（2026-12-08）。`sources.yml` を変えたら、BigQuery 側も付け直す。

```sql
-- 例: 列の説明だけを変える（テーブルは作り直さない）
ALTER TABLE `data-platform-handson-1223.logs_database.access`
  ALTER COLUMN `size` SET OPTIONS (description = "レスポンスサイズ（バイト）");
```

  1つのテーブルへのメタデータ更新は短時間に何回も流すとレート制限（`too many table update operations for this table`）に当たる。多くの列を変えるときは、`bq show --schema --format=prettyjson` で取ったスキーマの `description` だけを書き換え、`bq update --schema <file> <table>` で1回で更新する。
- `logs_database.access_backup`・`app_backup` には説明を付けていない。リポジトリに定義が無く、列が `access`・`app` と違う（`timestamp` が STRING で、`year`・`month`・`day` の列がある）。
