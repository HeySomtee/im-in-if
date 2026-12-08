import { useState } from "react";
import type { FormEvent } from "react";
import { Action as Button } from "../design/system";
import type { Lot } from "../matching/model.ts";
function blank(): Lot {
  return { resource: "", quantity: 1 };
}
function Rows({
  label,
  items,
  set,
}: {
  label: string;
  items: Lot[];
  set: (rows: Lot[]) => void;
}) {
  function change(index: number, patch: Partial<Lot>) {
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
            max={lot.resource.trim().toLowerCase() === 'ckb' ? '10000' : '1000000000000'}
            step={lot.resource.trim().toLowerCase() === 'ckb' ? '0.00000001' : '1'}
            min={lot.resource.trim().toLowerCase() === 'ckb' ? '0.00000001' : '1'}
            aria-label={label + " quantity " + (i + 1)}
            value={lot.quantity || ""}
            onChange={(e) => change(i, { quantity: Number(e.target.value) })}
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
export function Composer({
  resources,
  save,
  close,
}: {
  resources: string[];
  save: (v: Record<string, unknown>) => Promise<boolean>;
  close: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [give, sg] = useState([blank()]),
    [need, sn] = useState([blank()]),
    [pending, sp] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget),
      iso = (key: string) =>
        data.get(key) ? new Date(String(data.get(key))).toISOString() : null;
    sp(true);
    try {
      if (
        await save({
          requestId,
          name: data.get("name"),
          give,
          need,
          from: iso("from"),
          until: iso("until"),
        })
      )
        close();
    } finally {
      sp(false);
    }
  }
  return (
    <form onSubmit={submit} className="composer">
      <fieldset disabled={pending}><h2>Write an IF</h2>
      <label>
        IF title
        <input
          autoFocus
          name="name"
          required
          maxLength={80}
          placeholder="e.g. Friday studio swap"
        />
      </label>
      <p className="hint">
        Choose an existing resource or name your own. Include its unit, date or
        location when those matter. Use "CKB" for amounts in CKB (up to 8 decimals);
        other resources use whole units. Posting is free. A settled CKB Fit carries
        a 10 CKB fee from its primary recipient’s gross payout.
      </p>
      <datalist id="resources">
        {!resources.includes("ckb shannon") && <option value="CKB" />}
        {resources.map((r) => (
          <option key={r} value={r === "ckb shannon" ? "CKB" : r} />
        ))}
      </datalist>
      <Rows label="I give up to" items={give} set={sg} />
      <Rows label="I need" items={need} set={sn} />
      <details>
        <summary>Availability window</summary>
        <div className="dates">
          <label>
            From
            <input type="datetime-local" name="from" />
          </label>
          <label>
            Until
            <input type="datetime-local" name="until" />
          </label>
        </div>
      </details>
      <div className="actions">
        <Button primary type="submit" disabled={pending}>
          {pending ? "Publishing..." : "Publish IF"}
        </Button>
        <Button onClick={close}>Cancel</Button>
      </div>
      </fieldset>
    </form>
  );
}
