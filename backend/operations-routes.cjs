'use strict';
const {session,allowed}=require('./auth.cjs');
async function route(db,req,url,send){
const paths={
'/api/operations/orders':{roles:['SUPER_ADMIN','ADMIN_OPERATIONS','FINANCE','WAREHOUSE','ACCOUNTANT'],sql:'SELECT o.id,o.status,o.seller_id,o.created_at,s.tracking_number FROM orders o LEFT JOIN order_shipments s ON s.order_id=o.id ORDER BY o.id DESC LIMIT 100'},
'/api/operations/inventory':{roles:['SUPER_ADMIN','ADMIN_OPERATIONS','WAREHOUSE'],sql:'SELECT i.warehouse_id,p.sku,p.name,i.quantity FROM inventory i JOIN products p ON p.id=i.product_id ORDER BY p.id LIMIT 100'},
'/api/operations/audit':{roles:['SUPER_ADMIN','ACCOUNTANT'],sql:'SELECT actor_id,action,entity_type,entity_id,created_at FROM audit_events ORDER BY id DESC LIMIT 100'},
'/api/operations/sellers':{roles:['SUPER_ADMIN','ADMIN_OPERATIONS'],sql:'SELECT id,seller_code,display_name,store_name,source FROM sellers ORDER BY id DESC LIMIT 100'},
'/api/operations/customers':{roles:['SUPER_ADMIN','ADMIN_OPERATIONS'],sql:'SELECT id,customer_code,name,source FROM customers ORDER BY id DESC LIMIT 100'},
'/api/seller/orders':{roles:['SELLER'],sql:'SELECT o.id,o.status,o.created_at,s.tracking_number FROM orders o JOIN user_sellers us ON us.seller_id=o.seller_id LEFT JOIN order_shipments s ON s.order_id=o.id WHERE us.user_id=? ORDER BY o.id DESC LIMIT 100',own:true}
};
if(!Object.hasOwn(paths,url.pathname))return false;
if(req.method!=='GET'){send(405,{error:'method_not_allowed'});return true;}
const token=(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
if(!token){send(401,{error:'unauthorized'});return true;}
const u=await session(db,token),p=paths[url.pathname];
if(!u){send(401,{error:'unauthorized'});return true;}
if(!allowed(u,p.roles)){send(403,{error:'forbidden'});return true;}
const [items]=await db.execute(p.sql,p.own?[u.id]:[]);send(200,{items});return true;
}
module.exports={route};
