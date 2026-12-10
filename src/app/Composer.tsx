import { knownAsset, knownAssets } from "./asset-display";
import { baseUnits, humanUnits } from "../market/units";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Action as Button, Lots } from "../design/system";
import { field, parseTerms } from '../matching/model';
import type { Terms } from '../matching/model';
import './journey.css';
type DraftLot = { resource: string; quantity: string };
import { ErrorNotice, readDraft, removeDraft, writeDraft } from './navigation';
function blank(): DraftLot {
  return { resource: "", quantity: "1" };
}
export function Rows({
  label,
  items,
  set,
}: {
  label: string;
  items: DraftLot[];
  set: (rows: DraftLot[]) => void;
}) {
  function change(index: number, patch: Partial<DraftLot>) {
    set(items.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  return (
    <fieldset>
      <legend><span className="composer-group-heading"><span>{label}</span>{items.length < 12 && <Button onClick={() => set([...items, blank()])}>+ Add resource</Button>}</span></legend>
      {items.map((lot, i) => (
        <div className="lotRow" key={i}>
          <input
            required
            maxLength={128}
            list="resources"
            placeholder="Resource and unit"
            aria-label={label + " resource " + (i + 1)}
            value={lot.resource}
            onChange={(e) => change(i, { resource: e.target.value })}
          />
          <input
            required
            type="number"
            inputMode="decimal"
            max={knownAsset(lot.resource)?humanUnits('1000000000000',knownAsset(lot.resource)!.decimals):'1000000000000'}
            step={knownAsset(lot.resource)?humanUnits('1',knownAsset(lot.resource)!.decimals):'1'}
            min={knownAsset(lot.resource)?humanUnits('1',knownAsset(lot.resource)!.decimals):'1'}
            aria-label={label + " quantity " + (i + 1)}
            value={lot.quantity}
            onChange={(e) => change(i, { quantity: e.target.value })}
          />
          {items.length > 1 && (
            <Button
              aria-label={"Remove " + label + " row " + (i + 1)}
              onClick={() => set(items.filter((_, j) => j !== i))}
            >
              ×
            </Button>
          )}
        </div>
      ))}
    </fieldset>
  );
}
const freshDraft = () => ({ requestId: crypto.randomUUID(), name: '', give: [blank()], need: [blank()], from: '', until: '' });
export function draftFromTerms(initial?: { name: string } & Terms) {
  if (!initial) return freshDraft();
  const rows = (lots: Terms['give']) => lots.map(lot => ({resource:knownAsset(lot.resource)?.symbol??(lot.resource==='ckb shannon'?'CKB':lot.resource),quantity:knownAsset(lot.resource)?humanUnits(String(lot.quantity),knownAsset(lot.resource)!.decimals):String(lot.quantity/(lot.resource==='ckb shannon'?1e8:1))}));
  const local = (date: string | null) => date ? new Date(Date.parse(date) - new Date(date).getTimezoneOffset() * 60000).toISOString().slice(0, 23) : '';
  return { requestId: crypto.randomUUID(), name: initial.name, give: rows(initial.give), need: rows(initial.need), from: local(initial.from), until: local(initial.until) };
}

export function Composer({ room, resources, save, close, initial, draftKey, counter = false }: { room: string; resources: string[]; save: (v: Record<string, unknown>) => Promise<boolean>; close: () => void; initial?: { name: string } & Terms; draftKey?: string; counter?: boolean }) {
  const key = draftKey ?? `im-in-if.if-draft.${room}`;
  const fresh = () => draftFromTerms(initial);
  const [draft, setDraft] = useState(() => readDraft(key, fresh));
  const [review, setReview] = useState<{ name: string; terms: Terms; payload: Record<string, unknown> } | null>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (review) reviewHeading.current?.focus(); }, [review]);
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  useEffect(() => writeDraft(key, draft), [key, draft]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (pending) return;
    setError('');
    if (!review) {
      try {
        const numeric = (rows: DraftLot[]) => rows.map(row => {
          const asset=knownAsset(row.resource);
          if(asset)return {resource:asset.resource,quantity:Number(baseUnits(row.quantity,asset.decimals))};
          if(/^(usdt|usdc|cwbtc)$/i.test(row.resource.normalize("NFKC").trim()))throw Error("This token is a price reference only. Its exact Fiber asset is not configured.");
          return {...row,quantity:Number(row.quantity)};
        });
        const payload = { ...draft, name: field(draft.name, 'IF title', 80), give: numeric(draft.give), need: numeric(draft.need), from: draft.from ? new Date(draft.from).toISOString() : null, until: draft.until ? new Date(draft.until).toISOString() : null };
        const terms = parseTerms(payload);
        if (terms.until && terms.until <= new Date().toISOString()) throw Error('Choose a future expiry.');
        setReview({ name: payload.name, terms, payload });
      } catch (err) { setError((err as Error).message); }
      return;
    }
    setPending(true);
    try { if (await save(review.payload)) removeDraft(key); }
    catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }
  if (review) return <form onSubmit={submit} className="composer"><fieldset disabled={pending}><ol className="journey-review-steps" aria-label="Posting steps"><li>1. Your conditions</li><li aria-current="step">2. {counter ? 'Review & propose' : 'Review & publish'}</li></ol><section className="journey-review"><h2 className="journey-review-heading" tabIndex={-1} ref={reviewHeading}>{review.name}</h2><p>{counter ? 'These are proposed replacement terms. Only the IF owner can accept them. Acceptance publishes a new IF, withdraws the original and requires fresh Fit approvals.' : 'This is the IF people will see. Publishing makes your conditions available; it does not approve a Fit or send a payment.'}</p><dl className="journey-mini-terms"><div><dt>I can give up to</dt><dd><Lots items={review.terms.give}/></dd></div><div><dt>I need at least</dt><dd><Lots items={review.terms.need}/></dd></div></dl><p>{review.terms.from ? 'Available from ' + new Date(review.terms.from).toLocaleString() : 'Available from now'}{review.terms.until ? ' until ' + new Date(review.terms.until).toLocaleString() : ', until withdrawn or agreed.'}</p><p>Posting is free. A successfully completed Fit with a CKB payout carries a 10 CKB fee from the primary recipient's gross payout. Your minimum is what you receive after the fee.</p></section>{error && <ErrorNotice message={error}/>}<div className="app-form-actions"><Button primary type="submit">{pending ? 'Saving…' : counter ? 'Send counteroffer' : 'Publish IF'}</Button><Button onClick={() => { setReview(null); setError(''); }}>Edit conditions</Button></div><p className="app-draft-note">Your draft stays saved until publication succeeds.</p></fieldset></form>;
  return <form onSubmit={submit} className="composer"><fieldset disabled={pending}><ol className="journey-review-steps" aria-label="Posting steps"><li aria-current="step">1. Your conditions</li><li>2. {counter ? 'Review & propose' : 'Review & publish'}</li></ol>{counter ? <p className="counter-target-name">{draft.name}</p> : <label>IF title<input autoFocus required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Describe your offer" /></label>}<p className="hint">Match using the same resource name and unit.</p><datalist id="resources">{knownAssets().map(asset=><option key={asset.resource} value={asset.symbol}>{asset.label} · Fiber testnet</option>)}{!knownAssets().some(asset=>asset.symbol==="CKB")&&<option value="CKB" />}{resources.filter(r => r !== 'ckb shannon').map(r => <option key={r} value={r} />)}</datalist><Rows label={counter ? "Gives up to" : "I give up to"} items={draft.give} set={give => setDraft({ ...draft, give })} /><Rows label={counter ? "Needs at least" : "I need"} items={draft.need} set={need => setDraft({ ...draft, need })} /><details><summary>Availability window</summary><div className="dates"><label>From<input type="datetime-local" step="0.001" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label><label>Until<input type="datetime-local" step="0.001" value={draft.until} onChange={e => setDraft({ ...draft, until: e.target.value })} /></label></div></details>{error && <ErrorNotice message={error} />}<div className="app-form-actions"><Button primary type="submit">{counter ? 'Review counteroffer' : 'Review IF'}</Button><Button onClick={close}>Cancel</Button><button type="button" onClick={() => { setDraft(fresh()); setError(''); }}>Discard draft</button></div><p className="app-draft-note">Posting is free. Your draft stays in this browser when you leave.</p></fieldset></form>;
}
