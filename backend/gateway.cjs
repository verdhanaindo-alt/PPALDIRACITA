'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'../demo');
const types={'.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
function gateway(api,{mode='mysql'}={}){
return async(req,res)=>{
const url=new URL(req.url,'http://localhost');
if(url.pathname.startsWith('/api/')){
if(mode==='mysql')return api(req,res);
res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
if(req.method==='GET'&&url.pathname==='/api/health'){res.end(JSON.stringify({mode:'demo',database:'not_configured',financialWrites:false}));return;}
res.statusCode=503;res.end(JSON.stringify({error:'database_not_configured',mode:'demo'}));return;
}
if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;res.end();return;}
let name;try{name=decodeURIComponent(['/','/admin/appearance'].includes(url.pathname)?'/index.html':url.pathname);}catch{res.statusCode=400;res.end();return;}
const file=path.resolve(root,'.'+name),type=types[path.extname(file)];
if(!file.startsWith(root+path.sep)||!type){res.statusCode=404;res.end();return;}
try{const data=await fs.readFile(file);res.setHeader('Content-Type',type);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-cache');res.end(req.method==='HEAD'?undefined:data);}catch{res.statusCode=404;res.end();}
};
}
module.exports={gateway};
