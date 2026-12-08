import { FiberWallet, FiberPayments } from "./FiberPayments";
import { feeAdjusted } from "../matching/fee";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Board, Agreement } from '../server/store';
import type { Fit, Order } from '../matching/model';
import { verifyFit } from '../matching/search';
import { Action, GlassPanel, Lots, WorkspaceShell, amount } from '../design/system';
import { Composer } from './Composer';
import { ExchangeCanvas } from './ExchangeCanvas';
import './workspace.css';

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, data === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || 'The request could not be completed.');
  return value as T;
}
function openings(orders: Order[]) {
  const balance = new Map<string, number>();
  for (const order of feeAdjusted(orders).orders) {
    for (const lot of order.give) balance.set(lot.resource, (balance.get(lot.resource) ?? 0) + lot.quantity);
    for (const lot of order.need) balance.set(lot.resource, (balance.get(lot.resource) ?? 0) - lot.quantity);
  }
  return [...balance].filter(([, n]) => n < 0).map(([resource, n]) => ({ resource, quantity: -n }));
}
function Transfers({ fit, orders }: { fit: Fit; orders: Order[] }) {
  const names = new Map(orders.map(o => [o.id, `${o.name} [${o.id.slice(0, 6)}]`]));
  return <ol className="live-transfers">{fit.transfers.map((leg, i) => <li key={`${leg.from}-${leg.to}-${leg.resource}`}><span className="live-leg">{String(i + 1).padStart(2, '0')}</span><div><span>{names.get(leg.from)} <span aria-label="to">→</span> {names.get(leg.to)}</span><strong>{amount(leg)}</strong></div></li>)}</ol>;
}
function AgreementCard({ agreement, participant }: { agreement: Agreement; participant: boolean }) {
  const [open, setOpen] = useState(false);
  return <details className="live-agreement" onToggle={event => setOpen(event.currentTarget.open)}><summary><span>Agreed · {agreement.members.length} participants</span><time dateTime={agreement.acceptedAt}>{new Date(agreement.acceptedAt).toLocaleString()}</time></summary><p>Every participant approved these terms. Check the Fiber receipts and completion confirmations below.</p><Transfers fit={agreement.fit} orders={agreement.members} />{open && participant && <FiberPayments agreementId={agreement.fit.id} />}</details>;
}
function rememberedProposal(room: string): string[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(`im-in-if.proposal.${room}`) ?? 'null');
    return Array.isArray(value) && value.length <= 24 && value.every(id => typeof id === 'string' && id.length <= 64) ? [...new Set(value)] : null;
  } catch { return null; }
}
export function Workspace() {
  const [room, setRoom] = useState(() => { try { return localStorage.getItem('im-in-if.room') ?? 'exchange'; } catch { return 'exchange'; } });
  const [board, setBoard] = useState<Board | null>(null);
  const [draft, setDraft] = useState<string[] | null>(() => rememberedProposal(room));
  useEffect(() => { if (draft !== null) { try { localStorage.setItem(`im-in-if.proposal.${room}`, JSON.stringify(draft)); } catch { /* Session still works without storage. */ } } }, [room, draft]);
  const [proposalVersion, setProposalVersion] = useState(0);
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState<'inspect' | 'review'>('inspect');
  const [map, setMap] = useState(() => innerWidth > 760);
  const [composer, setComposer] = useState(false);
  const [newRoom, setNewRoom] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [paymentSummary, setPaymentSummary] = useState('Unverified');
  const [pending, setPending] = useState('');
  const [stale, setStale] = useState(false);
  const seq = useRef(0);
  const inspector = useRef<HTMLElement>(null);
  const publishButton = useRef<HTMLButtonElement>(null);
  const query = new URLSearchParams({ room });
  if (draft !== null) query.set('proposal', [...draft].sort().join('~'));
  const queryKey = query.toString();
  const refresh = useCallback(async () => {
    const ticket = ++seq.current;
    try {
      const next = await api<Board>(`board?${queryKey}`);
      if (ticket !== seq.current) return;
      setBoard(next); setDraft(ids => ids ?? next.fits[0]?.orders ?? []); setStale(false);
    } catch (err) {
      if (ticket === seq.current) { setStale(true); setError((err as Error).message); }
    }
  }, [queryKey]);
  useEffect(() => { void refresh(); const timer = setInterval(() => void refresh(), 4000); return () => { clearInterval(timer); seq.current++; }; }, [refresh]);
  const orders = board?.orders ?? [];
  const visible = orders.filter(o => !room || o.room === room);
  const proposalIds = draft ?? board?.fits[0]?.orders ?? [];
  const agreement = board?.agreements.find(a => a.fit.orders.length === proposalIds.length && a.fit.orders.every(id => proposalIds.includes(id)));
  useEffect(() => { setPaymentSummary('Unverified'); }, [agreement?.fit.id]);
  const openMembers = orders.filter(o => proposalIds.includes(o.id));
  const members = agreement?.members ?? openMembers;
  const fit = !agreement && members.length === proposalIds.length && (!room || members.some(o => o.room === room)) ? verifyFit(members) : null;
  const serverFit = fit && (board?.proposal?.id === fit.id ? board.proposal : board?.fits.find(f => f.id === fit.id));
  const votes = serverFit?.voters ?? [];
  const own = members.find(o => o.actor === board?.actor);
  const sample = members.some(o => o.actor.startsWith('sample-'));
  const gaps = openings(members);
  const current = orders.find(o => o.id === selected) ?? members[0] ?? visible[0];
  const resources = useMemo(() => [...new Set((board?.orders ?? []).flatMap(o => [...o.give, ...o.need].map(l => l.resource)))].sort(), [board]);
  const roomName = board?.rooms.find(r => r.id === room)?.name ?? 'All rooms';
  const disabled = !!pending || stale || !board;
  const inRoom = new Set(visible.map(o => o.id));
  const ledger = [...visible, ...openMembers.filter(o => !inRoom.has(o.id))];
  async function mutate<T>(path: string, data: unknown): Promise<T | null> {
    if (pending) return null;
    setPending(path); setError(''); setNotice('');
    try { const result = await api<T>(path, data); await refresh(); return result; }
    catch (err) { setError((err as Error).message); await refresh(); return null; }
    finally { setPending(''); }
  }
  function selectRoom(id: string) {
    seq.current++; try { localStorage.setItem('im-in-if.room', id); } catch { /* Private browsing may block persistence. */ } setRoom(id); setBoard(null); setDraft(rememberedProposal(id)); setProposalVersion(n => n + 1); setSelected(''); setMode('inspect'); setComposer(false); setNewRoom(false); setNotice(''); setError('');
  }
  function chooseFit(ids: string[]) { setNotice('');setDraft(ids); setProposalVersion(n => n + 1); setMode('review'); setSelected(ids[0]); }
  function connect(id: string) {
    setDraft(proposalIds.includes(id) ? proposalIds.filter(n => n !== id) : [...proposalIds, id]);
    setSelected(id); setMode('inspect'); setNotice('');
  }
  function inspect(id: string) {
    setSelected(id); setMode('inspect');
    if (innerWidth <= 760) requestAnimationFrame(() => { inspector.current?.focus(); inspector.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); });
  }
  function closeComposer() { setComposer(false); requestAnimationFrame(() => publishButton.current?.focus()); }
  const missing = proposalIds.length !== members.length;
  return <WorkspaceShell controls={board ? <FiberWallet /> : <span>Fiber</span>} ready={!!board} fitValid={!!fit} proposalKey={`${room}:${proposalVersion}`}>
    <div className="cp-desk">
      <div className="cp-room-heading live-heading"><div><h1>{roomName}</h1><p>Independent offers. A shared way forward.</p></div><div className="live-heading-actions"><label><span className="sr-only">Choose room</span><select aria-label="Choose room" value={room} disabled={!!pending} onChange={e => selectRoom(e.target.value)}><option value="">All rooms</option>{board?.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label><Action disabled={!!pending} onClick={() => setNewRoom(v => !v)} aria-expanded={newRoom}>New room</Action><Action ref={publishButton} primary disabled={disabled || !room} onClick={() => { setComposer(v => !v); setNewRoom(false); }} aria-expanded={composer}>Write an IF</Action></div></div>
      {newRoom && <form className="live-room-form" onSubmit={async e => { e.preventDefault(); const name = new FormData(e.currentTarget).get('name'); const result = await mutate<{ id: string }>('rooms', { name }); if (result) selectRoom(result.id); }}><label>Room name<input autoFocus name="name" maxLength={64} required placeholder="e.g. Friday studio swap" /></label><Action primary type="submit" disabled={!!pending}>{pending === 'rooms' ? 'Creating…' : 'Create room'}</Action><Action onClick={() => setNewRoom(false)} disabled={!!pending}>Cancel</Action></form>}
      {error && <div className="live-error" role="alert"><span>{error}{stale ? ' Updates paused. Refresh before making changes.' : ''}</span><Action onClick={async () => { setError(''); await refresh(); }}>Refresh</Action></div>}
      {notice && <p className="live-notice" role="status">{notice}</p>}
      {composer && <Composer resources={resources} close={closeComposer} save={async value => { const result = await mutate<Order>('orders', { ...value, room }); if (!result) return false; setSelected(result.id); setDraft(ids => (ids ?? proposalIds).length < 24 ? [...new Set([...(ids ?? proposalIds), result.id])] : (ids ?? proposalIds)); setNotice('Your IF is published. Only you can withdraw it.'); return true; }} />}
      {!board ? <div className="live-loading" role="status">{stale ? 'The workspace is unavailable.' : 'Opening the workspace…'}</div> : <>
        <div className="live-room-strip"><span>{visible.length} open IFs <span aria-hidden="true">/</span> {board.fits.length} suggested Fits</span><span>{visible.some(o => o.actor.startsWith('sample-')) ? 'Seeded IFs are examples. Create a room for your own exchange.' : 'Your identity belongs to this browser. Keep its cookies to return.'}</span></div>
        <main className="cp-layout live-layout">
          <section className="cp-offer-area" aria-label="Exchange board">
            <div className="cp-area-toolbar"><div className="cp-segment"><button aria-pressed={map} onClick={() => setMap(true)}>Connections</button><button aria-pressed={!map} onClick={() => setMap(false)}>Offers only</button></div><span className="cp-offer-count">{members.length} connected</span></div>
            {map && <ExchangeCanvas agreed={!!agreement} orders={members} fit={agreement?.fit ?? fit} selected={current?.id ?? ''} onSelect={inspect} />}
            <div className="live-proposal-bar"><span role="status">{agreement ? 'Agreement recorded' : fit ? '◇ Fit ready to review' : missing ? 'An IF is no longer available' : gaps.length ? <><Lots items={gaps} /> still needed</> : members.length < 2 ? 'Connect at least two participants' : 'Conditions do not form one valid Fit'}</span><button onClick={() => { setDraft([]); setProposalVersion(n => n + 1); setMode('inspect'); }} disabled={!!pending || !proposalIds.length}>Clear proposal</button></div>
            <div className="cp-table-heading"><h2>Open offers</h2><span>Connect IFs to explore a proposal</span></div>
            {ledger.length ? <div className="live-ledger" role="table" aria-label="Stored conditional offers"><div className="live-ledger-head" role="row"><span role="columnheader">IF / participant</span><span role="columnheader">Gives up to</span><span role="columnheader">Needs at least</span><span role="columnheader">Connect</span></div>{ledger.map(order => <div role="row" key={order.id} className={`live-ledger-row${current?.id === order.id ? ' is-selected' : ''}`}><div role="cell"><button onClick={() => inspect(order.id)}>{order.name}</button><small>{order.actor === board.actor ? 'Your IF' : order.actor.startsWith('sample-') ? 'Sample' : 'Participant'}{order.room !== room && room ? ` · ${board.rooms.find(r => r.id === order.room)?.name ?? 'Other room'}` : ''} · {order.id.slice(0, 6)}</small></div><div role="cell"><Lots items={order.give} /></div><div role="cell"><Lots items={order.need} /></div><div role="cell"><button className="live-connect" disabled={!!pending || (!proposalIds.includes(order.id) && proposalIds.length >= 24)} aria-label={`${proposalIds.includes(order.id) ? 'Disconnect' : 'Connect'} ${order.name}`} aria-pressed={proposalIds.includes(order.id)} onClick={() => connect(order.id)}>{proposalIds.includes(order.id) ? 'Linked' : '+ Link'}</button></div></div>)}</div> : <div className="live-empty"><h2>Every exchange starts with an IF.</h2><p>Say what you can give and what you need. Compatible offers will appear as Fits.</p><Action primary disabled={disabled || !room} onClick={() => setComposer(true)}>Write your first IF</Action></div>}
            <div className="cp-table-footer"><span>{draft && draft.length >= 24 ? '24-participant proposal limit' : 'Connecting changes the proposal only.'}</span><span>USD shown in dollars</span></div>
          </section>
          <GlassPanel label="Proposal inspector"><section ref={inspector} tabIndex={-1} className="live-inspector-content">
            <div className="live-inspector-tabs"><button aria-pressed={mode === 'inspect'} onClick={() => setMode('inspect')}>Inspect IF</button><button aria-pressed={mode === 'review'} onClick={() => {setNotice('');setMode('review');}}>Review Fit {fit ? '↗' : ''}</button></div>
            {agreement ? <><div className="live-inspector-heading"><span className="live-eyebrow">All participants approved</span><h2>Agreement recorded.</h2></div><p className="live-note">These exact transfers are saved. The IFs are now committed, so competing Fits can no longer use them.</p><Transfers fit={agreement.fit} orders={agreement.members} /><p className="live-note">Continue below to authorize Fiber payouts and verify receipts. Physical handover is confirmed separately.</p><Action primary disabled={!agreement.members.some(o => o.actor === board.actor)} onClick={() => { const target=document.querySelector<HTMLElement>('.fiber-payments h2');target?.focus();target?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}); }}>Continue to Fiber payments</Action><Action onClick={() => { setDraft([]); setProposalVersion(n => n + 1); setMode('inspect'); }}>Start another proposal</Action></> : mode === 'inspect' && current ? <><div className="live-inspector-heading"><span className="live-eyebrow">{current.actor === board.actor ? 'Your conditional offer' : current.actor.startsWith('sample-') ? 'Sample conditional offer' : 'Conditional offer'}</span><h2>{current.name}</h2><p className="live-note">IF {current.id.slice(0, 6)} · {board.rooms.find(r => r.id === current.room)?.name}</p></div><dl className="live-terms"><div><dt>Gives up to</dt><dd><Lots items={current.give} /></dd></div><div><dt>Needs at least</dt><dd><Lots items={current.need} /></dd></div></dl>{(current.from || current.until) && <p className="live-note">Available {current.from ? new Date(current.from).toLocaleString() : 'now'}{current.until ? ` until ${new Date(current.until).toLocaleString()}` : ''}.</p>}<Action onClick={() => connect(current.id)} disabled={!!pending || (!proposalIds.includes(current.id) && proposalIds.length >= 24)}>{proposalIds.includes(current.id) ? 'Disconnect from proposal' : 'Connect to proposal'}</Action>{current.actor === board.actor && <details className="live-withdraw"><summary>Withdraw this IF</summary><p>This removes it from every uncommitted Fit.</p><Action disabled={disabled} onClick={async () => { if (await mutate('withdraw', { id: current.id })) setNotice('Your IF was withdrawn.'); }}>Confirm withdrawal</Action></details>}</> : mode === 'inspect' ? <div className="live-inspector-heading"><h2>A place for your conditions.</h2><p>Publish an IF to start, or select an offer to inspect its terms.</p></div> : <><div className="live-inspector-heading"><span className="live-eyebrow">{fit ? 'Verified proposal' : 'Open proposal'}</span><h2>{fit ? 'The terms fit.' : 'The opening remains.'}</h2></div>{fit ? <>{fit.fee && <dl className="live-fee-quote"><div><dt>Gross payout</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.gross })}</dd></div><div><dt>Success fee</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.amount })}</dd></div><div><dt>Net to {members.find(o => o.id === fit.fee!.recipient)?.name}</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.net })}</dd></div></dl>}<p className="live-note">{fit.orders.length} participants · {votes.length} approved</p>{fit.from && <p className="live-note">Starts {new Date(fit.from).toLocaleString()}</p>}{fit.until && <p className="live-note">Expires {new Date(fit.until).toLocaleString()}</p>}<Transfers fit={fit} orders={members} /><ul className="live-voters">{members.map(o => <li key={o.id}><span>{o.name}</span><span>{votes.includes(o.actor) ? 'Approved' : 'Waiting'}</span></li>)}</ul>{sample && <p className="live-note">Sample participants cannot approve. Create a room and publish real IFs from separate browsers to complete an agreement.</p>}<Action primary disabled={disabled || !own || votes.includes(board.actor) || !serverFit} onClick={async () => { if (await mutate('approve', { id: fit.id })) setNotice('Your approval is saved.'); }}>{votes.includes(board.actor) ? 'Your approval is saved' : pending === 'approve' ? 'Saving approval…' : own ? 'Approve these exact transfers' : 'Participants approve their own terms'}</Action><p className="live-note">Approval commits your IF when everyone agrees. It does not send money or confirm handover.</p></> : <><p className="live-note">{missing ? 'A connected IF was withdrawn, expired or committed elsewhere. Refresh the proposal using available offers.' : gaps.length ? 'These quantities are still needed across the connected IFs:' : 'A Fit needs different participants, compatible dates and a connected transfer path.'}</p><Lots items={gaps} /></>}</>}
            <div className="live-inspector-bottom"><div><span>{agreement ? 'Agreement recorded' : fit ? 'Ready for participant review' : 'Proposal in progress'}</span><button disabled={!fit} onClick={() => {setNotice('');setMode('review');}}>Review Fit →</button></div><div><span>Fiber payment</span><span>{paymentSummary}</span></div></div>
          </section></GlassPanel>
        </main>
        {agreement && agreement.members.some(o => o.actor === board.actor) && <FiberPayments agreementId={agreement.fit.id} onStatus={setPaymentSummary} />}
        <section className="live-suggestions" aria-label="Suggested Fits"><div className="live-section-heading"><h2>Other ways it could fit</h2><span>{board.truncated ? 'Search limit reached · more Fits may exist' : 'Matched from stored IFs'}</span></div>{board.fits.length ? <div className="live-fit-options">{board.fits.map((f, i) => <button key={f.id} aria-pressed={fit?.id === f.id} disabled={!!pending} onClick={() => chooseFit(f.orders)}><span>Fit {String(i + 1).padStart(2, '0')} <small>{f.orders.length} participants · {f.voters.length} approved</small></span><span>{f.orders.map(id => { const order = orders.find(o => o.id === id)!; return `${order.name} [${id.slice(0, 6)}]${room && order.room !== room ? ` (${board.rooms.find(r => r.id === order.room)?.name})` : ''}`; }).join(' / ')}</span></button>)}</div> : <p className="live-note">No compatible Fit found yet. New IFs are checked automatically.</p>}</section>
        <section className="live-agreements" aria-label="Agreements"><div className="live-section-heading"><h2>Agreements</h2><span>{board.agreements.length} recorded</span></div>{board.agreements.length ? board.agreements.map(a => <AgreementCard key={a.fit.id} agreement={a} participant={a.members.some(o => o.actor === board.actor)} />) : <p className="live-note">When every participant approves, the exact agreement is saved here.</p>}</section>
        <footer className="live-footer"><span>Local demo identities · no account recovery yet · individual Fiber receipts</span><a href="#design">Design library</a><a href="#preview">Open the original design preview ↗</a></footer>
      </>}
    </div>
  </WorkspaceShell>;
}
