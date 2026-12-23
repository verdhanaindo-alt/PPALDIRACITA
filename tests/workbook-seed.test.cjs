const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simulation } = require("../backend/simulation.cjs");
const { applyWorkbook } = require("../backend/workbook-seed.cjs");
const { productPhoto } = require("../demo/product-import.js");
const items = require("../backend/fixtures/products.json");
const sellers = require("../backend/fixtures/sellers.json");
test("Excel seed is idempotent and leaves existing balances, edits and orders alone", () => {
  const state = {
    users: [],
    products: [{ sku: items[0].sku, price: 123 }],
    orders: [{ id: 1 }],
  };
  applyWorkbook(state, 1);
  state.products[2].stock = 1;
  applyWorkbook(state, 2);
  assert.equal(state.products.length, 165);
  assert.equal(state.users.length, 79);
  assert.equal(state.products[0].price, 123);
  assert.equal(state.products[2].stock, 1);
  assert.equal(state.orders.length, 1);
});
test("Excel seller eligibility, privacy, categories and product photos", (t) => {
  const sim = simulation(":memory:");
  t.after(() => sim.close());
  const login = (name) =>
    sim.transact({ action: "login", name, password: "demo1234" }).token;
  const token = login("admin");
  const s = sim.transact({ action: "state" }, token);
  const users = s.accounts.filter((a) => a.code);
  assert.equal(users.length, 79);
  assert.equal(users.filter((u) => u.role === "seller").length, 56);
  assert.equal(users.filter((u) => u.role === "member").length, 8);
  assert.equal(users.filter((u) => u.role === "inactive").length, 15);
  for (const u of sellers)
    assert.deepEqual(Object.keys(u).sort(), [
      "code",
      "source",
      "status",
      "store",
      "verification",
    ]);
  assert.throws(() => login(users[0].name));
  for (const u of users.filter((a) => a.role !== "seller"))
    assert.throws(() =>
      sim.transact({ action: "topup", seller: u.name, amount: 100 }, token),
    );
  const pub = sim.transact({ action: "public" }).products;
  assert.equal(pub.length, 177);
  const categories = new Set(items.map((p) => p.category));
  assert.equal(categories.size, 8);
  for (const cat of categories)
    assert.equal(items.filter((p) => p.category === cat).length, 15);
  for (const p of items) {
    const item = s.products.find((i) => i.sku === p.sku);
    for (const k in p) assert.equal(item[k], p[k]);
    const publicItem = pub.find((i) => i.sku === p.sku);
    for (const key of ["capital", "marginPct", "estimatedProfit"])
      assert.equal(publicItem[key], undefined);
    assert.equal(productPhoto(publicItem), "assets/catalog/" + p.sku + ".webp");
    assert.equal(
      fs
        .readFileSync("demo/" + productPhoto(publicItem))
        .toString("ascii", 8, 12),
      "WEBP",
    );
  }
});

test("imported shops use expiring, single-use admin passes and choose their own catalog", (t) => {
  let now = 1;
  const sim = simulation(":memory:", () => now);
  t.after(() => sim.close());
  const login = (name, password = "demo1234") =>
    sim.transact({ action: "login", name, password }).token;
  const admin = login("admin");
  const seller = login("seller");
  const issue = (shop, token = admin) =>
    sim.transact({ action: "issuePass", seller: shop.store }, token);
  const shop = sellers[1];
  assert.throws(() => issue(sellers[0]));
  assert.throws(() => issue(sellers.find((u) => u.status === "NONAKTIF")));
  assert.throws(() => issue(shop, seller));
  assert.throws(() => issue(shop, login("finance")));
  assert.throws(() =>
    sim.transact({
      action: "register",
      registrationCode:"123456",
      name: shop.code,
      password: "example123",
    }),
  );
  const old = issue(shop);
  const pass = issue(shop);
  assert.throws(() => login(old.username, old.password));
  assert.throws(() => login(pass.username));
  const token = login(pass.username, pass.password);
  assert.throws(() => login(pass.username, pass.password));
  const sku = items[0].sku;
  const order = {
    action: "order",
    customer: 1,
    seller: shop.store,
    items: [{ sku, qty: 1 }],
  };
  assert.throws(() => sim.transact(order, admin));
  sim.transact({ action: "select", sku }, token);
  sim.transact(order, admin);
  const state = sim.transact({ action: "state" }, token);
  assert.equal(state.name, shop.store);
  assert.equal(state.accounts.length, 1);
  assert.equal(state.orders[0].sale, items[0].price);
  assert.equal(sim.transact({ action: "state" }, seller).orders.length, 0);
  const expired = issue(shop);
  now += 15 * 60000;
  assert.throws(() => login(expired.username, expired.password));
  sim.transact({ action: "approve", seller: sellers[0].store }, admin);
  assert.equal(issue(sellers[0]).username, sellers[0].code);
});

test("voucher upgrade preserves edits, exposes 45 illustrations and keeps costs private", t => {
  const vouchers = require("../backend/fixtures/vouchers.json");
  const state = { workbookVersion:1, products:[{...vouchers[0],stock:1}] };
  applyWorkbook(state,1);
  applyWorkbook(state,2);
  assert.equal(state.products.length,45);
  assert.equal(state.products[0].stock,1);
  const sim = simulation(":memory:");
  t.after(()=>sim.close());
  const pub = sim.transact({action:"public"}).products.filter(p=>p.sku.startsWith("VCR-"));
  assert.equal(pub.length,45);
  assert.equal(new Set(pub.map(p=>p.category)).size,6);
  assert.equal(pub.reduce((n,p)=>n+p.stock,0),1388);
  const token=sim.transact({action:"login",name:"seller",password:"demo1234"}).token;
  for (const v of vouchers) {
    const item=pub.find(p=>p.sku===v.sku);
    assert.equal(item.price,v.price);
    assert.equal(item.stock,v.stock);
    assert.equal(item.capital,undefined);
    assert.equal(item.estimatedProfit,undefined);
    assert.equal(productPhoto(item),"assets/vouchers/"+v.sku+".svg");
    assert.ok(fs.readFileSync("demo/"+productPhoto(item),"utf8").includes(v.sku));
  }
  sim.transact({action:"select",sku:pub[0].sku},token);
  assert.ok(sim.transact({action:"state"},token).accounts[0].shop.includes(pub[0].sku));
});

test("restoring a pre-voucher archive adds only missing voucher SKUs", t => {
  const key = require("node:crypto").randomBytes(32).toString("hex");
  const codec = require("../backend/simulation-backup.cjs").backupCodec(key);
  const sim = simulation(":memory:", Date.now, key);
  t.after(()=>sim.close());
  const login = () => sim.transact({action:"login",name:"admin",password:"demo1234"}).token;
  const token = login();
  const {state, ledger, at} = codec.unpack(sim.transact({action:"backup"},token).archive);
  state.workbookVersion = 1;
  state.products = state.products.filter(p=>!p.sku.startsWith("VCR-"));
  state.products[0].stock = 3;
  sim.transact({action:"restore",archive:codec.pack(state,ledger,at)},token);
  const restored = sim.transact({action:"state"},login());
  assert.equal(restored.products.length,177);
  assert.equal(restored.products[0].stock,3);
});
