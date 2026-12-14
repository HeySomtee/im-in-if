import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Action, Lots } from '../design/system';
import { baseUnits, humanUnits } from '../market/units';
import { field, parseTerms } from '../matching/model';
import type { Terms } from '../matching/model';
import { knownAsset } from './asset-display';
import { ItemNamePicker } from './ItemNamePicker';
import type { ItemName } from './ItemNamePicker';
import { ErrorNotice, readDraft, removeDraft, writeDraft } from './navigation';
import './journey.css';

type DraftLot = ItemName & { quantity: string; rowId?: string };
const blank = (): DraftLot => ({ resource: '', quantity: '1', rowId: crypto.randomUUID() });

const effectiveName = (row: ItemName) => row.matchedName || row.resource;
const freshDraft = () => ({
  requestId: crypto.randomUUID(),
  name: '',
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
    ...draft,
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
  example,
  items,
  set,
  resources,
  languageHelp,
}: {
  label: string;
  example: string;
  items: DraftLot[];
  set: (rows: DraftLot[]) => void;
  resources: string[];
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
        return (
          <div className="offer-lot-row" key={lot.rowId ?? index}>
            <ItemNamePicker item={lot} placeholder={example} label={`${label}, item or service ${index + 1}`}
              resources={resources} languageHelp={languageHelp} change={value => update(index, value)} />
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
  resources: string[];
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
  resources,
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
  const fresh = () => draftFromTerms(initial);
  const [draft, setDraft] = useState(() => readDraft(key, fresh));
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
                </dd>
              </div>
              <div>
                <dt>{counter ? 'Needs at least' : 'I want at least'}</dt>
                <dd>
                  <Lots items={review.terms.need} />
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
                10 CKB fee from the main CKB recipient’s gross payout. Their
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
          label={counter ? 'Gives up to' : 'I can give'}
          example="e.g. notebook"
          items={draft.give}
          resources={resources} languageHelp={languageHelp}
          set={(give) => setDraft({ ...draft, give })}
        />
        <Rows
          label={counter ? 'Needs at least' : 'I want in return'}
          example="e.g. pen"
          items={draft.need}
          resources={resources} languageHelp={languageHelp}
          set={(need) => setDraft({ ...draft, need })}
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
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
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
              setDraft(fresh());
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
