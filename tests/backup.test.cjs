const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { simulation } = require("../backend/simulation.cjs");
test("encrypted backup restores accounts, orders, store choices and immutable ledger on fresh server only", (t) => {
  const key = randomBytes(32).toString("hex");
  function server(secret = key) {
    const app = simulation(":memory:", Date.now, secret);
    t.after(() => app.close());
    return app;
  }
  function client(app, name = "admin", action = "login") {
    const { token } = app.transact({ action, name, registrationCode:"123456", password: "demo1234" });
    return (action = "state", body = {}) =>
      app.transact({ action, ...body }, token);
  }
  const source = server(),
    admin = client(source),
    seller = client(source, "seller");
  client(source, "savedshop", "register");
  seller("select", { sku: "DEMO-1" });
  admin("topup", { seller: "seller", amount: 2000000 });
  admin("order", {
    seller: "seller",
    customer: 1,
    items: [{ sku: "DEMO-1", qty: 2 }],
  });
  seller("confirmOrder",{id:1});
  admin("updateOrderStatus",{id:1,status:"processing"});
  const snapshot = admin("backup");
  assert.ok(!Buffer.from(snapshot.archive, "base64").includes("savedshop"));
  assert.throws(() => seller("backup"));
  assert.throws(() => admin("restore", snapshot), /perubahan/);
  const target = server(),
    restore = client(target);
  assert.equal(restore("inspectBackup", snapshot).entries, 5);
  assert.throws(() =>
    restore("restore", { archive: snapshot.archive.slice(0, -6) + "AAAAAA" }),
  );
  assert.throws(() =>
    client(server(randomBytes(32).toString("hex")))("restore", snapshot),
  );
  assert.throws(() => client(target, "seller")("restore", snapshot));
  assert.equal(restore().backup.pristine, true);
  restore("restore", snapshot);
  assert.throws(() => restore());
  assert.equal(client(target, "savedshop")().role, "member");
  const after = client(target);
  assert.deepEqual(after().ledger, admin().ledger);
  assert.deepEqual(after().orders, admin().orders);
  assert.throws(() => after("restore", snapshot));
  const shop = client(target, "seller");
  assert.deepEqual(shop().accounts[0].shop, ["DEMO-1"]);
  after("updateOrderStatus",{id:1,status:"shipped"});
  assert.equal(
    shop().accounts[0].wallet,
    2000000 - 2 * admin().products[0].capital,
  );
  const changed = client(server());
  changed("customer", { name: "Test" });
  assert.throws(() => changed("restore", snapshot));
  assert.throws(() => client(server(""))("backup"));
});
