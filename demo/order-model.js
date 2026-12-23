'use strict';
function processOrder(order, products, balance) {
  if (!order || order.status !== 'PAID') throw new Error('Order belum dibayar atau sudah diproses');
  if (!Array.isArray(order.items) || !order.items.length) throw new Error('Order kosong');
  const quantities = new Map(); let debit=0;
  for(const item of order.items){
    if(!Number.isSafeInteger(item.qty)||item.qty<1||!Number.isSafeInteger(item.capital)||item.capital<0||!products[item.p]) throw new Error('Item tidak valid');
    quantities.set(item.p,(quantities.get(item.p)||0)+item.qty);
    debit+=item.qty*item.capital;
  }
  if(!Number.isSafeInteger(debit)||debit>balance) throw new Error('Saldo tidak cukup');
  for(const [p,qty] of quantities) if(products[p].stock<qty) throw new Error('Stok tidak cukup');
  for(const [p,qty] of quantities) products[p].stock-=qty;
  order.status='PROCESSING'; return balance-debit;
}
function createDemoOrder(items,products,id){if(!Array.isArray(items)||!items.length)throw Error('Keranjang kosong');const seen=new Set();let total=0;for(const i of items){const p=products[i.p];if(!p||seen.has(i.p)||!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>p.stock||i.capital!==p.capital||i.price!==p.price)throw Error('Stok atau harga berubah');seen.add(i.p);total+=i.qty*i.price;}if(!Number.isSafeInteger(total))throw Error('Total tidak valid');return {id,p:items[0].p,items:items.map(i=>({...i})),status:'WAITING_PAYMENT'};}
if(typeof module!=='undefined') module.exports={processOrder,createDemoOrder};
