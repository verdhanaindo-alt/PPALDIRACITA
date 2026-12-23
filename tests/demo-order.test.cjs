const {test}=require('node:test');const assert=require('node:assert/strict');const {processOrder}=require('../demo/order-model.js');
const fixture=()=>({products:[{stock:3},{stock:2}],order:{status:'PAID',items:[{p:0,qty:2,capital:100},{p:1,qty:1,capital:50}]}});
test('debits snapshot capital and stock once',()=>{const {products,order}=fixture();assert.equal(processOrder(order,products,500),250);assert.deepEqual(products.map(p=>p.stock),[1,1]);assert.throws(()=>processOrder(order,products,250));});
test('insufficient stock leaves every item unchanged',()=>{const {products,order}=fixture();order.items[1].qty=3;assert.throws(()=>processOrder(order,products,500));assert.deepEqual(products.map(p=>p.stock),[3,2]);assert.equal(order.status,'PAID');});
test('insufficient funds leaves stock unchanged',()=>{const {products,order}=fixture();assert.throws(()=>processOrder(order,products,249));assert.deepEqual(products.map(p=>p.stock),[3,2]);});
test('duplicate item quantities cannot oversell',()=>{const {products,order}=fixture();order.items.push({p:0,qty:2,capital:100});assert.throws(()=>processOrder(order,products,1000));assert.equal(products[0].stock,3);});
