import type { ReactNode } from "react";
import type { TradeInbox } from "../server/trade-inbox";
import { TradeHandoff } from "./TradeHandoff";
import { inspectProposal } from '../matching/proposal';
import { useEffect, useRef, useState } from 'react';
import type { Board } from '../server/store';
import { checkoutTransfers, TREASURY } from "../matching/checkout";
import type { Fit, Order } from '../matching/model';
import { CKB_RESOURCE, fitMembers } from '../matching/fee';
import { Action, GlassPanel, Lots, amount } from '../design/system';
import { FiberPayments } from './FiberPayments';
import { ExchangeCanvas } from './ExchangeCanvas';
import { FitJourney, PostedNotice, RoomStart, ShareRoom } from './Journey';
import { AppShell, ErrorNotice, PageFooter, Pagination, SearchBox, api, fitUrl, readDraft, roomUrl, updateQuery, useRemote, writeDraft } from './navigation';

function DraftTools({ folded, children }: { folded: boolean; children: ReactNode }) {
  return folded ? <details className="room-draft-tools"><summary>Browse offers and build a private draft</summary>{children}</details> : <>{children}</>;
}
function Transfers({ fit, orders }: { fit: Fit; orders: Order[] }) {
  const names = new Map(orders.map(order => {
    const repeated = orders.some(other => other.id !== order.id && other.name === order.name);
    return [order.id, repeated ? `${order.name} · ${order.id.slice(0, 6)}` : order.name];
  }));
  return <ol className="live-transfers">{checkoutTransfers(fit).map((leg, i) => <li key={`${leg.from}-${leg.to}-${leg.resource}`}><span className="live-leg">{String(i + 1).padStart(2, '0')}</span><div><span>{names.get(leg.from)} <span aria-label="to">→</span> {leg.to === TREASURY ? "Treasury fee reservation" : names.get(leg.to)}</span><strong>{amount(leg)}</strong></div></li>)}</ol>;
}
function FeeQuote({ fit, orders }: { fit: Fit; orders: Order[] }) {
  return fit.fee && <dl className="live-fee-quote"><div><dt>Gross payout</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.gross })}</dd></div><div><dt>Success fee</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.amount })}</dd></div><div><dt>Net to {orders.find(o => o.id === fit.fee!.recipient)?.name}</dt><dd>{amount({ resource: fit.fee.resource, quantity: fit.fee.net })}</dd></div></dl>;
}
function savedProposal(room: string): string[] | null {
  const saved = readDraft<unknown>(`im-in-if.proposal.${room}`, () => null);
  return Array.isArray(saved) && saved.length <= 24 && saved.every(id => typeof id === 'string' && id.length <= 64) ? [...new Set(saved)] : null;
}
export function Workspace({ room, fitId, params }: { room: string; fitId?: string; params: URLSearchParams }) {
  const [draft, setDraft] = useState(() => fitId ? fitMembers(fitId) : savedProposal(room) ?? []);
  const [proposalLoaded, setProposalLoaded] = useState(() => !!fitId);
  const [proposalVersion, setProposalVersion] = useState(0);
  const [selected, setSelected] = useState('');
  const [map, setMap] = useState(() => innerWidth > 760);
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const inspector = useRef<HTMLElement>(null);
  const restoreDraftFocus = useRef<string | null>(null);
  const q = params.get('q') ?? '', mine = params.get('mine') === '1';
  const tab = ['fits', 'agreements'].includes(params.get('tab') ?? '') ? params.get('tab')! : 'offers';
  const query = new URLSearchParams({ room, proposal: [...draft].sort().join('~'), q, offset: params.get('offset') ?? '0', mine: mine ? '1' : '0', agreementOffset: params.get('agreementOffset') ?? '0', matches: fitId || tab === 'agreements' ? '0' : '1' });
  const remote = useRemote<Board>(`board?${query}`, 5000), board = remote.data;
  const updates = useRemote<TradeInbox>(!fitId ? 'trade-inbox?' + new URLSearchParams({room}) : null, 10000);
  useEffect(() => {
    if (!proposalLoaded && board) {
      const saved = savedProposal(room);
      const migrationKey = `im-in-if.prepared-proposal.${room}.v1`;
      if (board.room?.example && !readDraft(migrationKey, () => false)) {
        if (!saved?.length) { setDraft(board.room.example.initialProposal); setSelected(board.room.example.contribution); }
        writeDraft(migrationKey, true);
      }
      setProposalLoaded(true);
    }
  }, [board, proposalLoaded, room]);
  useEffect(() => { if (!fitId && proposalLoaded) writeDraft(`im-in-if.proposal.${room}`, draft); }, [room, draft, fitId, proposalLoaded]);
  const orders = board?.orders ?? [];
  const recorded = board?.selectedAgreement;
  const agreement = recorded && (!fitId || recorded.fit.id === fitId) ? recorded : null;
  const members = agreement?.members ?? orders.filter(o => draft.includes(o.id));
  const fit = !agreement ? board?.proposal ?? null : null;
  const serverFit = fit && board?.proposal?.id === fit.id ? board.proposal : null;
  const reviewedFit = agreement?.fit ?? fit;
  const hasPayment = reviewedFit?.transfers.some(leg => leg.resource === CKB_RESOURCE || leg.resource.startsWith('fiber:')) ?? false;
  const isParticipant = !!board && members.some(order => order.actor === board.actor);
  const example = members.some(o => o.actor.startsWith('sample-'));
  const mixed = example && members.some(o => !o.actor.startsWith('sample-'));
  const votes = serverFit?.voters ?? [];
  const visible = board?.page.ids.flatMap(id => { const o = orders.find(o => o.id === id); return o ? [o] : []; }) ?? [];
  const posted = orders.find(order => order.id === params.get('posted') && order.actor === board?.actor);
  const current = orders.find(o => o.id === selected) ?? visible[0] ?? members[0];
  const gaps = inspectProposal(members).gaps, missing = draft.length !== members.length;
  const disabled = pending || !!remote.error || !board;
  const prepared = board?.room?.example;
  const lastExampleOffer = prepared && tab === 'offers' && !mine && !q && !fitId
    && draft.length === prepared.initialProposal.length && prepared.initialProposal.every(id => draft.includes(id))
    ? orders.find(order => order.id === prepared.contribution) : undefined;
  const emptyRoom = !!board?.room && !fitId && tab === 'offers' && board.page.total === 0 && !q && !mine && !draft.length;
  useEffect(() => {
    if (!board || !restoreDraftFocus.current) return;
    const key = restoreDraftFocus.current;
    restoreDraftFocus.current = null;
    if (document.activeElement === document.body) {
      document.querySelector<HTMLElement>(`[data-draft-control="${CSS.escape(key)}"]`)?.focus({preventScroll: true});
    }
  }, [board]);
  async function mutate(path: string, data: unknown) {
    if (pending) return;
    setPending(true); setError(''); setNotice('');
    try { await api(path, data); setNotice(path === 'approve' ? 'Your approval is saved.' : 'Your IF was withdrawn.'); }
    catch (err) { setError((err as Error).message); }
    finally { setPending(false); remote.refresh(); }
  }
  function changeDraft(order: Order, control: string) {
    if (fitId || agreement || disabled) return;
    const removing = draft.includes(order.id);
    if (!removing && draft.length >= 24) return;
    restoreDraftFocus.current = control;
    setDraft(ids => removing ? ids.filter(id => id !== order.id) : [...ids, order.id]);
    setSelected(order.id);
    setNotice(removing ? `Removed “${order.name}” from your private draft. The offer stays in its room.` : '');
  }
  function resetDraft(ids: string[], control: string) {
    restoreDraftFocus.current = control;
    setDraft(ids);
    setSelected(ids.length && prepared ? prepared.contribution : '');
    setProposalVersion(version => version + 1);
    setNotice('');
  }
  function inspect(id: string) {
    setSelected(id);
    if (innerWidth <= 760) requestAnimationFrame(() => { inspector.current?.focus(); inspector.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); });
  }
  const proposalStatus = agreement ? 'Agreement recorded' : fit ? 'Fit ready to review' : missing ? 'An IF is no longer available' : mixed ? 'Examples cannot connect to real offers' : gaps.length ? <><Lots items={gaps} /> still needed</> : members.length < 2 ? 'Connect at least two participants' : 'Conditions do not form one valid Fit';
  return <AppShell fitKnown={!!board && proposalLoaded} fitValid={!!fit} proposalKey={`${room}:${fitId ?? proposalVersion}`}><main className="cp-desk app-room"><a className="app-back" href={fitId ? roomUrl(room) : '#rooms'}>{fitId ? 'Back to room' : 'Search rooms'}</a><div className="cp-room-heading live-heading"><div><h1>{fitId ? agreement ? 'Trade agreement' : 'Review this Fit.' : board?.room?.name ?? 'Exchange room'}</h1><p>{fitId ? board?.room?.name : board?.room?.description || 'See what people offer and what they want in return.'}</p></div>{!fitId && !emptyRoom && <div className="journey-room-actions"><ShareRoom room={room} name={board?.room?.name ?? 'this room'} /><a className={updates.data?.attention ? "ui-action" : "ui-action ui-primary"} href={`${roomUrl(room)}/new-if`}>Make an offer</a></div>}</div>{(remote.error || error) && <ErrorNotice message={error || remote.error} retry={() => { setError(''); remote.refresh(); }} />}{notice && <p className="live-notice" role="status">{notice}</p>}{!board && !remote.error && <p className="app-loading" role="status">Loading the exchange…</p>}{board && <>{updates.data && !fitId && tab === 'offers' && <TradeHandoff inbox={updates.data} compact/>}{updates.error && !fitId && <ErrorNotice message={updates.error} retry={updates.refresh}/>}{posted && !updates.data?.total && board.room && !fitId && <PostedNotice order={posted} room={board.room}/>}{prepared && (example || !draft.length) && tab === 'offers' && <div className="journey-example">
        <div><strong>{fit ? 'These example offers make a Fit.' : 'Try an example trade'}</strong>
          <p>{mixed ? 'Your real offers can match other real offers in this room.' : fit ? 'Everyone can get what they asked for. ' : !members.length ? 'Reset the example to see what one more offer can do. ' : gaps.length ? <>The trade still needs <Lots items={gaps}/>. </> : 'Choose an offer to see how it changes the trade. '}This example uses practice offers.</p>
        </div>{!fitId && <div className="journey-example-actions">
          {lastExampleOffer && <Action primary data-draft-control="example" disabled={disabled} onClick={() => changeDraft(lastExampleOffer, 'example')}>Add {lastExampleOffer.name.split(' · ')[0]}’s offer</Action>}
          {fit && <a className="ui-action ui-primary" data-draft-control="example" href={fitUrl(room,fit.id)}>Review example Fit</a>}
          <Action data-draft-control="reset" onClick={() => resetDraft(prepared.initialProposal,'reset')}>Reset example</Action>
        </div>}</div>}
      {!fitId && <><nav className="app-tabs" aria-label="Room sections">{(['offers', 'fits', 'agreements'] as const).map(value => <a key={value} href={`${roomUrl(room)}${value === 'offers' ? '' : `?tab=${value}`}`} aria-current={tab === value ? 'page' : undefined}>{value === 'offers' ? 'Offers' : value === 'fits' ? 'Suggested Fits' : 'Agreements'}</a>)}</nav>{tab !== 'agreements' && <div className="app-offer-search"><SearchBox label="Search offers" placeholder="Search IF titles or resources…" value={q} onSearch={q => updateQuery({ q, offset: 0 })} /><label className="app-mine"><input type="checkbox" checked={mine} onChange={e => updateQuery({ mine: e.target.checked ? '1' : '', offset: 0 })} /> My IFs</label></div>}</>}
      {fitId ? <>{!agreement && (!fit || fit.id !== fitId) ? <div className="app-empty"><h2>This Fit is no longer available.</h2><p>An IF may have expired, been withdrawn or committed to another Fit. No new approval was recorded here.</p><a className="ui-action" href={roomUrl(room)}>Return to offers</a></div> : <><FitJourney agreed={!!agreement} approvals={votes.length} participants={members.length} hasPayment={hasPayment} participant={isParticipant}/><div className="cp-layout live-layout app-fit-review"><section className="cp-offer-area"><div className="cp-area-toolbar"><h2>{agreement ? 'Recorded transfers' : 'Proposed transfers'}</h2><span>{members.length} participants</span></div><ExchangeCanvas agreed={!!agreement} orders={members} fit={agreement?.fit ?? fit} selected={selected} onSelect={setSelected} /></section><GlassPanel label="Fit approval"><section className="live-inspector-content"><div className="live-inspector-heading"><h2>{agreement ? 'Everyone agreed.' : 'The terms fit.'}</h2><p>{agreement ? 'These exact transfers are saved. Payment and handover are separate steps.' : 'Review every transfer before approving. Your approval commits your IF when everyone agrees.'}</p></div><Transfers fit={(agreement?.fit ?? fit)!} orders={members} /><FeeQuote fit={(agreement?.fit ?? fit)!} orders={members} />{(agreement?.fit ?? fit)?.from && <p className="live-note">Starts {new Date((agreement?.fit ?? fit)!.from!).toLocaleString()}</p>}{(agreement?.fit ?? fit)?.until && <p className="live-note">Expires {new Date((agreement?.fit ?? fit)!.until!).toLocaleString()}</p>}<ul className="live-voters">{members.map(o => <li key={o.id}><span>{o.name}</span><span>{agreement || votes.includes(o.actor) ? 'Approved' : 'Waiting'}</span></li>)}</ul>{!agreement && <><Action primary disabled={disabled || example || !members.some(o => o.actor === board.actor) || votes.includes(board.actor) || !serverFit || serverFit.id !== fitId} onClick={() => void mutate('approve', { id: fitId })}>{example ? 'Practice trade · approval unavailable' : votes.includes(board.actor) ? 'Your approval is saved' : pending ? 'Saving approval…' : members.some(o => o.actor === board.actor) ? 'Approve these exact transfers' : 'Only participants can approve'}</Action><p className="live-note">{example ? 'Make your own offer to trade with real participants.' : 'The other participants see this Fit in My trades. Each person approves their own transfers.'}</p>{example && <a className="ui-action" href="#new-if">Make my own offer</a>}</>}<div className="live-inspector-bottom"><div><span>Fiber payment</span><span>{!hasPayment ? 'No payment in this trade' : !agreement ? 'Not authorized' : isParticipant ? 'See payment details below' : 'Receipts are visible to participants'}</span></div></div></section></GlassPanel></div>{agreement && members.some(o => o.actor === board.actor) && <FiberPayments agreementId={agreement.fit.id} />}</>}</> : tab === 'offers' && agreement ? <section className="app-empty" aria-label="Agreed trade">
        <h2>Everyone agreed to this trade.</h2><p>The transfers are saved. You can view them or start a separate draft in this room.</p>
        <div className="journey-example-actions"><a className="ui-action ui-primary" href={fitUrl(room,agreement.fit.id)}>View agreement</a><Action onClick={() => resetDraft([], 'clear')}>Start a new draft</Action></div>
      </section> : emptyRoom && board.room ? <RoomStart room={board.room} hasAgreements={board.agreementPage.total > 0}/> : tab === 'offers' ? <DraftTools folded={!!updates.data?.total && !draft.length && !prepared && !q && !mine}><div className="cp-layout live-layout"><section className="cp-offer-area" aria-label="Exchange board"><div className="cp-area-toolbar"><div className="cp-segment"><button aria-pressed={map} onClick={() => setMap(true)}>Connections</button><button aria-pressed={!map} onClick={() => setMap(false)}>Offers only</button></div><span className="cp-offer-count">My draft · {members.length} {members.length === 1 ? 'offer' : 'offers'}</span></div>{map && <ExchangeCanvas agreed={!!agreement} orders={members} fit={agreement?.fit ?? fit} selected={current?.id ?? ''} onSelect={inspect} />}<div className="live-proposal-bar"><span role="status">{proposalStatus}</span><button data-draft-control="clear" onClick={() => resetDraft([], 'clear')} disabled={pending || !draft.length}>Clear my draft</button></div><div className="cp-table-heading"><h2>{mine ? 'Your open offers' : 'Open offers'}</h2><span>{board.page.total.toLocaleString()} {q ? 'matching' : 'available'}</span></div>{visible.length ? <div className="live-ledger" role="table" aria-label="Stored conditional offers"><div className="live-ledger-head" role="row"><span role="columnheader">Offer</span><span role="columnheader">Gives up to</span><span role="columnheader">Needs at least</span><span role="columnheader">My draft</span></div>{visible.map(order => <div role="row" key={order.id} className={`live-ledger-row${current?.id === order.id ? ' is-selected' : ''}`}><div role="cell"><button onClick={() => inspect(order.id)}>{order.name}</button><small>{order.actor.startsWith('sample-') ? 'Example participant' : order.actor === board.actor ? 'Your IF' : 'Participant'}{!order.actor.startsWith('sample-') && <> · {order.id.slice(0, 6)}</>}</small></div><div role="cell"><Lots items={order.give} /></div><div role="cell"><Lots items={order.need} /></div><div role="cell"><button className="live-connect" disabled={disabled || (!draft.includes(order.id) && draft.length >= 24)} data-draft-control={'row-' + order.id} aria-label={draft.includes(order.id) ? `Remove ${order.name} from my draft` : `Add ${order.name} to my draft`} aria-pressed={draft.includes(order.id)} onClick={() => changeDraft(order, 'row-' + order.id)}>{draft.includes(order.id) ? 'Remove' : 'Add'}</button></div></div>)}</div> : <div className="live-empty"><h2>{q || mine ? 'No IFs match these filters.' : board.page.offset ? 'No offers on this page.' : 'No offers yet.'}</h2><p>{q || mine ? 'Try another search or show all open offers.' : 'Say what you can give and what you need.'}</p>{q || mine ? <Action onClick={() => updateQuery({ q: '', mine: '', offset: 0 })}>Show all offers</Action> : <a className="ui-action ui-primary" href={`${roomUrl(room)}/new-if`}>Make an offer</a>}</div>}<Pagination {...board.page} disabled={remote.loading} change={offset => updateQuery({ offset })} /><div className="cp-table-footer"><span>{draft.length >= 24 ? '24-participant proposal limit' : 'Only you see this draft. Published offers stay in the room.'}</span><span>Posting is free</span></div></section><GlassPanel label="Offer inspector"><section ref={inspector} tabIndex={-1} className="live-inspector-content">{current ? <><div className="live-inspector-heading"><h2>{current.name}</h2><p>{current.actor.startsWith('sample-') ? 'Example participant' : current.actor === board.actor ? 'Your IF' : 'Conditional offer'}{!current.actor.startsWith('sample-') && <> · {current.id.slice(0, 6)}</>}</p></div><dl className="live-terms"><div><dt>Gives up to</dt><dd><Lots items={current.give} /></dd></div><div><dt>Needs at least</dt><dd><Lots items={current.need} /></dd></div></dl>{(current.from || current.until) && <p className="live-note">Available {current.from ? new Date(current.from).toLocaleString() : 'now'}{current.until ? ` until ${new Date(current.until).toLocaleString()}` : ''}.</p>}<Action data-draft-control="inspector" onClick={() => changeDraft(current, 'inspector')} disabled={disabled || (!draft.includes(current.id) && draft.length >= 24)}>{draft.includes(current.id) ? 'Remove from my draft' : 'Add to my draft'}</Action>{current.actor === board.actor && <details className="live-withdraw"><summary>Withdraw this IF</summary><p>This takes your published offer out of the room for everyone. Any pending trade using it can no longer complete.</p><Action disabled={disabled} onClick={() => void mutate('withdraw', { id: current.id })}>Confirm withdrawal</Action></details>}</> : <div className="live-inspector-heading"><h2>Your conditions come first.</h2><p>Publish an IF or select an offer to inspect its terms.</p></div>}{fit || agreement ? <a className="ui-action ui-primary app-review-link" href={fitUrl(room, (agreement?.fit ?? fit)!.id)}>{agreement ? 'Open agreement' : 'Review Fit'}</a> : <p className="live-note">Add offers to your draft to see whether everyone can get what they want.</p>}{!example && !missing && members.some(o => o.actor === board.actor) && <a className="ui-action app-review-link" href={`#openings/new?${new URLSearchParams({ room, members: draft.join('~') })}`}>Share Opening</a>}<div className="live-inspector-bottom"><div><span>{proposalStatus}</span></div><div><span>Fiber payment</span><span>Not authorized</span></div></div></section></GlassPanel></div></DraftTools> : tab === 'fits' ? <section className="app-fit-list" aria-label="Suggested Fits"><p className="live-note">{board.room?.example ? 'Examples match only other examples in this room. Your own IFs match real participants across rooms.' : 'Suggestions connect offers on the current search page with compatible IFs across rooms.'} {board.truncated ? 'The search limit was reached; more Fits may exist.' : 'New IFs are checked automatically.'}</p>{board.fits.length ? <ul>{board.fits.map(f => <li key={f.id}><a href={fitUrl(room, f.id)}><div><h2>{f.orders.map(id => orders.find(o => o.id === id)?.name).join(' + ')}</h2><p>{f.orders.length} participants · {f.voters.length} approved{f.fee ? ' · CKB via Fiber' : ''}</p></div><span>Review Fit →</span></a></li>)}</ul> : <div className="app-empty"><h2>No compatible Fit found here yet.</h2><p>Try another search page, publish an IF or connect offers yourself.</p><a className="ui-action" href={roomUrl(room)}>Browse offers</a></div>}<Pagination {...board.page} scope="Offers searched" disabled={remote.loading} change={offset => updateQuery({ offset })} /></section> : <section className="app-fit-list" aria-label="Agreements">{board.agreements.length ? <ul>{board.agreements.map(a => <li key={a.fit.id}><a href={fitUrl(room, a.fit.id)}><div><h2>{a.members.map(o => o.name).join(' + ')}</h2><p>{a.members.length} participants · agreed <time dateTime={a.acceptedAt}>{new Date(a.acceptedAt).toLocaleString()}</time></p></div><span>View agreement →</span></a></li>)}</ul> : <div className="app-empty"><h2>No agreements yet.</h2><p>When every participant approves a Fit, its exact transfers are recorded here.</p></div>}<Pagination {...board.agreementPage} disabled={remote.loading} change={agreementOffset => updateQuery({ agreementOffset })} /></section>}
    </>}<PageFooter /></main></AppShell>;
}
