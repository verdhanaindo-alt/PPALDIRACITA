"use strict";
const market = (() => {
  const key = "market-session";
  let state,
    page = "Dashboard",
    cart = [],
    clearCart;
  const $ = (id) => document.getElementById(id);
  async function api(action, data = {}) {
    const token = sessionStorage.getItem(key) || "";
    let out, res;
    try {
      res = await fetch("/simulation", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token },
        body: JSON.stringify({ ...data, action }),
      });
      out = await res.json();
      if (!out || typeof out !== "object") throw Error();
    } catch {
      throw Error(
        ["state", "public", "login"].includes(action)
          ? "Server belum merespons. Muat ulang halaman dalam beberapa saat."
          : "Hasil belum terkonfirmasi. Periksa status sebelum mengulangi tindakan.",
      );
    }
    if (!res.ok)
      throw Error(out.error || "Permintaan gagal. Periksa status akun.");
    return out;
  }
  async function refresh() {
    const out = await api("public");
    products.splice(0, products.length, ...out.products);
    if ($("home-grid")) publicCatalog();
    siteUI.products(out.bestSkus);
  }
  const input = (k, l, t = "text", v = "") =>
    `<label>${l}<input required name="${k}" type="${t}" value="${esc(v)}" ${t === "number" ? 'min="0"' : ""}></label>`;
  const select = (k, l, opts) =>
    `<label>${l}<select required name="${k}">${opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select></label>`;
  const button = (a, l, id = "") =>
    `<button type="button" data-action="${a}" data-id="${esc(id)}">${esc(l)}</button>`;
  const form = (a, body, l) =>
    `<form data-task="${a}">${body}<button>${l}</button></form>`;
  const row = (body, actions = "") =>
    `<div class="market-row"><div>${body}</div><div class="market-actions">${actions}</div></div>`;
  function register() {
    onboarding.register(auth);
  }
  async function auth(a, data) {
    const out = await api(a, data);
    sessionStorage.setItem(key, out.token);
    cart = [];
    clearCart = null;
    await open();
  }
  async function signIn() {
    try {
      await auth("login", {
        name: $("username").value,
        password: $("password").value,
      });
    } catch (e) {
      $("login-error").textContent = e.message;
    }
  }
  let syncing = false;
  const livePages = [recapPage,"Order","Dashboard","Payment","Shipping","Settlement","Wallet","Notifications"];
  async function syncOrders() {
    const token = sessionStorage.getItem(key);
    const current = state;
    const busy = () => document.hidden || document.querySelector("dialog[open], #market [data-action]:disabled, #market form:not([data-task=order]) button:disabled") ||
      document.activeElement?.closest("#market form, #market input");
    if (syncing || !token || !current || !livePages.includes(page) || busy()) return;
    syncing = true;
    try {
      const result = await api("state",{ifRevision:current.revision});
      if (result.unchanged || current !== state || token !== sessionStorage.getItem(key) || busy()) return;
      if (JSON.stringify(current.orders) === JSON.stringify(result.orders) &&
          JSON.stringify(current.ledger) === JSON.stringify(result.ledger)) {
        current.revision = result.revision;
        return;
      }
      const draft = document.querySelector('#market form[data-task="order"]');
      const fields = draft && Object.fromEntries(new FormData(draft));
      const filter = document.querySelector("#market .desk-filter, #sc-filter")?.value;
      const scroll = window.scrollY;
      if (page === "Wallet" && document.querySelector('#market input[name=amount]')?.value) return;
      state = result;
      render();
      if (fields) {
        const form = document.querySelector('#market form[data-task="order"]');
        form.elements.customer.value = fields.customer;
        form.elements.seller.value = fields.seller;
        form.elements.seller.onchange();
        if (form.elements.sku && fields.sku) {
          form.elements.sku.value = fields.sku;
          form.elements.qty.value = fields.qty;
          $("lines").oninput();
        }
      }
      const picker = document.querySelector("#market .desk-filter, #sc-filter");
      if (picker && filter) {
        if (filter.includes(",") && picker.id === "sc-filter")
          picker.add(new Option(filter.startsWith("shipped") ? "Dikirim" : "Antrean admin",filter));
        picker.value = filter;
        picker.dispatchEvent(new Event(picker.tagName === "SELECT" ? "change" : "input"));
      }
      window.scrollTo(0,scroll);
    } catch (err) {
      if (current === state && $("market-error")) $("market-error").textContent = err.message;
    } finally { syncing = false; }
  }
  setInterval(syncOrders, 4000);
  document.addEventListener("visibilitychange", syncOrders);
  async function open(next = siteUI.route() || "Dashboard") {
    const token = sessionStorage.getItem(key);
    try {
      const result = await api("state");
      if (token !== sessionStorage.getItem(key)) return;
      state = result;
      demoBackups.watch(state, api, key);
      role =
        state.role === "admin" ? "ADMIN_OPERATIONS" : state.role.toUpperCase();
      page = next;
      if (!$("market") || page !== $("market").querySelector("h2").textContent)
        window.scrollTo({ top: 0, behavior: "instant" });
      render();
    } catch (e) {
      if (e.message === "Silakan masuk") {
        sessionStorage.removeItem(key);
        login(false);
      }
      const box = $("market-error") || $("login-error");
      if (box) box.textContent = e.message;
    }
  }
  function openChat() {
    try {
      if (typeof window.Tawk_API?.maximize === "function") {
        window.Tawk_API.maximize();
        return;
      }
    } catch {}
    window.open(
      "https://tawk.to/chat/6b2177f410163b41c85b9dbf/1k9tbp56t",
      "_blank",
      "noopener,noreferrer",
    );
  }
  function shippingSummary(sale, delivery, total) {
    if (!delivery) return "";
    const line = (label, value) =>
      '<div><span>' + label + '</span><strong>' + money(value) + '</strong></div>';
    return `<div class="shipping-summary">
      <h4>Ringkasan belanja</h4>
      <p>${esc(delivery.service)} · Standard Shipping</p>
      ${line("Total harga produk", sale)}
      ${line("Total ongkos kirim", delivery.shipping)}
      ${line("Asuransi pengiriman", delivery.protection)}
      ${line("Biaya jasa aplikasi", delivery.application)}
      ${line("Total belanja", total)}
      <small>Shipping Protection / Transit Insurance · Simulasi<br>
      Proteksi sudah termasuk dalam satu pembayaran pembeli.</small>
    </div>`;
  }
  function orderShipping(o) {
    const summary = shippingSummary(o.sale, o.delivery, o.buyerTotal);
    if (!o.waybill)
      return summary ? `<details class="delivery-detail">
        <summary>Pengiriman Standar · ${money(o.buyerTotal)} · Rincian</summary>
        ${summary}</details>` : "";
    const date = new Date(o.waybill.issuedAt).toLocaleString("id-ID", {timeZone:"Asia/Jakarta"});
    return `<details class="delivery-detail waybill">
      <summary>Resi · ${esc(o.waybill.number)}</summary>
      <div class="waybill-head"><strong>Resi pengiriman · Simulasi</strong>
        <p>${esc(o.waybill.number)} · ${date} WIB</p>
        Pesanan #${o.id} · ${esc(o.seller)} → ${esc(o.customer)}
        <ul>${o.items.map(i=>`<li>${esc(i.name)} × ${i.qty}</li>`).join("")}</ul>
      </div>
      ${summary || "Pesanan lama · Total produk " + money(o.sale)}
      <button type="button" data-action="printWaybill">Cetak resi</button>
    </details>`;
  }
  function render() {
    const {
      accounts,
      providers,
      destinations,
      name,
      products: catalog,
      role: r,
      orders: history,
      customers,
      warehouses,
      ledger,
      topups,
    } = state;
    const admin = r === "admin",
      seller = r === "seller",
      finance = r === "finance";
    const me = accounts.find((u) => u.name === name),
      shops = accounts.filter((u) => u.role === "seller");
    const filters = {
      Payment: ["pending_payment", "confirmed_by_seller", "processing"],
      Shipping: ["processing", "shipped", "in_transit"],
      Refund: ["processing", "refunded"],
      Settlement: ["in_transit", "completed"],
    };
    const booksByPage = {
      "Top-up": "Wallet",
      Loan: "Loan",
      Withdrawal: "Withdrawal",
    };
    const pages = [
      "Dashboard",
      ...(seller
        ? ["Analytics", "Profile", "Help", "Rekening & E-Wallet"]
        : []),
      ...(admin
        ? [
            "Seller",
            "Kode Registrasi",
            recapPage,
            "Customer",
            "Warehouse",
            "Product Import",
            "Customer Service",
            "Settings",
            ...Object.keys(siteUI.paths),
          ]
        : []),
      ...(seller || admin ? ["Catalog", "Inventory"] : []),
      ...(r === "member"
        ? []
        : [
            "Order",
            "Wallet",
            "Accounting",
            ...Object.keys(filters),
            ...Object.keys(booksByPage),
            "Notifications",
            "Audit",
          ]),
    ];
    if (!pages.includes(page)) page = "Dashboard";
    app.classList.remove("public-home");
    app.innerHTML =
      (admin ? '<nav class="central">' : "<nav>") +
      groups
        .map(([title, items]) => {
          const allowed = items.filter((k) => pages.includes(k));
          if (admin && title === "Layanan") allowed.push(...Object.keys(siteUI.paths));
          if (admin && title === "Pesanan") allowed.splice(1,0,recapPage);
          if (admin && title === "Operasional") allowed.push("Kode Registrasi");
          if (title === "Keuangan" && seller)
            allowed.splice(1, 0, "Rekening & E-Wallet");
          return allowed.length
            ? "<div class=mp-group><strong>" +
                title +
                "</strong>" +
                allowed
                  .map(
                    (k) =>
                      '<button data-action="page" data-id="' +
                      k +
                      '" ' +
                      (page === k ? 'aria-current="page"' : "") +
                      ">" +
                      k +
                      "</button>",
                  )
                  .join("") +
                "</div>"
            : "";
        })
        .join("") +
      button("logout", "Keluar") +
      '</nav><section id="market"><small>' +
      esc(name) +
      " · " +
      {
        admin: "Central Admin",
        finance: "Finance",
        member: "Member",
        seller: "Seller Centre",
      }[r] +
      "</small><h2>" +
      page +
      "</h2>" +
      button("page", "Perbarui", page) +
      '<p id="market-error" role="alert"></p><div id="market-body"></div></section>';
    const body = $("market-body");
    const options = (list) => list.map((n, i) => [i + 1, n]);
    const shopSelect = () =>
      select(
        "seller",
        "Toko tujuan",
        shops.map((u) => [u.name, u.name]),
      );
    const balance = (u) =>
      row(
        "<b>" +
          esc(u.name) +
          "</b><small>Wallet " +
          money(u.wallet) +
          " · Escrow " +
          money(u.escrow) +
          " · Loan " +
          money(u.loan) +
          "</small>",
      );
    const warehouse = () =>
      select("warehouse", "Gudang pusat", options(warehouses));
    const productForm = (p = {}) =>
      form(
        "product",
        input("sku", "SKU", "text", p.sku) +
          input("name", "Produk", "text", p.name) +
          input("category", "Kategori", "text", p.category) +
          input("capital", "Harga modal", "number", p.capital) +
          input("price", "Harga jual", "number", p.price) +
          input("stock", "Stok fisik", "number", p.physicalStock ?? p.stock) +
          warehouse() +
          '<label>Foto HTTPS<input name="image" type="url" value="' +
          esc(p.image || "") +
          '"></label>',
        "Simpan produk",
      );
    const total = (k) => money(shops.reduce((n, u) => n + u[k], 0));
    const count = (...states) =>
      history.filter((o) => states.includes(o.status)).length;
    const metrics = (title, items) =>
      "<h3>" +
      title +
      '</h3><div class="metrics">' +
      items.map(([k, v]) => metric(k, v)).join("") +
      "</div>";
    const profit = history
      .filter((o) => o.status === "completed")
      .reduce((n, o) => n + o.sale - o.cost, 0);
    const tasks = history.filter(o => admin
      ? ["confirmed_by_seller","processing","shipped","in_transit"].includes(o.status)
      : seller && o.status === "pending_payment");
    const pending = accounts.filter((u) => u.role === "member" && u.kyc);
    const alerts = () =>
      (admin && pending.length
        ? row(
            pending.length + " pengajuan KYC",
            button("page", "Tinjau", "Seller"),
          )
        : "") +
      tasks
        .map((o) =>
          row(
            "#" + o.id + " · " + esc(o.seller) + " · " + orderLabels[o.status],
            button("page", "Buka pesanan", admin ? recapPage : "Order"),
          ),
        )
        .join("");
    if (page === "Notifications")
      body.innerHTML = alerts() || row("Semua tugas sudah ditangani.");
    if (page === "Audit")
      body.innerHTML =
        history
          .slice()
          .reverse()
          .map((o) =>
            row(
              "#" +
                o.id +
                " · " +
                esc(o.seller) +
                " · " +
                (admin || seller ? orderBadge(o) : orderLabels[o.status]) +
                "<small>" +
                [
                  ["Dibuat", o.created],
                  ["Dikonfirmasi seller", o.sellerConfirmedAt],
                  ["Diproses", o.processing?.at],
                  ["Dikirim", o.waybill?.issuedAt],
                  ["Dalam perjalanan", o.transit?.at],
                  ["Diterima", o.receipt?.at],
                  ["Dana masuk", o.settlement?.at],
                  ["Jurnal disetujui", o.approval?.at],
                ]
                  .filter(([, v]) => v)
                  .map(
                    ([l, v]) => l + " " + new Date(v).toLocaleString("id-ID"),
                  )
                  .join(" · ") +
                "</small>",
            ),
          )
          .join("") || row("Belum ada pesanan.");
    if (page === "Inventory")
      body.innerHTML = catalog
        .map((p) =>
          row(
            esc(p.name) +
              "<small>" +
              esc(p.sku) +
              " · " +
              esc(warehouses[p.warehouse - 1] || "Gudang pusat") +
              "</small>",
            p.stock + " tersedia" + (p.reserved ? " · " + p.reserved + " dipesan" : ""),
          ),
        )
        .join("");
    if (page === "Product Import")
      body.innerHTML =
        form(
          "import",
          warehouse() +
            '<label>CSV / JSON<input type="file" name="file" required></label>',
          "Impor produk",
        ) + "<p>Kolom wajib · sku, name, category, capital, price, stock</p>";
    const waiting = topups.filter((t) => !t.decision);
    const shortcuts = seller
      ? button("page", "Isi Saldo", "Top-up") +
        button("page", "Tarik Dana", "Withdrawal")
      : admin
        ? button("page", "Tambah Saldo Seller", "Top-up")
        : "";
    if (page === "Dashboard") {
      body.innerHTML =
        r === "member"
          ? ""
          : '<div class="mp-overview"><div><small>RINGKASAN OPERASIONAL</small><h3>' +
            (seller ? "Performa Toko" : "Pusat Operasional") +
            "</h3></div>" +
            button(
              "page",
              "Lihat tugas (" +
                (tasks.length + (admin ? pending.length : 0)) +
                ")",
              "Notifications",
            ) +
            "</div>" +
            metrics("Ringkasan Pesanan", [
              ["Menunggu pembayaran", count("pending_payment")],
              ["Dikonfirmasi seller", count("confirmed_by_seller")],
              ["Diproses", count("processing")],
              ["Dalam pengiriman", count("shipped","in_transit")],
            ]) +
            metrics(seller ? "Performa Toko" : "Aktivitas Marketplace", [
              ["Total pesanan", history.length],
              [
                seller ? "Produk katalog" : "Toko aktif",
                seller ? me.shop.length : shops.length,
              ],
              ["Selesai", count("completed")],
              ["Margin pesanan selesai", money(profit)],
            ]) +
            metrics("Ringkasan Keuangan", [
              ["Saldo Wallet", total("wallet")],
              ["Dana tertahan", total("escrow")],
              ["Pinjaman aktif", total("loan")],
            ]) +
            '<div class="market-actions" style="margin-top:14px">' +
            shortcuts +
            "</div>" +
            (admin && waiting.length
              ? row(
                  waiting.length + " pengajuan saldo menunggu",
                  button("page", "Tinjau saldo", "Top-up"),
                )
              : "") +
            '<h3>Akses cepat</h3><div class="market-actions">' +
            (admin
              ? ["Order", "Seller", "Catalog", "Warehouse"]
              : seller
                ? ["Catalog", "Order", "Withdrawal"]
                : ["Payment", "Settlement", "Loan"]
            )
              .map((k) => button("page", k, k))
              .join("") +
            "</div>";
    }
    if (admin && page === "Kode Registrasi")
      renderRegistrationCodes(body, state, button, form);
    if (page === "Seller")
      body.innerHTML = accounts
        .filter((u) => ["seller", "member", "inactive"].includes(u.role))
        .map((u) =>
          row(
            esc(u.name) +
              " · " +
              (u.code
                ? esc(u.code) +
                  " · " +
                  esc(u.status) +
                  " · " +
                  esc(u.verification)
                : u.role) +
              "<small>" +
              esc(
                u.code
                  ? ["Impor Excel",u.city,u.province].filter(Boolean).join(" · ") + " · " + u.shop.length + " produk toko"
                  : [u.store,u.city,u.identity?.owner,u.identity?.type,u.kyc,
                    u.identity && new Date(u.identity.at).toLocaleString("id-ID"),
                    u.revise && "Menunggu perbaikan"].filter(Boolean).join(" · "),
              ) +
              " · Evaluasi inaktivitas " +
              (u.reviews
                .map(
                  (v) =>
                    "hari " +
                    v.days +
                    " (" +
                    new Date(v.at).toLocaleDateString("id-ID") +
                    ")",
                )
                .join(", ") || "—") +
              "</small>",
            u.role === "member" && u.kyc
              ? button(
                  "approve",
                  u.code ? "Setujui hasil tinjauan" : "Setujui KYC",
                  u.name,
                ) + (u.identity ? button("reviseKyc","Minta perbaikan",u.name) : "")
              : u.role === "seller"
                ? (u.code
                    ? button("issuePass", "Buat kode masuk", u.name)
                    : "") + button("credit", "Tambah Saldo", u.name)
                : "",
          ),
        )
        .join("");
    if (page === "Customer") {
      const profiles = state.customerProfiles;
      const code = id => "CUS-" + String(id).padStart(4, "0");
      body.innerHTML = `
        <section id="customer-book">
          <div class="customer-bar"><h3>Daftar customer · ${customers.length}</h3>
            <button type="button" id="new-customer">+ Tambah customer</button></div>
          <p>Demo publik. Gunakan nama, kontak, dan alamat fiktif.</p>
          <div id="customer-editor"></div>
          <input type="search" id="customer-search" aria-label="Cari customer" placeholder="Cari ID, nama, kontak, atau alamat">
          <div id="customer-list"></div>
        </section>`;
      const editor = $("customer-editor");
      function edit(id = 0) {
        const record = { ...profiles[id], name: customers[id - 1] || "" };
        const field = (key, title, limit = 80, attrs = "") =>
          `<label>${title}<input name="${key}" maxlength="${limit}" value="${esc(record[key] || "")}" ${attrs}></label>`;
        editor.innerHTML = `<form data-task="customer" autocomplete="off">
          <input type="hidden" name="id" value="${id}">
          <h3>${id ? "Edit " + code(id) : "Customer baru"}</h3>
          ${field("name","Nama lengkap *",80,"required")}
          ${field("phone","No. HP / WhatsApp",20,'type="tel" placeholder="080000000000"')}
          ${field("email","Email",120,'type="email" placeholder="ayu@example.com"')}
          <h4>Alamat pengiriman</h4>
          ${field("recipient","Nama penerima")}
          ${field("address","Jalan, nomor rumah, RT/RW",200)}
          ${field("village","Kelurahan / Desa")}
          ${field("district","Kecamatan")}
          ${field("city","Kota / Kabupaten")}
          ${field("province","Provinsi")}
          ${field("postal","Kode pos",5,'inputmode="numeric" pattern="[0-9]{5}"')}
          ${field("notes","Catatan pengiriman",200)}
          <div><button type="submit">Simpan customer</button>
          <button type="button" class="secondary">Batal</button></div></form>`;
        editor.querySelector(".secondary").onclick = () => editor.replaceChildren();
        editor.querySelector("[name=name]").focus();
      }
      $("new-customer").onclick = () => edit();
      const search = $("customer-search");
      function renderList() {
        const query = search.value.trim().toLowerCase();
        $("customer-list").innerHTML = customers.map((name,i) => {
          const id = i + 1, p = profiles[id] || {};
          if (![code(id),name,...Object.values(p)].join(" ").toLowerCase().includes(query)) return "";
          const contact = [p.phone,p.email].filter(Boolean).join(" · ");
          const address = [p.address,p.village,p.district,p.city,p.province,p.postal].filter(Boolean).join(", ");
          return `<article class="market-row">
            <div><small>${code(id)}</small><strong>${esc(name)}</strong><small>${esc(contact || "Kontak belum diisi")}</small></div>
            <div><b>${esc(p.recipient || name)}</b><small>${esc(address || "Alamat belum diisi")}</small></div>
            <button type="button" class="secondary" data-edit="${id}">Edit</button></article>`;
        }).reverse().join("") || "<p>Customer tidak ditemukan.</p>";
      }
      search.oninput = renderList;
      $("customer-list").onclick = e => {
        if (e.target.dataset.edit) edit(Number(e.target.dataset.edit));
      };
      renderList();
    }
    if (page === "Warehouse") {
      const list = warehouses;
      const edit = (v = "", i = -1) =>
        form(
          page.toLowerCase(),
          input("name", page + " sintetis", "text", v) +
            '<input type="hidden" name="id" value="' +
            (i + 1) +
            '">',
          i < 0 ? "Tambah" : "Perbarui",
        );
      body.innerHTML = edit() + list.map(edit).join("");
    }
    if (page === "Catalog") {
      body.innerHTML =
        (admin
          ? '<div id="editor">' +
            productForm() +
            "</div>" +
            form(
              "import",
              warehouse() +
                '<label>CSV / JSON<input type="file" name="file" required></label>',
              "Impor produk",
            )
          : "<h3>Katalog Toko · " + me.shop.length + " produk</h3>") +
        catalog
          .map((p) =>
            row(
              (admin && productPhoto(p)
                ? '<img class="catalog-thumb" loading="lazy" alt="" src="' +
                  esc(productPhoto(p)) +
                  '">'
                : "") +
                "<b>" +
                esc(p.name) +
                "</b> · " +
                esc(p.sku) +
                "<small>" +
                esc(p.category) +
                (p.weightGrams ? " · " + p.weightGrams + " g" : "") +
                "</small><small>Modal " +
                money(p.capital) +
                " · Jual " +
                money(p.price) +
                " · Stok " +
                p.stock +
                " " +
                esc(warehouses[p.warehouse - 1] || "") +
                "</small>",
              admin
                ? button("edit", "Edit", p.sku)
                : button(
                    "select",
                    me.shop.includes(p.sku)
                      ? "Keluarkan dari toko"
                      : "Pilih produk",
                    p.sku,
                  ),
            ),
          )
          .join("");
    }
    const recap = admin && page === recapPage;
    if (recap || page === "Order" || filters[page]) {
      if (admin && page === "Order") {
        body.innerHTML = form(
          "order",
          select("customer", "Customer", customers.map((n,i) => [i+1, [n, state.customerProfiles[i+1]?.city, "CUS-" + String(i+1).padStart(4,"0")].filter(Boolean).join(" · ")])) +
            shopSelect() +
            '<div id="lines"></div><section id="order-preview" aria-live="polite" aria-label="Rincian pesanan"></section>',
          "Buat pesanan",
        );
        const f = body.querySelector("form");
        const submit = f.querySelector(":scope > button");
        const preview = $("order-preview");
        let available = [];
        function summarize() {
          submit.disabled = true;
          const warn = (message) => {
            preview.innerHTML =
              '<span role="alert">' + esc(message) + "</span>";
          };
          if (!available.length)
            return warn("Pilih toko dengan produk yang tersedia.");
          const lines = cart.length
            ? cart
            : [
                {
                  sku: f.elements.sku.value,
                  qty: f.elements.qty.valueAsNumber,
                },
              ];
          let units = 0,
            cost = 0,
            sale = 0;
          const rows = [];
          for (const { sku, qty } of lines) {
            const p = available.find((item) => item.sku === sku);
            if (!p)
              return warn("Produk " + sku + " tidak tersedia di toko ini.");
            if (!Number.isSafeInteger(qty) || qty < 1)
              return warn("Masukkan jumlah bulat minimal 1.");
            if (qty > p.stock)
              return warn(
                "Stok " +
                  p.name +
                  " hanya " +
                  p.stock +
                  " unit. Kurangi jumlah pesanan.",
              );
            units += qty;
            cost += p.capital * qty;
            sale += p.price * qty;
            rows.push(
              '<div class="line-preview"><div><b>' +
                esc(p.name) +
                "</b><small>" +
                esc(p.sku) +
                " · Stok tersedia " +
                p.stock +
                " unit</small></div><div>Modal per unit <b>" +
                money(p.capital) +
                "</b></div><div>" +
                qty +
                " × " +
                money(p.price) +
                "<b>" +
                money(qty * p.price) +
                "</b></div></div>",
            );
          }
          const rates = state.shippingRates;
          const buyerTotal = sale + rates.shipping + rates.protection + rates.application;
          if (cost > 1e12 || buyerTotal > 1e12)
            return warn("Nilai pesanan melebihi batas. Kurangi jumlah produk.");
          const field = (title, value) =>
            "<div>" + title + "<b>" + value + "</b></div>";
          preview.innerHTML =
            "<h3>Rincian pesanan · " +
            units +
            " unit</h3><p>" +
            esc(customers[Number(f.elements.customer.value) - 1]) +
            " → " +
            esc(f.elements.seller.value) +
            "</p>" +
            rows.join("") +
            '<div class="order-sums">' +
            field("Total modal", money(cost)) +
            field("Estimasi margin", money(sale - cost)) +
            field("Total harga jual", money(sale)) +
            "</div>" + shippingSummary(sale, rates, buyerTotal);
          submit.disabled = !f.elements.customer.value;
        }
        function update() {
          const shop = shops.find((u) => u.name === f.elements.seller.value);
          available = catalog.filter(
            (p) => shop?.shop.includes(p.sku) && p.stock > 0,
          );
          $("lines").innerHTML = cart.length
            ? button("discard", "Batalkan keranjang")
            : available.length
              ? select(
                  "sku",
                  "Produk toko",
                  available.map((p) => [
                    p.sku,
                    p.name + " · " + money(p.price),
                  ]),
                ) + input("qty", "Jumlah", "number", 1)
              : "Katalog toko kosong";
          if (f.elements.qty) f.elements.qty.min = "1";
          summarize();
        }
        f.elements.seller.onchange = update;
        f.elements.customer.onchange = summarize;
        $("lines").oninput = summarize;
        $("lines").onchange = summarize;
        update();
      }
      const records = history.filter(o => recap
        ? o.status !== "pending_payment" && (o.status !== "refunded" || o.sellerConfirmedAt)
        : page === "Order" || filters[page].includes(o.status)).reverse();
      if (recap) body.innerHTML = '<p class="recap-note">Status hanya dapat maju satu tahap. Pilih Pesanan Selesai setelah pembeli menerima barang. Dana akan langsung masuk ke saldo seller.</p>';
      body.insertAdjacentHTML(
        "beforeend",
        records
          .map((o) =>
            row(
              "<b>#" +
                o.id +
                " · " +
                esc(o.seller) +
                " · " +
                esc(o.customer) +
                "</b> · " +
                (admin || seller ? orderBadge(o) : orderLabels[o.status]) +
                "<small>" +
                o.items
                  .map(
                    (i) => esc(i.name) + " × " + i.qty + " @ " + money(i.price),
                  )
                  .join(", ") +
                " · Modal " +
                money(o.cost) +
                " · Harga produk " +
                money(o.sale) +
                "</small>" + orderShipping(o) +
                (o.status === "completed" ? '<small class="order-paid">Dana masuk ' + money(o.sale) +
                   " · Modal " + money(o.cost) + " · Profit " + money(o.sale-o.cost) + "</small>" : ""),
              recap ? orderControl(o) :
                admin && o.status === "processing" && page === "Refund" ? button("refund","Refund penuh",o.id) :
                admin && adminStages.concat("confirmed_by_seller").includes(o.status)
                  ? button("page","Lihat rekap",recapPage) : "",
            ),
          )
          .join("") || "<p>Belum ada pesanan.</p>",
      );
      if (recap) {
        body.querySelectorAll(".market-row").forEach((el,i) => {
          const o = records[i];
          el.dataset.search = ["#"+o.id,o.customer,o.seller,orderLabels[o.status],o.waybill?.number,
            ...o.items.flatMap(item=>[item.name,item.sku])].join(" ");
          const picker = el.querySelector("[data-order-id]");
          if (picker) picker.onchange = () => save("updateOrderStatus",{id:o.id,status:picker.value},picker);
        });
      }
    }
    const destinationPage = button(
      "page",
      "Tambah rekening",
      "Rekening & E-Wallet",
    );
    if (page === "Rekening & E-Wallet") {
      body.innerHTML =
        "<p>Gunakan nama dan nomor fiktif untuk simulasi. Hanya empat digit terakhir nomor yang disimpan.</p>" +
        form(
          "addDestination",
          select(
            "kind",
            "Jenis akun",
            Object.keys(providers).map((k) => [k, k]),
          ) + '<div id="provider-options"></div>' +
            '<label><span id="number-label"></span><input required type="text" inputmode="numeric" autocomplete="off" name="accountNumber"></label>' +
            '<label>Nama pemilik akun<input required name="holder" minlength="2" maxlength="60" autocomplete="off" placeholder="Contoh: Budi Demo"></label>',
          "Tambah akun",
        ) +
        "<h3>Akun tersimpan</h3>" +
        (destinations
          .map((d) =>
            row(
              "<b>" +
                esc(d.provider) +
                "</b> · " +
                esc(d.kind) +
                "<small>" +
                esc(d.holder || name) +
                " · " +
                esc(d.last4 ? "•••• " + d.last4 : d.id) +
                "</small>",
            ),
          )
          .join("") || row("Belum ada akun.")) +
        button("page", "Tarik Dana", "Withdrawal");
      const kind = body.querySelector("[name=kind]");
      kind.onchange = () => {
        const bank = kind.value === "Bank";
        $("number-label").textContent = bank ? "Nomor rekening" : "Nomor HP e-wallet";
        const number = body.querySelector("[name=accountNumber]");
        number.value = "";
        number.pattern = bank ? "[0-9]{6,20}" : "[0-9]{9,15}";
        number.placeholder = number.title = bank ? "6–20 digit" : "9–15 digit";
        $("provider-options").innerHTML = select("provider", kind.value, [
          ["", "Pilih " + kind.value],
          ...providers[kind.value].map((p) => [p, p]),
        ]);
      };
      kind.onchange();
    }
    if (page === "Wallet" || booksByPage[page]) {
      const value = input("amount", "Jumlah (Rp)", "number");
      body.innerHTML =
        (page === "Wallet" && seller
          ? button("page", "Isi Saldo", "Top-up") + destinationPage
          : "") +
        (["Top-up", "Wallet"].includes(page) && admin
          ? form(
              "topup",
              select("seller", "Pilih seller", [
                ["", "Pilih toko"],
                ...shops.map((u) => [u.name, u.name + " · " + money(u.wallet)]),
              ]) + value,
              "Tambah Saldo",
            )
          : "") +
        (page === "Top-up" && seller
          ? row(
              "Live chat demo · Jangan mengirim data pribadi, PIN, OTP, atau uang.",
              button("chat", "Buka live chat"),
            )
          : "") +
        (page === "Top-up" && seller && !waiting.length
          ? form("requestTopup", value, "Ajukan Isi Saldo")
          : "") +
        (page === "Top-up" && (admin || seller)
          ? "<h3>Pengajuan isi saldo</h3>" +
            (topups
              .slice()
              .reverse()
              .map((t) =>
                row(
                  "#" +
                    t.id +
                    " · " +
                    esc(t.seller) +
                    " · " +
                    money(t.amount) +
                    "<small>" +
                    new Date(t.created).toLocaleString("id-ID") +
                    " · " +
                    (t.decision || "Menunggu persetujuan admin") +
                    "</small>",
                  admin && !t.decision
                    ? button("approveTopup", "Setujui", t.id) +
                        button("rejectTopup", "Tolak", t.id)
                    : "",
                ),
              )
              .join("") || "<p>Belum ada pengajuan.</p>")
          : "") +
        shops.map(balance).join("") +
        (seller && ["Wallet", "Withdrawal"].includes(page)
          ? "<p>Biaya Rp0 · Minimum pertama Rp1.000.000</p>" +
            (me.loan
              ? "Penarikan diblokir selama pinjaman aktif"
              : !destinations.length
                ? "<p>Tambahkan rekening atau e-wallet sebelum menarik dana.</p>" +
                  (page === "Withdrawal" ? destinationPage : "")
                : form(
                    "withdraw",
                    select("destination", "Tujuan simulasi", destinations.map(d => [
                      d.id,
                      d.provider + " · " + (d.last4 ? d.holder + " · •••• " + d.last4 : d.id),
                    ])) + value,
                    "Tarik dana",
                  ) + (page === "Withdrawal" ? destinationPage : ""))
          : (finance && page !== "Withdrawal") || (admin && page === "Loan")
            ? form(
                "fund",
                shopSelect() +
                  select("kind", "Transaksi", [
                    ["topup", "Top-up"],
                    ["loan", "Pinjaman"],
                    ["repay", "Bayar pinjaman dari luar Wallet"],
                  ]) +
                  value,
                "Catat transaksi",
              )
            : "");
      if (booksByPage[page]) {
        const kind = body.querySelector("[name=kind]");
        if (kind)
          for (const opt of [...kind.options])
            if ((page === "Top-up") !== (opt.value === "topup")) opt.remove();
        const entries = ledger.filter(
          (l) =>
            l.book === booksByPage[page] &&
            (page !== "Top-up" || l.debit === "Cash"),
        );
        body.insertAdjacentHTML(
          "beforeend",
          "<h3>Riwayat " +
            page +
            "</h3>" +
            (entries
              .reverse()
              .map((l) =>
                row(
                  esc(l.seller) +
                    " · " +
                    new Date(l.time).toLocaleString("id-ID"),
                  money(l.delta),
                ),
              )
              .join("") || row("Belum ada transaksi.")),
        );
      }
    }
    if (page === "Accounting") {
      const books = ["Wallet", "Escrow", "Loan", "Refund", "Withdrawal", "Shipping", "TransitInsurance", "ApplicationFee"];
      body.innerHTML =
        select("book", "Buku transaksi", [
          ["", "Semua buku"],
          ...books.map((k) => [k, k]),
        ]) +
        "<h3>Jurnal simulasi</h3><table><tr><th>Waktu</th><th>Toko</th><th>Referensi</th><th>Ledger</th><th>Mutasi</th><th>Debit</th><th>Kredit</th><th>Petugas</th></tr>" +
        ledger
          .slice()
          .reverse()
          .map(
            (l) =>
              "<tr>" +
              [
                new Date(l.time).toLocaleString("id-ID"),
                l.seller,
                l.ref || "—",
                l.book,
                money(l.delta),
                l.debit,
                l.credit,
                l.actor,
              ]
                .map((v) => "<td>" + esc(v) + "</td>")
                .join("") +
              "</tr>",
          )
          .join("") +
        "</table>";
      body.querySelector("[name=book]").onchange = (e) => {
        for (const tr of body.querySelectorAll("tr:not(:first-child)"))
          tr.hidden =
            !!e.target.value && tr.cells[3].textContent !== e.target.value;
      };
    }
    if (r === "member") onboarding.member(body, me, esc, api, open);
    if (admin)
      renderCentral({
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
      });
    if (seller)
      renderSeller({
        body,
        page,
        state,
        me,
        history,
        catalog,
        button,
        filters,
        open,
      });
    siteUI.navigate(page);
    if (admin && siteUI.paths[page]) renderSiteAdmin(body,api);
    if (admin && ["Seller","Customer"].includes(page))
      peopleImport(body,page,api,open);
    if (admin && page === "Settings")
      demoBackups.render(body, api, state.backup);
    app.onclick = async (e) => {
      const b = e.target.closest("[data-action]");
      if (!b) return;
      const { action: a, id } = b.dataset;
      if (a === "enableCode" || a === "disableCode")
        return save("setRegistrationCode", {registrationCode:id,active:a==="enableCode"}, b);
      if (a === "printWaybill") {
        const copy = b.closest(".waybill").cloneNode(true);
        copy.classList.add("print-waybill");
        document.body.append(copy);
        try { window.print(); } finally { copy.remove(); }
        return;
      }
      if (a === "store") {
        siteUI.navigate("Dashboard");
        document.getElementById("ui-store").click();
        return;
      }
      if (a === "issuePass") {
        b.disabled = true;
        try {
          const pass = await api(a, { seller: id });
          if (!b.isConnected) return;
          const dialog = document.createElement("dialog");
          dialog.className = "market-register";
          dialog.innerHTML =
            "<h2>Akses toko simulasi</h2><strong>" +
            esc(id) +
            '</strong><p>Buka halaman login di tab baru. Gunakan kode seller sebagai username dan kode sekali pakai sebagai password.</p><label>Username<input readonly value="' +
            esc(pass.username) +
            '"></label><label>Password sekali pakai<input readonly value="' +
            esc(pass.password) +
            '"></label><p>Berlaku 15 menit. Kode baru menggantikan kode sebelumnya. Jangan gunakan untuk akun atau transaksi nyata.</p><a href="/" rel="noopener noreferrer" target="_blank">Buka halaman login ↗</a> <button type="button">Tutup</button>';
          dialog
            .querySelectorAll("input")
            .forEach((i) => (i.onclick = () => i.select()));
          dialog.querySelector("button").onclick = () => dialog.close();
          dialog.onclose = () => dialog.remove();
          body.append(dialog);
          dialog.showModal();
        } catch (e) {
          if ($("market-error")) $("market-error").textContent = e.message;
        } finally {
          b.disabled = false;
        }
        return;
      }
      if (a === "credit") {
        await open("Top-up");
        const target = body.ownerDocument.querySelector(
          'form[data-task="topup"]',
        );
        if (target) {
          target.elements.seller.value = id;
          target.elements.amount.focus();
        }
        return;
      }
      if (a === "chat") return openChat();
      if (a === "page" && id === "Top-up" && seller) openChat();
      if (a === "page") return open(id);
      if (a === "logout") {
        try {
          await api("logout");
        } finally {
          sessionStorage.removeItem(key);
          cart = [];
          clearCart = null;
          app.onclick = app.onsubmit = null;
          siteUI.navigate("Dashboard");
          login(false);
          refresh();
        }
        return;
      }
      if (a === "discard") {
        cart = [];
        render();
        return;
      }
      if (a === "edit") {
        const p = catalog.find((p) => p.sku === id);
        $("editor").innerHTML = productForm(p);
        const f = $("editor").querySelector("form");
        f.elements.sku.readOnly = true;
        f.elements.warehouse.value = p.warehouse;
        $("editor").scrollIntoView();
        return;
      }
      await save(a, { id: Number(id), seller: id, sku: id }, b);
    };
    app.onsubmit = async (e) => {
      const f = e.target;
      if (!f.dataset.task) return;
      e.preventDefault();
      let a = f.dataset.task;
      if (a === "order" && f.querySelector(":scope > button").disabled) return;
      const data = Object.fromEntries(new FormData(f));
      for (const k of [
        "warehouse",
        "customer",
        "price",
        "stock",
        "capital",
        "amount",
        "qty",
        "id",
      ])
        if (k in data) data[k] = Number(data[k]);
      if (a === "fund") a = data.kind;
      if (a === "order")
        data.items = cart.length ? cart : [{ sku: data.sku, qty: data.qty }];
      if (a === "product") {
        const old = catalog.find((p) => p.sku === data.sku);
        if (old) {
          data.description = old.description;
          data.images = old.images;
        }
      }
      if (a === "import") {
        try {
          const raw = await data.file.text();
          data.rows = data.file.name.endsWith(".json")
            ? JSON.parse(raw)
            : parseCSV(raw);
          delete data.file;
        } catch {
          $("market-error").textContent = "Format berkas tidak valid";
          return;
        }
      }
      await save(a, data, e.submitter || f.querySelector("button"));
    };
  }
  async function save(a, data, b) {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await api(a, data);
      if (a === "order" && cart.length) {
        cart = [];
        clearCart?.();
        clearCart = null;
      }
      const search = page === recapPage && document.querySelector(".desk-filter")?.value;
      await open(page);
      const filter = document.querySelector(".desk-filter");
      if (search && filter) {
        filter.value = search;
        filter.oninput();
      }
      const feedback = {
        confirmOrder: "Pesanan dikonfirmasi. Admin akan memperbarui status pengiriman.",
        updateOrderStatus: data.status === "completed" ? "Pesanan selesai. Modal dan profit sudah masuk ke saldo seller." : "Status pesanan diperbarui.",
        createRegistrationCode: "Kode registrasi berhasil dibuat.",
        setRegistrationCode: "Status kode registrasi diperbarui.",
        reviseKyc: "Pengajuan dikembalikan ke member untuk diperbaiki.",
        customer: "Data customer berhasil disimpan.",
        topup: "Saldo " + esc(data.seller) + " bertambah " + money(data.amount),
        requestTopup: "Pengajuan terkirim ke admin.",
        approveTopup: "Pengajuan disetujui. Saldo sudah masuk.",
        rejectTopup: "Pengajuan ditolak.",
        addDestination: "Akun demo berhasil ditambahkan.",
        withdraw: "Penarikan simulasi berhasil.",
      };
      if (feedback[a])
        $("market-body")?.insertAdjacentHTML(
          "afterbegin",
          '<p role="status" style="color:#087457">' + feedback[a] + "</p>",
        );
      await refresh();
    } catch (e) {
      if (["confirmOrder","updateOrderStatus"].includes(a) && b.isConnected) await open(page);
      if ($("market-error")) $("market-error").textContent = e.message;
    } finally {
      b.disabled = false;
    }
  }
  refresh().catch((e) => {
    const box = $("login-error") || $("market-error");
    if (box) box.textContent = e.message;
  });
  if (sessionStorage.getItem(key)) open();
  return {
    register,
    signIn,
    open,
    refresh,
    checkout(items, done) {
      cart = items;
      clearCart = done;
      open("Order");
    },
  };
})();
