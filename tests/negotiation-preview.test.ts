import test from 'node:test';
import assert from 'node:assert/strict';
import { counteroffers, initialTerms, previewProviders, quoteAmounts } from '../src/app/negotiation-preview-model.ts';
import { CKB_RESOURCE } from '../src/matching/fee.ts';
test('counteroffers protect the net minimum and include the 10 CKB fee',()=>{
 const result=counteroffers(initialTerms);assert.equal(result.gap,10);assert.deepEqual(result.options.map(o=>o.id),['provider','sam']);
 for(const option of result.options){const total=option.fit!.transfers.filter(t=>t.to==='jules'&&t.resource===CKB_RESOURCE).reduce((n,t)=>n+t.quantity,0);assert.equal(total,1210e8);assert.equal(option.fit!.fee!.amount,10e8);}
});
test('hard limits remove infeasible options; lowering a minimum needs explicit permission',()=>{
 assert.equal(counteroffers({...initialTerms,minimum:1400}).options.length,0);
 const flexible=counteroffers({...initialTerms,minimum:1400,flexible:true});assert.deepEqual(flexible.options.map(o=>o.id),['minimum']);
 assert.equal(flexible.options[0].orders.find(o=>o.id==='jules')!.need[0].quantity,1190e8);
 assert.deepEqual(counteroffers({...initialTerms,shop:60}).options.map(o=>o.id),['current']);
});
test('provider quote accounts for inventory, spread and recipient success fee',()=>{
 const q=quoteAmounts(previewProviders[0],12);assert.deepEqual(q,{principal:1200,spread:20,fee:10,gross:1230,net:1220,available:true});
 assert.equal(quoteAmounts(previewProviders[2],12).available,false);assert.equal(quoteAmounts(previewProviders[0],1.5).available,false);
});
