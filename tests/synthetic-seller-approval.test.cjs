'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {route}=require('../backend/auth-routes.cjs');
async function register(role, payload){
 const db={execute:async()=>[[{id:1,code:role}]],getConnection:async()=>{throw Error('unexpected write');}};
 const req=Readable.from([Buffer.from(JSON.stringify(payload))]);req.method='POST';req.headers={authorization:'Bearer '+'a'.repeat(64)};
 let response;await route(db,req,new URL('https://demo.invalid/api/auth/register'),(status,body)=>{response={status,body};});return response;
}
test('seller registration rejects missing synthetic approval before writes',async()=>{
 assert.deepEqual(await register('SUPER_ADMIN',{email:'seller@demo.invalid',role:'SELLER'}),{status:400,body:{error:'synthetic_kyc_approval_required'}});
});
test('seller registration rejects real email even with approval',async()=>{
 assert.equal((await register('SUPER_ADMIN',{email:'seller@example.com',role:'SELLER',syntheticKycApproved:true})).status,400);
});
test('seller cannot approve own registration',async()=>{
 assert.equal((await register('SELLER',{email:'seller@demo.invalid',role:'SELLER',syntheticKycApproved:true})).status,403);
});

test('approved synthetic registration rejects invalid seller IDs before writes',async()=>{
 for(const sellerId of [undefined,null,0,-1,1.5,'1']){
  assert.deepEqual(await register('SUPER_ADMIN',{email:'seller@demo.invalid',role:'SELLER',syntheticKycApproved:true,sellerId}),{status:400,body:{error:'invalid_seller'}});
 }
});

async function registerWithSeller(exists,approved=true){
 const calls=[];
 const c={beginTransaction:async()=>{calls.push('begin');},rollback:async()=>{calls.push('rollback');},commit:async()=>{calls.push('commit');},release:()=>{calls.push('release');},execute:async(sql,params)=>{
  calls.push({sql,params});
  if(sql==='SELECT id FROM sellers WHERE id=? FOR UPDATE')return [exists?[{id:7}]:[]];
  if(sql.startsWith('SELECT seller_id FROM synthetic_kyc_approvals'))return [approved?[{seller_id:7}]:[]];
  if(sql.startsWith('UPDATE synthetic_kyc_approvals'))return [{affectedRows:1}];
  if(sql==='SELECT id FROM roles WHERE code=?')return [[{id:2}]];
  if(sql.startsWith('INSERT INTO users('))return [{insertId:9}];
  if(sql.startsWith('INSERT INTO user_roles(')||sql.startsWith('INSERT INTO user_sellers(')||sql.startsWith('INSERT INTO audit_events('))return [{affectedRows:1}];
  throw Error('unexpected SQL');
 }};
 const db={execute:async()=>[[{id:1,code:'SUPER_ADMIN'}]],getConnection:async()=>c};
 const req=Readable.from([Buffer.from(JSON.stringify({email:'seller@demo.invalid',password:'synthetic-demo-password',role:'SELLER',syntheticKycApproved:true,sellerId:7}))]);
 req.method='POST';req.headers={authorization:'Bearer '+'a'.repeat(64)};
 let response;await route(db,req,new URL('https://demo.invalid/api/auth/register'),(status,body)=>{response={status,body};});
 return {response,calls};
}
test('seller registration rolls back before inserts when seller does not exist',async()=>{
 const {response,calls}=await registerWithSeller(false);
 assert.deepEqual(response,{status:400,body:{error:'invalid_seller'}});
 assert.deepEqual(calls,['begin',{sql:'SELECT id FROM sellers WHERE id=? FOR UPDATE',params:[7]},'rollback','release']);
});
test('seller activation consumes stored approval and records admin atomically',async()=>{
 const {response,calls}=await registerWithSeller(true);
 assert.deepEqual(response,{status:201,body:{id:9}});
 const audit=calls.find(x=>x.sql?.startsWith('INSERT INTO audit_events('));
 assert.deepEqual(audit?.params,[1,'SYNTHETIC_SELLER_ACTIVATED','seller','7']);
 const consumption=calls.find(x=>x.sql?.startsWith('UPDATE synthetic_kyc_approvals'));
 assert.deepEqual(consumption?.params,[9,7,'seller@demo.invalid']);
 assert.ok(calls.indexOf(consumption)<calls.indexOf(audit));
 assert.ok(calls.indexOf(audit)<calls.indexOf('commit'));
 assert.deepEqual(calls.slice(-2),['commit','release']);
});

test('client approval flag cannot activate seller without prior stored approval',async()=>{
 const {response,calls}=await registerWithSeller(true,false);
 assert.deepEqual(response,{status:403,body:{error:'synthetic_kyc_approval_required'}});
 assert.ok(!calls.some(x=>x.sql?.startsWith('INSERT')));
 assert.deepEqual(calls.slice(-2),['rollback','release']);
});
async function approve(role,payload,affectedRows=1,duplicate=false){
 const writes=[];
 const db={execute:async(sql,params)=>{
 if(sql.startsWith('SELECT u.id'))return [[{id:1,code:role}]];
 writes.push({sql,params});
 if(duplicate)throw Object.assign(Error('duplicate'),{code:'ER_DUP_ENTRY'});
 return [{affectedRows}];
 }};
 const req=Readable.from([Buffer.from(JSON.stringify(payload))]);
 req.method='POST';req.headers={authorization:'Bearer '+'a'.repeat(64)};
 let response;await route(db,req,new URL('https://demo.invalid/api/auth/kyc/approve'),(status,body)=>{response={status,body};});
 return {response,writes};
}
const approval={sellerId:7,email:'seller@demo.invalid',syntheticKycApproved:true};
test('only super admin may store synthetic seller approval',async()=>{
 for(const role of ['SELLER','ADMIN_OPERATIONS','FINANCE']){
 const {response,writes}=await approve(role,approval);assert.equal(response.status,403);assert.equal(writes.length,0);
 }
 const {response,writes}=await approve('SUPER_ADMIN',approval);
 assert.equal(response.status,201);
 assert.deepEqual(writes[0].params,['seller@demo.invalid',1,7]);
});
test('approval rejects real email, identity fields, missing consent, nonexistent seller and duplicate approval',async()=>{
 for(const payload of [{...approval,email:'name@example.com'},{...approval,owner:'not accepted'},{...approval,syntheticKycApproved:false}]){
 const {response,writes}=await approve('SUPER_ADMIN',payload);assert.equal(response.status,400);assert.equal(writes.length,0);
 }
 assert.equal((await approve('SUPER_ADMIN',approval,0)).response.status,400);
 assert.equal((await approve('SUPER_ADMIN',approval,1,true)).response.status,409);
});

test('synthetic seller registration rejects unexpected identity and payment fields before writes',async()=>{
 const payload={email:'seller@demo.invalid',role:'SELLER',sellerId:7,syntheticKycApproved:true,password:'synthetic-demo-password'};
 for(const field of ['identity','identityNumber','document','bankAccount','phone','address','approvedBy','active']){
  assert.deepEqual(await register('SUPER_ADMIN',{...payload,[field]:'synthetic-test'}),{status:400,body:{error:'invalid_account'}});
 }
});
test('non-seller registration cannot include seller binding or identity fields',async()=>{
 const payload={email:'operator@demo.invalid',role:'ADMIN_OPERATIONS',password:'synthetic-demo-password'};
 for(const field of ['sellerId','syntheticKycApproved','identity','bankAccount']){
  assert.deepEqual(await register('SUPER_ADMIN',{...payload,[field]:true}),{status:400,body:{error:'invalid_account'}});
 }
});
