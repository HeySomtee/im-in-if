import { useState } from 'react';
import type { Store } from '../server/store';
import { AppShell, ErrorNotice, PageFooter, roomUrl, useRemote } from './navigation';
import { ExchangeIdentity } from './ExchangeIdentity';
import './home.css';

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">{diagonal ? <path d="M6 18 18 6M6 6h12v12" /> : <path d="M4 12h16m-6-6 6 6-6 6" />}</svg>;
}
function ExchangeGlass() {
  return <figure className="landing-glass" aria-label="Example laptop exchange">
    <svg className="landing-drawing" viewBox="0 0 640 480" fill="none" aria-hidden="true">
      <g className="landing-construction"><path d="M40 52H600V428H40ZM40 428 192 52M448 428 600 52M0 240H640M320 0V480" /><path d="M24 52H56M40 36V68M584 52H616M600 36V68M24 428H56M40 412V444M584 428H616M600 412V444" /></g>
      <g className="landing-paths"><path d="M10 150H138V214H235M0 160H126V226H235M640 320H508V250H404M640 330H520V238H404M180 480V371H280V322M192 480V383H292V322" /></g>
      <g className="landing-ports">{[[138,150],[235,214],[404,250],[508,320],[280,371],[292,322]].map(([x,y]) => <rect key={`${x}-${y}`} x={x-2} y={y-2} width="4" height="4" />)}</g>
    </svg>
    <div className="landing-plane landing-plane-back" aria-hidden="true"><span>MAYA HAS A SPARE DOCK</span><i/><i/><i/></div>
    <div className="landing-plane landing-plane-middle" aria-hidden="true"><span>THE REPAIR SHOP WANTS IT</span><div className="landing-plane-axis"/></div>
    <div className="landing-plane landing-plane-front"><div className="landing-glass-caption"><span>Laptop exchange</span><span>Example</span></div><ExchangeIdentity /><div className="landing-glass-bottom"><span>One offer short</span><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" aria-hidden="true"><path d="m14 2 12 12-12 12L2 14Z"/><path d="m9 14 3 3 7-7"/></svg></div></div>
    <figcaption><span className="landing-registration" aria-hidden="true"/> Maya’s dock could complete the trade.</figcaption>
  </figure>;
}
export function Home() {
  const [query, setQuery] = useState('');
  const rooms = useRemote<ReturnType<Store['listRooms']>>('rooms?limit=3');

  return <AppShell home><main className="landing-page">
    <section className="landing-hero">
      <div className="landing-intro">
        <h1>Trade what you have.<br/><span>Get what you need.</span></h1>
        <p>Maya wants a Dell. The laptop trade is one offer short, and a repair shop wants her spare dock. Try adding the shop’s offer to see who gets what.</p>
        <div className="landing-entry">
          <a className="ui-action ui-primary" href="#rooms/exchange">Try the laptop trade <Arrow/></a>
          <a className="landing-offer-link" href="#new-if">Make an offer <Arrow diagonal/></a>
        </div>
        <small className="landing-guest-note">Try the example as a guest. No wallet needed.</small>
      </div>
      <ExchangeGlass/>
    </section>
    <section className="landing-discovery" aria-labelledby="landing-rooms-title">
      <div className="landing-section-heading"><h2 id="landing-rooms-title">Browse trade rooms</h2><a href="#rooms">See all rooms <Arrow/></a></div>
      <form className="landing-search app-search" role="search" onSubmit={event => {
        event.preventDefault();
        location.hash = '#rooms' + (query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '');
      }}>
        <label className="sr-only" htmlFor="landing-room-search">Search rooms</label>
        <input id="landing-room-search" type="search" maxLength={80} autoComplete="off" placeholder="Search by room, item or service" value={query} onChange={event => setQuery(event.target.value)}/>
        {query && <button type="button" aria-label="Clear room search" onClick={() => { setQuery(''); document.getElementById('landing-room-search')?.focus(); }}>Clear</button>}
        <button type="submit" aria-label="Search rooms"><Arrow/></button>
      </form>
      {rooms.error ? <ErrorNotice message="Rooms couldn’t load." retry={rooms.refresh}/> : !rooms.data ? <p className="landing-room-loading" role="status">Finding rooms…</p> :
        rooms.data.items.length ? <ul className="landing-room-list">{rooms.data.items.map(room => <li key={room.id}><a href={roomUrl(room.id)}>
          <div><h3>{room.name}</h3><p>{room.description || 'Open this room to see what people are offering.'}</p></div>
          <span>{room.example ? 'Includes an example' : `${room.offerCount} open ${room.offerCount === 1 ? 'offer' : 'offers'}`}</span><Arrow diagonal/>
        </a></li>)}</ul> : <div className="landing-first-room"><div><h3>No rooms yet</h3><p>Create a room to trade with people you know.</p></div><a className="ui-action" href="#rooms/new">Create a room <Arrow diagonal/></a></div>}
    </section>
    <details className="landing-payment-details"><summary>Fees and testnet payments</summary>
      <p>Posting an offer is free. A completed trade with a CKB payout carries one 10 CKB fee from the main CKB recipient’s gross payout. Their stated minimum applies after the fee. Trades without a CKB payout and unsettled trades are free.</p>
      <p>Everyone approves the proposed transfers first. Each Fiber payment needs separate authorization. A receipt verifies that payment. Participants confirm physical handover separately.</p>
      <p>JoyID, UTXO Global and other supported wallets can connect a testnet address. Fiber payments use separately paired nodes.</p>
    </details>
    <PageFooter/>
  </main></AppShell>;
}
