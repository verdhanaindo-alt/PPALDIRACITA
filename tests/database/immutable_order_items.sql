-- Reuse the synthetic fixtures from core.sql in the disposable CI database.
DELIMITER //
CREATE PROCEDURE assert_immutable_order_items()
BEGIN
  DECLARE rejected BOOLEAN DEFAULT FALSE;
  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET rejected=TRUE;
    UPDATE order_items SET capital_snapshot=1 WHERE order_id=1 AND product_id=1;
  END;
  IF NOT rejected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Capital snapshot mutation accepted'; END IF;
  SET rejected=FALSE;
  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET rejected=TRUE;
    UPDATE order_items SET sale_snapshot=1 WHERE order_id=1 AND product_id=1;
  END;
  IF NOT rejected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sale snapshot mutation accepted'; END IF;
  SET rejected=FALSE;
  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET rejected=TRUE;
    UPDATE order_items SET quantity=2 WHERE order_id=1 AND product_id=1;
  END;
  IF NOT rejected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Quantity mutation accepted'; END IF;
  SET rejected=FALSE;
  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET rejected=TRUE;
    DELETE FROM order_items WHERE order_id=1 AND product_id=1;
  END;
  IF NOT rejected THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Historical item deletion accepted'; END IF;
  UPDATE products SET capital_price=250,sale_price=300 WHERE id=1;
  IF (SELECT COUNT(*) FROM order_items WHERE order_id=1 AND product_id=1 AND quantity=1 AND capital_snapshot=100 AND sale_snapshot=150) <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Historical item altered';
  END IF;
  UPDATE order_items SET sale_snapshot=sale_snapshot WHERE order_id=1 AND product_id=1;
END//
DELIMITER ;
CALL assert_immutable_order_items();
DROP PROCEDURE assert_immutable_order_items;
