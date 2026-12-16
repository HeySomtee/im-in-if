import { useEffect, useId, useRef, useState } from 'react';
import { resourceKey } from '../matching/model';
import { reservedItemName } from '../matching/item-names';
import type { ItemName as Suggestion, RoomItemPage } from '../matching/item-names';
import { knownAsset, knownAssets } from './asset-display';
import { api, useRemote } from './navigation';
import './item-picker.css';

type Result = { items: Suggestion[] };
const ticker = (name: string) => name.toUpperCase() === 'CWBTC' ? 'cWBTC' : name;
export type ItemName = { resource: string; matchedName?: string };

export function ItemNamePicker({ item, label, room, recent, languageHelp, change }: {
  item: ItemName;
  label: string;
  room: string;
  recent: RoomItemPage | null;
  languageHelp: boolean;
  change: (item: ItemName) => void;
}) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const text = item.matchedName || item.resource || '';
  const toggle = useRef<HTMLButtonElement>(null);
  const [browse, setBrowse] = useState(false);
  const [pages, setPages] = useState<number[]>([0]);
  const offset = pages[pages.length - 1];
  const query = browse ? '' : resourceKey(text);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState('');
  const [lookup, setLookup] = useState<{ query: string; items: Suggestion[]; failed?: boolean }>();
  const [otherNames, setOtherNames] = useState<{ query: string; items: Suggestion[]; message: string }>();
  const [looking, setLooking] = useState(false);
  const languageRequest = useRef<AbortController | null>(null);
  const laterPage = useRemote<RoomItemPage>(open && !query && room && offset
    ? 'room-items?' + new URLSearchParams({ room, offset: String(offset) }) : null);
  const page = offset ? laterPage.data : recent;

  useEffect(() => {
    if (!open || !query || !room || reservedItemName(query) || knownAsset(query)) return;
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      api<Result>('item-names?' + new URLSearchParams({ q: query, room }), undefined, request.signal)
        .then(({ items }) => setLookup({ query, items }))
        .catch(() => {
          if (!request.signal.aborted) setLookup({ query, items: [], failed: true });
        });
    }, 160);
    return () => { clearTimeout(timer); request.abort(); };
  }, [open, query, room]);

  useEffect(() => () => languageRequest.current?.abort(), []);
  function resetLanguage() {
    languageRequest.current?.abort();
    languageRequest.current = null;
    setLooking(false);
    setOtherNames(undefined);
  }
  function close() {
    setOpen(false);
    setBrowse(false);
    setPages([0]);
    setHighlight('');
    resetLanguage();
  }
  function choose(name?: string, fromList = false) {
    change({ resource: item.resource, matchedName: name });
    (fromList ? toggle : input).current?.focus({ preventScroll: true });
    close();
  }

  const currencies = [...new Set(['CKB', ...knownAssets().map(asset => ticker(asset.symbol))])];
  const isCurrency = (name: string) => !!knownAsset(resourceKey(name)) || resourceKey(name) === 'ckb';
  const exactCurrency = isCurrency(item.matchedName || text);
  const found = lookup?.query === query ? lookup : undefined;
  const translated = otherNames?.query === query ? otherNames : undefined;
  const choices: Suggestion[] = [];
  const names = new Set<string>();
  const add = (choice: Suggestion) => {
    const key = resourceKey(choice.name);
    if (names.has(key) || (query && choices.length >= 6)) return;
    names.add(key);
    choices.push(choice);
  };
  if (room) {
    if (!query) for (const hit of page?.items ?? []) add(hit);
    for (const hit of translated?.items ?? []) add(hit);
    if (query) for (const hit of found?.items ?? []) add(hit);
  }
  const quickItems = room ? recent?.items ?? [] : [];
  const symbols = currencies.filter(symbol => resourceKey(symbol).startsWith(query));
  const actions = [
    ...symbols.map(name => ({ name, detail: undefined, key: 'currency-' + name, custom: false })),
    ...choices.map(choice => ({ ...choice, key: 'item-' + choice.name, custom: false })),
  ];
  if (query && !names.has(query) && !exactCurrency && !reservedItemName(query)) {
    actions.push({ key: 'custom', name: 'Keep “' + text.trim() + '”', detail: 'Custom name', custom: true });
  }
  const activeIndex = actions.findIndex(option => option.key === highlight);
  useEffect(() => {
    if (open && activeIndex >= 0) document.getElementById(id + '-option-' + activeIndex)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, id]);

  async function findOtherNames() {
    if (languageRequest.current) return;
    const controller = new AbortController();
    languageRequest.current = controller;
    setLooking(true);
    setHighlight('');
    try {
      const { items } = await api<Result>('ai/item-names', { q: text.trim(), room, requestId: crypto.randomUUID() }, controller.signal);
      if (!controller.signal.aborted) {
        input.current?.focus({ preventScroll: true });
        setOtherNames({ query, items, message: items.length ? 'Related names found' : 'No other shared names found.' });
      }
    } catch {
      if (!controller.signal.aborted) {
        input.current?.focus({ preventScroll: true });
        setOtherNames({ query, items: [], message: 'Language search is unavailable. You can keep your wording.' });
      }
    } finally {
      if (languageRequest.current === controller) { languageRequest.current = null; setLooking(false); }
    }
  }
  function select(index: number) {
    const action = actions[index];
    if (action) choose(action.custom ? undefined : action.name, browse);
  }
  function option(action: typeof actions[number], index: number) {
    return <li key={action.key} role="option" id={id + '-option-' + index}
      aria-selected={highlight === action.key} data-custom={action.custom || undefined}
      onMouseDown={event => event.preventDefault()} onClick={() => select(index)}>
      <span>{action.name}</span>{action.detail && <small>{action.detail}</small>}
    </li>;
  }
  return <div className="item-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <div className="item-picker-anchor" data-asset={exactCurrency || undefined}>
      <label htmlFor={id}><span>{exactCurrency ? 'Currency · Testnet' : 'Item or currency'}</span>
      <input ref={input} id={id} required maxLength={128} placeholder="Type or choose"
        role="combobox" aria-label={label} aria-expanded={open} aria-autocomplete="list"
        aria-controls={open ? id + '-list' : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? id + '-option-' + activeIndex : undefined}
        aria-describedby={item.matchedName || exactCurrency ? id + '-status' : undefined}
        autoComplete="off" value={text}
        onClick={() => { setBrowse(false); setPages([0]); setOpen(true); }} onFocus={() => setOpen(true)}
        onChange={event => {
          change({ resource: event.target.value, matchedName: undefined });
          setBrowse(false); setPages([0]); setHighlight(''); resetLanguage(); setOpen(true);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setOpen(true);
            if (actions.length) {
              const next = event.key === 'ArrowDown' ? (activeIndex + 1) % actions.length
                : activeIndex <= 0 ? actions.length - 1 : activeIndex - 1;
              setHighlight(actions[next].key);
            }
          }
          if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (activeIndex >= 0) select(activeIndex); else close();
          }
        }} /></label>
      <button type="button" className="item-picker-toggle" ref={toggle}
        aria-label={(open ? 'Close options for ' : 'Browse options for ') + label} aria-haspopup="listbox"
        aria-expanded={open} aria-controls={open ? id + '-list' : undefined}
        onClick={() => {
          if (open) close(); else { setBrowse(true); setOpen(true); }
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') close();
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setBrowse(true); setOpen(true); input.current?.focus();
            if (actions.length) setHighlight(actions[event.key === 'ArrowDown' ? 0 : actions.length - 1].key);
          }
        }}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
      {open && <div className="item-picker-menu" onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); toggle.current?.focus(); close(); }
      }}>
        <div role="listbox" aria-label="Items and currencies" id={id + '-list'}>
          {symbols.length > 0 && <div role="group" aria-label="Currencies" className="picker-currencies">
            <span aria-hidden="true">Currencies</span>
            <ul role="presentation">{actions.slice(0, symbols.length).map(option)}</ul>
          </div>}
          {actions.length > symbols.length && <div role="group" aria-label="Items and services" className="picker-goods">
            {choices.length > 0 && <span aria-hidden="true">In this room</span>}
            <ul role="presentation">{actions.slice(symbols.length).map((a, i) => option(a, i + symbols.length))}</ul>
          </div>}
        </div>
        {!query && !offset && !choices.length && <span className="item-picker-note">
          {!room ? 'Type an item or service, or choose a room to see its items.' :
            !recent ? 'Type an item or service.' : 'No items in this room yet. Type a name to add one.'}
        </span>}
        {query && !actions.length && <span className="item-picker-note">Choose a supported currency or enter an item name.</span>}
        {!query && (offset > 0 || page?.nextOffset != null) && <div className="item-picker-pages">
          {offset > 0 && <button type="button" onClick={() => {
            (browse ? toggle : input).current?.focus({ preventScroll: true }); setHighlight(''); setPages(pages.slice(0, -1));
          }}>Previous items</button>}
          {page?.nextOffset != null && <button type="button" onClick={() => {
            (browse ? toggle : input).current?.focus({ preventScroll: true }); setHighlight(''); setPages([...pages, page.nextOffset!]);
          }}>More room items</button>}
          {offset > 0 && !page && <span role="status">{laterPage.error ? 'Could not load this page.' : 'Loading…'}</span>}
        </div>}
        {room && languageHelp && query.length >= 2 && !exactCurrency && !reservedItemName(query) && !translated &&
          <button type="button" className="item-picker-language" aria-disabled={looking}
            onClick={findOtherNames}>{looking ? 'Searching other names…' : 'Find names in other languages'}</button>}
        <span role="status" className={translated?.message || found?.failed ? 'item-picker-note' : 'sr-only'}>
          {translated?.message || (found?.failed ? 'Shared names are unavailable. You can still type an item.' : '')}
        </span>
      </div>}
    </div>
    {!open && !text && quickItems.length > 0 && <div className="item-picker-quick" role="group" aria-label={'Recent room items for ' + label}>
      {quickItems.slice(0, 3).map(option =>
        <button key={option.name} type="button" onClick={() => choose(option.name, true)}>{option.name}</button>)}
    </div>}
    <div className="item-picker-status" id={id + '-status'} aria-live="polite">
      {item.matchedName ? <>
        <span>{exactCurrency ? ticker(item.matchedName) + ' selected' : 'Item matched'}{!exactCurrency && <span className="sr-only"> to {item.matchedName}</span>}</span>
        <button type="button" onClick={() => choose(undefined, !item.resource)} aria-label={'Undo match to ' + item.matchedName}>Undo</button>
      </> : exactCurrency ? <span className="sr-only">Testnet currency · {ticker(knownAsset(resourceKey(text))?.symbol ?? 'CKB')}</span> : null}
    </div>
  </div>;
}
