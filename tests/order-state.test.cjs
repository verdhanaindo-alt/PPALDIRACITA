const {test}=require('node:test');const assert=require('node:assert/strict');const {orderStates,isNormalTransition}=require('../dist/order-state.js');
test('all normal adjacent transitions',()=>{for(let i=0;i<orderStates.length-1;i++)assert.equal(isNormalTransition(orderStates[i],orderStates[i+1]),true)});
test('no skipping, reversing or repeating',()=>{for(let i=0;i<orderStates.length;i++)for(let j=0;j<orderStates.length;j++)assert.equal(isNormalTransition(orderStates[i],orderStates[j]),j===i+1)});
