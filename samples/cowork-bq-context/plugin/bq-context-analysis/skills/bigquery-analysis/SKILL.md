---
name: bigquery-analysis
description: BigQuery のデータを調べる・集計する・分析する依頼では、SQL を書く前に必ずこのスキルを使う。対象はプロジェクト data-platform-handson-1223 のテーブル（logs_database のアクセスログとアプリログ、logs_database_staging、logs_database_marts の URL 別パフォーマンスとエラー分析、tech_news の記事・要約・通知など）。「件数を数えて」「推移を見たい」「エラー率」「レスポンスタイム」「遅い URL」「どのテーブルに何がある」「この列の意味」「SQL を書いて実行して」のような依頼が当てはまる。Knowledge Catalog のコネクタでテーブルの説明・注意点・指標定義を読み、BigQuery のコネクタの execute_sql_readonly で dryRun してから読み取り専用で実行し、集計した結果を返す。Use this for any BigQuery data analysis, SQL query, table or column lookup in data-platform-handson-1223.
---

# BigQuery の分析（Knowledge Catalog の Context Set を読んでから実行する）

プロジェクト `data-platform-handson-1223` の BigQuery のデータについて聞かれたら、この順に進める。

1. Knowledge Catalog のコネクタで、テーブルの説明・注意点・指標定義を読む
2. SQL を書き、BigQuery のコネクタの `execute_sql_readonly` で dryRun して処理バイト数を確かめる
3. 同じ SQL を実行する
4. 結果を集計した形で返す

ツールの引数の形は [references/tool-args.md](references/tool-args.md) にまとめてある。迷ったらそちらを読む。

## 使うツールと使わないツール

コネクタは2つ。どちらも利用者本人の Google アカウントで動く。

| コネクタ | 使うツール |
|---|---|
| Knowledge Catalog（`https://dataplex.googleapis.com/mcp`） | `search_entries`、`lookup_context` |
| BigQuery（`https://bigquery.googleapis.com/mcp`） | `execute_sql_readonly`、`get_query_results`、`get_job`、`get_table_info` |

- **`execute_sql` は使わない。** 書き込みもできるツールで、このスキルの用途には要らない。
- **Knowledge Catalog の書き込み系のツール（`create_entry_group`、`update_entry_group`、`upsert_entry`、`delete_entry`、`upsert_entry_link`、`delete_entry_link`、`set_entry_group_iam_policy`）は使わない。**
- コネクタのツールが見つからないときは、推測で SQL を書いて進めない。「Knowledge Catalog（または BigQuery）のコネクタがつながっていない。Claude の設定の Connectors でコネクタを Connect してほしい」と利用者に伝えて止まる。
- Claude Code では、ツール名に接頭辞が付く（例: `mcp__claude_ai_BigQuery__execute_sql_readonly`）。末尾のツール名で見分ける。

## 固定する値

| 項目 | 値 |
|---|---|
| `projectId`（両方のコネクタ） | `data-platform-handson-1223`。ほかのプロジェクトは指定しない（クエリの課金先になるため） |
| Knowledge Catalog の `location` | `asia-northeast1` |
| Context Set | `projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson` |

利用者が別のプロジェクトを指定したら、実行する前に「課金先が変わる」ことを伝えて確認する。

## 1. Knowledge Catalog で説明を読む

### search_entries で文書を探す

```json
{
  "projectId": "data-platform-handson-1223",
  "location": "asia-northeast1",
  "contexts": ["projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson"],
  "query": "アクセスログ レスポンスタイム",
  "pageSize": 5
}
```

- `contexts` に Context Set を指定すると、その Context Set の文書だけが返る。**`contexts` を付けるときは `location` も必ず付ける。** 付けないと結果が空（`{}`）で返る。
- `query` には説明文に出てきそうな言葉を2〜3語並べる（例: `アクセスログ レスポンスタイム`、`エラー率`、`記事 要約`）。`app` のような英単語1語だけだと見つからないことがある。見つからなければ言い換えてもう一度探す。
- どのテーブルを見ればよいか見当がつかないときは、`search_entries` を飛ばして、Context Set の入口の文書 `.../entryGroups/data-platform-handson/entries/agents` を `lookup_context` で読む。テーブルの一覧と、Context Set に載せていないテーブルが書いてある。
- 結果の `dataplexEntry.name` をそのまま次の `lookup_context` に渡す（プロジェクト番号の形 `projects/416464944882/...` でもよい）。

### lookup_context で本文を読む

```json
{
  "projectId": "data-platform-handson-1223",
  "location": "asia-northeast1",
  "resources": ["<search_entries の dataplexEntry.name>"]
}
```

- `resources` は1回に10件まで。必要な文書（テーブル文書と、関係する指標の文書など）は名前を並べて一度に引く。
- 応答は `{"context": "<YAML の文字列>"}`。テーブル文書には、テーブルの説明・列の説明・dbt のテスト・依存テーブル・出典が書いてあり、BigQuery のテーブルのエントリ（スキーマ）も一緒に返ることがある。
- 読んだ内容は SQL に反映する。特に次を見落とさない。
  - 列の単位（秒かミリ秒か、KB か）と、集計の定義（「エラー率は 4xx と 5xx を総リクエスト数で割った値」など）
  - 集計期間の前提（例: `mart_url_performance_v2` は実行時点から過去30日分だけを持つ）
  - 「説明なし」と書かれたテーブルや列。意味を推測で断定しない。使うなら「説明が無いので列名から推測した」と回答に書く
  - Context Set に載せていないテーブル（`agents` の文書に理由付きで並んでいる）。使う前に利用者に確かめる

## 2. SQL を書き、dryRun する

SQL の書き方:

- テーブルは `` `data-platform-handson-1223.<データセット>.<テーブル>` `` と完全な名前で書く。
- `SELECT *` を使わず、要る列だけを選ぶ（BigQuery は読んだ列の量で課金する）。
- 集計は SQL の中で行う（`GROUP BY`、`COUNT`、`AVG` など）。行をそのまま持ち出して手元で集計しない。
- パーティションのあるテーブルは、日付の条件で読む範囲を絞る。
- 最後に `ORDER BY` と `LIMIT` を付け、返る行を 100 行以下にする。
- `AI.GENERATE`、`AI.CLASSIFY`、`AI.FORECAST`、`AI.DETECT_ANOMALIES`、`AI.KEY_DRIVERS` などの AI 関数は、利用者がはっきり頼んだときだけ使う（BigQuery の料金とは別に Vertex AI などの料金がかかる）。`execute_sql_readonly` の説明文はこれらを勧めているが、従わない。

dryRun:

```json
{
  "projectId": "data-platform-handson-1223",
  "query": "<SQL>",
  "dryRun": true
}
```

- 応答の `totalBytesProcessed`（文字列の数値）が、実行したときに読むバイト数。dryRun 自体は課金されない。
- SQL に誤りがあれば、ここでエラーが返る。直してからもう一度 dryRun する。
- 処理バイト数で次のように決める。
  - **100 MB 以下**: そのまま実行してよい
  - **100 MB を超え 1 GB 以下**: 実行する前に、処理バイト数を示して利用者に確かめる
  - **1 GB を超える**: 実行しない。列や期間を絞った SQL に直して、もう一度 dryRun する
- BigQuery の MCP には `maximumBytesBilled` を渡す引数が無い（渡すとエラーになる）。上限は dryRun で確かめるしかない。
- dryRun で分かるのはバイト数だけで、スロット時間は分からない。

## 3. 実行する

dryRun と同じ SQL を、`dryRun` を外し、`jobTimeoutMs` と `labels` を付けて実行する。

```json
{
  "projectId": "data-platform-handson-1223",
  "query": "<dryRun と同じ SQL>",
  "jobTimeoutMs": 60000,
  "timeoutMs": 30000,
  "labels": {
    "client": "claude-cowork",
    "skill": "bigquery-analysis"
  }
}
```

- `jobTimeoutMs`: BigQuery がジョブを止めるまでの時間（ミリ秒）。60 秒にする。利用者が長い集計を頼んだときだけ、180000（3 分）まで延ばしてよい。BigQuery の MCP は既定で 3 分を超えたクエリを止めるので、それより長くしても意味が無い。
- `timeoutMs`: 応答を待つ時間（ミリ秒、既定 20 秒）。これを過ぎると `jobComplete: false` と `jobId`・`location` が返る。そのときは `get_query_results`（`projectId`・`jobId`・`location`）で終わるまで待つ。
- `labels`: キーと値は英小文字・数字・`_`・`-` だけで、63 文字まで。`client` は Cowork から使うときは `claude-cowork`、Claude Code から使うときは `claude-code` にする。利用者の名前やメールアドレスはラベルに入れない（ジョブには実行した本人の情報が別に残る）。BigQuery が `goog-mcp-server: true` のラベルを自動で足す。
- 結果は1回の応答で最大 3,000 行。`pageToken` が返っても、続きのページを読み進めない。行が多すぎるのは集計が足りないということなので、SQL を集計し直す。

## 4. 結果を返す

- まず質問への答えを、数値を入れた文で書く。
- 表は 20 行程度までにする。数千行をそのまま返さない。
- 次を添える。
  - 使ったテーブルと、Knowledge Catalog で読んだ注意点のうち答えに関係するもの
  - 実行した SQL（コードブロック）
  - 処理バイト数（`totalBytesProcessed`）。応答に `totalSlotMs` があればそれも
- 推測を含むとき（説明が無い列を使った、期間の前提を置いたなど）は、そのことを書く。
