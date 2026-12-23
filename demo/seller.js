"use strict";
function renderSeller({
  body,
  page,
  state,
  me,
  history,
  catalog,
  button,
  filters,
  open,
}) {
  const panel = body.parentElement,
    nav = panel.previousElementSibling;
  const icon = (k) =>
    '<svg class="sc-icon" aria-hidden="true"><use href="assets/seller-icons.svg#' +
    k +
    '"/></svg>';
  const go = (k, label, i) =>
    '<button type="button" data-action="page" data-id="' +
    esc(k) +
    '" ' +
    (k === page ? 'aria-current="page"' : "") +
    ">" +
    (i ? icon(i) : "") +
    label +
    "</button>";
  const links = [
    ["Dashboard", "layout-dashboard"],
    ["Analytics", "chart-no-axes-combined"],
    ["Order", "shopping-bag"],
    ["Payment", "credit-card"],
    ["Shipping", "truck"],
    ["Refund", "undo-2"],
    ["Catalog", "package"],
    ["Inventory", "boxes"],
    ["Wallet", "wallet"],
    ["Top-up", "plus"],
    ["Withdrawal", "arrow-up-right"],
    ["Rekening & E-Wallet", "landmark"],
    ["Loan", "banknote"],
    ["Settlement", "circle-check"],
    ["Accounting", "history"],
    ["Notifications", "bell"],
    ["Audit", "clipboard-list"],
    ["Profile", "user-round"],
    ["Help", "circle-help"],
  ];
  const headings = {
    0: "Ringkasan",
    2: "Pesanan",
    6: "Produk",
    8: "Keuangan",
    15: "Akun & bantuan",
  };
  const titles = {
    Analytics: "Analitik penjualan",
    Profile: "Toko saya",
    Help: "Pusat bantuan",
    Order: "Pesanan",
    Shipping: "Pengiriman",
    Payment: "Pembayaran",
    Refund: "Pengembalian dana",
    Catalog: "Katalog produk",
    Inventory: "Stok produk",
    Wallet: "Keuangan",
    Withdrawal: "Penarikan",
    Loan: "Pinjaman",
    Accounting: "Riwayat transaksi",
    Settlement: "Pencairan",
    Notifications: "Notifikasi",
    Audit: "Aktivitas pesanan",
  };
  const name = esc(me.name);
  const counts = (...codes) =>
    history.filter((o) => codes.includes(o.status)).length;
  const settled = history.filter((o) => o.status === "completed");
  const margin = settled.reduce((n, o) => n + o.sale - o.cost, 0);
  const withdrawn = state.ledger
    .filter((l) => l.book === "Withdrawal")
    .reduce((n, l) => n + l.delta, 0);
  const status = orderLabels;
  const date = (t) =>
    new Date(t).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    });
  nav.className = "sc-nav";
  nav.dataset.ui = "1";
  nav.innerHTML =
    '<div class="sc-logo">' +
    icon("store") +
    "<div>MPTEMU<small>Seller Centre</small></div></div>" +
    links
      .map(
        ([k, i], j) =>
          (headings[j] ? "<small>" + headings[j] + "</small>" : "") +
          go(k, esc(k), i),
      )
      .join("") +
    button("logout", "Keluar");
  const scroll = Number(sessionStorage.getItem("scScroll")) || 0;
  nav.onscroll = () => sessionStorage.setItem("scScroll", nav.scrollTop);
  requestAnimationFrame(() => {
    nav.scrollTop = scroll;
  });
  const mounted = panel.querySelector("h2");
  mounted.textContent = titles[page] || page;
  panel.insertAdjacentHTML(
    "afterbegin",
    '<div class="sc-head"><button data-menu aria-label="Menu">' +
      icon("menu") +
      "</button><b>Seller Centre</b><small>SIMULASI</small><div></div>" +
      go(
        "Notifications",
        "Notifikasi" + (counts("pending_payment") ? " (" + counts("pending_payment") + ")" : ""),
        "bell",
      ) +
      go("Profile", name, "user-round") +
      '<button data-action="store">' +
      icon("store") +
      "Lihat toko</button></div>",
  );
  panel.insertAdjacentHTML(
    "beforeend",
    '<div class="sc-bottom">' +
      [
        ["Dashboard", "Beranda", "house"],
        ["Order", "Pesanan", "shopping-bag"],
        ["Catalog", "Produk", "package"],
        ["Wallet", "Keuangan", "wallet"],
        ["Profile", "Saya", "user-round"],
      ]
        .map((a) => go(...a))
        .join("") +
      "</div>",
  );
  workspaceHeader(nav, panel, page, false);
  const menu = panel.querySelector("[data-menu]");
  menu.onclick = () => {
    nav.classList.toggle("show");
    menu.innerHTML = icon(nav.classList.contains("show") ? "x" : "menu");
  };
  panel.querySelector(":scope > button").innerHTML =
    icon("refresh-cw") + "Perbarui";
  if (page === "Dashboard") mounted.textContent = "Halo, " + me.name;
  const box = (title, content, more = "") =>
    '<article class="sc-card"><div class="sc-line"><h3>' +
    title +
    "</h3>" +
    more +
    "</div>" +
    content +
    "</article>";
  const metric = (label, value) =>
    "<div><small>" + label + "</small><strong>" + value + "</strong></div>";
  const summary =
    '<div class="sc-money"><div class="sc-balance"><div>Saldo tersedia <button type="button" id="sc-hide" aria-label="Visibilitas saldo"></button></div><b id="sc-value"></b><div class="sc-buttons">' +
    go("Top-up", "Isi Saldo", "plus") +
    go("Withdrawal", "Tarik Dana", "arrow-up-right") +
    go("Accounting", "Riwayat", "history") +
    '</div></div><div class="sc-totals">' +
    metric("Dana tertahan", money(me.escrow)) +
    metric("Margin terealisasi", money(margin)) +
    metric("Pinjaman aktif", money(me.loan)) +
    metric("Total penarikan", money(withdrawn)) +
    "</div></div>";
  const stages = [
    ["pending_payment", "Menunggu bayar", "clock"],
    ["processing", "Antrean admin", "package"],
    ["shipped", "Dikirim", "truck"],
    ["completed", "Selesai", "circle-check"],
  ];
  const recent = history
    .slice(-5)
    .reverse()
    .map(
      (o) =>
        '<div class="sc-recent"><div><b>#' +
        o.id +
        " · " +
        esc(o.items[0].name) +
        "</b><small>" +
        date(o.created) +
        "</small></div><b>" +
        money(o.sale) +
        "</b><span>" +
        status[o.status] +
        "</span></div>",
    )
    .join("");
  const empty =
    '<div class="sc-empty">' + icon("shopping-bag") + "Belum ada pesanan</div>";
  const graph = box(
    "Penjualan selesai",
    '<div id="sc-graph"></div>',
    '<select aria-label="Periode" id="sc-period"><option value="7">7 hari</option><option value="1">Hari ini</option><option value="30">30 hari</option><option value="12">12 bulan</option></select>',
  );
  const top = () => {
    const sold = new Map();
    for (const o of settled)
      for (const item of o.items) {
        const u = sold.get(item.sku) || { label: item.name, qty: 0 };
        u.qty += item.qty;
        sold.set(item.sku, u);
      }
    return (
      Array.from(sold.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5)
        .map(
          (v) =>
            '<div class="sc-line"><b>' +
            esc(v.label) +
            "</b><span>" +
            v.qty +
            " terjual</span></div>",
        )
        .join("") ||
      '<div class="sc-empty">' +
        icon("package") +
        "Belum ada penjualan selesai</div>"
    );
  };
  if (page === "Dashboard") {
    const selected = catalog.filter(p=>me.shop.includes(p.sku));
    const low = selected.filter(p=>p.stock<=5);
    const revenue = settled.reduce((n,o)=>n+o.sale,0);
    const week = 7*86400000;
    const now = Date.now();
    const recentCount = history.filter(o=>now-o.created<week).length;
    const previousCount = history.filter(o=>now-o.created>=week && now-o.created<2*week).length;
    const diff = recentCount - previousCount;
    const overview = workspaceStats([
      ["wallet","Total pendapatan",money(revenue),"Penjualan selesai · sebelum modal"],
      ["shopping-bag","Pesanan baru",counts("pending_payment"),"Semua order 7 hari · " + (diff>0?"+":"") + diff + " vs pekan lalu"],
      ["package","Produk aktif",selected.filter(p=>p.stock>0).length,selected.length+" produk di toko"],
      ["circle-check","Tingkat penyelesaian",history.length ? Math.round(100*settled.length/history.length)+"%" : "—",settled.length+" dari "+history.length+" pesanan"]
    ]);
    body.innerHTML =
      overview +
      '<div class="sc-grid">' + graph + box("Perlu tindakan",
        '<div class="workspace-tasks">' +
        go("Order","Perlu konfirmasi · "+counts("pending_payment"),"clock") +
        go("Shipping","Perlu dikirim admin · "+counts("processing"),"truck") +
        go("Inventory","Stok ≤ 5 unit · "+low.length,"boxes") +
        '<small>'+low.slice(0,3).map(p=>esc(p.name)+" ("+p.stock+")").join(" · ")+'</small></div>') + '</div>' +
      summary +
      box(
        "Ringkasan pesanan",
        '<div class="sc-stages">' +
          stages
            .map(
              ([code, l, i]) =>
                '<button data-stage="' +
                code +
                '">' +
                icon(i) +
                "<b>" +
                counts(code, code === "shipped" ? "in_transit" : code === "processing" ? "confirmed_by_seller" : code) +
                "</b>" +
                l +
                "</button>",
            )
            .join("") +
          "</div>",
        go("Order", "Semua pesanan →"),
      ) +
      box("Produk terlaris", top(), go("Catalog", "Katalog →")) +
      box("Pesanan terbaru", recent || empty, go("Order", "Lihat semua →"));
    for (const b of body.querySelectorAll("[data-stage]"))
      b.onclick = async () => {
        await open("Order");
        const f = document.getElementById("sc-filter");
        if (f) {
          f.value = b.dataset.stage;
          if (["processing","shipped"].includes(f.value)) {
            const extra = f.value === "shipped" ? "in_transit" : "confirmed_by_seller";
            const value = f.value + "," + extra;
            f.add(new Option(b.textContent.replace(/^\d+/, ""),value));
            f.value = value;
          }
          f.onchange();
        }
      };
  }
  if (page === "Analytics")
    body.innerHTML =
      graph +
      box("Produk terlaris", top()) +
      box(
        "Sepanjang waktu",
        '<div class="sc-totals">' +
          metric("Pesanan selesai", settled.length) +
          metric("Margin terealisasi", money(margin)) +
          "</div>",
      );
  if (page === "Wallet") {
    body.querySelector('[data-id="Top-up"]')?.remove();
    body.insertAdjacentHTML("afterbegin", summary);
  }
  if (page === "Profile")
    body.innerHTML =
      box(
        name,
        "<p>Toko aktif · " +
          (me.kyc ? "KYC sintetis disetujui" : "Akun demo") +
          " · " +
          me.shop.length +
          ' produk</p><div class="sc-buttons">' +
          go("Rekening & E-Wallet", "Rekening & E-Wallet", "landmark") +
          go("Help", "Bantuan", "headset") +
          button("logout", "Keluar") +
          "</div>",
      ) +
      box(
        "Menu seller",
        '<div class="sc-links">' +
          links
            .filter(([k]) => k !== "Profile")
            .map(([k, i]) => go(k, esc(titles[k] || k), i))
            .join("") +
          "</div>",
      );
  if (page === "Help")
    body.innerHTML = box(
      "Bantuan seller",
      "<p>Demo independen. Jangan kirim uang, PIN, OTP, atau data pribadi.</p>" +
        button("chat", "Buka live chat") +
        "<details><summary>Kapan dana masuk ke Wallet?</summary>Setelah penerimaan diverifikasi, jurnal disetujui dan pencairan diproses.</details><details><summary>Apa syarat penarikan?</summary>Penarikan pertama minimal Rp1.000.000. Biaya Rp0. Pinjaman aktif memblokir penarikan.</details>",
    );
  if (page === "Order" || filters[page]) {
    const records = history
      .filter((o) => page === "Order" || filters[page].includes(o.status))
      .reverse();
    const rows = Array.from(body.querySelectorAll(".market-row"));
    rows.forEach((el, j) => {
      const o = records[j];
      if (o.status === "pending_payment") {
        const shortage = Math.max(0, o.cost - me.wallet);
        const info = "Setelah dikonfirmasi, admin mengelola pengiriman. Modal dipotong saat barang dikirim.";
        const heading = shortage ? "Saldo toko tidak mencukupi" : "Saldo toko mencukupi";
        const action = shortage ? button("page","Isi Saldo Toko","Top-up") :
          button("confirmOrder","Konfirmasi pesanan",o.id);
        const controls = el.querySelector(".market-actions");
        controls.classList.add("sc-order-funds");
        controls.classList.toggle("sc-short",shortage > 0);
        controls.innerHTML = `<div><strong>${heading}</strong>
          <small>Saldo toko ${money(me.wallet)} · Modal pesanan ${money(o.cost)}</small>
          ${shortage ? `<small>Silakan isi saldo toko simulasi. Kekurangan <b>${money(shortage)}</b>.</small>` : ""}
          <small>${info}</small></div>${action}`;
      }
      const p = catalog.find((p) => p.sku === o.items[0].sku);
      el.insertAdjacentHTML(
        "afterbegin",
        productPhoto(p)
          ? '<img class="sc-thumb" alt="" src="' + esc(productPhoto(p)) + '">'
          : icon("package"),
      );
      el.insertAdjacentHTML(
        "beforeend",
        "<details><summary>" +
          status[o.status] +
          " · Detail pesanan</summary><p>" +
          date(o.created) +
          " · " +
          esc(o.customer) +
          "</p>" +
          o.items
            .map(
              (i) =>
                "<div>" +
                esc(i.name) +
                " × " +
                i.qty +
                " · Modal " +
                money(i.capital) +
                " · Jual " +
                money(i.price) +
                "</div>",
            )
            .join("") +
          "<p>" +
          (o.status === "completed" ? "Margin terealisasi" : "Estimasi margin") +
          " " +
          money(o.sale - o.cost) +
          "</p>" +
          (o.receipt ? "Diterima " + date(o.receipt.at) : "") +
          (o.approval ? " · Jurnal " + date(o.approval.at) : "") +
          "</details>",
      );
    });
    body.insertAdjacentHTML(
      "afterbegin",
      '<select aria-label="Status pesanan" id="sc-filter"><option value="">Semua status</option>' +
        Object.entries(status)
          .map(([k, l]) => '<option value="' + k + '">' + l + "</option>")
          .join("") +
        '</select><p hidden id="sc-none">Belum ada pesanan dengan status ini.</p>',
    );
    const f = body.querySelector("#sc-filter");
    const tabs = document.createElement("div");
    tabs.className = "workspace-tabs";
    f.before(tabs);
    for (const [title,value] of [["Semua",""],["Menunggu bayar","pending_payment"],["Perlu dikirim","processing,confirmed_by_seller"],["Sedang dikirim","shipped,in_transit"],["Selesai","completed"],["Refund","refunded"]]) {
      const count = records.filter(o=>!value || value.split(",").includes(o.status)).length;
      const tab = document.createElement("button");
      tab.type = "button";
      tab.value = value;
      tab.textContent = title+" · "+count;
      tab.setAttribute("aria-pressed",String(!value));
      tab.onclick = () => {
        if (![...f.options].some(opt=>opt.value===value)) f.add(new Option(title,value));
        f.value = value;
        f.onchange();
      };
      tabs.append(tab);
    }
    f.onchange = () => {
      for (const tab of tabs.children) tab.setAttribute("aria-pressed",String(tab.value===f.value));
      rows.forEach(
        (el, i) => (el.hidden = !!f.value && !f.value.split(",").includes(records[i].status)),
      );
      body.querySelector("#sc-none").hidden =
        !rows.length || rows.some((el) => !el.hidden);
    };
  }
  if (page === "Catalog" || page === "Inventory") {
    const rows = Array.from(body.querySelectorAll(".market-row"));
    body.insertAdjacentHTML(
      "afterbegin",
      '<div class="sc-buttons"><input id="sc-search" type="search" placeholder="Cari produk atau SKU" aria-label="Cari produk"><label><input type="checkbox" id="sc-mine"> Produk toko saya</label></div>',
    );
    rows.forEach((el, i) => {
      const p = catalog[i];
      el.classList.add("workspace-product");
      el.lastElementChild.insertAdjacentHTML("beforebegin",
        '<span class="workspace-badge '+(p.stock<=5?"pending_payment":me.shop.includes(p.sku)?"completed":"")+'">'+
        (!p.stock?"Habis":p.stock<=5?"Stok rendah":me.shop.includes(p.sku)?"Aktif":"Katalog pusat")+'</span>');
      el.insertAdjacentHTML(
        "afterbegin",
        productPhoto(p)
          ? '<img class="sc-thumb" alt="" loading="lazy" src="' +
              esc(productPhoto(p)) +
              '">'
          : icon("package"),
      );
    });
    const q = body.querySelector("#sc-search"),
      mine = body.querySelector("#sc-mine");
    const category = document.createElement("select");
    category.setAttribute("aria-label", "Filter kategori");
    category.add(new Option("Semua kategori", ""));
    for (const label of new Set(catalog.map((p) => p.category)))
      category.add(new Option(label, label));
    q.after(category);
    const tabs = document.createElement("div");
    tabs.className = "workspace-tabs";
    q.parentElement.before(tabs);
    const views = [["Semua",()=>true],["Aktif",p=>me.shop.includes(p.sku)&&p.stock>0],["Stok rendah",p=>p.stock>0&&p.stock<=5],["Habis",p=>!p.stock]];
    let current = 0;
    views.forEach(([label,match],i)=>{
      const tab = document.createElement("button");
      tab.textContent = label+" · "+catalog.filter(match).length;
      tab.setAttribute("aria-pressed",String(i===0));
      tab.onclick = () => {
        current = i;
        for (const item of tabs.children) item.setAttribute("aria-pressed",String(item===tab));
        q.oninput();
      };
      tabs.append(tab);
    });
    q.oninput =
      mine.onchange =
      category.onchange =
        () =>
          rows.forEach(
            (el, i) =>
              (el.hidden =
                !views[current][1](catalog[i]) ||
                (category.value && category.value !== catalog[i].category) ||
                (mine.checked && !me.shop.includes(catalog[i].sku)) ||
                !el.textContent.toLowerCase().includes(q.value.toLowerCase())),
          );
  }
  if (page === "Dashboard" && me.code && !me.shop.length) {
    body.insertAdjacentHTML(
      "afterbegin",
      box(
        "Katalog toko masih kosong",
        "<p>Pilih produk dari katalog pusat agar pesanan bisa dibuat untuk toko ini.</p>",
        go("Catalog", "Pilih produk →"),
      ),
    );
  }
  const hide = body.querySelector("#sc-hide");
  if (hide) {
    const update = () => {
      const hidden = sessionStorage.scHidden === "yes";
      hide.innerHTML = icon(hidden ? "eye-off" : "eye");
      hide.setAttribute("aria-pressed", String(hidden));
      body.querySelector("#sc-value").textContent = hidden
        ? "••••••"
        : money(me.wallet);
    };
    hide.onclick = () => {
      sessionStorage.scHidden =
        sessionStorage.scHidden === "yes" ? "no" : "yes";
      update();
    };
    update();
  }
  const period = body.querySelector("#sc-period");
  if (period) {
    const draw = () => {
      const n = Number(period.value),
        monthly = n === 12,
        now = new Date(Date.now() + 7 * 3600000);
      const buckets = Array.from({ length: n }, (_, i) => {
        const d = new Date(now);
        if (monthly) {
          d.setUTCDate(1);
          d.setUTCMonth(d.getUTCMonth() + i - n + 1);
        } else d.setUTCDate(d.getUTCDate() + i - n + 1);
        return {
          key: d.toISOString().slice(0, monthly ? 7 : 10),
          label: d.toLocaleDateString("id-ID", {
            timeZone: "UTC",
            ...(monthly
              ? { month: "short" }
              : { day: "numeric", month: "short" }),
          }),
          value: 0,
        };
      });
      for (const l of state.ledger)
        if (
          l.book === "Wallet" &&
          l.debit === "Clearing" &&
          settled.some((o) => o.id === Number(l.ref))
        ) {
          const b = buckets.find((v) =>
            new Date(l.time + 7 * 3600000).toISOString().startsWith(v.key),
          );
          if (b) b.value += l.delta;
        }
      const max = Math.max(1, ...buckets.map((b) => b.value));
      body.querySelector("#sc-graph").innerHTML =
        "<b>" +
        money(buckets.reduce((n, b) => n + b.value, 0)) +
        '</b><div class="sc-bars">' +
        buckets
          .map(
            (b, i) =>
              '<div tabindex="0" title="' +
              b.label +
              " · " +
              money(b.value) +
              '"><i style="height:' +
              Math.max(2, (b.value / max) * 98) +
              'px"></i><small>' +
              (i % Math.ceil(n / 6) === 0 ? b.label : "") +
              "</small></div>",
          )
          .join("") +
        '</div><small id="sc-point">Berdasarkan tanggal pencairan · WIB</small>';
      for (const b of body.querySelectorAll(".sc-bars div"))
        b.onfocus =
          b.onmouseenter =
          b.onclick =
            () => (body.querySelector("#sc-point").textContent = b.title);
    };
    period.onchange = draw;
    draw();
  }
}
