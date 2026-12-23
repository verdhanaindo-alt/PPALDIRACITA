"use strict";
const defaults = {
  name:"Marketplace Demo", logo:"", favicon:"", banner:"", footer:"",
  instagram:"", facebook:"", tiktok:"", whatsapp:"",
  primary:"#fb7701", secondary:"#111111", background:"#f8fafc", surface:"#ffffff", text:"#172338",
  font:"Inter", size:16, hero:true, categories:true, best:true, promo:true, layout:"grid", navbar:"fixed"
};
function requireValid(ok) {
  if (!ok) throw Error("Pengaturan tidak valid. Periksa nilai, bahasa utama, dan ukuran gambar.");
}
function validate(k,v) {
  requireValid(Object.hasOwn(defaults,k) && typeof v===typeof defaults[k]);
  if (["logo","favicon","banner"].includes(k)) {
    if (!v) return;
    requireValid(v.length<=800000 && /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(v));
    const data=Buffer.from(v.split(",")[1],"base64");
    requireValid(data.toString("ascii",0,4)==="RIFF" && data.toString("ascii",8,12)==="WEBP" && data.length>24);
  } else if (["instagram","facebook","tiktok","whatsapp"].includes(k)) {
    requireValid(!v || (v.length<=500 && /^https:\/\//i.test(v) && URL.canParse(v)));
  } else if (["primary","secondary","background","surface","text"].includes(k)) requireValid(/^#[a-f\d]{6}$/i.test(v));
  else if(k==="size") requireValid(Number.isInteger(v)&&v>=12&&v<=22);
  else if(k==="font") requireValid(["Inter","Plus Jakarta Sans","Poppins","Roboto"].includes(v));
  else if(k==="layout") requireValid(["grid","list"].includes(v));
  else if(k==="navbar") requireValid(["static","fixed"].includes(v));
  else if(k==="name") requireValid(v.trim() && v.length<=60);
  else if(k==="footer") requireValid(v.length<=400);
}
function createSite(db) {
  db.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS site_settings(id INTEGER PRIMARY KEY,setting_key TEXT UNIQUE NOT NULL,setting_value TEXT NOT NULL,"group" TEXT NOT NULL,updated_at INTEGER NOT NULL);`);
  let cache;
  function settings(values) {
    const put=db.prepare('INSERT INTO site_settings(setting_key,setting_value,"group",updated_at) VALUES(?,?,?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_at=excluded.updated_at');
    for(const [k,v] of Object.entries(values)){
      validate(k,v);
      const group=["primary","secondary","background","surface","text","font","size"].includes(k)?"theme":
        ["hero","categories","best","promo","layout","navbar","banner"].includes(k)?"layout":"general";
      put.run(k,JSON.stringify(v),group,Date.now());
    }
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    if(!db.prepare("SELECT 1 FROM site_settings").get()) settings(defaults);
    db.exec("COMMIT");
  } catch(e){db.exec("ROLLBACK");throw e;}
  function read(){
    return cache ??= {
      settings:Object.fromEntries(db.prepare("SELECT * FROM site_settings").all().map(r=>[r.setting_key,JSON.parse(r.setting_value)])),
    };
  }
  function change(x){
    requireValid(x.action==="siteSettings");
    cache=undefined;
    settings(x.values);
    return {ok:true};
  }
  function restore(data){
    cache=undefined;
    settings({...defaults,...data.settings});
  }
  return {read,publicData:read,change,restore};
}
module.exports={createSite};
