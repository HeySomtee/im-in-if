import { useState } from 'react';
import type { Order, Room } from '../matching/model';
import { Action, GlassPanel, Lots } from '../design/system';
import { roomUrl, updateQuery } from './navigation';
import './journey.css';

export function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg>;
}
export function ShareRoom({ room, name }: { room: string; name: string }) {
  const [copied, setCopied] = useState(false), [fallback, setFallback] = useState(false);
  const link = new URL(roomUrl(room), location.href).href;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setFallback(false); }
    catch { setFallback(true); }
  }
  return <div className="journey-share"><Action onClick={() => void copy()} aria-label={`Copy link to ${name}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 14 4-4m-5 7-1 1a4.2 4.2 0 0 1-6-6l4-4a4.2 4.2 0 0 1 6 0m0 8a4.2 4.2 0 0 0 6 0l4-4a4.2 4.2 0 0 0-6-6l-1 1" /></svg>{copied ? 'Link copied' : 'Copy room link'}</Action><span role="status">{copied ? 'Ready to share with people using this app.' : ''}</span>{fallback && <label>Room link<input readOnly value={link} onFocus={event => event.target.select()} /></label>}</div>;
}
export function RoomStart({ room }: { room: Room }) {
  return <section className="journey-start" aria-label="Start this exchange"><div className="journey-start-main"><h2>What would make you say<br/><span>“I’m in”?</span></h2><p>Start with something you can offer and what you need in return. The right combination can involve more than two people.</p><a className="ui-action ui-primary" href={`${roomUrl(room.id)}/new-if`}>Write the first IF <Arrow /></a><ol className="journey-instructions"><li><strong>Set your conditions</strong><span>Goods, services or CKB. Your minimum stays yours.</span></li><li><strong>Bring people into the room</strong><span>They post their own offers and decide their own terms.</span></li><li><strong>Find a shared Fit</strong><span>Review the transfers together. Each person approves separately.</span></li></ol></div><GlassPanel label="Bring your people"><div className="journey-side-content"><h2>A room becomes useful<br/>when people join in.</h2><p>Share {room.name} with people who could bring another part of the exchange.</p><ShareRoom room={room.id} name={room.name}/><div className="journey-side-note"><h3>A small detail that helps</h3><p>Use the same resource names and units. “Laptop repair · 1 hour” is clearer than “help”.</p></div><a className="journey-text-link" href="#me">Your exchange <Arrow/></a></div></GlassPanel></section>;
}
export function PostedNotice({ order, room }: { order: Order; room: Room }) {
  return <section className="journey-posted" aria-label="Published IF"><div><div className="journey-notice-heading"><h2>Your IF is published.</h2><Action onClick={() => updateQuery({ posted: undefined })} aria-label="Dismiss publication confirmation">Dismiss</Action></div><p><strong>{order.name}</strong> is open in {room.name}. Your next step is to find compatible conditions or bring another participant into the room.</p><dl className="journey-mini-terms"><div><dt>You offer up to</dt><dd><Lots items={order.give}/></dd></div><div><dt>You need at least</dt><dd><Lots items={order.need}/></dd></div></dl></div><div className="journey-posted-actions"><a className="ui-action ui-primary" href={`${roomUrl(room.id)}?tab=fits&mine=1`}>Find Fits for this room <Arrow/></a><ShareRoom room={room.id} name={room.name}/><a className="journey-text-link" href="#me">Keep track in Your exchange <Arrow/></a></div></section>;
}
export function FitJourney({ agreed, approvals, participants }: { agreed: boolean; approvals: number; participants: number }) {
  return <ol className="journey-progress" aria-label="Exchange progress"><li data-state="done"><strong>Conditions fit</strong><span>Exact transfers to review</span></li><li data-state={agreed ? 'done' : 'current'} aria-current={!agreed ? 'step' : undefined}><strong>Everyone approves</strong><span>{agreed ? 'All approvals recorded' : `${approvals} of ${participants} approved`}</span></li><li data-state={agreed ? 'current' : 'upcoming'} aria-current={agreed ? 'step' : undefined}><strong>Payments & handover</strong><span>{agreed ? 'Review the status below' : 'After everyone agrees'}</span></li></ol>;
}