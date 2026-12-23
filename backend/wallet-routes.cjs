'use strict';
const {session,allowed}=require('./auth.cjs');
async function route(db,req,url,send){
 if(url.pathname!=='/api/seller/wallet')return false;
 if(req.method!=='GET'){send(405,{error:'method_not_allowed'});return true;}
 const u=await session(db,(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1]);
 if(!u){send(401,{error:'unauthorized'});return true;}
 if(!allowed(u,['SELLER'])){send(403,{error:'forbidden'});return true;}
 const [rows]=await db.execute('SELECT w.seller_id, (SELECT COALESCE(SUM(amount_delta),0) FROM wallet_entries WHERE seller_id=w.seller_id) AS balance, (SELECT COALESCE(SUM(amount),0) FROM seller_holds WHERE seller_id=w.seller_id) AS held FROM seller_wallets w JOIN user_sellers us ON us.seller_id=w.seller_id WHERE us.user_id=?',[u.id]);
 if(!rows.length){send(404,{error:'wallet_not_found'});return true;}
 send(200,rows[0]);return true;
}
module.exports={route};
