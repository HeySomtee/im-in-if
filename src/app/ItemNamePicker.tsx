import { useEffect, useId, useRef, useState } from 'react';
import { resourceKey } from '../matching/model';
import { reservedItemName } from '../matching/item-names';
import type { ItemName as Suggestion } from '../matching/item-names';
import { knownAsset, knownAssets } from './asset-display';
import { api } from './navigation';
import './item-picker.css';

type Result = { items: Suggestion[] };
export type ItemName = { resource: string; matchedName?: string };

export function ItemNamePicker({ item, label, placeholder, resources, languageHelp, change }: {
  item: ItemName;
  label: string;
  placeholder: string;
  resources: string[];
  languageHelp: boolean;
  change: (item: ItemName) => void;
}) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const text = item.resource || item.matchedName || '';
  const query = resourceKey(text);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState('');
  const [lookup, setLookup] = useState<{ query: string; items: Suggestion[]; failed?: boolean }>();
  const [otherNames, setOtherNames] = useState<{ query: string; items: Suggestion[]; message: string }>();
  const [looking, setLooking] = useState(false);
  const languageRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      api<Result>('item-names?q=' + encodeURIComponent(query), undefined, request.signal)
        .then(({ items }) => setLookup({ query, items }))
        .catch(() => {
          if (!request.signal.aborted) setLookup({ query, items: [], failed: true });
        });
    }, 160);
    return () => { clearTimeout(timer); request.abort(); };
  }, [open, query]);

  useEffect(() => () => languageRequest.current?.abort(), []);
  function resetLanguage() {
    languageRequest.current?.abort();
    languageRequest.current = null;
    setLooking(false);
    setOtherNames(undefined);
  }
  function close() {
    setOpen(false);
    setHighlight('');
    resetLanguage();
  }
  function choose(name?: string) {
    change({ resource: item.resource, matchedName: name });
    input.current?.focus();
    close();
  }

  const currencies = [...new Set(['CKB', ...knownAssets().map(asset => asset.symbol)])];
  const isCurrency = (name: string) => !!knownAsset(name) || resourceKey(name) === 'ckb';
  const exactCurrency = isCurrency(item.matchedName || text);
  const found = lookup?.query === query ? lookup : undefined;
  const translated = otherNames?.query === query ? otherNames : undefined;
  const choices: Suggestion[] = [];
  const names = new Set<string>();
  const add = (choice: Suggestion) => {
    const key = resourceKey(choice.name);
    if (names.has(key) || choices.length >= 6) return;
    names.add(key);
    choices.push(choice);
  };
  for (const symbol of currencies) {
    if (query && resourceKey(symbol).startsWith(query)) add({ name: symbol, detail: 'Currency' });
  }
  for (const hit of translated?.items ?? []) add(hit);
  for (const hit of found?.items ?? []) add(hit);
  for (const resource of resources) {
    if (!reservedItemName(resource) && !isCurrency(resource) && resourceKey(resource).includes(query))
      add({ name: resource });
  }
  if (!query) for (const symbol of currencies) add({ name: symbol, detail: 'Currency' });

  const actions = choices.map(choice => ({ ...choice, key: 'item-' + choice.name, custom: false }));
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
      const { items } = await api<Result>('ai/item-names', { q: text.trim(), requestId: crypto.randomUUID() }, controller.signal);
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
    if (action) choose(action.custom ? undefined : action.name);
  }
  return <div className="item-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <div className="item-picker-anchor">
      <label htmlFor={id}><span>Item or service</span>
      <input ref={input} id={id} required maxLength={128} placeholder={placeholder}
        role="combobox" aria-label={label} aria-expanded={open} aria-autocomplete="list"
        aria-controls={open ? id + '-list' : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? id + '-option-' + activeIndex : undefined}
        aria-describedby={item.matchedName || exactCurrency ? id + '-status' : undefined}
        autoComplete="off" value={text}
        onClick={() => setOpen(true)} onFocus={() => setOpen(true)}
        onChange={event => {
          change({ resource: event.target.value, matchedName: undefined });
          setHighlight(''); resetLanguage(); setOpen(true);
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
      {open && <div className="item-picker-menu">
        <ul role="listbox" aria-label="Suggested item names" id={id + '-list'}>
          {actions.map((action, index) => <li key={action.key} role="option" id={id + '-option-' + index}
            aria-selected={highlight === action.key} data-custom={action.custom || undefined}
            onMouseDown={event => event.preventDefault()} onClick={() => select(index)}>
            <span>{action.name}</span>{action.detail && <small>{action.detail}</small>}
          </li>)}
        </ul>
        {languageHelp && query.length >= 2 && !exactCurrency && !reservedItemName(query) && !translated &&
          <button type="button" className="item-picker-language" aria-disabled={looking}
            onClick={findOtherNames}>{looking ? 'Searching other names…' : 'Find names in other languages'}</button>}
        <span role="status" className={translated?.message || found?.failed ? 'item-picker-note' : 'sr-only'}>
          {translated?.message || (found?.failed ? 'Shared names are unavailable. You can still type an item.' : '')}
        </span>
      </div>}
    </div>
    <div className="item-picker-status" id={id + '-status'} aria-live="polite">
      {item.matchedName ? <>
        <span><b aria-hidden="true">✓</b> {exactCurrency ? 'Currency' : 'Matched to'} {item.matchedName}</span>
        <button type="button" onClick={() => choose()} aria-label={'Undo match to ' + item.matchedName}>Undo</button>
      </> : exactCurrency ? <span><b aria-hidden="true">◆</b> Currency · {knownAsset(text)?.symbol ?? 'CKB'}</span> : null}
    </div>
  </div>;
}
