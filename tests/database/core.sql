-- Synthetic data, disposable CI database only.
INSERT INTO sellers(id,source) VALUES(1,'INPUT_ADMIN'),(2,'INPUT_ADMIN');
INSERT INTO products(id,sku,name,capital_price,sale_price) VALUES(1,'TEST-1','Test',100,150);
INSERT INTO products(id,sku,name,capital_price,sale_price) VALUES(2,'TEST-2','Other',100,150);
INSERT INTO seller_products(seller_id,product_id) VALUES(1,1),(2,1),(2,2);
INSERT INTO users(id,email,password_hash) VALUES(1,'test@example.invalid','NOT_A_REAL_HASH');
INSERT INTO customers(id,name) VALUES(1,'Test customer');
INSERT INTO orders(id,customer_id,seller_id,created_by) VALUES(1,1,1,1);
INSERT INTO order_items(order_id,seller_id,product_id,quantity,capital_snapshot,sale_snapshot) VALUES(1,1,1,1,100,150);
UPDATE products SET sale_price=200 WHERE id=1;
DELIMITER //
CREATE PROCEDURE assert_core()
BEGIN
  DECLARE rejected BOOLEAN DEFAULT FALSE;
  IF (SELECT sale_snapshot FROM order_items WHERE order_id=1) <> 150 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Price snapshot changed';
  END IF;
  BEGIN
    DECLARE CONTINUE HANDLER FOR 1452 SET rejected=TRUE;
    INSERT INTO order_items(order_id,seller_id,product_id,quantity,capital_snapshot,sale_snapshot) VALUES(1,2,2,1,100,200);
  END;
  IF NOT rejected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Cross seller item accepted'; END IF;
END//
DELIMITER ;
CALL assert_core();
DROP PROCEDURE assert_core;
