# Architecture decision record — ADR-001

Use a modular monolith initially: Next.js/TypeScript UI, Node.js/TypeScript REST API, MySQL 8 InnoDB, private evidence storage and shipping API adapter. Environment isolation: development, staging and production.

Rules: Customers have no login initially. Each order is single-seller, with selected products only; price snapshots are immutable. Inventory decreases only in a seller's successful Process Order transaction with row locks, movement history and idempotency. Manual customer payments and seller top-ups are verified before crediting. Seller funds, holds, refunds, loans, withdrawals and ledger records remain separate. Financial records are append-only and correction uses reversal. Cancellation only Super Admin / Admin Operations. Inactivity notifications day 30/60, admin review day 90. No automated loan wallet deductions. Finance approval is a prerequisite to live journal posting.

This is a design record, NOT evidence of backend/database implementation.
