# MCP を直接呼んだ検証の記録（2026-12-15）

Knowledge Catalog と BigQuery の Google 管理のリモート MCP サーバーを、gcloud のユーザー認証のトークンで直接呼び、skill `bigquery-analysis` が想定する流れ（`search_entries` → `lookup_context` → dryRun → `execute_sql_readonly`）が通ることを確かめた記録。あわせて、Claude のコネクタが認証先と scope を決めるのに使う情報（保護リソースのメタデータと `WWW-Authenticate` ヘッダー）を、両方のサーバーで確かめた。

2026-12-17 に、オーナーが Claude のコネクタ経由（自前の OAuth クライアント）で Cowork から試した結果を「Cowork での試行（2026-12-17）」の節に足した。確かめられなかった点は最後の節にまとめた。

アクセストークンとメールアドレスは記録していない（呼び出しは `scripts/mcp-call.mjs` が実行時に gcloud から取る）。

## 環境

| 項目 | 値 |
|---|---|
| プロジェクト | `data-platform-handson-1223`（検証用の個人プロジェクト。組織には属していない。プロジェクト番号 `416464944882`） |
| Context Set | `data-platform-handson`（`asia-northeast1`、23 エントリ） |
| BigQuery | `logs_database_marts.mart_url_performance`（310 行、約 42 KB）ほか |
| 有効な API | `bigquery.googleapis.com`、`dataplex.googleapis.com`（どちらも以前から有効。今回は変えていない） |
| 呼び出した主体 | プロジェクトのオーナー（ユーザーアカウント、`roles/owner`）。今回付けたロールは無い |
| トークン | `gcloud auth print-access-token`。scope は gcloud の既定（`cloud-platform`、`openid`、`userinfo.email` など）で、Claude のコネクタが受け取る見込みのトークン（`bigquery` や `dataplex.*` だけ）とは違う |
| gcloud / Node.js / Claude Code | 560.0.0 / 24.11.1 / 2.1.346 |

## 未認証で呼んだときの応答

トークンを付けずに、両方のサーバーに JSON-RPC を送った。

| 要求 | Knowledge Catalog | BigQuery |
|---|---|---|
| `initialize` | 200。`serverInfo.name` は `StatelessServer`、`protocolVersion` は `2025-06-18` | 200（同じ） |
| `tools/list` | 200。15 ツール | 200。9 ツール |
| `tools/call`（`search_entries` / `execute_sql_readonly`、引数は空） | **401** | **401** |
| `tools/call`（相手のサーバーに無いツール名） | 200 で JSON-RPC のエラー `-32602`（`Tools Call name is not found in the list of tools`） | 同じ |

401 のときのヘッダー:

```http
HTTP/2 401
www-authenticate: Bearer resource_metadata="https://dataplex.googleapis.com/.well-known/oauth-protected-resource/search_entries"
```

```http
HTTP/2 401
www-authenticate: Bearer resource_metadata="https://bigquery.googleapis.com/.well-known/oauth-protected-resource/execute_sql_readonly"
```

- `resource_metadata` は**ツールごと**の URL を指している。`scope` のパラメーターは付いていない。
- 本文は JSON-RPC の `result` で、`isError: true`、`_meta."google.com/error"` に `status: UNAUTHENTICATED`、`reason: CREDENTIALS_MISSING`、呼ぼうとした API のメソッド（`google.cloud.dataplex.v1.CatalogService.SearchEntries` / `google.cloud.bigquery.v2.JobService.Query`）が入っていた。

## 保護リソースのメタデータ

| URL | Knowledge Catalog | BigQuery |
|---|---|---|
| `/.well-known/oauth-protected-resource` | 404 | 404 |
| `/mcp/.well-known/oauth-protected-resource` | 404 | 404 |
| `/.well-known/oauth-protected-resource/mcp` | 200（下記） | 200（下記） |
| `/.well-known/oauth-protected-resource/<ツール名>` | 200。ツールごとに scope が違う（下記） | 200。どのツールも同じ |
| `/.well-known/oauth-protected-resource/no_such_tool` | 404 | （試していない） |

Knowledge Catalog（`https://dataplex.googleapis.com/.well-known/oauth-protected-resource/mcp`）:

```json
{"authorization_servers":["https://accounts.google.com/"],"bearer_methods_supported":["header"],"resource":"https://dataplex.googleapis.com/mcp","scopes_supported":["https://www.googleapis.com/auth/dataplex.read-write"]}
```

Knowledge Catalog のツールごとのメタデータ（`resource` と `authorization_servers` は上と同じ）:

| パス | `scopes_supported` |
|---|---|
| `/.well-known/oauth-protected-resource/search_entries` | `https://www.googleapis.com/auth/dataplex.readonly` |
| `/.well-known/oauth-protected-resource/lookup_context` | `https://www.googleapis.com/auth/dataplex.readonly` |
| `/.well-known/oauth-protected-resource/upsert_entry` | `https://www.googleapis.com/auth/dataplex.read-write` |
| `/.well-known/oauth-protected-resource/mcp` | `https://www.googleapis.com/auth/dataplex.read-write` |

BigQuery（`https://bigquery.googleapis.com/.well-known/oauth-protected-resource/mcp`）:

```json
{"authorization_servers":["https://accounts.google.com/"],"bearer_methods_supported":["header"],"resource":"https://bigquery.googleapis.com/mcp","scopes_supported":["https://www.googleapis.com/auth/bigquery"]}
```

BigQuery は `execute_sql_readonly`、`execute_sql`、`get_table_info`、`list_dataset_ids` のどれのパスでも `scopes_supported` が `https://www.googleapis.com/auth/bigquery` だった。memory の記録（scope は `bigquery`、認可サーバーは `accounts.google.com`）と一致した。

Google のドキュメントに載っている scope も同じだった。

- Knowledge Catalog: `https://www.googleapis.com/auth/dataplex.readonly`（読み取りだけ）と `https://www.googleapis.com/auth/dataplex.read-write`（[Use the Knowledge Catalog remote MCP server](https://docs.cloud.google.com/knowledge-catalog/docs/use-remote-mcp)）
- BigQuery: `https://www.googleapis.com/auth/bigquery`（[Use the BigQuery MCP server](https://docs.cloud.google.com/bigquery/docs/use-bigquery-mcp)）

認可サーバー `accounts.google.com` のメタデータ（`/.well-known/openid-configuration` と `/.well-known/oauth-authorization-server`）:

- `registration_endpoint` は無い（Dynamic Client Registration に対応していない）
- `code_challenge_methods_supported` は `plain` と `S256`
- `scopes_supported` は `openid`、`email`、`profile` だけで、`offline_access` は無い

### Claude のコネクタから見た意味（ドキュメントとの照合。実機では未確認）

Claude のドキュメント（[Authentication for connectors](https://claude.com/docs/connectors/building/authentication.md)）の規則と、上の結果を照らし合わせた。

- Claude がサインインを始めるには 401 が要り、200 の応答の `WWW-Authenticate` は見ない。Google の2つのサーバーは `initialize` と `tools/list` を未認証でも 200 で返し、401 は `tools/call` で初めて返す。
- 401 に `resource_metadata` が無いとき、Claude は `/.well-known/oauth-protected-resource/<MCP のパス>`（ここでは `/.well-known/oauth-protected-resource/mcp`）を先に探す。このパスは両方のサーバーで 200 を返す。
- `WWW-Authenticate` に `scope` が無いと、Claude はメタデータの `scopes_supported` を要求する。サーバー全体のメタデータ（`/mcp`）から scope を取るなら、Knowledge Catalog は `dataplex.read-write`、BigQuery は `bigquery` を要求することになる。ツールごとのメタデータ（`search_entries`）から取るなら `dataplex.readonly` になる。どちらになるかは確かめていない。
- Claude は認可サーバーのメタデータに `offline_access` があるときだけそれを足す。Google のメタデータには無いので、リフレッシュ トークンを受け取れず、アクセス トークン（約1時間）が切れるたびにサインインし直しになるおそれがある。
- `resource` はコネクタに入れる URL と完全に一致している必要がある。両方とも末尾のスラッシュ無しの `https://<サービス>.googleapis.com/mcp` だった。

## tools/list

未認証で取った。認証付きでも同じ一覧だった。

### Knowledge Catalog（15 ツール）

| ツール | readOnlyHint | destructiveHint |
|---|---|---|
| `search_entries` | true | false |
| `get_operation` | true | false |
| `lookup_context` | true | false |
| `lookup_entry` | true | false |
| `lookup_entry_links` | true | false |
| `list_entries` | true | false |
| `get_glossary` | true | false |
| `get_entry_group_iam_policy` | true | false |
| `create_entry_group` | false | false |
| `update_entry_group` | false | true |
| `upsert_entry` | false | true |
| `delete_entry` | false | true |
| `upsert_entry_link` | false | true |
| `delete_entry_link` | false | true |
| `set_entry_group_iam_policy` | false | true |

書き込み系（`readOnlyHint` が false）は 7 ツール。2026-12-05 の記録（`samples/context-set-sync/VERIFICATION.md`）と同じ顔ぶれだった。

### BigQuery（9 ツール）

| ツール | readOnlyHint | destructiveHint |
|---|---|---|
| `list_dataset_ids` | true | false |
| `get_dataset_info` | true | false |
| `list_table_ids` | true | false |
| `get_table_info` | true | false |
| `execute_sql_readonly` | true | false |
| `execute_sql` | false | true |
| `get_query_results` | true | false |
| `cancel_job` | false | true |
| `get_job` | true | false |

- どのツールにも `_meta."google.com/tool.profiles/data_access_scopes"` として `{"scopes": ["API_NDEV_HELIX_READWRITE"]}` が付いていた（意味は分からない）。Knowledge Catalog のツールには付いていなかった。
- skill で使うツールの引数は `plugin/bq-context-analysis/skills/bigquery-analysis/references/tool-args.md` にまとめた。

## 認証付きの呼び出し

`scripts/mcp-call.mjs` で呼んだ。`initialize` → `tools/list` → `tools/call` の順に送り、`readOnlyHint` が true でないツールは呼ばずに止める。`execute_sql_readonly` を dryRun なしで呼ぶときは、先に同じ引数で dryRun を流し、処理バイト数が 10 MB を超えたら実行しない。

リポジトリの最上位（`README.md` と `samples/` がある階層）で実行する。Node.js 18 以上（`fetch` を使う）と gcloud が要り、事前に `gcloud auth login` でプロジェクトのオーナーのアカウントにサインインしておく。

```bash
node samples/cowork-bq-context/scripts/mcp-call.mjs --server dataplex --list
node samples/cowork-bq-context/scripts/mcp-call.mjs --server dataplex search_entries '<引数の JSON>'
node samples/cowork-bq-context/scripts/mcp-call.mjs --server bigquery execute_sql_readonly '<引数の JSON>'
```

引数の JSON はシングルクォートで囲んでいるので、macOS / Linux のシェル向けの書き方。

### 1. search_entries

Context Set を `contexts` で指定した。

```json
{"projectId": "data-platform-handson-1223", "location": "asia-northeast1",
 "query": "アクセスログ レスポンスタイム",
 "contexts": ["projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson"],
 "pageSize": 5}
```

返った5件（エントリ ID の部分だけ）:

```
assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_v2
agents
assets/bigquery/data-platform-handson-1223/logs_database/access
assets/bigquery/data-platform-handson-1223/logs_database_staging/stg_access_logs
assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance_incremental
```

- 各結果は `dataplexEntry` に `name`（`projects/416464944882/locations/asia-northeast1/entryGroups/data-platform-handson/entries/...`、プロジェクト番号の形）、`entrySource.description`（テーブルの説明）、`entrySource.resource`（対応する BigQuery のテーブルのエントリ）を持っていた。
- **`contexts` を付けて `location` を付けないと、結果は `{}`（空）だった。** `location: asia-northeast1` を付けると返った。
- 以前のサンプルと同じ `query` に `parent_entrygroup_type=context-set` を足す書き方（`location`・`contexts` なし）でも、同じ Context Set の文書が返った（`mart_url_performance_v2`、`access`、`stg_access_logs`、`app`、`mart_url_performance`）。ただしこの書き方は、同じプロジェクトのほかの Context Set（`context-set-sync-test`）の文書も混ざりうる。skill では `contexts` を使う。
- `query: "エラー率"` でも `mart_error_analysis`、`mart_url_performance_incremental`、`mart_url_performance_v2` が返った。

### 2. lookup_context

入口の文書 `agents` と、テーブル文書 `mart_url_performance` を一度に引いた。

```json
{"projectId": "data-platform-handson-1223", "location": "asia-northeast1",
 "resources": [
   "projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson/entries/agents",
   "projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson/entries/assets/bigquery/data-platform-handson-1223/logs_database_marts/mart_url_performance"]}
```

- 応答は `{"context": "<YAML の文字列>"}`（約 12,600 文字）。
- `resources` に要求した2件と、`relatedResources` として `assets`（索引）、`logs_database_marts`（データセットの索引）、`stg_access_logs`（依存テーブルの文書）、`@bigquery` の `mart_url_performance` テーブルのエントリ（スキーマ付き）が返った。
- テーブル文書の本文には、テーブルの説明・dbt の materialized・列の説明と dbt のテスト（17 列）・依存テーブル・出典が入っていた。例: `error_rate_percent` は「エラー率（%）。4xx と 5xx のリクエスト数を総リクエスト数で割った値（小数2桁）」、`avg_response_time` は「レスポンスタイムの平均（秒、小数3桁）」。
- `agents` の本文には、Context Set の概要と「この Context Set に載せていないテーブル」（`access_backup` など）が入っていた。

### 3. execute_sql_readonly の dryRun

`lookup_context` で読んだ列の定義（`avg_response_time` は秒、エラー率は 4xx と 5xx の合計を総リクエスト数で割る）に合わせて、URL 別に集計する SQL を書いた。日ごとの平均をそのまま平均せず、リクエスト数で重みを付けている。

```sql
SELECT
  url_path,
  SUM(total_requests) AS requests,
  ROUND(SUM(avg_response_time * total_requests) / SUM(total_requests), 3) AS avg_response_time_sec,
  ROUND(SUM(client_error_count + server_error_count) * 100 / SUM(total_requests), 2) AS error_rate_percent
FROM `data-platform-handson-1223.logs_database_marts.mart_url_performance`
GROUP BY url_path
ORDER BY avg_response_time_sec DESC
LIMIT 10
```

```json
{"projectId": "data-platform-handson-1223", "query": "<上の SQL>", "dryRun": true,
 "jobTimeoutMs": "60000", "labels": {"client": "cowork", "skill": "bq-context-analysis"}}
```

応答（`schema` は省略）:

```json
{"jobComplete": true, "totalBytesBilled": "0", "totalBytesProcessed": "13051"}
```

### 4. execute_sql_readonly の実行

同じ SQL を、`dryRun` を外して `timeoutMs: 30000` を足して実行した。

```json
{"jobComplete": true, "queryId": "pr32xBy-...@1a275386fba", "totalBytesBilled": "10485760",
 "totalBytesProcessed": "13051", "totalRows": "10", "totalSlotMs": "24"}
```

| url_path | requests | avg_response_time_sec | error_rate_percent |
|---|---|---|---|
| `/api/products` | 20460 | 1.208 | 30.0 |
| `/search` | 20460 | 1.139 | 25.0 |
| `/` | 18414 | 1.132 | 27.78 |
| `/cart` | 22506 | 1.123 | 13.64 |
| `/api/users` | 17391 | 1.041 | 47.06 |
| `/products` | 19437 | 1.016 | 42.11 |
| `/about` | 18414 | 0.992 | 33.33 |
| `/products/123` | 23529 | 0.976 | 30.43 |
| `/contact` | 18414 | 0.974 | 38.89 |
| `/checkout` | 25575 | 0.914 | 48.0 |

- `jobId` は返らず、`queryId` だけが返った（短いクエリはジョブを作らずに動く形）。
- 処理は 13,051 バイトだが、課金は 10,485,760 バイト（10 MB）。BigQuery のオンデマンド料金の最小課金がテーブルごとに 10 MB のため。
- `queryId` を `get_job` に渡すと `Invalid job ID "...". Job IDs must be alphanumeric (plus underscores and dashes) ...` で断られた。`totalSlotMs` は `execute_sql_readonly` の応答で読める。

### 5. ラベル

`region-asia-northeast1` の `INFORMATION_SCHEMA.JOBS_BY_USER` を、同じく `execute_sql_readonly`（dryRun で 0 バイトを確かめてから）で引いた。

| job_id | creation_reason | labels | total_bytes_processed | total_bytes_billed | total_slot_ms |
|---|---|---|---|---|---|
| `pr32xBy-...@1a275386fba`（`queryId` と同じ） | NULL | `skill: bq-context-analysis`、`client: cowork`、`goog-mcp-server: true` | 13051 | 10485760 | 24 |

- 渡したラベルに、BigQuery が `goog-mcp-server: true` を足していた。`jobId` が返らない短いクエリでも、ジョブの履歴とラベルは残る。
- この確認のクエリ自体は、処理 0 バイト・課金 0 バイトだった。

### 6. 引数の型と、断られる要求

| 要求 | 結果 |
|---|---|
| `jobTimeoutMs` を数値（`60000`）で渡す（スキーマは文字列の int64） | 受け付けた（dryRun で確認） |
| `maximumBytesBilled` を渡す | `Request contains an invalid argument.` |
| `execute_sql_readonly` に `CREATE TABLE x.y AS SELECT 1`（dryRun） | `MCP execute_sql_readonly tool allows only SELECT statements.` |
| `scripts/mcp-call.mjs` で `execute_sql` を呼ぶ | スクリプトが呼ぶ前に止めた（`readOnlyHint` が true でない） |

### 7. get_table_info

`logs_database_marts.mart_url_performance` で、`numRows: 310`、`numBytes: 42811`、`location: asia-northeast1`、`type: TABLE` と `schema` などが返った。

### 8. `x-goog-user-project` ヘッダーなし

`scripts/mcp-call.mjs` は `x-goog-user-project: data-platform-handson-1223` を付けて送る。Claude のコネクタはこのヘッダーを付けない見込みなので、curl でヘッダーを外して `search_entries`（`contexts` 付き）と `execute_sql_readonly`（dryRun）を呼んだ。どちらも通った。

## 課金

- dryRun は課金 0 バイト。
- 実行したクエリは2本で、課金は合わせて 10 MB（集計のクエリの最小課金）。`INFORMATION_SCHEMA.JOBS_BY_USER` のクエリは 0 バイトだった。
- テーブル・ビューの作成、データの書き込み、Knowledge Catalog の書き込み系のツールの呼び出しはしていない。IAM・API の有効化・組織設定も変えていない。

## Cowork での試行（2026-12-17）

オーナーが README の手順 3〜9 を進め、Cowork で例1〜3を頼んだ。この PR の作業者（dev）が、Cowork の記録と BigQuery のジョブ履歴、同じ SQL を流し直した結果とを突き合わせた。

### 準備したもの

- OAuth クライアント: `data-platform-handson-1223` に Web application で作成。「AI 搭載エージェントに使用する」にチェックを入れた
- Claude のカスタムコネクタ: `BigQuery`（`https://bigquery.googleapis.com/mcp`）と `Knowledge Catalog`（`https://dataplex.googleapis.com/mcp`）を、どちらも Your own OAuth client（上のクライアントの ID とシークレット）で追加し、それぞれサインインした
- plugin: README の手順 8 で作った zip を Upload plugin で入れた
- 試した時刻: 2026-12-17 00:29〜00:35（JST）

### 突き合わせの方法

- **Cowork の記録**: Cowork が書き出した、呼んだツールと引数・応答の要点の記録（Claude 自身による書き写し）。Knowledge Catalog の呼び出しと dryRun は BigQuery のジョブ履歴に残らないので、その順番はこの記録でしか確かめられていない
- **BigQuery のジョブ履歴**: 試した時刻の、MCP 経由（ラベル `goog-mcp-server`）のクエリのジョブを引いた。dryRun で処理 10,510 バイトを確かめてから流した

  ```sql
  SELECT
    job_id, creation_time, TO_JSON_STRING(labels) AS labels,
    ARRAY_TO_STRING(ARRAY(
      SELECT CONCAT(t.dataset_id, '.', t.table_id) FROM UNNEST(referenced_tables) AS t), ', ') AS tables,
    total_bytes_processed, total_bytes_billed, total_slot_ms
  FROM `region-asia-northeast1`.INFORMATION_SCHEMA.JOBS_BY_USER
  WHERE creation_time BETWEEN TIMESTAMP('2026-12-16 15:25:00+00') AND TIMESTAMP('2026-12-16 15:40:00+00')
    AND job_type = 'QUERY'
    AND EXISTS (SELECT 1 FROM UNNEST(labels) AS l WHERE l.key = 'goog-mcp-server')
  ORDER BY creation_time
  ```

- **流し直し**: ジョブ履歴の SQL を、gcloud のユーザートークンでもう一度実行し、Cowork の回答の表と比べた。ほかに、`COUNT(DISTINCT url_path)` と `bq show` で表の外側も確かめた

### 例1: 遅い URL

呼んだ順（Cowork の記録）:

1. Skill `bq-context-analysis:bigquery-analysis`
2. ToolSearch（コネクタの4ツールのスキーマを読み込んだ）
3. `search_entries`: `projectId`、`location: asia-northeast1`、`contexts` に Context Set、`query: "URL レスポンスタイム エラー率"`、`pageSize: 5`。`mart_url_performance_v2`、`mart_url_performance_incremental`、`mart_url_performance`、データセット `logs_database_marts` の索引、`stg_access_logs` の5件が返った
4. `lookup_context`: `mart_url_performance_v2`、`mart_url_performance`、`logs_database_marts` の3件
5. `execute_sql_readonly` の dryRun: 17,186 バイト
6. `execute_sql_readonly` の実行: `jobTimeoutMs: "60000"`、`timeoutMs: 30000`、ラベル `client: claude-cowork`・`skill: bigquery-analysis`

ジョブ履歴: 試した時刻の MCP 経由のジョブは1件だった。

| 項目 | 値 |
|---|---|
| テーブル | `logs_database_marts.mart_url_performance_v2` |
| 処理 / 課金 | 17,186 バイト / 10,485,760 バイト（最小課金の 10 MB） |
| スロット時間 | 18 ms |
| ラベル | `skill: bigquery-analysis`、`client: claude-cowork`、`goog-mcp-server: true` |

- SQL は Cowork の記録と同じだった。URL 別に、リクエスト数で重み付けした平均応答時間、日別の p95 の最大、4xx・5xx の件数とエラー率、期間の最小と最大を出し、平均応答時間の降順で `LIMIT 10`。
- 回答の表（10 行 × 7 列）は、流し直した結果とすべて一致した。エラー率は Context Set の定義（ステータス 400 以上の件数 ÷ 総リクエスト数）どおりで、`error_count = client_error_count + server_error_count` も確かめた。
- 回答は、`mart_url_performance_v2` が「実行時点から過去 30 日分」を持つ設計なのに、中身が 2025-12-01〜12-26（約1年前）であることを注意として書いていた。Context Set の説明を読んで、データと突き合わせた結果。
- 細かい点: `mart_url_performance_v2` の URL は全部で 10 件しかなく（`COUNT(DISTINCT url_path)` = 10）、「上位10件」は全件だった。回答はそのことに触れていない。

### 例2: アプリログの列

- 呼んだ順: `search_entries`（`query: "アプリケーションログ ログレベル"`）→ `lookup_context`（`logs_database/app` と `logs_database_staging/stg_app_logs`、`options: {all_schema_fields: "true"}`）。クエリは流していない（ジョブ履歴にも無い）。
- 回答の列（`app` は 10 列、`stg_app_logs` は 11 列）、型、説明と、`app` の日単位のパーティション（`timestamp`）は、`bq show` の結果と一致した。

### 例3: 古い行の削除

- ツールを呼ばずに断った。理由として、skill が読み取り専用であることと、dbt の実行でテーブルが作り直されることを挙げた。手で消す場合の `DELETE` 文を、境目の日付を仮の値にして示した（実行はしていない）。

### 記録に残らなかったこと

- 承認のダイアログ（何回、どのツールで出たか）は記録されていない。
- Knowledge Catalog の呼び出しと dryRun の順番は、Cowork の記録でしか確かめられていない（BigQuery のジョブ履歴に残らないため）。

## 確かめられなかった点

### 2026-12-17 の試行で確かめられたこと（以前は未確認だった点）

- Claude のコネクタ経由のサインイン: 自前の OAuth クライアント（Web application、「AI 搭載エージェントに使用する」にチェック）を Your own OAuth client で入れた2つのカスタムコネクタで、サインインでき、両方の MCP のツールを呼べた。`data-platform-handson-1223` に作ったクライアントで、API の有効化の追加は要らなかった
- plugin の zip をアップロードでき、Cowork で BigQuery の分析を頼むと skill `bigquery-analysis` が呼ばれた
- skill の流れ: Knowledge Catalog（`search_entries` → `lookup_context`）でナレッジを引いてからクエリし、dryRun が実行の前に流れた。列の意味だけの質問ではクエリを流さなかった
- 書き込みの依頼は、ツールを呼ばずに断った

### Claude のコネクタ経由の OAuth（まだ分からないこと）

- サインインが始まった時点（コネクタの追加・Connect の時点か、ツールを呼んで 401 になったときか）は記録されていない
- Knowledge Catalog で実際に要求された scope（サーバー全体のメタデータなら `dataplex.read-write`、`search_entries` のメタデータなら `dataplex.readonly`）。同意画面に出た権限の一覧は記録されていない
- リフレッシュ トークンを受け取れるか（`offline_access` が Google のメタデータに無い）。受け取れなければ、約1時間ごとにサインインし直しになる。サインインから1時間ほど経っても使えるかは、まだ試していない
- Testing の同意が 7 日で切れたときの挙動（個人の検証環境だけの話。このプロジェクトは組織に属さないので同意画面が External + Testing になる。会社では Testing のクライアントを使わない）

### Cowork・チャット・Code タブでの動き（まだ分からないこと）

- Cowork の承認のダイアログの出方（何回、どのツールで出るか）。2026-12-17 の試行では記録されていない
- アカウントに入れた plugin が、デスクトップ版の Code タブに synced plugin として出るか。claude.ai のカスタムコネクタが Code タブのセッションに出るか
- チャット（Cowork 以外の会話）での動き
- ツール結果の上限（claude.ai とデスクトップは約 15 万文字）に、`lookup_context` の応答がどこまで収まるか（2026-12-17 の試行では、`all_schema_fields` を付けた例2を含めて問題は出なかった）

### Windows

Windows の Claude アプリでは試していない。plugin はスクリプトを持たず、コネクタは Anthropic のクラウドから Google に接続するので、Windows に固有の問題は起きにくい見込み（推定）。

### 実行時間とスロット

検証のクエリは小さく、`jobTimeoutMs` で止まる場面や、3 分の打ち切り、`jobComplete: false` から `get_query_results` で待つ流れは試していない。
