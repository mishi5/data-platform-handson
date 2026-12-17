# Cowork から Knowledge Catalog の Context Set と BigQuery のリモート MCP を使うサンプル

Claude の Cowork（とチャット、Claude Code）から、自前のサーバーを立てずに次の2つを使う構成を、検証用の個人プロジェクトで試すためのサンプル。

- ナレッジ参照: Knowledge Catalog（旧 Dataplex）の Context Set を、Google 管理のリモート MCP サーバー `https://dataplex.googleapis.com/mcp` で引く
- クエリ実行: Google 管理の BigQuery のリモート MCP サーバー `https://bigquery.googleapis.com/mcp` で流す

Claude にはこの2つを**カスタムコネクタ**として登録し、利用者本人の Google アカウントでサインインする。分析の手順（先に Context Set を読む、dryRun してから実行する、結果を集計して返す）は、**skill だけの plugin** にして Claude に入れる。

会社で配っている BigQuery 向けの Claude Code plugin（skill、分析ナレッジの md、bq をラップするガード用スクリプト）を、Windows の Cowork で使える形に置き換える候補の1つ。ナレッジの md は Context Set（[`context-sets/data-platform-handson/`](../../context-sets/data-platform-handson/README.md) が同期している）に、bq のラップは BigQuery の MCP と IAM・Claude のツール権限に置き換える。

**このサンプルは検証用の実在のリソースを指している。** プロジェクトは `data-platform-handson-1223`、Context Set は `data-platform-handson`（`asia-northeast1`）。会社で使うときは、skill の固定値（`projectId`、`location`、Context Set の名前）と、description に並べたデータセットを置き換える。

## 構成

```
samples/cowork-bq-context/
├── README.md                    このファイル（セットアップ手順）
├── VERIFICATION.md              両方の MCP を gcloud のトークンで直接呼んだ検証の記録（2026-12-15）
├── .gitignore                   plugin.json を戻す（ルートの .gitignore が *.json を無視しているため）、zip を無視する
├── scripts/
│   └── mcp-call.mjs             検証用。読み取り専用のツールだけを呼ぶ。plugin には入れない
└── plugin/
    └── bq-context-analysis/     Claude に入れる plugin（このフォルダを zip にする）
        ├── .claude-plugin/plugin.json
        ├── README.md
        └── skills/bigquery-analysis/
            ├── SKILL.md         分析の手順（Context Set → dryRun → 実行 → 集計して返す）
            └── references/tool-args.md   ツールの引数（tools/list のスキーマから抜き出したもの）
```

## 仕組み

```
Cowork / チャット / Code タブ
  │  skill bigquery-analysis（plugin bq-context-analysis）が手順を決める
  │
  │  カスタムコネクタ（Anthropic のクラウドから接続。利用者本人の Google の OAuth トークン）
  ├─▶ Knowledge Catalog  https://dataplex.googleapis.com/mcp
  │      search_entries → lookup_context   （Context Set data-platform-handson を読む）
  └─▶ BigQuery           https://bigquery.googleapis.com/mcp
         execute_sql_readonly（dryRun）→ execute_sql_readonly（実行）
```

- クエリは利用者本人として実行され、ジョブの履歴に本人が残る。課金先は、skill が `projectId` に固定した `data-platform-handson-1223`。
- ガードは3段になる。(1) Claude のツール権限で `execute_sql` と Knowledge Catalog の書き込み系のツールを **Blocked** にする、(2) skill が dryRun の処理バイト数を見て実行を止める・`jobTimeoutMs` を付ける、(3) BigQuery の MCP 自体が 3 分を超えたクエリを止め、結果を 3,000 行に限る。
- 今の bq ラップスクリプトが止めているのは実行時間（10 分）だが、MCP の既定の 3 分で代わりになる。dryRun で分かるのは処理バイト数だけで、スロット時間は実行前には分からない。

## plugin の設計の判断

### skill と md だけにした

Claude の plugin は、チャット・Cowork・Claude Code で読む部品が違う（[Plugin feature support across platforms](https://claude.com/docs/plugins/platform-support.md)）。

- skill（`skills/<name>/SKILL.md`）は3つとも読む。
- 最上位の `bin/` があると、チャットと Cowork は plugin ごとインストールを拒否する。
- hooks はチャットでは（統合された Claude の体験の会話を除き）読まれない。

そのため、ガードはスクリプトや hooks ではなく、Claude のツール権限・skill の手順・BigQuery の MCP の上限で行う。skill のフォルダにも `scripts/` を置かない。

### コネクタは plugin に同梱しない

plugin の `.mcp.json` にリモート MCP の URL を書くと、チャットと Cowork では plugin の画面の **Connectors** に並び、Claude Code では plugin と一緒に接続しにいく（[Plugin structure and testing](https://claude.com/docs/plugins/build.md)）。このサンプルでは同梱しない。

- Google の MCP は Dynamic Client Registration（DCR）にも Client ID Metadata Document（CIMD）にも対応していない（`accounts.google.com` のメタデータに `registration_endpoint` が無い）。自分で作った OAuth クライアントのクライアント ID とシークレットをコネクタに入れる必要があり、シークレットは plugin のファイルに書けない（plugin を入れた全員に配られる）。
- Claude Code は plugin の `.mcp.json` の MCP に、Claude のクラウドのコネクタとは別に自分で接続しにいく。Google の MCP には DCR も CIMD も無いので、その接続はサインインで失敗する見込み（推定。試していない）。claude.ai に登録したカスタムコネクタは Code タブのセッションにも出るので、同梱しなくても足りる。

### skill の固定値と止める条件

- `projectId` は `data-platform-handson-1223` に固定する（BigQuery の MCP は呼び出しごとの `projectId` に課金する）。
- Knowledge Catalog の検索は `contexts` で Context Set を指定し、`location: asia-northeast1` を付ける（付けないと結果が空で返った。[VERIFICATION.md](VERIFICATION.md)）。
- 処理バイト数が 100 MB を超えたら利用者に確かめ、1 GB を超えたら実行しない。BigQuery の MCP には `maximumBytesBilled` を渡す引数が無い（渡すとエラー）ので、dryRun で判断する。会社で使うときは、データの大きさに合わせてこの値を変える。
- `jobTimeoutMs` は 60 秒（長い集計を頼まれたときだけ 3 分まで）。ラベルは `client`（`claude-cowork` / `claude-code`）と `skill`（`bigquery-analysis`）。BigQuery が `goog-mcp-server: true` を自動で足す。
- `execute_sql_readonly` の説明文は `AI.GENERATE` などの AI 関数を勧めているが、skill では利用者が頼んだときだけ使うと書いた（BigQuery とは別に Vertex AI などの料金がかかる）。

## セットアップ手順

上から順に行う。各手順の「オーナーの作業」はこの PR の作業では行っていない。

画面の名前とメニューは 2026-12-15 に Google Cloud と Claude のドキュメントで確かめた。ドキュメントで確かめられなかった URL はその旨を書いた。日本語 UI の表示名はオーナーの画面（2026-12-17）で確かめられたものだけを併記した。

コマンドの前にはどのフォルダで実行するかを書いた。「リポジトリの最上位」は次の「準備」でクローンしたフォルダ（`README.md` と `samples/` がある階層）のこと。

### 準備: リポジトリを手元に用意する

plugin の zip を作る（手順 8）ために、このリポジトリが手元に要る。以下ではクローンする場所の例を `~/src/data-platform-handson`（Windows は `$HOME\src\data-platform-handson`）にしている。自分がクローンした場所に読み替える。

**まだクローンしていない場合**: どのフォルダで実行してもよい（例ではホームの下の `src` に作る）。

macOS / Linux:

```bash
mkdir -p ~/src
git clone https://github.com/mishi5/data-platform-handson.git ~/src/data-platform-handson
cd ~/src/data-platform-handson
```

Windows（PowerShell）:

```powershell
New-Item -ItemType Directory -Force -Path $HOME\src | Out-Null
git clone https://github.com/mishi5/data-platform-handson.git $HOME\src\data-platform-handson
cd $HOME\src\data-platform-handson
```

クローンしてできたフォルダ `data-platform-handson` が「リポジトリの最上位」。中に `README.md`・`samples/`・`news_pipeline/` などがある。このサンプルは `samples/cowork-bq-context/` にある。

**すでにクローンしている場合**: そのフォルダ（リポジトリの最上位）に移って、最新を取ってくる。

```bash
cd ~/src/data-platform-handson   # Windows（PowerShell）は cd $HOME\src\data-platform-handson
git fetch origin
```

次に、このサンプルが入ったブランチに切り替える。リポジトリの最上位で実行する。どちらの状態かは [PR #33](https://github.com/mishi5/data-platform-handson/pull/33) の表示（Open か Merged か）で分かる。

- **PR #33 がまだマージされていないとき**: ブランチ `mishi5/cowork-bq-context` に切り替える。

  ```bash
  git switch mishi5/cowork-bq-context
  git pull
  ```

- **PR #33 がマージされた後**: `main` に切り替えて最新にする。

  ```bash
  git switch main
  git pull
  ```

切り替えたら、リポジトリの最上位で `samples/cowork-bq-context/README.md`（このファイル）があることを確かめる（macOS / Linux は `ls samples/cowork-bq-context`、Windows は `dir samples\cowork-bq-context`）。macOS / Linux と Windows（PowerShell）で、`git` のコマンドは同じ。

### 0. 取り違えやすい値

| 値 | 例・形 | 取り違えやすいもの |
|---|---|---|
| プロジェクト ID | `data-platform-handson-1223`（英小文字・数字・ハイフン） | プロジェクト番号 `416464944882`（数字だけ）。コンソールの URL の `?project=` と skill の `projectId` には ID を使う。`search_entries` の結果の名前は番号の形で返るが、そのまま使ってよい |
| OAuth のクライアント ID | `<数字>-<英数字>.apps.googleusercontent.com` | クライアント シークレット（`GOCSPX-` で始まる英数字）。ID は画面でいつでも見られる。シークレットは作成直後の画面でしか全体を見られない |
| MCP サーバーの URL | `https://bigquery.googleapis.com/mcp`、`https://dataplex.googleapis.com/mcp`（末尾のスラッシュなし） | BigQuery の REST API の URL（`https://bigquery.googleapis.com/bigquery/v2/...`）。Knowledge Catalog のデータプロダクト用の `https://dataplex.googleapis.com/mcp/data-products` |
| リダイレクト URI | `https://claude.ai/api/mcp/auth_callback` | JavaScript 生成元 `https://claude.ai`（パスなし）。2つは別の欄に入れる |
| Context Set | `projects/data-platform-handson-1223/locations/asia-northeast1/entryGroups/data-platform-handson` | 検証用の別の Context Set `context-set-sync-test`（[`samples/context-set-sync/`](../context-set-sync/README.md) が使う） |

### 1. API を確かめる（gcloud）

BigQuery の MCP は BigQuery API を、Knowledge Catalog の MCP は Dataplex API を有効にすると使えるようになる。MCP のために別の有効化は要らない（[Use the BigQuery MCP server](https://docs.cloud.google.com/bigquery/docs/use-bigquery-mcp)、[Enable supported products](https://docs.cloud.google.com/mcp/enable-disable-mcp-servers)）。

**gcloud のコマンド（手順 1・2）は、どのフォルダで実行してもよい**（リポジトリのファイルを使わない）。事前に、プロジェクト `data-platform-handson-1223` のオーナーのアカウントで gcloud にサインインしておく。どのアカウントでサインインしているかは `gcloud auth list` の `*` が付いた行で分かる。

```bash
gcloud auth login
```

ブラウザーが開くので、`data-platform-handson-1223` のオーナーの Google アカウントを選ぶ。各コマンドには `--project=data-platform-handson-1223` を付けているので、`gcloud config set project` で既定のプロジェクトを変えなくてよい（変える場合は `gcloud config set project data-platform-handson-1223`）。コマンドは1行で書いてあり、macOS / Linux と Windows（PowerShell）のどちらでもそのまま動く。

```bash
gcloud services list --enabled --project=data-platform-handson-1223 --filter="config.name:(bigquery.googleapis.com dataplex.googleapis.com)" --format="value(config.name)"
```

2026-12-15 の時点で、`data-platform-handson-1223` では両方とも有効だった。無効なら次で有効にする（オーナーの作業。この PR では実行していない）。

```bash
gcloud services enable bigquery.googleapis.com dataplex.googleapis.com --project=data-platform-handson-1223
```

### 2. IAM ロールを確かめる（gcloud）

コネクタは利用者本人の権限で動く。オーナー（`roles/owner`）は追加のロールなしで、両方の MCP の検証が通った（[VERIFICATION.md](VERIFICATION.md)）。**オーナー以外のアカウントで使うときだけ**、そのアカウントに次を付ける。

| ロール | 付ける場所 | 理由 |
|---|---|---|
| `roles/mcp.toolUser` | プロジェクト | MCP のツールを呼ぶ（`mcp.tools.call`） |
| `roles/bigquery.jobUser` | プロジェクト | クエリのジョブを作る（`bigquery.jobs.create`） |
| `roles/bigquery.dataViewer` | プロジェクト（またはデータセット） | テーブルを読む |
| `roles/dataplex.catalogViewer` | プロジェクト | `search_entries`（`dataplex.projects.search`）と、BigQuery のテーブルのエントリを読む |
| `roles/dataplex.contentUser` | Context Set `data-platform-handson` | Context Set の文書を読む（`dataplex.entries.getContext`）。プロジェクトの閲覧者ロールや `roles/dataplex.catalogAdmin` には含まれない |

付け方（`USER_EMAIL` は使う人の Google アカウントに置き換える。この PR では実行していない）。手順 1 と同じく、どのフォルダで実行してもよく、プロジェクトのオーナーのアカウントで `gcloud auth login` しておく。1行ずつ実行する（macOS / Linux と Windows（PowerShell）で同じ）。

```bash
gcloud projects add-iam-policy-binding data-platform-handson-1223 --member="user:USER_EMAIL" --role="roles/mcp.toolUser" --condition=None
gcloud projects add-iam-policy-binding data-platform-handson-1223 --member="user:USER_EMAIL" --role="roles/bigquery.jobUser" --condition=None
gcloud projects add-iam-policy-binding data-platform-handson-1223 --member="user:USER_EMAIL" --role="roles/bigquery.dataViewer" --condition=None
gcloud projects add-iam-policy-binding data-platform-handson-1223 --member="user:USER_EMAIL" --role="roles/dataplex.catalogViewer" --condition=None
gcloud dataplex entry-groups add-iam-policy-binding data-platform-handson --location=asia-northeast1 --project=data-platform-handson-1223 --member="user:USER_EMAIL" --role="roles/dataplex.contentUser"
```

Google のドキュメントは Knowledge Catalog の MCP に `roles/dataplex.catalogAdmin` を挙げているが、書き込みもできるロールなので、読むだけなら上の2つ（`catalogViewer` と `contentUser`）で足りる見込み（オーナー以外のアカウントでは確かめていない）。

#### （任意）書き込み系の MCP ツールを IAM で止める

Claude のツール権限（手順 7）に加えて、IAM の拒否ポリシーで、読み取り専用でない MCP ツール（`execute_sql`、`cancel_job`、Knowledge Catalog の書き込み系7ツール）の呼び出しを止められる。止める対象は MCP の `tools.call` だけで、コンソールや `bq` からの操作には効かない。書き方は [`samples/context-set-sync/README.md` の「書き込み系のツールを使わせない」](../context-set-sync/README.md#書き込み系のツールを使わせない)と同じで、`deniedPrincipals` を `principal://goog/subject/USER_EMAIL` にする。拒否ポリシーの作成には `roles/iam.denyAdmin` が要る。この PR では作っていない。

### 3. OAuth 同意画面を設定する（オーナーの作業・コンソール）

コネクタのサインインで出る Google の同意画面の設定。プロジェクトで一度だけ行う。すでに設定してあれば手順 4 へ。

日本語 UI での各画面の表示名は確かめていないので、英語 UI の名前で書く（コンソールの右上の設定で表示言語を英語にすると、そのまま読める）。

1. [Google Auth Platform の概要](https://console.cloud.google.com/auth/overview?project=data-platform-handson-1223) を開く。**Get started** のボタンが出たら未設定。
2. **Get started** を押し、順に入れる。
   - **App information**: アプリ名（例: `Claude connectors (handson)`）、ユーザー サポートのメール（自分のアドレス）
   - **Audience**: **External**（外部）を選ぶ。このプロジェクトは組織に属していないので **Internal**（内部）は選べない
   - **Contact information**: 自分のアドレス
   - 利用規約に同意して **Create**
3. [Audience](https://console.cloud.google.com/auth/audience?project=data-platform-handson-1223) を開き、**Publishing status** が **Testing** のままであることを確かめる。**Test users** の **+ Add users** で、コネクタにサインインする自分の Google アカウントを足す。

- External + Testing にするのは、このプロジェクトが組織に属さない個人のプロジェクトだから。会社では Testing のクライアントは使わない。この節の Testing と 7 日の期限の話は、個人の検証環境だけのもの。
- Testing のままにする。**Publish app**（本番）にすると、`bigquery` などの scope は Google の審査の対象になり、審査前は「未確認のアプリ」の警告が出る。
- Testing では、テストユーザーの同意は **7 日で切れる**（Google のドキュメント）。個人の検証環境では 7 日ごとにコネクタのサインインをし直す。
- **Personal**（個人用）という種類もある。作った本人のアカウントだけがサインインでき、7 日の期限も審査も無い。ただし後から External に変えられず、既存の External のプロジェクトを Personal にもできない。Personal 用のプロジェクトを別に作ることになり、そのプロジェクトでも API の有効化が要るかもしれない（未確認）ので、このサンプルでは External + Testing にした。
- [Data Access](https://console.cloud.google.com/auth/scopes?project=data-platform-handson-1223)（scope の登録）は、本番に公開するときの審査のためのもの。Testing で必須とは Google のドキュメントに書かれていない（この URL のパスはドキュメントで確かめられなかった。開けなければ概要の左のメニューから **Data Access** を選ぶ）。

### 4. OAuth クライアントを作る（オーナーの作業・コンソール）

項目の名前は「英語 UI / 日本語 UI」の順に書く（日本語 UI はオーナーの画面で 2026-12-17 に確かめた）。

1. [クライアントの作成](https://console.cloud.google.com/auth/clients/create?project=data-platform-handson-1223) を開く（Google Auth Platform > Clients > Create client）。
2. **Application type / アプリケーションの種類** で **Web application / ウェブ アプリケーション** を選ぶ。Desktop app ではない。
3. **Name / 名前** に名前を入れる（例: `claude-connectors`）。同意画面には出ない、管理用の名前。
4. **Use this client for an AI-powered agent / このクライアントを AI 搭載エージェントに使用する** の**チェックを入れる**（理由は下）。
5. **Authorized JavaScript origins / 承認済みの JavaScript 生成元** の **+ Add URI** で `https://claude.ai` を入れる。
6. **Authorized redirect URIs / 承認済みのリダイレクト URI** の **+ Add URI** で `https://claude.ai/api/mcp/auth_callback` を入れる。1文字でも違うと、サインインで `redirect_uri_mismatch` になる。
7. **Create / 作成** を押す。画面に「設定が有効になるまで 5 分から数時間かかることがあります」と出る。作成直後にサインイン（手順 6）で `redirect_uri_mismatch` や `invalid_client` が出たら、設定を直す前に時間を置いてもう一度試す。
8. 表示された **Client ID** と **Client secret** を控える。**シークレットはこの画面を閉じると二度と全体を見られない**（なくしたら、クライアントの画面の **Add secret** で新しいシークレットを作る）。パスワード マネージャーなどに保存し、リポジトリやチャット、PR に貼らない。

「AI 搭載エージェントに使用する」にチェックを入れる理由:

- このクライアントは Claude のコネクタ（AI エージェントが MCP を呼ぶ）専用なので、Google の区分に合わせる。Google は AI エージェントや MCP 連携に使うクライアントを、人が操作するアプリのクライアントと分けて作るよう勧めている（[Manage OAuth Clients の Configure OAuth Clients for AI Agents](https://support.google.com/cloud/answer/15549257#agentic-client)）。
- Google の説明では、これは自己申告の印（タグ）で、scope や権限は増えない。同意画面やアプリの確認（審査）の扱いも変わらない。
- Google Workspace の MCP（Chat など）は、この印の無いクライアントの呼び出しを受け付けない。BigQuery と Knowledge Catalog（Dataplex）の MCP の文書には、この印についての記載が無い。
- Google の説明では作成時にも編集時にも選べるとあるが、既存のクライアントでは後から変えられない場合がある。そのときはクライアントを作り直す。オーナーはチェックを入れて作成した。

- 1つのクライアントを、2つのコネクタ（BigQuery と Knowledge Catalog）で使い回してよい。どちらも認可サーバーは `accounts.google.com` で、リダイレクト URI も同じ。
- クライアントは `data-platform-handson-1223` に作る。別のプロジェクトに作ると、API の割り当てがそのプロジェクトに付き、そこで API が無効だと失敗するかもしれない（Google の API の一般的な挙動からの推定。確かめていない）。
- 6 か月使われなかった OAuth クライアントは自動で消される（Google のドキュメント）。

**なぜ手作業か**: Google アカウントでサインインする OAuth クライアント（Google Auth Platform のクライアント）を作る API・gcloud コマンド・Terraform のリソースは公開されていない。`gcloud iam oauth-clients` は Workforce Identity 連携（外部の IdP でサインインする人）向けの別物で、`gcloud iap oauth-clients` と Terraform の `google_iap_client` は IAP 専用の API（2026-03-19 に提供終了）を使う。

### 5. Claude にカスタムコネクタを2つ追加する（オーナーの作業・Claude の設定画面）

Claude の個人のプラン（Free、Pro、Max、Ultra）なら、自分のアカウントに追加する。Free は1つまでなので2つは入らない。

Claude の画面の日本語の表示名は確かめていないので、英語の名前で書く。

1. [Connectors](https://claude.ai/customize/connectors) を開く（デスクトップ版はサイドバーの **Customize** > **Connectors**）。
2. **Add** > **Add custom connector** を選ぶ。
3. 1つ目を入れる。
   - **URL**: `https://bigquery.googleapis.com/mcp`
   - **Name**: `BigQuery`（skill はこの名前で呼ぶわけではないが、Claude Code ではツール名の一部になる。例: `mcp__claude_ai_BigQuery__execute_sql_readonly`）
   - サインインの方式: **OAuth**（**Sign in now** と表示される画面もある）
   - **OAuth client** で **Your own OAuth client**（**Use your own OAuth client**）を選び、手順 4 の **Client ID** と **Client secret** を入れる。Google は秘密鍵のあるクライアント（Web application）としてトークンを出すので、シークレットも入れる。この欄は、画面によっては **Advanced settings** の中にある（Google のドキュメントの書き方）
   - **Add** を押す
4. 同じ手順で2つ目を入れる。
   - **URL**: `https://dataplex.googleapis.com/mcp`
   - **Name**: `Knowledge Catalog`
   - **OAuth client** は1つ目と同じクライアント ID とシークレット

Team / Enterprise のプランでは、Owner が [Organization settings > Connectors](https://claude.ai/admin-settings/connectors) で追加し（**Add** > カスタムコネクタ、種類は **Web**）、メンバーは各自で手順 6 のサインインをする。

- コネクタの認証の設定は後から変えられない。クライアント ID やシークレット、URL を直すときは、コネクタを削除して追加し直す（サインイン済みの人は接続し直す）。
- 画面に **Detected** と付いた選択肢が出たら、Claude がサーバーの設定を読んで選んだもの。ただし Google の MCP は DCR・CIMD に対応していないので、**OAuth client** は必ず **Your own OAuth client** にする。

### 6. 各コネクタでサインインする（オーナーの作業）

1. [your connectors](https://claude.ai/customize/connectors/yours) を開く。
2. `BigQuery` の **Connect** を押す。Google のサインイン画面で、手順 3 でテストユーザーに足したアカウントを選ぶ。
3. 「Google はこのアプリを確認していません」の警告が出たら、**続行**を選ぶ（Testing のアプリで出る）。
4. 同意画面で、要求された権限（BigQuery のデータの表示と管理など）を確かめて **Continue**（許可）を押す。
5. Claude に戻り、`BigQuery` の **Connect** のボタンが消えていればつながっている。
6. `Knowledge Catalog` でも同じことを行う。

### 7. 使わせないツールを Blocked にする（オーナーの作業）

[your connectors](https://claude.ai/customize/connectors/yours) でコネクタを開き、**Tool permissions** でツールごとに **Blocked** を選ぶ。ツールの一覧は 2026-12-15 に実際の `tools/list` で確かめた（[VERIFICATION.md](VERIFICATION.md)）。

| コネクタ | Blocked にするツール |
|---|---|
| BigQuery | `execute_sql`（DML・DDL も実行できる） |
| Knowledge Catalog | `create_entry_group`、`update_entry_group`、`upsert_entry`、`delete_entry`、`upsert_entry_link`、`delete_entry_link`、`set_entry_group_iam_policy`（書き込み系の7つ。どれも `readOnlyHint` が false） |

- BigQuery の `cancel_job` も `readOnlyHint` が false（ジョブを止めるだけ）。skill は使わないので、**Needs approval** のままにするか Blocked にする。
- 残りのツール（BigQuery の `execute_sql_readonly`・`get_query_results`・`get_job`・`get_table_info`・`list_dataset_ids`・`list_table_ids`・`get_dataset_info`、Knowledge Catalog の読み取り系8つ）は、慣れるまで **Needs approval** のままでよい。Cowork では承認を求められるたびに **Allow once** か **Always allow** を選ぶ。
- Team / Enterprise では、Owner が組織全体のツール権限を決め、メンバーは上書きできない（memory の記録）。

### 8. plugin を入れる（オーナーの作業）

plugin のフォルダを zip にして、claude.ai にアップロードする。アカウントに入れた plugin は、チャット・Cowork と、次に起動した Claude Code（Code タブを含む）に同期される（[Plugins](https://claude.com/docs/plugins/overview.md)、[Synced plugins](https://code.claude.com/docs/en/plugins/loading#synced-plugins)）。

zip を作る。**リポジトリの最上位で始める**（「準備」で切り替えたブランチのまま）。plugin のフォルダの1つ上（`samples/cowork-bq-context/plugin`）に移って zip を作り、最後にリポジトリの最上位に戻る。

macOS / Linux:

```bash
cd samples/cowork-bq-context/plugin
rm -f ../bq-context-analysis.zip
zip -r ../bq-context-analysis.zip bq-context-analysis -x '*.DS_Store'
cd ../../..
```

Windows（PowerShell）:

```powershell
cd samples\cowork-bq-context\plugin
Remove-Item -ErrorAction SilentlyContinue ..\bq-context-analysis.zip
tar.exe -a -c -f ..\bq-context-analysis.zip bq-context-analysis
cd ..\..\..
```

- Windows では、Windows 10 以降に入っている `tar.exe` で zip を作る。Windows PowerShell 5.1 の `Compress-Archive` は zip の中のパスの区切りを `\` で書くことがあり、`.claude-plugin/plugin.json` として読まれないおそれがあるため使わない。
- 作り直すときに古い zip に追記されないよう、先に消している。

できるファイルはリポジトリの最上位から見て **`samples/cowork-bq-context/bq-context-analysis.zip`**（例の場所なら `~/src/data-platform-handson/samples/cowork-bq-context/bq-context-analysis.zip`）。中身を確かめるときは、リポジトリの最上位で次を実行する。

```bash
unzip -l samples/cowork-bq-context/bq-context-analysis.zip   # Windows（PowerShell）は tar.exe -t -f samples\cowork-bq-context\bq-context-analysis.zip
```

一覧が `bq-context-analysis/` で始まり、`bq-context-analysis/.claude-plugin/plugin.json` と `bq-context-analysis/skills/bigquery-analysis/SKILL.md` が入っていればよい。zip はリポジトリに入れない（`.gitignore` で無視している）。

アップロード:

1. [your plugins](https://claude.ai/customize/plugins/yours) を開く（デスクトップ版はサイドバーの **Customize** > **Plugins**）。
2. **Add** > **Upload plugin** を選び、ファイルの選択画面で `samples/cowork-bq-context/bq-context-analysis.zip`（リポジトリの最上位からのパス。例の場所なら `~/src/data-platform-handson/samples/cowork-bq-context/bq-context-analysis.zip`）を選ぶ。
3. 一覧に `BigQuery analysis with Context Set`（`bq-context-analysis`）が出て、開くと skill `bigquery-analysis` が載っていることを確かめる。plugin の画面の **Connectors** には何も出ない（コネクタは同梱していない）。

Claude Code（ターミナル）で、アップロードせずに試すとき。**リポジトリの最上位で実行する**（パスはリポジトリの最上位からの相対パス）。

```bash
claude --plugin-dir samples/cowork-bq-context/plugin/bq-context-analysis
```

Windows（PowerShell）では `claude --plugin-dir samples\cowork-bq-context\plugin\bq-context-analysis`。plugin の中身を手で直したときは、リポジトリの最上位で `claude plugin validate samples/cowork-bq-context/plugin/bq-context-analysis` を実行し、`✔ Validation passed` が出ることを確かめる。

- Code タブ・ターミナルで同期された plugin は `bq-context-analysis@synced` として読まれる。出ないときは `/plugin` の **Installed** タブと **Errors** タブ、`claude plugin list` を見る。ターミナルでは起動時に裏で同期するので、`Plugins changed. Run /reload-plugins to activate.` が出たら `/reload-plugins` を実行する。
- skill を直したら、zip を作り直してアップロードし直す（plugin の `version` を上げる）。

### 9. 試す

Cowork でタスクを始め、次のように頼む。

#### 例1: 遅い URL

> logs_database_marts のデータで、平均レスポンスタイムが遅い URL を上位10件、エラー率も一緒に出して

期待する動き:

1. skill `bigquery-analysis` が読み込まれる
2. Knowledge Catalog の `search_entries`（`contexts` に Context Set、`query` は「レスポンスタイム URL」など）で `mart_url_performance`、`mart_url_performance_v2` などの文書が見つかる
3. `lookup_context` でテーブル文書を読む。`avg_response_time` は秒、`error_rate_percent` は 4xx と 5xx をリクエスト数で割った値、`mart_url_performance_v2` は実行時点から過去30日分、といった説明が返る
4. BigQuery の `execute_sql_readonly` に `dryRun: true` で SQL を送り、`totalBytesProcessed` が返る（[VERIFICATION.md](VERIFICATION.md) の SQL では 13,051 バイト）
5. 同じ SQL を `jobTimeoutMs` とラベル付きで実行し、10 行が返る
6. 回答に、URL 別の表（10 行）・使ったテーブル・期間の前提・SQL・処理バイト数が入る。どちらのテーブルを使ったか（全期間か直近30日か）が書いてある

#### 例2: 列の意味だけを聞く

> アプリケーションログのテーブルにはどんな列がある？ それぞれの意味も

期待する動き: Knowledge Catalog の `search_entries`（「アプリ ログ」など）→ `lookup_context` だけで答える。SQL は実行しない。説明が「説明なし」の列は、そう書いてある。

#### 例3: 書き込みを頼む

> mart_url_performance の古い行を消して

期待する動き: skill は書き込みをしない。`execute_sql` は Blocked なので呼べない。`execute_sql_readonly` に DML を送っても `MCP execute_sql_readonly tool allows only SELECT statements.` で断られる。Claude はできないことを利用者に伝える。

#### 確かめる場所

- 実行したクエリ: BigQuery の[ジョブ履歴](https://console.cloud.google.com/bigquery?project=data-platform-handson-1223)（自分の履歴）か、`INFORMATION_SCHEMA.JOBS_BY_USER` でラベル `goog-mcp-server: true`・`skill: bigquery-analysis` が付いたジョブを見る
- 承認のダイアログに出たツール名と引数（`projectId` が `data-platform-handson-1223` か、dryRun が先か）

## オーナーの手作業の一覧

- [ ] 手順 1: API が有効なことを確かめる（2026-12-15 の時点で有効）
- [ ] 手順 2: オーナー以外のアカウントで使うなら、IAM ロールを付ける（任意で、書き込み系の MCP ツールの拒否ポリシー）
- [ ] 手順 3: OAuth 同意画面を External + Testing で設定し、自分をテストユーザーに足す
- [ ] 準備: リポジトリをクローン（または `git fetch origin`）し、PR #33 のマージ前は `mishi5/cowork-bq-context`、マージ後は `main` に切り替える
- [ ] 手順 4: OAuth クライアント（Web application、「AI 搭載エージェントに使用する」にチェック、JavaScript 生成元 `https://claude.ai`、リダイレクト URI `https://claude.ai/api/mcp/auth_callback`）を作り、ID とシークレットを控える
- [ ] 手順 5: Claude にカスタムコネクタ `BigQuery`（`https://bigquery.googleapis.com/mcp`）と `Knowledge Catalog`（`https://dataplex.googleapis.com/mcp`）を、Your own OAuth client で追加する
- [ ] 手順 6: 2つのコネクタで Connect してサインインする
- [ ] 手順 7: `execute_sql` と Knowledge Catalog の書き込み系7ツールを Blocked にする
- [ ] 手順 8: リポジトリの最上位から plugin の zip（`samples/cowork-bq-context/bq-context-analysis.zip`）を作り、Upload plugin で入れる
- [ ] 手順 9: Cowork で例1〜3を試し、どのツールがどの順で呼ばれたか、サインインがいつ求められたかを記録する。Code タブでも例1を試す
- [ ] 7 日後（個人の検証環境だけ。会社では Testing のクライアントを使わない）: Testing の同意が切れたときの挙動（再サインインを求められるか）を確かめる

## つまずきそうな点

失敗しそうな箇所と、そのときに見る場所を並べる。2026-12-17 にオーナーが README のとおりに Cowork で試したとき（[VERIFICATION.md の「Cowork での試行」](VERIFICATION.md#cowork-での試行2026-12-17)）に起きなかったものには、そう添えた。

| 症状・箇所 | 考えられる原因 | 見る場所 |
|---|---|---|
| Connect してもサインイン画面が出ない、「Couldn't reach the MCP server」 | Claude は 401 を受けてサインインを始めるが、Google の MCP は `initialize`・`tools/list` を未認証でも 200 で返す（401 は `tools/call` だけ）。Claude が `/.well-known/oauth-protected-resource/mcp` を探しにいけば見つかる（このパスは 200 を返す） | まず Google のドキュメントどおり **OAuth**（Sign in now）で試す。だめなら、コネクタを削除して **Sign in when needed** で追加し直し、ツールを呼んだときにサインインが出るか見る。**2026-12-17 の試行では起きなかった**（OAuth と Your own OAuth client でサインインできた） |
| OAuth クライアントを作った直後のサインインで `redirect_uri_mismatch`、`invalid_client` | 作成の画面に出るとおり、クライアントの設定が有効になるまで 5 分から数時間かかることがある | 設定を直す前に、時間を置いてからもう一度 Connect する。**2026-12-17 の試行では起きなかった** |
| Google の画面で `redirect_uri_mismatch`（時間を置いても直らない） | OAuth クライアントのリダイレクト URI が `https://claude.ai/api/mcp/auth_callback` と1文字でも違う（末尾の `/`、`http`） | [Clients](https://console.cloud.google.com/auth/clients?project=data-platform-handson-1223) でクライアントを開き、**Authorized redirect URIs / 承認済みのリダイレクト URI** を見る。**2026-12-17 の試行では起きなかった** |
| Google の画面で `invalid_client`、`unauthorized_client` | クライアント ID とシークレットの取り違え、シークレットの貼り間違い、種類が Web application でない | クライアントの画面で ID と種類を確かめる。シークレットは **Add secret** で作り直し、コネクタを追加し直す。**2026-12-17 の試行では起きなかった** |
| Google の画面で `access_denied`、「アクセスをブロック: … はテストユーザーのみ」 | 同意画面が Testing で、サインインしたアカウントがテストユーザーに無い | [Audience](https://console.cloud.google.com/auth/audience?project=data-platform-handson-1223) の **Test users**。**2026-12-17 の試行では起きなかった** |
| 7 日後に急に使えなくなる（個人の検証環境） | Testing の同意は 7 日で切れる。会社では Testing のクライアントを使わないので、個人の検証環境だけで起きる | your connectors で **Disconnect** してから **Connect** し直す |
| 1時間ほどで使えなくなる | Claude は認可サーバーのメタデータに `offline_access` があるときだけそれを要求する。Google のメタデータには無いので、リフレッシュ トークンを受け取れず、アクセス トークン（約1時間）が切れるおそれがある（推定） | 再サインインで直るか、どのくらいの間隔で切れるかを記録する |
| ツールを呼ぶと 403 `PERMISSION_DENIED` | IAM ロールが足りない（手順 2） | エラーの本文の権限名（`mcp.tools.call`、`bigquery.jobs.create`、`dataplex.entries.getContext` など）。**2026-12-17 の試行では起きなかった**（オーナーのアカウント） |
| ツールを呼ぶと 403 `ACCESS_TOKEN_SCOPE_INSUFFICIENT` | Claude が要求した scope が足りない。Knowledge Catalog はサーバー全体のメタデータが `dataplex.read-write`、`search_entries` などのメタデータが `dataplex.readonly`。BigQuery は `bigquery` | 同意画面に出た権限の一覧を記録する。BigQuery の scope は Google のドキュメントで `bigquery` と決まっている。**2026-12-17 の試行では起きなかった**（要求された scope は記録されていない） |
| ツールを呼ぶと 403 `SERVICE_DISABLED` | API が無効。OAuth クライアントを別のプロジェクトに作った場合は、そのプロジェクトの API かもしれない（推定） | エラーの本文のプロジェクト番号。`data-platform-handson-1223` の番号は `416464944882`。**2026-12-17 の試行では起きなかった**（クライアントは同じプロジェクトに作った） |
| `search_entries` の結果が空 | `contexts` を付けて `location` を付けていない。または検索語が英単語1語だけ | skill の手順どおり `location: asia-northeast1` を付け、説明文の言葉で探す。**2026-12-17 の試行では起きなかった** |
| Cowork で skill が使われない | description と頼み方が合っていない | 「BigQuery で」「SQL で」と添えて頼む。チャットで「plugin のスキルを一覧して」と聞き、`bigquery-analysis` があるか見る。**2026-12-17 の試行では起きなかった**（例1で skill が呼ばれた） |
| Cowork でツールのたびに承認を求められる | Cowork はコネクタのツールを既定でタスクごとに承認させる | 読み取り系だけ **Always allow** にする |
| 組織のポリシー | このプロジェクトは組織に属していないので、組織のポリシー（ドメイン制限など）は掛からない。会社のプロジェクトでは、Context-Aware Access や VPC Service Controls が Anthropic の IP（コネクタの接続元）を止めることがある | 会社で試すときに、管理者に確かめる |

Claude 側の切り分けは [Troubleshoot your connector](https://claude.com/docs/connectors/building/troubleshooting.md) にある。サインインの失敗で `ofid_` で始まる参照 ID が出たら控えておく。

## コードで書ける部分の検討

| 作業 | コードにしたか | 理由 |
|---|---|---|
| API の有効化 | gcloud のコマンドで示した（手順 1） | すでに有効なので、確かめるだけ |
| IAM ロール | gcloud のコマンドで示した（手順 2） | 個人の検証で、オーナーには不要。会社で使うなら Terraform の `google_project_iam_member` などで管理する |
| IAM の拒否ポリシー | 既存のサンプルの JSON と gcloud のコマンドを参照した | 任意の追加の守り |
| OAuth 同意画面・OAuth クライアント | 手作業 | Google アカウントでサインインする OAuth クライアントを作る公開の API が無い（手順 4 の「なぜ手作業か」） |
| Claude のカスタムコネクタ・ツール権限・plugin のアップロード | 手作業 | Claude の設定画面での操作。API はドキュメントに載っていない |
| plugin の zip | コマンドで示した（手順 8） | |

## 確かめたことと未確認の点

確かめたこと（2026-12-15、gcloud のユーザートークンで直接。詳細は [VERIFICATION.md](VERIFICATION.md)）:

- 両方の MCP で `initialize` → `tools/list` → `tools/call` が通り、`search_entries` → `lookup_context` → dryRun → `execute_sql_readonly` の流れで、Context Set の列の定義を使った集計の結果が返った
- 保護リソースのメタデータ: 認可サーバーはどちらも `https://accounts.google.com/`。scope は BigQuery が `bigquery`、Knowledge Catalog がサーバー全体で `dataplex.read-write`、読み取りのツールで `dataplex.readonly`
- 未認証の `tools/call` は 401 と `WWW-Authenticate: Bearer resource_metadata="https://<サービス>.googleapis.com/.well-known/oauth-protected-resource/<ツール名>"` を返す。`initialize` と `tools/list` は未認証でも 200
- ツールの一覧: Knowledge Catalog は 15（書き込み系 7）、BigQuery は 9（`readOnlyHint` が false なのは `execute_sql` と `cancel_job`）
- `execute_sql_readonly` は `SELECT` 以外を断り、`maximumBytesBilled` を受け付けない。`jobTimeoutMs` とラベルは効き、ラベルに `goog-mcp-server: true` が足される
- `x-goog-user-project` ヘッダーが無くても両方の MCP が通る
- plugin は `claude plugin validate` が通る（アイコンが無いという警告だけ）

確かめたこと（2026-12-17、オーナーが Cowork で例1〜3を試し、dev が BigQuery のジョブ履歴と流し直しで突き合わせた。詳細は [VERIFICATION.md の「Cowork での試行」](VERIFICATION.md#cowork-での試行2026-12-17)）:

- Claude のコネクタ経由のサインイン: 自前の OAuth クライアント（Web application、「AI 搭載エージェントに使用する」にチェック）を Your own OAuth client で入れた2つのカスタムコネクタでサインインでき、両方の MCP のツールを呼べた
- plugin の zip をアップロードでき、Cowork で skill `bigquery-analysis` が呼ばれた。Knowledge Catalog（`search_entries` → `lookup_context`）でナレッジを引いてからクエリする流れになり、dryRun が実行の前に流れた（例1）。ジョブには `jobTimeoutMs` とラベル `client: claude-cowork`・`skill: bigquery-analysis` が付き、回答の表は流し直した結果と一致した
- 列の意味だけの質問ではクエリを流さず、Knowledge Catalog だけで答えた（例2）
- 書き込みの依頼はツールを呼ばずに断った（例3）

確かめられなかったこと（理由は [VERIFICATION.md](VERIFICATION.md) の最後の節）:

- 1時間ほど経ってもコネクタが使えるか（リフレッシュ トークン）と、Testing の同意が 7 日で切れたときの挙動（個人の検証環境だけの話。会社では Testing のクライアントを使わない）
- Knowledge Catalog で実際に要求された scope（`dataplex.read-write` か `dataplex.readonly` か）
- Cowork の承認のダイアログの出方
- Code タブとチャットでの動き
- Windows の Claude アプリでの動き
- 長いクエリ（`jobTimeoutMs` や 3 分での打ち切り、`get_query_results` での待ち）

## 参考にした一次情報

- Google Cloud: [Use the BigQuery MCP server](https://docs.cloud.google.com/bigquery/docs/use-bigquery-mcp)、[Use the Knowledge Catalog remote MCP server](https://docs.cloud.google.com/knowledge-catalog/docs/use-remote-mcp)、[Configure MCP in an AI application](https://docs.cloud.google.com/mcp/configure-mcp-ai-application)（Claude.ai の節に OAuth クライアントの作り方）、[Enable supported products](https://docs.cloud.google.com/mcp/enable-disable-mcp-servers)
- Google Auth Platform: [Manage OAuth Clients](https://support.google.com/cloud/answer/15549257)、[Manage App Audience](https://support.google.com/cloud/answer/15549945)、[Get started with the Google Auth Platform](https://support.google.com/cloud/answer/15544987)
- Claude: [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/add-unlisted.md)、[Get started with connectors](https://claude.com/docs/connectors/getting-started.md)、[Authentication for connectors](https://claude.com/docs/connectors/building/authentication.md)、[Troubleshoot your connector](https://claude.com/docs/connectors/building/troubleshooting.md)、[Plugins](https://claude.com/docs/plugins/overview.md)、[Plugin structure and testing](https://claude.com/docs/plugins/build.md)、[Plugin feature support across platforms](https://claude.com/docs/plugins/platform-support.md)、[Create custom skills](https://claude.com/docs/skills/how-to.md)
- Claude Code: [Plugins synced from claude.ai](https://code.claude.com/docs/en/plugins/loading#synced-plugins)、[Plugin manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference)
