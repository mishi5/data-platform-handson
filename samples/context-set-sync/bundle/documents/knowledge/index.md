# 分析ナレッジ

* [テストアカウントを除外する](/documents/knowledge/exclude-test-accounts.md) - fct_orders はテストアカウントの注文を除外済み（2026-02-10 以降、全期間）。
* [日別の売上は mv_daily_sales から取る](/documents/knowledge/use-mv-daily-sales.md) - 日別・注文経路別の売上と注文件数は、fct_orders を集計せずに mv_daily_sales を使う。
* [明細の合計と注文の金額は一致しない](/documents/knowledge/order-items-vs-orders.md) - fct_order_items.line_amount の注文ごとの合計は、fct_orders.gross_amount と一致しないことがある。
* [セール期間の前年比は曜日をそろえる](/documents/knowledge/campaign-yoy-comparison.md) - 年末セールなどの前年比は、日付ではなく曜日をそろえた期間（364 日前）と比べる。
