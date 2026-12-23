'use strict';
const {transaction}=require('./order-service.cjs');
async function receipt(db,actor,id){return transaction(db,async c=>{const [rows]=await c.execute('SELECT status FROM orders WHERE id=? FOR UPDATE',[id]);if(rows[0]?.status!=='DELIVERED')throw Error('receipt_conflict');await c.execute("UPDATE orders SET status='RECEIPT_VERIFICATION' WHERE id=?",[id]);await c.execute("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,'RECEIPT_VERIFICATION','order',?)",[actor,String(id)]);return {status:'RECEIPT_VERIFICATION'};});}
module.exports={receipt};