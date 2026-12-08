import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Action as Button } from "../design/system";
type DraftLot = { resource: string; quantity: string };
import { ErrorNotice, readDraft, removeDraft, writeDraft } from './navigation';
function blank(): DraftLot {
  return { resource: "", quantity: "1" };
}
function Rows({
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
      <legend>{label}</legend>
      {items.map((lot, i) => (
        <div className="lotRow" key={i}>
          <input
            required
            maxLength={64}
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
            max={lot.resource.trim().toLowerCase() === 'ckb' ? '10000' : '1000000000000'}
            step={lot.resource.trim().toLowerCase() === 'ckb' ? '0.00000001' : '1'}
            min={lot.resource.trim().toLowerCase() === 'ckb' ? '0.00000001' : '1'}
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
      {items.length < 12 && (
        <Button onClick={() => set([...items, blank()])}>+ Add resource</Button>
      )}
    </fieldset>
  );
}
const freshDraft = () => ({ requestId: crypto.randomUUID(), name: '', give: [blank()], need: [blank()], from: '', until: '' });
export function Composer({ room, resources, save, close }: { room: string; resources: string[]; save: (v: Record<string, unknown>) => Promise<boolean>; close: () => void }) {
  const key = `im-in-if.if-draft.${room}`;
  const [draft, setDraft] = useState(() => readDraft(key, freshDraft));
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  useEffect(() => writeDraft(key, draft), [key, draft]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (pending) return;
    setPending(true); setError('');
    try {
      const numeric = (rows: DraftLot[]) => rows.map(row => ({ ...row, quantity: Number(row.quantity) }));
      if (await save({ ...draft, give: numeric(draft.give), need: numeric(draft.need), from: draft.from ? new Date(draft.from).toISOString() : null, until: draft.until ? new Date(draft.until).toISOString() : null })) removeDraft(key);
    } catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="composer"><fieldset disabled={pending}><label>IF title<input autoFocus required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Describe your offer" /></label><p className="hint">Use the same resource name as other IFs to match. Include its unit, date or location when those matter. CKB supports up to 8 decimals; other resources use whole units.</p><datalist id="resources"><option value="CKB" />{resources.filter(r => r !== 'ckb shannon').map(r => <option key={r} value={r} />)}</datalist><Rows label="I give up to" items={draft.give} set={give => setDraft({ ...draft, give })} /><Rows label="I need" items={draft.need} set={need => setDraft({ ...draft, need })} /><details><summary>Availability window</summary><div className="dates"><label>From<input type="datetime-local" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label><label>Until<input type="datetime-local" value={draft.until} onChange={e => setDraft({ ...draft, until: e.target.value })} /></label></div></details><p className="hint">Posting is free. A successfully completed Fit with a CKB payout carries a 10 CKB fee, paid by the primary recipient from their gross payout. Your minimum applies to what you receive after the fee.</p>{error && <ErrorNotice message={error} />}<div className="app-form-actions"><Button primary type="submit">{pending ? 'Publishing…' : 'Publish IF'}</Button><Button onClick={close}>Cancel</Button><button type="button" onClick={() => { setDraft(freshDraft()); setError(''); }}>Discard draft</button></div><p className="app-draft-note">Your draft stays in this browser when you leave.</p></fieldset></form>;
}
