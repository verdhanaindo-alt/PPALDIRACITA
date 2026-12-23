DROP TABLE auth_sessions;
DROP TABLE user_sellers;
ALTER TABLE products DROP COLUMN weight_grams, DROP COLUMN description, DROP COLUMN category;
ALTER TABLE sellers DROP COLUMN store_name, DROP COLUMN display_name, DROP COLUMN seller_code;
ALTER TABLE customers DROP COLUMN source, DROP COLUMN customer_code;
DROP TABLE import_batches;
