# bq-context-analysis

BigQuery のプロジェクト `data-platform-handson-1223` のデータを、Claude（Cowork、チャット、Claude Code）から分析するための plugin。skill を1つだけ持ち、スクリプトや `bin/` は持たない。

## 使い方

Claude に BigQuery の分析を頼むと、skill `bigquery-analysis` が次の順に進める。

1. Knowledge Catalog のコネクタの `search_entries` と `lookup_context` で、Context Set `data-platform-handson` からテーブルの説明・注意点・指標定義を読む
2. BigQuery のコネクタの `execute_sql_readonly` で dryRun し、処理バイト数を確かめる
3. 同じ SQL を `jobTimeoutMs` とラベルを付けて実行する
4. 集計した結果を、使った SQL と処理バイト数を添えて返す

## 前提

この plugin はコネクタを同梱しない。次の2つを Claude のカスタムコネクタとして各自で追加し、自分の Google アカウントでサインインしておく。手順は、このリポジトリの `samples/cowork-bq-context/README.md` にある。

- Knowledge Catalog: `https://dataplex.googleapis.com/mcp`
- BigQuery: `https://bigquery.googleapis.com/mcp`

## 送るデータ

plugin 自体はデータを送らず、何も保存しない。クエリと検索語は、上の2つのコネクタを通して Google Cloud に送られ、利用者本人の権限で実行される。
