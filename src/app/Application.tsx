import { CurrencyFits, CurrencyFitReview, PrepareCurrencyFit, NetworkReadiness } from "./CurrencyFits";
import { Account } from "./Account";
import { ProviderDirectory, MyProvider, ProviderDetail, ProviderQuoteReview, ProviderRequests } from './Providers';
import { Market } from './Market';
import { Openings, ShareOpening, OpeningDetail, ConnectOpening, CounterOpening } from './Openings';
import { useEffect, useState } from 'react';
import type { Store, Board } from '../server/store';
import { Action } from '../design/system';
import { AssistedComposer, OpeningAssistant } from './Assistance';
import { Workspace } from './Workspace';
import { Home } from './Home';
import { MyExchange } from './MyExchange';
import { AppShell, ErrorNotice, PageFooter, Pagination, SearchBox, api, establishSession, readDraft, removeDraft, roomUrl, updateQuery, useRemote, writeDraft } from './navigation';
import './workspace.css';
import './application.css';

type RoomPage = ReturnType<Store['listRooms']>;
function Rooms({ params }: { params: URLSearchParams }) {
  const q = params.get('q') ?? '', offset = params.get('offset') ?? '0', choosing = params.get('intent') === 'post';
  const remote = useRemote<RoomPage>(`rooms?${new URLSearchParams({ q, offset })}`);
  return <AppShell><main className="app-page app-directory"><div className="app-heading"><div><h1>{choosing ? 'Choose where to post.' : 'Find your exchange.'}</h1><p>{choosing ? 'Find a room for your IF, or create one for your people.' : 'Search rooms by name, place or what people are exchanging.'}</p></div><a className="ui-action ui-primary" href={choosing ? '#rooms/new?intent=post' : '#rooms/new'}>New room</a></div><SearchBox label="Search rooms" placeholder="Search rooms…" value={q} onSearch={value => updateQuery({ q: value, offset: 0 })} />{remote.error && <ErrorNotice message={remote.error} retry={remote.refresh} />}{!remote.data && !remote.error && <p className="app-loading" role="status">Searching rooms…</p>}{remote.data && <><div className="app-list-label"><span>Room</span><span>Open IFs</span></div>{remote.data.items.length ? <ul className="room-results">{remote.data.items.map(room => <li key={room.id}><a href={choosing ? roomUrl(room.id) + '/new-if' : roomUrl(room.id)}><div><h2>{room.name}</h2><p>{room.example && <span className="journey-example-label">Example room · </span>}{room.description || 'An open space for conditional offers.'}</p></div><span className="room-count">{room.offerCount.toLocaleString()}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg></span></a></li>)}</ul> : <div className="app-empty"><h2>{q ? 'No rooms match that search.' : Number(offset) > 0 ? 'There are no more rooms on this page.' : 'Make space for the first exchange.'}</h2><p>{q ? 'Try a shorter name or another resource.' : 'Create a room, share its link, and let people add their own conditions.'}</p>{q ? <Action onClick={() => updateQuery({ q: '', offset: 0 })}>Clear search</Action> : <a className="ui-action ui-primary" href={choosing ? "#rooms/new?intent=post" : "#rooms/new"}>Create a room</a>}</div>}<Pagination {...remote.data} disabled={remote.loading} change={offset => updateQuery({ offset })} /></>}<PageFooter /></main></AppShell>;
}
const roomDraftKey = 'im-in-if.room-draft';
const blankRoom = () => ({ name: '', description: '', requestId: crypto.randomUUID() });
function NewRoom({ intent }: { intent?: string }) {
  const [draft, setDraft] = useState(() => readDraft(roomDraftKey, blankRoom));
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  useEffect(() => writeDraft(roomDraftKey, draft), [draft]);
  return <AppShell><main className="app-page app-create"><a className="app-back" href="#rooms">Back to rooms</a><div className="app-heading"><div><h1>Create a room.</h1><p>A shared place for people to post what they can give and what they need.</p></div></div><form className="app-form" onSubmit={async event => { event.preventDefault(); if (pending) return; setPending(true); setError(''); try { const room = await api<{ id: string }>('rooms', draft); removeDraft(roomDraftKey); location.hash = roomUrl(room.id) + (intent === 'post' ? '/new-if' : ''); } catch (err) { setError((err as Error).message); } finally { setPending(false); } }}><fieldset disabled={pending}><label>Room name<input autoFocus required maxLength={64} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Give your exchange a name" /></label><label>What brings people here? <span className="app-optional">Optional</span><textarea rows={3} maxLength={280} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="Describe the items, place or community this room is for." /></label><p className="live-note">Rooms are visible to everyone using this app. Share the room link to invite others. Creating a room and posting IFs are free.</p>{error && <ErrorNotice message={error} />}<div className="app-form-actions"><Action primary type="submit">{pending ? 'Creating room…' : 'Create room'}</Action><a href="#rooms">Cancel</a><button type="button" onClick={() => { setDraft(blankRoom()); setError(''); }}>Discard draft</button></div><p className="app-draft-note">Your draft stays in this browser when you leave.</p></fieldset></form></main></AppShell>;
}
function NewIf({ room }: { room: string }) {
  const remote = useRemote<Board>(`board?${new URLSearchParams({ room, matches: '0' })}`);
  return <AppShell><main className="app-page app-create"><a className="app-back" href={roomUrl(room)}>Back to {remote.data?.room?.name ?? 'room'}</a><div className="app-heading"><div><h1>Write an IF.</h1><p>Set your terms. A Fit must satisfy every participant’s conditions.</p></div></div>{remote.error && <ErrorNotice message={remote.error} retry={remote.refresh} />}{!remote.data && !remote.error && <p role="status">Opening your draft…</p>}{remote.data && <AssistedComposer room={room} resources={[...new Set(remote.data.orders.flatMap(o => [...o.give, ...o.need].map(l => l.resource)))]} close={() => { location.hash = roomUrl(room); }} save={async value => { const posted = await api<{ id: string }>('orders', { ...value, room }); location.hash = `${roomUrl(room)}?mine=1&posted=${encodeURIComponent(posted.id)}`; return true; }} />}</main></AppShell>;
}
export function Application({ hash }: { hash: string }) {
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [sessionEnded,setSessionEnded]=useState(false);
  function bootstrap() { setError(''); void establishSession().then(() => setReady(true)).catch(err => {setError(err.message);setSessionEnded(err.code==='SESSION_ENDED');}); }
  useEffect(bootstrap, []);
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  let parts: string[] = [];
  try { parts = path.split('/').map(decodeURIComponent); } catch { /* Render a safe not-found view for malformed URLs. */ }
  const params = new URLSearchParams(query);
  if (!ready) return <AppShell ready={false} home={!path}><main className="app-page">{error ? <><ErrorNotice message={error} retry={bootstrap} />{sessionEnded&&<div className="app-empty"><p>Your saved exchange remains intact. Continue to sign in with your recovery key or linked wallet.</p><button className="ui-action ui-primary" onClick={()=>void api('session/start',{confirm:true}).then(()=>{location.hash='#account';location.reload();}).catch(e=>setError(e.message))}>Start a new session</button></div>}</> : <p className="app-loading" role="status">Opening I’m In If…</p>}</main></AppShell>;
  if (!path || path === 'landing') return <Home />;
  if (path === 'openings') return <Openings params={params}/>;
  if (path === 'openings/new') return <ShareOpening key={hash} params={params}/>;
  if (parts[0] === 'openings' && parts[1]) {
    if (parts.length === 2) return <OpeningDetail key={parts[1]} id={parts[1]}/>;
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
  if (path === 'account') return <Account/>;
  if (path === 'me') return <MyExchange params={params} />;
  if (path === 'rooms' || path === 'board') return <Rooms params={params} />;
  if (path === 'rooms/new') return <NewRoom intent={params.get('intent') ?? undefined} />;
  if (parts.length === 3 && parts[0] === 'rooms' && parts[2] === 'new-if') return <NewIf key={parts[1]} room={parts[1]} />;
  if (parts[0] === 'rooms' && parts[1] && (parts.length === 2 || (parts.length === 4 && parts[2] === 'fit'))) return <Workspace key={parts[1] + (parts[3] ?? '')} room={parts[1]} fitId={parts[3]} params={params} />;
  return <AppShell><main className="app-page"><div className="app-empty"><h1>This page isn’t here.</h1><p>The link may be incomplete. Search rooms to find your exchange.</p><a className="ui-action ui-primary" href="#rooms">Search rooms</a></div></main></AppShell>;
}
