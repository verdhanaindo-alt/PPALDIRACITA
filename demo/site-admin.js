"use strict";
async function renderSiteAdmin(body,api) {
  body.innerHTML='<p role="status">Memuat pengaturan…</p>';
  const q=sel=>body.querySelector(sel);
  let data;
  try { data=await api("siteRead"); }
  catch(e){body.firstChild.textContent=e.message;return;}
  if(!body.isConnected)return;
  body.innerHTML='<div class="site-admin"></div><p role="status" class="site-feedback"></p>';
  const panel=q(".site-admin");
  const report=message=>q(".site-feedback").textContent=message;
  let saving=false;
  async function save(action,payload){
    if(saving)return;
    saving=true;
    report("Menyimpan…");
    try {
      await api(action,payload);
      await siteUI.load();
      const state=await api("state");
      demoBackups.watch(state,api,"market-session");
      report("Perubahan tersimpan.");
    } catch(e){ report(e.message); }
    finally {saving=false;}
  }
  const s=data.settings;
  const field=(k,title,type="text")=>'<label>'+title+'<input type="'+type+'" name="'+k+'" value="'+esc(s[k])+'"></label>';
  const picker=(k,title,opts)=>'<label>'+title+'<select name="'+k+'">'+Object.entries(opts).map(([value,label])=>
    '<option value="'+value+'" '+(value===s[k]?"selected":"")+'>'+label+'</option>').join("")+'</select></label>';
  const image=(k,title)=>'<label>'+title+'<img alt="" '+(s[k]?'src="'+s[k]+'"':"hidden")+'><input type="file" accept="image/png,image/jpeg,image/webp" data-image="'+k+'"><button type="button" data-reset="'+k+'">Gunakan bawaan</button></label>';
  const tabs=["Identitas & Branding","Warna & Tipografi","Tata Letak & Komponen"];
  const colors={primary:"Primer",secondary:"Sekunder",background:"Latar belakang",surface:"Kartu",text:"Teks"};
  const toggles={hero:"Hero banner",categories:"Kategori unggulan",best:"Produk terlaris",promo:"Promo"};
  panel.innerHTML='<div class="workspace-tabs">'+tabs.map((title,i)=>'<button type="button" aria-pressed="'+(!i)+'">'+title+'</button>').join("")+'</div>'+
    '<form><section><h3>Identitas website</h3>'+field("name","Nama website")+field("footer","Teks footer · kosongkan untuk teks bawaan")+
    image("logo","Logo")+image("favicon","Favicon")+'<h3>Media sosial · tautan HTTPS</h3>'+
    ["Instagram","Facebook","TikTok","WhatsApp"].map(k=>field(k.toLowerCase(),k,"url")).join("")+'</section>'+
    '<section hidden><h3>Palet warna</h3>'+Object.entries(colors).map(([k,title])=>
      '<label>'+title+'<span class="site-color"><input type="color" aria-label="'+title+'" data-color="'+k+'" value="'+s[k]+'"><input name="'+k+'" pattern="#[a-fA-F0-9]{6}" required value="'+s[k]+'"></span></label>').join("")+
    '<h3>Tipografi</h3>'+picker("font","Font",Object.fromEntries(["Inter","Plus Jakarta Sans","Poppins","Roboto"].map(v=>[v,v])))+
    field("size","Ukuran dasar · 12–22 px","number")+'</section>'+
    '<section hidden><h3>Beranda</h3>'+Object.entries(toggles).map(([k,title])=>
      '<label class="site-check"><input name="'+k+'" type="checkbox" '+(s[k]?"checked":"")+'>'+title+'</label>').join("")+
    image("banner","Banner utama · JPEG, PNG, atau WebP")+
    '<div>'+picker("layout","Katalog",{grid:"Grid",list:"List"})+picker("navbar","Navigasi",{fixed:"Tetap di atas",static:"Statis"})+'</div></section>'+
    '<button>Simpan tampilan</button></form>';
  const form=q("form"), images={}, submit=form.querySelector(":scope > button");
  const buttons=[...panel.querySelectorAll(".workspace-tabs button")];
  function show(i){
    buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    panel.querySelectorAll("section").forEach((el,j)=>el.hidden=i!==j);
  }
  buttons.forEach((b,i)=>b.onclick=()=>show(i));
  form.addEventListener("invalid",e=>show([...form.querySelectorAll("section")].indexOf(e.target.closest("section"))),true);
  form.elements.size.min=12;form.elements.size.max=22;form.elements.size.required=true;
  form.elements.name.required=true;
  for(const color of form.querySelectorAll("[data-color]")){
    const text=form.elements[color.dataset.color];
    color.oninput=()=>text.value=color.value;
    text.oninput=()=>{if(text.validity.valid)color.value=text.value};
  }
  let pending=0;
  for(const input of form.querySelectorAll("[data-image]")){
    const k=input.dataset.image,preview=input.previousElementSibling,reset=input.nextElementSibling;
    reset.onclick=()=>{input.value="";images[k]="";preview.hidden=true;preview.removeAttribute("src")};
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file)return;
      pending++;input.disabled=reset.disabled=submit.disabled=true;
      try{
        if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8000000)throw Error();
        const bitmap=await createImageBitmap(file);
        const canvas=document.createElement("canvas");
        const scale=Math.min(1,({favicon:96,logo:480,banner:1600})[k]/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
        bitmap.close();
        const uri=canvas.toDataURL("image/webp",0.8);
        if(uri.length>800000)throw Error();
        preview.src=images[k]=uri;preview.hidden=false;report("");
      }catch{input.value="";report("Gunakan JPEG, PNG, atau WebP maksimal 8 MB dengan resolusi lebih kecil.");}
      finally{input.disabled=reset.disabled=false;submit.disabled=--pending>0;}
    };
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if(pending)return;
    const values={...Object.fromEntries(new FormData(form)),...images};
    values.size=Number(values.size);
    for(const k of Object.keys(toggles))values[k]=form.elements[k].checked;
    save("siteSettings",{values});
  };
}
