DROP TABLE order_shipments;
ALTER TABLE orders DROP FOREIGN KEY fk_order_warehouse, DROP COLUMN warehouse_id, DROP COLUMN status;
