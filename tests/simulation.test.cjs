const test = require("node:test");
const assert = require("node:assert/strict");
const { simulation, review } = require("../backend/simulation.cjs");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
function setup(t) {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "market-"));
  const file = path.join(dir, "test.sqlite");
  let now = 1,
    sim = simulation(file, () => now);
  t.after(() => {
    sim.close();
    fs.rmSync(dir, { recursive: true });
  });
  function login(name, action = "login", registrationCode = "123456") {
    const { token } = sim.transact({ action, name, registrationCode, password: "demo1234" });
    return (action = "state", data = {}) =>
      sim.transact({ ...data, action }, token);
  }
  return {
    admin: login("admin"),
    finance: login("finance"),
    seller: login("seller"),
    file,
    login,
    advance: (d) => (now += 86400000 * d),
    restart() {
      sim.close();
      sim = simulation(file, () => now);
    },
  };
}
const kyc = {store:"Toko QA",city:"Bogor",owner:"Alias QA",type:"KTP",consent:true};
const step = (admin,status,id=1) => admin("updateOrderStatus",{id,status});
function processOrder(admin,seller,id=1) {
  seller("confirmOrder",{id});
  step(admin,"processing",id);
}
const sku = "DEMO-1",
  id = 1;
const order = {
  customer: 1,
  seller: "seller",
  items: [{ sku, qty: 1, price: 1 }],
};
test("KYC, ownership, persistent shop and server-side price snapshot", (t) => {
  const { admin, seller, finance, login, restart } = setup(t);
  const second = login("toko2", "register");
  assert.throws(() => second("select", { sku }));
  assert.throws(() => admin("approve", { seller: "toko2" }));
  second("kyc",kyc);
  assert.throws(() => second("approve", { seller: "toko2" }));
  admin("approve", { seller: "toko2" });
  second("select", { sku });
  assert.throws(() => admin("order", order));
  seller("select", { sku });
  const p = admin().products[0];
  assert.throws(() => seller("product", { ...p, price: 1 }));
  assert.throws(() => seller("order", order));
  admin("order", order);
  admin("product", { ...p, price: 999 });
  assert.equal(seller().orders[0].sale, p.price);
  assert.deepEqual(second().orders, []);
  assert.deepEqual(second().customers, []);
  admin("topup",{seller:"seller",amount:seller().orders[0].cost});
  processOrder(admin,seller);
  assert.throws(() => second("ship", { id }));
  assert.deepEqual(second().ledger, []);
  restart();
  assert.throws(() => seller());
  assert.equal(login("seller")().orders[0].sale, p.price);
  assert.deepEqual(login("toko2")().accounts[0].shop, [sku]);
});
test("escrow, stock rollback, receipt, journal, unique settlement and immutable accounting", (t) => {
  const { admin, finance, seller, file } = setup(t);
  seller("select", { sku });
  admin("order", order);
  admin("topup",{seller:"seller",amount:seller().orders[0].cost});
  processOrder(admin,seller);
  const item = admin().products[0];
  assert.throws(() => seller("ship", { id }));
  assert.equal(admin().products[0].stock, item.stock);
  step(admin,"shipped");
  assert.throws(() => finance("journal", { id }));
  assert.throws(() => step(admin,"completed"));
  step(admin,"in_transit");
  assert.throws(() => seller("journal", { id }));
  assert.equal(seller().accounts[0].wallet, 0);
  step(admin,"completed");
  assert.throws(() => step(admin,"completed"));
  assert.equal(seller().accounts[0].wallet, item.price);
  assert.equal(seller().accounts[0].escrow, 0);
  const db = new DatabaseSync(file);
  assert.throws(() => db.exec("DELETE FROM ledger"), /immutable/);
  assert.throws(() => db.exec("UPDATE ledger SET delta=1"), /immutable/);
  db.close();
});
test("refund closes escrow and cannot be replayed", (t) => {
  const { admin, seller, finance } = setup(t);
  seller("select", { sku });
  admin("order", order);
  admin("topup",{seller:"seller",amount:seller().orders[0].cost});
  processOrder(admin,seller);
  assert.throws(()=>finance("refund",{id}));
  admin("refund",{id});
  assert.throws(() => admin("refund", { id }));
  assert.throws(() => seller("ship", { id }));
  assert.equal(seller().accounts[0].escrow, 0);
  assert.equal(seller().ledger.at(-1).book, "Refund");
});
test("withdrawal threshold, fee zero, loan freeze and external repayments", (t) => {
  const { seller, finance } = setup(t);
  const fund = (a, amount) => finance(a, { amount, seller: "seller" });
  seller("addDestination", {kind:"Bank",provider:"BCA",holder:"Ayu Demo",accountNumber:"0000001234"});
  const destination = seller().destinations[0].id;
  const withdraw = (amount) => seller("withdraw", { amount, destination });
  fund("topup", 1000000);
  assert.throws(() => withdraw(999999));
  fund("loan", 500);
  assert.throws(() => withdraw(1000000));
  fund("repay", 499);
  assert.throws(() => withdraw(1000000));
  assert.throws(() => fund("repay", 2));
  fund("repay", 1);
  withdraw(1000000);
  assert.equal(seller().accounts[0].wallet, 500);
  withdraw(500);
  assert.throws(() => withdraw(1));
});
test("evaluation thresholds, missed days caught once, no expiry", (t) => {
  assert.deepEqual(review(0, 29 * 86400000), []);
  assert.deepEqual(review(0, 30 * 86400000), [30]);
  assert.deepEqual(review(0, 60 * 86400000), [30, 60]);
  const { admin, seller, advance, login } = setup(t);
  seller("select", { sku });
  admin("order", order);
  advance(93);
  const a = login("admin");
  for (let i = 0; i < 2; i++)
    assert.deepEqual(
      a()
        .accounts.find((u) => u.name === "seller")
        .reviews.map((r) => r.days),
      [30, 60, 90],
    );
  assert.equal(a().orders[0].status, "pending_payment");
});
test("seller requests and direct admin credits remain scoped and approval is single use", (t) => {
  const { admin, seller, login } = setup(t);
  const data = { seller: "seller", amount: 500000 };
  assert.throws(() => seller("topup", data));
  assert.throws(() => seller("loan", data));
  assert.throws(() => admin("topup", { ...data, seller: "admin" }));
  admin("topup", data);
  seller("requestTopup", { amount: 200000, seller: "admin" });
  assert.equal(seller().accounts[0].wallet, 500000);
  assert.throws(() => seller("approveTopup", { id: 1 }));
  assert.throws(() => seller("requestTopup", data));
  assert.deepEqual(login("unknownshop", "register")().topups, []);
  admin("approveTopup", { id: 1, amount: 5000000 });
  assert.throws(() => admin("approveTopup", { id: 1 }));
  seller("requestTopup", data);
  admin("rejectTopup", { id: 2 });
  assert.throws(() => admin("approveTopup", { id: 2 }));
  assert.equal(seller().accounts[0].wallet, 700000);
  assert.equal(seller().ledger.length, 2);
});
test("synthetic destinations are seller scoped and withdrawal references are validated", (t) => {
  const { admin, seller, login } = setup(t);
  const data = { kind: "Bank", provider: "BCA", holder: "Ayu Demo", accountNumber: "0012345678" };
  assert.throws(() => seller("addDestination", { ...data, holder: "  " }));
  assert.throws(() => seller("addDestination", { ...data, accountNumber: "123abc" }));
  assert.throws(() => admin("addDestination", data));
  assert.throws(() => seller("addDestination", { ...data, provider: "fake" }));
  seller("addDestination", data);
  assert.throws(() => seller("addDestination", data));
  assert.equal(seller().destinations[0].last4, "5678");
  assert.equal(seller().destinations[0].accountNumber, undefined);
  const id = seller().destinations[0].id;
  const other = login("secondshop", "register");
  other("kyc",kyc);
  admin("approve", { seller: "secondshop" });
  assert.deepEqual(other().destinations, []);
  admin("topup", { seller: "secondshop", amount: 1000000 });
  assert.throws(() => other("withdraw", { amount: 1000000, destination: id }));
  other("addDestination", { ...data, kind: "E-Wallet", provider: "DANA" });
  other("withdraw", {
    amount: 1000000,
    destination: other().destinations[0].id,
  });
  assert.match(other().ledger.at(-1).ref, /DANA DEMO-/);
});
test("central admin finance actions still require a separate settlement actor", (t) => {
  const { admin, seller, finance } = setup(t);
  seller("select", { sku });
  admin("order", order);
  admin("loan", { seller: "seller", amount: 1000000 });
  admin("repay", { seller: "seller", amount: 1000000 });
  processOrder(admin,seller);
  step(admin,"shipped");
  step(admin,"in_transit");
  assert.throws(()=>step(finance,"completed"));
  step(admin,"completed");
  assert.equal(admin().orders[0].status, "completed");
  assert.notEqual(admin().orders[0].approval.by,admin().orders[0].settlement.by);
  admin("order", order);
  processOrder(admin,seller,2);
  admin("refund", { id: 2 });
  assert.equal(admin().orders[1].status, "refunded");
  admin("ticket", { id, subject: "Pengiriman" });
  assert.throws(() => seller("closeTicket", { id }));
  admin("closeTicket", { id });
  assert.ok(admin().tickets[0].closed);
});

test("customer profiles persist, validate edits and remain admin-only", t => {
  const {admin,seller,finance,restart,login} = setup(t);
  const data = {name:"Ayu Demo",city:"Bogor",postal:"01234",phone:"08000000000",email:"ayu@example.com"};
  admin("customer",data);
  admin("customer",{name:data.name,city:"Depok"});
  for (const bad of [{postal:"12"},{phone:"123"},{email:"bad"}])
    assert.throws(()=>admin("customer",{...data,id:2,...bad}));
  for(const actor of [seller,finance]){
    assert.throws(()=>actor("customer",data));
    assert.deepEqual(actor().customerProfiles,{});
  }
  restart();
  const a=login("admin");
  a("customer",{id:2,name:"Ayu QA"});
  assert.equal(a().customerProfiles[2].postal,"01234");
  assert.equal(a().customerProfiles[3].city,"Depok");
});

test("Excel batches are atomic, admin-only and require seller review", t => {
  const {admin,seller,finance} = setup(t);
  const row = {name:"Ayu Demo",phone:"080000000000",postal:"01234"};
  const data = {kind:"Customer",rows:[row,{name:"Budi",postal:"x"}]};
  for (const actor of [seller,finance]) assert.throws(()=>actor("importPeople",data));
  assert.throws(()=>admin("importPeople",data),/Baris 3/);
  assert.equal(admin().customers.length,1);
  data.rows[1].postal="12345";
  admin("importPeople",data);
  assert.throws(()=>admin("importPeople",data),/Baris 2/);
  assert.equal(admin().customerProfiles[2].postal,"01234");
  const store = {name:"Toko Demo QA",role:"seller",city:"Depok"};
  const batch = {kind:"Seller",rows:[store]};
  admin("importPeople",batch);
  assert.throws(()=>admin("importPeople",batch),/Baris 2/);
  const account = admin().accounts.find(u=>u.name===store.name);
  assert.equal(account.role,"member");
  assert.throws(()=>admin("issuePass",{seller:store.name}));
  admin("approve",{seller:store.name});
  assert.equal(admin("issuePass",{seller:store.name}).username,account.code);
});

test("simulated KYC rejects attachments and supports correction before activation", t => {
  const {admin,finance,login} = setup(t);
  const member = login("shopreview","register");
  const target = {seller:"shopreview"};
  for (const data of [{},{...kyc,type:"invalid"},{...kyc,consent:false},{...kyc,file:"abc"}])
    assert.throws(()=>member("kyc",data));
  member("kyc",kyc);
  assert.throws(()=>member("kyc",kyc));
  assert.throws(()=>finance("reviseKyc",target));
  assert.ok(finance().accounts.every(a=>!a.identity));
  admin("reviseKyc",target);
  assert.throws(()=>admin("approve",target));
  member("kyc",{...kyc,type:"Paspor"});
  assert.equal(admin().accounts.find(a=>a.name===target.seller).identity.type,"Paspor");
  admin("approve",target);
  assert.equal(member().role,"seller");
});

test("registration codes are required, reusable, admin-only and persist across restart", t => {
  const {admin,finance,seller,login,restart} = setup(t);
  const data = {registrationCode:"001234",title:"QA"};
  for (const code of ["",null,"999999",123456])
    assert.throws(()=>login("newmember","register",code),/Kode registrasi/);
  for (const user of [seller,finance]) {
    assert.equal(user().registrationCodes,undefined);
    assert.throws(()=>user("createRegistrationCode",data));
    assert.throws(()=>user("setRegistrationCode",{...data,active:false}));
  }
  admin("createRegistrationCode",data);
  assert.throws(()=>admin("createRegistrationCode",data));
  login("firstqa","register","001234");
  login("secondqa","register","001234");
  admin("setRegistrationCode",{...data,active:false});
  restart();
  assert.throws(()=>login("thirdqa","register","001234"));
  const again = login("admin");
  assert.equal(again().accounts.filter(u=>u.registrationCode==="001234").length,2);
  assert.equal(login("firstqa")().role,"member");
  again("setRegistrationCode",{...data,active:true});
  login("thirdqa","register","001234");
  assert.equal(again().accounts.filter(u=>u.registrationCode==="001234").length,3);
  assert.ok(login("finance")().accounts.every(u=>!u.registrationCode));
});

test("pending orders reserve shared inventory through restart, refund and shipping", t => {
  const {admin,seller,login,restart}=setup(t);
  seller("select",{sku});
  const other=login("otherstore","register");
  other("kyc",kyc);
  admin("approve",{seller:"otherstore"});
  other("select",{sku});
  const p=admin().products[0];
  const full={...order,items:[{sku,qty:p.stock}]};
  const next={...full,seller:"otherstore"};
  admin("order",full);
  assert.equal(admin().products[0].stock,0);
  assert.equal(other().products[0].stock,0);
  assert.throws(()=>admin("order",next),/Stok/);
  assert.throws(()=>admin("product",{...p,stock:p.stock-1}),/Stok fisik/);
  admin("topup",{seller:"seller",amount:p.stock*p.capital});
  processOrder(admin,seller);
  restart();
  const a=login("admin");
  assert.throws(()=>a("order",next),/Stok/);
  a("refund",{id:1});
  assert.equal(a().products[0].stock,p.stock);
  a("order",next);

  a("topup",{seller:"otherstore",amount:p.stock*p.capital});
  processOrder(a,login("otherstore"),2);
  step(a,"shipped",2);
  const result=a().products[0];
  assert.deepEqual([result.stock,result.physicalStock,result.reserved],[0,0,0]);
  assert.equal(a().orders.length,2);
});

test("manual and Excel customers share duplicate rules, including edited contacts", t=>{
  const {admin}=setup(t);
  const data={name:"Ayu Demo",phone:"081234567890",email:"ayu@example.com"};
  admin("customer",data);
  admin("customer",{...data,id:2});
  for (const duplicate of [{name:"B",phone:"+62 812-34567890"},{name:"C",email:"AYU@example.com"}]) {
    assert.throws(()=>admin("customer",duplicate),/terdaftar/);
    assert.throws(()=>admin("customer",{id:1,...duplicate}),/terdaftar/);
    assert.throws(()=>admin("importPeople",{kind:"Customer",rows:[duplicate]}),/terdaftar/);
  }
  assert.equal(admin().customers.length,2);
});

test("withdrawal requires a registered destination even for the first payout", t=>{
  const {admin,seller}=setup(t);
  admin("topup",{seller:"seller",amount:1000000});
  assert.throws(()=>seller("withdraw",{amount:1000000}),/rekening/);
  assert.equal(seller().accounts[0].wallet,1000000);
  assert.equal(seller().ledger.length,1);
});

test("standard shipping fees are locked, refunded in full and excluded from seller proceeds", t=>{
  const {admin,seller,finance,restart,login}=setup(t);
  const p=admin().products[0];
  admin("product",{...p,price:151175});
  seller("select",{sku});
  admin("order",{...order,delivery:{shipping:0},buyerTotal:1});
  const snapshot=admin().orders[0];
  assert.equal(snapshot.buyerTotal,175775);
  assert.deepEqual(snapshot.delivery,{service:"Pengiriman Standar",shipping:22500,protection:1100,application:1000});
  admin("product",{...p,price:120000});
  admin("topup",{seller:"seller",amount:p.capital});
  processOrder(admin,seller);
  assert.equal(seller().accounts[0].escrow,151175);
  assert.throws(()=>seller("ship",{id}));
  assert.equal(admin().orders[0].waybill,undefined);
  step(admin,"shipped");
  const receipt=seller().orders[0].waybill;
  assert.match(receipt.number,/^MPT-SIM-/);
  assert.throws(()=>seller("ship",{id}));
  step(admin,"in_transit");
  step(admin,"completed");
  assert.equal(seller().accounts[0].wallet,151175);
  admin("order",order);
  processOrder(admin,seller,2);
  admin("refund",{id:2});
  const refunded=admin().ledger.filter(l=>Number(l.ref)===2);
  assert.equal(refunded.at(-1).delta,144600);
  for(const book of ["Escrow","Shipping","TransitInsurance","ApplicationFee"])
    assert.equal(refunded.filter(l=>l.book===book).reduce((n,l)=>n+l.delta,0),0);
  restart();
  const saved=login("seller")().orders;
  assert.deepEqual(saved[0].waybill,receipt);
  assert.equal(saved[0].buyerTotal,175775);
  assert.equal(saved[1].waybill,undefined);
});

test("seller confirmation checks available wallet without capturing funds before payment", t=>{
  const {seller,admin,finance,login,restart}=setup(t);
  seller("select",{sku});
  admin("order",order);
  admin("order",order);
  const cost=seller().orders[0].cost;
  const other=login("otherqa","register");
  other("kyc",kyc);
  admin("approve",{seller:"otherqa"});
  for(const actor of [admin,finance,other]) assert.throws(()=>actor("confirmOrder",{id}));
  admin("topup",{seller:"seller",amount:cost-1});
  assert.throws(()=>seller("confirmOrder",{id}),/Saldo toko tidak mencukupi/);
  assert.equal(seller().orders[0].sellerConfirmedAt,undefined);
  admin("topup",{seller:"seller",amount:1});
  seller("confirmOrder",{id});
  assert.throws(()=>seller("confirmOrder",{id}));
  assert.throws(()=>seller("ship",{id}));
  restart();
  const s=login("seller"), a=login("admin");
  assert.ok(s().orders[0].sellerConfirmedAt);
  assert.equal(s().orders[0].status,"confirmed_by_seller");
  assert.equal(s().accounts[0].wallet,cost);
  step(a,"processing");
  processOrder(a,s,2);
  step(a,"shipped",2);
  const before=s();
  assert.throws(()=>step(a,"shipped"),/Saldo toko tidak mencukupi/);
  assert.deepEqual(s().ledger,before.ledger);
  assert.equal(s().orders[0].waybill,undefined);
  assert.equal(s().orders[0].status,"processing");
  a("topup",{seller:"seller",amount:cost});
  step(a,"shipped");
  assert.equal(s().accounts[0].wallet,0);
  assert.ok(s().orders[0].waybill);
});

test("delivery approval releases escrow exactly once after shipment and journal approval", t=>{
  const {admin,finance,seller,login,restart}=setup(t);
  seller("select",{sku});
  admin("order",order);
  const {cost,sale}=seller().orders[0];
  const before=admin().revision;
  assert.deepEqual(admin("state",{ifRevision:before}),{unchanged:true});
  assert.throws(()=>step(admin,"processing"));
  admin("topup",{seller:"seller",amount:cost});
  seller("confirmOrder",{id});
  assert.equal(admin("state",{ifRevision:before}).orders[0].status,"confirmed_by_seller");
  for (const actor of [seller,finance]) assert.throws(()=>step(actor,"processing"));
  assert.throws(()=>step(admin,"shipped"));
  step(admin,"processing");
  assert.throws(()=>step(admin,"processing"));
  step(admin,"shipped");
  assert.throws(()=>step(admin,"completed"));
  step(admin,"in_transit");
  for (const actor of [seller,finance]) assert.throws(()=>step(actor,"completed"));
  assert.throws(()=>step(admin,"processing"));
  const held=seller();
  assert.equal(held.accounts[0].wallet,0);
  assert.equal(held.accounts[0].escrow,sale);
  admin("updateOrderStatus",{id,status:"completed",amount:1,seller:"other"});
  restart();
  const a=login("admin"),s=login("seller")();
  assert.throws(()=>step(a,"completed"));
  assert.throws(()=>step(a,"shipped"));
  assert.throws(()=>a("settle",{id}));
  assert.equal(s.accounts[0].wallet,sale);
  assert.equal(s.accounts[0].escrow,0);
  assert.equal(s.orders[0].status,"completed");
  assert.equal(s.orders[0].is_settled,true);
  assert.equal(s.orders[0].receipt.by,"admin");
  assert.equal(s.orders[0].approval.by,"admin");
  assert.equal(s.orders[0].settlement.by,"SYSTEM_SETTLEMENT");
  assert.equal(s.ledger.filter(l=>l.book==="Wallet" && l.delta===sale).length,1);
});

test("failed wallet insert rolls back status, journal and escrow debit together", t=>{
  const {admin,seller,file}=setup(t);
  seller("select",{sku});
  admin("order",order);
  admin("topup",{seller:"seller",amount:seller().orders[0].cost});
  processOrder(admin,seller);
  step(admin,"shipped");
  step(admin,"in_transit");
  const previous=admin();
  const db=new DatabaseSync(file);
  db.exec("CREATE TRIGGER fail_credit BEFORE INSERT ON ledger WHEN NEW.book='Wallet' BEGIN SELECT RAISE(ABORT,'forced failure'); END");
  assert.throws(()=>step(admin,"completed"),/forced failure/);
  assert.deepEqual(admin().orders,previous.orders);
  assert.deepEqual(admin().ledger,previous.ledger);
  db.exec("DROP TRIGGER fail_credit");
  db.close();
  step(admin,"completed");
  assert.ok(admin().orders[0].is_settled);
});

test("legacy paid order retains captured funds and does not replay payment", t=>{
  const {admin,seller,file}=setup(t);
  seller("select",{sku});
  admin("order",order);
  admin("topup",{seller:"seller",amount:seller().orders[0].cost});
  processOrder(admin,seller);
  const before=admin().ledger;
  const db=new DatabaseSync(file);
  db.exec("UPDATE state SET data=json_set(data,'$.orders[0].status','PAID')");
  db.close();
  assert.equal(admin().orders[0].status,"processing");
  assert.throws(()=>step(admin,"processing"));
  assert.deepEqual(admin().ledger,before);
  step(admin,"shipped");
  step(admin,"in_transit");
  step(admin,"completed");
  assert.equal(seller().accounts[0].wallet,seller().orders[0].sale);
});
