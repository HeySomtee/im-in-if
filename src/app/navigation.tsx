import { configureAssetDisplay } from "./asset-display";
import type { FiberAsset } from "../payments/assets";
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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
export function establishSession() { return session ??= api<{ actor: string; assets?:FiberAsset[]; participation?: {required:boolean;admitted:boolean} }>('session').then(value => { participation=value.participation??{required:false,admitted:true}; configureAssetDisplay(value.assets??[]);adoptDrafts(value.actor); return value; }).catch(error => { session = undefined; throw error; }); }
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
    let controller: AbortController | undefined;
    const read = async () => {
      controller?.abort(); controller = new AbortController();
      const ticket = ++sequence.current;
      setLoading(true);
      try {
        const value = await api<T>(endpoint, undefined, controller.signal);
        if (ticket === sequence.current) { setResult({ path, value }); setError(''); }
      } catch (err) {
        if (ticket === sequence.current && !controller.signal.aborted) setError((err as Error).message);
      } finally { if (ticket === sequence.current) setLoading(false); }
    };
    setError(''); void read();
    const timer = poll ? setInterval(() => void read(), poll) : undefined;
    return () => { sequence.current++; controller?.abort(); clearInterval(timer); };
  }, [path, revision, poll]);
  return { data: result?.path === path ? result.value : null, error, loading, refresh };
}
export function roomUrl(id: string) { return `#rooms/${encodeURIComponent(id)}`; }
export function fitUrl(room: string, id: string) { return `${roomUrl(room)}/fit/${encodeURIComponent(id)}`; }
export function updateQuery(patch: Record<string, string | number | undefined>) {
  const [path, query] = location.hash.split('?');
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(patch)) value === undefined || value === '' || value === 0 ? params.delete(key) : params.set(key, String(value));
  location.hash = path + (params.size ? `?${params}` : '');
}
export function readDraft<T>(key: string, fresh: () => T): T {
  try { const value = localStorage.getItem(draftPrefix()+key); return value ? JSON.parse(value) as T : fresh(); } catch { return fresh(); }
}
export function writeDraft(key: string, value: unknown) { try { localStorage.setItem(draftPrefix()+key, JSON.stringify(value)); } catch { /* Storage may be unavailable; the current form still works. */ } }
export function removeDraft(key: string) { try { localStorage.removeItem(draftPrefix()+key); } catch { /* See writeDraft. */ } }
export function AppShell({ children, home = false, personal = false, openings = false, market = false, ready = true, fitValid = false, fitKnown = true, proposalKey = 'app' }: { children: ReactNode; home?: boolean; personal?: boolean; openings?: boolean; market?: boolean; ready?: boolean; fitValid?: boolean; fitKnown?: boolean; proposalKey?: string }) {
  const links = <><a className="product-home-link" href="#" aria-label="Home" aria-current={home ? 'page' : undefined}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3Z"/></svg><span>Home</span></a><a href="#me" aria-current={personal ? 'page' : undefined}>Your exchange</a><a href="#rooms" aria-current={!home && !personal && !openings && !market ? 'page' : undefined}>Rooms</a><a href="#openings" aria-current={openings ? 'page' : undefined}>Openings</a><a href="#market" aria-current={market ? 'page' : undefined}>Currencies</a></>;
  return <WorkspaceShell product ready={ready} fitValid={fitValid} fitKnown={fitKnown} proposalKey={proposalKey} navigation={<><div className="product-nav-links">{links}</div><details className="product-nav-menu" onKeyDown={e => { if (e.key === 'Escape') { e.currentTarget.open = false; e.currentTarget.querySelector('summary')?.focus(); } }}><summary>{market ? 'Currencies' : openings ? 'Openings' : personal ? 'Your exchange' : home ? 'Explore' : 'Rooms'}<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg></summary><div className="product-menu-links" onClick={e => { if ((e.target as Element).closest('a')) e.currentTarget.parentElement?.removeAttribute('open'); }}>{links}</div></details></>} controls={ready ? <FiberWallet /> : undefined}>{ready && participation.required && !participation.admitted && !location.hash.startsWith("#account") && <div className="participant-notice"><span>Explore the testnet release. An invitation enables participation.</span><a href="#account">Join or sign in</a></div>}{children}</WorkspaceShell>;
}
export function SearchBox({ value, onSearch, label, placeholder }: { value: string; onSearch: (value: string) => void; label: string; placeholder: string }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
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
export function PageFooter() { return <footer className="product-footer"><a href="#">I’m In If</a><span className="product-network"><i aria-hidden="true"/>CKB Testnet</span><a href="#account">Account access</a><details><summary>Using this browser</summary><p>Your IFs and approvals belong to this browser’s cookies. Keep them to return; save a recovery key or link a wallet in Account access to return from another browser. Payments run on testnet and require separate authorization.</p></details></footer>; }
