ALTER TABLE wallet_topups DROP FOREIGN KEY fk_topup_verifier, DROP COLUMN verified_at, DROP COLUMN verified_by, DROP COLUMN status;
