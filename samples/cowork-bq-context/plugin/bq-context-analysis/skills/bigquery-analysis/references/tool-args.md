# ツールの引数（2026-12-15 の tools/list から）

Google 管理のリモート MCP サーバーが `tools/list` で返した入力スキーマのうち、このスキルで使う引数だけを抜き出した。`*` は必須。

## Knowledge Catalog（`https://dataplex.googleapis.com/mcp`）

### search_entries

| 引数 | 型 | 内容 |
|---|---|---|
| `projectId`* | string | 呼び出しを帰属させるプロジェクト。`data-platform-handson-1223` |
| `query`* | string | 検索語。自然文の語と、`system=BIGQUERY`・`type=(TABLE\|VIEW)`・`parent:<dataset>`・`column:<列名>` のような絞り込みを並べられる |
| `location` | string | 既定は `global`。`contexts` で Context Set を指定するときは `asia-northeast1` を渡す（渡さないと結果が空になった） |
| `contexts` | string[] | 検索する範囲。Context Set は `projects/{project}/locations/{location}/entryGroups/{entry_group}` |
| `pageSize` | integer | 既定 10、最大 1000 |
| `pageToken` | string | 次のページ |

結果は `results[].dataplexEntry` で、`name`（次の `lookup_context` に渡す）、`entrySource.description`、`entrySource.resource`（対応する BigQuery のテーブルのエントリ）を持つ。

### lookup_context

| 引数 | 型 | 内容 |
|---|---|---|
| `projectId`* | string | `data-platform-handson-1223` |
| `location`* | string | `asia-northeast1`。`resources` はすべてこのロケーションのもの |
| `resources`* | string[] | 10 件まで。`projects/{project_id_or_number}/locations/{location}/entryGroups/{entry_group_id}/entries/{entry_id}` |
| `options` | object（値は string） | `format`（`yaml`・`xml`・`json`、既定 `yaml`）、`context_budget`（おおよその文字数で切り詰める）、`all_schema_fields`（`"true"` で全列） |

応答は `{"context": "<YAML の文字列>"}`。

## BigQuery（`https://bigquery.googleapis.com/mcp`）

### execute_sql_readonly

`SELECT` だけを実行できる（`CREATE TABLE ... AS SELECT` などは dryRun でも `MCP execute_sql_readonly tool allows only SELECT statements.` で断られた）。

| 引数 | 型 | 内容 |
|---|---|---|
| `projectId`* | string | 実行と課金のプロジェクト。`data-platform-handson-1223` |
| `query`* | string | GoogleSQL |
| `dryRun` | boolean | true なら実行せず、`totalBytesProcessed` などを返す |
| `jobTimeoutMs` | string（int64） | サーバー側でジョブを止めるまでの時間。数値で渡しても受け付けた |
| `timeoutMs` | integer | 応答を待つ時間。既定 20,000 |
| `labels` | object（値は string） | ジョブのラベル。キーと値は英小文字・数字・`_`・`-`、63 文字まで |

- `maximumBytesBilled` のような引数は無い。渡すと `Request contains an invalid argument.` になる。
- `location` の引数も無い。参照するテーブルのロケーション（このプロジェクトは `asia-northeast1`）で動く。
- 応答: `jobComplete`、`schema`、`rows`（`rows[].f[].v`）、`totalRows`、`totalBytesProcessed`、`totalBytesBilled`、`totalSlotMs`、`queryId`。時間内に終わらなければ `jobComplete: false` と `jobId`・`location`。3,000 行を超えると `pageToken` が付く。

### get_query_results

| 引数 | 型 | 内容 |
|---|---|---|
| `projectId`* | string | |
| `jobId`* | string | `execute_sql_readonly` が返した `jobId` |
| `location`* | string | 同じく返った `location` |
| `timeoutMs` | integer | 待つ時間 |
| `maxResults` | integer | 既定 3,000 |
| `pageToken` / `startIndex` | string | 続きの行（このスキルでは読み進めない） |

### get_job / get_table_info

- `get_job`: `projectId`*、`jobId`*、`location`*。ジョブの状態と `totalSlotMs` などの統計。短いクエリは `jobId` を返さず `queryId`（`...@...` の形）だけを返すことがあり、`queryId` は `get_job` に渡せない（`Invalid job ID`）。そのときは `execute_sql_readonly` の応答の `totalSlotMs` を見る。
- `get_table_info`: `projectId`*、`datasetId`*、`tableId`*。テーブルのスキーマ・行数・サイズ。Knowledge Catalog に載っていないテーブルの列を確かめるときに使う。
