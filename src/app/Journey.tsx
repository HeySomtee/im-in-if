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
export function RoomStart({ room, hasAgreements = false }: { room: Room; hasAgreements?: boolean }) {
  return <section className="journey-start" aria-label="Start this exchange"><div className="journey-start-main"><h2>{hasAgreements ? 'No open offers in this room.' : 'What will you trade?'}</h2><p>{hasAgreements ? 'People have already agreed on trades here. Review those agreements or start a new trade.' : 'Offer something you have and say what you want in return.'}</p><a className="ui-action ui-primary" href={`${roomUrl(room.id)}/new-if`}>{hasAgreements ? 'Make another offer' : 'Make the first offer'} <Arrow /></a>{hasAgreements && <a className="journey-text-link" href={`${roomUrl(room.id)}?tab=agreements`}>View room agreements <Arrow/></a>}<ol className="journey-instructions"><li><strong>Set your conditions</strong><span>Goods, services or CKB. Your minimum stays yours.</span></li><li><strong>Bring people into the room</strong><span>They post their own offers and decide their own terms.</span></li><li><strong>Find a shared Fit</strong><span>Review the transfers together. Each person approves separately.</span></li></ol></div><GlassPanel label="Bring your people"><div className="journey-side-content"><h2>A room becomes useful<br/>when people join in.</h2><p>Share {room.name} with people who could bring another part of the exchange.</p><ShareRoom room={room.id} name={room.name}/><div className="journey-side-note"><h3>Name the item and the unit</h3><p>Use the same resource names and units. “Laptop repair · 1 hour” is clearer than “help”.</p></div><a className="journey-text-link" href="#me">Your exchange <Arrow/></a></div></GlassPanel></section>;
}
export function PostedNotice({ order, room }: { order: Order; room: Room }) {
  return <section className="journey-posted" aria-label="Published IF"><div><div className="journey-notice-heading"><h2>Your IF is published.</h2><Action onClick={() => updateQuery({ posted: undefined })} aria-label="Dismiss publication confirmation">Dismiss</Action></div><p><strong>{order.name}</strong> is open in {room.name}. Open the room to see what other people can trade with you.</p><dl className="journey-mini-terms"><div><dt>You offer up to</dt><dd><Lots items={order.give}/></dd></div><div><dt>You need at least</dt><dd><Lots items={order.need}/></dd></div></dl></div><div className="journey-posted-actions"><a className="ui-action ui-primary" href={roomUrl(room.id)}>See everyone’s offers <Arrow/></a><a className="journey-text-link" href={`${roomUrl(room.id)}?tab=fits`}>See suggested Fits <Arrow/></a><ShareRoom room={room.id} name={room.name}/></div></section>;
}
export function FitJourney({ agreed, approvals, participants, hasPayment, participant }: { agreed: boolean; approvals: number; participants: number; hasPayment: boolean; participant: boolean }) {
  return <ol className="journey-progress" aria-label="Exchange progress"><li data-state="done"><strong>Conditions fit</strong><span>Exact transfers to review</span></li><li data-state={agreed ? 'done' : 'current'} aria-current={!agreed ? 'step' : undefined}><strong>Everyone approves</strong><span>{agreed ? 'All approvals recorded' : `${approvals} of ${participants} approved`}</span></li><li data-state={agreed ? 'current' : 'upcoming'} aria-current={agreed ? 'step' : undefined}><strong>{hasPayment ? 'Payments & handover' : 'Handover'}</strong><span>{agreed && participant ? 'Confirm when complete' : 'After everyone agrees'}</span></li></ol>;
}