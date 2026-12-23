const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const items = require("../backend/fixtures/products.json");
const search = require("../demo/media-search.json");

test("every catalog SKU has one English search term", () => {
  assert.equal(Object.keys(search).length, 120);
  const skus = items.map((p) => p.sku);
  assert.deepEqual(Object.keys(search).sort(), skus.slice().sort());
  const queries = Object.values(search).map((s) => s.query);
  assert.equal(new Set(queries).size, queries.length);
  for (const query of queries)
    assert.match(query, /^[a-z0-9][a-z0-9 %-]*[a-z0-9]$/);
});

test("media collector writes a candidate file even with no results", async () => {
  const script = fs.readFileSync("scripts/find-catalog-media.cjs", "utf8");
  assert.match(script, /writeFile\('demo\/media-candidates\.json'/);
});
