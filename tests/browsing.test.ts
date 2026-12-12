import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Store, Conflict, NotFound } from '../src/server/store.ts';
import { InputError } from '../src/matching/model.ts';

test('bare stores are empty and legacy sample records remain preserved but hidden', t => {
  const fresh = new Store(':memory:'); t.after(() => fresh.db.close());
  assert.equal(fresh.listRooms().total, 0); assert.equal(fresh.snapshot('owner').page.total, 0);
  const old = new Store(':memory:', true); t.after(() => old.db.close());
  const records = Number(old.db.prepare('SELECT count(*) n FROM offers').get()!.n);
  assert.ok(records > 0); assert.equal(old.listRooms().total, 0); assert.equal(old.snapshot('owner').orders.length, 0);
  assert.throws(() => old.room('exchange'), NotFound);
  // Simulate genuine user content created in an earlier seeded installation.
  old.db.prepare('INSERT INTO offers(id,room,actor,name,terms) VALUES(?,?,?,?,?)').run('real-if', 'exchange', 'real-owner', 'My actual offer', JSON.stringify({ give: [{ resource: 'copper', quantity: 1 }], need: [{ resource: 'steel', quantity: 1 }], from: null, until: null }));
  assert.equal(old.listRooms().total, 1); assert.equal(old.listRooms().items[0].offerCount, 1);
  assert.deepEqual(old.snapshot('real-owner','exchange').page.ids, ['real-if']);
  assert.equal(Number(old.db.prepare('SELECT count(*) n FROM offers').get()!.n), records + 1);
});
test('500 rooms are searched and paginated without duplicates, wildcard surprises or an unbounded response', t => {
  const db = new Store(':memory:'); t.after(() => db.db.close());
  for (let i=0;i<500;i++) db.createRoom(`Workshop ${String(i).padStart(3,'0')}`, { description: i===379 ? 'Reclaimed brass in Lagos' : '' });
  const seen=new Set<string>();
  for(let offset=0;offset<500;offset+=20){const page=db.listRooms({offset});assert.equal(page.total,500);assert.equal(page.items.length,20);page.items.forEach(r=>{assert.ok(!seen.has(r.id));seen.add(r.id);});}
  assert.equal(seen.size,500); assert.equal(db.listRooms({q:'LAGOS'}).items[0].name,'Workshop 379');
  assert.equal(db.listRooms({q:'%'}).total,0); assert.equal(db.listRooms({offset:500}).items.length,0);
  for(const query of [{offset:-1},{offset:NaN},{limit:500},{q:'x'.repeat(81)}])assert.throws(()=>db.listRooms(query),InputError);
});
test('500 offers stay bounded, searches span all pages and exact cross-room proposals remain reviewable', t => {
  const db = new Store(':memory:'); t.after(() => db.db.close());
  const room=db.createRoom('Hundreds of offers').id, other=db.createRoom('Other exchange').id;
  for(let i=0;i<500;i++) db.publish(`actor-${i}`,{room,name:`Offer ${String(i).padStart(3,'0')}`,give:[{resource:`material ${i}`,quantity:1}],need:[{resource:`tool ${i}`,quantity:1}]});
  const a=db.snapshot('actor-7',room,undefined,{q:'Offer 007',matches:false}).orders[0];
  const b=db.publish('partner',{room:other,name:'Matching tool',give:[{resource:'tool 7',quantity:1}],need:[{resource:'material 7',quantity:1}]});
  const page=db.snapshot('actor-7',room);
  assert.equal(page.page.total,500);assert.equal(page.page.ids.length,24);assert.ok(page.orders.length<=200);assert.ok(page.rooms.length<=3);
  assert.equal(db.snapshot('actor-7',room,undefined,{mine:true}).page.total,1);
  for(const q of ['give','need','from','until']) assert.equal(db.snapshot('actor-7',room,undefined,{q,matches:false}).page.total,0);
  assert.ok(db.snapshot('actor-7',room,undefined,{q:'material 7',matches:false}).page.total>0);
  const found=db.snapshot('actor-7',room,undefined,{q:'Offer 007'});assert.equal(found.page.total,1);assert.ok(found.fits.some(f=>f.orders.includes(b.id)));
  const exact=db.snapshot('actor-7',room,[a.id,b.id],{offset:480});assert.ok(exact.proposal);assert.equal(exact.proposal!.orders.length,2);assert.equal(exact.page.ids.length,20);
  db.approve('actor-7',exact.proposal!.id);db.approve('partner',exact.proposal!.id);
  const agreed=db.snapshot('actor-7',room,[a.id,b.id],{agreementOffset:100,matches:false});assert.equal(agreed.agreements.length,0);assert.equal(agreed.selectedAgreement!.fit.id,exact.proposal!.id);
  assert.equal(db.snapshot('actor-7',room,undefined,{mine:true}).page.total,0);
});
test('room retries recover the same result and reject reuse for changed content', t => {
  const db=new Store(':memory:');t.after(()=>db.db.close());
  const options={actor:'owner',requestId:'create-room',description:'An independent exchange'};
  const room=db.createRoom('Repair',options);
  assert.equal(db.createRoom('Repair',options).id,room.id);assert.equal(db.listRooms().total,1);
  assert.throws(()=>db.createRoom('Different',options),Conflict);
  const other = db.createRoom('Repair',{...options,actor:'another'});
  assert.notEqual(other.id,room.id);
  const empty = db.createRoom('Paper swap',{actor:'owner'});
  assert.deepEqual(db.listRooms({createdBy:'owner',q:'Paper'}).items.map(r=>r.id),[empty.id]);
  assert.equal(db.listRooms({createdBy:'owner',limit:1}).total,2);
  assert.deepEqual(db.listRooms({createdBy:'another'}).items.map(r=>r.id),[other.id]);
  assert.equal(db.listRooms({createdBy:'visitor'}).total,0);
});
