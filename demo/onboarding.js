"use strict";
const onboarding = (() => {
  const steps = active => `<ol class="join-steps">${["Profil toko","KYC Simulasi","Persetujuan"].map((title,i)=>
    `<li class="${i<=active?"reached":""}" ${i===active?'aria-current="step"':""}>${i+1} · ${title}</li>`).join("")}</ol>`;

  function register(auth) {
    const dialog = document.createElement("dialog");
    dialog.className = "join-card";
    dialog.setAttribute("aria-labelledby","join-title");
    dialog.innerHTML = `<small>MPTEMU &nbsp; / &nbsp; SELLER CENTRE</small>
      <h2 id="join-title">Daftar sebagai seller</h2>
      ${steps(0)}
      <p>Gunakan data toko fiktif dan sandi khusus demo. Setelah mendaftar, lanjutkan ke KYC Simulasi.</p>
      <form autocomplete="off">
        <label>Nama toko<input required name="store" maxlength="80" placeholder="Nama etalase"></label>
        <label>Kota / Kabupaten<input required name="city" maxlength="80" placeholder="Lokasi toko"></label>
        <label class="wide">Username untuk masuk<input name="name" required minlength="3" maxlength="30" pattern="[a-zA-Z0-9_\\-]{3,30}" autocapitalize="none" autocomplete="off" placeholder="3–30 huruf, angka, _ atau -"></label>
        <label class="wide">Kode registrasi (wajib)<input required name="registrationCode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="6 digit dari admin"></label>
        <label>Sandi demo<input required type="password" autocomplete="new-password" name="password" minlength="8" maxlength="100" placeholder="Minimal 8 karakter"></label>
        <label>Konfirmasi sandi<input required type="password" autocomplete="new-password" name="repeat" minlength="8" maxlength="100" placeholder="Ulangi sandi"></label>
        <div role="alert" class="wide"></div>
        <div class="wide join-actions"><button type="button">Batal</button><button type="submit">Daftar</button></div>
      </form>`;
    document.body.append(dialog);
    const form = dialog.querySelector("form");
    form.querySelector("button").onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    form.onsubmit = async e => {
      e.preventDefault();
      const {repeat,...data} = Object.fromEntries(new FormData(form));
      const error = form.querySelector("[role=alert]");
      if (repeat !== data.password) {
        error.textContent = "Konfirmasi sandi belum sesuai.";
        return;
      }
      const submit = form.querySelector("[type=submit]");
      submit.disabled = true;
      try {
        await auth("register",data);
        dialog.close();
      } catch (err) {
        error.textContent = err.message;
      } finally { submit.disabled = false; }
    };
    dialog.showModal();
  }

  function member(body,me,esc,api,open) {
    const pending = !!me.kyc;
    body.innerHTML = `<section class="join-card">
      <small>SELLER CENTRE &nbsp; / &nbsp; ${esc(me.name)}</small>
      <h3>${pending?"Pengajuan sedang ditinjau":"KYC Simulasi"}</h3>
      ${steps(pending?2:1)}
      ${pending ? `<p role="status">KYC Simulasi menunggu Central Admin.</p>
        <strong>${esc(me.store || me.name)} · ${esc(me.identity?.type || "Pengajuan lama")}</strong>
        <p>Referensi · ${esc(me.kyc)}</p>
        <p>Setelah disetujui, klik Perbarui untuk membuka Seller Centre.</p>` :
        `<p>${me.revise ? "Admin meminta perbaikan. Periksa dan kirim kembali profil toko." : "Lengkapi profil untuk mengajukan aktivasi toko."}</p>
        <form autocomplete="off">
          <label>Nama toko<input required maxlength="80" name="store" value="${esc(me.store || me.name)}"></label>
          <label>Kota / Kabupaten<input required maxlength="80" name="city" value="${esc(me.city || "")}"></label>
          <label>Alias pemilik<input required name="owner" maxlength="80" placeholder="Nama fiktif"></label>
          <label>Jenis identitas<select required name="type"><option value="">Pilih jenis ID</option><option>KTP</option><option>SIM</option><option>Paspor</option></select></label>
          <div class="wide join-upload">
            <label>Unggah ID simulasi (opsional)<input type="file" accept="image/jpeg,image/png" id="join-upload"></label>
            <p>JPG atau PNG · Maksimal 2 MB. Gunakan gambar fiktif. Gambar hanya tampil di perangkat ini dan tidak dikirim ke admin.</p>
            <img hidden alt="Pratinjau ID simulasi"><button hidden type="button">Hapus gambar</button>
          </div>
          <label class="wide join-check"><input type="checkbox" required name="consent">Saya menggunakan data fiktif untuk KYC Simulasi.</label>
          <div class="wide" role="alert"></div>
          <button class="wide" type="submit">Ajukan KYC Simulasi</button>
        </form>`}
      </section>`;
    if (pending) return;
    const form = body.querySelector("form");
    const picker = form.querySelector("#join-upload");
    const preview = form.querySelector("img");
    const remove = form.querySelector("button");
    const submit = form.querySelector("[type=submit]");
    const error = form.querySelector("[role=alert]");
    function clear() {
      preview.removeAttribute("src");
      preview.hidden = remove.hidden = true;
      error.textContent = "";
    }
    remove.onclick = () => { picker.value = ""; clear(); };
    picker.onchange = async () => {
      clear();
      const file = picker.files[0];
      if (!file) return;
      submit.disabled = picker.disabled = true;
      try {
        if (file.size > 2097152 || !["image/jpeg","image/png"].includes(file.type)) throw Error();
        const bytes = new Uint8Array(await file.slice(0,4).arrayBuffer());
        if (!(bytes[0]===255 && bytes[1]===216 && bytes[2]===255) &&
            bytes.join()!=="137,80,78,71") throw Error();
        const url = URL.createObjectURL(file);
        try {
          preview.src = url;
          await preview.decode();
        } finally { URL.revokeObjectURL(url); }
        preview.hidden = remove.hidden = false;
      } catch {
        picker.value = "";
        clear();
        error.textContent = "Gambar tidak valid. Pilih JPG atau PNG hingga 2 MB.";
      } finally { submit.disabled = picker.disabled = false; }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      event.stopPropagation();
      if (submit.disabled) return;
      submit.disabled = true;
      const {store,city,owner,type} = Object.fromEntries(new FormData(form));
      try {
        await api("kyc",{store,city,owner,type,consent:form.elements.consent.checked});
        if (form.isConnected) await open();
      } catch (err) { error.textContent = err.message; }
      finally { submit.disabled = false; }
    };
  }
  return { register, member };
})();
