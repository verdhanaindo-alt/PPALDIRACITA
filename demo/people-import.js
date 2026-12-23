"use strict";
function peopleImport(body, kind, api, open) {
  const seller = kind === "Seller";
  const fields = seller ? ["name","city","province"] :
    ["name","phone","email","recipient","address","village","district","city","province","postal","notes"];
  const headers = seller ? ["Nama toko","Kota","Provinsi"] :
    ["Nama lengkap","No. HP","Email","Nama penerima","Alamat","Kelurahan","Kecamatan","Kota","Provinsi","Kode pos","Catatan"];
  const panel = document.createElement("section");
  panel.className = "people-import";
  panel.innerHTML = `
    <div class="market-actions">
      <button type="button">Impor ${kind}</button>
      <a download href="template-${kind.toLowerCase()}.xlsx">Unduh template Excel</a>
    </div>
    <div hidden>
      <p>Isi lembar <b>Data</b> sesuai lembar Contoh. Hanya ${headers[0].toLowerCase()} yang wajib diisi.
      Gunakan data fiktif, maksimal 200 baris dan 1 MB.
      ${seller ? "Toko baru menunggu persetujuan KYC admin." : "Gunakan nomor HP dan email unik."}
      Jika ada kesalahan atau duplikat, seluruh impor dibatalkan.</p>
      <label>Pilih file Excel<input type="file" accept=".xlsx"></label>
      <p role="status"></p>
      <button type="button" hidden>Konfirmasi impor</button>
    </div>`;
  body.prepend(panel);
  const [toggle,confirm] = panel.querySelectorAll("button");
  const area = panel.lastElementChild;
  const picker = panel.querySelector("input");
  const message = panel.querySelector("[role=status]");
  toggle.setAttribute("aria-expanded","false");
  toggle.onclick = () => {
    area.hidden = !area.hidden;
    toggle.setAttribute("aria-expanded",String(!area.hidden));
  };
  let rows;
  picker.onchange = async () => {
    const file = picker.files[0];
    confirm.hidden = true;
    message.textContent = "";
    if (!file) return;
    picker.disabled = true;
    try {
      if (file.size > 1048576 || !/\.xlsx$/i.test(file.name)) throw Error("Pilih file .xlsx maksimal 1 MB.");
      const [head,...data] = await readXlsxFile(file,{sheet:"Data",ignoreEmptyRows:false})
        .catch(() => { throw Error("File tidak terbaca. Gunakan template dengan lembar Data."); });
      if (!head || head.length !== headers.length || headers.some((h,i)=>h!==head[i]))
        throw Error("Judul atau urutan kolom berbeda. Gunakan template " + kind + ".");
      while (data.length && data.at(-1).every(v=>v==null || v==="")) data.pop();
      if (!data.length || data.length>200) throw Error("Isi 1–200 baris pada lembar Data.");
      rows = data.map((line,i)=>{
        if (!String(line[0]??"").trim()) throw Error("Baris "+(i+2)+" — "+headers[0]+" wajib diisi.");
        return Object.fromEntries(fields.map((key,j)=>[key,String(line[j]??"").trim()]));
      });
      message.textContent = rows.length+" baris · "+rows.slice(0,3).map(r=>r.name).join(", ")+(rows.length>3?" …":"");
      confirm.hidden = false;
    } catch (error) {
      message.textContent = error.message;
    } finally {
      picker.disabled = false;
    }
  };
  confirm.onclick = async () => {
    confirm.disabled = picker.disabled = true;
    try {
      const {count} = await api("importPeople",{kind,rows});
      if (!panel.isConnected) return;
      await open(kind);
      const notice = document.createElement("p");
      notice.setAttribute("role","status");
      notice.textContent = count+" "+kind+" berhasil diimpor.";
      document.querySelector(".people-import")?.append(notice);
    } catch (error) {
      message.textContent = error.message;
    } finally {
      confirm.disabled = picker.disabled = false;
    }
  };
}
