import { startPilotPeerAcceptance } from "../../scripts/peer-auto-accept.ts";
import { walletPeerUpgrade } from "./wallet-peer.ts";
import { serveDemo } from "./demo.ts";
import { liveUpdates } from "./live.ts";
import { tradeAudience, tradeInbox } from "./trade-inbox.ts";
import { walletHistory } from "../payments/wallet-history.ts";
import { fitMembers } from "../matching/fee.ts";
import { hosting, RequestBudget, TooManyRequests } from "./hosting.ts";
import { Participants } from "./participants.ts";
import { ProviderSettlements } from "../market/settlement.ts";
import { HeldCurrencyOrders } from "../market/held-orders.ts";
import { hostedOrderRail } from "../payments/order-rail.ts";
import { currencyOrderApi } from "./currency-order-api.ts";
import { makeCapacityService } from "./capacity-routes.ts";
import { startCapacityOperator } from "./capacity-worker.ts";
import type { ProviderQuote } from "../market/providers.ts";
import type { OrderStatus } from "../market/held-order-types.ts";
import { Accounts, SessionEnded, type Session } from "./accounts.ts";
import { Providers } from '../market/providers.ts';
import { Models, AiUnavailable } from '../ai/models.ts';
import { Assistance } from '../ai/service.ts';
import { OfferTranslations } from '../ai/offer-translation.ts';
import { MarketPrices, PriceUnavailable, priceAsset, referenceConversion } from '../market/prices.ts';
import { Negotiation } from './negotiation.ts';
import { WalletProofs } from '../payments/wallet-proofs.ts';
import { FiberService, readFiberConfig } from "../payments/service.ts";
import { normalizePubkey, readPeerRequest } from "../payments/rpc.ts";
import { nativeCkb } from "../payments/assets.ts";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdirSync, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { Conflict, Denied, NotFound, Store } from "./store.ts";
import { field, InputError } from "../matching/model.ts";

const transport = hosting();
const budget = new RequestBudget();
const data = resolve(process.env.IF_DATA_DIR ?? ".data");
mkdirSync(data, { recursive: true });
const store = new Store(resolve(data, "board.db"));
store.ensureDefaultRooms();
const accounts = new Accounts(store);
const participants = new Participants(store, transport.hosted);
const negotiation = new Negotiation(store);
const models = new Models({ openai: process.env.OPENAI_API_KEY, anthropic: process.env.ANTHROPIC_API_KEY });
const assistance = new Assistance(store, negotiation, models);
const translations = new OfferTranslations(store, models, process.env.IF_TRANSLATION_MODE, process.env.IF_TRANSLATION_PREMIUM_ACCOUNTS);
const prices = new MarketPrices({ key: process.env.MARKET_DATA_PRIMARY_API_KEY });
const providers = new Providers(store, prices);
const walletProofs = new WalletProofs(store);
const fiberConfig = readFiberConfig(process.env.FIBER_CONFIG ?? ".fiber/app-config.json");
const fiber = new FiberService(store, fiberConfig);
const peerWallet = fiberConfig?.wallets.find(w => w.id === fiberConfig.protocolWallet);
const publicPeer = peerWallet && (!transport.hosted || process.env.IF_MANAGED_FIBER === "1") ? {
  address: transport.hosted ? "/dns4/" + new URL(transport.publicOrigin).hostname + "/tcp/443/wss" : "/ip4/127.0.0.1/tcp/" + transport.port + "/ws",
  pubkey: peerWallet.pubkey,
} : null;
if (transport.hosted && process.env.IF_MANAGED_FIBER === "1" && process.env.FIBER_CONFIG)
  startPilotPeerAcceptance(data, process.env.FIBER_CONFIG);
const currencyFits = new ProviderSettlements(store,providers,fiber,negotiation);
const orderPeer = publicPeer ? peerWallet : undefined;
const orderAssets = orderPeer ? fiber.assets.filter(asset => asset.network === "CKB testnet") : [];
const heldOrders = new HeldCurrencyOrders(store, providers, orderAssets, orderPeer ? hostedOrderRail(orderPeer, fiberConfig?.wallets) : null);
const capacity = makeCapacityService(store, fiber, orderPeer, (actor, id) => heldOrders.requirements(actor, id));
const stopCapacity = startCapacityOperator(capacity, orderPeer);

function orderLinks(actor: string, quotes: ProviderQuote[]) {
  const ids = quotes.filter(q => q.execution === "fiber-held-v1").map(q => q.id);
  if (!ids.length) return quotes;
  const rows = store.db.prepare(`SELECT id,status FROM currency_held_orders
    WHERE (customer=? OR provider=?) AND id IN (${ids.map(() => "?").join(",")})`).all(actor, actor, ...ids);
  const byId = new Map(rows.map(row => [String(row.id), String(row.status) as OrderStatus]));
  return quotes.map(q => byId.has(q.id) ? { ...q, orderStatus: byId.get(q.id) } : q);
}
store.backfillTradeReviews();
// A restart resumes only fee collection that every participant already authorized.
let resumingCheckouts = false;
const checkoutTimer = setInterval(async () => {
  if (resumingCheckouts) return;
  resumingCheckouts = true;
  try { await fiber.personal.resume(); await currencyFits.syncPersonalInventory(); } catch { console.error("Pending checkout collection will retry."); } finally { resumingCheckouts = false; }
}, 15_000).unref();
const root = resolve("dist");
const port = transport.port;
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
const dev = process.argv.includes("--dev");
const demoRoot = resolve(dev ? "public" : root, "demo");
const mediaRoot = resolve(process.env.IF_DEMO_MEDIA_DIR ?? resolve(data, "demo-media"));
const http = createServer((req, res) => {
  transport.headers(res);
  void handle(req, res).catch((err) => {
    const code =
      err instanceof TooManyRequests ? 429 : err instanceof AiUnavailable || err instanceof PriceUnavailable
        ? 503
        : err instanceof NotFound
        ? 404
        : err instanceof Denied
        ? 403
        : err instanceof Conflict
          ? 409
          : err instanceof InputError
            ? 400
            : 500;
    if (code === 429) res.setHeader("Retry-After", "60");
    if (code === 500) console.error("Request failed:", err instanceof Error ? err.name : "unknown error");
    json(res, code, {
      error: code === 500 ? "Server error. Please retry." : err.message,
      ...(err instanceof SessionEnded ? {code:"SESSION_ENDED"}:{}),
    });
  });
});
function socketIdentity(req: IncomingMessage) {
  if (req.headers.origin !== transport.origin(req)) return null;
  const token = req.headers.cookie?.match(/(?:^|;\s*)if_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token || !accounts.recognizes(token) || accounts.ended(token)) return null;
  if (transport.hosted) budget.take("read");
  return { actor: accounts.session(token).actor, active: () => !accounts.ended(token) };
}
const live = liveUpdates(http, socketIdentity, dev, publicPeer ? walletPeerUpgrade(req => {
  const identity = socketIdentity(req);
  if (!identity || !participants.status(identity.actor).admitted) return null;
  return { actor: identity.actor, active: () => identity.active() && participants.status(identity.actor).admitted };
}) : undefined);
let updatingOrders = false;
const orderTimer = setInterval(async () => {
  if (updatingOrders) return;
  updatingOrders = true;
  try {
    await heldOrders.tick(actors => live.notify("personal", new Set(actors)));
  } catch { console.error("Currency orders will resume from their payment records."); }
  finally { updatingOrders = false; }
}, 10_000).unref();
const afterWrite = new WeakMap<ServerResponse, (result: unknown) => void>();
const publicTradeWrite = /^\/api\/(?:orders|rooms|withdraw|approve|trades\/adjust|openings\/(?:share|counter|respond|connect|close)|providers\/(?:save|pause))$/;
const vite = dev
  ? await (
      await import("vite")
    ).createServer({
      server: { middlewareMode: true, hmr: { server: http } },
      appType: "spa",
    })
  : null;
function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
  if (status >= 200 && status < 300) {
    try { afterWrite.get(res)?.(body); }
    catch { console.error("Live refresh unavailable; clients will resync."); }
  }
}
function sessionCookie(res: ServerResponse, session: Session) {
  res.setHeader("Set-Cookie", transport.cookie(session.token));
}
function identity(req: IncomingMessage) {
  const raw=req.headers.cookie?.match(/(?:^|;\s*)if_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(accounts.ended(raw))throw new SessionEnded("This browser session ended. Reload this page, then start a new session.");
  if (transport.hosted && !accounts.recognizes(raw)) budget.take("session");
  const session=accounts.session(raw);
  return session;
}
async function body(req: IncomingMessage) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new InputError("Expected JSON.");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 32768) throw new InputError("Request too large.");
    chunks.push(Buffer.from(chunk));
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error();
    return value as Record<string, unknown>;
  } catch {
    throw new InputError("Enter a valid JSON object.");
  }
}
async function handle(req: IncomingMessage, res: ServerResponse) {
  // Health checks need no identity and may use the internal service hostname.
  if (req.method === "GET" && req.url === "/healthz") {
    store.db.prepare("SELECT 1").get();
    return json(res,200,{ok:true});
  }
  const origin = transport.origin(req);
  const url = new URL(req.url ?? "/", origin);
  if (url.pathname === "/demo" || url.pathname.startsWith("/demo/")) {
    return serveDemo(req, res, url.pathname, demoRoot, mediaRoot);
  }
  if (url.pathname === "/wallet") {
    res.setHeader("Cross-Origin-Opener-Policy","same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy","credentialless");
    res.setHeader("Cache-Control","no-store");
    if (transport.hosted) res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https://testnet.ckbapp.dev https://testnet.ckb.dev wss:; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  }
  if (req.method === "POST") transport.mutation(req, origin);
  if (url.pathname.startsWith("/api/")) {
    if (transport.hosted) budget.take(req.method === "POST" ? "write" : "read");
    if(url.pathname==="/api/session/start" && req.method==="POST") {
      if (transport.hosted) budget.take("session");
      const input=await body(req);if(input.confirm!==true)throw new InputError("Confirm starting a new browser session.");
      const next=accounts.session();sessionCookie(res,next);return json(res,200,{ok:true});
    }
    const session = identity(req), actor = session.actor;
    if(req.headers["x-if-actor"] && req.headers["x-if-actor"]!==actor)throw new Conflict("Your account changed in another tab. Reload this page before continuing.");
    if(session.fresh && req.headers.cookie?.includes("if_session=") && url.pathname!=="/api/session")throw new Denied("This browser session ended. Reload to continue.");
    if(session.fresh)sessionCookie(res,session);
    if(req.method==="GET" && url.pathname==="/api/checkout/network") { participants.require(actor); return json(res,200,{peer:publicPeer,assets:fiber.assets,actor}); }
    if (req.method === "POST" && url.pathname === "/api/checkout/channel-recovery") {
      participants.require(actor);
      if (!publicPeer || !peerWallet) return json(res, 503, { error: "The payment peer is unavailable." });
      const { reference, node, resource } = await body(req);
      if (typeof reference !== "string" || !/^0x[a-f0-9]{64}$/i.test(reference) ||
          typeof node !== "string" || !/^(?:0x)?0[23][a-f0-9]{64}$/i.test(node))
        throw new InputError("Enter a valid testnet channel reference.");
      const asset = resource === undefined ? nativeCkb : fiber.assets.find(a => a.resource === resource);
      if (!asset) throw new InputError("Choose a configured testnet channel asset.");
      try {
        const status = await readPeerRequest(peerWallet, normalizePubkey(node), reference, asset.typeScript);
        return json(res, 200, { status, resource: asset.resource, clear: status === "missing" });
      } catch {
        return json(res, 503, { error: "Could not check the testnet peer. Try again when it is available." });
      }
    }
    if(req.method==='GET' && url.pathname==='/api/currency-fits')return json(res,200,currencyFits.list(actor,Number(url.searchParams.get("offset")??0)));
    if(req.method==='GET' && url.pathname==='/api/currency-fit')return json(res,200,currencyFits.get(actor,field(url.searchParams.get('id'),'currency Fit')));
    if(req.method==='GET' && url.pathname==='/api/fiber/assets')return json(res,200,fiber.capabilities());
    if(req.method==='GET' && url.pathname==='/api/fiber/liquidity')return json(res,200,await fiber.liquidity(actor));
    if(req.method==='GET' && url.pathname==='/api/account')return json(res,200,{...accounts.snapshot(session),participation:participants.status(actor)});
    if(req.method==='GET' && url.pathname==='/api/ai/status')return json(res,200,{...assistance.available(),translation:translations.policy(actor)});
    if(req.method==='GET' && url.pathname==='/api/ai/run')return json(res,200,assistance.get(actor,field(url.searchParams.get('id'),'assistant run')));
    if(req.method==='GET' && url.pathname==='/api/providers')return json(res,200,providers.list(actor,{q:url.searchParams.get('q')??'',from:url.searchParams.has('from')?priceAsset(url.searchParams.get('from')):undefined,to:url.searchParams.has('to')?priceAsset(url.searchParams.get('to')):undefined,offset:Number(url.searchParams.get('offset')??0)}));
    if(req.method==='GET' && url.pathname==='/api/providers/mine')return json(res,200,{provider:providers.mine(actor)});
    if(req.method==='GET' && url.pathname==='/api/provider')return json(res,200,{...providers.get(actor,field(url.searchParams.get('id'),'provider IF')),settlementAssets:orderAssets.map(asset=>asset.symbol)});
    if(req.method==='GET' && url.pathname==='/api/providers/quotes') {
      const page = providers.quotes(actor,url.searchParams.get('provider')??undefined,Number(url.searchParams.get('offset')??0),url.searchParams.get('role')??undefined);
      return json(res,200,{...page, items:orderLinks(actor,page.items)});
    }
    if(req.method==='GET' && url.pathname==='/api/providers/quote')return json(res,200,providers.quote(actor,field(url.searchParams.get('id'),'quote')));
    if (req.method === "GET" && url.pathname === "/api/providers/quote/live") {
      const quote = await providers.liveQuote(actor, field(url.searchParams.get("id"), "quote"));
      const fit = store.db.prepare("SELECT id FROM provider_fits WHERE quote=?").get(quote.id);
      return json(res, 200, { ...orderLinks(actor, [quote])[0], fitId: fit?.id });
    }
    if (req.method === "GET" && url.pathname.startsWith("/api/currency-orders/")) {
      participants.require(actor);
      return json(res,200,await currencyOrderApi(heldOrders,actor,req.method,url));
    }
    if(req.method==='GET' && url.pathname==='/api/market')return json(res,200,await prices.read());
    if(req.method==='GET' && url.pathname==='/api/trade-inbox')return json(res,200,tradeInbox(store,negotiation,actor,url.searchParams.get('room')??undefined,Number(url.searchParams.get('offset')??0), id => fiber.isArchived(actor,id)));
    if(req.method==='GET' && url.pathname==='/api/opening')return json(res,200,negotiation.get(actor,field(url.searchParams.get('id'),'Opening')));
    if(req.method==='GET' && url.pathname==='/api/openings')return json(res,200,negotiation.list(actor,{q:url.searchParams.get('q')??'',room:url.searchParams.get('room')??undefined,mine:url.searchParams.get('mine')==='1',offset:Number(url.searchParams.get('offset')??0)}));
    if(req.method==='GET' && url.pathname==='/api/session')return json(res,200,{actor,assets:fiber.assets,participation:participants.status(actor)});
    if(req.method==='GET' && url.pathname==='/api/item-names')return json(res,200,store.itemNames(url.searchParams.get('q')??'',url.searchParams.get('room')??''));
    if(req.method==='GET' && url.pathname==='/api/room-items')return json(res,200,store.roomItems(field(url.searchParams.get('room'),'room'),Number(url.searchParams.get('offset')??0)));
    if(req.method==='GET' && url.pathname==='/api/rooms')return json(res,200,store.listRooms({q:url.searchParams.get('q')??'',offset:Number(url.searchParams.get('offset')??0),limit:Number(url.searchParams.get('limit')??20),createdBy:url.searchParams.get('mine')==='1'?actor:undefined}));
    if (req.method === "GET" && url.pathname === "/api/activity") return json(res, 200,
      store.snapshot(actor, undefined, undefined, { personal: true, q: url.searchParams.get('q') ?? '', offset: Number(url.searchParams.get('offset') ?? 0), agreementOffset: Number(url.searchParams.get('agreementOffset') ?? 0), matches: url.searchParams.get('matches') !== '0' }));
    if (req.method === "GET" && url.pathname === "/api/board")
      return json(
        res,
        200,
        store.snapshot(actor, url.searchParams.get("room") || undefined,
          url.searchParams.has("proposal") ? url.searchParams.get("proposal")!.split("~").filter(Boolean) : undefined, {q:url.searchParams.get('q')??'',offset:Number(url.searchParams.get('offset')??0),mine:url.searchParams.get('mine')==='1',agreementOffset:Number(url.searchParams.get('agreementOffset')??0),matches:url.searchParams.get('matches')!=='0'}),
      );
    if (req.method === "GET" && url.pathname === "/api/wallet") return json(res,200,walletProofs.snapshot(actor));
    if (req.method === "GET" && url.pathname === "/api/checkout/history") {
      participants.require(actor);
      return json(res,200,walletHistory(store, actor, fiber.assets, Number(url.searchParams.get("offset") ?? 0)));
    }
    if (req.method === "GET" && url.pathname === "/api/checkout") {
      participants.require(actor);
      return json(res,200,await fiber.personal.snapshot(actor,field(url.searchParams.get("agreement"),"agreement",2048)));
    }
    if (req.method === "GET" && url.pathname === "/api/fiber")
      return json(res, 200, await fiber.snapshot(actor, url.searchParams.get("agreement") || undefined));
    if (req.method !== "POST")
      return json(res, 405, { error: "Unsupported method." });
    if (url.pathname !== "/api/participants/claim" && !url.pathname.startsWith("/api/account/") && !url.pathname.startsWith("/api/wallet/")) participants.require(actor);
    const input = await body(req);
    if (url.pathname === "/api/checkout/payout-route")
      return json(res,200,await fiber.personal.inspectPayoutRoute(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128),field(input.hash,"invoice hash",66)));
    if (transport.hosted && ["/api/account/signout", "/api/account/restore", "/api/account/wallet/verify"].includes(url.pathname)) budget.take("session");
    afterWrite.set(res, result => {
      if (publicTradeWrite.test(url.pathname)) {
        live.notify("trades");
        live.notify("inbox", tradeAudience(store, actor, url.pathname, input, result));
        return;
      }
      const audience = new Set([actor]);
      if (url.pathname.startsWith("/api/currency-fits/") && result && typeof result === "object" && "members" in result && Array.isArray(result.members)) {
        for (const member of result.members) audience.add(member.actor);
      }
      if ((url.pathname.startsWith("/api/fiber/") || url.pathname.startsWith("/api/checkout/")) && typeof input.agreement === "string") {
        const agreement = store.agreementForMembers(fitMembers(input.agreement));
        if (agreement?.members.some(member => member.actor === actor)) for (const member of agreement.members) audience.add(member.actor);
      }
      if ((url.pathname.startsWith("/api/providers/") || url.pathname.startsWith("/api/currency-orders/")) && result && typeof result === "object" && "id" in result && typeof result.id === "string") {
        const quote = store.db.prepare("SELECT q.actor requester,p.actor provider FROM provider_quotes q JOIN provider_ifs p ON p.id=q.provider WHERE q.id=?").get(result.id);
        if (quote) { audience.add(String(quote.requester)); audience.add(String(quote.provider)); }
      }
      if (["/api/fiber/handover", "/api/checkout/confirm", "/api/checkout/cancel"].includes(url.pathname)) live.notify("inbox", audience);
      live.notify("personal", audience);
    });
    if (url.pathname.startsWith("/api/currency-orders/"))
      return json(res,200,await currencyOrderApi(heldOrders,actor,"POST",url,input));
    if (url.pathname.startsWith("/api/capacity/"))
      return json(res,200,await capacity.act(actor,url.pathname.slice("/api/capacity/".length),input));
    switch (url.pathname) {
      case "/api/trades/adjust": return json(res,200,negotiation.adjust(actor,input));
      case "/api/participants/claim": return json(res,200,participants.claim(actor,input.code));
      case '/api/currency-fits/create': return json(res,201,currencyFits.create(actor,input));
      case '/api/currency-fits/approve': return json(res,200,await currencyFits.approve(actor,input));
      case '/api/currency-fits/readiness': return json(res,200,await currencyFits.readiness(actor,field(input.id,'currency Fit')));
      case '/api/currency-fits/cancel': return json(res,200,currencyFits.cancel(actor,field(input.id,'currency Fit')));
      case '/api/currency-fits/reconcile': return json(res,200,await currencyFits.reconcile(actor,field(input.id,'currency Fit')));
      case '/api/account/recovery': return json(res,200,accounts.saveRecovery(session,input));
      case '/api/account/restore': { const next=accounts.restore(session,input); sessionCookie(res,next); return json(res,200,{ok:true}); }
      case '/api/account/wallet/remove': return json(res,200,accounts.unlinkWallet(session,input));
      case '/api/account/revoke': return json(res,200,accounts.revokeOthers(session));
      case '/api/account/signout': { const next=accounts.signOut(session,input.confirm); sessionCookie(res,next); return json(res,200,{ok:true}); }
      case '/api/account/wallet/challenge': return json(res,200,accounts.challenge(session,origin,input.mode));
      case '/api/account/wallet/verify': { const next=await accounts.verifyWallet(session,field(input.id,'account challenge'),input.signature); if(next.fresh)sessionCookie(res,next); return json(res,200,{ok:true}); }

      case '/api/providers/save': return json(res,201,providers.save(actor,input));
      case '/api/providers/pause': return json(res,200,providers.pause(actor,input));
      case '/api/providers/estimate': {
        const direct = input.execution === "fiber-held-v1";
        if (direct && ![input.from,input.to].every(symbol=>orderAssets.some(asset=>asset.symbol===symbol)))
          throw new Conflict("This currency pair is available for a price watch only.");
        const quote = await providers.estimate(actor,input);
        if (direct) heldOrders.start(actor,{id:quote.id});
        return json(res,201,orderLinks(actor,[quote])[0]);
      }
      case '/api/providers/accept-fixed': return json(res,200,providers.acceptFixed(actor,input));
      case '/api/providers/reserve': return json(res,200,await providers.reserveLive(actor,input));
      case '/api/providers/cancel': return json(res,200,providers.cancel(actor,input));
      case '/api/ai/draft': return json(res,202,assistance.start(actor,'draft',input));
      case '/api/ai/translate': return json(res,200,await translations.translate(actor,input));
      case '/api/ai/item-names': return json(res,200,await assistance.itemNames(actor,input));
      case '/api/ai/research': return json(res,202,assistance.start(actor,'research',input));
      case '/api/market/estimate': return json(res,200,referenceConversion(await prices.read(),{from:priceAsset(input.from),to:priceAsset(input.to),amount:field(input.amount,'amount'),feeBps:typeof input.feeBps==='number'?input.feeBps:NaN}));
      case '/api/openings/share': return json(res,201,negotiation.share(actor,input));
      case '/api/openings/connect': return json(res,200,negotiation.connect(actor,input));
      case '/api/openings/counter': return json(res,201,negotiation.counter(actor,input));
      case '/api/openings/respond': return json(res,200,negotiation.respond(actor,input));
      case '/api/openings/close': return json(res,200,negotiation.close(actor,input));
      case "/api/wallet/challenge":
        return json(res,200,walletProofs.challenge(actor,origin));
      case "/api/wallet/verify":
        return json(res,200,await walletProofs.verify(actor,field(input.id,'wallet challenge'),input.signature));
      case "/api/wallet/disconnect":
        walletProofs.disconnect(actor);break;
      case "/api/checkout/hold":
        await fiber.personal.prepareHold(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128)); break;
      case "/api/checkout/invoice":
        await fiber.personal.registerInvoice(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128),field(input.invoice,"Fiber invoice",8192)); break;
      case "/api/checkout/replace-expired":
        if(input.confirm!==true) throw new InputError("Check that the original payment has a final unpaid outcome.");
        await fiber.personal.agreeToReplace(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128),field(input.hash,"payment hash",66)); break;
      case "/api/checkout/pay-invoice":
        return json(res,200,await fiber.personal.releaseInvoice(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128),field(input.hash,"reviewed invoice hash",66),input.routeHint === true));
      case "/api/checkout/proof":
        await fiber.personal.prove(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment",128),field(input.hash,"payment hash",66),field(input.proof,"payment proof",66)); break;
      case "/api/checkout/confirm":
        if(input.confirm!==true) throw new InputError("Confirm your exchange is complete.");
        await fiber.personal.confirm(actor,field(input.agreement,"agreement",2048)); break;
      case "/api/checkout/cancel":
        if(input.confirm!==true) throw new InputError("Confirm release of the fee reservation.");
        await fiber.personal.cancel(actor,field(input.agreement,"agreement",2048)); break;
      case "/api/fiber/pair":
        fiber.pair(actor, field(input.wallet, "wallet"), field(input.code, "pairing code", 128));
        break;
      case "/api/fiber/renew":
        await fiber.renew(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment leg"),field(input.hash,"payment hash",66));break;
      case "/api/fiber/readiness":
        return json(res,200,await fiber.readiness(actor,field(input.agreement,"agreement",2048),field(input.leg,"payment leg")));
      case "/api/fiber/invoice":
        await fiber.prepare(actor, field(input.agreement, "agreement", 2048), field(input.leg, "payment leg"));
        break;
      case "/api/fiber/pay":
        if (input.confirm !== true || !Number.isSafeInteger(input.amount)) throw new InputError("Confirm the exact payment amount.");
        await fiber.authorize(actor, field(input.agreement, "agreement", 2048), field(input.leg, "payment leg"), input.amount as number, field(input.hash, "payment hash", 66));
        break;
      case "/api/fiber/handover":
        if (input.confirm !== true) throw new InputError("Confirm that your exchange is complete.");
        fiber.confirmHandover(actor, field(input.agreement, "agreement", 2048));
        break;
      case "/api/rooms":
        return json(res, 201, store.createRoom(input.name,{actor,requestId:input.requestId,description:input.description}));
      case "/api/orders":
        return json(res, 201, store.publish(actor, input));
      case "/api/withdraw":
        store.withdraw(actor, field(input.id, "IF"));
        break;
      case "/api/approve":
        store.approve(actor, field(input.id, "Fit", 2048));
        break;
      default:
        return json(res, 404, { error: "Unknown command." });
    }
    return json(res, 200, { ok: true });
  }
  if (vite) {
    vite.middlewares(req, res);
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD")
    return json(res, 405, { error: "Unsupported method." });
  const file =
    ["/", "/wallet", "/fund-wallet"].includes(url.pathname)
      ? resolve(root, "index.html")
      : resolve(root, "." + url.pathname);
  if (
    file !== resolve(root, "index.html") &&
    !file.startsWith(resolve(root, "assets") + sep)
  )
    return json(res, 404, { error: "Missing page." });
  try {
    const compiled = /-[A-Za-z0-9_-]{8}[.](?:js|css|woff2?)$/.test(file);
    let encoded = false;
    if (compiled && file.endsWith(".js") && existsSync(file + ".br")) {
      res.setHeader("Vary","Accept-Encoding");
      encoded = (req.headers["accept-encoding"] ?? "").split(",").some(token => /^br(?:\s*;\s*q=(?:1(?:\.0+)?|0\.\d*[1-9]\d*))?$/i.test(token.trim()));
    }
    const bytes = await readFile(encoded ? file + ".br" : file);
    if (compiled) res.setHeader("Cache-Control","public, max-age=31536000, immutable");
    if (encoded) res.setHeader("Content-Encoding","br");
    res.writeHead(200, {
      "content-length": bytes.length,
      "content-type": types[extname(file)] ?? "application/octet-stream",
    });
    res.end(req.method === "HEAD" ? undefined : bytes);
  } catch {
    return json(res, 404, { error: "Run npm run build first." });
  }
}
http.headersTimeout = 15000;
http.requestTimeout = 30000;
http.maxRequestsPerSocket = 200;
http.listen(port, transport.bind, () => console.log("I’m In If → " + (transport.publicOrigin || "http://127.0.0.1:" + port)));
function shutdown() {
  clearInterval(checkoutTimer);
  clearInterval(orderTimer);
  stopCapacity();
  live.close();
  http.close(() => { store.db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
