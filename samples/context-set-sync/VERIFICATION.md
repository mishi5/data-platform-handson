# GCP での検証の記録（2026-12-05〜06）

このサンプルの Context Set を実際の GCP プロジェクトに作り、Knowledge Catalog のリモート MCP サーバーから読めること、`includes/table_docs.js` の説明を変えたときに何が変わるかを確かめた記録。README の「未確認の点」はこの結果で更新している。

アクセストークンは記録していない（MCP の呼び出しは `scripts/mcp-read.mjs` が実行時に gcloud から取る）。

## 環境

| 項目 | 値 |
|---|---|
| プロジェクト | `data-platform-handson-1223`（検証用の個人プロジェクト） |
| ロケーション | `asia-northeast1` |
| Context Set（エントリグループ） | `context-set-sync-test` |
| BigQuery | データセット `ec_mart`（`asia-northeast1`）に空のテーブル3つとマテリアライズドビュー1つ。DDL だけで作り、データは入れていない |
| kcmd | `0.2.5+4b42d81`（`ci/kcmd/package-lock.json` で固定したもの） |
| Node.js / gcloud | 24.11.1 / 560.0.0 |
| 実行した主体 | プロジェクトのオーナー（ユーザーアカウント、`roles/owner`）。ADC でトークンを取った |

## 準備

### 検証用の写し

コミットするサンプルの架空の値（`example-ec-dwh`、`ec-analytics`）は変えず、サンプルを作業用のディレクトリに写して2か所だけ書き換えた。写しは `git init` して、push のたびに `git status` で `bundle/` の書き換えを見られるようにした。

```bash
rsync -a --exclude node_modules --exclude ci samples/context-set-sync/ "$WORK/"
cd "$WORK"
sed -i '' 's/defaultProject: example-ec-dwh/defaultProject: data-platform-handson-1223/' dataform/workflow_settings.yaml
# context-set.config.json の contextSet.project を data-platform-handson-1223、contextSet.id を context-set-sync-test に変える
npm run build      # bundle/ に 21 ファイル
git init && git add -A && git commit -m base
```

指標定義の md の SQL 例には `example-ec-dwh` がそのまま残る（素材の本文に書いてあるため）。検証には影響しない。

### BigQuery の空のテーブル

テーブル文書の `reference` リンクの先になる BigQuery のエントリを用意するため、同じロケーションに同じ名前のテーブルを作った。

```bash
bq --location=asia-northeast1 mk --dataset "${P}:ec_mart"
bq mk --table "${P}:ec_mart.dim_customers" customer_id:STRING,registered_at:TIMESTAMP,...
bq mk --table --time_partitioning_field order_date "${P}:ec_mart.fct_orders" order_id:STRING,...
bq mk --table "${P}:ec_mart.fct_order_items" order_id:STRING,...
bq query --location=asia-northeast1 --use_legacy_sql=false \
  'CREATE MATERIALIZED VIEW `...ec_mart.mv_daily_sales` AS SELECT ... FROM `...ec_mart.fct_orders` ...'
```

zsh では `"$P:ec_mart"` の `:e` が変数の修飾子として解釈され、データセット名が `c_mart` になった（作り直した）。zsh で `PROJECT:DATASET` を組み立てるときは `"${P}:ec_mart"` のように波括弧で囲む。

## Context Set を作る

```bash
export CLOUDSDK_CORE_PROJECT=data-platform-handson-1223 CLOUDSDK_COMPUTE_REGION=asia-northeast1
kcmd init --entry-group data-platform-handson-1223.asia-northeast1.context-set-sync-test --format okf
```

```
scope: entryGroup.data-platform-handson-1223.asia-northeast1.context-set-sync-test
layout: okf
Initialized OKF workspace for data-platform-handson-1223.asia-northeast1.context-set-sync-test in bundle/ (entry group does not exist yet; `kcmd push` creates it).
```

gcloud の設定（`gcloud config set`）は変えず、環境変数 `CLOUDSDK_CORE_PROJECT` / `CLOUDSDK_COMPUTE_REGION` で kcmd にプロジェクトとリージョンを渡した。kcmd はこれで動いた。

### 最初の dry-run

```
would write projects/.../entryGroups/context-set-sync-test/entries/agents
would write projects/.../entryGroups/context-set-sync-test/entries/assets
...（would write が 19 行）
would link projects/.../entryGroups/context-set-sync-test/entryLinks/link-63db153f30
...（would link が 36 行）
19 change(s): 19 create, 0 update, 0 delete. Nothing sent (dry run).
```

### 最初の push は権限エラーで止まった

```
Error: Failed to list entries: Permission 'dataplex.entries.listContext' denied on 'projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test'
```

- エントリグループ（`type: context-set`、`asia-northeast1`）はこの時点で作られていた。エントリは作られていない。
- 作った主体に自動で付いたロールは `roles/dataplex.entryGroupOwner` だった（README に書いていた `roles/dataplex.contentAdmin` ではない）。`entryGroupOwner` にも `roles/owner` にも、Context Set の文書を読む `dataplex.entries.listContext` / `getContext` は無い。
- 2分ほど待って再実行しても同じエラーだった（IAM の反映待ちではない）。
- 作った Context Set に `roles/dataplex.contentEditor` を付けたところ、数秒後の dry-run から通った。

```bash
gcloud dataplex entry-groups add-iam-policy-binding context-set-sync-test \
  --location=asia-northeast1 --project=data-platform-handson-1223 \
  --member=user:OWNER_EMAIL --role=roles/dataplex.contentEditor
```

### push

```
Pushed 19/19 change(s) to context-set-sync-test (19 create, 0 update, 0 delete).
```

- かかった時間は約16秒。リンクの作成は出力に出ない（失敗したときだけ出る）。API と MCP で 36 本のリンクがあることを確かめた（後述）。
- push の後、写しの `git status` は空だった（`bundle/` も `catalog.yaml` も書き換えられていない）。この後のすべての push でも同じだった。

### 変更の無い状態の dry-run

```
0 change(s): 0 create, 0 update, 0 delete, 19 unchanged. Nothing sent (dry run).
```

- `would link` の 36 行はリンクが変わっていなくても毎回出る。リンクの増減は dry-run の出力からは読めない。
- push の直後（ロールを付けてから約30秒後）に1回だけ、変更が無いのに `19 change(s): 0 create, 19 update` と出た。1分後の再実行では `19 unchanged` だった。kcmd は各エントリを `lookupEntry` で読んで比べ、読めなければ「変更あり」として数える（`sync.js`）ので、ロールの反映待ちで読めなかったと考えている。

## MCP から読む

`scripts/mcp-read.mjs` で呼んだ。`initialize` → `tools/list` → `tools/call` の順で、`tools/list` の `annotations.readOnlyHint` が true のツールだけを呼ぶ。

### initialize

- エンドポイント `https://dataplex.googleapis.com/mcp` に `Authorization: Bearer <ADC のトークン>` と `x-goog-user-project` を付けて POST した。
- 応答は `application/json`（SSE ではない）。`serverInfo.name` は `StatelessServer`、`protocolVersion` は `2025-06-18`。セッション ID（`Mcp-Session-Id`）は返らなかった。

### tools/list

15 個のツールが返った。

| readOnlyHint | ツール |
|---|---|
| true | `search_entries`、`lookup_context`、`lookup_entry`、`lookup_entry_links`、`list_entries`、`get_glossary`、`get_operation`、`get_entry_group_iam_policy` |
| false | `create_entry_group`、`update_entry_group`、`upsert_entry`、`delete_entry`、`upsert_entry_link`、`delete_entry_link`、`set_entry_group_iam_policy` |

書き込み系のツールは呼んでいない。`node scripts/mcp-read.mjs --project P upsert_entry '{}'` は呼ぶ前に止まる（`ツール upsert_entry は読み取り専用ではない（readOnlyHint が true でない）ので呼ばない`）。

MCP を呼ぶために新しく付けたロールは無い（プロジェクトのオーナーなので `mcp.tools.call` を持っている）。Context Set の文書を読めたのは、上で付けた `contentEditor`（`getContext` / `listContext` を含む）による。

### search_entries

```json
{"projectId": "data-platform-handson-1223", "query": "parent_entrygroup_type=context-set 売上", "pageSize": 10}
```

- Context Set のエントリが6件返った（`documents/concepts/net-sales`、`documents/knowledge/use-mv-daily-sales`、`documents/concepts/average-order-value`、`documents/concepts`、`assets/.../mv_daily_sales`、`documents/knowledge`）。
- 返る `name` はプロジェクト番号の形（`projects/416464944882/...`）。この名前をそのまま `lookup_context` に渡しても読めた。
- `parent_entrygroup_type=context-set` を付けないと、同じプロジェクトの BigQuery のデータセットや Dataform のリポジトリ、データプロダクトも混ざる。付けると Context Set の文書だけになった。

### lookup_context

```json
{"projectId": "data-platform-handson-1223", "location": "asia-northeast1",
 "resources": [".../entries/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders", ".../entries/documents/concepts/net-sales"]}
```

- 応答は `{"context": "<YAML の文字列>"}`。各文書は `catalogEntry`・`type: Document`・`description`・`overview`（md の本文）・`document.type` を持つ。テーブル文書には `resource:`（BigQuery のエントリ名）も付く。
- md の frontmatter のうち `title` と `description` 以外（`tags`、`generated`、`sources`、`owner`）は、kcmd が本文の末尾に `## OKF Metadata` の YAML ブロックとして足していた。エージェントには本文の一部として見える。
- **要求した文書のほかに、エントリリンクでつながった文書の一部も返った。** `fct_orders` だけを要求したとき、返ったのは次の7件。

  | 返った文書 | つながり |
  |---|---|
  | `assets/.../ec_mart/fct_orders` | 要求したもの |
  | `assets/.../ec_mart`（索引） | related |
  | `assets/.../ec_mart/fct_order_items`、`mv_daily_sales` | related（`ref()`） |
  | `@bigquery` の `fct_orders` テーブルのエントリ | reference。スキーマ・パーティション・データセットが付く |
  | `documents/concepts/average-order-value`、`net-sales` | related |

  `fct_orders` のエントリリンクは10本（`lookup_entry_links` で確認）あるが、`active-customers` と分析ナレッジ3件は返らなかった。どのリンクまで返すかの規則は分からない。必要な文書は、これまでどおり名前を並べて一度に引くのが確実。
- `agents` だけを要求すると、`agents` と子の索引 `assets`・`documents` が返った。

### lookup_entry_links

`fct_orders` のテーブル文書を指定すると、`reference`（テーブル文書 → `@bigquery` のテーブル、`SOURCE` / `TARGET` 付き）1本と `related` 9本が返った。`_links.yaml` の内容と一致した。`entryMode: TARGET` では何も返らなかった（テーブル文書を target にする方向付きリンクが無いため）。

## js の説明を変えたとき

写しの `dataform/includes/table_docs.js` を2段階で変えた。

### 1. テーブルの説明と列の説明を変える

`fct_orders` の `description` の末尾に「【検証用に変更 v2】」、列 `sales_channel` の説明の末尾に「【列説明を検証用に変更 v2】」を足した。

`npm run build` で変わったファイル:

```
 bundle/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md | 6 +++---
 bundle/assets/bigquery/data-platform-handson-1223/ec_mart/index.md      | 2 +-
```

- `fct_orders.md`: frontmatter の `description`、本文冒頭の説明文、列の表の `sales_channel` の行の3行。
- `ec_mart/index.md`（親の索引）: `fct_orders` の行の説明（テーブルの説明を索引にも載せているため）。
- ほかの文書（指標定義・ナレッジ・`agents.md`・`_links.yaml`）は変わらなかった。

dry-run と push:

```
would write .../entries/assets/bigquery/data-platform-handson-1223/ec_mart
would write .../entries/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders
2 change(s): 0 create, 2 update, 0 delete, 17 unchanged. Nothing sent (dry run).

Pushed 2/2 change(s) to context-set-sync-test (0 create, 2 update, 0 delete, 17 unchanged).
```

更新されなかった 17 件は `updateTime` も最初の push のまま（`gcloud dataplex entries list` で確認）。

### 2. 列の説明だけを変える

`sales_channel` の説明を「【列説明だけ変更 v3】」に変えた。変わったのは `fct_orders.md` の列の表の1行だけで、dry-run は `1 change(s): 0 create, 1 update, 0 delete, 18 unchanged`。

### 反映までの時間

push が終わった時刻から、MCP の結果に新しい文字列が現れるまでを5秒間隔で測った（`lookup_context` は1回の呼び出しに約3秒かかる）。

| 変更 | 呼んだツール | 新しい内容が返るまで |
|---|---|---|
| 1（テーブルと列の説明） | `lookup_context`（`fct_orders`） | 最初の呼び出し（push 終了から約3秒）で新しい説明 |
| 1 | `search_entries`（`parent_entrygroup_type=context-set fct_orders`）の `description` | 約27秒（3回目までは古い説明） |
| 2（列の説明だけ） | `lookup_context` | 最初の呼び出し（約3秒） |
| 元に戻す | `lookup_context` | 最初の呼び出し（約3秒） |

`lookup_context`（本文を読む経路）は push の直後から新しい内容になる。`search_entries`（検索の索引）は30秒ほど遅れる。

### 元に戻す

`table_docs.js` を元に戻して `npm run build` すると `bundle/` も初期状態と一致し、dry-run は `2 change(s): 0 create, 2 update, 0 delete, 17 unchanged`、push 後は `0 change(s) ... 19 unchanged` になった。

## 削除（未確認の点 1）

写しの `docs/knowledge/analysis-knowledge.md` から「セール期間の前年比は曜日をそろえる」（`campaign-yoy-comparison`）を消した。

`npm run build` で変わったファイル: `documents/knowledge/campaign-yoy-comparison.md` の削除、`documents/knowledge/index.md`、`_links.yaml`（8行）、`mv_daily_sales.md`（関係するナレッジの行）。

```
would write .../entries/documents/knowledge
would write .../entries/assets/bigquery/data-platform-handson-1223/ec_mart/mv_daily_sales
would delete .../entries/documents/knowledge/campaign-yoy-comparison
3 change(s): 0 create, 2 update, 1 delete, 16 unchanged. Nothing sent (dry run).

Pushed 3/3 change(s) to context-set-sync-test (0 create, 2 update, 1 delete, 16 unchanged).
```

- push の直後に、エントリは 18 件になり（`gcloud dataplex entries list`）、`lookup_context` で消したエントリを指定すると `{}` が返り、`mv_daily_sales` の `lookup_entry_links` からも消えたナレッジへのリンクが無くなった。10秒後の `search_entries` にも出てこなかった。
- `kcmd push` は upsert だけでなく、ローカルに無いエントリを削除する（`kcmd delete` は要らない）。
- CI の雛形の `grep -oE '[0-9]+ delete'` は、この出力から `1` を読める。

元に戻した push は `3 change(s): 1 create, 2 update, 0 delete` で、消したナレッジは同じエントリ名で作り直され、リンク2本も戻った。

## `document.type` と `resource:`（未確認の点 2・7）

`lookupEntry`（`view=ALL`）で見た値:

| エントリ | `document` アスペクトの `type` | `entrySource.resource` |
|---|---|---|
| `agents` | `context-set` | なし |
| テーブル文書（`assets/.../fct_orders`） | `table-context` | `projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/data-platform-handson-1223/datasets/ec_mart/tables/fct_orders` |
| 指標（`documents/concepts/net-sales`） | `concept` | なし |
| ナレッジ（`documents/knowledge/exclude-test-accounts`） | `knowledge-base` | なし |
| 索引（`assets`、`documents/knowledge` など） | `knowledge-base-index` | なし |

`lookup_context` でも同じ値が `document.type` と `resource:` に出る。テーブル文書の `reference` リンクの先（`@bigquery` のテーブルのエントリ）は、`lookup_context` がスキーマ付きで一緒に返した。画面での表示は、下の「Knowledge Studio の画面」の節に書いた。

## CI（GitHub Actions）での確認（2026-12-06）

README の未確認の点 3・4・9 のうち、PR 側で確かめられる範囲を確かめた。

### 準備

コミットするサンプルの値を、上の検証の値（`data-platform-handson-1223`、`context-set-sync-test`、`asia-northeast1`）に変えた。変えたのは `context-set.config.json` の `contextSet.project` / `id`、`dataform/workflow_settings.yaml` の `defaultProject`、テストの中のパス1か所。`npm run build` で `bundle/` を作り直した。

`kcmd init` を実行すると、Context Set が既にあるため、kcmd は Context Set の中身を `bundle/` に書き出した。

```
scope: entryGroup.data-platform-handson-1223.asia-northeast1.context-set-sync-test
layout: okf
Wrote 19 concept(s) to bundle/.
```

kcmd が書く形（索引を `<dir>.md` にするなど）は生成スクリプトの出力と違うので、`catalog.yaml` だけを残して `rm -rf bundle && npm run build` で作り直した。その後の手元（オーナーのユーザー）の dry-run:

```
0 change(s): 0 create, 0 update, 0 delete, 19 unchanged. Nothing sent (dry run).
```

GCP に新しく作ったもの（既存のプールやサービスアカウントは無く、何も変えていない）:

```bash
P=data-platform-handson-1223; N=416464944882
gcloud iam workload-identity-pools create context-set-ci --location=global --project=$P --display-name="context-set-sync CI"
gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=context-set-ci --project=$P \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition="assertion.repository == 'mishi5/data-platform-handson'"
gcloud iam service-accounts create context-set-plan --project=$P
gcloud iam service-accounts create context-set-push --project=$P
# 借用の範囲: push 用は Environment context-set-production のジョブだけ、dry-run 用はこのリポジトリのジョブ
gcloud iam service-accounts add-iam-policy-binding context-set-push@$P.iam.gserviceaccount.com --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/context-set-ci/subject/repo:mishi5/data-platform-handson:environment:context-set-production"
gcloud iam service-accounts add-iam-policy-binding context-set-plan@$P.iam.gserviceaccount.com --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/context-set-ci/attribute.repository/mishi5/data-platform-handson"
# Context Set へのロール: push 用に contentEditor、dry-run 用に contentUser と catalogViewer
gcloud services enable iamcredentials.googleapis.com --project=$P
```

GitHub 側は Environment `context-set-production` を作り、デプロイできるブランチを `main` に限った（承認者なし）。雛形を `.github/workflows/context-set-sync.yml` に写し、`env` を実在の値にした。

### actionlint

actionlint 1.7.7 と shellcheck 0.10.0 をリリースのバイナリ（チェックサムを確認）で一時ディレクトリに置いて実行した。`.github/workflows/context-set-sync.yml` と `ci/context-set-sync.yml` のどちらもエラーは無かった（shellcheck による `run:` の検査を含む）。

### 1回目: IAM Service Account Credentials API が無効

`google-github-actions/auth` の後の `gcloud config set` が、サービスアカウントを借りられずに止まった。

```
ERROR: (gcloud.config.set) There was a problem refreshing your current auth tokens: ('Unable to acquire impersonated credentials',
  ... "IAM Service Account Credentials API has not been used in project 416464944882 before or it is disabled. ..." "reason": "SERVICE_DISABLED" ...
```

`gcloud services enable iamcredentials.googleapis.com` で有効にして再実行した（README の手順1に足した）。

### 2回目: contentUser だけでは全件 create と出る

最初は dry-run 用のサービスアカウントに Context Set の `contentUser` だけを付けていた。認証は通り、kcmd はトークンを取れたが、dry-run は次のように出て**ジョブは成功した**。

```
19 change(s): 19 create, 0 update, 0 delete. Nothing sent (dry run).
```

Context Set には 19 件のエントリがある。`contentUser` には `dataplex.entries.list` / `get` が無く（`getContext`・`listContext`・`entryGroups.getContextSet`・`entryGroups.requestContextChanges` だけ）、エントリの一覧がエラーにならず空で返ったため、kcmd は全件を新規と数えた（`sync.js` の `_pushOkf` は一覧に無いエントリを create にする）。

### 3回目: catalogViewer を足すと通る

Context Set（エントリグループ）の単位で `roles/dataplex.catalogViewer` を足した（プロジェクトには付けていない）。

```
0 change(s): 0 create, 0 update, 0 delete, 19 unchanged. Nothing sent (dry run).
```

`grep -oE '[0-9]+ delete'` が `0` を読み、削除の警告は出なかった。Step Summary に dry-run の出力が載った。

### 4回目: catalogViewer だけでは止まる

逆に `contentUser` を外して `catalogViewer` だけにすると、ジョブは失敗した。

```
Error: Failed to list entries: Permission 'dataplex.entries.listContext' denied on 'projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test'
```

dry-run 用には Context Set の `contentUser` と `catalogViewer` の両方が要る。`contentUser` を戻した。

### ほかに分かったこと

- `google-github-actions/auth` が作る外部アカウントの認証情報（`GOOGLE_APPLICATION_CREDENTIALS`）で、kcmd の `gcloud -q auth application-default print-access-token` はサービスアカウントのトークンを返した。setup-gcloud の後に追加の設定は要らなかった。
- `gcloud config set project` は、サービスアカウントに Cloud Resource Manager の権限が無いため（API も無効）`WARNING: [context-set-plan@...] does not have permission to access projects instance` を出したが、値は設定され、kcmd も動いた。
- 手元でサービスアカウントを借りて試すことはしていない（自分のユーザーに `serviceAccountTokenCreator` を付けるのを避けた）。ロールの確認はすべて CI の再実行で行った。

## main での push のジョブ（2026-12-06）

PR #23 を `[skip ci]` を付けて squash でマージしたので（`deploy.yml` を走らせないため）、マージのコミットではワークフローは走っていない。`gh workflow run context-set-sync.yml --ref main` で手動実行した（`allow_delete` は既定の false）。実行: <https://github.com/mishi5/data-platform-handson/actions/runs/47626280677>（同じ実行を4回再試行した）。

### 1回目: catalogViewer が無いと Context Set を「無い」と判定する

push 用のサービスアカウントには Context Set の `contentEditor` だけを付けていた。Workload Identity 連携の認証は通ったが、dry-run と push は次のように出た。

```
19 change(s): 19 create, 0 update, 0 delete. Nothing sent (dry run).
Error: creating context set 'data-platform-handson-1223.asia-northeast1.context-set-sync-test': Permission 'dataplex.entryGroups.create' denied on 'projects/416464944882/locations/asia-northeast1/entryGroups/context-set-sync-test'
```

`contentEditor` には `dataplex.entryGroups.get` が無い（`entryGroups.getContextSet` はある）。kcmd はエントリグループを読めないと「まだ無い」と見なし、作りに行く。Context Set に `roles/dataplex.catalogViewer` を足した。

### リンクを張り直す状況を作る

差分が無いと push はリンクに書き込まないので、手元（オーナー）から Context Set を変えた。

- エントリリンクだけを消す方法は使えなかった。`entryLinks/<id>` への GET・DELETE と、`batchChangeMetadata` の `deleteEntryLinkRequest` は、どれも次のエラーになった。kcmd も同じで、`_links.yaml` からリンク2本を外して push すると `link-...: HTTP 400 ...` と `2 entry link change(s) failed.` が出て、リンクは残った（Context Set は変わらず 36 本）。

  ```
  Operation on projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entryLinks/link-ac60774db4 is not allowed for Context Sets.
  ```

- 代わりに `batchChangeMetadata` の `deleteEntryRequest` でテーブル文書 `assets/.../ec_mart/dim_customers` のエントリを消した。エントリは 18 件、リンクは 32 本になった。消えたのは `reference` 1本（`link-63db153f30`、`@bigquery` の `dim_customers` へ）と `related` 3本。

リンクの本数は、全エントリについて `lookupEntryLinks` を呼び、リンク名で重複を除いて数えた。

### 2回目: metadataJobViewer が無いとオペレーションを読めない

```
would write .../entries/assets/bigquery/data-platform-handson-1223/ec_mart/dim_customers
1 change(s): 1 create, 0 update, 0 delete, 18 unchanged. Nothing sent (dry run).
push: reading projects/data-platform-handson-1223/locations/asia-northeast1/operations/operation-...: Permission 'dataplex.operations.get' denied on 'projects/data-platform-handson-1223/locations/asia-northeast1/operations/operation-...'
Skipping entry link reconciliation because entry changes failed.
Pushed 0/1 change(s) to context-set-sync-test (1 create, 0 update, 0 delete, 18 unchanged).
```

- dry-run は `1 create` と正しく出た。
- エントリは作られていた（19 件）が、kcmd は `batchChangeMetadata` のオペレーションを読めずに失敗と見なし、リンクの照合を飛ばした（リンクは 32 本のまま）。
- オペレーションは `projects/<p>/locations/<loc>/operations/...` のリソースで、エントリグループの下に無い。`dataplex.operations.get` は Context Set の単位では付けられないので、プロジェクトに `roles/dataplex.metadataJobViewer`（`dataplex.operations.get` を含む既定のロールのうち、権限が5つと少ないもの）を付けた。プロジェクトの IAM ポリシーを変えるのはこの1件だけで、オーナーの判断で付けた。

付けた直後（1〜2分後）の再試行は、同じ `dataplex.operations.get` のエラーだった（IAM の反映待ち）。この再試行でもエントリは作られ、リンクは作られなかったので、もう一度 `dim_customers` を消してから5分待って再試行した。

### 4回目: 通る

```
would write .../entries/assets/bigquery/data-platform-handson-1223/ec_mart/dim_customers
1 change(s): 1 create, 0 update, 0 delete, 18 unchanged. Nothing sent (dry run).
Pushed 1/1 change(s) to context-set-sync-test (1 create, 0 update, 0 delete, 18 unchanged).
```

- push の後、Context Set は 19 エントリ・36 リンク（`reference` 4本）に戻った。リンク名は消す前とすべて同じ（kcmd はリンク ID を内容から決めている）。
- push 用のサービスアカウントは、`reference` リンク（`@bigquery` のテーブルのエントリへのリンク）も作れた。リンク先の BigQuery のエントリに追加の権限は要らなかった。
- `kcmd が bundle/ を書き換えたかを確かめる` のステップは警告を出さなかった（書き換えなし）。

push 用のサービスアカウントに要るロールは、Context Set の `contentEditor` と `catalogViewer`、プロジェクトの `metadataJobViewer` の3つ。

### ほかに分かったこと（main）

- エントリに変更が無い push でも、kcmd はリンクを照合して足りないリンクを作る。オーナーの手元の push（`0 change(s) ... 19 unchanged`）で、1回目の後に足りなかったリンク4本が戻ったことで分かった。
- エントリに変更が無い push はオペレーションを作らないので、`metadataJobViewer` が無くても成功する。付け忘れは、文書を変えた最初の push で初めて表に出る。

### main への push をきっかけにした実行

PR #24（`samples/context-set-sync/` の文書だけを変えたもの）は `[skip ci]` を付けずにマージした。マージのコミット `9a3afca` への push で、このワークフローが動いて通った（`deploy.yml` は paths-ignore で動かなかった）。実行: <https://github.com/mishi5/data-platform-handson/actions/runs/47627784217>

```
0 change(s): 0 create, 0 update, 0 delete, 19 unchanged. Nothing sent (dry run).
Pushed 0/0 change(s) to context-set-sync-test (0 create, 0 update, 0 delete, 19 unchanged).
```

## 削除を含む手動実行（2026-12-06）

dry-run に削除が出たとき、`allow_delete` を指定しない手動実行は止まり、`allow_delete=true` の手動実行だけが削除を含めて push することを確かめた。

### 削除が出る状況を作る

始める前の Context Set は 19 エントリ・36 リンク。エントリ名は `gcloud dataplex entries list`、リンク名は全エントリの `lookupEntryLinks` で控えた。

main の `bundle/` に無い文書を1件、手元（オーナー）から足した。サンプルを作業用のディレクトリに写し（main の値は検証用の実在の値になっているので書き換えは要らない）、写しの `bundle/documents/knowledge/ci-delete-test.md` を手で書いて `kcmd push` した。索引（`documents/knowledge/index.md`）と `_links.yaml` は変えていないので、増えるのはエントリ1件だけで、リンクは増えない。

```bash
rsync -a --exclude node_modules --exclude ci samples/context-set-sync/ "$WORK/"
# $WORK/bundle/documents/knowledge/ci-delete-test.md を書く（type: Knowledge Base、title と description だけ）
cd "$WORK"
CLOUDSDK_CORE_PROJECT=data-platform-handson-1223 CLOUDSDK_COMPUTE_REGION=asia-northeast1 \
  "$REPO/samples/context-set-sync/ci/kcmd/node_modules/.bin/kcmd" push
```

```
would write .../entries/documents/knowledge/ci-delete-test
1 change(s): 1 create, 0 update, 0 delete, 19 unchanged. Nothing sent (dry run).

Pushed 1/1 change(s) to context-set-sync-test (1 create, 0 update, 0 delete, 19 unchanged).
```

Context Set は 20 エントリ・36 リンクになった。

### allow_delete を指定しない手動実行: 止まる

```bash
gh workflow run context-set-sync.yml -R github.com/mishi5/data-platform-handson --ref main
```

実行: <https://github.com/mishi5/data-platform-handson/actions/runs/47628228176>（結果は failure）

```
would delete .../entries/documents/knowledge/ci-delete-test
1 change(s): 0 create, 0 update, 1 delete, 19 unchanged. Nothing sent (dry run).
##[error]dry-run に削除が 1 件ある。内容を確かめ、意図どおりなら allow_delete=true で手動実行する
##[error]Process completed with exit code 1.
```

- `kcmd push --dry-run（削除があれば止める）` のステップが失敗し、`kcmd push` と `bundle/` の書き換えの確認のステップは skipped になった。実行の後も Context Set は 20 エントリのままだった。
- 実行の画面に出るのは、エラーの注釈2つ（上の `::error::` の文と `Process completed with exit code 1.`）だけ。警告（warning）ではなくエラーとして出る。
- push のジョブは Step Summary を書かない（Step Summary に dry-run の出力を出すのは PR の dry-run のジョブだけ）。どのエントリが消えるかは、ジョブのログの `would delete` の行で確かめる。

### allow_delete=true の手動実行: 削除を含めて push する

```bash
gh workflow run context-set-sync.yml -R github.com/mishi5/data-platform-handson --ref main -f allow_delete=true
```

実行: <https://github.com/mishi5/data-platform-handson/actions/runs/47628349294>（結果は success）

```
would delete .../entries/documents/knowledge/ci-delete-test
1 change(s): 0 create, 0 update, 1 delete, 19 unchanged. Nothing sent (dry run).
Pushed 1/1 change(s) to context-set-sync-test (0 create, 0 update, 1 delete, 19 unchanged).
```

- dry-run のステップは削除があっても通り、`kcmd push` が削除を送った。`bundle/` の書き換えの確認のステップは警告を出さなかった。
- 削除を流した実行でも注釈は出ない（削除したことは、ログの `would delete` と `1 delete` で読む）。
- `allow_delete=true` は件数を問わず削除を通す。手動実行の前に見た dry-run と、実行のときの dry-run の削除の件数が同じかどうかは比べない。

### 元に戻ったことの確認

push の直後に、API で次を確かめた。

- エントリは 19 件で、名前は始める前と同じ。`documents/knowledge/ci-delete-test` の `GET` は 404。
- リンクは 36 本（`reference` 4本、`related` 32本）で、名前は始める前とすべて同じ。リンクの無い文書を足して消したので、リンクは途中も変わっていない。
- main の `bundle/` で手元から dry-run すると `0 change(s): 0 create, 0 update, 0 delete, 19 unchanged.` だった。

手元からの push で戻す必要は無かった。

## Knowledge Studio の画面（未確認の点 2・7、2026-12-06）

Google Cloud コンソールで、プロジェクトのオーナーのアカウントで画面を見た。見ただけで、編集・削除・権限の変更・Enrichment Task の作成はしていない。スクリーンショットは撮ったが、アカウントの情報が写るのでリポジトリには入れていない。

画面は2種類あった。

- **Knowledge Studio**（Knowledge Catalog の「スタジオ」、プレビュー）: `/dataplex/studio/context-sets` に Context Set の一覧と詳細がある。
- **従来の Knowledge Catalog のエントリの画面**（`/dataplex/dp-entries/...`）: Knowledge Studio の詳細でエントリ名を押すと、こちらに移る。文書の本文やアスペクトはこちらで見る。

### Context Set の一覧と詳細

- 一覧の列は「名前・場所・作成日」。名前には ID（`context-set-sync-test`）ではなく、`agents.md` の `title`（表示名「EC 分析コンテキスト」）が出る。
- 詳細の上の欄は「表示名・コンテキスト セット ID・説明・プロジェクト ID・拡充タスク・拡充にオントロジーを含む・場所・ラベル・オーナー・作成日・最終更新日時」。説明は `agents.md` の `description`。「拡充タスク」と「拡充にオントロジーを含む」は `-`（Enrichment Task から作っていないため）。
- 詳細の下の「エントリ」の表の列は「名前・説明・エントリのタイプ・リンクされたアセット・最終更新」。19 件が1つの平らな表に並び、`agents`・`assets/...`・`documents/...` の階層では並ばない（並び順も階層順やファイル名順ではない）。
- 名前の列は各文書の `title`、説明の列は `description`。索引（kcmd が作る `index.md`）は frontmatter が無いので、名前は本文の最初の見出し（「データ資産」「BigQuery」「プロジェクト: …」「データセット: …」「業務文書と指標」「指標定義」「分析ナレッジ」）で、説明は空になる。
- エントリのタイプの列は 19 件すべて `Document`（エントリタイプ `dataplex-types.global.document`）。`table-context`・`concept`・`knowledge-base`・`knowledge-base-index`・`context-set` の違いは、この表では分からない。
- リンクされたアセットの列は、テーブル文書の4件だけに BigQuery のテーブル名（`dim_customers` など）のチップが出る。チップは `@bigquery` のテーブルのエントリの画面へのリンク。ほかの15件は `–`。
- 行のメニューは「表示・リンクされているアセットを表示・削除」。上部のボタンは「編集・削除・権限」（Context Set の一覧には「コンテキスト セットを作成」）。

### 文書のエントリの画面（`fct_orders` のテーブル文書）

- 見出しは `title`（`data-platform-handson-1223.ec_mart.fct_orders`）。パンくずが「プロジェクト > asia-northeast1 > context-set-sync-test > EC 分析コンテキスト > データ資産 > BigQuery > プロジェクト: … > データセット: …」となり、**Context Set の中の階層はここに出る**（エントリの親子）。
- 「エンティティの詳細」の欄: エントリのタイプ `Document`、説明は `description`、「識別子」に「リソース」があり、コピーのボタンで `resource:` の値（`projects/.../entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/.../tables/fct_orders`）を取れる。リソースは文字列として出るだけで、テーブルへのリンクにはなっていない。
- 「概要」に本文の md が表示される。見出し・箇条書き・表（列の説明）・コードは md どおりに描かれる。frontmatter は本文に出ない。本文末尾の `## OKF Metadata` は、見出しとコードブロック（`tags`・`generated`・`sources` の YAML）としてそのまま出る。概要の横に「編集」ボタンがある。
- 「アスペクト」の「必須アスペクト」に `Document` があり、開くと `Type` の値が出る。`fct_orders` は `table-context`。**`document.type` が画面に出るのはここだけ**。ほかのエントリでも `agents` が `context-set`、`documents/concepts/net-sales` が `concept`、`documents/knowledge/exclude-test-accounts` が `knowledge-base`、`assets/bigquery/.../ec_mart`（索引）が `knowledge-base-index` と出た。
- スキーマのタブは無い（タブは「詳細」と「エントリリスト」だけ）。BigQuery のテーブルのスキーマは、文書の画面には出ない。
- 「エントリリスト」のタブは子エントリの一覧。テーブル文書は「子エントリがありません」。索引 `assets/bigquery/.../ec_mart` では4つのテーブル文書がタイプ `document` で並んだ。

### 本文の中のリンク

本文の md のリンク（OKF の書き方の `/documents/concepts/net-sales.md` のようなルートからのパス）は、コンソールの画面では `https://console.cloud.google.com/documents/concepts/net-sales.md` を指すリンクになり、押すと「URL が見つかりません」になる。`agents.md` の Top traps・索引・テーブル文書の「関係する指標とナレッジ」のリンクはどれも同じ。`sources` の GitHub の URL（絶対 URL）は正しく GitHub に向く。

### エントリリンク（`related` と `reference`）

- 文書の画面には、エントリリンクを一覧する欄もタブも無い。`related` の 32 本は画面のどこにも見当たらなかった。
- `reference` の4本に当たるのは、Knowledge Studio の詳細の「リンクされたアセット」のチップだけ。`entrySource.resource` と `reference` リンクは同じテーブルを指しているので、チップがどちらから出ているかは画面からは区別できない。
- BigQuery のテーブルのエントリ（`@bigquery` の `fct_orders`）の「関係」タブ（プレビュー）は「表示する行がありません」で、テーブルの側からは文書につながらない。テーブルの画面の説明は BigQuery に付けた説明（`context-set-sync 検証用（空）`）のまま。

### 検索

Knowledge Catalog の検索で `fct_orders` を引くと 14 件出た。文書は名前（`title`）と説明（`description`）で並び、タイプ エイリアスとシステムの列は `-`。Context Set 自体（タイプ エイリアス `RESOURCE`、システム `Knowledge Catalog`）と `agents` の文書が同じ「EC 分析コンテキスト」の名前で2行出る。

### Enrichment Task との比較

このプロジェクトには Enrichment Task が無く（「エンリッチメント」の画面は 0 件）、Enrichment Task が作る Context Set と並べて比べることはしていない。画面で分かる範囲では、エントリはすべて `Document` で、違いは `Document` アスペクトの `Type` の値だけなので、`type` の値が同じなら同じように表示されると考えている。Context Set の詳細の「拡充タスク」は `-` で、kcmd で作った Context Set だと分かるのはこの欄くらい。

画面にある、何かを始めるボタン（押していない）: Context Set の「コンテキスト セットを作成」「編集」「削除」「権限」、エントリの行の「削除」、文書の画面の「概要」の「編集」・アスペクトの「アスペクト値を変更」・「オプションのアスペクト」の「追加」・用語集の「Add」、「エンリッチメント」の画面の「エンリッチメント タスクを作成」。Knowledge Studio のトップにはチャット（「新しいチャット」）とコンテキスト グラフがあるが、使っていない。

## 本文のリンクの書き方（未確認の点 11、2026-12-06）

本文の文書へのリンク（OKF のルートからのパス `/documents/concepts/net-sales.md`）が Knowledge Studio の画面で切れる問題について、直し方を3つ試して比べた。比べたうえで、今は直さないと決めた（下の「決めたこと」）。

### いまのリンクを使っているもの

- **kcmd 0.2.5 は本文のリンクを読まない。** `ci/kcmd` に固定した配布物（`build/ts/kcmd/`）で確かめた。エントリリンクは `okf/links.js` の `readBundleLinks` が `_links.yaml` と frontmatter の `links` からだけ作る。本文は `okf/concept_to_entry.js` が `overview` アスペクトの `content` にそのまま入れ（末尾に `## OKF Metadata` を足すだけ）、リンクを検証も書き換えもしない。本文を読むのは、索引の表示名を最初の見出しから取る `headingTitle` だけ。
- **`lookup_context` が一緒に返す文書は、エントリリンクから来ている。** `fct_orders` の本文には分析ナレッジ3件へのリンクがあるが、ナレッジは返らない（「MCP から読む」の節の結果）。下の3つの書き方のどれでも、返る文書はいまと同じだった。
- **GitHub でもリンクは切れている。** GitHub は `/` で始まるリンクをリポジトリのルートからのパスにする。`bundle/documents/concepts/net-sales.md` の「関係するテーブル」のリンクは `https://github.com/mishi5/data-platform-handson/blob/main/assets/bigquery/.../fct_orders.md` を指し、404 になる（画面のリンクの `href` と `curl` で確認）。
- 残る使い手は、OKF のツールでバンドルをそのまま読む場合だけ（このサンプルでは使っていない）。

### コンソールのエントリの画面の URL

Knowledge Studio の Context Set の詳細で、エントリの名前のリンクは次の形だった。

```
https://console.cloud.google.com/dataplex/dp-entries/projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test/entries/documents%2Fconcepts%2Fnet-sales?project=data-platform-handson-1223
```

- エントリ ID の `/` は `%2F` にする。`/` のまま（`entries/documents/concepts/net-sales`）だと「見つかりません」になった。
- `?project=` を付けなくても開けた（コンソールが付け直した）。このときコンソールで選んでいたプロジェクトは同じものだったので、別のプロジェクトを選んでいるときにも開けるかは見ていない。直すときは付けておく。

### 試し方

検証用の写し（コミットしない）の `scripts/lib/render.mjs` で、本文のリンクの書き方を環境変数で切り替えられるようにして、候補ごとに `npm run build` → `kcmd push --dry-run` → `kcmd push` → 画面と MCP の確認、を繰り返した。

| 候補 | 書き方（Top traps の1件目） |
|---|---|
| いま | `（[売上](/documents/concepts/net-sales.md)）` |
| A: リンクをやめる | ``（売上（`documents/concepts/net-sales`））`` |
| B: コンソールの URL | `（[売上](https://console.cloud.google.com/dataplex/dp-entries/.../entries/documents%2Fconcepts%2Fnet-sales?project=...)）` |
| C: 両方 | `（[売上](/documents/concepts/net-sales.md)（[コンソール](https://console.cloud.google.com/...)））` |

### 結果

| | A | B | C |
|---|---|---|---|
| 画面でリンクを押して文書に移れるか | リンクが無い。エントリ ID の文字を読んで探す | 移れる（同じタブ）。Top traps → 指標、指標 → テーブル文書、索引 → 子の文書を押して確かめた | 「コンソール」は移れる。横の文書名のリンクは今までどおり「URL が見つかりません」 |
| `kcmd push --dry-run` | `19 change(s): 0 create, 19 update, 0 delete` | 同じ | 同じ |
| `_links.yaml` とエントリリンク | 変わらない | 変わらない | 変わらない |
| `lookup_context` が返す文書 | いまと同じ | いまと同じ | いまと同じ |
| `lookup_context` の結果の長さ（`agents` / `fct_orders`） | 2,744 / 13,598 字 | 5,098 / 17,358 字 | 5,736 / 18,579 字 |
| `search_entries` | 上位2件は同じ。下位で索引の順位が入れ替わる | 同じ傾向 | 同じ傾向 |
| GitHub で開いたとき | リンクが無い | コンソールへ移る（プロジェクトを見る権限があれば） | 文書名は 404、「コンソール」は移る |

- いまの長さは `agents` 2,822 字、`fct_orders` 13,674 字（`net-sales` は 8,809 字で、A 8,749・B 11,701・C 12,544 字）。B と C は URL の分だけ長くなる。
- `push` はどれも `Pushed 19/19 change(s) to context-set-sync-test (0 create, 19 update, 0 delete).` で、push の後の写しの `git status` に `bundle/` の書き換えは無かった。
- `search_entries` は「売上」「テストアカウント」の2つのクエリで比べた。どの候補でも1位と2位は変わらず（`net-sales`・`use-mv-daily-sales`、`exclude-test-accounts`・`active-customers` か `documents/knowledge`）、索引（`documents/concepts`、`documents/knowledge`、`agents` など）の順位が入れ替わった。同じ状態で10秒おきに3回引くと結果は同じだったので、本文の文字が検索の索引に入っていると考えている。元に戻した後は、いまの順位にそのまま戻った。
- エージェントにとっての読みやすさ: A がいちばん短く、エントリ ID がそのまま読める。B は ID が `%2F` で区切られた URL の中に入るが、文書名のリンクの文字は変わらない。C は同じ文書を指すリンクが2本並び、片方は画面で切れるので、人にもエージェントにも紛らわしい。

### 決めたこと

画面でたどれるようにするなら B で直せる（変換スクリプトの `scripts/lib/render.mjs` で、本文のリンクを上の URL の形で作る。エントリ ID は `encodeURIComponent` で `/` を `%2F` にする）。ただし、コンソールで本文のリンクをたどる使い方をしないので、今は直さないと決めた（2026-12-06、オーナーの判断）。変換スクリプトと `bundle/` は変えていない。

### 元に戻した

main の `bundle/` で `kcmd push`（`19 update`）した後、dry-run は `0 change(s): 0 create, 0 update, 0 delete, 19 unchanged.`、API で数えたエントリは 19 件、リンクは 36 本（`related` 32本・`reference` 4本）だった。`lookup_context` と `search_entries` の結果も試す前と同じだった。

画面は見ただけで、編集などのボタンは押していない。スクリーンショットはアカウントの情報が写るのでリポジトリに入れていない。

## 作ったリソースと後片付け

検証後も残してある（MCP から試せるように）。

| リソース | 名前 |
|---|---|
| Context Set（エントリグループ） | `projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/context-set-sync-test`（エントリ19件、リンク36本） |
| IAM | 上の Context Set に、オーナーのユーザーへ `roles/dataplex.contentEditor`（作成時に自動で付いた `roles/dataplex.entryGroupOwner` もある） |
| BigQuery | データセット `data-platform-handson-1223:ec_mart`（`asia-northeast1`）。テーブル `dim_customers`・`fct_orders`・`fct_order_items`（空）、マテリアライズドビュー `mv_daily_sales` |
| IAM（CI 用、2026-12-06） | 上の Context Set に、`context-set-push@...` へ `roles/dataplex.contentEditor` と `roles/dataplex.catalogViewer`、`context-set-plan@...` へ `roles/dataplex.contentUser` と `roles/dataplex.catalogViewer`。プロジェクトに、`context-set-push@...` へ `roles/dataplex.metadataJobViewer` |
| サービスアカウント（CI 用） | `context-set-plan@data-platform-handson-1223.iam.gserviceaccount.com`、`context-set-push@data-platform-handson-1223.iam.gserviceaccount.com`（それぞれ Workload Identity 連携からの `roles/iam.workloadIdentityUser`） |
| Workload Identity 連携（CI 用） | プール `projects/416464944882/locations/global/workloadIdentityPools/context-set-ci`、プロバイダ `github` |
| API（CI 用） | `iamcredentials.googleapis.com` を有効にした |
| GitHub | Environment `context-set-production`（デプロイできるブランチは `main`）、ワークフロー `.github/workflows/context-set-sync.yml` |

後片付け:

```bash
# Context Set
gcloud dataplex entry-groups delete context-set-sync-test \
  --location=asia-northeast1 --project=data-platform-handson-1223
# BigQuery のデータセット（テーブルとマテリアライズドビューも消える）
bq rm -r -f -d data-platform-handson-1223:ec_mart
# CI 用（先に .github/workflows/context-set-sync.yml を消すか無効にする）
gcloud projects remove-iam-policy-binding data-platform-handson-1223 \
  --member=serviceAccount:context-set-push@data-platform-handson-1223.iam.gserviceaccount.com \
  --role=roles/dataplex.metadataJobViewer --condition=None
gcloud iam service-accounts delete context-set-plan@data-platform-handson-1223.iam.gserviceaccount.com --project=data-platform-handson-1223
gcloud iam service-accounts delete context-set-push@data-platform-handson-1223.iam.gserviceaccount.com --project=data-platform-handson-1223
gcloud iam workload-identity-pools delete context-set-ci --location=global --project=data-platform-handson-1223  # プロバイダも消える
gh api -X DELETE repos/mishi5/data-platform-handson/environments/context-set-production
```

`iamcredentials.googleapis.com` は、ほかに使っていなければ `gcloud services disable` で無効に戻せる。Workload Identity のプールは削除後 30 日間は同じ名前で作り直せない（取り消しはできる）。

Context Set の削除は試していない。エントリが残っていて消せないときは、写しの `bundle/` を空にして（`index.md` だけ残すなど）`kcmd push` でエントリを消してから、もう一度 `entry-groups delete` を実行する。Context Set に付けた IAM はエントリグループと一緒に無くなる。
