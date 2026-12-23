INSERT INTO seller_wallets(seller_id) VALUES(1);
INSERT INTO wallet_entries(id,seller_id,amount_delta,reference_key,actor_id) VALUES(1,1,100,'test-credit',1);
DELIMITER //
CREATE PROCEDURE assert_finance()
BEGIN
 DECLARE blocked BOOLEAN DEFAULT FALSE;
 BEGIN
  DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET blocked=TRUE;
  UPDATE wallet_entries SET amount_delta=200 WHERE id=1;
 END;
 IF NOT blocked THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet update accepted'; END IF;
 SET blocked=FALSE;
 BEGIN
  DECLARE CONTINUE HANDLER FOR SQLSTATE '45000' SET blocked=TRUE;
  DELETE FROM wallet_entries WHERE id=1;
 END;
 IF NOT blocked THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet delete accepted'; END IF;
END//
DELIMITER ;
CALL assert_finance();
DROP PROCEDURE assert_finance;
