# dim_customers の変更履歴

## 2026-05-20 退会の列（is_withdrawn / withdrawn_at）を追加した

- 影響する期間: 2026-05-20 より前に退会した顧客。is_withdrawn は正しいが、withdrawn_at は NULL（旧システムに退会日時が無かった）
- 数値の変化: なし（列の追加のみ）
- 理由: アクティブ顧客数から退会者を除くため

> つまずき: 退会者を除くときは withdrawn_at IS NULL ではなく is_withdrawn = false を使う。withdrawn_at だけで判定すると、2026-05-20 より前の退会者が残る。
