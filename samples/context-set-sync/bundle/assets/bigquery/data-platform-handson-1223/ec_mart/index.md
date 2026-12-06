# データセット: data-platform-handson-1223.ec_mart

* [dim_customers](/assets/bigquery/data-platform-handson-1223/ec_mart/dim_customers.md) - 顧客マスタ。1行が1顧客。退会した顧客とテストアカウントも含む。
* [fct_order_items](/assets/bigquery/data-platform-handson-1223/ec_mart/fct_order_items.md) - 注文明細ファクト。1行が注文内の1商品。fct_orders に存在する注文の明細だけを持つ。
* [fct_orders](/assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md) - 注文ファクト。1行が1注文。テストアカウントの注文は除外済み。キャンセルされた注文も含む。
* [mv_daily_sales](/assets/bigquery/data-platform-handson-1223/ec_mart/mv_daily_sales.md) - 日別・注文経路別の売上集計（マテリアライズドビュー）。キャンセルされた注文を除く。
