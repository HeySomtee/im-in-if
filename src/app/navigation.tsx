import type { TradeInbox } from "../server/trade-inbox";
import { liveConnected, liveTopic, onLive } from "./live";
import { configureAssetDisplay } from "./asset-display";
import type { FiberAsset } from "../payments/assets";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Action, WorkspaceShell } from '../design/system';
import { FiberWallet } from './FiberPayments';
import './product-shell.css';

let activeActor = '';
let participation = {required:false, admitted:true};
export const draftPrefix = () => `im-in-if.account.${activeActor}.`;
function adoptDrafts(actor: string) {
  activeActor = actor;
  try {
    if(localStorage.getItem('im-in-if.drafts-migrated')) return;
    const keys=Object.keys(localStorage).filter(key => key.startsWith('im-in-if.') && !key.startsWith('im-in-if.account.') && !key.includes('opening-seen'));
    for(const key of keys) { const value=localStorage.getItem(key); if(value!==null && localStorage.getItem(draftPrefix()+key)===null)localStorage.setItem(draftPrefix()+key,value); }
    localStorage.setItem('im-in-if.drafts-migrated',actor);
    // Originals remain intact; all current reads use the account namespace.
  } catch { /* Storage is optional. */ }
}
export async function api<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, { signal, headers: { ...(activeActor ? { 'x-if-actor': activeActor } : {}), ...(data===undefined?{}:{'content-type':'application/json'}) }, ...(data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }) });
  const value = await response.json();
  if (!response.ok) throw Object.assign(new Error(value.error || 'The request could not be completed.'),{code:value.code});
  return value as T;
}
// One bootstrap request, even under StrictMode, establishes the identity cookie before parallel reads.
let session: Promise<{ actor: string }> | undefined;
export function establishSession() { return session ??= api<{ actor: string; assets?:FiberAsset[]; participation?: {required:boolean;admitted:boolean} }>('session').then(value => { participation=value.participation??{required:false,admitted:true}; configureAssetDisplay(value.assets??[]);adoptDrafts(value.actor); if(participation.admitted) void import("./payment-wallet-setup").then(m => m.preparePaymentWallet(value.actor)).catch(() => {}); return value; }).catch(error => { session = undefined; throw error; }); }
export function useRemote<T>(path: string | null, poll = 0) {
  const [result, setResult] = useState<{ path: string | null; value: T } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const sequence = useRef(0);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    if (!path) { setLoading(false); setError(''); return; }
    const endpoint = path;
    const controller = new AbortController();
    const topic = liveTopic(endpoint);
    const ticket = ++sequence.current;
    let running = false, dirty = false, lastRead = 0;
    let burst: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      if (controller.signal.aborted) return;
      if (running) { dirty = true; return; }
      running = true; dirty = false; lastRead = Date.now();
      try {
        const value = await api<T>(endpoint, undefined, controller.signal);
        if (ticket === sequence.current) { setResult({path: endpoint, value}); setError(''); }
      } catch (err) {
        if (!controller.signal.aborted && ticket === sequence.current) setError((err as Error).message);
      } finally {
        running = false;
        if (ticket === sequence.current) { setLoading(false); if (dirty) void read(); }
      }
    };
    const schedule = () => {
      if (document.hidden || burst) return;
      burst = setTimeout(() => { burst = undefined; void read(); }, 50);
    };
    const unsubscribe = onLive(event => {
      if (topic && (event === 'ready' || event === topic || (topic === 'personal' && endpoint.startsWith('provider') && event === 'trades'))) schedule();
    });
    setLoading(true); setError(''); void read();
    const interval = poll || (topic ? 15_000 : 0);
    const timer = interval ? setInterval(() => {
      if (document.hidden) return;
      if ((topic === 'trades' || topic === 'inbox') && liveConnected() && Date.now() - lastRead < 60_000) return;
      void read();
    }, interval) : undefined;
    return () => { sequence.current++; controller.abort(); unsubscribe(); clearTimeout(burst); clearInterval(timer); };
  }, [path, revision, poll]);
  return { data: result?.path === path ? result.value : null, hasLoaded: result !== null, error, loading, refresh };
}
export function roomUrl(id: string) { return `#rooms/${encodeURIComponent(id)}`; }
export function fitUrl(room: string, id: string) { return `${roomUrl(room)}/fit/${encodeURIComponent(id)}`; }
export function updateQuery(patch: Record<string, string | number | undefined>) {
  const [path, query] = location.hash.split('?');
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(patch)) value === undefined || value === '' || value === 0 ? params.delete(key) : params.set(key, String(value));
  location.hash = path + (params.size ? `?${params}` : '');
}
// Keep an in-tab fallback when the browser cannot persist an account's draft.
const temporaryDrafts = new Map<string, unknown>();
export function readDraft<T>(key: string, fresh: () => T): T {
  const scoped = draftPrefix() + key;
  if (temporaryDrafts.has(scoped)) return (temporaryDrafts.get(scoped) as T | undefined) ?? fresh();
  try { const value = localStorage.getItem(scoped); return value ? JSON.parse(value) as T : fresh(); }
  catch { return fresh(); }
}
export function writeDraft(key: string, value: unknown) {
  const scoped = draftPrefix() + key;
  try { localStorage.setItem(scoped, JSON.stringify(value)); temporaryDrafts.delete(scoped); }
  catch { temporaryDrafts.set(scoped, value); }
}
export function removeDraft(key: string) {
  const scoped = draftPrefix() + key;
  try { localStorage.removeItem(scoped); temporaryDrafts.delete(scoped); }
  catch { temporaryDrafts.set(scoped, undefined); }
}
export const generalOfferDraftKey = 'im-in-if.offer-draft';
export function needsInvitation() { return participation.required && !participation.admitted; }
export function safeReturnHash(value: string | null) {
  return value && /^#(?:new-if|rooms|board|me|openings|market|providers|currency-fits|network)(?:[/?]|$)/.test(value) ? value : '';
}
export function accountAccessUrl(next = location.hash) {
  const target = safeReturnHash(next);
  return target ? `#account?${new URLSearchParams({ next: target })}` : '#account';
}
export function offerReviewUrl(room: string) {
  return `#new-if?${new URLSearchParams({ room, review: '1' })}`;
}

export const InboxContext = createContext<ReturnType<typeof useRemote<TradeInbox>> | null>(null);

export function AppShell({ children, home = false, personal = false, openings = false, market = false, ready = true, fitValid = false, fitKnown = true, proposalKey = 'app' }: { children: ReactNode; home?: boolean; personal?: boolean; openings?: boolean; market?: boolean; ready?: boolean; fitValid?: boolean; fitKnown?: boolean; proposalKey?: string }) {
  const inWallet = location.pathname === "/wallet" || location.pathname === "/fund-wallet";
  const link = (hash: string) => inWallet ? "/" + hash : hash;
  const updates = useContext(InboxContext);
  const attention = updates?.data?.attention ?? 0;
  const badge = attention > 0 && <span className="trade-count" aria-label={attention + ' trade updates needing your review'}>{attention > 99 ? '99+' : attention}</span>;
  const accountPage = /^#\/?account(?:[?]|$)/.test(location.hash);
  const roomPage = /^#\/?(?:rooms|board)(?:[/?]|$)/.test(location.hash);
  const primaryLinks = <>
    <a href={link("#")} aria-current={home ? 'page' : undefined}>Home</a>
    <a href={link("#rooms")} aria-current={roomPage ? 'page' : undefined}>Trade rooms</a>
    <a href={link("#me")} aria-current={personal && !accountPage ? 'page' : undefined}>My trades{badge}</a>
  </>;
  const moreLinks = <>
    <a href={link("#openings")} aria-current={openings ? 'page' : undefined}>Shared proposals</a>
    <a href={link("#market")} aria-current={market ? 'page' : undefined}>Currencies</a>
  </>;
  const menu = (mobile: boolean) => <details className={mobile ? 'product-nav-menu' : 'product-more-menu'} onKeyDown={event => {
    if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); }
  }} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }}>
    <summary>{mobile ? 'Menu' : 'More'}{mobile && badge}<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg></summary>
    <div className="product-menu-links" onClick={event => {
      if ((event.target as Element).closest('a')) event.currentTarget.parentElement?.removeAttribute('open');
    }}>{mobile && primaryLinks}{moreLinks}</div>
  </details>;
  return <WorkspaceShell product brandHref={inWallet ? "/" : undefined} ready={ready && !inWallet} fitValid={fitValid} fitKnown={fitKnown} proposalKey={proposalKey}
    navigation={<><div className="product-nav-links">{primaryLinks}{menu(false)}</div>{menu(true)}</>}
    controls={ready ? <><a className="product-account-link" href={link(accountPage ? location.hash : accountAccessUrl())} aria-current={accountPage ? 'page' : undefined}>{needsInvitation() ? 'Join or sign in' : 'Account'}</a>{inWallet ? <a className="ui-action wallet-current-link" href="/wallet" aria-current={location.pathname === "/wallet" ? "page" : undefined}>Wallet</a> : <FiberWallet/>}</> : undefined}
  >{children}</WorkspaceShell>;
}
export function SearchBox({ value, onSearch, label, placeholder, inputRef }: { value: string; onSearch: (value: string) => void; label: string; placeholder: string; inputRef?: RefObject<HTMLInputElement | null> }) {
  const [text, setText] = useState(value);
  const localInput = useRef<HTMLInputElement>(null);
  const input = inputRef ?? localInput;
  const callback = useRef(onSearch); callback.current = onSearch;
  const submitted = useRef(value);
  const commit = (next: string) => { submitted.current = next; callback.current(next); };
  useEffect(() => { if (value !== submitted.current) { submitted.current = value; setText(value); } }, [value]);
  useEffect(() => { if (text === value) return; const timer = setTimeout(() => commit(text), 300); return () => clearTimeout(timer); }, [text, value]);
  return <form className="app-search" role="search" onSubmit={e => { e.preventDefault(); commit(text); }}><label className="sr-only" htmlFor="browse-search">{label}</label><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input ref={input} id="browse-search" type="search" autoComplete="off" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} />{text && <button type="button" onClick={() => { setText(''); commit(''); input.current?.focus(); }}>Clear</button>}<button type="submit" className="app-search-submit" aria-label={label}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></button></form>;
}
export function Pagination({ total, offset, limit, change, disabled = false, scope }: { scope?: string; total: number; offset: number; limit: number; change: (offset: number) => void; disabled?: boolean }) {
  return <nav className="app-pagination" aria-label="Result pages"><span role="status">{scope && <>{scope} · </>}{total ? offset >= total ? `No results on this page · ${total.toLocaleString()} total` : `${offset + 1}–${Math.min(offset + limit, total)} of ${total.toLocaleString()}` : '0 results'}</span>{(offset > 0 || total > limit) && <div><Action disabled={disabled || offset === 0} onClick={() => change(Math.max(0, Math.min(offset - limit, Math.floor((total - 1) / limit) * limit)))}>Previous</Action><Action disabled={disabled || offset + limit >= total} onClick={() => change(offset + limit)}>Next</Action></div>}</nav>;
}
export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) { return <div className="live-error" role="alert"><span>{message}</span>{retry && <Action onClick={retry}>Retry</Action>}</div>; }
export function PageFooter() { return <footer className="product-footer"><a href="#">I’m In If</a><span className="product-network"><i aria-hidden="true"/>CKB Testnet</span><a href={accountAccessUrl()}>Account access</a><details><summary>Using this browser</summary><p>This browser remembers your offers and approvals. Save a recovery key or link a signing wallet in Account access to return on another device. Testnet payments require separate authorization.</p></details></footer>; }
