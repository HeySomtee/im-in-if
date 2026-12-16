import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Action, Lots } from '../design/system';
import { baseUnits, humanUnits } from '../market/units';
import { field, parseTerms, resourceKey } from '../matching/model';
import { roomSpellingInTitle, starterItems } from '../matching/item-names';
import type { RoomItemPage } from '../matching/item-names';
import type { Terms } from '../matching/model';
import { knownAsset } from './asset-display';
import { CKB_RESOURCE, FIT_FEE, SHANNONS_PER_CKB } from '../matching/fee';
import { OfferCkbTerms } from './OfferCkbTerms';
import { ItemNamePicker } from './ItemNamePicker';
import type { ItemName } from './ItemNamePicker';
import { ErrorNotice, readDraft, removeDraft, useRemote, writeDraft } from './navigation';
import './journey.css';

type DraftLot = ItemName & { quantity: string; rowId?: string };
const blank = (): DraftLot => ({ resource: '', quantity: '1', rowId: crypto.randomUUID() });

const effectiveName = (row: ItemName) => row.matchedName || row.resource;
function ckbQuantity(row: DraftLot) {
  if (knownAsset(effectiveName(row))?.resource !== CKB_RESOURCE) return null;
  try { return Number(baseUnits(row.quantity, 8)); } catch { return null; }
}
const freshDraft = () => ({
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
    requestId: crypto.randomUUID(),
    name: initial.name,
    followRoomSpelling: false,
    give: rows(initial.give),
    need: rows(initial.need),
    from: local(initial.from),
    until: local(initial.until),
  };
}

function reviewedOffer(draft: ReturnType<typeof freshDraft>) {
  const numeric = (rows: DraftLot[]) =>
    rows.map((row) => {
      const resource = effectiveName(row);
      const asset = knownAsset(resource);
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
    give: numeric(draft.give),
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
  example,
  items,
  set,
  room,
  recent,
  languageHelp,
}: {
  label: string;
  side: 'give' | 'need';
  example: string;
  items: DraftLot[];
  set: (rows: DraftLot[]) => void;
  room: string;
  recent: RoomItemPage | null;
  languageHelp: boolean;
}) {
  const update = (index: number, patch: Partial<DraftLot>) =>
    set(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <fieldset className="offer-lots">
      <legend>{label}</legend>
      {items.map((lot, index) => {
        const decimals =
          knownAsset(effectiveName(lot))?.decimals ??
          (effectiveName(lot).trim().toLowerCase() === 'ckb' ? 8 : 0);
        const cash = ckbQuantity(lot);
        return (
          <div className="offer-lot-row" key={lot.rowId ?? index}>
            <ItemNamePicker key={room} room={room} item={lot} placeholder={example} label={`${label}, item or service ${index + 1}`}
              recent={recent} languageHelp={languageHelp} change={value => update(index, value)} />
            <label>
              <span>Quantity</span>
              <input
                required
                type="number"
                inputMode={decimals ? 'decimal' : 'numeric'}
                min={humanUnits('1', decimals)}
                max={humanUnits('1000000000000', decimals)}
                step={humanUnits('1', decimals)}
                aria-label={`${label}, quantity ${index + 1}`}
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
            {cash !== null && <OfferCkbTerms side={side} lots={[{resource: CKB_RESOURCE, quantity: cash}]} />}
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
    const saved = readDraft<ReturnType<typeof freshDraft> & { catalogueRoom?: string }>(key, fresh);
    if (saved.catalogueRoom === room) return saved;
    let title = saved.name;
    const restore = (lot: DraftLot): DraftLot => {
      if (!lot.matchedName) return lot;
      const name = resourceKey(lot.matchedName);
      if (name === 'ckb' || knownAsset(name) || starterItems(name, true).some(item => item.name === name)) return lot;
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
                  <OfferCkbTerms lots={review.terms.give} side="give" />
                </dd>
              </div>
              <div>
                <dt>{counter ? 'Needs at least' : 'I want at least'}</dt>
                <dd>
                  <Lots items={review.terms.need} />
                  <OfferCkbTerms lots={review.terms.need} side="need" />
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
                : 'Posting shares this offer, called an IF, with the room. You decide whether to approve any proposed trade.'}
            </p>
            <details
              className="offer-fee"
              open={review.terms.give
                .concat(review.terms.need)
                .some((lot) => lot.resource === 'ckb shannon')}
            >
              <summary>Fees and testnet payments</summary>
              <p>
                Posting is free. A completed trade with a CKB payout carries a
                {FIT_FEE / SHANNONS_PER_CKB} CKB fee from the main CKB recipient’s gross payout. Their
                minimum applies after the fee. Other trades and unsettled trades
                are free. Each testnet payment needs its own authorization.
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
          example="e.g. notebook"
          items={draft.give}
          room={room} recent={roomItems.data} languageHelp={languageHelp}
          set={(give) => setRows("give",give)}
        />
        <Rows
          side="need"
          label={counter ? 'Needs at least' : 'I want in return'}
          example="e.g. pen"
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
