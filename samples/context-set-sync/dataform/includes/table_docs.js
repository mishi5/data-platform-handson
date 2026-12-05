// テーブルと列の説明（ダミー）。
//
// Dataform の includes に置いた JS は、ファイル名（table_docs）のグローバル変数として
// 各 sqlx の config から参照できる。マテリアライズドビューでは Dataform の description が
// BigQuery に反映されないため、説明はテーブルの種類によらずこのファイルで一元管理している。
//
// Context Set への変換（scripts/build-bundle.mjs）もこのファイルを正として読む。

module.exports = {
  dim_customers: {
    description:
      "顧客マスタ。1行が1顧客。退会した顧客とテストアカウントも含む。",
    columns: {
      customer_id: "顧客ID。会員登録時に採番される。",
      registered_at: "会員登録日時（UTC）。",
      prefecture: "登録住所の都道府県。未入力の場合は NULL。",
      member_rank: "会員ランク（regular / silver / gold）。毎月1日に前月までの購入額で更新される。",
      is_withdrawn: "退会済みなら true。",
      withdrawn_at:
        "退会日時（UTC）。2026-05-20 より前に退会した顧客は旧システムから移行したため NULL。",
      is_test_account: "社内の動作確認用アカウントなら true。",
    },
  },
  fct_orders: {
    description:
      "注文ファクト。1行が1注文。テストアカウントの注文は除外済み。キャンセルされた注文も含む。",
    columns: {
      order_id: "注文ID。",
      customer_id: "注文した顧客の ID。dim_customers.customer_id と結合する。",
      order_date: "注文日（JST）。パーティション列。",
      ordered_at: "注文日時（UTC）。",
      order_status: "注文の状態（placed / shipped / cancelled / returned）。",
      sales_channel: "注文経路（web / app）。app は 2025-10-01 以降の注文にだけ入る。",
      gross_amount: "税込の受注金額。送料とクーポン値引きを含まない。",
      net_sales_amount:
        "税抜の売上金額。order_date が 2026-04-01 以降の注文は返品額を差し引いている。",
      shipping_fee: "送料（税込）。",
      coupon_discount_amount: "クーポンによる値引き額（税込）。",
    },
  },
  fct_order_items: {
    description:
      "注文明細ファクト。1行が注文内の1商品。fct_orders に存在する注文の明細だけを持つ。",
    columns: {
      order_id: "注文ID。fct_orders.order_id と結合する。",
      line_no: "注文内の明細番号（1始まり）。",
      product_id: "商品ID。",
      category: "商品カテゴリ（注文時点の分類）。",
      quantity: "数量。",
      unit_price: "税込の販売単価。",
      line_amount: "明細金額（quantity × unit_price）。送料とクーポン値引きを含まない。",
    },
  },
  mv_daily_sales: {
    description:
      "日別・注文経路別の売上集計（マテリアライズドビュー）。キャンセルされた注文を除く。",
    columns: {
      sales_date: "売上日（JST）。fct_orders.order_date と同じ。",
      sales_channel: "注文経路（web / app）。",
      orders: "注文件数。",
      gross_amount: "税込の受注金額の合計。",
      net_sales_amount: "税抜の売上金額の合計。",
    },
  },
};
