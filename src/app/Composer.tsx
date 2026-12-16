import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Action, Lots } from '../design/system';
import { baseUnits, humanUnits } from '../market/units';
import { field, parseTerms, resourceKey } from '../matching/model';
import { roomSpellingInTitle } from '../matching/item-names';
import type { RoomItemPage } from '../matching/item-names';
import type { Terms } from '../matching/model';
import { knownAsset } from './asset-display';
import { CKB_RESOURCE, FIT_FEE, SHANNONS_PER_CKB } from '../matching/fee';
import { ckbEntryFromLimit, ckbGiveLimit, MAX_CKB_GIVE_AMOUNT } from '../matching/offer-amount';
import { OfferCkbTerms } from './OfferCkbTerms';
import { ItemNamePicker } from './ItemNamePicker';
import type { ItemName } from './ItemNamePicker';
import { ErrorNotice, readDraft, removeDraft, useRemote, writeDraft } from './navigation';
import './journey.css';

type DraftLot = ItemName & { quantity: string; rowId?: string; totalOnly?: boolean };
const blank = (): DraftLot => ({ resource: '', quantity: '1', rowId: crypto.randomUUID() });

const effectiveName = (row: ItemName) => row.matchedName || row.resource;
function isCkb(name: string) {
  return ['ckb', CKB_RESOURCE].includes(resourceKey(name));
}
function ckbQuantity(row: DraftLot) {
  if (!isCkb(effectiveName(row))) return null;
  try { return Number(baseUnits(row.quantity, 8)); } catch { return null; }
}
function fromSavedLimit(row: DraftLot): DraftLot {
  if (!isCkb(effectiveName(row))) return row;
  const limit = ckbQuantity(row);
  if (!limit) return { ...row, totalOnly: true };
  const { amount, totalOnly } = ckbEntryFromLimit(limit);
  return { ...row, quantity: humanUnits(String(amount), 8), totalOnly };
}
const freshDraft = () => ({
  ckbBeforeFee: true,
  requestId: crypto.randomUUID(),
  name: '',
  followRoomSpelling: false,
  give: [blank()],
  need: [blank()],
  from: '',
  until: '',
});

export function draftFromTerms(initial?: { name: string } & Terms) {
  if (!initial) return freshDraft();
  const rows = (lots: Terms['give']): DraftLot[] =>
    lots.map((lot) => {
      const asset = knownAsset(lot.resource);
      return {
        rowId: crypto.randomUUID(),
        resource:
          asset?.symbol ??
          (lot.resource === 'ckb shannon' ? 'CKB' : lot.resource),
        quantity: humanUnits(
          String(lot.quantity),
          asset?.decimals ?? (lot.resource === 'ckb shannon' ? 8 : 0),
        ),
      };
    });
  const local = (date: string | null) =>
    date
      ? new Date(Date.parse(date) - new Date(date).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 23)
      : '';
  return {
    ckbBeforeFee: true,
    requestId: crypto.randomUUID(),
    name: initial.name,
    followRoomSpelling: false,
    give: rows(initial.give).map(fromSavedLimit),
    need: rows(initial.need),
    from: local(initial.from),
    until: local(initial.until),
  };
}

function reviewedOffer(draft: ReturnType<typeof freshDraft>) {
  const numeric = (rows: DraftLot[], giving = false) =>
    rows.map((row) => {
      const resource = effectiveName(row);
      if (isCkb(resource)) {
        const amount = Number(baseUnits(row.quantity, 8));
        return { resource: CKB_RESOURCE, quantity: giving && !row.totalOnly ? ckbGiveLimit(amount) : amount };
      }
      const asset = knownAsset(resourceKey(resource));
      if (asset)
        return {
          resource: asset.resource,
          quantity: Number(baseUnits(row.quantity, asset.decimals)),
        };
      if (/^(usdt|usdc|cwbtc)$/i.test(resource.normalize('NFKC').trim()))
        throw Error(
          'This token is a price reference only. Its exact Fiber asset is not configured.',
        );
      return { resource, quantity: Number(row.quantity) };
    });
  const generatedTitle = [
    effectiveName(draft.give[0]).trim(),
    effectiveName(draft.need[0]).trim(),
  ]
    .join(' for ')
    .slice(0, 80);
  const payload = {
    requestId: draft.requestId,
    name: field(draft.name.trim() || generatedTitle, 'offer title', 80),
    give: numeric(draft.give, true),
    need: numeric(draft.need),
    from: draft.from ? new Date(draft.from).toISOString() : null,
    until: draft.until ? new Date(draft.until).toISOString() : null,
  };
  const terms = parseTerms(payload);
  if (terms.until && terms.until <= new Date().toISOString())
    throw Error('Choose a future end date.');
  return { payload, terms, name: payload.name };
}

function Rows({
  label,
  side,
  items,
  set,
  room,
  recent,
  languageHelp,
}: {
  label: string;
  side: 'give' | 'need';
  items: DraftLot[];
  set: (rows: DraftLot[]) => void;
  room: string;
  recent: RoomItemPage | null;
  languageHelp: boolean;
}) {
  const update = (index: number, patch: Partial<DraftLot>) =>
    set(items.map((item, i) => {
      if (i !== index) return item;
      const next = { ...item, ...patch };
      if (next.totalOnly && !isCkb(effectiveName(next))) delete next.totalOnly;
      return next;
    }));
  return (
    <fieldset className="offer-lots">
      <legend>{label}</legend>
      {items.map((lot, index) => {
        const resource = resourceKey(effectiveName(lot));
        const asset = knownAsset(resource);
        const decimals = asset?.decimals ?? (isCkb(resource) ? 8 : 0);
        const givingCkb = side === 'give' && isCkb(resource);
        const addFee = givingCkb && !lot.totalOnly;
        const duplicateCkb = isCkb(resource) && items.findIndex(other => isCkb(effectiveName(other))) !== index;
        const amountLabel = givingCkb ? addFee ? 'Before fee' : 'Total limit'
          : isCkb(resource) ? 'Net amount' : asset ? 'Amount' : 'Quantity';
        const cash = ckbQuantity(lot);
        const overLimit = addFee && cash !== null && cash > MAX_CKB_GIVE_AMOUNT;
        return (
          <div className="offer-lot-row" data-currency={!!asset || isCkb(resource) || undefined} key={lot.rowId ?? index}>
            <ItemNamePicker key={room} room={room} item={lot} label={`${label}, item or currency ${index + 1}`}
              recent={recent} languageHelp={languageHelp} change={value => update(index, value)} />
            <label>
              <span>{amountLabel}</span>
              <input
                required
                type="number"
                inputMode={decimals ? 'decimal' : 'numeric'}
                min={humanUnits('1', decimals)}
                max={humanUnits(addFee ? String(MAX_CKB_GIVE_AMOUNT) : '1000000000000', decimals)}
                step={humanUnits('1', decimals)}
                aria-label={`${label}, ${amountLabel.toLowerCase()} ${index + 1}`}
                value={lot.quantity}
                onChange={(e) => update(index, { quantity: e.target.value })}
              />
            </label>
            {items.length > 1 && (
              <button
                type="button"
                aria-label={`Remove ${label.toLowerCase()} item ${index + 1}`}
                className="offer-remove"
                onClick={() => set(items.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            )}
            {duplicateCkb ? <p role="alert" className="offer-amount-warning">Combine all CKB in one row.</p> :
              overLimit ? <p role="alert" className="offer-amount-warning">Enter up to {humanUnits(String(MAX_CKB_GIVE_AMOUNT), 8)} CKB before the fee.</p> :
              cash !== null && <OfferCkbTerms side={side} breakdown lots={[{resource: CKB_RESOURCE, quantity: addFee ? ckbGiveLimit(cash) : cash}]} />}
            {givingCkb && lot.totalOnly && <button type="button" className="offer-amount-mode"
              onClick={() => update(index, { totalOnly: false })}>Add the fee to this amount instead</button>}
          </div>
        );
      })}
      {items.length < 12 && (
        <button
          type="button"
          className="offer-add"
          aria-label={`Add another item to ${label.toLowerCase()}`}
          onClick={() => set([...items, blank()])}
        >
          Add another item
        </button>
      )}
    </fieldset>
  );
}

type ComposerProps = {
  room: string;
  save: (value: Record<string, unknown>) => Promise<boolean>;
  close: () => void;
  initial?: { name: string } & Terms;
  draftKey?: string;
  counter?: boolean;
  chooseRoom?: () => void;
  roomName?: string;
  startInReview?: boolean;
  onReviewChange?: (reviewing: boolean) => void;
  joinToPublish?: string;
  languageHelp?: boolean;
};
export function Composer({
  room,
  save,
  close,
  initial,
  draftKey,
  counter = false,
  chooseRoom,
  roomName,
  startInReview,
  onReviewChange,
  joinToPublish,
  languageHelp = false,
}: ComposerProps) {
  const key = draftKey ?? `im-in-if.if-draft.${room}`;
  const roomItems = useRemote<RoomItemPage>(room ? 'room-items?' + new URLSearchParams({ room }) : null);
  const fresh = () => draftFromTerms(initial);
  const [draft, setDraft] = useState(() => {
    const previous = readDraft<ReturnType<typeof freshDraft> & { catalogueRoom?: string }>(key, fresh);
    const saved = previous.ckbBeforeFee ? previous : {
      ...previous, ckbBeforeFee: true, give: previous.give.map(fromSavedLimit),
    };
    if (saved.catalogueRoom === room) return saved;
    let title = saved.name;
    const restore = (lot: DraftLot): DraftLot => {
      if (!lot.matchedName) return lot;
      const name = resourceKey(lot.matchedName);
      if (isCkb(name) || knownAsset(name)) return lot;
      // Old drafts have no room marker. Keep their agreed wording editable.
      const resource = saved.catalogueRoom === undefined ? lot.matchedName : lot.resource || lot.matchedName;
      if (saved.followRoomSpelling) title = roomSpellingInTitle(title,lot.matchedName,resource);
      return { ...lot, resource, matchedName: undefined };
    };
    const give = saved.give.map(restore), need = saved.need.map(restore);
    return { ...saved, catalogueRoom: room, give, need, name:title };
  });
  const [review, setReview] = useState<ReturnType<typeof reviewedOffer> | null>(
    () => {
      if (startInReview) {
        try {
          return reviewedOffer(draft);
        } catch {
          /* Reopen incomplete or expired drafts for editing. */
        }
      }
      return null;
    },
  );
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const firstItem = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    onReviewChange?.(!!review);
    if (review) reviewHeading.current?.focus({ preventScroll: true });
  }, [review, onReviewChange]);
  useEffect(() => writeDraft(key, draft), [key, draft]);

  function setRows(side: "give" | "need", rows: DraftLot[]) {
    setDraft(previous=>{
      let name = previous.name;
      if (previous.followRoomSpelling) for (const row of rows) {
        const old = previous[side].find(r=>r.rowId===row.rowId);
        if (old && old.resource===row.resource && effectiveName(old)!==effectiveName(row))
          name = roomSpellingInTitle(name,effectiveName(old),effectiveName(row));
      }
      return {...previous,[side]:rows,name};
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError('');
    if (!review) {
      try {
        const value = reviewedOffer(draft);
        if (chooseRoom && !room) {
          writeDraft(key, draft);
          chooseRoom();
        } else setReview(value);
      } catch (err) {
        setError((err as Error).message);
      }
      return;
    }
    if (joinToPublish) {
      location.hash = joinToPublish;
      return;
    }
    setPending(true);
    try {
      if (await save(review.payload)) removeDraft(key);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }
  function edit() {
    setReview(null);
    setError('');
    requestAnimationFrame(() =>
      firstItem.current?.querySelector('input')?.focus(),
    );
  }
  if (review)
    return (
      <form onSubmit={submit} className="composer offer-composer">
        <fieldset disabled={pending}>
          <section className="journey-review">
            <h2
              className="journey-review-heading"
              tabIndex={-1}
              ref={reviewHeading}
            >
              {review.name}
            </h2>
            {roomName && (
              <p className="offer-room">
                Posting in <strong>{roomName}</strong>
                {chooseRoom && (
                  <>
                    {' '}
                    ·{' '}
                    <button type="button" onClick={chooseRoom}>
                      Change room
                    </button>
                  </>
                )}
              </p>
            )}
            <dl className="journey-mini-terms">
              <div>
                <dt>{counter ? 'Gives up to' : 'I give up to'}</dt>
                <dd>
                  <Lots items={review.terms.give} />
                  <OfferCkbTerms lots={review.terms.give} side="give" breakdown />
                </dd>
              </div>
              <div>
                <dt>{counter ? 'Needs at least' : 'I want at least'}</dt>
                <dd>
                  <Lots items={review.terms.need} />
                  <OfferCkbTerms lots={review.terms.need} side="need" breakdown />
                </dd>
              </div>
            </dl>
            <p>
              {review.terms.from
                ? 'Available from ' +
                  new Date(review.terms.from).toLocaleString()
                : 'Available now'}
              {review.terms.until
                ? ' until ' + new Date(review.terms.until).toLocaleString()
                : ', until withdrawn or agreed.'}
            </p>
            <p>
              {counter
                ? 'The owner can accept these replacement terms. Accepting withdraws the original offer and requires fresh approvals.'
                : 'Posting is free. You review the exact transfers before approving a trade.'}
            </p>
            <details className="offer-fee">
              <summary>Fees and testnet payments</summary>
              <p>
                A completed Fit with a CKB payout has one {FIT_FEE / SHANNONS_PER_CKB} CKB success fee, even if several people pay.
                The main recipient keeps at least their stated minimum. Barter is free.
              </p>
            </details>
          </section>
          {error && <ErrorNotice message={error} />}
          <div className="app-form-actions offer-actions">
            <Action primary type="submit">
              {pending
                ? 'Saving…'
                : joinToPublish
                  ? 'Join or sign in to publish'
                  : counter
                    ? 'Send counteroffer'
                    : 'Publish offer'}
            </Action>
            <Action onClick={edit}>Edit terms</Action>
          </div>
          {joinToPublish && (
            <p className="app-draft-note">
              An invitation unlocks posting. If you’ve already joined, return to
              your account.
            </p>
          )}
        </fieldset>
      </form>
    );
  return (
    <form onSubmit={submit} className="composer offer-composer" ref={firstItem}>
      <fieldset disabled={pending}>
        {counter && <p className="counter-target-name">{draft.name}</p>}
        <Rows
          side="give"
          label={counter ? 'Gives up to' : 'I can give'}
          items={draft.give}
          room={room} recent={roomItems.data} languageHelp={languageHelp}
          set={(give) => setRows("give",give)}
        />
        <Rows
          side="need"
          label={counter ? 'Needs at least' : 'I want in return'}
          items={draft.need}
          room={room} recent={roomItems.data} languageHelp={languageHelp}
          set={(need) => setRows("need",need)}
        />
        <details className="offer-options">
          <summary>
            {counter ? 'Availability dates' : 'Offer title and dates'}{' '}
            <span>Optional</span>
          </summary>
          {!counter && (
            <label>
              Offer title
              <input
                maxLength={80}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value, followRoomSpelling:false })}
                placeholder="Leave blank to use your item names"
              />
            </label>
          )}
          <div className="dates">
            <label>
              Available from
              <input
                type="datetime-local"
                step="0.001"
                value={draft.from}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              />
            </label>
            <label>
              Available until
              <input
                type="datetime-local"
                step="0.001"
                value={draft.until}
                onChange={(e) => setDraft({ ...draft, until: e.target.value })}
              />
            </label>
          </div>
        </details>
        {error && <ErrorNotice message={error} />}
        <div className="app-form-actions offer-actions">
          <Action primary type="submit">
            {counter
              ? 'Review counteroffer'
              : chooseRoom && !room
                ? 'Choose a room'
                : 'Review offer'}
          </Action>
          <Action onClick={close}>Cancel</Action>
          <button
            type="button"
            onClick={() => {
              setDraft({ ...fresh(), catalogueRoom: room });
              setError('');
            }}
          >
            Clear draft
          </button>
        </div>
        <p className="app-draft-note">
          Free to post. This browser saves your draft.
        </p>
      </fieldset>
    </form>
  );
}
