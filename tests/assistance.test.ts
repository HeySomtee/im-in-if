import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store, Conflict, NotFound } from "../src/server/store.ts";
import { Negotiation } from "../src/server/negotiation.ts";
import { Assistance } from "../src/ai/service.ts";
import { Models, AiRefusal } from "../src/ai/models.ts";
import type { JsonModel } from "../src/ai/models.ts";
const receipt = {
  provider: "OpenAI" as const,
  model: "test-double",
  inputTokens: 1,
  outputTokens: 1,
  fallback: false,
};
function fixture(values: unknown[]) {
  const store = new Store(":memory:"),
    negotiation = new Negotiation(store);
  let calls = 0;
  const model: JsonModel = {
    configured: true,
    complete: async () => ({ value: values[calls++], receipt }),
  };
  const service = new Assistance(store, negotiation, model),
    room = store.createRoom("AI evaluation").id;
  const a = store.publish("potter", {
    room,
    name: "Clay",
    give: [{ resource: "clay kg", quantity: 10 }],
    need: [{ resource: "kiln hour", quantity: 3 }],
  });
  const b = store.publish("studio", {
    room,
    name: "Kiln",
    give: [{ resource: "kiln hour", quantity: 2 }],
    need: [{ resource: "clay kg", quantity: 8 }],
  });
  const opening = negotiation.share("potter", {
    room,
    title: "One hour away",
    members: [a.id, b.id],
    requestId: randomUUID(),
  }).id;
  return {
    store,
    negotiation,
    service,
    room,
    a,
    b,
    opening,
    calls: () => calls,
  };
}
test("manual item lookup grounds translations in shared names and reuses one private AI request", async (t) => {
  const output = { queries: ["kiln hour", "cuaderno", "invented gadget", "CKB", "kiln"] };
  const f = fixture([output, output, output]);
  t.after(() => f.store.db.close());
  const input = { q: "hora de horno", room: f.room, requestId: randomUUID() };
  const result = await f.service.itemNames("potter", input);
  assert.deepEqual(result.items.map(item => item.name), ["kiln hour"]);
  assert.deepEqual(await f.service.itemNames("potter", input), result);
  assert.deepEqual(await f.service.itemNames("potter", { q: "USDT", requestId: randomUUID() }), { items: [] });
  assert.equal(f.calls(), 1);
  await assert.rejects(f.service.itemNames("potter", { ...input, q: "different" }), Conflict);
  assert.deepEqual(f.store.itemNames("invented gadget", f.room).items, []);
  const other = f.store.createRoom("Elsewhere").id;
  await assert.rejects(f.service.itemNames("potter", { ...input, room: other }), Conflict);
  for (const room of [other, ""]) {
    const outside = await f.service.itemNames("potter", { ...input, room, requestId: randomUUID() });
    assert.deepEqual(outside.items, []);
  }
  assert.equal(f.calls(), 2);
});

test("a drafted CKB price receives one allowance, preserving an explicit all-in cap", async t => {
  const draft = {
    name: "Plant", give: [{ resource: "CKB", quantity: 1 }],
    need: [{ resource: "orchid", quantity: 1 }], from: null, until: null,
  };
  const f = fixture([false, true].map(ckbIncludesFee => ({ draft, questions: [], ckbIncludesFee })));
  t.after(() => f.store.db.close());
  for (const [prompt, expected] of [["Pay 1 CKB for an orchid", 200000000], ["Spend 1 CKB including the fee", 100000000]] as const) {
    const run = f.service.start("potter", "draft", { prompt, room: f.room, requestId: randomUUID() });
    await f.service.wait(run.id);
    const result = f.service.get("potter", run.id).result;
    assert.ok(result?.kind === "draft");
    assert.equal(result.draft?.give[0].quantity, expected);
    assert.equal(result.draft?.need[0].quantity, 1);
  }
});

test("a draft keeps its original words and offers a reversible match from its room", async (t) => {
  const result = {draft:{name:"Koran ticket for CKB",give:[{resource:"Koran ticket",quantity:1}],need:[{resource:"CKB",quantity:1}],from:null,until:null},questions:[]};
  const f = fixture([result,result]);
  t.after(()=>f.store.db.close());
  f.store.publish("other",{room:f.room,name:"Kora gig",give:[{resource:"kora ticket",quantity:1}],need:[{resource:"pen",quantity:1}]});
  const draft = async(room:string) => {
    const run=f.service.start("guest","draft",{room,prompt:"1 Koran ticket for 1 ckb",requestId:randomUUID()});
    await f.service.wait(run.id);
    const data=f.service.get("guest",run.id).result;
    assert.equal(data?.kind,"draft");
    return data?.kind==="draft" ? data : null;
  };
  const current = await draft(f.room);
  assert.deepEqual(current?.corrections,[{side:"give",index:0,original:"koran ticket",suggested:"kora ticket"}]);
  assert.equal(current?.draft?.give[0].resource,"koran ticket");
  assert.equal(current?.draft?.need[0].quantity,100000000);
  const other=f.store.createRoom("A different vocabulary").id;
  assert.equal((await draft(other))?.corrections,undefined);
});

test("AI drafts are validated and editable, never published; ambiguity does not invent terms", async (t) => {
  const f = fixture([
    {
      draft: {
        name: "Pottery exchange",
        give: [{ resource: "CKB", quantity: 30 }],
        need: [{ resource: "pottery", quantity: 1 }],
        from: null,
        until: null,
      },
      questions: [],
    },
    { draft: null, questions: ["How many pots can you give?"] },
  ]);
  t.after(() => f.store.db.close());
  const before = f.store.snapshot("potter").page.total;
  const input = {
    prompt: "I can give 30 CKB for one pottery piece.",
    requestId: randomUUID(),
  };
  const run = f.service.start("potter", "draft", input);
  await f.service.wait(run.id);
  const result = f.service.get("potter", run.id);
  assert.equal(result.state, "complete");
  assert.ok(result.result?.kind === "draft");
  assert.equal(result.result.draft!.give[0].quantity, 3_000_000_000);
  assert.equal(f.store.snapshot("potter").page.total, before);
  assert.equal(f.service.start("potter", "draft", input).id, run.id);
  assert.equal(f.calls(), 1);
  assert.throws(() => f.service.get("studio", run.id), NotFound);
  assert.throws(
    () => f.service.start("potter", "draft", { ...input, prompt: "different" }),
    Conflict,
  );
  const question = f.service.start("potter", "draft", {
    prompt: "I can offer pottery.",
    requestId: randomUUID(),
  });
  await f.service.wait(question.id);
  assert.equal(
    (f.service.get("potter", question.id).result as { draft: unknown }).draft,
    null,
  );
});
test("AI uses real offer searches and verifier; altered minima, windows or invented resources are rejected", async (t) => {
  const terms = {
    give: [{ resource: "kiln hour", quantity: 3 }],
    need: [{ resource: "clay kg", quantity: 8 }],
    from: null,
    until: null,
  };
  const f = fixture([
    { queries: ["kiln hour"] },
    {
      summary:
        "A third participant or increased kiln capacity could close the gap.",
      alternatives: [
        { target: "IF2", ...terms },
        {
          target: "IF2",
          ...terms,
          need: [{ resource: "clay kg", quantity: 7 }],
        },
        { target: "IF2", ...terms, from: "2030-01-01T00:00:00Z" },
      ],
    },
  ]);
  t.after(() => f.store.db.close());
  f.store.publish("third", {
    room: f.room,
    name: "Extra kiln",
    give: [{ resource: "kiln hour", quantity: 1 }],
    need: [{ resource: "clay kg", quantity: 2 }],
  });
  const run = f.service.start("potter", "research", {
    opening: f.opening,
    version: 1,
    prompt: "Find a way to complete this without changing minimums.",
    requestId: randomUUID(),
  });
  await f.service.wait(run.id);
  const result = f.service.get("potter", run.id);
  assert.equal(result.state, "complete");
  assert.ok(result.result?.kind === "research");
  assert.equal(result.result.counteroffers.length, 1);
  assert.equal(result.result.rejectedSuggestions, 2);
  assert.equal(result.result.fits.length, 1);
  assert.equal(result.result.fits[0].members.length, 3);
  assert.equal(result.result.counteroffers[0].formsFit, true);
  assert.equal(result.steps.filter((s) => s.action === "Search IFs").length, 1);
  assert.equal(f.negotiation.get("potter", f.opening).counters.length, 0);
  assert.equal(f.negotiation.get("potter", f.opening).opening.version, 1);
  f.negotiation.close("potter", {
    id: f.opening,
    version: 1,
    requestId: randomUUID(),
  });
  assert.equal(f.service.get("potter", run.id).stale, true);
});
test("AI request limits and concurrent retry avoid duplicate model spending", async (t) => {
  const values = Array.from({ length: 21 }, () => ({
    draft: null,
    questions: ["How many?"],
  }));
  const f = fixture(values);
  t.after(() => f.store.db.close());
  for (let i = 0; i < 20; i++) {
    const input = { prompt: "Offer pottery", requestId: randomUUID() };
    const first = f.service.start("potter", "draft", input);
    assert.equal(f.service.start("potter", "draft", input).id, first.id);
    await f.service.wait(first.id);
  }
  assert.equal(f.calls(), 20);
  assert.throws(
    () =>
      f.service.start("potter", "draft", {
        prompt: "Offer pottery",
        requestId: randomUUID(),
      }),
    /limit/,
  );
});
test("inflight research cannot publish suggestions against changed state", async (t) => {
  const f = fixture([]);
  t.after(() => f.store.db.close());
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let calls = 0;
  const model: JsonModel = {
    configured: true,
    complete: async () => {
      await gate;
      return {
        value:
          ++calls === 1
            ? { queries: [] }
            : { summary: "No safe change.", alternatives: [] },
        receipt,
      };
    },
  };
  const service = new Assistance(f.store, f.negotiation, model);
  const run = service.start("potter", "research", {
    opening: f.opening,
    version: 1,
    prompt: "Find a fit",
    requestId: randomUUID(),
  });
  f.negotiation.close("potter", {
    id: f.opening,
    version: 1,
    requestId: randomUUID(),
  });
  release();
  await service.wait(run.id);
  assert.equal(service.get("potter", run.id).state, "error");
  assert.match(service.get("potter", run.id).error, /changed/);
});
test("model transport falls back on failure, keeps provider receipts, and never falls back around refusal", async () => {
  let calls = 0;
  const fetcher = (async (url: string | URL | Request) => {
    calls++;
    return String(url).includes("openai")
      ? new Response("{}", { status: 429 })
      : new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [{ type: "text", text: '{"ok":true}' }],
            usage: { input_tokens: 12, output_tokens: 4 },
          }),
        );
  }) as typeof fetch;
  const result = await new Models({
    openai: "placeholder",
    anthropic: "placeholder",
    fetcher,
  }).complete("Extract JSON", {}, {});
  assert.equal(calls, 2);
  assert.equal(result.receipt.provider, "Anthropic");
  assert.equal(result.receipt.fallback, true);
  assert.deepEqual(result.value, { ok: true });
  calls = 0;
  const refusal = (async () => {
    calls++;
    return new Response(
      JSON.stringify({
        status: "completed",
        output: [{ content: [{ type: "refusal", refusal: "No" }] }],
      }),
    );
  }) as typeof fetch;
  await assert.rejects(
    () =>
      new Models({
        openai: "placeholder",
        anthropic: "placeholder",
        fetcher: refusal,
      }).complete("Extract JSON", {}, {}),
    AiRefusal,
  );
  assert.equal(calls, 1);
});

test("a discovered participant withdrawing invalidates a saved AI result even if the Opening stays unchanged", async (t) => {
  const f = fixture([{ queries: ["kiln hour"] }, { alternatives: [] }]);
  t.after(() => f.store.db.close());
  const extra = f.store.publish("third", {
    room: f.room,
    name: "Extra kiln",
    give: [{ resource: "kiln hour", quantity: 1 }],
    need: [{ resource: "clay kg", quantity: 2 }],
  });
  const run = f.service.start("potter", "research", {
    opening: f.opening,
    version: 1,
    prompt: "Find a third participant",
    requestId: randomUUID(),
  });
  await f.service.wait(run.id);
  assert.equal(f.service.get("potter", run.id).stale, false);
  f.store.withdraw("third", extra.id);
  assert.equal(f.negotiation.get("potter", f.opening).opening.version, 1);
  assert.equal(f.service.get("potter", run.id).stale, true);
});
test("unsupported token extraction is rejected by business validation, not just the model prompt", async (t) => {
  const f = fixture([
    {
      draft: {
        name: "Token exchange",
        give: [{ resource: "USDT", quantity: 100 }],
        need: [{ resource: "pottery", quantity: 1 }],
        from: null,
        until: null,
      },
      questions: [],
    },
  ]);
  t.after(() => f.store.db.close());
  const run = f.service.start("potter", "draft", {
    prompt: "Trade tokens",
    requestId: randomUUID(),
  });
  await f.service.wait(run.id);
  assert.equal(f.service.get("potter", run.id).state, "error");
  assert.equal(f.service.get("potter", run.id).result, null);
  assert.match(f.service.get("potter", run.id).error, /configured exact Fiber asset/);
});
test("server recovery marks interrupted requests explicitly failed while completed results remain readable", async (t) => {
  const f = fixture([{ draft: null, questions: ["How many pieces?"] }]);
  t.after(() => f.store.db.close());
  const run = f.service.start("potter", "draft", {
    prompt: "Offer pottery",
    requestId: randomUUID(),
  });
  await f.service.wait(run.id);
  const saved = f.service.get("potter", run.id);
  saved.state = "running";
  f.store.db
    .prepare("UPDATE ai_runs SET state=?,record=? WHERE id=?")
    .run("running", JSON.stringify(saved), run.id);
  const restarted = new Assistance(f.store, f.negotiation, {
    configured: false,
    complete: async () => {
      throw Error("must not call");
    },
  });
  assert.equal(restarted.get("potter", run.id).state, "error");
  assert.match(restarted.get("potter", run.id).error, /restarted/);
  assert.equal(f.calls(), 1);
});
