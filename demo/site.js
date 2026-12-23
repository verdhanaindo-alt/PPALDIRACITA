"use strict";
const siteUI = (() => {
  const paths = {"Pengaturan Tampilan":"/admin/appearance"};
  const route = () => Object.keys(paths).find(k=>paths[k]===location.pathname);
  const root = document.documentElement;
  let config, best=[];
  function label(el,value){
    if(!el)return;
    const node=[...el.childNodes].find(n=>n.nodeType===3 && n.textContent.trim());
    if(node && node.textContent.trim()!==value)node.textContent=" "+value+" ";
  }
  function theme(s){
    for(const k of ["primary","secondary","background","surface","text"])root.style.setProperty("--"+k+"-color",s[k]);
    for(const k of ["primary","secondary"]){
      const [r,g,b]=s[k].slice(1).match(/../g).map(v=>parseInt(v,16));
      root.style.setProperty("--on-"+k,0.299*r+0.587*g+0.114*b>145?"#111":"#fff");
    }
    root.style.setProperty("--site-font",'"'+s.font+'",system-ui,sans-serif');
    root.style.setProperty("--site-size",s.size+"px");
    root.style.setProperty("--site-banner",s.banner?'url("'+s.banner+'")':"none");
    for(const k of ["hero","promo","categories","best","layout","navbar"])root.setAttribute("data-site-"+k,s[k]);
    root.classList.toggle("custom-banner",!!s.banner);
    root.classList.toggle("custom-theme",s.primary!=="#fb7701"||s.secondary!=="#111111"||s.background!=="#f8fafc"||s.surface!=="#ffffff"||s.text!=="#172338"||s.font!=="Inter"||s.size!==16);
    document.querySelector('link[rel=icon]').href=s.favicon||"/assets/logo-temu.svg";
    let font=document.querySelector("#site-font");
    if(!font){
      font=document.createElement("link");
      font.id="site-font";font.rel="stylesheet";document.head.append(font);
    }
    font.href="https://fonts.googleapis.com/css2?family="+s.font.replaceAll(" ","+")+":wght@400;500;600;700;800&display=swap";
    document.title=s.name+" · "+"Shop Like a Billionaire";
    const footer=document.querySelector("footer");
    footer.textContent="DEMO — BUKAN PLATFORM RESMI TEMU · "+(s.footer||"Shop Like a Billionaire");
    for(const name of ["Instagram","Facebook","TikTok","WhatsApp"]){
      const url=s[name.toLowerCase()];
      if(!url)continue;
      const link=document.createElement("a");
      link.href=url;link.rel="noopener noreferrer";link.target="_blank";link.textContent=name;
      footer.append(link);
    }
  }
  function draw(){
    if(!config)return;
    const s=config.settings;
    const q=sel=>document.querySelector(sel);
    for(const logo of document.querySelectorAll(".brand-demo-logo,.workspace-logo"))logo.src=s.logo||"/assets/logo-temu.svg";
    label(q(".ui-logo b"),s.name);
    if(s.name!=="Marketplace Demo")label(q(".sc-logo div"),s.name);
    else label(q(".sc-logo div"),"MPTEMU");
    const catalog=q("#home-catalog");
    if(catalog && best.length && s.best){
      let section=q(".site-best");
      if(!section){
        section=document.createElement("section");section.className="site-best";catalog.before(section);
      }
      section.innerHTML='<h2>'+"Produk terlaris"+'</h2><div>'+best.map(sku=>{
        const p=products.find(v=>v.sku===sku);
        return p?'<button type="button" data-detail="'+esc(sku)+'">'+photo(p)+'<b>'+esc(p.name)+'</b><strong>'+money(p.price)+'</strong></button>':"";
      }).join("")+'</div>';
    }
  }
  function apply(){
    theme(config.settings);
    draw();
  }
  async function load(){
    const res=await fetch("/api/site",{cache:"no-store"});
    if(!res.ok)throw Error("Pengaturan belum tersedia.");
    config=await res.json();
    apply();
  }
  function navigate(page){
    const path=paths[page]||"/";
    if((route()||paths[page]) && location.pathname!==path)history.pushState(null,"",path);
  }
  window.addEventListener("popstate",()=>{if(document.querySelector(".central"))market.open(route()||"Dashboard")});
  new MutationObserver(()=>queueMicrotask(draw)).observe(document.getElementById("app"),{childList:true});
  load().catch(()=>{});
  return {load,route,navigate,paths,products(skus){best=skus||[];draw()}};
})();
