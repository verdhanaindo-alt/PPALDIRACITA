'use strict';
const {session,allowed}=require('./auth.cjs');
const {body}=require('./auth-routes.cjs');
const {transaction}=require('./order-service.cjs');
const positiveId=n=>Number.isSafeInteger(n)&&n>0;
const price=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
const exact=(x,keys)=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
async function route(db,req,url,send){
 const path=url.pathname;
 if(path==='/api/categories'){
  if(req.method!=='GET'){send(405,{error:'method_not_allowed'});return true;}
  const [rows]=await db.execute("SELECT category,COUNT(*) AS product_count FROM products WHERE category IS NOT NULL AND category<>'' GROUP BY category ORDER BY category");
  send(200,{items:rows});return true;
 }
 const central=path==='/api/admin/catalog/products';
 const own=path==='/api/seller/catalog';
 const selection=path==='/api/seller/catalog/selection';
 const pricePath=path.match(/^\/api\/admin\/catalog\/products\/([1-9][0-9]{0,14})\/prices$/);
 if(!central&&!own&&!selection&&!pricePath)return false;
 if(req.method!==(own?'GET':pricePath?'PATCH':selection?'PUT':'POST')){send(405,{error:'method_not_allowed'});return true;}
 const u=await session(db,(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1]);
 if(!u){send(401,{error:'unauthorized'});return true;}
 if(!allowed(u,own||selection?['SELLER']:['SUPER_ADMIN','ADMIN_OPERATIONS'])){send(403,{error:'forbidden'});return true;}
 if(own){
  const [bindings]=await db.execute('SELECT seller_id FROM user_sellers WHERE user_id=?',[u.id]);
  if(bindings.length!==1){send(403,{error:'seller_binding_required'});return true;}
  const [items]=await db.execute('SELECT p.id,p.sku,p.name,p.capital_price,p.sale_price,COALESCE(sp.selected,0) AS selected FROM products p LEFT JOIN seller_products sp ON sp.product_id=p.id AND sp.seller_id=? ORDER BY p.id',[bindings[0].seller_id]);
  send(200,{items});return true;
 }
 const x=await body(req);
 if(selection){
  if(!exact(x,['productId','selected'])||!positiveId(x.productId)||typeof x.selected!=='boolean'){send(400,{error:'invalid_selection'});return true;}
  const result=await transaction(db,async c=>{
   const [bindings]=await c.execute('SELECT seller_id FROM user_sellers WHERE user_id=? FOR UPDATE',[u.id]);
   if(bindings.length!==1)return {status:403,error:'seller_binding_required'};
   const [products]=await c.execute('SELECT id FROM products WHERE id=? FOR UPDATE',[x.productId]);
   if(!products.length)return {status:404,error:'product_not_found'};
   await c.execute('INSERT INTO seller_products(seller_id,product_id,selected) VALUES(?,?,?) ON DUPLICATE KEY UPDATE selected=?',[bindings[0].seller_id,x.productId,x.selected,x.selected]);
   return {status:200};
  });
  send(result.status,result.error?{error:result.error}:{productId:x.productId,selected:x.selected});return true;
 }
 if(central){
  if(!exact(x,['sku','name','capitalPrice','salePrice'])||typeof x.sku!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(x.sku)||typeof x.name!=='string'||!x.name.trim()||x.name.length>255||!price(x.capitalPrice)||!price(x.salePrice)){send(400,{error:'invalid_product'});return true;}
  try{
   const id=await transaction(db,async c=>{
    const [r]=await c.execute('INSERT INTO products(sku,name,capital_price,sale_price) VALUES(?,?,?,?)',[x.sku,x.name.trim(),x.capitalPrice,x.salePrice]);
    await c.execute("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,'CREATE_CATALOG_PRODUCT','product',?)",[u.id,String(r.insertId)]);
    return r.insertId;
   });
   send(201,{id});return true;
  }catch(e){if(e.code==='ER_DUP_ENTRY'){send(409,{error:'sku_exists'});return true;}throw e;}
 }
 if(!exact(x,['capitalPrice','salePrice'])||!price(x.capitalPrice)||!price(x.salePrice)){send(400,{error:'invalid_price'});return true;}
 const id=Number(pricePath[1]);
 const found=await transaction(db,async c=>{
  const [rows]=await c.execute('SELECT id FROM products WHERE id=? FOR UPDATE',[id]);
  if(!rows.length)return false;
  await c.execute('UPDATE products SET capital_price=?,sale_price=? WHERE id=?',[x.capitalPrice,x.salePrice,id]);
  await c.execute("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,'UPDATE_CATALOG_PRICE','product',?)",[u.id,String(id)]);
  return true;
 });
 send(found?200:404,found?{id}:{error:'product_not_found'});return true;
}
module.exports={route};
