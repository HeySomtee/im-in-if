import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { preparedOffers, preparedRooms } from '../src/server/examples.ts';
import { verifyFit } from '../src/matching/search.ts';
import { Store, Denied } from '../src/server/store.ts';

test('app defaults create both usable rooms with labeled isolated examples and no duplicates', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  store.ensureDefaultRooms();
  store.ensureDefaultRooms();
  assert.deepEqual(store.listRooms().items.map(room => [room.id, room.name, room.offerCount]).sort(), [
    ['concert', 'Saturday at the hall', 3],
    ['exchange', 'Laptop exchange', 5],
  ]);
  assert.equal(store.listRooms({ q: 'laptop' }).total, 1);
  assert.equal(store.listRooms({ q: 'Saturday' }).total, 1);
  assert.equal(store.snapshot('visitor').orders.length, 0);
  assert.equal(Number(store.db.prepare('SELECT count(*) n FROM offers').get()!.n), 8);
  for (const room of ['exchange', 'concert']) {
    const offer = store.publish(`owner-${room}`, { room, name: 'My own conditions', give: [{ resource: 'time', quantity: 1 }], need: [{ resource: 'help', quantity: 1 }] });
    assert.ok(store.snapshot(`owner-${room}`, room).page.ids.includes(offer.id));
    assert.deepEqual(store.snapshot(`owner-${room}`, room, undefined, {mine:true}).page.ids, [offer.id]);
    assert.equal(store.listRooms().items.find(item => item.id === room)!.offerCount, room === 'exchange' ? 6 : 4);
  }
});

test('default room migration and restarts preserve user data while keeping legacy sample offers hidden', t => {
  const directory = mkdtempSync(join(tmpdir(), 'if-default-rooms-'));
  const file = join(directory, 'board.db');
  let store = new Store(file, true);
  t.after(() => {
    store.db.close();
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    rmSync(directory, { recursive: true, force: true });
  });
  const sampleCount = Number(store.db.prepare('SELECT count(*) n FROM offers').get()!.n);
  assert.ok(sampleCount > 0);
  const custom = store.createRoom('Community workshop', { description: 'Existing user room' });
  store.db.prepare('UPDATE rooms SET name=?,description=? WHERE id=?').run('Local laptop group', 'Keep this description', 'exchange');
  store.ensureDefaultRooms();
  const offer = store.publish('real-owner', { room: 'exchange', name: 'My actual offer', give: [{ resource: 'copper', quantity: 1 }], need: [{ resource: 'steel', quantity: 1 }] });
  store.db.close();
  store = new Store(file);
  assert.equal(store.listRooms().total, 3, "other store readers must not hide initialized defaults");
  store.ensureDefaultRooms();
  store.ensureDefaultRooms();
  assert.equal(store.listRooms().total, 3);
  assert.equal(store.room('exchange').name, 'Local laptop group');
  assert.equal(store.room('exchange').description, 'Keep this description');
  assert.equal(store.room('concert').name, 'Saturday at the hall');
  assert.equal(store.room(custom.id).description, 'Existing user room');
  assert.deepEqual(store.snapshot('real-owner', 'exchange', undefined, {mine:true}).page.ids, [offer.id]);
  assert.equal(store.snapshot('visitor', 'concert').page.total, 3);
  assert.equal(Number(store.db.prepare('SELECT count(*) n FROM offers').get()!.n), sampleCount + 9);
});


test('each prepared proposal has a real gap; its last contribution completes a verifiable isolated Fit', t => {
 const store=new Store(':memory:'); t.after(()=>store.db.close()); store.ensureDefaultRooms();
 for(const room of ['exchange','concert']) {
  const config=preparedRooms[room];
  assert.equal(store.snapshot('visitor',room,config.initialProposal).proposal,null);
  const complete=store.snapshot('visitor',room,[...config.initialProposal,config.contribution]).proposal!;
  assert.ok(complete);
  assert.deepEqual(complete, {...verifyFit(preparedOffers.filter(o=>o.room===room))!,voters:[]});
  assert.throws(()=>store.approve('visitor',complete.id),Denied);
  assert.throws(()=>store.approve(`sample-${config.contribution}`,complete.id),Denied);
  assert.equal(store.snapshot('visitor',undefined,complete.orders).proposal,null);
  assert.equal(store.snapshot('visitor',undefined,undefined,{personal:true}).fits.length,0);
  if(room==='exchange') {assert.equal(complete.fee!.gross,1210e8);assert.equal(complete.fee!.net,1200e8);assert.equal(complete.fee!.amount,10e8);}
  else assert.equal(complete.fee,undefined);
 }
 const real=store.publish('real',{room:'exchange',name:'Real dock offer',give:[{resource:'CKB',quantity:60}],need:[{resource:'usb-c dock',quantity:1}]});
 assert.equal(store.snapshot('real','exchange',[...preparedRooms.exchange.initialProposal,real.id]).proposal,null);
 assert.equal(store.snapshot('real','exchange',undefined,{mine:true}).fits.length,0);
 assert.equal(store.snapshot('real',undefined,undefined,{personal:true}).orders.some(o=>o.actor.startsWith('sample-')),false);
});
