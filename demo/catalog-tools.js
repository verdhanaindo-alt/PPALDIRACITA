'use strict';
function selectCatalog(rows,{query='',category='Semua',min=0,max=Infinity,sort='newest',favorites=null}={}){return rows.filter(p=>(p.name+' '+p.sku+' '+p.category).toLowerCase().includes(query.toLowerCase())&&(category==='Semua'||p.category===category)&&p.price>=min&&p.price<=max&&(!favorites||favorites.has(p.sku))).sort((a,b)=>sort==='low'?a.price-b.price:sort==='high'?b.price-a.price:0);}
function galleryUrls(p){return Array.from(new Set([p.image,...(Array.isArray(p.images)?p.images:[])].filter(x=>typeof x==='string'&&x.startsWith('https://'))));}
if(typeof module!=='undefined')module.exports={selectCatalog,galleryUrls};
