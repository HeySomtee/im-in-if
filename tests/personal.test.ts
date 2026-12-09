import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Store} from '../src/server/store.ts';

test('personal activity includes only owned open IFs and participating agreements, with counterpart terms', t => {
 const store=new Store(':memory:');t.after(()=>store.db.close());
 const room=store.createRoom('Personal journey').id;
 const offer=(actor:string,name:string,give:string,need:string)=>store.publish(actor,{room,name,give:[{resource:give,quantity:1}],need:[{resource:need,quantity:1}]});
 const mine=offer('me','My pottery','pot','clay'), other=offer('you','Your clay','clay','pot');
 offer('stranger','Unrelated','books','shelves');
 const before=store.snapshot('me',undefined,undefined,{personal:true});
 assert.deepEqual(before.page.ids,[mine.id]); assert.equal(before.fits.length,1);
 assert.ok(before.orders.some(o=>o.id===other.id));
 assert.equal(store.snapshot('me',undefined,undefined,{personal:true,q:'unrelated'}).page.total,0);
 for(const actor of ['me','you'])store.approve(actor,before.fits[0].id);
 assert.equal(store.snapshot('me',undefined,undefined,{personal:true}).agreements.length,1);
 assert.equal(store.snapshot('you',undefined,undefined,{personal:true}).agreements.length,1);
 assert.equal(store.snapshot('stranger',undefined,undefined,{personal:true}).agreements.length,0);
 assert.equal(store.snapshot('stranger').agreements.length,1);
 assert.equal(store.snapshot('me',undefined,undefined,{personal:true}).page.total,0);
});
