# Development database
Run Docker Compose with locally generated MYSQL_PASSWORD and MYSQL_ROOT_PASSWORD environment variables. Never commit secrets. Initialization scripts execute only on an empty volume. Existing volumes require explicit migrations; do not delete data to apply changes.

002 introduces identity, roles, customers, orders, price snapshot fields, audit, idempotency and stock movement tables. Composite foreign keys enforce a single seller and catalog membership, but selected=true and snapshot immutability still require transactional service enforcement. No financial posting is enabled. Audit and stock append-only privileges, seller ownership, state transitions, complete finance schema, and migration runner are pending. SQL has not been executed against MySQL in this session.

Rollback scripts are destructive and for disposable development only.
