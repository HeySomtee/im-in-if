import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store, Conflict, Denied } from "../src/server/store.ts";
import { FiberService } from "../src/payments/service.ts";
import { Negotiation } from "../src/server/negotiation.ts";
import { tradeAudience, tradeInbox } from "../src/server/trade-inbox.ts";

function fixture() {
  const store = new Store(":memory:"), negotiation = new Negotiation(store);
  const room = store.createRoom("Stationery").id;
  const post = (actor: string, give: string, n: number, need: string, m: number, where = room) =>
    store.publish(actor, { room: where, name: give, give: [{resource: give, quantity: n}], need: [{resource: need, quantity: m}] });
  const inbox = (actor: string, where?: string) => tradeInbox(store, negotiation, actor, where);
  return { store, negotiation, room, post, inbox };
}
test("an existing one-item gap reaches both owners, only its owner can change it and each must still approve", t => {
  const {store, negotiation, room, post, inbox} = fixture(); t.after(() => store.db.close());
  const a = post("paper", "notebook", 2, "pen", 1), b = post("ink", "pen", 1, "notebooks", 3);
  store.db.exec("DELETE FROM review_members"); store.backfillTradeReviews(); store.backfillTradeReviews();
  const change = inbox("paper",room).items[0];
  assert.equal(change.state,"change"); assert.deepEqual(change.change?.after, {resource:"notebooks",quantity:3});
  assert.deepEqual(tradeAudience(store,"ink","/api/orders",{},b),new Set(["ink","paper"]));
  assert.equal(inbox("ink").items[0].state,"waiting-change"); assert.equal(inbox("visitor",room).total,0);
  const input = {requestId:randomUUID(), owner:a.id, peer:b.id, quantity:3, resource:"notebooks"};
  assert.throws(() => negotiation.adjust("ink",input),Denied);
  assert.throws(() => negotiation.adjust("paper",{...input,quantity:4}),Conflict);
  const updated = negotiation.adjust("paper",input); assert.deepEqual(negotiation.adjust("paper",input),updated);
  assert.throws(() => negotiation.adjust("paper",{...input,requestId:randomUUID()}),Conflict);
  assert.equal(store.db.prepare("SELECT state FROM offers WHERE id=?").get(a.id)?.state,"withdrawn");
  for (const actor of ["paper","ink"]) { assert.equal(inbox(actor).items[0].fit,updated.fit); assert.equal(inbox(actor).items[0].state,"review"); }
  assert.deepEqual(store.voters(updated.fit),[]);
  store.approve("paper",updated.fit); assert.equal(inbox("paper").items[0].state,"approved"); assert.equal(inbox("ink").items[0].state,"review");
  store.approve("ink",updated.fit); for (const actor of ["paper","ink"]) assert.equal(inbox(actor).items[0].state,"agreement");
});
test("directed counteroffers are delivered across member rooms, including previous proposals and declined or stale revisions", t => {
  const {store, negotiation, room, post, inbox} = fixture(); t.after(() => store.db.close());
  const otherRoom=store.createRoom("Workshop").id;
  const a=post("maker","clay",2,"kiln hour",1), b=post("studio","kiln hour",1,"clay",3,otherRoom);
  const opening=negotiation.share("studio",{requestId:randomUUID(),room:otherRoom,title:"Ceramic exchange",members:[a.id,b.id]});
  assert.equal(inbox("studio").items[0].state,"sent"); assert.equal(inbox("maker",room).items[0].opening,opening.id);
  const propose=()=>negotiation.counter("studio",{requestId:randomUUID(),version:1,id:opening.id,target:a.id,give:[{resource:"clay",quantity:3}],need:a.need});
  const first=propose();assert.equal(inbox("maker").items[0].counter,first.id);assert.equal(inbox("studio").items[0].state,"waiting-counter");
  negotiation.respond("maker",{requestId:randomUUID(),counter:first.id,version:1,accept:false});
  assert.equal(inbox("studio").items[0].state,"declined");
  const second=propose();negotiation.respond("maker",{requestId:randomUUID(),counter:second.id,version:1,accept:true});
  const revised=inbox("maker").items[0];assert.equal(revised.state,"review");assert.equal(inbox("studio",otherRoom).items[0].fit,revised.fit);
  assert.equal(inbox("visitor",room).total,0);assert.equal(inbox("maker").attention,1);
  store.withdraw("studio",b.id);assert.equal(inbox("maker").total,0);
});
test("money, distinct units and another room never get automatic term-change prompts", t=>{
  for (const [give,n,need,m,otherRoom] of [["glass",2,"glasses",3,false],["usd cent",2,"usd cent",3,false],["CKB",20,"CKB",30,false],["notebook",2,"notebooks",3,true]] as const) {
    const {store,post,inbox}=fixture(); t.after(()=>store.db.close());
    post("one",give,n,"pen",1);post("two","pen",1,need,m,otherRoom?store.createRoom("Elsewhere").id:undefined);
    assert.equal(inbox("one").items.some(item=>item.state==="change"),false);
  }
});
test("verified multi-person Fits reach all owners across search pages",t=>{
  const {store,post,inbox}=fixture();t.after(()=>store.db.close());
  post("one","book",1,"pen",1);post("two","pen",1,"ink",1);post("three","ink",1,"book",1);
  for(let i=0;i<36;i++)post("one","unrelated "+i,1,"unavailable "+i,1);
  const [first,second,third]=["one","two","three"].map(actor=>inbox(actor).items[0]);
  assert.equal(first.state,"review");assert.equal(second.fit,first.fit);assert.equal(third.fit,first.fit);
  assert.equal(inbox("reader").total,0);
});

test("a public counterauthor can see their own pending reply but cannot receive a participant's agreement", t => {
  const { store, negotiation, post, inbox, room } = fixture(); t.after(() => store.db.close());
  const a=post("owner","print",2,"frame",1), b=post("gallerist","frame",1,"print",3);
  const {id}=negotiation.share("gallerist",{room,title:"Gallery",members:[a.id,b.id],requestId:randomUUID()});
  const counter=negotiation.counter("neighbour",{requestId:randomUUID(),id,version:1,target:a.id,give:[{resource:"print",quantity:3}],need:a.need});
  assert.equal(inbox("neighbour").items[0].state,"waiting-counter");
  assert.equal(inbox("neighbour").items[0].fit,undefined);
  negotiation.respond("owner",{requestId:randomUUID(),counter:counter.id,version:1,accept:true});
  const fit=inbox("owner").items[0].fit!;
  assert.equal(inbox("neighbour").total,0);store.approve("owner",fit);store.approve("gallerist",fit);
  assert.equal(inbox("neighbour").total,0);
});

test("an agreed barter stays in both inboxes until both people confirm handover", t => {
  const {store, negotiation, room, post, inbox} = fixture();
  t.after(() => store.db.close());
  const payments = new FiberService(store, null);
  post("paper", "notebooks", 3, "pen", 1);
  post("ink", "pen", 1, "notebooks", 3);
  const fit = inbox("paper", room).items[0].fit!;
  const active = (actor: string) => tradeInbox(store, negotiation, actor, room, 0, id => payments.isArchived(actor, id));
  store.approve("paper", fit);
  store.approve("ink", fit);
  payments.confirmHandover("paper", fit);
  assert.equal(active("ink").items[0]?.state, "agreement");
  assert.equal(active("paper").total, 1);
  payments.confirmHandover("ink", fit);
  for (const owner of ["paper", "ink"]) {
    assert.equal(active(owner).total, 0);
    assert.equal(payments.isArchived(owner, fit), true);
  }
  assert.equal(active("outside").total, 0);
});
