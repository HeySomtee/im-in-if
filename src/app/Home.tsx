import { useState } from 'react';
import type { Store } from '../server/store';
import { AppShell, ErrorNotice, roomUrl, useRemote } from './navigation';
import { ExchangeIdentity } from './ExchangeIdentity';
import './home.css';

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">{diagonal ? <path d="M6 18 18 6M6 6h12v12" /> : <path d="M4 12h16m-6-6 6 6-6 6" />}</svg>;
}
function ExchangeGlass() {
  return <figure className="landing-glass" aria-label="Independent conditions meet in a shared Fit">
    <svg className="landing-drawing" viewBox="0 0 640 480" fill="none" aria-hidden="true">
      <g className="landing-construction"><path d="M40 52H600V428H40ZM40 428 192 52M448 428 600 52M0 240H640M320 0V480" /><path d="M24 52H56M40 36V68M584 52H616M600 36V68M24 428H56M40 412V444M584 428H616M600 412V444" /></g>
      <g className="landing-paths"><path d="M10 150H138V214H235M0 160H126V226H235M640 320H508V250H404M640 330H520V238H404M180 480V371H280V322M192 480V383H292V322" /></g>
      <g className="landing-ports">{[[138,150],[235,214],[404,250],[508,320],[280,371],[292,322]].map(([x,y]) => <rect key={`${x}-${y}`} x={x-2} y={y-2} width="4" height="4" />)}</g>
    </svg>
    <div className="landing-plane landing-plane-back" aria-hidden="true"><span>YOUR CONDITIONS</span><i/><i/><i/></div>
    <div className="landing-plane landing-plane-middle" aria-hidden="true"><span>THEIR POSSIBILITIES</span><div className="landing-plane-axis"/></div>
    <div className="landing-plane landing-plane-front"><div className="landing-glass-caption"><span>Independent offers</span><span>Connected by conditions</span></div><ExchangeIdentity /><div className="landing-glass-bottom"><span>A shared Fit</span><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" aria-hidden="true"><path d="m14 2 12 12-12 12L2 14Z"/><path d="m9 14 3 3 7-7"/></svg></div></div>
    <figcaption><span className="landing-registration" aria-hidden="true"/> Separate reasons. Shared possibility.</figcaption>
  </figure>;
}
export function Home() {
  const [query, setQuery] = useState('');
  const rooms = useRemote<ReturnType<Store['listRooms']>>('rooms?limit=3');
  return <AppShell home><main className="landing-page">
    <section className="landing-hero">
      <div className="landing-intro"><h1>There’s a way forward.<br/><span>Find the right conditions.</span></h1><p>Trade goods, services and CKB on your conditions. Find people whose offers work together—even when a two-way trade won’t.</p>
        <form className="landing-search app-search" role="search" onSubmit={event => { event.preventDefault(); location.hash = '#rooms' + (query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''); }}><label className="sr-only" htmlFor="landing-room-search">Find a room</label><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input id="landing-room-search" type="search" maxLength={80} autoComplete="off" placeholder="Find a room for your exchange" value={query} onChange={event => setQuery(event.target.value)} />{query && <button type="button" aria-label="Clear room search" onClick={() => { setQuery(''); document.getElementById('landing-room-search')?.focus(); }}>Clear</button>}<button type="submit" aria-label="Search rooms"><Arrow/></button></form>
        <div className="landing-entry"><a href="#rooms/new">Start a new room <Arrow diagonal/></a><span>Free to create. Free to post.</span></div>
      </div>
      <ExchangeGlass />
      <div className="landing-hero-foot"><span>Goods. Services. CKB.</span><span>Your terms stay yours.</span><a href="#rooms">Enter the exchange <Arrow/></a></div>
    </section>
    <section className="landing-discovery" aria-labelledby="landing-rooms-title"><div className="landing-section-heading"><div><h2 id="landing-rooms-title">Find your people.<br/><span>Make room for a better exchange.</span></h2></div><a href="#rooms">Browse rooms <Arrow/></a></div>
      {rooms.error ? <ErrorNotice message="Rooms couldn’t load. Try again or browse rooms directly." retry={rooms.refresh}/> : !rooms.data ? <p className="landing-room-loading" role="status">Finding rooms…</p> : rooms.data.items.length ? <ul className="landing-room-list">{rooms.data.items.map(room => <li key={room.id}><a href={roomUrl(room.id)}><div><h3>{room.name}</h3><p>{room.example && <span className="journey-example-label">Example room · </span>}{room.description || 'Explore the conditions people are bringing together.'}</p></div><span>{room.offerCount} open {room.offerCount===1?'IF':'IFs'}</span><Arrow diagonal/></a></li>)}</ul> : <div className="landing-first-room"><div><h3>A room starts with a reason.</h3><p>A workshop. A community. An exchange that hasn’t quite come together yet. Give it a place, then invite people to bring their conditions.</p></div><a className="ui-action ui-primary" href="#rooms/new">Create the first room <Arrow diagonal/></a></div>}
    </section>
    <section className="landing-mechanism" aria-labelledby="landing-mechanism-title"><div className="landing-section-heading"><h2 id="landing-mechanism-title">A better trade starts with an IF.</h2><p>You decide what works. The matching finds where your conditions meet.</p></div><ol className="landing-flow"><li><span className="landing-flow-symbol" aria-hidden="true">IF</span><div><h3>Set your conditions</h3><p>Say what you can give and the minimum you need in return. Goods, services and CKB can share one offer.</p></div></li><li><span className="landing-flow-symbol" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.1"><path d="m15 2 13 13-13 13L2 15ZM9 15l4 4 8-8"/></svg></span><div><h3>Review the whole Fit</h3><p>Compatible IFs form a proposed exchange. Everyone sees the exact transfers and approves their own terms.</p></div></li><li><span className="landing-flow-symbol" aria-hidden="true"><svg width="32" height="30" viewBox="0 0 32 30" fill="none" stroke="currentColor" strokeWidth="1.1"><path d="M2 9h28M2 15h28M2 21h28M10 3 4 9l6 6m12 0 6 6-6 6"/></svg></span><div><h3>Complete it with Fiber</h3><p>Authorize individual CKB payments and verify their receipts. Confirm physical handover separately.</p></div></li></ol></section>
    <section className="landing-fiber" aria-labelledby="landing-fiber-title"><div className="landing-fiber-copy"><h2 id="landing-fiber-title">A Fit brings it together.<br/><span>Fiber moves the CKB.</span></h2><p>Payments belong to the exchange, with a clear amount, a known recipient and a receipt for each completed leg.</p><div className="landing-wallet-names"><span>Connect with</span><strong>JoyID</strong><strong>UTXO Global</strong><span>and other supported wallets</span></div><p className="landing-wallet-note">Wallets connect your testnet address and balance. Fiber uses separately paired nodes.</p></div><div className="landing-price"><div><span>Posting an IF</span><strong>Free</strong></div><div className="landing-price-fee"><span>Successfully completed CKB Fit</span><strong>10 <small>CKB</small></strong></div><p>Paid by the primary CKB recipient from their gross payout. Your minimum applies after the fee.</p><p>No fee on unsettled Fits or exchanges without a CKB payout.</p></div></section>
    <footer className="landing-footer"><div><ExchangeIdentity/><span>Independent offers.<br/>A shared way forward.</span></div><a href="#rooms">Find your exchange <Arrow diagonal/></a><details><summary>About this testnet app</summary><p>Rooms and IFs are stored by the app. Your identity is tied to this browser’s cookies; account recovery is not yet available. CKB wallet connection does not fund a Fiber channel. Payments are individual, not atomic, and a payment receipt does not prove physical handover.</p></details></footer>
  </main></AppShell>;
}
