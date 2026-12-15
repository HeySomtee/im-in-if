import { Fragment, useEffect, useRef, useState } from 'react';
import { Action, GlassPanel, WorkspaceShell, amount } from '../design/system';
import type { Order } from '../matching/model';
import { verifyFit } from '../matching/search';
import { ExchangeCanvas } from './ExchangeCanvas';
import { counteroffers, initialTerms, previewFee, previewOrders, previewProviders, quoteAmounts } from './negotiation-preview-model';
import type { PreviewTerms } from './negotiation-preview-model';
import './negotiation-preview.css';

type View = 'counteroffers' | 'currency' | 'payment';
type Payment = 'idle' | 'checked' | 'held' | 'settled' | 'cancelled';
const number = (value: number) => value.toLocaleString('en-US');
function NumberField({label,value,min,max,onChange,onValidity}:{label:string;value:number;min:number;max:number;onChange:(value:number)=>void;onValidity:(valid:boolean)=>void}) {
  const [text,setText]=useState(String(value));
  useEffect(()=>setText(String(value)),[value]);
  const valid=/^\d+$/.test(text)&&Number(text)>=min&&Number(text)<=max;
  return <><input aria-label={label} aria-invalid={!valid} type="text" inputMode="numeric" value={text} onChange={e=>{const next=e.target.value;setText(next);const okay=/^\d+$/.test(next)&&Number(next)>=min&&Number(next)<=max;onValidity(okay);if(okay)onChange(Number(next));}} onBlur={()=>{if(!valid){setText(String(value));onValidity(true);}}}/>{!valid&&<span className="np-input-error">Enter a whole amount from {min} to {max}.</span>}</>;
}
function Mark({ kind = 'arrow' }: { kind?: 'arrow' | 'check' | 'branch' | 'lock' }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind === 'check' ? <path d="m5 12 4 4L19 6"/> : kind === 'branch' ? <><path d="M6 5v14M6 12h7a5 5 0 0 0 5-5V5"/><circle cx="6" cy="4" r="2"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="4" r="2"/></> : kind === 'lock' ? <><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></> : <path d="M4 12h16m-6-6 6 6-6 6"/>}</svg>;
}
export function NegotiationPreview() {
  const [view,setView] = useState<View>('counteroffers');
  const [terms,setTerms] = useState<PreviewTerms>(initialTerms);
  const [selected,setSelected] = useState('provider');
  const [staged,setStaged] = useState<Order[] | null>(null);
  const [inspected,setInspected] = useState('jules');
  const [receive,setReceive] = useState(12);
  const [providerId,setProviderId] = useState('nora');
  const [query,setQuery] = useState('');
  const [expires,setExpires] = useState(0);
  const [now,setNow] = useState(Date.now());
  const [quoteStaged,setQuoteStaged] = useState(false);
  const [payment,setPayment] = useState<Payment>('idle');
  const [held,setHeld] = useState(0);
  const [routeDown,setRouteDown] = useState(false);
  const [checking,setChecking] = useState(false);
  const [notice,setNotice] = useState('');
  const [invalid,setInvalid] = useState<string[]>([]);
  const validity=(id:string,valid:boolean)=>setInvalid(v=>valid?v.filter(x=>x!==id):v.includes(id)?v:[...v,id]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{ const tick=setInterval(()=>setNow(Date.now()),1000); return ()=>clearInterval(tick); },[]);
  const result = counteroffers(terms);
  const choice = result.options.find(option=>option.id===selected) ?? result.options[0];
  const fit = staged ? verifyFit(staged) : null;
  const provider = previewProviders.find(p=>p.id===providerId)!;
  const quote = quoteAmounts(provider,receive);
  const seconds = Math.max(0,Math.ceil((expires-now)/1000));
  const expired = quoteStaged && seconds===0 && payment!=='settled';
  useEffect(()=>{if(expired)setNotice(held>0?'Quote expired. Held commitments remain held; cancel them before refreshing the quote.':'Quote expired. Refresh the sample quote before continuing.');},[expired]);
  const active = invalid.length===0 && (quoteStaged ? quote.available && !expired : !!fit);
  const payers = quoteStaged ? [{name:'Buyer → '+provider.name,amount:quote.gross+' CKB'},{name:provider.name+' → Jules',amount:receive+' DEMO USD'}] : (fit?.transfers ?? []).filter(t=>t.resource==='ckb shannon').map(t=>({name:(staged?.find(o=>o.id===t.from)?.name.split(' · ')[0] ?? 'Payer')+' → Jules',amount:amount(t)}));
  const resetPayment=()=>{ clearTimeout(timer.current); setChecking(false); setPayment('idle');setHeld(0);setNotice(''); };
  const editTerms=(patch:Partial<PreviewTerms>)=>{setTerms(t=>({...t,...patch}));setStaged(null);setQuoteStaged(false);resetPayment();};
  const editQuote=(patch:{provider?:string;receive?:number})=>{if(patch.provider)setProviderId(patch.provider);if(patch.receive!==undefined)setReceive(patch.receive);setQuoteStaged(false);setExpires(0);resetPayment();};
  const stage=()=>{if(!choice||invalid.length)return;setStaged(choice.orders);setQuoteStaged(false);resetPayment();setNotice('Counteroffer staged locally. Everyone affected would review these revised terms.');};
  const useQuote=()=>{if(held>0&&payment==='held'){setNotice('Cancel held commitments before staging a new quote.');return;}if(!quote.available||invalid.length)return;setQuoteStaged(true);setNow(Date.now());setExpires(Date.now()+provider.expiry*1000);resetPayment();setView('payment');window.scrollTo(0,0);};
  const check=()=>{if(!active)return;setChecking(true);setNotice('');timer.current=setTimeout(()=>{setChecking(false);if(routeDown){setPayment('idle');setNotice('No route found in this simulation. Restore the route and check again.');}else{setPayment('checked');setNotice('Simulated route found. Liquidity is not reserved.');}},600);};
  const restart=()=>{setInvalid([]);setTerms(initialTerms);setSelected('provider');setStaged(null);setProviderId('nora');setReceive(12);setQuery('');setQuoteStaged(false);setExpires(0);setRouteDown(false);resetPayment();setView('counteroffers');};
  const go=(next:View)=>{setView(next);setNotice('');window.scrollTo(0,0);};
  const selectedOrder=(staged ?? previewOrders(terms)).find(o=>o.id===inspected);
  const stageMinimum=staged?.find(o=>o.id==='jules')?.need.find(l=>l.resource==='ckb shannon')?.quantity;
  const net=stageMinimum ? stageMinimum/100000000 : terms.minimum;
  return <WorkspaceShell ready fitValid={!!fit} proposalKey="negotiation-preview" navigation={<><a href="#rooms">Back to app</a><a href="#preview-negotiation" aria-current="page">Feature preview</a></>}>
    <main className="np-page">
      <div className="np-disclosure"><span>Interactive concept <span aria-hidden="true">/</span> Sample IFs. AI, quotes and Fiber responses are simulated.</span><button onClick={restart}>Reset preview</button></div>
      <div className="np-heading"><div><h1>Find a way to make it work.</h1><p>Laptop exchange <span aria-hidden="true">·</span> Explore the next move.</p></div><span className="np-label"><Mark kind="branch"/> Negotiation desk</span></div>
      <nav className="np-tabs" aria-label="Feature previews">{([['counteroffers','Counteroffers'],['currency','Currency provider'],['payment','Payment readiness']] as const).map(([id,label])=><button key={id} onClick={()=>go(id)} aria-current={view===id?'page':undefined}>{label}{id==='payment'&&active&&<span className="np-tab-dot" aria-label="Proposal staged"/>}</button>)}</nav>
      {view==='counteroffers' && <div className="np-layout">
        <section className="np-work" aria-labelledby="np-counter-title">
          <div className="np-condition"><div><h2 id="np-counter-title">{fit?'A workable counteroffer.':result.gap?`${number(result.gap)} CKB stands between these IFs.`:'These terms already fit.'}</h2><p>{fit?'Staged for review. No participant has approved.':'Find the smallest change while protecting everyone’s terms.'}</p></div><span className={`np-state ${fit?'is-good':''}`}>{fit?'Terms fit':'Opening'}</span></div>
          <div className="np-equation" aria-label="Current funding breakdown"><span><small>{fit?'Original contributions':'Contributions'}</small><strong>{number(1150+terms.shop)} <em>CKB</em></strong></span><span aria-hidden="true">→</span><span><small>Jules’s minimum</small><strong>{number(terms.minimum)} <em>net</em></strong></span><span><small>Success fee</small><strong>10 <em>CKB</em></strong></span></div>
          <div className="np-list-heading"><h2>Ways forward</h2><span>{result.options.length} checked {result.options.length===1?'option':'options'}</span></div>
          <div className="np-options" aria-label="Counteroffer alternatives">
            {result.options.map((option,i)=><Fragment key={option.id}><button className={`np-option ${choice?.id===option.id?'is-selected':''}`} onClick={()=>{setSelected(option.id);setStaged(null);resetPayment();}} aria-pressed={choice?.id===option.id}><span className="np-option-symbol"><Mark kind={option.id==='provider'?'branch':option.id==='current'?'check':'arrow'}/></span><span><strong>{option.title}</strong><span>{option.detail}</span><small>{option.who}{i===0?' · Fewest changes':''}</small></span><span className="np-option-delta">{option.delta>0?'+':''}{option.delta} <small>CKB</small></span></button>{i===0&&choice&&<div className="np-mobile-action np-stage-next">{fit&&<span><Mark kind="check"/> Staged locally · approvals still needed</span>}<Action primary disabled={invalid.length>0} onClick={()=>fit?go('payment'):stage()}>{fit?'Check payment':'Stage selected counteroffer'} <Mark/></Action></div>}</Fragment>)}
            {!result.options.length&&<div className="np-empty"><h3>No counteroffer fits these limits.</h3><p>DockWorks caps its offer at 70 CKB. Increase Sam’s permitted contribution or explicitly allow Jules to consider a lower minimum.</p></div>}
          </div>
          <details className="np-details"><summary>Adjust the example’s terms</summary><div className="np-term-fields"><label>Repair shop’s offer <span>CKB</span><NumberField label="Repair shop’s offer" min={1} max={150} value={terms.shop} onChange={value=>editTerms({shop:value})} onValidity={valid=>validity("shop",valid)}/></label><label>Jules’s net minimum <span>CKB</span><NumberField label="Jules’s net minimum" min={1000} max={1500} value={terms.minimum} onChange={value=>editTerms({minimum:value})} onValidity={valid=>validity("minimum",valid)}/></label><label>Sam’s permitted maximum <span>CKB</span><NumberField label="Sam’s permitted maximum" min={450} max={600} value={terms.samLimit} onChange={value=>editTerms({samLimit:value})} onValidity={valid=>validity("samLimit",valid)}/></label></div><label className="np-checkbox"><input type="checkbox" checked={terms.flexible} onChange={e=>editTerms({flexible:e.target.checked})}/> Jules is open to a lower minimum <span>Still requires his approval</span></label></details>
          <details className="np-details np-board-detail"><summary>Inspect the IFs on the Fits pad <span>{fit?'Terms fit':'Unmet conditions'}</span></summary><ExchangeCanvas orders={staged ?? previewOrders(terms)} fit={fit} selected={inspected} onSelect={setInspected}/>{selectedOrder&&<div className="np-inspected"><strong>{selectedOrder.name}</strong><span>Gives {selectedOrder.give.map(amount).join(' + ')}</span><span>Needs {selectedOrder.need.map(amount).join(' + ')}</span></div>}</details>
          <div className="np-method"><Mark kind="lock"/><p>Amounts and resource constraints are checked by the app’s matcher. Language interpretation is a preview; no LLM is connected.</p></div>
        </section>
        <GlassPanel label="Counteroffer review"><div className="np-review"><h2>{choice?.title ?? 'Keep your limits.'}</h2><p>{choice?.detail ?? 'A smaller gap or a new participant could create another option.'}</p><dl className="np-ledger"><div><dt>Jules receives, gross</dt><dd>{number((choice?.id==='minimum'?terms.minimum-result.gap:terms.minimum)+previewFee)} CKB</dd></div><div><dt>Fit success fee</dt><dd>{previewFee} CKB</dd></div><div className="np-net"><dt>Jules receives, net</dt><dd>{number(choice?.id==='minimum'?terms.minimum-result.gap:terms.minimum)} CKB</dd></div></dl><div className="np-protection"><Mark kind="lock"/><span>{choice?.id==='minimum'?'Revised minimum needs Jules’s consent.':'Jules’s minimum stays protected.'}</span></div><Action primary disabled={!choice||invalid.length>0} onClick={stage}>Stage this counteroffer <Mark/></Action><p className="np-fine">Staging changes only this preview. It does not send a counteroffer or approve a payment.</p>{fit&&<div className="np-staged"><Mark kind="check"/><span>Counteroffer staged</span><button onClick={()=>go('payment')}>Check payment <Mark/></button></div>}<div className="np-review-bottom"><span>Different receive currency?</span><button onClick={()=>go('currency')}>Find a currency provider <Mark/></button></div></div></GlassPanel>
      </div>}
      {view==='currency' && <div className="np-layout">
        <section className="np-work" aria-labelledby="np-currency-title"><div className="np-condition"><div><h2 id="np-currency-title">The currency mismatch gets a seat.</h2><p>A provider brings the asset Jules wants, on their own terms.</p></div></div>
          <div className="np-currency-bridge" aria-label="Illustrative currency exchange"><div><small>Buyer pays</small><strong>CKB</strong><span>{number(quote.gross)} total</span></div><div className="np-bridge-link"><i/><Mark/><i/></div><div className="np-provider-node"><small>Provider’s IF</small><strong>{provider.name}</strong><span>{quote.spread} CKB spread</span></div><div className="np-bridge-link"><i/><Mark/><i/></div><div><small>Jules receives</small><strong>DEMO USD</strong><span>{receive} tokens</span></div></div>
          <p className="np-token-note">DEMO USD is a fictional token. Rates and inventory are illustrative; USDT support is not enabled.</p><div className="np-mobile-quote"><span>Total {number(quote.gross)} CKB includes {quote.spread} CKB spread + {previewFee} CKB fee.</span><div className="np-mobile-action"><Action primary disabled={!quote.available||invalid.length>0} onClick={useQuote}>Stage quote & check payment <Mark/></Action></div></div>
          <div className="np-provider-controls"><label>Jules wants to receive<NumberField label="DEMO USD to receive" min={1} max={100} value={receive} onChange={value=>editQuote({receive:value})} onValidity={valid=>validity("receive",valid)}/><span>DEMO USD</span></label><label className="np-provider-search">Search providers<input type="search" placeholder="Name or available amount…" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
          <div className="np-list-heading"><h2>Provider IFs</h2><span>3 sample providers</span></div>
          {previewProviders.filter(p=>`${p.name} ${p.inventory}`.toLowerCase().includes(query.toLowerCase())).map(p=>{const q=quoteAmounts(p,receive);return <button key={p.id} className={`np-provider-row ${p.id===providerId?'is-selected':''}`} onClick={()=>editQuote({provider:p.id})} aria-pressed={p.id===providerId}><span className="np-avatar" aria-hidden="true">{p.name[0]}</span><span><strong>{p.name}</strong><small>{p.inventory} DEMO USD available</small></span><span><strong>{number(q.gross)} CKB</strong><small>{q.available?'Total, including spread & fee':'Insufficient token inventory'}</small></span><Mark/></button>;})}
          {!previewProviders.some(p=>`${p.name} ${p.inventory}`.toLowerCase().includes(query.toLowerCase()))&&<div className="np-empty"><h3>No matching providers.</h3><p>Try Nora, Kai or Remi.</p><Action onClick={()=>setQuery('')}>Clear search</Action></div>}

          <div className="np-method"><Mark kind="branch"/><p>Each asset leg would use Fiber’s supported-asset channels. The provider supplies conversion liquidity; the app supplies the quote and coordination.</p></div>
        </section>
        <GlassPanel label="Provider quote"><div className="np-review"><h2>“I’m in if I earn the spread.”</h2><p>I provide {receive} DEMO USD and receive CKB. My inventory must cover the full amount.</p><dl className="np-ledger"><div><dt>Token principal</dt><dd>{number(quote.principal)} CKB</dd></div><div><dt>Provider spread</dt><dd>{quote.spread} CKB</dd></div><div><dt>Provider’s success fee</dt><dd>{quote.fee} CKB</dd></div><div className="np-net"><dt>Buyer pays, gross</dt><dd>{number(quote.gross)} CKB</dd></div><div><dt>{provider.name} keeps, net</dt><dd>{number(quote.net)} CKB</dd></div><div><dt>Jules receives</dt><dd>{receive} DEMO USD</dd></div></dl><div className="np-protection"><Mark kind={quote.available?'check':'lock'}/><span>{quote.available?'Inventory covers this quote.':'Choose a provider with more inventory.'}</span></div><Action primary disabled={!quote.available||invalid.length>0} onClick={useQuote}>Stage quote & check payment <Mark/></Action><p className="np-fine">Quote lasts {provider.expiry/60} minutes after staging. The CKB recipient pays the {previewFee} CKB success fee. Routing fees are separate.</p></div></GlassPanel>
      </div>}
      {view==='payment' && <div className="np-layout np-payment-layout">
        <section className="np-work" aria-labelledby="np-payment-title"><div className="np-condition"><div><h2 id="np-payment-title">A Fit is a plan. Payment is a journey.</h2><p>{quoteStaged?`${provider.name}’s quote · ${receive} DEMO USD to Jules`:fit?'Staged laptop counteroffer':'Stage a counteroffer or a provider quote to begin.'}</p></div><span className="np-state">Rehearsal</span></div>
          {!fit&&!quoteStaged?<div className="np-empty"><Mark kind="branch"/><h3>Bring a proposal to this step.</h3><p>Compare the changes first, then rehearse the payment checks.</p><Action primary onClick={()=>go('counteroffers')}>Explore counteroffers <Mark/></Action></div>:<>
          <ol className="np-payment-steps"><li className="is-done"><span><Mark kind="check"/></span><strong>{quoteStaged?'Quote staged':'Terms fit'}</strong><small>{quoteStaged?'Inventory checked':'Matcher checked'}</small></li><li className={payment!=='idle'?'is-done':''}><span>{payment!=='idle'?<Mark kind="check"/>:'2'}</span><strong>Route check</strong><small>{checking?'Checking…':payment==='idle'?'Not checked':'Simulated result'}</small></li><li className={held?'is-done':''}><span>{held?<Mark kind="check"/>:'3'}</span><strong>Commitments</strong><small>{held} of {payers.length} held</small></li><li className={payment==='settled'?'is-done':''}><span>{payment==='settled'?<Mark kind="check"/>:'4'}</span><strong>Release</strong><small>{payment==='settled'?'Simulated':'Separate approvals'}</small></li></ol>
          {quoteStaged&&<div className={`np-quote-clock ${expired?'is-expired':''}`} ><span role="timer" aria-live="off">{payment==='settled'?'Quote used in rehearsal':expired?'Quote expired':`Quote remaining · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`}</span><span>{number(quote.gross)} CKB → {receive} DEMO USD</span>{expired&&<button disabled={held>0} onClick={useQuote}>{held>0?'Cancel holds before refreshing':'Refresh sample quote'}</button>}</div>}
          <div className="np-list-heading"><h2>Individual payment legs</h2><span>No real funds move</span></div>
          <div className="np-payment-legs">{payers.map((payer,i)=><div key={payer.name}><span><Mark kind={payment==='settled'?'check':i<held?'lock':'arrow'}/><strong>{payer.name}</strong></span><span>{payer.amount}</span><small>{payment==='settled'?'Simulated paid':payment==='cancelled'?'Cancelled':i<held?'Held · not paid':'Not committed'}</small></div>)}</div>
          <p className="np-token-note">The {previewFee} CKB success fee remains a separate authorization after completed payouts and handover confirmation. This rehearsal does not make the exchange atomic.</p>
          <details className="np-details" open><summary>Try a failure state</summary><div className="np-failure-controls"><label className="np-checkbox"><input type="checkbox" checked={routeDown} onChange={e=>{setRouteDown(e.target.checked);resetPayment();}}/> Route unavailable</label>{quoteStaged&&<Action disabled={payment==='settled'} onClick={()=>{clearTimeout(timer.current);setChecking(false);setExpires(Date.now()-1);setNow(Date.now());}}>Expire this quote</Action>}<Action onClick={resetPayment}>Reset payment rehearsal</Action></div></details>
          <div className="np-method"><Mark kind="lock"/><p>Hold invoices can delay an individual settlement. Coordinating several legs still requires an explicit trust and failure model.</p></div>
          </>}
        </section>
        <GlassPanel label="Payment rehearsal controls"><div className="np-review"><h2>{payment==='settled'?'Rehearsal complete.':payment==='cancelled'?'Commitments cancelled.':held===payers.length&&held>0?'Ready for separate releases.':held?'Committed. Still conditional.':'Check before committing.'}</h2><p>{payment==='settled'?'Each leg shows a simulated result. No network receipt was created.':payment==='cancelled'?'Held funds would be released through cancellation. No success fee is due.':'First check a route, then rehearse conditional commitments and release.'}</p>
          <dl className="np-ledger"><div><dt>Payment asset</dt><dd>{quoteStaged?'CKB + DEMO USD':'CKB'}</dd></div><div><dt>{quoteStaged?'Buyer pays':'Jules’s gross payout'}</dt><dd>{number(quoteStaged?quote.gross:net+10)} CKB</dd></div><div><dt>Network routing fee</dt><dd>{payment==='idle'?'Not checked':'0.01 CKB · example'}</dd></div></dl>
          {(payment==='idle'||payment==='cancelled')&&<Action primary disabled={!active||checking} onClick={check}>{checking?'Checking sample route…':'Simulate route check'} <Mark/></Action>}
          {(payment==='checked'||payment==='held')&&held<payers.length&&<Action primary disabled={!active} onClick={()=>{setHeld(n=>n+1);setPayment('held');setNotice('A sample commitment is held. It is not a settled payment.');}}>Simulate next commitment <Mark kind="lock"/></Action>}
          {payment==='held'&&held===payers.length&&<Action primary disabled={!active} onClick={()=>{setPayment('settled');setNotice('Simulated releases complete. Physical handover and fee authorization are separate.');}}>Simulate individual releases <Mark/></Action>}
          {payment==='held'&&<Action onClick={()=>{setPayment('cancelled');setHeld(0);setNotice('Sample commitments cancelled. No success fee.');}}>Cancel held commitments</Action>}
          {payment==='settled'&&<Action onClick={resetPayment}>Replay payment rehearsal</Action>}
          {!active&&<p className="np-fine">{expired?held>0?'Quote expired. Cancel the held commitments before refreshing.':'Refresh the expired quote before continuing.':'Stage valid terms before checking a route.'}</p>}
          <div className="np-fiber-notes"><h3>What Fiber brings</h3><p><strong>Payment dry-run</strong><span>Route and fee preflight. Does not reserve liquidity.</span></p><p><strong>Hold invoices</strong><span>Held funds stay distinct from settled payments.</span></p><p><strong>Payment tracking</strong><span>A verified result belongs to one payment leg.</span></p></div>
        </div></GlassPanel>
      </div>}
      <div className="np-announcement" role="status" aria-live="polite">{notice}</div>
      <footer className="np-footer"><span>Posting an IF stays free.</span><span>Local preview · No wallet signatures or network payments</span></footer>
    </main>
  </WorkspaceShell>;
}
