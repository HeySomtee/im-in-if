import { useState } from 'react';
import type { Order, Room } from '../matching/model';
import { Action, GlassPanel, Lots } from '../design/system';
import { notify } from './Feedback';
import { roomUrl, updateQuery } from './navigation';
import './journey.css';

export function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg>;
}
export function ShareRoom({ room, name }: { room: string; name: string }) {
  const [copied, setCopied] = useState(false), [fallback, setFallback] = useState(false);
  const link = new URL(roomUrl(room), location.href).href;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setFallback(false); notify('Room link copied.', 'success'); }
    catch { setFallback(true); }
  }
  return <div className="journey-share"><Action onClick={() => void copy()} aria-label={`Copy link to ${name}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 14 4-4m-5 7-1 1a4.2 4.2 0 0 1-6-6l4-4a4.2 4.2 0 0 1 6 0m0 8a4.2 4.2 0 0 0 6 0l4-4a4.2 4.2 0 0 0-6-6l-1 1" /></svg>{copied ? 'Link copied' : 'Copy room link'}</Action><span role="status">{copied ? 'Ready to share with people using this app.' : ''}</span>{fallback && <label>Room link<input readOnly value={link} onFocus={event => event.target.select()} /></label>}</div>;
}
export function RoomStart({ room, hasAgreements = false }: { room: Room; hasAgreements?: boolean }) {
  return <section className="journey-start" aria-label="Start this exchange"><div className="journey-start-main"><h2>{hasAgreements ? 'No open offers in this room.' : 'What will you trade?'}</h2><p>{hasAgreements ? 'People have already agreed on trades here. Review those agreements or start a new trade.' : 'Offer something you have and say what you want in return.'}</p><a className="ui-action ui-primary" href={`${roomUrl(room.id)}/new-if`}>{hasAgreements ? 'Make another offer' : 'Make the first offer'} <Arrow /></a>{hasAgreements && <a className="journey-text-link" href={`${roomUrl(room.id)}?tab=history`}>View room agreements <Arrow/></a>}<ol className="journey-instructions"><li><strong>Set your conditions</strong><span>Goods, services or CKB. Your minimum stays yours.</span></li><li><strong>Bring people into the room</strong><span>They post their own offers and decide their own terms.</span></li><li><strong>Find a shared Fit</strong><span>Review the transfers together. Each person approves separately.</span></li></ol></div><GlassPanel label="Bring your people"><div className="journey-side-content"><h2>A room becomes useful<br/>when people join in.</h2><p>Share {room.name} with people who could bring another part of the exchange.</p><ShareRoom room={room.id} name={room.name}/><div className="journey-side-note"><h3>Name the item and the unit</h3><p>Use the same resource names and units. “Laptop repair · 1 hour” is clearer than “help”.</p></div><a className="journey-text-link" href="#me">Your exchange <Arrow/></a></div></GlassPanel></section>;
}
export function PostedNotice({ order, room }: { order: Order; room: Room }) {
  return <section className="journey-posted" aria-label="Published IF">
    <div className="journey-posted-copy"><h2>Your offer is live.</h2><p><strong>{order.name}</strong> is open in {room.name}.</p><dl className="journey-mini-terms"><div><dt>You give up to</dt><dd><Lots items={order.give}/></dd></div><div><dt>You want at least</dt><dd><Lots items={order.need}/></dd></div></dl></div>
    <div className="journey-posted-actions"><a className="ui-action ui-primary" href={roomUrl(room.id)}>Browse offers <Arrow/></a><a className="ui-action" href={`${roomUrl(room.id)}?tab=fits`}>Suggested Fits <Arrow/></a><ShareRoom room={room.id} name={room.name}/><Action className="journey-dismiss" onClick={() => updateQuery({ posted: undefined })}>Dismiss</Action></div>
  </section>;
}
export function FitJourney({ agreed, approvals, participants, hasPayment, participant, completed = false, status = '' }: {
  agreed: boolean; approvals: number; participants: number; hasPayment: boolean; participant: boolean; completed?: boolean; status?: string;
}) {
  const steps = [
    {title: 'Conditions match', detail: 'Exact transfers found', done: true, current: false},
    {title: 'Everyone approves', detail: agreed ? `${participants} of ${participants} approved` : `${approvals} of ${participants} approved`, done: agreed, current: !agreed},
    {title: completed ? 'Exchange complete' : hasPayment ? 'Payment & handover' : 'Handover', detail: completed ? 'Every completion recorded' : agreed && participant ? status || 'Ready for your next step' : 'After everyone agrees', done: completed, current: agreed && !completed},
  ];
  return <ol className="journey-progress" aria-label="Exchange progress">{steps.map((step, index) => <li key={index} data-state={step.done ? 'done' : step.current ? 'current' : 'upcoming'} aria-current={step.current ? 'step' : undefined}>
    <span className="journey-step-mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4">{step.done ? <path d="m4 10 4 4 8-8"/> : <circle cx="10" cy="10" r={step.current ? 4 : 2}/>}</svg></span>
    <div><strong>{step.title}</strong><span>{step.detail}</span></div>
  </li>)}</ol>;
}
