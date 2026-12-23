const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {demoSeed,productPhoto} = require('../demo/product-import.js');

test('each seeded SKU has a distinct local WebP photo', () => {
  const sources = demoSeed.map(productPhoto);
  assert.equal(new Set(sources).size, demoSeed.length);
  for (const path of sources) {
    assert.match(path, /^assets\/products\/DEMO-\d+\.webp$/);
    assert.equal(fs.readFileSync('demo/'+path).toString('ascii',8,12),'WEBP');
  }
});
test('custom photos take priority and reused SKUs do not inherit unrelated imagery', () => {
  const image = 'https://example.org/product.jpg';
  assert.equal(productPhoto({...demoSeed[0], image}), image);
  assert.equal(productPhoto({...demoSeed[0], name:'Other product'}), '');
});
