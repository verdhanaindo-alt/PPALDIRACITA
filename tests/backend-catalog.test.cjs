const {test}=require('node:test');
const assert=require('node:assert/strict');
const {handler}=require('../backend/server.cjs');
async function call(url,db,method='GET'){
 let body;const res={setHeader(){},end(v){body=JSON.parse(v)}};
 await handler(db)({url,method},res);return [res.statusCode,body];
}
test('catalog uses bound search and excludes capital price',async()=>{
 const db={execute:async(sql,args)=>{assert.ok(!sql.includes('capital_price'));assert.deepEqual(args,["' OR 1=1","' OR 1=1"]);return [[{sku:'A'}]]}};
 assert.equal((await call('/api/catalog?q=%27%20OR%201%3D1',db))[0],200);
});
test('invalid page and writes never query database',async()=>{
 const db={execute(){throw Error('unexpected')}};
 assert.equal((await call('/api/catalog?page=-1',db))[0],400);
 assert.equal((await call('/api/catalog',db,'POST'))[0],405);
});
test('database failure does not disclose secrets',async()=>{
 assert.deepEqual(await call('/api/health',{execute(){throw Error('secret')}}),[503,{error:'service_unavailable'}]);
});
