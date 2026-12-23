const test=require("node:test");
const assert=require("node:assert/strict");
const {simulation}=require("../backend/simulation.cjs");
const {randomBytes}=require("node:crypto");
function session(t,key,name="admin",existing){
  const db=existing || simulation(":memory:",Date.now,key);
  if(!existing)t.after(()=>db.close());
  const {token}=db.transact({action:"login",name,password:"demo1234"});
  return (action="siteRead",params={})=>db.transact({action,...params},token);
}
test("site admin access and rollback of invalid settings",t=>{
  const seller=session(t,undefined,"seller");
  for(const action of ["siteRead","siteSettings","siteTranslations","siteDeleteLanguage","siteDeleteKey","siteLanguage"])
    assert.throws(()=>seller(action),/diizinkan/);
  const admin=session(t);
  const original=admin();
  for(const values of [{name:"New",primary:"#xyz"},{instagram:"javascript:alert(1)"},{logo:"data:image/svg+xml;base64,AAAA"},{size:45}]){
    assert.throws(()=>admin("siteSettings",{values}));
    assert.deepEqual(admin(),original);
  }
});
test("appearance survives backup without exposing language data",t=>{
  const key=randomBytes(32).toString("hex");
  const admin=session(t,key);
  assert.deepEqual(Object.keys(admin()),["settings"]);
  admin("siteSettings",{values:{name:"Toko Uji",hero:false}});
  const db=simulation(":memory:",Date.now,key);
  t.after(()=>db.close());
  session(t,key,"admin",db)("restore",{archive:admin("backup").archive});
  assert.deepEqual(session(t,key,"admin",db)(),admin());
});
test("language operations are retired even for admin",t=>{
  const admin=session(t);
  for(const action of ["siteLanguage","siteDeleteLanguage","siteTranslations","siteDeleteKey"])
    assert.throws(()=>admin(action,{rows:[],key:"nav.home",code:"en"}));
});
