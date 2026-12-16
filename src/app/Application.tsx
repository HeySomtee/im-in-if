import type { TradeInbox } from "../server/trade-inbox";
import { watchTrades } from "./live";
import { InboxContext } from "./navigation";
import { CurrencyFits, CurrencyFitReview, PrepareCurrencyFit, NetworkReadiness } from "./CurrencyFits";
import { Account } from "./Account";
import { ProviderDirectory, MyProvider, ProviderDetail, ProviderQuoteReview, ProviderRequests } from './Providers';
import { Market } from './Market';
import { Openings, ShareOpening, OpeningDetail, ConnectOpening, CounterOpening } from './Openings';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Store, Board } from '../server/store';
import { Action } from '../design/system';
import { AssistedComposer, OpeningAssistant } from './Assistance';
import { OpeningSequence } from "./OpeningSequence";
import { Workspace } from './Workspace';
import { Home } from './Home';
import { MyExchange } from './MyExchange';
import { AppShell, ErrorNotice, PageFooter, Pagination, SearchBox, accountAccessUrl, api, establishSession, generalOfferDraftKey, needsInvitation, offerReviewUrl, readDraft, safeReturnHash, removeDraft, roomUrl, updateQuery, useRemote, writeDraft } from './navigation';
import './workspace.css';
import './application.css';

type RoomPage = ReturnType<Store['listRooms']>;
function offerDestination(room: string, intent?: string | null) {
  if (intent === 'items') return '#new-if?' + new URLSearchParams({ room });
  if (intent === 'offer') return offerReviewUrl(room);
  return roomUrl(room) + (intent === 'post' ? '/new-if' : '');
}
function Rooms({ params }: { params: URLSearchParams }) {
  const q = params.get('q') ?? '', offset = params.get('offset') ?? '0', intent = params.get('intent');
  const choosing = intent === 'post' || intent === 'offer' || intent === 'items';
  const mine = params.get('mine') === '1';
  const newRoom = choosing ? `#rooms/new?intent=${intent}` : '#rooms/new';
  const remote = useRemote<RoomPage>(`rooms?${new URLSearchParams({ q, offset, ...(mine ? { mine: '1' } : {}) })}`);
  const pastLastPage = !!remote.data && remote.data.total > 0 && remote.data.offset >= remote.data.total;
  const searchInput = useRef<HTMLInputElement>(null);
  function clearSearch() {
    updateQuery({ q: '', offset: 0 });
    searchInput.current?.focus();
  }
  function view(owned: boolean) {
    const query = new URLSearchParams(params);
    query.delete('offset');
    if (owned) query.set('mine', '1'); else query.delete('mine');
    return '#rooms' + (query.size ? `?${query}` : '');
  }
  return <AppShell><main className="app-page app-directory">
    {(intent === 'offer' || intent === 'items') && <a className="app-back" href="#new-if">Back to your offer</a>}
    <div className="app-heading"><div><h1>{choosing ? 'Choose a trade room' : 'Trade rooms'}</h1>
      <p>{choosing ? 'Pick the room where people should see your offer. You can also create one to share with someone.' : 'Find a room by its name or description.'}</p></div>
      <a className="ui-action" href={newRoom}>Create a room</a></div>
    <nav className="app-tabs room-scope" aria-label="Trade room filters">
      <a href={view(false)} aria-current={!mine ? 'page' : undefined}>All rooms</a><a href={view(true)} aria-current={mine ? 'page' : undefined}>My rooms</a>
    </nav>
    {mine && <p className="room-scope-note">Rooms you created with this account.</p>}
    <SearchBox label="Search rooms" placeholder="Search rooms…" inputRef={searchInput} value={q} onSearch={value => updateQuery({ q: value, offset: 0 })}/>
    {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh}/>}
    {!remote.data && !remote.error && <p className="app-loading" role="status">Searching rooms…</p>}
    {remote.data && <>{remote.data.items.length ? <><div className="app-list-label"><span>Room</span><span>{choosing ? 'Next step' : 'Open offers'}</span></div>
      <ul className="room-results">{remote.data.items.map(room => <li key={room.id}><a href={offerDestination(room.id, intent)}>
        <div><h2>{room.name}</h2><p>{room.description || 'Open this room to see its offers.'}{room.example && <span className="room-example-note"> Includes a guest example. Real offers trade separately.</span>}</p></div>
        <span className="room-count">{choosing ? 'Choose room' : room.offerCount.toLocaleString()}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg></span>
      </a></li>)}</ul></> : <div className="app-empty"><h2 aria-live="polite">{pastLastPage ? 'No more rooms on this page.' : q ? 'No rooms match that search.' : mine ? 'You haven’t created a room yet.' : 'No trade rooms yet.'}</h2>
        <p>{pastLastPage ? 'Use Previous to return to the available rooms.' : q ? 'Try part of the room name or clear your search to browse.' : 'Create a room, then share its link with someone you want to trade with.'}</p>
        {!pastLastPage && (q ? <Action onClick={clearSearch}>Clear search</Action> : <a className="ui-action ui-primary" href={newRoom}>Create a room</a>)}</div>}
      {(remote.data.total > 0 || remote.data.offset > 0) && <Pagination {...remote.data} disabled={remote.loading} change={offset => updateQuery({ offset })}/>}</>}
    <PageFooter/>
  </main></AppShell>;
}
const roomDraftKey = 'im-in-if.room-draft';
const blankRoom = () => ({ name: '', description: '', requestId: crypto.randomUUID() });
function NewRoom({ intent }: { intent?: string }) {
  const [draft, setDraft] = useState(() => readDraft(roomDraftKey, blankRoom));
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  const back = intent === 'offer' || intent === 'post' || intent === 'items' ? `#rooms?intent=${intent}` : '#rooms';
  useEffect(() => writeDraft(roomDraftKey, draft), [draft]);
  return <AppShell><main className="app-page app-create">
    <a className="app-back" href={back}>Back to trade rooms</a>
    <div className="app-heading"><div><h1>Create a trade room</h1><p>Give your room a name so other people can find it or join from its link.</p></div></div>
    <form className="app-form" onSubmit={async event => {
      event.preventDefault();
      if (pending) return;
      if (needsInvitation()) { writeDraft(roomDraftKey, draft); location.hash = accountAccessUrl(); return; }
      setPending(true); setError('');
      try {
        const room = await api<{ id: string }>('rooms', draft);
        removeDraft(roomDraftKey);
        location.hash = offerDestination(room.id, intent);
      } catch (err) { setError((err as Error).message); } finally { setPending(false); }
    }}><fieldset disabled={pending}>
      <label>Room name<input required maxLength={64} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Saturday swaps"/></label>
      <label>Description <span className="app-optional">Optional</span><textarea rows={3} maxLength={280} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="What do you trade here?"/></label>
      <p className="live-note">Anyone using the app can see this room. Creating a room and posting offers are free.</p>
      {error && <ErrorNotice message={error}/>}
      <div className="app-form-actions"><Action primary type="submit">{pending ? 'Creating room…' : needsInvitation() ? 'Join or sign in to create room' : intent === 'offer' ? 'Create room and review offer' : 'Create room'}</Action>
        <a href={back}>Cancel</a><button type="button" onClick={() => { setDraft(blankRoom()); setError(''); }}>Clear draft</button></div>
      <p className="app-draft-note">This browser saves your draft.</p>
    </fieldset></form>
  </main></AppShell>;
}
function NewIf({ room, general = false, review = false }: { room: string; general?: boolean; review?: boolean }) {
  const [reviewing, setReviewing] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistantButton = useRef<HTMLButtonElement>(null);
  const reviewChanged = useCallback((next: boolean) => {
    setReviewing(next);
    if (next) setAssistantOpen(false);
  }, []);
  function closeAssistant() {
    setAssistantOpen(false);
    assistantButton.current?.focus();
  }
  const remote = useRemote<Board>(room ? `board?${new URLSearchParams({ room, matches: '0' })}` : null);
  const chosen = remote.data?.room;
  const back = general ? '#me' : roomUrl(room);
  const chooseRoom = () => { location.hash = '#rooms?intent=offer'; };
  const returnTo = general ? offerReviewUrl(room) : `${roomUrl(room)}/new-if?review=1`;
  return <AppShell personal={general}><main className="app-page app-create">
    <a className="app-back" href={back}>{general ? 'Back to my trades' : `Back to ${chosen?.name ?? 'room'}`}</a>
    <div className="app-heading offer-heading">
      <h1>{reviewing ? 'Review your offer' : 'Make an offer'}</h1>
      {!reviewing && (!room || chosen) && <Action ref={assistantButton} className="offer-ai-toggle"
        aria-controls="offer-draft-assistant" aria-expanded={assistantOpen} onClick={() => setAssistantOpen(!assistantOpen)}>
        <span aria-hidden="true" className="assist-mark">✳</span> Draft with AI
      </Action>}
      <p>{reviewing ? 'Check what you give and what you want before publishing.' : 'What can you give someone, and what would you like in return?'}</p>
    </div>
    {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh}/>}
    {room && !remote.data && !remote.error && <p role="status">Opening your draft…</p>}
    {general && !reviewing && (!room || chosen) && <p className="offer-room">
      {chosen && <span>Posting in <strong>{chosen.name}</strong></span>}
      <a className="journey-text-link" href="#rooms?intent=items">{chosen ? 'Change room' : 'Choose a room to see its items'}</a>
    </p>}
    {(!room || chosen) && <AssistedComposer room={room} roomName={chosen?.name} draftKey={general ? generalOfferDraftKey : undefined}
      assistantOpen={assistantOpen} closeAssistant={closeAssistant}
      chooseRoom={general ? chooseRoom : undefined} startInReview={review} onReviewChange={reviewChanged} joinToPublish={room && needsInvitation() ? accountAccessUrl(returnTo) : undefined}
      close={() => { location.hash = back; }} save={async value => {
        const posted = await api<{ id: string }>('orders', { ...value, room });
        location.hash = `${roomUrl(room)}?posted=${encodeURIComponent(posted.id)}`;
        return true;
      }}/>}
  </main></AppShell>;
}
export function Application({ hash }: { hash: string }) {
  return <><OpeningSequence replayToken={0} targetSelector=".live-workspace .identity-target" fitValid={false} proposalKey="entrance"/><SessionRoutes hash={hash}/></>;
}
function SessionRoutes({ hash }: { hash: string }) {
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [sessionEnded,setSessionEnded]=useState(false);
  function bootstrap() { setError(''); void establishSession().then(() => setReady(true)).catch(err => {setError(err.message);setSessionEnded(err.code==='SESSION_ENDED');}); }
  useEffect(bootstrap, []);
  useEffect(() => ready ? watchTrades() : undefined, [ready]);
  const inbox = useRemote<TradeInbox>(ready ? 'trade-inbox' : null, 10000);
  if (!ready) return <AppShell ready={false} home={!hash || hash === '#'}><main className="app-page">{error ? <><ErrorNotice message={error} retry={bootstrap} />{sessionEnded&&<div className="app-empty"><p>Your saved exchange remains intact. Continue to sign in with your recovery key or linked wallet.</p><button className="ui-action ui-primary" onClick={()=>void api('session/start',{confirm:true}).then(()=>{location.hash='#account';location.reload();}).catch(e=>setError(e.message))}>Start a new session</button></div>}</> : <p className="app-loading" role="status">Opening I’m In If…</p>}</main></AppShell>;
  return <InboxContext.Provider value={inbox}><Routes hash={hash}/></InboxContext.Provider>;
}
function Routes({ hash }: { hash: string }) {
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  let parts: string[] = [];
  try { parts = path.split('/').map(decodeURIComponent); } catch { /* Render a safe not-found view for malformed URLs. */ }
  const params = new URLSearchParams(query);
  if (!path || path === 'landing') return <Home />;
  if (path === 'openings') return <Openings params={params}/>;
  if (path === 'openings/new') return <ShareOpening key={hash} params={params}/>;
  if (parts[0] === 'openings' && parts[1]) {
    if (parts.length === 2) return <OpeningDetail key={parts[1]} id={parts[1]} counterId={params.get('counter')}/>;
    if (parts.length === 3 && parts[2] === 'connect') return <ConnectOpening key={parts[1]} id={parts[1]} params={params}/>;
    if (parts.length === 3 && parts[2] === 'assistant') return <OpeningAssistant key={parts[1]} id={parts[1]}/>;
    if (parts.length === 4 && parts[2] === 'counter') return <CounterOpening key={hash} id={parts[1]} target={parts[3]} params={params}/>;
  }
  if (path === 'currency-fits') return <CurrencyFits params={params}/>;
  if (path === 'currency-fits/new') return <PrepareCurrencyFit key={params.get('quote')??''} quote={params.get('quote')??''} params={params}/>;
  if (parts.length===2 && parts[0]==='currency-fits') return <CurrencyFitReview key={parts[1]} id={parts[1]}/>;
  if (path === 'network') return <NetworkReadiness/>;
  if (path === 'providers') return <ProviderDirectory params={params}/>;
  if (path === 'providers/mine') return <MyProvider/>;
  if (path === 'providers/requests') return <ProviderRequests params={params}/>;
  if (parts.length === 3 && parts[0] === 'providers' && parts[1] === 'quote') return <ProviderQuoteReview key={parts[2]} id={parts[2]}/>;
  if (parts.length === 2 && parts[0] === 'providers') return <ProviderDetail key={parts[1]} id={parts[1]}/>;
  if (path === 'market') return <Market/>;
  if (path === 'account') return <Account next={safeReturnHash(params.get('next'))}/>;
  if (path === 'me') return <MyExchange params={params} />;
  if (path === 'rooms' || path === 'board') return <Rooms params={params} />;
  if (path === 'new-if') return <NewIf key={`general-${params.get('room') ?? ''}-${params.get('review') ?? ''}`} room={params.get('room') ?? ''} general review={params.get('review') === '1'}/>;
  if (path === 'rooms/new') return <NewRoom intent={params.get('intent') ?? undefined} />;
  if (parts.length === 3 && parts[0] === 'rooms' && parts[2] === 'new-if') return <NewIf key={parts[1] + (params.get('review') ?? '')} room={parts[1]} review={params.get('review') === '1'}/>;
  if (parts[0] === 'rooms' && parts[1] && (parts.length === 2 || (parts.length === 4 && parts[2] === 'fit'))) return <Workspace key={parts[1] + (parts[3] ?? '')} room={parts[1]} fitId={parts[3]} params={params} />;
  return <AppShell><main className="app-page"><div className="app-empty"><h1>This page isn’t here.</h1><p>The link may be incomplete. Search rooms to find your exchange.</p><a className="ui-action ui-primary" href="#rooms">Search rooms</a></div></main></AppShell>;
}
