import type { TradeInbox } from "../server/trade-inbox";
import { TradeHandoff } from "./TradeHandoff";
import { InboxContext } from "./navigation";
import { draftPrefix, generalOfferDraftKey } from "./navigation";
import { useContext, useEffect, useState } from 'react';
import type { Board } from '../server/store';
import { GlassPanel, Lots } from '../design/system';
import { AppShell, ErrorNotice, PageFooter, Pagination, SearchBox, fitUrl, roomUrl, updateQuery, useRemote } from './navigation';
import { Arrow } from './Journey';

type LocalDraft = { title: string; href: string; kind: string };
function localDrafts(): LocalDraft[] {
  const result: LocalDraft[] = [];
  try {
    for (let index = 0; index < Math.min(localStorage.length, 500) && result.length < 8; index++) {
      const storedKey = localStorage.key(index);
      if(!storedKey?.startsWith(draftPrefix()))continue;
      const key=storedKey.slice(draftPrefix().length);
      if (!key || !(key === generalOfferDraftKey || key === 'im-in-if.room-draft' || key.startsWith('im-in-if.if-draft.'))) continue;
      try {
        const draft = JSON.parse(localStorage.getItem(storedKey) ?? 'null');
        if (!draft || typeof draft !== 'object') continue;
        const title = (typeof draft.name === 'string' ? draft.name.trim() : '') || [draft.give?.[0]?.resource, draft.need?.[0]?.resource].filter(item => typeof item === 'string' && item.trim()).join(' for ').slice(0, 80);
        const hasTerms = ['give', 'need'].some(side => Array.isArray(draft[side]) && draft[side].some((row: { resource?: unknown }) => typeof row?.resource === 'string' && row.resource.trim()));
        if (!title && !hasTerms) continue;
        result.push({ title: title || 'Untitled offer', href: key === generalOfferDraftKey ? '#new-if' : key === 'im-in-if.room-draft' ? '#rooms/new' : `${roomUrl(key.slice('im-in-if.if-draft.'.length))}/new-if`, kind: key === 'im-in-if.room-draft' ? 'Room draft' : 'Offer draft' });
      } catch { /* A malformed local draft must not break your work. */ }
    }
  } catch { /* Storage can be disabled; persisted work remains available. */ }
  return result;
}
export function MyExchange({ params }: { params: URLSearchParams }) {
  const tab = ['fits', 'agreements'].includes(params.get('tab') ?? '') ? params.get('tab')! : 'ifs';
  const q = params.get('q') ?? '';
  const remote = useRemote<Board>(`activity?${new URLSearchParams({ q, offset: params.get('offset') ?? '0', agreementOffset: params.get('agreementOffset') ?? '0', matches: tab === 'agreements' ? '0' : '1' })}`, 5000);
  const overview = useContext(InboxContext);
  const updatesOffset = Number(params.get('updatesOffset') ?? 0);
  const updatesPage = useRemote<TradeInbox>(updatesOffset ? 'trade-inbox?offset=' + updatesOffset : null, 10000);
  const updates = updatesOffset ? updatesPage : overview;
  const board = remote.data;
  const [drafts, setDrafts] = useState(localDrafts);
  useEffect(() => { const refresh = () => setDrafts(localDrafts()); addEventListener('focus', refresh); addEventListener('storage', refresh); return () => { removeEventListener('focus', refresh); removeEventListener('storage', refresh); }; }, []);
  const offers = board?.page.ids.flatMap(id => { const order = board.orders.find(item => item.id === id); return order ? [order] : []; }) ?? [];
  const roomName = (id: string) => board?.rooms.find(room => room.id === id)?.name ?? 'Exchange room';
  const readyFits = board?.fits.filter(fit => !fit.voters.includes(board.actor)) ?? [];
  const firstFit = readyFits[0];
  const nextFit = firstFit ?? board?.fits[0];
  const nextFitRoom = nextFit && board?.orders.find(order => nextFit.orders.includes(order.id) && order.actor === board.actor)?.room;
  const latestAgreement = board?.agreements[0];
  const agreementRoom = latestAgreement?.members.find(order => order.actor === board?.actor)?.room;
  const next = updates?.data?.total ? null : nextFit && nextFitRoom ? {
    title: firstFit ? 'A trade is ready to review.' : 'Your approval is saved.',
    body: firstFit ? 'Check what each participant gives and receives before you approve.' : 'The other participants still need to approve these same terms. Check their responses here.',
    href: fitUrl(nextFitRoom, nextFit.id), label: firstFit ? 'Review proposed trade' : 'View approvals',
  } : latestAgreement && agreementRoom ? {
    title: 'Your agreement is saved.', body: 'Return to the exact transfers to check payment receipts and physical handover status.',
    href: fitUrl(agreementRoom, latestAgreement.fit.id), label: 'Open your agreement',
  } : offers.length ? {
    title: 'Invite someone to trade.', body: 'Share the room link with someone who could make a matching offer.',
    href: roomUrl(offers[0].room), label: 'Open your room',
  } : null;
  const firstUse = !q && !board?.page.total && !board?.agreementPage.total && !board?.fits.length;
  const showSidebar = !!next || drafts.length > 0;
  return <AppShell personal><main className="app-page journey-page"><div className="app-heading"><div><h1>My trades</h1><p>Your offers, proposed trades and agreements.</p></div><div className="my-trade-actions"><a href="#rooms?mine=1">My rooms</a>{!(firstUse && tab === 'ifs') && <a className={updates?.data?.attention ? "ui-action" : "ui-action ui-primary"} href="#new-if">Make an offer <Arrow/></a>}</div></div>
    {updates?.data && <TradeHandoff inbox={updates.data}/>}
    {updates?.error && <ErrorNotice message={updates.error} retry={updates.refresh}/>}
    <nav className="app-tabs journey-tabs" aria-label="My trades sections">{(['ifs', 'fits', 'agreements'] as const).map(value => <a key={value} href={`#me${value === 'ifs' ? '' : `?tab=${value}`}`} aria-current={tab === value ? 'page' : undefined}>{value === 'ifs' ? 'My offers' : value === 'fits' ? 'Proposed trades' : 'Agreements'}{board && value !== 'fits' && <span>{value === 'ifs' ? board.page.total : board.agreementPage.total}</span>}</a>)}</nav>
    {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh}/>}
    {!board && !remote.error && <div className="journey-loading" role="status">Loading your trades…<i/><i/><i/></div>}
    {board && <div className={`journey-layout${showSidebar ? '' : ' is-first-use'}`}><section className="journey-work" aria-label={tab === 'ifs' ? 'Your open offers' : tab === 'fits' ? 'Your proposed trades' : 'Your agreements'}>
      {tab !== 'agreements' && (!!q || board.page.total > 0) && <SearchBox label="Search your offers" placeholder="Search your offers or items…" value={q} onSearch={q => updateQuery({ q, offset: 0 })}/>}
      {tab === 'ifs' ? offers.length ? <><div className="journey-list-heading"><h2>My open offers</h2><span>Across all rooms</span></div><ul className="journey-offer-list">{offers.map(order => <li key={order.id}><div className="journey-offer-title"><div><h3>{order.name}</h3><a href={roomUrl(order.room)}>{roomName(order.room)}</a></div><span className="journey-state">Open offer</span></div><dl className="journey-mini-terms"><div><dt>I give up to</dt><dd><Lots items={order.give}/></dd></div><div><dt>I want at least</dt><dd><Lots items={order.need}/></dd></div></dl><div className="journey-offer-foot"><span>{order.until ? `Open until ${new Date(order.until).toLocaleDateString()}` : 'Open until withdrawn or agreed'}</span><a href={roomUrl(order.room)}>Open in room <Arrow/></a></div></li>)}</ul></> : <div className="journey-empty"><h2>{q ? 'No offers match your search.' : 'You haven’t posted an offer yet.'}</h2><p>{q ? 'Try another offer title or item.' : 'Tell people what you can give and what you’d like in return.'}</p>{q ? <a className="ui-action" href="#me">Clear search</a> : <a className="ui-action ui-primary" href="#new-if">Make an offer <Arrow/></a>}</div>
      : tab === 'fits' ? <><div className="journey-list-heading"><h2>Proposed trades</h2></div><p className="journey-explanation">When offers work together, you get a proposed trade called a Fit. {board.truncated ? 'More combinations may exist beyond this search.' : ''}</p>{board.fits.length ? <ul className="journey-fit-list">{board.fits.map(fit => { const own = board.orders.find(order => fit.orders.includes(order.id) && order.actor === board.actor)!; const waiting = fit.voters.includes(board.actor); return <li key={fit.id}><div><span className="journey-state">{waiting ? 'Your approval is saved' : 'Ready for your review'}</span><h3>{own.name}</h3><p>{fit.orders.length} participants · {fit.voters.length} approved{fit.fee ? ' · CKB via Fiber' : ''}</p><p>{fit.orders.filter(id => id !== own.id).map(id => board.orders.find(order => order.id === id)?.name).filter(Boolean).join(' + ')}</p></div><a className={`ui-action${waiting ? '' : ' ui-primary'}`} href={fitUrl(own.room, fit.id)}>{waiting ? 'View approvals' : 'Review trade'} <Arrow/></a></li>; })}</ul> : <div className="journey-empty"><h3>No proposed trades yet.</h3><p>{offers.length ? 'Your offer stays open. Share its room with someone who could take part.' : 'Publish an offer and any matching trades will appear here.'}</p><a className="ui-action" href={offers[0] ? roomUrl(offers[0].room) : '#new-if'}>{offers[0] ? 'Open your room' : 'Make an offer'} <Arrow/></a></div>}</>
      : <><div className="journey-list-heading"><h2>Your agreements</h2></div>{board.agreements.length ? <ul className="journey-fit-list">{board.agreements.map(agreement => { const own = agreement.members.find(order => order.actor === board.actor)!; return <li key={agreement.fit.id}><div><span className="journey-state">Everyone agreed</span><h3>{own.name}</h3><p>{agreement.members.length} participants · {new Date(agreement.acceptedAt).toLocaleDateString()}</p><p>Open the agreement for payment receipts and handover status.</p></div><a className="ui-action ui-primary" href={fitUrl(own.room, agreement.fit.id)}>View agreement <Arrow/></a></li>; })}</ul> : <div className="journey-empty"><h3>No agreements yet.</h3><p>A trade appears here once everyone approves it. Payments and physical handover are tracked separately.</p><a className="ui-action" href="#me?tab=fits">See proposed trades <Arrow/></a></div>}</>}
      <Pagination scope={tab === 'fits' ? 'Your offers searched' : undefined} {...(tab === 'agreements' ? board.agreementPage : board.page)} disabled={remote.loading} change={offset => updateQuery(tab === 'agreements' ? { agreementOffset: offset } : { offset })}/>
    </section>{showSidebar && <div className="journey-sidebar">{next && <GlassPanel label="Your next move"><div className="journey-side-content"><h2>{next.title}</h2><p>{next.body}</p><a className="ui-action ui-primary" href={next.href}>{next.label} <Arrow/></a></div></GlassPanel>}{drafts.length > 0 && <section className="journey-drafts" aria-label="Saved drafts"><h2>Pick up a draft</h2><ul>{drafts.map(draft => <li key={draft.href}><a href={draft.href}><div><strong>{draft.title}</strong><span>{draft.kind} · saved in this browser</span></div><Arrow/></a></li>)}</ul></section>}</div>}</div>}
    <PageFooter/>
  </main></AppShell>;
}
