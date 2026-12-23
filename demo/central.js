"use strict";
const orderLabels = {
  pending_payment:"Menunggu pembayaran",
  confirmed_by_seller:"Dikonfirmasi seller",
  processing:"Diproses",
  shipped:"Dikirim",
  in_transit:"Dalam perjalanan",
  completed:"Pesanan Selesai",
  refunded:"Dana dikembalikan",
};
const recapPage = "Rekap Semua Order";
const adminStages = ["processing","shipped","in_transit","completed"];
function orderControl(o) {
  if (o.status === "refunded") return "<small>Refund selesai</small>";
  const locked = o.is_settled || o.status === "completed";
  const next = adminStages.indexOf(o.status) + 1;
  const options = adminStages.map((value,i) =>
    `<option value="${value}" ${o.status === value ? "selected" : ""} ${i===next ? "" : "disabled"}>${orderLabels[value]}</option>`).join("");
  return `<label class="recap-control">${locked ? "Saldo sudah cair" : "Perbarui status"}
    <select data-order-id="${o.id}" aria-label="Status pesanan #${o.id}" ${locked ? "disabled" : ""}>
      ${o.status === "confirmed_by_seller" ? '<option value="" selected disabled>Dikonfirmasi seller</option>' : ""}
      ${options}
    </select>
    ${o.status === "in_transit" ? `<small>Pesanan Selesai memverifikasi penerimaan, menyetujui jurnal, dan mencairkan ${money(o.sale)} ke seller.</small>` : ""}
  </label>`;
}

function renderCentral({
  body,
  page,
  state,
  button,
  row,
  form,
  select,
  input,
  shops,
  history,
  catalog,
  pending,
  waiting,
  total,
  count,
}) {
  const panel = body.parentElement,
    nav = panel.previousElementSibling;
  const tickets = state.tickets;
  const active = tickets.filter((t) => !t.closed);
  const low = catalog.filter((p) => p.stock <= 5);
  const queue = [
    ["Seller", "Persetujuan KYC", pending.length],
    [recapPage, "Pesanan terkonfirmasi", count("confirmed_by_seller")],
    ["Top-up", "Pengajuan saldo", waiting.length],
    [recapPage, "Pengiriman aktif", count("processing","shipped","in_transit")],
    ["Customer Service", "Tiket terbuka", active.length],
  ];
  const n = queue.reduce((s, t) => s + t[2], 0);
  const tasks = queue
    .map(
      ([k, l, v]) =>
        '<button class="task" data-action="page" data-id="' +
        k +
        '">' +
        l +
        '<span class="' +
        (v ? "due" : "") +
        '">' +
        v +
        "</span></button>",
    )
    .join("");
  const title =
    nav
      .querySelector("[aria-current]")
      ?.closest(".mp-group")
      ?.querySelector("strong").textContent || "Operasional";
  const date = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  panel.insertAdjacentHTML(
    "afterbegin",
    '<div class="deskbar"><div><b>MPTEMU</b> &nbsp; / &nbsp; ' +
      title +
      "</div><div>" +
      button("store", "Lihat toko") +
      button("page", "Tugas (" + n + ")", "Notifications") +
      "<strong>CA</strong> Central Admin</div></div>",
  );
  panel
    .querySelector("h2")
    .insertAdjacentHTML(
      "afterend",
      '<span class="deskdate">' + date + " · Simulasi</span>",
    );
  workspaceHeader(nav, panel, page, true);
  const previous = +sessionStorage.getItem("centralScroll") || 0;
  nav.addEventListener("scroll", () =>
    sessionStorage.setItem("centralScroll", nav.scrollTop),
  );
  requestAnimationFrame(() => {
    nav.scrollTop = previous;
    if (innerWidth <= 740)
      nav.scrollLeft = Math.max(
        0,
        nav.querySelector("[aria-current]").offsetLeft - 18,
      );
  });
  if (page === "Dashboard") {
    const completed = history.filter(o => o.status === "completed");
    const overview = workspaceStats([
      ["chart-no-axes-combined","GMV selesai",money(completed.reduce((n,o)=>n+o.sale,0)),"Nilai produk tanpa ongkir"],
      ["store","Seller terdaftar",state.accounts.filter(u=>["seller","inactive"].includes(u.role)).length,"Termasuk toko nonaktif"],
      ["user-round","Total pembeli",state.customers.length,"Customer terdaftar"],
      ["banknote","Biaya aplikasi",money(completed.reduce((n,o)=>n+(o.delivery?.application || 0),0)),"Pesanan selesai"]
    ]);
    const kpis = [
      ["Total pesanan", history.length, count("completed") + " selesai"],
      ["Seller aktif", shops.length, pending.length + " menunggu KYC"],
      ["Dana tertahan", total("escrow"), "Escrow seluruh toko"],
      ["Saldo seller", total("wallet"), "Pinjaman " + total("loan")],
    ];
    const series = Array.from({ length: 7 }, (_, i) => {
      const fmt = (d) =>
        new Date(d).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          timeZone: "Asia/Jakarta",
        });
      const day = fmt(Date.now() - (6 - i) * 86400000);
      return [
        day,
        history.filter(
          (o) =>
            Date.now() - o.created < 8 * 86400000 && fmt(o.created) === day,
        ).length,
      ];
    });
    const max = Math.max(1, ...series.map((v) => v[1]));
    const graph = series
      .map(
        ([d, v]) =>
          "<div><strong>" +
          v +
          '</strong><i style="height:' +
          Math.max(2, (100 * v) / max) +
          'px"></i><small>' +
          d +
          "</small></div>",
      )
      .join("");
    body.innerHTML =
      overview + '<div class="desk-kpis">' +
      kpis
        .map(
          ([l, v, h]) =>
            "<article><span>" +
            l +
            "</span><b>" +
            v +
            "</b><small>" +
            h +
            "</small></article>",
        )
        .join("") +
      "</div>" +
      '<div class="desk-grid"><article><header><h3>Pesanan masuk</h3><span>7 hari terakhir</span></header><div class="desk-chart">' +
      graph +
      "</div></article><article><header><h3>Perlu ditinjau</h3><span>" +
      n +
      " tugas</span></header>" +
      tasks +
      "</article></div>" +
      "<article><header><h3>Pesanan terbaru</h3>" +
      button("page", "+ Buat pesanan", "Order") +
      "</header>" +
      (history.length
        ? '<div class="desk-table"><table><tr><th>Pesanan</th><th>Seller</th><th>Customer</th><th>Total</th><th>Status</th></tr>' +
          history
            .slice(-5)
            .reverse()
            .map(
              (o) =>
                "<tr><td>#" +
                o.id +
                "</td><td>" +
                esc(o.seller) +
                "</td><td>" +
                esc(o.customer) +
                "</td><td>" +
                money(o.buyerTotal ?? o.sale) +
                "</td><td>" +
                orderBadge(o) +
                "</td></tr>",
            )
            .join("") +
          "</table></div>"
        : "<p>Belum ada pesanan. Pilih customer, toko, dan produk untuk membuat pesanan pertama.</p>") +
      "</article>" +
      '<article class="market-actions">' +
      button("page", "Tambah Saldo Seller", "Top-up") +
      button("page", "Kelola produk", "Catalog") +
      button("page", "Stok rendah (" + low.length + ")", "Inventory") +
      button("page", "Buka jurnal", "Accounting") +
      "</article>";
  }
  if (page === "Notifications")
    body.insertAdjacentHTML("afterbegin", "<article>" + tasks + "</article>");
  if (page === "Customer Service") {
    body.innerHTML =
      (history.length
        ? form(
            "ticket",
            select(
              "id",
              "Pesanan",
              history.map((o) => [o.id, "#" + o.id + " · " + o.seller]),
            ) + input("subject", "Kendala simulasi"),
            "Buat tiket",
          )
        : row("Buat pesanan sebelum mencatat tiket.")) +
      tickets
        .slice()
        .reverse()
        .map((t) =>
          row(
            "#" + t.order + " · " + esc(t.subject),
            t.closed ? "Selesai" : button("closeTicket", "Tutup tiket", t.id),
          ),
        )
        .join("");
  }
  if (page === "Settings") {
    body.innerHTML =
      "<article><h3>Preferensi tampilan</h3>" +
      select("density", "Kerapatan daftar", [
        ["normal", "Normal"],
        ["compact", "Ringkas"],
      ]) +
      "</article><article><h3>Kontrol transaksi</h3><p>Biaya penarikan Rp0 · Minimum pertama Rp1.000.000 · Pinjaman aktif memblokir penarikan.</p><p>Persetujuan jurnal dan pencairan harus dilakukan oleh dua akun berbeda.</p></article>";
    const density = body.querySelector("select");
    density.value = localStorage.getItem("centralDensity") || "normal";
    density.onchange = () => {
      panel.dataset.density = density.value;
      localStorage.setItem("centralDensity", density.value);
    };
  }
  panel.dataset.density = localStorage.getItem("centralDensity") || "normal";
  if (page !== "Customer" && page !== "Dashboard" && body.querySelector(".market-row")) {
    const filter = document.createElement("input");
    filter.type = "search";
    filter.placeholder = page === recapPage ? "Cari kode order, pelanggan, toko, atau produk" : "Cari dalam daftar…";
    filter.setAttribute("aria-label", filter.placeholder);
    filter.className = "desk-filter";
    const rows = Array.from(body.querySelectorAll(".market-row"));
    const data =
      page === "Seller"
        ? state.accounts.filter((u) =>
            ["member", "seller", "inactive"].includes(u.role),
          )
        : page === "Catalog"
          ? catalog
          : null;
    if (page === "Seller") rows.forEach((el,i) => {
      const u = data[i];
      const joined = u.registeredAt ? new Date(u.registeredAt).toLocaleDateString("id-ID") : "—";
      el.classList.add("workspace-person");
      el.firstElementChild.insertAdjacentHTML("afterend",
        '<div><span class="workspace-badge ' + (u.role==="seller"?"completed":u.role==="inactive"?"refunded":"pending_payment") +
        '">' + esc(u.verification || (u.role==="seller"?"Seller aktif":u.kyc?"Dalam tinjauan":"Belum KYC")) +
        '</span><small>Bergabung ' + joined + '</small></div>');
    });
    const toolbar = document.createElement("div");
    toolbar.className = "market-actions";
    const result = document.createElement("small");
    toolbar.append(filter);
    if (page === recapPage) {
      toolbar.classList.add("recap-search");
      toolbar.append(result);
    }
    const controls = [];
    function menu(field, label, defaultValue) {
      const picker = document.createElement("select");
      picker.setAttribute("aria-label", label);
      picker.add(new Option(label, ""));
      const get = (record) => record[field] || defaultValue;
      for (const item of new Set(data.map(get)))
        picker.add(new Option(item.replaceAll("_", " "), item));
      controls.push((record) => !picker.value || get(record) === picker.value);
      picker.onchange = refreshRows;
      toolbar.append(picker);
    }
    function refreshRows() {
      const q = filter.value.trim().toLowerCase();
      let shown = 0;
      rows.forEach((el, i) => {
        el.hidden =
          !(el.dataset.search || el.textContent).toLowerCase().includes(q) ||
          controls.some((matches) => !matches(data[i]));
        if (!el.hidden) shown++;
      });
      result.textContent = shown + " dari " + rows.length;
    }
    if (data) {
      menu("source", "Semua sumber", "Demo / manual");
      if (page === "Seller") {
        menu("status", "Semua status", "Demo / manual");
        menu("verification", "Semua verifikasi", "Demo / manual");
      } else menu("category", "Semua kategori", "Lainnya");
      toolbar.append(result);
    }
    filter.oninput = refreshRows;
    rows[0].before(toolbar);
    refreshRows();
  }
}

function renderRegistrationCodes(body, state, button, form) {
  const groups = new Map(state.registrationCodes.map(entry => [entry.code, []]));
  for (const user of state.accounts) groups.get(user.registrationCode)?.push(user);
  const status = user => user.role === "seller" ? "Seller aktif" :
    user.revise ? "Perlu perbaikan" : user.kyc ? "Menunggu persetujuan" : "Belum KYC";
  const date = new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"});
  body.innerHTML = form("createRegistrationCode",
    '<label>Kode registrasi<input name="registrationCode" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 digit unik"></label>' +
    '<label>Nama grup (opsional)<input name="title" maxlength="80" placeholder="Misalnya, Mitra Bandung"></label>',
    "Buat kode") +
    '<h3>Rekap member per kode</h3><p>Setiap kode aktif bisa digunakan berulang kali. Rekap mencakup pendaftaran baru melalui formulir, termasuk member yang sudah menjadi seller.</p>' +
    state.registrationCodes.slice().reverse().map(({code,title,active}) => {
      const members = groups.get(code);
      const sellers = members.filter(m=>m.role==="seller").length;
      const rows = members.slice().reverse().map(m =>
        `<tr><td>${esc(m.name)}</td><td>${esc(m.store || m.name)}</td><td>${date.format(m.registeredAt)}</td><td>${status(m)}</td></tr>`).join("");
      return `<section class="code-group">
        <div><strong>${code}</strong> <b>${esc(title)}</b>
        <span>${active?"Aktif":"Nonaktif"}</span>
        ${button(active?"disableCode":"enableCode",active?"Nonaktifkan":"Aktifkan",code)}</div>
        <details><summary>${members.length} member terdaftar · ${sellers} seller aktif</summary>
        ${rows ? `<div class="desk-table"><table><thead><tr><th>Username</th><th>Toko</th><th>Terdaftar (WIB)</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>` :
          "<p>Belum ada pendaftaran dengan kode ini.</p>"}</details></section>`;
    }).join("");
}

// Shared presentation for the two marketplace workspaces.
function workspaceIcon(key) {
  return '<svg class="sc-icon" aria-hidden="true"><use href="assets/seller-icons.svg#' + key + '"/></svg>';
}

function workspaceHeader(nav, panel, page, admin) {
  const bar = panel.querySelector(".deskbar, .sc-head");
  const search = document.createElement("div");
  search.className = "workspace-search";
  search.innerHTML = '<input type="search" aria-label="Cari menu" placeholder="Cari menu…" autocomplete="off"><div hidden></div>';
  const [input, list] = search.children;
  const links = [...nav.querySelectorAll('[data-action="page"]')];
  function suggest() {
    list.replaceChildren();
    for (const link of links) {
      const label = link.dataset.id;
      if (!label.toLowerCase().includes(input.value.trim().toLowerCase())) continue;
      const item = document.createElement("button");
      item.type = "button";
      item.textContent = label;
      item.onclick = () => link.click();
      list.append(item);
    }
    if (!list.childElementCount) list.textContent = "Menu tidak ditemukan";
    list.hidden = false;
  }
  input.oninput = input.onfocus = suggest;
  search.onfocusout = e => {
    if (!search.contains(e.relatedTarget)) list.hidden = true;
  };
  search.onkeydown = e => {
    if (e.key === "Escape") list.hidden = true;
    if (e.key === "Enter" && e.target === input && !list.hidden) list.firstElementChild?.click();
  };
  const brand = '<img class="workspace-logo" src="assets/logo-temu.svg" alt="Marketplace Demo">';
  if (admin) {
    bar.firstElementChild.append(" / " + page);
    bar.firstElementChild.after(search);
    const toggle = document.createElement("button");
    toggle.className = "desk-toggle";
    toggle.setAttribute("aria-label","Menu");
    toggle.innerHTML = workspaceIcon("menu");
    toggle.onclick = () => {
      const visible = nav.classList.toggle("open-menu");
      toggle.setAttribute("aria-expanded", String(visible));
      toggle.innerHTML = workspaceIcon(visible ? "x" : "menu");
    };
    bar.prepend(toggle);
    nav.insertAdjacentHTML("afterbegin", '<div class="sc-logo">' + brand + '<div>MPTEMU<small>Central Admin · Demo</small></div></div>');
    const icons = {Dashboard:"layout-dashboard",Seller:"store",Customer:"user-round",Order:"shopping-bag",
      Payment:"credit-card",Shipping:"truck",Refund:"undo-2",Catalog:"package",Inventory:"boxes",
      Wallet:"wallet",Loan:"landmark",Withdrawal:"banknote",Accounting:"history",Notifications:"bell",
      Settings:"list-checks","Customer Service":"headset","Top-up":"plus",Settlement:"badge-check"};
    for (const link of links) link.insertAdjacentHTML("afterbegin", workspaceIcon(icons[link.dataset.id] || "clipboard-list"));
    bar.querySelector('[data-id="Notifications"]').insertAdjacentHTML("afterbegin",workspaceIcon("bell"));
    bar.querySelector('[data-action="store"]').insertAdjacentHTML("afterbegin",workspaceIcon("store"));
  } else {
    nav.querySelector(".sc-logo").insertAdjacentHTML("afterbegin",brand);
    bar.querySelector("b").append(" / " + page);
    bar.querySelector("div").replaceWith(search);
  }
}

function workspaceStats(items) {
  return '<div class="workspace-stats">' + items.map(([icon,label,value,hint]) =>
    '<article><div>' + workspaceIcon(icon) + label + '</div><strong>' + value +
    '</strong><small>' + hint + '</small></article>').join("") + '</div>';
}

function orderBadge(o) {
  return '<span class="workspace-badge ' + o.status + '">' + orderLabels[o.status] + '</span>';
}
