"use strict";
const { DatabaseSync } = require("node:sqlite");
const { randomBytes } = require("node:crypto");
const { hashPassword, verifyPassword } = require("./auth.cjs");
const { demoSeed, validateProducts } = require("../demo/product-import.js");
const standardShipping = Object.freeze({
  service: "Pengiriman Standar",
  shipping: 22500,
  protection: 1100,
  application: 1000,
});
const providers = {
  Bank: [
    "BCA",
    "Mandiri",
    "BRI",
    "BNI",
    "BSI",
    "BTN",
    "CIMB Niaga",
    "Danamon",
    "PermataBank",
    "Maybank Indonesia",
    "OCBC Indonesia",
    "PaninBank",
    "Bank Mega",
    "Bank Muamalat",
    "BCA Syariah",
    "Bank Jago",
    "SeaBank",
    "Bank Neo Commerce",
    "Bank Saqu",
    "Bank Sinarmas",
    "Bank SMBC Indonesia",
    "Bank Mega Syariah",
    "Bank DKI",
    "Bank BJB",
    "Bank Jatim",
    "Bank Jateng",
    "Bank Sumut",
    "Bank Nagari",
    "Bank Aceh Syariah",
    "Bank Riau Kepri Syariah",
    "Bank BPD Bali",
    "Bank Sulselbar",
    "Bank Papua",
    "Bank Kaltimtara",
    "Bank Kalbar",
    "Bank Kalsel",
    "Bank NTB Syariah",
    "Bank NTT",
    "Bank Lampung",
    "Bank Sumsel Babel",
    "Bank DIY",
  ].sort(),
  "E-Wallet": ["DANA", "GoPay", "OVO", "ShopeePay", "LinkAja", "i.saku"],
};
const { applyWorkbook } = require("./workbook-seed.cjs");
const voucherNames = new Map(
  require("./fixtures/vouchers.json").map(p => [p.sku, p.name]),
);
const spreadsheet = new Map(
  require("./fixtures/products.json").map((p) => [p.sku, p.name]),
);
const day = 86400000;
function check(ok, message = "Tindakan tidak diizinkan") {
  if (!ok) throw new Error(message);
}
function amount(n, min = 1) {
  check(Number.isSafeInteger(n) && n >= min && n <= 1e12, "Jumlah tidak valid");
  return n;
}
function label(v) {
  check(
    typeof v === "string" && v.trim() && v.length <= 80,
    "Nama tidak valid",
  );
  return v.trim();
}
function customerKeys(name, profile) {
  const normalize = value => (value || "").trim().replace(/\s+/g, " ").toLowerCase();
  const phone = (profile.phone || "").replace(/\D/g, "").replace(/^62/, "0");
  const email = normalize(profile.email);
  const identity = [name, profile.address, profile.city, phone, email].map(normalize);
  return [
    "customer:" + JSON.stringify(identity),
    ...(phone ? ["phone:" + phone] : []),
    ...(email ? ["email:" + email] : []),
  ];
}

function customerProfile(x, previous = {}) {
  const profile = { ...previous };
  for (const field of ["phone","email","recipient","address","village","district","city","province","postal","notes"]) {
    if (!Object.hasOwn(x, field)) continue;
    const limit = ["notes","address"].includes(field) ? 200 : field === "email" ? 120 : 80;
    check(typeof x[field] === "string" && x[field].length <= limit, "Data customer tidak valid");
    profile[field] = x[field].trim();
  }
  const { phone, email, postal } = profile;
  check(!phone || (/^\+?[0-9 -]{8,20}$/.test(phone) && /^\d{8,15}$/.test(phone.replace(/\D/g,""))), "Nomor HP harus berisi 8–15 digit.");
  check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Email tidak valid.");
  check(!postal || /^\d{5}$/.test(postal), "Kode pos harus 5 digit.");
  return profile;
}
function review(last, now) {
  return [30, 60, 90].filter((n) => now - last >= n * day);
}
function initial(now) {
  const users = ["admin", "finance", "seller"].map((name) => ({
    name,
    role: name,
    hash: hashPassword("demo:demo1234"),
    last: now,
    shop: [],
    reviews: [],
  }));
  return {
    users,
    products: validateProducts(demoSeed).map((p) => ({ ...p, warehouse: 1 })),
    warehouses: ["Jakarta"],
    customers: ["Customer Sintetis"],
    orders: [],
  };
}
function simulation(
  file,
  clock = Date.now,
  secret = process.env.SIMULATION_BACKUP_KEY,
) {
  const codec = require("./simulation-backup.cjs").backupCodec(secret);
  const db = new DatabaseSync(file),
    sessions = new Map();
  const passes = new Map();
  const eligible = (u) =>
    u?.code &&
    u.role === "seller" &&
    u.status === "AKTIF" &&
    u.verification === "TERVERIFIKASI";
  db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, seller TEXT, book TEXT, delta INTEGER, ref TEXT, actor TEXT, time INTEGER, debit TEXT, credit TEXT);
 CREATE TRIGGER IF NOT EXISTS immutable_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;
 CREATE TRIGGER IF NOT EXISTS immutable_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'immutable'); END;`);
  const site = require("./site.cjs").createSite(db);
  const read = db.prepare("SELECT data FROM state WHERE id=1");
  if (!read.get())
    db.prepare("INSERT OR IGNORE INTO state VALUES(1,?)").run(
      JSON.stringify({ ...initial(clock()), revision: 0 }),
    );
  function transact(input, token) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const state = JSON.parse(read.get().data);
      applyWorkbook(state, clock());
      const result = execute(state, input, token);
      if (
        ![
          "login",
          "logout",
          "issuePass",
          "state",
          "public",
          "siteRead",
          "backup",
          "inspectBackup",
          "restore",
        ].includes(input.action)
      )
        state.revision = (state.revision ?? 0) + 1;
      const data = JSON.stringify(state);
      if (data !== read.get().data)
        db.prepare("UPDATE state SET data=? WHERE id=1").run(data);
      db.exec("COMMIT");
      if (input.action === "restore") {
        sessions.clear();
        passes.clear();
      }
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function execute(s, x, token) {
    const now = clock(),
      { users, products, orders, customers, warehouses } = s;
    const codes = s.registrationCodes ??= [
      {code:"123456", title:"Registrasi awal", active:true},
    ];
    const find = (name) => users.find((u) => u.name === name);
    const { action } = x;
    for (const u of users)
      if (u.role === "seller") {
        for (const days of review(u.last, now))
          if (!u.reviews.some((r) => r.last === u.last && r.days === days))
            u.reviews.push({ days, last: u.last, at: now });
      }
    // Old PAID orders already have escrow entries. Never post them twice.
    const legacy = {
      CONFIRMED:"confirmed_by_seller", SHIPPED:"shipped", IN_TRANSIT:"in_transit",
      RECEIVED:"in_transit", APPROVED:"in_transit", SETTLED:"completed", REFUNDED:"refunded",
    };
    for (const order of orders) {
      if (order.status === "PAID") {
        order.prepaid = true;
        order.status = order.sellerConfirmedAt ? "processing" : "pending_payment";
      } else if (order.status === "WAITING_PAYMENT") {
        order.status = order.sellerConfirmedAt ? "confirmed_by_seller" : "pending_payment";
      } else if (Object.hasOwn(legacy, order.status)) order.status = legacy[order.status];
      order.is_settled ??= order.status === "completed";
    }
    const held = new Map();
    for (const order of orders) {
      if (!["pending_payment", "confirmed_by_seller", "processing"].includes(order.status)) continue;
      for (const item of order.items)
        held.set(item.sku, (held.get(item.sku) || 0) + item.qty);
    }
    const reserved = sku => held.get(sku) || 0;
    const available = p => Math.max(0, p.stock - reserved(p.sku));
    function displayProduct(p, includePhysical = false) {
      const result = { ...p, stock: available(p) };
      if (includePhysical) {
        result.physicalStock = p.stock;
        result.reserved = reserved(p.sku);
      }
      if (voucherNames.get(p.sku) === p.name)
        result.illustration = "assets/vouchers/" + p.sku + ".svg";
      if (spreadsheet.get(p.sku) === p.name)
        result.illustration = "assets/catalog/" + p.sku + ".webp";
      return result;
    }
    if (action === "public") {
      const sold = new Map();
      for (const o of orders) if(o.status==="completed")
        for(const item of o.items) sold.set(item.sku,(sold.get(item.sku)||0)+item.qty);
      return {
        bestSkus:[...sold].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([sku])=>sku),
        products: products.map(
          ({ capital, estimatedProfit, marginPct, ...p }) => displayProduct(p),
        ),
      };
    }
    if (action === "register" || action === "login") {
      for (const [key, s] of sessions)
        if (s.expires <= now) sessions.delete(key);
      const name = label(x.name).toLowerCase();
      check(
        typeof x.password === "string" &&
          x.password.length >= 8 &&
          x.password.length <= 100,
        "Gunakan 8–100 karakter sintetis",
      );
      const imported = users.find((user) => user.code?.toLowerCase() === name);
      let u = imported || find(name);
      if (action === "register") {
        check(codes.some(c => c.active && c.code === x.registrationCode),
          "Kode registrasi tidak valid atau tidak aktif.");
        check(
          !u && /^[a-z0-9_-]{3,30}$/.test(name),
          "Nama akun tidak tersedia",
        );
        u = {
          name,
          role: "member",
          registrationCode: x.registrationCode,
          registeredAt: now,
          ...(x.store !== undefined || x.city !== undefined
            ? {store:label(x.store),city:label(x.city)} : {}),
          hash: hashPassword("demo:" + x.password),
          last: now,
          shop: [],
          reviews: [],
        };
        users.push(u);
      } else if (imported) {
        const pass = passes.get(u.code);
        check(
          eligible(u) &&
            pass?.expires > now &&
            verifyPassword("pass:" + x.password, pass.hash),
          "Kode masuk salah, sudah dipakai, atau kedaluwarsa",
        );
        passes.delete(u.code);
      } else
        check(
          u && !u.code && verifyPassword("demo:" + x.password, u.hash),
          "Akun atau sandi salah",
        );
      u.last = now;
      sessions.delete(token);
      const key = randomBytes(32).toString("hex");
      sessions.set(key, { name: u.name, expires: now + day });
      return { token: key };
    }
    const session = sessions.get(token);
    check(session?.expires > now, "Silakan masuk");
    const me = find(session.name),
      admin = me.role === "admin",
      finance = me.role === "finance",
      seller = me.role === "seller";
    if (me.code) check(eligible(me), "Silakan masuk");
    if (action === "logout") {
      sessions.delete(token);
      return {};
    }
    if (typeof action === "string" && action.startsWith("site")) {
      check(admin);
      return action === "siteRead" ? site.read() : site.change(x);
    }
    const visible = admin || finance;
    if (action === "state" && x.ifRevision === (s.revision ?? 0))
      return {unchanged:true};
    const ledger = db
      .prepare("SELECT * FROM ledger WHERE ? OR seller=? ORDER BY id")
      .all(Number(visible), me.name);
    const pristine = s.revision === 0 && !orders.length && !ledger.length;
    if (["backup", "inspectBackup", "restore"].includes(action)) {
      check(
        admin && codec,
        "Cadangan hanya tersedia untuk admin dengan kunci server.",
      );
      if (action === "backup")
        return {
          at: now,
          revision: s.revision ?? 1,
          archive: codec.pack({...s, siteConfig:site.read()}, ledger, now),
        };
      const snapshot = codec.unpack(x.archive);
      const info = {
        at: snapshot.at,
        accounts: snapshot.state.users.length,
        products: snapshot.state.products.length,
        orders: snapshot.state.orders.length,
        entries: snapshot.ledger.length,
      };
      if (action === "inspectBackup") return info;
      check(pristine, "Database sudah berisi perubahan. Pemulihan dibatalkan.");
      const insert = db.prepare(
        "INSERT INTO ledger(id,seller,book,delta,ref,actor,time,debit,credit) VALUES(?,?,?,?,?,?,?,?,?)",
      );
      for (const l of snapshot.ledger)
        insert.run(
          l.id,
          l.seller,
          l.book,
          l.delta,
          l.ref,
          l.actor,
          l.time,
          l.debit,
          l.credit,
        );
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, snapshot.state);
      if(s.siteConfig) {
        site.restore(s.siteConfig);
        delete s.siteConfig;
      }
      s.revision = Math.max(s.revision || 0, 1);
      return info;
    }
    const sum = (name, book) =>
      ledger
        .filter((l) => l.seller === name && l.book === book)
        .reduce((a, l) => a + l.delta, 0);
    function post(name, book, delta, ref, debit, credit, actor = me.name) {
      amount(Math.abs(delta));
      check(
        Number.isSafeInteger(sum(name, book) + delta) &&
          sum(name, book) + delta >= 0,
        "Saldo tidak cukup",
      );
      db.prepare(
        "INSERT INTO ledger(seller,book,delta,ref,actor,time,debit,credit) VALUES(?,?,?,?,?,?,?,?)",
      ).run(name, book, delta, ref, actor, now, debit, credit);
      ledger.push({ seller: name, book, delta });
    }
    function postBuyerFees(order, refund = false) {
      if (!order.delivery) return; // Orders created before integrated shipping.
      const {shipping, protection, application} = order.delivery;
      for (const [book, fee] of [["Shipping",shipping],["TransitInsurance",protection],["ApplicationFee",application]]) {
        if (refund) post(order.seller, book, -fee, order.id, book, "Refund");
        else post(order.seller, book, fee, order.id, "Cash", book);
      }
    }
    const requests = (s.topups ??= []);
    const destinations = (s.destinations ??= []).filter(
      (d) => d.owner === me.name,
    );
    if (action === "state") {
      const accounts = users
        .filter((u) => visible || u === me)
        .map(({ hash, identity, registrationCode, registeredAt, ...u }) => ({
          ...(admin && registrationCode ? {registrationCode,registeredAt} : {}),
          ...(identity && (admin || u.name === me.name) ? {identity} : {}),
          ...u,
          wallet: sum(u.name, "Wallet"),
          loan: sum(u.name, "Loan"),
          escrow: sum(u.name, "Escrow"),
        }));
      return {
        revision:s.revision ?? 0,
        name: me.name,
        role: me.role,
        accounts,
        shippingRates: standardShipping,
        ...(admin ? { registrationCodes: codes } : {}),
        backup: admin && codec ? { pristine, revision: s.revision ?? 1 } : null,
        products: admin || seller ? products.map(p => displayProduct(p, admin)) : [],
        orders: orders.filter((o) => visible || o.seller === me.name),
        customers: admin ? customers : [],
        customerProfiles: admin ? (s.customerProfiles || {}) : {},
        warehouses: admin ? warehouses : [],
        ledger,
        tickets: admin ? s.tickets || [] : [],
        providers: seller ? providers : {},
        destinations: seller ? destinations : [],
        topups: requests.filter((t) => admin || t.seller === me.name),
      };
    }
    const target = find(x.seller);
    const product = (sku) => products.find((p) => p.sku === sku);
    const o = orders.find((o) => o.id === x.id);
    if (seller) {
      me.last = now;
    }
    switch (action) {
      case "createRegistrationCode": {
        check(admin);
        const code = x.registrationCode;
        check(typeof code === "string" && /^[0-9]{6}$/.test(code), "Kode wajib 6 digit.");
        check(!codes.some(c => c.code === code), "Kode sudah terdaftar.");
        codes.push({code, title:x.title?.trim() ? label(x.title) : "Registrasi", active:true});
        break;
      }
      case "setRegistrationCode": {
        check(admin && typeof x.active === "boolean");
        const entry = codes.find(c => c.code === x.registrationCode);
        check(entry, "Kode tidak ditemukan.");
        entry.active = x.active;
        break;
      }
      case "issuePass": {
        check(
          admin && eligible(target),
          "Hanya untuk toko impor aktif dan terverifikasi",
        );
        const password = randomBytes(12).toString("hex");
        const expires = now + 15 * 60 * 1000;
        passes.set(target.code, {
          hash: hashPassword("pass:" + password),
          expires,
        });
        return { username: target.code, password, expires };
      }
      case "kyc":
        check(me.role === "member" && !me.kyc);
        check(["KTP","SIM","Paspor"].includes(x.type) && x.consent === true,
          "Pilih jenis ID dan konfirmasi KYC Simulasi.");
        check(Object.keys(x).every(k => ["action","store","city","owner","type","consent"].includes(k)),
          "Jangan kirim dokumen ke server.");
        me.store = label(x.store);
        me.city = label(x.city);
        me.identity = {owner:label(x.owner), type:x.type, at:now};
        delete me.revise;
        me.kyc = "SYNTHETIC-" + randomBytes(5).toString("hex");
        break;
      case "reviseKyc":
        check(admin && target?.role === "member" && target.kyc && target.identity);
        delete target.kyc;
        delete target.identity;
        target.revise = true;
        break;
      case "approve":
        check(admin && target?.role === "member" && target.kyc);
        target.role = "seller";
        if (target.code) target.verification = "TERVERIFIKASI";
        target.approved = { by: me.name, at: now };
        target.last = now;
        break;
      case "importPeople": {
        check(admin);
        const stores = x.kind === "Seller";
        check(stores || x.kind === "Customer");
        check(Array.isArray(x.rows) && x.rows.length && x.rows.length <= 200, "Isi 1–200 baris.");
        const normalize = value => value.trim().replace(/\s+/g," ").toLowerCase();
        const taken = new Set(users.flatMap(u => [normalize(u.name), u.code?.toLowerCase()]));
        const seen = new Set(customers.flatMap((n,i) => customerKeys(n,s.customerProfiles?.[i+1] || {})));
        let next = 1;
        for (const [i,row] of x.rows.entries()) {
          try {
            const name = label(row.name);
            if (stores) {
              check(!taken.has(normalize(name)) && !/^sell-\d+$/i.test(name), "Nama toko sudah dipakai atau dicadangkan.");
              let code;
              do { code = "SELL-" + String(next++).padStart(4,"0"); }
              while (taken.has(code.toLowerCase()));
              taken.add(normalize(name));
              taken.add(code.toLowerCase());
              users.push({ name, store:name, code, city:row.city ? label(row.city) : "",
                province:row.province ? label(row.province) : "", source:"IMPORT_EXCEL",
                status:"AKTIF", verification:"MENUNGGU_REVIEW", role:"member",
                kyc:code, shop:[], reviews:[], last:now });
            } else {
              const profile = customerProfile(row);
              for (const key of customerKeys(name,profile)) {
                check(!seen.has(key), "Customer, nomor HP, atau email sudah terdaftar.");
                seen.add(key);
              }
              customers.push(name);
              (s.customerProfiles ??= {})[customers.length] = profile;
            }
          } catch (error) {
            throw Error("Baris " + (i+2) + " — " + error.message);
          }
        }
        return { count:x.rows.length };
      }
      case "customer": {
        check(admin);
        const id = x.id ? amount(x.id) : customers.length + 1;
        if (x.id) check(customers[id - 1]);
        const name = label(x.name);
        const profiles = s.customerProfiles ??= {};
        const profile = customerProfile(x, profiles[id]);
        const incoming = new Set(customerKeys(name, profile));
        check(!customers.some((n, i) =>
          i + 1 !== id && customerKeys(n, profiles[i + 1] || {}).some(key => incoming.has(key))
        ), "Customer, nomor HP, atau email sudah terdaftar.");
        customers[id - 1] = name;
        profiles[id] = profile;
        break;
      }
      case "warehouse": {
        check(admin);
        const list = warehouses;
        if (x.id) {
          check(list[amount(x.id) - 1]);
          list[x.id - 1] = label(x.name);
        } else list.push(label(x.name));
        break;
      }
      case "product":
      case "import": {
        check(admin);
        const rows = validateProducts(
          action === "import" ? x.rows : [x],
          action === "import" ? products : [],
        );
        for (const p of rows) {
          check(warehouses[amount(x.warehouse) - 1]);
          amount(p.capital);
          amount(p.price);
          amount(p.stock, 0);
          check(p.stock >= reserved(p.sku), "Stok fisik kurang dari jumlah yang sudah dipesan.");
          const old = product(p.sku);
          if (old) {
            check(
              old.warehouse === x.warehouse ||
                !orders.some(
                  (o) =>
                    ["pending_payment", "confirmed_by_seller", "processing"].includes(o.status) &&
                    o.items.some((i) => i.sku === p.sku),
                ),
              "Masih ada pesanan di gudang ini",
            );
            if (
              old.source === "IMPORT_EXCEL" &&
              (p.price !== old.price || p.capital !== old.capital)
            ) {
              old.estimatedProfit = p.price - p.capital;
              old.marginPct = (100 * old.estimatedProfit) / p.capital;
            }
            Object.assign(old, p, { warehouse: x.warehouse });
          } else products.push({ ...p, warehouse: x.warehouse });
        }
        break;
      }
      case "select":
        check(seller && product(x.sku));
        me.shop = me.shop.includes(x.sku)
          ? me.shop.filter((k) => k !== x.sku)
          : [...me.shop, x.sku];
        break;
      case "order": {
        check(
          admin &&
            target?.role === "seller" &&
            customers[amount(x.customer) - 1],
        );
        check(
          Array.isArray(x.items) && x.items.length && x.items.length <= 100,
        );
        const seen = new Set();
        const items = x.items.map(({ sku, qty }) => {
          const p = product(sku);
          check(
            p && target.shop.includes(sku) && !seen.has(sku),
            "Produk di luar katalog toko atau duplikat",
          );
          seen.add(sku);
          check(amount(qty) <= available(p), "Stok tidak cukup");
          return {
            sku,
            qty,
            name: p.name,
            capital: p.capital,
            price: p.price,
            warehouse: p.warehouse,
          };
        });
        const total = (key) =>
          amount(items.reduce((n, p) => n + p[key] * p.qty, 0));
        const sale = total("price");
        const delivery = { ...standardShipping };
        const buyerTotal = amount(sale + delivery.shipping + delivery.protection + delivery.application);
        orders.push({
          id: orders.length + 1,
          seller: target.name,
          customer: customers[x.customer - 1],
          items,
          cost: total("capital"),
          sale,
          delivery,
          buyerTotal,
          status: "pending_payment",
          is_settled: false,
          created: now,
        });
        break;
      }
      case "ticket":
        check(admin && o, "Pilih pesanan");
        s.tickets ??= [];
        s.tickets.push({
          id: s.tickets.length + 1,
          order: o.id,
          subject: label(x.subject),
          at: now,
        });
        break;
      case "closeTicket": {
        const ticket = s.tickets?.find((t) => t.id === x.id);
        check(admin && ticket && !ticket.closed);
        ticket.closed = now;
        break;
      }
      case "confirmOrder": {
        check(seller && o?.seller === me.name && o.status === "pending_payment" && !o.is_settled);
        const shortage = o.cost - sum(me.name, "Wallet");
        check(shortage <= 0, "Saldo toko tidak mencukupi. Silakan isi saldo simulasi sebesar Rp" +
          shortage.toLocaleString("id-ID") + " lagi.");
        o.sellerConfirmedAt = now;
        o.status = "confirmed_by_seller";
        break;
      }
      case "updateOrderStatus": {
        check(admin && o && !o.is_settled && !o.settlement, "Pesanan terkunci atau akses ditolak.");
        const next = {
          confirmed_by_seller: "processing",
          processing: "shipped",
          shipped: "in_transit",
          in_transit: "completed",
        };
        check(typeof x.status === "string" && next[o.status] === x.status,
          "Status berubah atau urutannya tidak sesuai. Periksa kembali pesanan.");
        if (x.status === "processing") {
          check(o.items.every(i => product(i.sku)?.stock >= reserved(i.sku)),
            "Stok fisik tidak cukup untuk pesanan yang sudah ada.");
          if (!o.prepaid) {
            post(o.seller, "Escrow", o.sale, o.id, "Cash", "Escrow");
            postBuyerFees(o);
          }
          o.processing = {by:me.name, at:now};
        } else if (x.status === "shipped") {
          check(sum(o.seller, "Wallet") >= o.cost, "Saldo toko tidak mencukupi untuk modal pesanan.");
          for (const i of o.items) {
            const p = product(i.sku);
            check(p.stock >= i.qty && p.warehouse === i.warehouse, "Periksa gudang dan stok");
            p.stock -= i.qty;
          }
          post(o.seller, "Wallet", -o.cost, o.id, "Wallet", "Inventory");
          o.waybill = {
            number: "MPT-SIM-" + String(o.id).padStart(8, "0"),
            issuedAt: now,
          };
        } else if (x.status === "in_transit") {
          o.transit = {by:me.name, at:now};
        } else {
          // Only this order's captured proceeds can fund its settlement.
          const entries = ledger.filter(l => l.seller === o.seller && Number(l.ref) === o.id);
          const heldAmount = entries.filter(l => l.book === "Escrow").reduce((n,l)=>n+l.delta,0);
          check(heldAmount === o.sale && !entries.some(l => l.book === "Wallet" && l.delta > 0),
            "Dana tertahan tidak sesuai atau pesanan sudah dicairkan.");
          o.receipt ??= { by:me.name, at:now };
          o.approval ??= { by:me.name, at:now, amount:o.sale };
          check(o.approval.amount === o.sale);
          const actor = "SYSTEM_SETTLEMENT";
          post(o.seller, "Escrow", -o.sale, o.id, "Escrow", "Clearing", actor);
          post(o.seller, "Wallet", o.sale, o.id, "Clearing", "Wallet", actor);
          o.settlement = {by:actor, at:now, amount:o.sale};
          o.is_settled = true;
        }
        o.status = x.status;
        break;
      }
      case "refund":
        check(admin && o?.status === "processing" && !o.is_settled);
        post(o.seller, "Escrow", -o.sale, o.id, "Escrow", "Refund");
        postBuyerFees(o, true);
        post(o.seller, "Refund", o.buyerTotal ?? o.sale, o.id, "Refund", "Cash");
        o.status = "refunded";
        break;
      case "addDestination": {
        check(
          seller &&
            Object.hasOwn(providers, x.kind) &&
            providers[x.kind].includes(x.provider),
          "Penyedia tidak valid",
        );
        check(
          typeof x.accountNumber === "string" &&
            (x.kind === "Bank" ? /^[0-9]{6,20}$/ : /^[0-9]{9,15}$/).test(x.accountNumber),
          "Periksa jumlah digit nomor akun.",
        );
        const holder = typeof x.holder === "string" ? x.holder.trim() : "";
        check(/^[\p{L}][\p{L}\p{M} .'-]{1,59}$/u.test(holder), "Masukkan nama pemilik fiktif yang valid.");
        const last4 = x.accountNumber.slice(-4);
        check(
          !destinations.some((d) => d.provider === x.provider && d.last4 === last4),
          "Akun demo untuk penyedia ini sudah ada",
        );
        s.destinations.push({
          owner: me.name,
          holder,
          last4,
          provider: x.provider,
          kind: x.kind,
          id: "DEMO-" + randomBytes(4).toString("hex").toUpperCase(),
        });
        break;
      }
      case "requestTopup":
        check(seller);
        check(
          !requests.some((t) => t.seller === me.name && !t.decision),
          "Masih ada pengajuan yang menunggu persetujuan.",
        );
        requests.push({
          id: requests.length + 1,
          seller: me.name,
          amount: amount(x.amount),
          created: now,
        });
        break;
      case "approveTopup":
      case "rejectTopup": {
        const request = requests.find((t) => t.id === x.id);
        check(admin && request && !request.decision);
        if (action === "approveTopup")
          post(
            request.seller,
            "Wallet",
            request.amount,
            "topup-" + request.id,
            "Cash",
            "Wallet",
          );
        request.decision = action === "approveTopup" ? "Disetujui" : "Ditolak";
        request.by = me.name;
        request.at = now;
        break;
      }
      case "topup":
      case "loan":
      case "repay": {
        check(visible && target?.role === "seller");
        const n = amount(x.amount);
        if (action === "topup")
          post(target.name, "Wallet", n, null, "Cash", "Wallet");
        if (action === "loan") {
          post(target.name, "Loan", n, null, "Loan", "Clearing");
          post(target.name, "Wallet", n, null, "Clearing", "Wallet");
        }
        if (action === "repay")
          post(target.name, "Loan", -n, null, "Cash", "Loan");
        break;
      }
      case "withdraw": {
        check(
          seller && !sum(me.name, "Loan"),
          "Pinjaman aktif atau akses ditolak",
        );
        const n = amount(x.amount);
        check(
          sum(me.name, "Withdrawal") || n >= 1000000,
          "Penarikan pertama minimal Rp1.000.000",
        );
        const destination = destinations.find((d) => d.id === x.destination);
        check(destination, "Pilih rekening milik toko ini");
        const ref = destination.provider + " " + destination.id;
        post(me.name, "Wallet", -n, ref, "Wallet", "Withdrawal");
        post(me.name, "Withdrawal", n, ref, "Withdrawal", "Cash");
        break;
      }
      default:
        throw Error("Tindakan tidak dikenal");
    }
    return { ok: true };
  }
  async function route(req, res) {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    if(req.method==="GET" && req.url.split("?")[0]==="/api/site") {
      res.end(JSON.stringify(site.publicData()));
      return;
    }
    try {
      check(
        req.method === "POST" &&
          req.headers["content-type"] === "application/json",
      );
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        check(
          body.length <=
            (sessions.get(req.headers.authorization)?.name === "admin"
              ? 24 * 1024 * 1024
              : 2000000),
        );
      }
      res.end(
        JSON.stringify(transact(JSON.parse(body), req.headers.authorization)),
      );
    } catch (e) {
      res.statusCode = 400;
      res.end(
        JSON.stringify({
          error:
            e.code || e instanceof TypeError ? "Data tidak valid" : e.message,
        }),
      );
    }
  }
  return { route, transact, close: () => db.close() };
}
module.exports = { simulation, review };
