'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {route}=require('../backend/catalog-routes.cjs');
async function call(role,method,path,payload,opts={}){
 const writes=[],queries=[];
 async function execute(sql,params){
  queries.push({sql,params});
  if(sql.startsWith('SELECT u.id'))return [[{id:11,code:role}]];
  if(sql.startsWith('SELECT seller_id FROM user_sellers'))return [opts.unbound?[]:[{seller_id:72}]];
  if(sql.startsWith('SELECT id FROM products'))return [opts.missing?[]:[{id:3}]];
  if(sql.startsWith('SELECT p.id'))return [[{id:3,selected:1}]];
  if(/^(INSERT|UPDATE)/.test(sql)){writes.push({sql,params});return [{affectedRows:1,insertId:3}];}
  throw Error('unexpected SQL '+sql);
 }
 const db={execute,getConnection:async()=>({execute,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{}})};
 const req=Readable.from(payload===undefined?[]:[Buffer.from(JSON.stringify(payload))]);
 req.method=method;req.headers=opts.anonymous?{}:{authorization:'Bearer '+'a'.repeat(64)};
 let response;await route(db,req,new URL('https://demo.invalid'+path),(status,body)=>{response={status,body};});
 return {response,writes,queries};
}
const product={sku:'DEMO-01',name:'Synthetic product',capitalPrice:100,salePrice:150};
const central='/api/admin/catalog/products',prices=central+'/3/prices',selection='/api/seller/catalog/selection';
test('only catalog admin may create products or set central prices',async()=>{
 for(const role of ['SELLER','FINANCE','WAREHOUSE','CUSTOMER_SERVICE']){
  for(const [method,path,payload] of [['POST',central,product],['PATCH',prices,{capitalPrice:10,salePrice:20}]]){
   const r=await call(role,method,path,payload);assert.equal(r.response.status,403);assert.equal(r.writes.length,0);
  }
 }
 const r=await call('SUPER_ADMIN','POST',central,product);assert.equal(r.response.status,201);assert.deepEqual(r.writes[0].params,['DEMO-01','Synthetic product',100,150]);
 const p=await call('ADMIN_OPERATIONS','PATCH',prices,{capitalPrice:10,salePrice:20});assert.equal(p.response.status,200);assert.deepEqual(p.writes[0].params,[10,20,3]);assert.ok(p.writes.every(w=>!w.sql.includes('order_items')));
});
test('seller selects own catalog via authenticated binding, not supplied seller ID',async()=>{
 const r=await call('SELLER','PUT',selection,{productId:3,selected:true});assert.equal(r.response.status,200);assert.deepEqual(r.writes[0].params,[72,3,true,true]);
 const off=await call('SELLER','PUT',selection,{productId:3,selected:false});assert.equal(off.response.status,200);assert.deepEqual(off.writes[0].params,[72,3,false,false]);
 for(const extra of [{sellerId:999},{salePrice:1},{capitalPrice:1}]){
  const invalid=await call('SELLER','PUT',selection,{productId:3,selected:true,...extra});assert.equal(invalid.response.status,400);assert.equal(invalid.writes.length,0);
 }
});
test('catalog access rejects anonymous, unbound sellers and nonexistent products',async()=>{
 for(const [opts,status] of [[{anonymous:true},401],[{unbound:true},403],[{missing:true},404]]){
  const r=await call('SELLER','PUT',selection,{productId:3,selected:true},opts);assert.equal(r.response.status,status);assert.equal(r.writes.length,0);
 }
 const r=await call('SELLER','GET','/api/seller/catalog');assert.equal(r.response.status,200);assert.deepEqual(r.queries.find(q=>q.sql.startsWith('SELECT p.id')).params,[72]);
 const denied=await call('ADMIN_OPERATIONS','PUT',selection,{productId:3,selected:true});assert.equal(denied.response.status,403);
});
test('invalid prices and malformed catalog payloads never reach writes',async()=>{
 for(const capitalPrice of [-1,1.1,'1',null,1e13]){
  const r=await call('SUPER_ADMIN','POST',central,{...product,capitalPrice});assert.equal(r.response.status,400);assert.equal(r.writes.length,0);
 }
});
