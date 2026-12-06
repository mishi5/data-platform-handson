# data-platform-handson の BigQuery テーブルを Context Set に載せる

このリポジトリが作る BigQuery テーブル（プロジェクト `data-platform-handson-1223`）の説明を、Knowledge Catalog の Context Set `data-platform-handson`（`asia-northeast1`）に同期する。

仕組みは [`samples/context-set-sync/`](../../samples/context-set-sync/README.md)（架空の EC サイトの素材で作った検証用のサンプル）と同じ。**リポジトリの資料を正とし、スクリプトで決まった形に変換して OKF v0.2 バンドルを作り、CI で `kcmd push` する。** AI による生成（Enrichment Task や要約）は使わない。権限・kcmd・MCP の落とし穴はサンプルの README と VERIFICATION.md にまとめてあり、ここでは繰り返さない。

## 載せているテーブル

範囲は `logs_database` 系の3つのデータセットと `tech_news`（すべて `asia-northeast1`）。リポジトリに定義があるテーブルを載せ、定義が無いテーブルは載せない。

| データセット | 載せたテーブル | 定義の出典 | テーブルの説明の出典 |
|---|---|---|---|
| `logs_database` | `access`、`app` | dbt の source（`dbt_logs_analysis/models/staging/sources.yml`） | 同じ YAML |
| `logs_database_staging` | `stg_access_logs`、`stg_app_logs` | dbt のモデル（`models/staging/*.sql`） | `models/staging/schema.yml` |
| `logs_database_marts` | `mart_error_analysis`、`mart_url_performance` | dbt のモデル（`models/marts/*.sql`） | `models/marts/schema.yml` |
| `logs_database_marts` | `mart_url_performance_incremental`、`mart_url_performance_v2` | dbt のモデル（`models/marts/*.sql`） | なし（「説明なし」） |
| `tech_news` | `raw_articles`、`summaries`、`notification_log`、`article_chunks` | Terraform（`news_pipeline/infra/bigquery.tf`） | `news_pipeline/README.md` の「データ構造」の表 |
| `tech_news` | `deepdives`、`favorites`、`pipeline_logs` | Terraform（同上） | なし（「説明なし」） |

載せていないテーブル（理由は `context-set.config.json` の `notIncluded` に書き、`agents.md` にも載せる）:

| テーブル | 理由 |
|---|---|
| `logs_database.access_backup`、`app_backup` | リポジトリに定義も説明も無い（dbt の sources にも Terraform にも無い）。中身は 200 行で、`timestamp` が STRING、`year`・`month`・`day` の列があり、`access`・`app` と形が違う |
| `tech_news.summaries_claude_relevance_v3` | `news_pipeline/scripts/backfill_jev_relevance.py` が relevance_score を付け直す前の値を退避した表。Terraform に定義が無い。パイプラインは使わない（`scripts/eval_jev.py` の比較にだけ使う） |
| `tech_news.tech_news_weekly_usage` | リポジトリに定義も説明も無い。BigQuery 側には説明が付いているが、Dataplex のデータ ドキュメントのスキャンが書いたもの（テーブルのラベルから）で、リポジトリの資料ではない |

`mart_url_performance_incremental` と `mart_url_performance_v2` は名前から「定義の無い派生」に見えるが、どちらも dbt のモデルの SQL がある（`dbt build` で作られる）。`schema.yml` に説明が無いだけなので、SQL から読める情報（種類・増分の設定・依存・SQL の冒頭のコメント・exposures）を載せ、説明は「説明なし」にした。

## 素材とテーブル文書の中身

すべての素材は読むだけで、変換スクリプトは dbt・news_pipeline のファイルを変えない。

| 文書の項目 | dbt の source | dbt のモデル | Terraform のテーブル |
|---|---|---|---|
| `description`（テーブルの説明） | `sources.yml` の `description` | `schema.yml` の `description` | `bigquery.tf` の `description`（今は無い）、無ければ `news_pipeline/README.md` の「データ構造」の表 |
| 種類 | dbt の source | `materialized`（`dbt_project.yml` のフォルダの設定、YAML の `config`、SQL の `config()` の順に上書き） | `google_bigquery_table` |
| データセット | `sources.yml` の `schema` | dbt の既定の `generate_schema_name` の規則（`<target>_<+schema>`）。target は `context-set.config.json` の `dbt.targetSchema`（profiles.yml はリポジトリに無いため） | `google_bigquery_dataset` の `dataset_id` |
| 列 | YAML に書いた列と説明 | YAML に書いた列・説明・dbt のテスト（`accepted_values` の値も出す） | `schema` の列名・型・モード（説明は無い） |
| SQL の冒頭のコメント | — | `config()` の後の最初の `--` の連続行をそのまま | — |
| 増分の設定 | — | `unique_key`・`partition_by`・`on_schema_change` | — |
| 依存 | このテーブルを参照するモデル | `ref()`・`source()` の先と、参照しているモデル | — |
| 使われている先 | — | `exposures.yml` の `depends_on`（名前・種類・`maturity`・説明。owner のメールアドレスは載せない） | `news_pipeline/collector/bq_client.py` でテーブルを参照する関数（読み取り/書き込み、同じ関数で一緒に参照するテーブル、docstring の1行目） |

- 素材に説明が無いところは「説明なし」と書き、補わない。YAML に書かれていない列は載せない（列の一覧と型は、`lookup_context` がテーブル文書と一緒に返す BigQuery のテーブルのエントリにある）。
- `news_pipeline/README.md` の説明は書かれた時点の文のまま。たとえば `summaries` の「importance_score 閾値以上のみ」は、今は relevance_score のゲートもあるので古い。直すときは README を直す（変換が拾う）。
- 出力の形（`agents.md` と `index.md`、`assets/bigquery/<project>/<dataset>/<table>.md`、`<dir>/index.md`、`_links.yaml`）、決定的にするための工夫（名前順、`localeCompare` を使わない、実行時刻を入れない、`bundle/` を消してから書き直す）はサンプルと同じ。
- `_links.yaml` のリンク:
  - `reference`: テーブル文書 → BigQuery のテーブルのエントリ（テーブル文書の `resource:` と同じ値）
  - `related`: 索引 ↔ 子、dbt の `ref()`・`source()` の両端、`bq_client.py` の同じ関数で一緒に参照する `tech_news` のテーブルどうし
- 素材の食い違い（`ref()` の先が無い、README にあって Terraform に無いテーブル、`notIncluded` が素材と重なる、ロケーションが Context Set と違う、`generate_schema_name` の上書き）はエラーにする。

## 構成

```
context-sets/data-platform-handson/
├── README.md
├── catalog.yaml                kcmd init が作った manifest（手で書かない）
├── context-set.config.json     Context Set の ID・表示名・説明、素材の場所、載せないテーブルと理由
├── package.json / package-lock.json   依存は yaml の1つだけ
├── scripts/
│   ├── build-bundle.mjs        変換の入口（npm run build / npm run check）
│   └── lib/                    dbt.mjs、terraform.mjs、news-pipeline.mjs（素材の読み込み）、sources.mjs、render.mjs
├── test/build-bundle.test.mjs  node --test のテスト（ネットワーク不要）
├── bundle/                     生成物（コミットする。手で編集しない）
└── ci/kcmd/                    CI で使う kcmd の版を lockfile ごと固定（0.2.5）
```

ルートの `.gitignore` は `*.json` を無視するので、このディレクトリの `.gitignore` で必要な JSON だけを戻している。

## ローカルでの実行

Node.js 22.12 以上。

```bash
cd context-sets/data-platform-handson
npm ci
npm test
npm run build       # bundle/ を作り直す
npm run check       # bundle/ が素材と一致しているかだけ確かめる
```

**dbt の YAML・SQL、`bigquery.tf`、`news_pipeline/README.md`、`bq_client.py` を変えたら、ここで `npm run build` を実行し、`bundle/` も同じ PR に入れる。** 入れないと CI の差分チェックが落ちる。

テストで確かめていること:

- 同じ素材から同じ出力になる（別の場所に写した素材からも同じ）。コミットされた `bundle/` が素材から生成した結果と一致する
- 載せるテーブルの一覧と、`notIncluded` のテーブルが文書にならず `agents.md` に理由つきで載ること
- テーブルの説明が素材の文と一致し、無ければ「説明なし」になる。YAML に無い列を載せない
- dbt のモデルのデータセット名（`logs_database_staging` など）
- frontmatter（概念文書の `type`・`title`・`description`・`generated.by`・`sources`、索引には無い、ルートの `index.md` は `okf_version` だけ）と、テーブル文書の `resource:`
- `_links.yaml` と本文のリンク先が存在し、どの文書もリンクでつながっている。dbt の依存と `bq_client.py` の同時参照が `related` になる
- 素材から消したテーブルが `bundle/` と `_links.yaml` から消える。素材の食い違いがエラーになる
- SQL・Python・HCL の読み取り（config・依存・コメント、関数ごとの読み書き、resource ブロック）

## GCP 側の準備（2026-12-06 に実行済み）

サンプルの README の「GCP 側の準備」と同じ手順。サービスアカウントと Workload Identity 連携、Environment `context-set-production` はサンプルのものをそのまま使う。新しく変えたのは、この Context Set（中身と Context Set 単位の IAM）だけ。

1. `kcmd init --entry-group data-platform-handson-1223.asia-northeast1.data-platform-handson --format okf` で `catalog.yaml` を作った。
2. オーナーのユーザーで `kcmd push` → Context Set が作られたところで `dataplex.entries.listContext` の権限エラー（サンプルの記録どおり）→ Context Set にオーナーのユーザーへ `roles/dataplex.contentEditor` を付けて再実行し、`Pushed 23/23 change(s) to data-platform-handson (23 create, 0 update, 0 delete).`（23 エントリ・50 リンク）。
3. Context Set に CI のサービスアカウントのロールを付けた。プロジェクト単位の `roles/dataplex.metadataJobViewer`（push 用）は付与済みのものを使う。

| サービスアカウント | この Context Set に付けたロール |
|---|---|
| `context-set-plan@...`（PR の dry-run） | `roles/dataplex.contentUser`、`roles/dataplex.catalogViewer` |
| `context-set-push@...`（main の push） | `roles/dataplex.contentEditor`、`roles/dataplex.catalogViewer` |

- Context Set の IAM の変更は1分あたりの回数に上限がある（`Set IAM policy requests for Dataplex resources per minute per region`）。4つ続けて付けたら4つ目が 429 になり、30 秒後の再試行で通った。
- push の直後の dry-run は、変更が無いのに `23 update` と出た（サンプルで1回見たのと同じ）。数分後には `0 change(s) ... 23 unchanged` になった。

## CI

`.github/workflows/context-set-data-platform-handson.yml`。流れはサンプルのワークフローと同じ（PR でテスト → 差分チェック → `kcmd push --dry-run`、main への push でテスト → 差分チェック → dry-run → 削除が0件なら `kcmd push`、削除を含む push は `allow_delete=true` の手動実行）。

きっかけになるパス: このディレクトリ、`dbt_logs_analysis/dbt_project.yml`・`models/**`・`macros/**`、`news_pipeline/infra/bigquery.tf`・`variables.tf`、`news_pipeline/README.md`、`news_pipeline/collector/bq_client.py`、ワークフロー自身。

**`deploy.yml`（Terraform Apply と Docker build）との関係。** `deploy.yml` の `paths-ignore` は `samples/**`・`docs/**`・`**.md` などだけなので、このディレクトリやワークフローの変更を main にマージすると Terraform Apply と Docker build も走る。

- このディレクトリだけを変える PR（変換スクリプトの修正など）は、マージのコミットに `[skip ci]` を付けて `deploy.yml` を止め、その後 `gh workflow run context-set-data-platform-handson.yml --ref main` で同期する（`[skip ci]` はこのワークフローも止めるため）。
- dbt や `bigquery.tf` を変える PR は、もともと `deploy.yml` が走る変更なので、扱いは今までどおり。
- 恒久的には、`deploy.yml` の `paths-ignore` に `context-sets/**` と `.github/workflows/context-set-*.yml` を足すとよい（`deploy.yml` の変更なので別の PR にする）。

## MCP からの読み方

サンプルの `scripts/mcp-read.mjs` で読める。

```bash
node samples/context-set-sync/scripts/mcp-read.mjs --project data-platform-handson-1223 lookup_context \
  '{"projectId":"data-platform-handson-1223","location":"asia-northeast1","resources":["projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson/entries/assets/bigquery/data-platform-handson-1223/tech_news/summaries"]}'
```

## 確かめたこと（2026-12-06）

オーナーのユーザー（ADC）で `samples/context-set-sync/scripts/mcp-read.mjs` から呼んだ。

- **`lookup_context`**: push の直後から読めた。`mart_url_performance_incremental` のテーブル文書を引くと、テーブル文書・親の索引（`logs_database_marts`）・`ref()` 先の `stg_access_logs`・BigQuery のテーブルのエントリ（スキーマ付き。17 列とパーティション）が返った（約 8,800 字）。`tech_news/summaries` と `agents` を一緒に引くと、`bq_client.py` で一緒に参照する `notification_log`・`raw_articles`・`deepdives`・`favorites` の文書、`tech_news` と `assets` の索引、BigQuery のテーブルとデータセットのエントリが返った（約 20,600 字）。どちらの結果にも `context-set-sync-test` の文書は混ざらなかった（`lookup_context` は指定したエントリとそのリンク先だけを返す）。
- **`search_entries` の索引に、23 件のうち 7 件しか入らなかった。** push（14:23 UTC、23 件とも同じ秒に作成）から約 30 分、1分おきに `parent_entrygroup_type=context-set` で数えたが、入っていたのは `agents`・`assets`・プロジェクトの索引・`logs_database`・`logs_database_staging`・`logs_database_marts` の索引・`mart_url_performance_incremental` の7件のままだった。`deepdives` や `summaries`、`stg_access_logs` のテーブル文書はテーブル名で検索しても返らない。`lookup_context` では23件とも読めるので、エントリはある。原因は分かっていない（索引の反映待ちか、別の条件か）。エージェントは `agents` か索引から入り、`lookup_context` で名前を指定して読めば今でも全件に届く。
- **`search_entries`**（`parent_entrygroup_type=context-set` を付ける）: Context Set の単位では絞れず、両方の Context Set の文書が同じ結果に並ぶ。語が片方にしか無ければ混ざらない（`fct_orders`・`売上` は `context-set-sync-test` だけ、`mart_url_performance`・`レスポンスタイム` は `data-platform-handson` だけ）が、両方にある語（`エラー分析`）では両方の `agents` と索引が並んだ。どちらの文書かはエントリ名の `entryGroups/<Context Set の ID>` で見分ける。
