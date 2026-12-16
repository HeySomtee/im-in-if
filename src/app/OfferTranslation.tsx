import { useEffect, useId, useRef, useState } from "react";
import type { Order } from "../matching/model";
import { translationLanguages, type TranslatedOffer, type TranslationLanguage, type TranslationPolicy } from "../ai/translation-languages";
import { Action, LotAmount, Lots } from "../design/system";
import { api, needsInvitation, useRemote } from "./navigation";
import "./offer-language.css";

export function OfferTranslation({ offers, agreement }: { offers: Order[]; agreement?: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const order = offers.find(o=>o.id===selected) ?? offers[0];
  const id = useId();
  if (!order) return null;
  return <div className="offer-translation">
    <button type="button" className="offer-translation-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 5h12M9 2v3m3 0c-1 5-4 9-9 12m3-9c1 3 3 5 6 7m1 6 5-12 5 12m-8-4h6"/>
      </svg>Translate offer
    </button>
    <div id={id} hidden={!open}>{open && <>
      {offers.length>1 && <label><span id={id+"-offer"}>Offer to read</span><select aria-labelledby={id+"-offer"} value={order.id} onChange={event=>setSelected(event.target.value)}>
        {offers.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
      </select></label>}
      <ReadOffer key={JSON.stringify([order.id,order.name,order.give,order.need,agreement])} order={order} agreement={agreement} />
    </>}</div>
  </div>;
}

function ReadOffer({order,agreement}:{order:Order;agreement?:string}) {
  const initial = navigator.language.split("-")[0];
  const labelId = useId();
  const [language,setLanguage] = useState<TranslationLanguage>(Object.hasOwn(translationLanguages,initial) ? initial as TranslationLanguage : "en");
  const [result,setResult] = useState<TranslatedOffer|null>(null), [error,setError] = useState(""), [busy,setBusy] = useState(false);
  const request = useRef<AbortController|null>(null);
  const translatedTitle = useRef<HTMLHeadingElement>(null);
  const policy = useRemote<{translation:TranslationPolicy}>(needsInvitation() ? null : "ai/status");
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{ if (result) translatedTitle.current?.focus({preventScroll:true}); },[result]);
  async function translate() {
    if (request.current || !policy.data?.translation?.entitled) return;
    const active = new AbortController();request.current=active;
    setError("");setBusy(true);
    try {
      const value = await api<TranslatedOffer>("ai/translate",{room:order.room,order:order.id,agreement,language},active.signal);
      if (!active.signal.aborted) setResult(value);
    } catch (err) { if (!active.signal.aborted) setError((err as Error).message); }
    finally { if(request.current===active){request.current=null;setBusy(false);} }
  }
  if (needsInvitation()) return <p>Join the testnet pilot to translate offers.</p>;
  if (policy.error) return <div><p role="alert">Couldn’t read translation access.</p><Action onClick={policy.refresh}>Try again</Action></div>;
  const access = policy.data?.translation;
  if (!access) return <p role="status">Checking translation access…</p>;
  if (!access.entitled) return <p>{access.mode==="off" ? "Offer translation is unavailable." : "Offer translation is available to Premium members."}</p>;
  return <div className="viewer-language">
    <div className="viewer-language-controls">
      <label><span id={labelId}>Read in</span><select aria-labelledby={labelId} value={language} onChange={event=>{
        request.current?.abort();request.current=null;setBusy(false);
        setLanguage(event.target.value as TranslationLanguage);setResult(null);setError("");
      }}>{Object.entries(translationLanguages).map(([tag,label])=><option key={tag} value={tag} lang={tag}>{label}</option>)}</select></label>
      {!result && <Action onClick={()=>void translate()} disabled={busy}>{busy ? "Translating…" : "Translate"}</Action>}
    </div>
    {!result && <p className="viewer-language-note">{access.mode==="pilot" ? "Included in this testnet pilot." : "Included with your Premium access."} AI reads the offer title and item names.</p>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="translated-terms" role="region" aria-label="Translated offer">
      <h3 ref={translatedTitle} tabIndex={-1} lang={result.language} dir="auto">{result.name}</h3>
      {(["give","need"] as const).map(side=><div key={side}>
        <h4>{side==="give" ? "Gives up to" : "Needs at least"}</h4>
        {order[side].map(lot=><div key={lot.resource}>
          {Object.hasOwn(result.items,lot.resource) ? <><bdi>{lot.quantity.toLocaleString()}</bdi>{" "}<bdi lang={result.language}>{result.items[lot.resource]}</bdi></> : <LotAmount lot={lot}/>}
        </div>)}
      </div>)}
      <p className="viewer-language-note">AI translation for reading. Your approval uses the original terms.</p>
      <details className="translation-original"><summary>Show original offer</summary>
        <strong dir="auto">{order.name}</strong>
        <h4>Gives up to</h4><Lots items={order.give}/>
        <h4>Needs at least</h4><Lots items={order.need}/>
      </details>
    </div>}
  </div>;
}
