const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui=fs.readFileSync('demo/retail-ui.js','utf8');
const app=fs.readFileSync('demo/app.js','utf8');
const importer=fs.readFileSync('demo/product-import.js','utf8');
test('shopping enhancements do not bypass order rules',()=>{assert.match(ui,/const cart=new Map/);assert.doesNotMatch(ui,/orders\.push\(/);assert.doesNotMatch(ui,/processOrder\(/);assert.match(app,/processOrder\(o,products,balance\)/);});
test('import storage schema remains identical',()=>{assert.match(importer,/marketplace-admin-catalog-v1/);assert.match(ui,/localStorage\.setItem\(KEY/);assert.match(ui,/validateProducts\(/);});
test('storefront has cart, search, product management and responsive hooks',()=>{for(const k of ['ui-search-form','ui-cart-items','ui-mobile','retail-editor','retail-photo','ui-operations'])assert.ok(ui.includes(k));});