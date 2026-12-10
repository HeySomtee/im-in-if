import { draftPrefix } from "./navigation";
import { useEffect, useState } from 'react';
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
      if (!key || !(key === 'im-in-if.room-draft' || key.startsWith('im-in-if.if-draft.'))) continue;
      try {
        const draft = JSON.parse(localStorage.getItem(storedKey) ?? 'null');
        if (!draft || typeof draft !== 'object') continue;
        const title = typeof draft.name === 'string' ? draft.name.trim().slice(0, 80) : '';
        const hasTerms = ['give', 'need'].some(side => Array.isArray(draft[side]) && draft[side].some((row: { resource?: unknown }) => typeof row?.resource === 'string' && row.resource.trim()));
        if (!title && !hasTerms) continue;
        result.push({ title: title || 'Untitled IF', href: key === 'im-in-if.room-draft' ? '#rooms/new' : `${roomUrl(key.slice('im-in-if.if-draft.'.length))}/new-if`, kind: key === 'im-in-if.room-draft' ? 'Room draft' : 'IF draft' });
      } catch { /* A malformed local draft must not break your work. */ }
    }
  } catch { /* Storage can be disabled; persisted work remains available. */ }
  return result;
}
export function MyExchange({ params }: { params: URLSearchParams }) {
  const tab = ['fits', 'agreements'].includes(params.get('tab') ?? '') ? params.get('tab')! : 'ifs';
  const q = params.get('q') ?? '';
  const remote = useRemote<Board>(`activity?${new URLSearchParams({ q, offset: params.get('offset') ?? '0', agreementOffset: params.get('agreementOffset') ?? '0', matches: tab === 'agreements' ? '0' : '1' })}`, 5000);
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
  const next = nextFit && nextFitRoom ? {
    title: firstFit ? 'Your conditions have company.' : 'Your approval is saved.',
    body: firstFit ? 'Check what each participant gives and receives before you approve.' : 'The other participants still need to approve these same terms. Check their responses here.',
    href: fitUrl(nextFitRoom, nextFit.id), label: firstFit ? 'Review your next Fit' : 'View approvals',
  } : latestAgreement && agreementRoom ? {
    title: 'Your agreement is saved.', body: 'Return to the exact transfers to check payment receipts and physical handover status.',
    href: fitUrl(agreementRoom, latestAgreement.fit.id), label: 'Open your agreement',
  } : offers.length ? {
    title: 'Give your IF a chance to connect.', body: 'Share its room with people who could contribute another part of the exchange.',
    href: roomUrl(offers[0].room), label: 'Open your room',
  } : null;
  const firstUse = !q && !board?.page.total && !board?.agreementPage.total && !board?.fits.length;
  const showSidebar = !!next || drafts.length > 0;
  return <AppShell personal><main className="app-page journey-page"><div className="app-heading"><div><h1>Your exchange.</h1><p>Pick up where you left off. Your conditions, possible Fits and agreements.</p></div>{!(firstUse && tab === 'ifs') && <a className="ui-action ui-primary" href="#rooms?intent=post">Write an IF <Arrow/></a>}</div>
    <nav className="app-tabs journey-tabs" aria-label="Your exchange sections">{(['ifs', 'fits', 'agreements'] as const).map(value => <a key={value} href={`#me${value === 'ifs' ? '' : `?tab=${value}`}`} aria-current={tab === value ? 'page' : undefined}>{value === 'ifs' ? 'Your IFs' : value === 'fits' ? 'Fits for you' : 'Agreements'}{board && value !== 'fits' && <span>{value === 'ifs' ? board.page.total : board.agreementPage.total}</span>}</a>)}</nav>
    {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh}/>}
    {!board && !remote.error && <div className="journey-loading" role="status">Loading your exchange…<i/><i/><i/></div>}
    {board && <div className={`journey-layout${showSidebar ? '' : ' is-first-use'}`}><section className="journey-work" aria-label={tab === 'ifs' ? 'Your open IFs' : tab === 'fits' ? 'Your possible Fits' : 'Your agreements'}>
      {tab !== 'agreements' && <SearchBox label="Search your IFs" placeholder="Search your IFs or resources…" value={q} onSearch={q => updateQuery({ q, offset: 0 })}/>}
      {tab === 'ifs' ? offers.length ? <><div className="journey-list-heading"><h2>Your open conditions</h2><span>Across all rooms</span></div><ul className="journey-offer-list">{offers.map(order => <li key={order.id}><div className="journey-offer-title"><div><h3>{order.name}</h3><a href={roomUrl(order.room)}>{roomName(order.room)}</a></div><span className="journey-state">Open IF</span></div><dl className="journey-mini-terms"><div><dt>Offer up to</dt><dd><Lots items={order.give}/></dd></div><div><dt>Need at least</dt><dd><Lots items={order.need}/></dd></div></dl><div className="journey-offer-foot"><span>{order.until ? `Open until ${new Date(order.until).toLocaleDateString()}` : 'Open until withdrawn or agreed'}</span><a href={`${roomUrl(order.room)}?mine=1&q=${encodeURIComponent(order.name)}`}>Open in room <Arrow/></a></div></li>)}</ul></> : <div className="journey-empty"><h2>{q ? 'No IFs match your search.' : 'Start with your own “if”.'}</h2><p>{q ? 'Try another title or resource. Your other offers are still in your exchange.' : 'Something you can give. Something that makes the exchange worthwhile. Put those conditions together and let other people bring theirs.'}</p>{q ? <a className="ui-action" href="#me">Clear search</a> : <a className="ui-action ui-primary" href="#rooms?intent=post">Write your first IF <Arrow/></a>}<div className="journey-empty-sequence"><span>Set your conditions</span><Arrow/><span>Find a Fit</span><Arrow/><span>Agree & complete</span></div></div>
      : tab === 'fits' ? <><div className="journey-list-heading"><h2>Where your conditions meet</h2></div><p className="journey-explanation">Fits involving your IFs on this search page. {board.truncated ? 'Search reached its limit; more combinations may exist.' : 'Checked again as offers change.'}</p>{board.fits.length ? <ul className="journey-fit-list">{board.fits.map(fit => { const own = board.orders.find(order => fit.orders.includes(order.id) && order.actor === board.actor)!; const waiting = fit.voters.includes(board.actor); return <li key={fit.id}><div><span className="journey-state">{waiting ? 'Your approval is saved' : 'Ready for your review'}</span><h3>{own.name}</h3><p>{fit.orders.length} participants · {fit.voters.length} approved{fit.fee ? ' · CKB via Fiber' : ''}</p><p>{fit.orders.filter(id => id !== own.id).map(id => board.orders.find(order => order.id === id)?.name).filter(Boolean).join(' + ')}</p></div><a className={`ui-action${waiting ? '' : ' ui-primary'}`} href={fitUrl(own.room, fit.id)}>{waiting ? 'View approvals' : 'Review Fit'} <Arrow/></a></li>; })}</ul> : <div className="journey-empty"><h3>No shared Fit found yet.</h3><p>{offers.length ? 'Keep your IF open, invite people into its room, or explore other offers. A new contribution can complete the exchange.' : 'Post your conditions first. Compatible combinations involving your IFs will appear here.'}</p><a className="ui-action" href={offers[0] ? roomUrl(offers[0].room) : '#rooms?intent=post'}>{offers[0] ? 'Open your room' : 'Choose a room'} <Arrow/></a></div>}</>
      : <><div className="journey-list-heading"><h2>Keep the exchange moving</h2><span>Your recorded agreements</span></div>{board.agreements.length ? <ul className="journey-fit-list">{board.agreements.map(agreement => { const own = agreement.members.find(order => order.actor === board.actor)!; return <li key={agreement.fit.id}><div><span className="journey-state">Everyone agreed</span><h3>{own.name}</h3><p>{agreement.members.length} participants · {new Date(agreement.acceptedAt).toLocaleDateString()}</p><p>Open the agreement for payment receipts and handover status.</p></div><a className="ui-action ui-primary" href={fitUrl(own.room, agreement.fit.id)}>Open settlement <Arrow/></a></li>; })}</ul> : <div className="journey-empty"><h3>Shared terms become a shared plan.</h3><p>When everyone approves a Fit involving you, it stays here. Payments and physical handover are tracked separately.</p><a className="ui-action" href="#me?tab=fits">See Fits for you <Arrow/></a></div>}</>}
      <Pagination scope={tab === 'fits' ? 'Your IFs searched' : undefined} {...(tab === 'agreements' ? board.agreementPage : board.page)} disabled={remote.loading} change={offset => updateQuery(tab === 'agreements' ? { agreementOffset: offset } : { offset })}/>
    </section>{showSidebar && <div className="journey-sidebar">{next && <GlassPanel label="Your next move"><div className="journey-side-content"><h2>{next.title}</h2><p>{next.body}</p><a className="ui-action ui-primary" href={next.href}>{next.label} <Arrow/></a><div className="journey-side-note"><h3>You stay in control.</h3><p>An IF states your terms. A Fit is a proposal. Approval, payment and physical handover are separate decisions.</p></div></div></GlassPanel>}{drafts.length > 0 && <section className="journey-drafts" aria-label="Saved drafts"><h2>Pick up a draft</h2><ul>{drafts.map(draft => <li key={draft.href}><a href={draft.href}><div><strong>{draft.title}</strong><span>{draft.kind} · saved in this browser</span></div><Arrow/></a></li>)}</ul></section>}</div>}</div>}
    <PageFooter/>
  </main></AppShell>;
}