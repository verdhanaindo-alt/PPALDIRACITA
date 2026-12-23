"use strict";
const products = require("./fixtures/products.json");
const vouchers = require("./fixtures/vouchers.json");
const sellers = require("./fixtures/sellers.json");
const { validateProducts } = require("../demo/product-import.js");

function applyWorkbook(state, now) {
  if (state.workbookVersion >= 2) return;
  seedOriginalWorkbook(state, now);
  const existing = new Set(state.products.map(p => p.sku));
  for (const p of validateProducts(vouchers)) {
    if (existing.has(p.sku)) continue;
    state.products.push({
      ...p,
      warehouse: 1,
      source: "IMPORT_EXCEL",
      estimatedProfit: p.price - p.capital,
      marginPct: 100 * (p.price - p.capital) / p.capital,
    });
  }
  state.workbookVersion = 2;
}

function seedOriginalWorkbook(state, now) {
  if (state.workbookVersion >= 1) return;
  const codes = new Set(state.users.map((u) => u.code));
  const names = new Set(state.users.map((u) => u.name));
  for (const record of sellers) {
    if (codes.has(record.code)) continue;
    if (names.has(record.store)) throw Error("Duplicate imported store");
    const role =
      record.status === "NONAKTIF"
        ? "inactive"
        : record.verification === "TERVERIFIKASI"
          ? "seller"
          : "member";
    state.users.push({
      ...record,
      name: record.store,
      role,
      last: now,
      shop: [],
      reviews: [],
      kyc: record.verification === "BELUM_VERIFIKASI" ? null : record.code,
    });
    codes.add(record.code);
    names.add(record.store);
  }
  const existing = new Set(state.products.map((p) => p.sku));
  const rows = validateProducts(products);
  for (const [i, p] of rows.entries()) {
    if (existing.has(p.sku)) continue;
    const { weightGrams, marginPct, estimatedProfit } = products[i];
    state.products.push({
      ...p,
      warehouse: 1,
      weightGrams,
      marginPct,
      estimatedProfit,
      source: "IMPORT_EXCEL",
    });
  }
  state.workbookVersion = 1;
}
module.exports = { applyWorkbook };
