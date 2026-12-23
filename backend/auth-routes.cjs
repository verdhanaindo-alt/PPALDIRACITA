'use strict';
const {login,session,allowed,hashPassword}=require('./auth.cjs');
const {createHash}=require('node:crypto');
async function body(req){let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>16384)throw Error('invalid_body');chunks.push(c);}try{const x=JSON.parse(Buffer.concat(chunks).toString());if(!x||typeof x!=='object'||Array.isArray(x))throw Error('invalid_body');return x;}catch{throw Error('invalid_body');}}
async function route(db,req,url,send){
 if(!url.pathname.startsWith('/api/auth/'))return false;
 const token=(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(req.method==='POST'&&url.pathname==='/api/auth/login'){
 const x=await body(req);const t=await login(db,x.email,x.password);send(t?200:401,t?{token:t}:{error:'invalid_credentials'});return true;}
 const user=await session(db,token);
 if(!user){send(401,{error:'unauthorized'});return true;}
 if(req.method==='GET'&&url.pathname==='/api/auth/me'){send(200,user);return true;}
 if(req.method==='POST'&&url.pathname==='/api/auth/logout'){await db.execute('DELETE FROM auth_sessions WHERE token_hash=?',[createHash('sha256').update(token).digest('hex')]);send(200,{ok:true});return true;}
 if(req.method==='POST'&&url.pathname==='/api/auth/kyc/approve'){
 if(!allowed(user,['SUPER_ADMIN'])){send(403,{error:'forbidden'});return true;}
 const x=await body(req);
 if(Object.keys(x).some(k=>!['sellerId','email','syntheticKycApproved'].includes(k))||x.syntheticKycApproved!==true||typeof x.email!=='string'||x.email.length>254||!/^[^\s@]+@[a-z0-9.-]+\.invalid$/i.test(x.email)||!Number.isSafeInteger(x.sellerId)||x.sellerId<1){send(400,{error:'invalid_synthetic_approval'});return true;}
 try{
 const [r]=await db.execute('INSERT INTO synthetic_kyc_approvals(seller_id,email,approved_by) SELECT id,?,? FROM sellers WHERE id=?',[x.email.toLowerCase(),user.id,x.sellerId]);
 if(r.affectedRows!==1){send(400,{error:'invalid_seller'});return true;}
 }catch(e){if(e.code==='ER_DUP_ENTRY'){send(409,{error:'approval_exists'});return true;}throw e;}
 send(201,{approved:true});return true;
 }
 if(req.method==='POST'&&url.pathname==='/api/auth/register'){
 if(!allowed(user,['SUPER_ADMIN'])){send(403,{error:'forbidden'});return true;}
 const x=await body(req);if(typeof x.email!=='string'||x.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email)||!['ADMIN_OPERATIONS','FINANCE','SELLER','CUSTOMER_SERVICE','WAREHOUSE','ACCOUNTANT'].includes(x.role)){send(400,{error:'invalid_account'});return true;}
 // Demo registration accepts only account fields, never identity documents or payment details.
 if(Object.keys(x).some(k=>!(x.role==='SELLER'?['email','password','role','sellerId','syntheticKycApproved']:['email','password','role']).includes(k))){send(400,{error:'invalid_account'});return true;}
 // Seller activation requires explicit synthetic KYC approval by the authenticated super admin.
 if(x.role==='SELLER' && (x.syntheticKycApproved!==true || !/@[a-z0-9.-]+\.invalid$/i.test(x.email))){send(400,{error:'synthetic_kyc_approval_required'});return true;}
 if(x.role==='SELLER' && (!Number.isSafeInteger(x.sellerId)||x.sellerId<1)){send(400,{error:'invalid_seller'});return true;}
 const hash=hashPassword(x.password);const c=await db.getConnection();try{await c.beginTransaction();if(x.role==='SELLER'){const [sellers]=await c.execute('SELECT id FROM sellers WHERE id=? FOR UPDATE',[x.sellerId]);if(!sellers.length){await c.rollback();send(400,{error:'invalid_seller'});return true;}}if(x.role==='SELLER'){const [approvals]=await c.execute('SELECT seller_id FROM synthetic_kyc_approvals WHERE seller_id=? AND email=? AND consumed_by IS NULL FOR UPDATE',[x.sellerId,x.email.toLowerCase()]);if(!approvals.length){await c.rollback();send(403,{error:'synthetic_kyc_approval_required'});return true;}}const [roles]=await c.execute('SELECT id FROM roles WHERE code=?',[x.role]);if(!roles.length)throw Error('role_missing');const [u]=await c.execute('INSERT INTO users(email,password_hash) VALUES(?,?)',[x.email,hash]);await c.execute('INSERT INTO user_roles(user_id,role_id) VALUES(?,?)',[u.insertId,roles[0].id]);if(x.role==='SELLER'){await c.execute('INSERT INTO user_sellers(user_id,seller_id) VALUES(?,?)',[u.insertId,x.sellerId]);const [consumed]=await c.execute('UPDATE synthetic_kyc_approvals SET consumed_by=?,consumed_at=UTC_TIMESTAMP() WHERE seller_id=? AND email=? AND consumed_by IS NULL',[u.insertId,x.sellerId,x.email.toLowerCase()]);if(consumed.affectedRows!==1)throw Error('approval_consumption_failed');await c.execute('INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[user.id,'SYNTHETIC_SELLER_ACTIVATED','seller',String(x.sellerId)]);}await c.commit();send(201,{id:u.insertId});}catch(e){await c.rollback();throw e;}finally{c.release();}return true;}
 send(404,{error:'not_found'});return true;
}
module.exports={route,body};
