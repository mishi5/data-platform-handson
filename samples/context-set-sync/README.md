# Dataform の資料を Knowledge Catalog の Context Set に同期するサンプル

Dataform のリポジトリで管理している次の資料を、Google Cloud Knowledge Catalog の Context Set（Knowledge Studio、Preview）に載せるサンプル。

- テーブル定義（`.sqlx`）
- テーブルと列の説明（includes の JS）
- テーブルの変更履歴（md）
- 指標定義（md）
- 分析ナレッジ集（md）

Knowledge Studio の Enrichment Task（AI による生成）は使わない。**Git の資料を正とし、スクリプトで決まった形に変換して OKF v0.2 バンドルを作り、CI で `kcmd push` する。** 同じ資料からは常に同じバンドルができるので、PR の差分で何が Context Set に載るかを確かめられる。

素材は架空の EC サイトのもので、実在の企業や人物とは関係がない。

**このリポジトリのサンプルは、検証用の実在のリソースを指している。** `context-set.config.json` と `dataform/workflow_settings.yaml` のプロジェクトは検証用の個人プロジェクト `data-platform-handson-1223`、Context Set は `context-set-sync-test`（`asia-northeast1`）で、`catalog.yaml` と `.github/workflows/context-set-sync.yml` も同じ先を向いている。会社のリポジトリに移すときは、これらの値を置き換える。指標定義の md の SQL 例にある `example-ec-dwh` は架空の値のまま残している（素材の本文なので、同期先とは関係しない）。

## 構成

```
samples/context-set-sync/
├── README.md
├── catalog.yaml                   kcmd init が作った manifest（検証用の Context Set を指す）
├── context-set.config.json        Context Set の ID・ロケーション・表示名、出典 URL の基点
├── package.json / package-lock.json   依存は yaml の1つだけ
├── dataform/                      変換元（Dataform のリポジトリを模したダミー）
│   ├── workflow_settings.yaml     defaultProject / defaultLocation / defaultDataset を読む
│   ├── definitions/
│   │   ├── sources/raw.js         生テーブルの declare
│   │   └── marts/*.sqlx           テーブル定義4本（mv_daily_sales はマテリアライズドビュー）
│   ├── includes/table_docs.js     テーブルと列の説明（CommonJS の module.exports）
│   └── docs/
│       ├── changelog/<テーブル名>.md   テーブルごとの変更履歴
│       ├── metrics/<slug>.md          指標定義（1指標1ファイル）
│       └── knowledge/analysis-knowledge.md   分析ナレッジ集（1ファイルにまとめて書く）
├── scripts/
│   ├── build-bundle.mjs           変換の入口（npm run build / npm run check）
│   ├── mcp-read.mjs               リモート MCP サーバーを読み取り専用のツールだけで呼ぶ確認用スクリプト
│   └── lib/                       sources.mjs（素材の読み込み）、render.mjs（バンドルの組み立て）
├── test/build-bundle.test.mjs     node --test のテスト（ネットワーク不要）
├── bundle/                        生成物（コミットする。手で編集しない）
├── ci/
│   ├── context-set-sync.yml       GitHub Actions の雛形（.github/workflows/ に写して使う。値は置き換え前のまま）
│   └── kcmd/package.json, package-lock.json   CI で使う kcmd の版を lockfile ごと固定
├── gcp/deny-mcp-write-tools.json  エージェントに書き込み系の MCP ツールを使わせない IAM 拒否ポリシーの例
└── VERIFICATION.md                GCP で Context Set を作り、MCP から読み、CI で dry-run した検証の記録（2026-12-05〜06）
```

このリポジトリのルートの `.gitignore` は認証キーの誤コミットを防ぐため `*.json` を無視している。サンプルの `.gitignore` で、必要な JSON だけを名前で戻している。会社のリポジトリに移すときも、同じような設定があれば確かめる。

`catalog.yaml` は kcmd が `kcmd init` で作ったもので、手で書かない（「GCP 側の準備」の手順2）。このリポジトリのものは検証用の Context Set を指している。

## 元ファイルと Context Set の文書の対応

| 元ファイル | bundle/ のファイル | エントリ ID | `type`（document.type） |
|---|---|---|---|
| `context-set.config.json` の `contextSet` と、全素材の `> つまずき:` | `agents.md` | `agents` | `Context Set`（`context-set`） |
| （同上。OKF の索引として） | `index.md` | 送らない（下記） | なし（`okf_version` だけ） |
| `definitions/**/<テーブル>.sqlx` + `includes/table_docs.js` + `docs/changelog/<テーブル>.md` | `assets/bigquery/<project>/<dataset>/<テーブル>.md` | 同左（`.md` を除く） | `Table Context`（`table-context`） |
| `docs/metrics/<slug>.md` | `documents/concepts/<slug>.md` | `documents/concepts/<slug>` | `Concept`（`concept`） |
| `docs/knowledge/*.md` の `## 見出し` 1つ | `documents/knowledge/<id>.md` | `documents/knowledge/<id>` | `Knowledge Base`（`knowledge-base`） |
| （ディレクトリごとに生成） | `<dir>/index.md` | `<dir>` | なし（kcmd が `knowledge-base-index` にする） |
| sqlx の `ref()`、指標・ナレッジの `tables` | `_links.yaml` | — | `reference` / `related` |

配置と `type` は、Data Agent Kit の `curate-context` スキルが出力する形（[output_contract.md](https://github.com/GoogleCloudPlatform/data-agent-kit-plugin/blob/main/skills/curate-context/references/kc_constructs/output_contract.md)）と、Enrichment Task が作る Context Set の階層（[Context sets overview](https://docs.cloud.google.com/knowledge-catalog/docs/context-sets)）にそろえている。`type` の文字列は kcmd が小文字とハイフンに直して `document.type` にする（`Table Context` → `table-context`）。

`_links.yaml` に出すリンク:

- `reference`: テーブル文書 → BigQuery のテーブルのエントリ（`projects/<p>/locations/<loc>/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/<p>/datasets/<d>/tables/<t>`）。テーブル文書の `resource:` にも同じ値を書く。
- `related`: 索引 ↔ 子の文書、指標・ナレッジ ↔ 対応するテーブル文書、テーブル文書 ↔ `ref()` しているテーブル文書（この Context Set に含むものだけ）。

## 設計の判断

### 変更履歴はテーブル文書の節にした

変更履歴は別の文書にせず、テーブル文書の「## 変更履歴」の節に入れた。

- エージェントが Context Set を読む `LookupContext` は、文書の本文にあるリンクをたどらない（[Google Cloud のブログ](https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog)）。別の文書にすると、テーブルの文書だけを読んだエージェントが「2026-04-01 から定義が変わった」ことを知らないまま集計しうる。
- 変更履歴はテーブルの列の意味を補う情報で、テーブル文書と一緒に読まれる前提で書かれている。

変更が何年分も積み重なってテーブル文書が長くなりすぎたら、古い変更を別の文書に分けてリンクする形に変えればよい。

### 分析ナレッジ集は1ファイルで書き、変換で1件1文書に分けた

元の資料は1ファイルのまま書き、変換スクリプトが `## 見出し` ごとに別の文書にする。

- 分ける理由: Context Set の検索（`search_entries`）と `LookupContext` は文書単位で返す。1ファイルのままだと、1件のナレッジを引くたびに全件が返り、関係の無いナレッジも読ませることになる。テーブルとのリンクもナレッジごとに張れない。
- 元を分けない理由: ナレッジ集を1ファイルで書き足していく今の運用を変えずに済む。
- 見出しの直後に `<!-- id: <slug>; tables: a, b -->` を書く。`id` が文書 ID になる。見出しの文言から ID を作ると、見出しを直しただけで別の文書（削除と作成）になるため、ID は書き手が決めて固定する。

### ルートは agents.md と index.md の両方を出す

- `agents.md`: Knowledge Catalog 向けの入口（エントリ ID `agents`、`type: Context Set`）。Data Agent Kit が作る Context Set と同じ形。
- `index.md`: OKF v0.2 の索引。bundle ルートの `index.md` に書ける frontmatter は `okf_version` だけ（§8, §12）なので、`type` を持てない。
- 本文は同じ。kcmd は `agents.md` があると、型を持たない `index.md` を Knowledge Catalog に送らない（kcmd のソース `layouts/okf.ts` の `resolvedEntryName`）。OKF のツールで読む人は `index.md` から、Knowledge Catalog のエージェントは `agents` から入る。

下位のディレクトリの索引は `<dir>/index.md`（frontmatter なし）で出す。kcmd は `<dir>/index.md` をエントリ ID `<dir>`、`document.type: knowledge-base-index` にし、表示名を本文の最初の見出しから取る。Data Agent Kit は同じものを `<dir>.md`（`type: Knowledge Base Index`）で書くが、どちらも同じエントリになる。

### つまずきやすい点（Top traps）を集める

素材のどの md でも、`> つまずき: ...` で始まる引用行を書くと、変換スクリプトがそれを集めてルート（`agents.md` / `index.md`）の「つまずきやすい点（Top traps）」に番号付きで並べ、元の文書へのリンクを付ける。元の文書にも同じ行が残る。

- 並び順: 指標定義 → テーブルの変更履歴 → 分析ナレッジ。同じ種類の中は文書 ID の順、文書の中は出てくる順。
- 件数の上限は設けていない。ルートは毎回読まれる文書なので、`> つまずき:` は「知らずに集計すると数値を誤る」ものだけに使う。

### 本文のリンクはコンソールのエントリの画面の URL にする

索引・Top traps・「関係するテーブル」などの本文のリンクは、OKF の書き方（バンドルのルートからのパス `/documents/concepts/net-sales.md`）ではなく、Google Cloud コンソールのエントリの画面の URL にしている。

```
https://console.cloud.google.com/dataplex/dp-entries/projects/<project>/locations/<location>/entryGroups/<Context Set の ID>/entries/<エントリ ID の / を %2F にしたもの>?project=<project>
```

- ルートからのパスは、Knowledge Studio の画面では `https://console.cloud.google.com/documents/...` へのリンクになって「URL が見つかりません」になる。GitHub で `bundle/` の md を開いたときも、リポジトリのルートからのパス（`github.com/<org>/<repo>/blob/main/documents/...`）になって 404 になる。どこでもたどれないリンクだった。
- エントリの画面の URL なら、画面で押すと同じタブで目的の文書の画面に移る。GitHub で開いた人も、プロジェクトの閲覧権限があればコンソールで開ける。
- エージェントが読む結果は変わらない。kcmd 0.2.5 は本文のリンクを読まない（エントリリンクは `_links.yaml` と frontmatter の `links` からだけ作る）。`lookup_context` が一緒に返す文書もエントリリンクから来ていて、本文のリンクを消しても書き換えても同じ文書が返った（[VERIFICATION.md](VERIFICATION.md) の「本文のリンクの書き方」）。
- 引き換えに本文が長くなる。URL は1本 200 字前後で、`lookup_context` の結果は `agents` で約 2,800 字から約 5,100 字、テーブル文書 `fct_orders`（関係する文書を含む）で約 13,700 字から約 17,400 字になった。
- URL の形は Google Cloud が公開している仕様ではなく、コンソールの画面から読み取ったもの。コンソールの URL が変わったらリンクが切れるので、`scripts/lib/render.mjs` の `entryConsoleUrl` を直す。エントリ ID の `/` を `%2F` にしないと、コンソールは「見つかりません」になる。
- URL のプロジェクト・ロケーション・Context Set の ID は `context-set.config.json` の `contextSet` から作る。会社のリポジトリに移して値を置き換えれば、リンクもそちらを向く。
- OKF のツールでバンドルを読むと、文書どうしのリンクはバンドルの中ではなくコンソールに向く。このサンプルは Knowledge Catalog に載せるためのバンドルなので、画面でたどれる方を選んだ。

### 出力を決定的にする

- ファイル一覧は名前順、変更履歴は日付の新しい順（同じ日付は元のファイルの順）に並べ直す。比較は `localeCompare` を使わない（実行環境のロケールで順序が変わりうるため）。
- 実行時刻やマシンのパスは出力に入れない。`generated` には `by`（`context-set-sync/0.1.0`）だけを書き、`at` は書かない。
- `npm run build` は `bundle/` を消してから書き直す。素材から消した文書が `bundle/` に残らない。
- 説明文の要約などに AI を使わない。ナレッジの `description` は本文の最初の1文をそのまま使う。

## ローカルでの実行

Node.js 22.12 以上（kcmd と同じ条件）。

```bash
cd samples/context-set-sync
npm ci              # yaml を入れる（初回だけネットワークを使う）
npm test            # テスト（ネットワーク不要）
npm run build       # bundle/ を作り直す
npm run check       # bundle/ を書き換えずに、素材と一致しているかだけ確かめる
```

素材を直したら `npm run build` を実行し、素材と `bundle/` を同じコミットに入れる。CI は `bundle/` を作り直して差分が無いことを確かめる。

テストで確かめていること:

- 同じ素材から同じ出力になる（別の場所に写した素材からも同じ）
- コミットされた `bundle/` が素材から生成した結果と一致する
- 素材から消した文書が `bundle/` と `_links.yaml` から消える
- 概念文書に `type`・`title`・`description`・`generated.by`・`sources[].resource` がある。索引には frontmatter が無い（ルートは `okf_version` だけ）
- テーブル文書の `resource:` が同じロケーションの BigQuery テーブルのエントリを指す
- `_links.yaml` のリンク先が存在する（エントリ ID への対応は kcmd 0.2.5 の規則に合わせている）。どのリンクにも出てこない文書が無い
- 本文の文書へのリンクが、この Context Set のエントリの画面の URL（エントリ ID の `/` は `%2F`）で、リンク先の文書が存在する。ルートからのパス（`/documents/...md`）のリンクが残っていない
- 素材の `> つまずき:` がすべてルートの Top traps に載る
- 変更履歴に「影響する期間」が無い、指標が存在しないテーブルを指す、のどちらもエラーになる

### 素材の書き方の規約

| 素材 | 規約 |
|---|---|
| `includes/table_docs.js` | `module.exports = { <テーブル名>: { description, columns: { <列名>: "説明" } } }`。列は `{ description: "..." }` の形でもよい（Dataform の columns と同じ） |
| `definitions/**/*.sqlx` | `config` の `type`（table / incremental / view）、`schema`、`name`、`materialized` を読む。`ref()` は依存テーブルとして扱う |
| `docs/changelog/<テーブル名>.md` | ファイル名はテーブル名。`## YYYY-MM-DD 内容` を1件の変更とし、各変更に `- 影響する期間:` の行を必ず書く（無いとエラー） |
| `docs/metrics/<slug>.md` | ファイル名（英小文字・数字・ハイフン）が文書 ID。frontmatter に `title`・`description`（必須）、`tables`（対応テーブル）、`owner`（任意） |
| `docs/knowledge/*.md` | `## 見出し` が1件。直後に `<!-- id: <slug>; tables: a, b -->` |
| どの md でも | `> つまずき: ...` の行はルートの Top traps に集める |

## kcmd の入手方法（調査結果）

- **npm の `@google-cloud/kcmd` は実在する。** 2026-12-05 時点の最新は `0.2.5`（`npm view @google-cloud/kcmd`）。Node.js 22.12 以上が必要。リポジトリからのビルドは不要。
- Knowledge Catalog のドキュメントも `npm install -g @google-cloud/kcmd` を案内し、同名の別パッケージ（スコープの無い `kcmd`）を入れないよう注意している。
- このサンプルの CI は `ci/kcmd/package.json` で `0.2.5` を指定し、`package-lock.json` で依存パッケージまで固定して `npm ci --prefix ci/kcmd` で入れる。`npm install -g` は依存パッケージの版が固定されないため使わない。
- kcmd のリポジトリの README は `kcmd init --context-set <project>.<location>.<id>` を案内しているが、**npm の 0.2.5 の CLI にはこのオプションが無い**（配布物の `cli.js` で確認。セマンティックモデルの機能を外してビルドされている）。0.2.5 では `kcmd init --entry-group <project>.<location>.<id> --format okf` を使う。この形でも、エントリグループが無ければ最初の `kcmd push` が `type: context-set` で作る。
- kcmd はアクセストークンを `gcloud -q auth application-default print-access-token` で取り、プロジェクトとリージョンを `gcloud config get-value project` / `compute/region` で読む（どれかが空だとエラー）。CI でも gcloud が要る。手元では `gcloud config set` の代わりに環境変数 `CLOUDSDK_CORE_PROJECT` / `CLOUDSDK_COMPUTE_REGION` で渡しても動く（2026-12-05 に確認）。
- Google Cloud のブログの手順（リポジトリを clone して `npm run build`、`setup.ts` で独自の EntryType `okf-bundle` と AspectType `okf` を登録）は、Context Set ではない別の方式。このサンプルは Context Set（`document` エントリ型）を使うので、その手順は使わない。

## GCP 側の準備

手順1・2と、手順3のうち人のユーザーでの最初の push は、2026-12-05 に検証用のプロジェクトで実行して確かめた。手順3〜5（サービスアカウント・Workload Identity 連携・CI）は 2026-12-06 に同じプロジェクトで用意し、PR の dry-run と、main での push（push 用のサービスアカウント、手動実行）を GitHub Actions で確かめた（[VERIFICATION.md](VERIFICATION.md)）。

### 1. Dataplex API を有効にする

```bash
gcloud services enable dataplex.googleapis.com --project=PROJECT_ID
# CI が Workload Identity 連携でサービスアカウントを借りるのに要る
gcloud services enable iamcredentials.googleapis.com --project=PROJECT_ID
```

- Dataplex API を有効にすると、Knowledge Catalog のリモート MCP サーバーも有効になる。
- IAM Service Account Credentials API が無効だと、`google-github-actions/auth` の後の最初の gcloud が `IAM Service Account Credentials API has not been used in project ... or it is disabled`（`SERVICE_DISABLED`）で止まる（2026-12-06 に確認）。

### 2. catalog.yaml を作る（最初の1回、人が実行する）

```bash
cd samples/context-set-sync
npx @google-cloud/kcmd@0.2.5 init --entry-group PROJECT_ID.LOCATION.CONTEXT_SET_ID --format okf
git add catalog.yaml && git commit -m "Context Set の catalog.yaml を追加"
```

- `catalog.yaml` は kcmd が管理するファイルで、手で編集しない。`scope`（`entryGroup.<project>.<location>.<id>`）と `layout: okf` が書かれる。
- エントリグループを `gcloud dataplex entry-groups create` で先に作らない。エントリグループの型は後から変えられないため、最初の `kcmd push` に `type: context-set` で作らせる。
- `catalog.yaml` は必ずコミットする。kcmd は隠しファイルの状態ではなく `catalog.yaml` の `scope` で Knowledge Catalog 側と照合する。`catalog.yaml` が無いと `kcmd push --dry-run` は `Cannot find catalog manifest at 'catalog.yaml'` で止まる。
- `kcmd init` はエントリグループがまだ無いときに実行する。`bundle/index.md` が既にあれば `bundle/` に雛形を書かない。
- **エントリグループが既にあると、`kcmd init` は Context Set の中身を `bundle/` に書き出す**（`Wrote 19 concept(s) to bundle/.`）。kcmd の形（`<dir>.md` の索引など）で書くので、生成スクリプトの出力と食い違う。既にある Context Set の `catalog.yaml` を作り直したときは、`rm -rf bundle && npm run build` で `bundle/` を作り直してから `kcmd push --dry-run` が `0 change(s)` になることを確かめる（2026-12-06 に確認）。
- `context-set.config.json` の `contextSet.project` / `location` / `id` と同じ値にする。Context Set のロケーションは BigQuery のデータセットと同じにする（`reference` リンクは同じロケーションか `global` のエントリにしか張れない。変換スクリプトはロケーションが違うとエラーにする）。
- **最初の `kcmd push` は、エントリグループを作ったところで `Permission 'dataplex.entries.listContext' denied` で止まる。** 作った主体に自動で付くのは `roles/dataplex.entryGroupOwner` で、これにもプロジェクトの `roles/owner` にも Context Set の文書を読み書きする権限（`dataplex.entries.listContext` など）が無い。待っても通らない。作られた Context Set に `roles/dataplex.contentEditor` を付けてから、もう一度 `kcmd push` する。

```bash
gcloud dataplex entry-groups add-iam-policy-binding CONTEXT_SET_ID \
  --location=LOCATION --project=PROJECT_ID \
  --member=user:YOUR_EMAIL --role=roles/dataplex.contentEditor
```

### 3. サービスアカウントを2つ作る

PR の dry-run 用（読み取り）と、main の push 用（書き込み）を分ける。PR のブランチのコードからは書き込みの権限が使えないようにするため。

| サービスアカウント | 使う場面 | ロール |
|---|---|---|
| `context-set-plan@...` | PR の `kcmd push --dry-run` | Context Set に `roles/dataplex.contentUser` と `roles/dataplex.catalogViewer`（どちらも Context Set の単位で足りる。プロジェクトに付けなくてよい） |
| `context-set-push@...` | main の `kcmd push` | Context Set に `roles/dataplex.contentEditor` と `roles/dataplex.catalogViewer`、プロジェクトに `roles/dataplex.metadataJobViewer`。Context Set がまだ無い最初の push だけ、プロジェクトに `roles/dataplex.contentCreator` |

- dry-run 用の2つのロールはどちらも要る（2026-12-06 に CI で確認）。
  - `catalogViewer` が無い（`contentUser` だけ）と、エントリの一覧（`dataplex.entries.list`）が**エラーにならず空で返る**。kcmd は既存のエントリが無いと見なし、`19 change(s): 19 create, 0 update, 0 delete` と出してジョブは成功する。Context Set が既にあるのに dry-run が全件 `create` なら、このロールの付け忘れを疑う。
  - `contentUser` が無い（`catalogViewer` だけ）と、一覧が `Failed to list entries: Permission 'dataplex.entries.listContext' denied` で止まる。
- push 用の3つのロールもすべて要る（2026-12-06 に main の CI で確認）。
  - `catalogViewer` が無い（`contentEditor` だけ）と、`contentEditor` に `dataplex.entryGroups.get` が無いため、kcmd は **Context Set が無いと判定する**。dry-run は全件 `create` と出て、push は Context Set を作りに行き `Permission 'dataplex.entryGroups.create' denied` で止まる（`contentCreator` を付けていたら、既にある Context Set に対して作成を試みることになる）。
  - `metadataJobViewer` が無いと、kcmd が `batchChangeMetadata` の後でオペレーションを読むところで `Permission 'dataplex.operations.get' denied` になる。書き込み自体は反映されるが、kcmd は失敗と見なし、リンクの照合（`Skipping entry link reconciliation because entry changes failed.`）を飛ばしてジョブを失敗にする。オペレーションはプロジェクト・ロケーション単位のリソース（`projects/<p>/locations/<loc>/operations/...`）なので、Context Set の単位では付けられず、プロジェクトに付ける。`metadataJobViewer` は `dataplex.operations.get` を含む既定のロールのうち権限が少ないもの（`dataplex.metadataJobs.get`・`list`、`dataplex.operations.get`、`resourcemanager.projects.get`・`list` の5つ）。エントリに変更が無い push はオペレーションを作らないので、このロールが無くても通ってしまい、付け忘れに気づきにくい。
  - この3つで、`reference` リンク（`@bigquery` のテーブルのエントリへのリンク）も作れた。リンク先の BigQuery のエントリに追加の権限は要らなかった。
- 最初の `kcmd push` で Context Set を作ると、作った主体に `roles/dataplex.entryGroupOwner` が自動で付く。`contentAdmin` や `contentEditor` は付かないので、Context Set ができた後に `contentEditor` を付けないと文書を書き込めない（手順2の注意）。作成後は `contentCreator` を外してよい。最初の push は人が手元から実行し（手順2）、作成後に CI のサービスアカウントへ上の表のロールを付ける方法が簡単。
- Context Set へのロールの付与（Context Set が作られた後）:

```bash
gcloud dataplex entry-groups add-iam-policy-binding CONTEXT_SET_ID \
  --location=LOCATION --project=PROJECT_ID \
  --member=serviceAccount:context-set-push@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/dataplex.contentEditor
gcloud dataplex entry-groups add-iam-policy-binding CONTEXT_SET_ID \
  --location=LOCATION --project=PROJECT_ID \
  --member=serviceAccount:context-set-push@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/dataplex.catalogViewer
# kcmd が batchChangeMetadata のオペレーションを読むため（プロジェクト単位）
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member=serviceAccount:context-set-push@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/dataplex.metadataJobViewer --condition=None
for role in roles/dataplex.contentUser roles/dataplex.catalogViewer; do
  gcloud dataplex entry-groups add-iam-policy-binding CONTEXT_SET_ID \
    --location=LOCATION --project=PROJECT_ID \
    --member=serviceAccount:context-set-plan@PROJECT_ID.iam.gserviceaccount.com \
    --role="$role"
done
```

### 4. Workload Identity 連携を設定する

GitHub Actions の OIDC トークンでサービスアカウントの権限を借りる（鍵ファイルは作らない）。

```bash
gcloud iam workload-identity-pools create github --location=global --project=PROJECT_ID
gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=github --project=PROJECT_ID \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition="assertion.repository == 'ORG/REPO'"

# push 用: main の Environment（context-set-production）で動くジョブだけに限る
gcloud iam service-accounts add-iam-policy-binding context-set-push@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github/subject/repo:ORG/REPO:environment:context-set-production"

# dry-run 用: リポジトリのジョブならどれでもよい
gcloud iam service-accounts add-iam-policy-binding context-set-plan@PROJECT_ID.iam.gserviceaccount.com \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/ORG/REPO"
```

- ジョブに `environment:` を付けると、OIDC トークンの `sub` は `repo:ORG/REPO:environment:<名前>` になる（ブランチ名ではなくなる）。雛形の push ジョブは `environment: context-set-production` を付けているので、上のように Environment で限る。Environment の設定でデプロイできるブランチを `main` に限り、必要なら承認者を付ける。
- フォークからの PR では OIDC トークンを取れないので、dry-run のジョブは失敗する。
- プールやプロバイダの名前は自由に付けてよい。このリポジトリの検証ではプール `context-set-ci`・プロバイダ `github` にした（ワークフローの `WIF_PROVIDER`）。
- `google-github-actions/auth` が作る認証情報（`GOOGLE_APPLICATION_CREDENTIALS` の外部アカウントの JSON）で、kcmd の `gcloud auth application-default print-access-token` はサービスアカウントのトークンを返した（2026-12-06 に確認）。
- CI の `gcloud config set project` は、サービスアカウントに Cloud Resource Manager の権限（と API）が無いと `WARNING: ... does not have permission to access projects instance` を出すが、設定はされ、kcmd も動く。

### 5. CI の雛形を有効にする

`ci/context-set-sync.yml` を `.github/workflows/` に写し、`env` の値（`WORKDIR`・`GCP_PROJECT`・`CONTEXT_SET_LOCATION`・`WIF_PROVIDER`・サービスアカウント）を置き換える。このリポジトリでは `.github/workflows/context-set-sync.yml` として有効にしてあり、検証用の Context Set を同期先にしている。

GitHub 側では Environment `context-set-production` を作り、デプロイできるブランチを `main` に限る（Settings → Environments、または `gh api -X PUT repos/ORG/REPO/environments/context-set-production`）。

| きっかけ | ジョブ |
|---|---|
| PR | テスト → `bundle/` の再生成と差分チェック → `kcmd push --dry-run`。結果をジョブの概要（Step Summary）に出し、削除があれば警告する |
| main への push | テスト → 差分チェック → `kcmd push --dry-run` → 削除が0件なら `kcmd push` |
| 手動実行（`allow_delete=true`） | 削除を含む push を、内容を確かめたうえで流す |

- action は commit SHA で固定している（`actions/checkout` v7.0.1、`actions/setup-node` v7.1.0、`google-github-actions/auth` v3.0.0、`google-github-actions/setup-gcloud` v3.0.1）。Node.js は 22.23.5、gcloud は 594.0.1、kcmd は 0.2.5。
- `kcmd push` はローカルに無いエントリを削除する（2026-12-05 に確認）。意図しない削除を防ぐため、main への push は dry-run に削除が出たら止め、人が確かめてから手動実行する流れにしている。dry-run の出力から削除件数を読めないとき（出力の形式が変わったときなど）も止める。
- `kcmd push` はローカルの文書を書き直したり、リンクを frontmatter に移したりすることがある（Data Agent Kit のドキュメント）。push の後に `bundle/` の変更を確かめ、書き換えがあれば警告を出す。書き戻しのコミットはしない（Git の素材が正なので、必要なら生成スクリプトを直す）。

## エージェントからの読み方

エージェントは Knowledge Catalog のリモート MCP サーバーから Context Set を読む。

- エンドポイント: `https://dataplex.googleapis.com/mcp`（Streamable HTTP）。OAuth スコープは読み取りだけなら `https://www.googleapis.com/auth/dataplex.readonly`。
- 読み方: `search_entries` で Context Set のエントリ（クエリに `parent_entrygroup_type=context-set` を付ける）を探し、`lookup_context` で本文を読む。`lookup_context` は本文中の md のリンクはたどらない。エントリリンクでつながった文書の一部（テーブル文書なら親の索引・`ref()` 先のテーブル文書・BigQuery のテーブルのエントリとスキーマ・指標）は一緒に返すが、どこまで返すかの規則は分からず、分析ナレッジは返らなかった（[VERIFICATION.md](VERIFICATION.md)）。必要な文書（例: テーブル文書と指標定義）は名前を並べて一度に引く（1回に10件まで）。
- 反映の速さ: `kcmd push` の直後から `lookup_context` は新しい本文を返す。`search_entries` の結果（`description`）が新しくなるのは約30秒後だった。
- 手元で確かめるときは `scripts/mcp-read.mjs` を使う（`node scripts/mcp-read.mjs --project PROJECT_ID --list`、`node scripts/mcp-read.mjs --project PROJECT_ID lookup_context '<引数の JSON>'`）。ADC のトークンで呼び、`readOnlyHint` が true でないツールは呼ばずに止める。
- エージェントの ID（サービスアカウントなど）に付けるロール:

| ロール | 付ける場所 | 理由 |
|---|---|---|
| `roles/mcp.toolUser` | MCP ツールを呼ぶプロジェクト | `mcp.tools.call` |
| `roles/dataplex.contentUser` | Context Set | Context Set の文書を読む。プロジェクトの閲覧者ロールや `roles/dataplex.catalogAdmin` からは読めない |
| `roles/dataplex.catalogViewer` | Context Set と BigQuery のエントリがあるプロジェクト | エントリリンクと元のテーブルのエントリを読む |
| `roles/serviceusage.serviceUsageConsumer` | 割り当てのプロジェクト | API の割り当てを使う |

### 書き込み系のツールを使わせない

ロールの付け方だけでは、MCP の書き込み系のツールを呼べる権限が混ざることがある。IAM の拒否ポリシーで、読み取り専用でないツール（`tool.isReadOnly` が false）の呼び出しを止める。例は `gcp/deny-mcp-write-tools.json`（対象をエージェントのサービスアカウントに限っている。全員を止めるなら `principalSet://goog/public:all`）。

```bash
gcloud iam policies create deny-mcp-write-tools \
  --attachment-point=cloudresourcemanager.googleapis.com/projects/PROJECT_ID \
  --kind=denypolicies \
  --policy-file=gcp/deny-mcp-write-tools.json
```

- 拒否ポリシーの作成には `roles/iam.denyAdmin` が要る。
- この条件は `mcp.tools.call` の権限にだけ使える。`tools/list` は拒否しても書き込み系のツールを含めて一覧を返す。
- CI の `kcmd push` は MCP ではなく Dataplex API を直接呼ぶので、この拒否ポリシーの影響を受けない。

## OKF v0.2 と v0.3 の違い

OKF の仕様は [GoogleCloudPlatform/open-knowledge-format](https://github.com/GoogleCloudPlatform/open-knowledge-format)（v0.2、非推奨）から [open-knowledge-format/open-knowledge-format](https://github.com/open-knowledge-format/open-knowledge-format)（v0.3）に移った。Knowledge Catalog のドキュメントと kcmd 0.2.5 は v0.2 を前提にしているので、このサンプルは v0.2 に合わせた。v0.3 の主な違いと、このサンプルへの影響:

| v0.3 の変更 | このサンプルへの影響 |
|---|---|
| `/` で始まらないパスは、そのファイルのディレクトリから解決する（v0.2 の例はバンドルのルートから書いていた） | 本文のリンクと `sources[].resource` は URL だけなので影響なし |
| bundle ルートの `index.md` に `title`・`description`・`license` を書ける | v0.2 では `okf_version` だけなので書いていない。v0.3 に上げるなら `index.md` に `title` と `description` を足せる |
| `type` の無い `.md` は概念ではない。frontmatter の無い `.md` も許す | 索引以外はすべて `type` を持つので影響なし |
| `superseded_by`（廃止した概念の移り先） | 使っていない。文書 ID を変えるときの移行に使える |
| `x-` で始まる拡張キーは将来の仕様で使わない | 独自のキー `owner` は `x-owner` にすると将来の衝突を避けられる |
| 日付だけの値（`2026-07-01`）を UTC のその日の始まりとして認める | 日付を frontmatter に書いていないので影響なし |

## 確かめたことと未確認の点

2026-12-05 に検証用のプロジェクト（`asia-northeast1`）で Context Set を作り、kcmd 0.2.5 で push し、リモート MCP サーバーから読んだ。詳しい手順と出力は [VERIFICATION.md](VERIFICATION.md)。 2026-12-06 には CI（GitHub Actions）で PR の dry-run、main の push、削除を含む手動実行を動かし、Google Cloud コンソールの Knowledge Studio の画面で Context Set を見た。

### 確かめたこと

- **1. 削除の扱い。** OKF レイアウトの `kcmd push` は、ローカルの `bundle/` に無いエントリを削除する（`kcmd delete` は要らない）。dry-run には `would delete <エントリ名>` と `3 change(s): 0 create, 2 update, 1 delete, 16 unchanged.` の形で件数が出る。push の直後から、消したエントリは API・`lookup_context`・`lookup_entry_links`・`search_entries` のどれにも出なくなった。CI の雛形の `grep -oE '[0-9]+ delete'` はこの出力から件数を読める。
- **2. `document.type` の値と画面での表示。** kcmd は `Table Context`・`Concept`・`Knowledge Base`・`Context Set` をそれぞれ `table-context`・`concept`・`knowledge-base`・`context-set` にし、索引は `knowledge-base-index` にした。`lookup_context` の結果にも `document.type` として出る。コンソールの画面では、エントリのタイプは 19 件すべて `Document` と出て、`type` の値は各文書の画面の `Document` アスペクトの `Type` にだけ出る（2026-12-06）。画面で文書の種類を分けるのはこの `Type` の値だけなので、`type` の値を Enrichment Task の Context Set の階層にそろえておけば、画面での扱いも同じになると考えている（Enrichment Task が作った Context Set と並べては比べていない）。
- **3. CI での認証。** `google-github-actions/auth` の Workload Identity 連携の認証情報で、kcmd の `gcloud auth application-default print-access-token` がサービスアカウントのトークンを返した。dry-run 用（PR）と push 用（Environment `context-set-production` に限ったもの、main）の両方で確かめた（2026-12-06）。プロジェクトで IAM Service Account Credentials API を有効にする必要があった（「GCP 側の準備」の手順1）。
- **4. CI のサービスアカウントの権限。** dry-run 用は Context Set に `contentUser` と `catalogViewer` を付けただけで `kcmd push --dry-run` が最後まで動き、`0 change(s): 0 create, 0 update, 0 delete, 19 unchanged` になった。push 用は Context Set に `contentEditor` と `catalogViewer`、プロジェクトに `metadataJobViewer` で、エントリと `reference` を含むリンクを作り直せた。どのロールも1つ欠けると止まるか誤った結果になる（「GCP 側の準備」の手順3）。
- **5. `kcmd push` による書き換え。** 6回の push のどれでも、`bundle/` と `catalog.yaml` は書き換えられなかった（`git status` が空）。
- **6. ロケーション。** `asia-northeast1` に Context Set を作れた。
- **7. `resource:` の値と画面での表示。** テーブル文書の `resource:` は `entrySource.resource` に入り、`lookup_context` の結果にも `resource:` として出る。`reference` リンクの先の BigQuery テーブルのエントリは、`lookup_context` がスキーマ付きで一緒に返した。コンソールでは、Knowledge Studio の Context Set の詳細の「リンクされたアセット」の列にテーブル名のチップが出て、BigQuery のテーブルのエントリへ移れる。文書の画面では「識別子」の「リソース」として値をコピーできるだけで、スキーマは出ない。テーブルの側（BigQuery のエントリの「関係」タブ）からは文書につながらない（2026-12-06）。
- **8. リンクの件数。** 19 エントリ・36 リンクで割り当てには当たらなかった。
- **9. CI。** `.github/workflows/context-set-sync.yml`（雛形の `env` を実在の値にしたもの）で、PR のジョブ（テスト → 差分チェック → dry-run → Step Summary）と、main の push のジョブ（テスト → 差分チェック → dry-run → push → `bundle/` の書き換えの確認）が通った。push のジョブは、手動実行（`allow_delete=false`）と main への push（PR #24 のマージ）のどちらのきっかけでも通った。dry-run に削除が1件出る状況では、`allow_delete` を指定しない手動実行は dry-run のステップでエラーになって push せずに止まり、`allow_delete=true` の手動実行は削除を含めて push した（`Pushed 1/1 change(s) ... 1 delete`）。雛形とワークフローは actionlint 1.7.7（shellcheck 0.10.0 での run の検査を含む）でエラーが無かった。
- **11. 本文の中のリンクを画面でたどれる形。** 本文のリンクをコンソールのエントリの画面の URL にすると、Knowledge Studio の画面で押して目的の文書の画面に移れた。リンクをやめて文書名とエントリ ID を文字で書く形、OKF のパスの横にコンソールの URL を足す形とも比べ、どの形でも `lookup_context` が返す文書は同じだった（本文のリンクではなくエントリリンクから返している）。`search_entries` は上位の結果が同じで、索引の文書の順位が少し入れ替わった。dry-run は 19 件の `update` だけで、`_links.yaml` とリンクは変わらない（2026-12-06、「設計の判断」の「本文のリンクはコンソールのエントリの画面の URL にする」）。

ほかに分かったこと:

- 変更の無い文書は dry-run で `unchanged` と数えられ、push でも書き込まれない（`updateTime` が変わらない）。`table_docs.js` でテーブルの説明を変えるとテーブル文書と親の索引の2件、列の説明だけなら1件の更新になる。
- dry-run の `would link` の行は、リンクが変わっていなくても毎回すべて出る。リンクの増減は dry-run の出力からは読めない。
- 最初の push は、Context Set を作ったところで権限エラーで止まる。作った主体に `contentEditor` を付けてから再実行する（「GCP 側の準備」の手順2）。
- 権限を付けた直後の dry-run で、変更が無いのに全件 `update` と出たことが1回あった。1分後には `unchanged` だった。kcmd は読めなかったエントリを「変更あり」と数えるので、権限の反映待ちだったと考えている。
- **Context Set のエントリリンクは、リンク単体では消せない。** エントリリンクの取得・削除（`entryLinks/<id>` への GET・DELETE、`batchChangeMetadata` の `deleteEntryLinkRequest`）は `Operation on ... is not allowed for Context Sets.`（400）になる。kcmd も同じで、`_links.yaml` からリンクを外して push すると `2 entry link change(s) failed.` と出てリンクは残る。リンクはエントリを消すと一緒に消える。リンクを減らしたいときは、今のところ両端のどちらかの文書を消して作り直すしかない（2026-12-06 に確認）。
- エントリに変更が無い push でも、kcmd はリンクを照合し、足りないリンクを作る。
- main の push のジョブは Step Summary を書かない。削除で止まったときに画面に出るのはエラーの注釈（`dry-run に削除が 1 件ある。…`）だけで、どのエントリが消えるかはジョブのログの `would delete` の行で確かめる。`allow_delete=true` は件数を問わず削除を通すので、手動実行の前に、main の内容での dry-run（止まった実行のログ）を見ておく。

### Knowledge Studio の画面での見え方

2026-12-06 にコンソールで見た結果（詳しくは [VERIFICATION.md](VERIFICATION.md) の「Knowledge Studio の画面」）。

- Context Set の一覧と詳細には `agents.md` の `title`（表示名）と `description`（説明）が出る。詳細の「エントリ」は 19 件の平らな表で、`assets/...`・`documents/...` の階層では並ばない。階層は各文書の画面のパンくずに出る。
- 各文書の名前と説明の列は `title` と `description`。kcmd が作る索引は frontmatter が無いので、名前は本文の最初の見出しで、説明は空になる。
- 文書の画面では、本文の md が見出し・表・コードを含めて描かれる。frontmatter は出ない。本文末尾の `## OKF Metadata` は見出しと YAML のコードブロックとしてそのまま見える。
- 本文の中のリンクを OKF のルートからのパス（`/documents/concepts/net-sales.md`）で書くと、画面では `https://console.cloud.google.com/documents/...` へのリンクになり、押すと「URL が見つかりません」になった。今はエントリの画面の URL で書いているので、押すと目的の文書の画面に移る（確かめたこと 11）。
- エントリリンクは、`reference` に当たる「リンクされたアセット」のチップのほかは画面に出ない。`related` のリンクは画面のどこにも見当たらなかった。
- 画面には「編集」「削除」「権限」、概要の「編集」、アスペクトの変更、「エンリッチメント タスクを作成」などのボタンがある。Git を正とする運用なので、画面では直さない（画面で直しても、次の `kcmd push` で Git の内容に上書きされるはず。試してはいない）。

### 未確認の点

- **8. リンクの件数の上限。** Data Agent Kit のドキュメントには、100件以上のエントリや200件以上のリンクで割り当てに当たることがあるとある。テーブルが増えたら、索引 ↔ 子の `related` リンクを減らすことを検討する。
- **10. `lookup_context` がリンク先をどこまで返すか。** テーブル文書を引くと関係する指標は返ったが、分析ナレッジは返らなかった。規則は分からない。

## 参考にした一次情報

- OKF v0.2 仕様: <https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/main/SPEC.md>
- OKF v0.3 仕様: <https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md>
- kcmd（Metadata as Code）: <https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/toolbox/mdcode/README.md>（ソースは commit `1f9487f` で読んだ）
- Curate context sets with Data Agent Kit: <https://docs.cloud.google.com/knowledge-catalog/docs/curate-context-sets-data-agent-kit>
- Context sets overview: <https://docs.cloud.google.com/knowledge-catalog/docs/context-sets>
- Use the Knowledge Catalog remote MCP server: <https://docs.cloud.google.com/knowledge-catalog/docs/use-remote-mcp>
- Control MCP use with IAM: <https://docs.cloud.google.com/mcp/control-mcp-use-iam>
- Using OKF with Knowledge Catalog to serve context for agents（ブログ）: <https://cloud.google.com/blog/products/data-analytics/scale-okf-bundles-across-an-organization-with-knowledge-catalog>
