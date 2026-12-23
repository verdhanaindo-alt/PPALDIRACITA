-- Keep historical order lines immutable. Corrections belong in a separate order or reversal.
DELIMITER //
CREATE TRIGGER order_items_immutable_update BEFORE UPDATE ON order_items
FOR EACH ROW
BEGIN
  IF NOT (NEW.id <=> OLD.id AND NEW.order_id <=> OLD.order_id
    AND NEW.seller_id <=> OLD.seller_id AND NEW.product_id <=> OLD.product_id
    AND NEW.quantity <=> OLD.quantity AND NEW.capital_snapshot <=> OLD.capital_snapshot
    AND NEW.sale_snapshot <=> OLD.sale_snapshot) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Immutable order item';
  END IF;
END//
CREATE TRIGGER order_items_immutable_delete BEFORE DELETE ON order_items
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Immutable order item';
END//
DELIMITER ;
