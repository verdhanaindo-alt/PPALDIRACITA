"use strict";
const demoBackups = (() => {
  const key = "marketplace-backup-v1";
  let timer,
    busy = false;
  function latest() {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }
  const date = (at) => new Date(at).toLocaleString("id-ID");
  function watch(state, api, sessionKey) {
    clearInterval(timer);
    if (!state.backup) return;
    const token = sessionStorage.getItem(sessionKey);
    const remember = async () => {
      if (!token || sessionStorage.getItem(sessionKey) !== token) {
        clearInterval(timer);
        return;
      }
      if (busy) return;
      busy = true;
      try {
        const data = await api("backup");
        if (data.revision > 0 && sessionStorage.getItem(sessionKey) === token) {
          const last = latest();
          if (!last || data.at > last.at)
            localStorage.setItem(key, JSON.stringify(data));
        }
      } catch {
        const status = document.getElementById("backup-warning");
        if (status)
          status.textContent =
            "Cadangan otomatis gagal. Unduh berkas secara manual.";
      } finally {
        busy = false;
      }
    };
    if (!state.backup.pristine) remember();
    timer = setInterval(remember, 60000);
  }
  function render(body, api, settings) {
    if (!settings) return;
    const article = document.createElement("article");
    article.innerHTML =
      '<h3>Cadangan simulasi</h3><p>Data server gratis bisa hilang saat dimulai ulang. Saat admin masuk, salinan terenkripsi disimpan di browser ini setiap menit bila ada perubahan. Unduh salinan sebelum deploy.</p><p id="backup-warning" role="alert"></p><button type="button" id="backup-download">Unduh cadangan</button><div id="backup-recovery"></div><p role="status"></p>';
    body.prepend(article);
    const message = article.querySelector("[role=status]");
    const recovery = article.querySelector("#backup-recovery");
    const download = (data) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([data.archive], { type: "application/octet-stream" }),
      );
      link.download = "marketplace-" + data.at + ".mpbackup";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
    article.querySelector("#backup-download").onclick = async () => {
      try {
        download(await api("backup"));
        message.textContent = "Unduhan cadangan dimulai.";
      } catch (e) {
        message.textContent = e.message;
      }
    };
    const last = latest();
    if (last) {
      const link = document.createElement("button");
      link.textContent = "Unduh salinan browser · " + date(last.at);
      link.onclick = () => download(last);
      recovery.append(link);
    }
    if (!settings.pristine) {
      message.textContent =
        "Pemulihan terkunci karena server sudah berisi perubahan.";
      return;
    }
    recovery.insertAdjacentHTML(
      "beforeend",
      '<p>Server masih berisi data awal. Tinjau cadangan sebelum memulihkan. Semua sesi akan ditutup.</p><label>Berkas cadangan<input type="file" accept=".mpbackup"></label><div id="backup-preview"></div>',
    );
    const preview = recovery.querySelector("#backup-preview");
    async function inspect(archive) {
      preview.replaceChildren();
      message.textContent = "";
      try {
        const info = await api("inspectBackup", { archive });
        preview.textContent =
          date(info.at) +
          " · " +
          info.accounts +
          " akun · " +
          info.products +
          " produk · " +
          info.orders +
          " pesanan · " +
          info.entries +
          " entri jurnal ";
        const restore = document.createElement("button");
        restore.textContent = "Pulihkan cadangan ini";
        restore.onclick = async () => {
          restore.disabled = true;
          try {
            await api("restore", { archive });
            sessionStorage.removeItem("market-session");
            location.reload();
          } catch (e) {
            message.textContent = e.message;
            restore.disabled = false;
          }
        };
        preview.append(restore);
      } catch (e) {
        message.textContent = e.message;
      }
    }
    recovery.querySelector("input").onchange = async (e) => {
      const file = e.target.files[0];
      preview.replaceChildren();
      if (!file) return;
      if (file.size > 24 * 1024 * 1024) {
        message.textContent = "Berkas terlalu besar.";
        return;
      }
      await inspect(await file.text());
    };
    if (last) {
      const review = document.createElement("button");
      review.textContent = "Tinjau salinan browser";
      review.onclick = () => inspect(last.archive);
      recovery.append(review);
    }
  }
  return { watch, render };
})();
