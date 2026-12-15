import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, Denied, NotFound } from "../src/server/store.ts";
import { OfferTranslations } from "../src/ai/offer-translation.ts";
import type { JsonModel } from "../src/ai/models.ts";

const receipt={provider:"OpenAI" as const,model:"fixture",inputTokens:1,outputTokens:1,fallback:false};
test("viewer translations preserve original terms, are cached, and check access for each reader", async t => {
  const store=new Store(":memory:"); t.after(()=>store.db.close());
  const room=store.createRoom("Papelería").id;
  const order=store.publish("author",{room,name:"5 libros por 50 bolígrafos",give:[{resource:"libros",quantity:5}],need:[{resource:"bolígrafos",quantity:50}]});
  let calls=0;
  const model:JsonModel={configured:true,complete:async(_instruction,input)=>{
    calls++;
    assert.deepEqual(input,{language:"en",labels:[{slot:0,text:order.name},{slot:1,text:"libros"},{slot:2,text:"bolígrafos"}]});
    return {receipt,value:{labels:[{slot:0,text:"5 books for 50 pens"},{slot:1,text:"books"},{slot:2,text:"pens"}]}};
  }};
  const service=new OfferTranslations(store,model);
  const request={room,order:order.id,language:"en"};
  const [first,second]=await Promise.all([service.translate("guest-1",request),service.translate("guest-2",request)]);
  assert.deepEqual(first,second);
  assert.deepEqual(first,{language:"en",name:"5 books for 50 pens",items:{libros:"books","bolígrafos":"pens"}});
  assert.equal(calls,1);
  const premium=new OfferTranslations(store,{...model,configured:false},"premium","subscriber");
  assert.deepEqual(await premium.translate("subscriber",request),first);
  assert.deepEqual(store.db.prepare("SELECT model,input_tokens,output_tokens FROM viewer_translation_models").all().map(row=>[row.model,row.input_tokens,row.output_tokens]),[["fixture",1,1]]);
  await assert.rejects(premium.translate("guest-1",request),Denied);
  assert.equal(store.byIds([order.id])[0].give[0].resource,"libros");
  assert.equal(store.byIds([order.id])[0].need[0].quantity,50);
  await assert.rejects(service.translate("guest-1",{...request,room:"other-room"}),NotFound);
  store.db.prepare("INSERT INTO deals VALUES(?,?)").run("archived",JSON.stringify({fit:{id:"archived"},members:[order,{...order,id:"second",actor:"subscriber"}]}));
  store.withdraw("author",order.id);
  await assert.rejects(service.translate("guest-1",request),NotFound);
  await assert.rejects(service.translate("guest-1",{...request,agreement:"archived"}),NotFound);
  assert.deepEqual(await premium.translate("subscriber",{...request,agreement:"archived"}),first);
});

test("translation validates numbers, order of labels, currencies and per-account daily usage", async t => {
  const store=new Store(":memory:"); t.after(()=>store.db.close());
  const room=store.createRoom("Tickets").id;
  const order=store.publish("seller",{room,name:"2 CKB por 1 entrada",give:[{resource:"CKB",quantity:2}],need:[{resource:"entrada",quantity:1}]});
  let invalid="2 BTC for 1 ticket", itemSlot=1;
  const model:JsonModel={configured:true,complete:async(_i,input)=>{
    assert.equal((input as {labels:unknown[]}).labels.length,2);
    return {receipt,value:{labels:[{slot:0,text:invalid},{slot:itemSlot,text:"ticket"}]}};
  }};
  const service=new OfferTranslations(store,model), request={room,order:order.id,language:"en"};
  for (const change of ["2 BTC for 1 ticket","20 CKB for 1 ticket","1 CKB for 2 tickets","<b>2 CKB for 1 ticket</b>"]) {
    invalid=change; await assert.rejects(service.translate("reader",request),/verified/);
  }
  itemSlot=0;invalid="2 CKB for 1 ticket";
  await assert.rejects(service.translate("reader",request),/verified/);
  itemSlot=1;
  const used=store.db.prepare("INSERT INTO viewer_translation_usage VALUES(?,?,?)");
  for(let i=0;i<5;i++)used.run("quota-"+i,"reader",Date.now());
  await assert.rejects(service.translate("reader",request),/allowance/);
  invalid="2 CKB for 1 ticket";
  const translated=await service.translate("another",request);
  assert.deepEqual(translated.items,{entrada:"ticket"});
  assert.deepEqual(await service.translate("reader",request),translated);
  await assert.rejects(new OfferTranslations(store,model,"off").translate("another",request),Denied);
});
