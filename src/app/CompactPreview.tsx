import { useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { FitsPad } from "./FitsPad";
import { ExchangeIdentity } from "./ExchangeIdentity";
import { OpeningSequence } from "./OpeningSequence";
import { assessPreviewProposal, PREVIEW_PROPOSAL, previewOrders } from "./preview-proposal";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "../design/specular.css";
import "./compact-preview.css";
import "./exchange-signature.css";

type Person = "sam" | "maya" | "ari" | "jules" | "shop";
type Glyph = "arrow" | "reset" | "link" | "check" | "close" | "map" | "list" | "external" | "chevron";
const people: { id: Person; name: string; initials: string; wants: string; short: string; gives: string; quote: string; x: number; y: number }[] = [
  { id: "sam", name: "Sam", initials: "S", wants: "Maya’s ThinkPad", short: "ThinkPad", gives: "$450", quote: "I’m in if I can get the ThinkPad for $450.", x: 3, y: 20 },
  { id: "maya", name: "Maya", initials: "M", wants: "Ari’s Dell XPS", short: "Dell XPS", gives: "ThinkPad + $300", quote: "I’m in if I can move from my ThinkPad to the Dell.", x: 27, y: 20 },
  { id: "ari", name: "Ari", initials: "A", wants: "Jules’s MacBook", short: "MacBook", gives: "Dell XPS + $400", quote: "I’m in if I can trade my Dell for the MacBook.", x: 51, y: 20 },
  { id: "jules", name: "Jules", initials: "J", wants: "$1,200", short: "$1,200", gives: "MacBook", quote: "I’m in if I receive $1,200 for my MacBook.", x: 75, y: 20 },
  { id: "shop", name: "Repair shop", initials: "R", wants: "Maya’s USB-C dock", short: "USB-C dock", gives: "$50", quote: "I’m in if I can buy Maya’s spare dock.", x: 27, y: 66 },
];

function Icon({ name, size = 15 }: { name: Glyph; size?: number }) {
  const paths: Record<Glyph, string> = {
    arrow: "M5 12h14m-5-5 5 5-5 5", reset: "M5 8a8 8 0 1 1-1 8M5 3v5h5",
    link: "m9 15 6-6M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1",
    check: "m5 12 4 4L19 6", close: "m6 6 12 12M18 6 6 18",
    map: "M5 6h5v5H5zM14 13h5v5h-5zM10 8h6v5M7 11v5h7",
    list: "M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1",
    external: "M8 5H5v14h14v-3M12 4h8v8M10 14 10-10", chevron: "m8 10 4 4 4-4",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Brand() {
  return <span className="cp-brand"><span className="cp-mark" aria-hidden="true"><i /><i /></span><span>I’m In If<span className="cp-brand-dot">.</span></span></span>;
}

export function CompactPreview({ signature = true }: { signature?: boolean }) {
  const [selected, setSelected] = useState<Person>("shop");
  const [connected, setConnected] = useState(false);
  const [bid, setBid] = useState(50);
  const [review, setReview] = useState(false);
  const [approvals, setApprovals] = useState<Person[]>([]);
  const [mapOpen, setMapOpen] = useState(() => window.innerWidth >= 760);
  const [notes, setNotes] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  const inspector = useRef<HTMLElement>(null);
  const orders = useMemo(() => previewOrders(connected, bid), [connected, bid]);
  const { fit, cashGap: gap } = useMemo(() => assessPreviewProposal(orders), [orders]);
  const isFit = fit !== null;
  const cashLegs = fit ? fit.transfers.filter(leg => leg.resource === "usd cent") : orders
    .filter(order => order.give.some(lot => lot.resource === "usd cent"))
    .map(order => ({ from: order.id, to: "jules", quantity: order.give.find(lot => lot.resource === "usd cent")!.quantity }));
  const current = people.find((p) => p.id === selected)!;
  const terms = (id: Person) => id === "shop" ? `$${bid}` : id === "maya" ? `ThinkPad${connected ? " + dock" : ""} + $300` : people.find((p) => p.id === id)!.gives;
  function change(nextConnected: boolean, nextBid = bid) {
    if (nextConnected !== connected || nextBid !== bid) setApprovals([]);
    setConnected(nextConnected);
    setBid(nextBid);
  }
  function reset() { change(false, 50); setSelected("shop"); setReview(false); setApprovals([]); }
  function select(id: Person) {
    setSelected(id);
    setReview(false);
    if (window.matchMedia("(max-width: 760px)").matches) {
      requestAnimationFrame(() => {
        inspector.current?.querySelector("h2")?.focus({ preventScroll: true });
        inspector.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      });
    }
  }

  return <div className={`compact-preview${signature ? " cp-signature" : ""}${isFit ? " is-fit" : ""}${connected ? " is-bid-linked" : ""}`}>
    {signature && <OpeningSequence replayToken={replayToken} targetSelector=".cp-signature .cp-header .identity-target" fitValid={isFit} proposalKey={PREVIEW_PROPOSAL} />}
    <header className="cp-header">
      {signature ? <button className="cp-identity-replay" onClick={() => setReplayToken(n => n + 1)} aria-label="I’m In If — replay opening"><ExchangeIdentity className="identity-target" /></button> : <a href="#preview" aria-label="I’m In If preview"><Brand /></a>}
      <nav aria-label="Preview workspace"><button aria-current={!review ? "page" : undefined} onClick={() => setReview(false)}>Exchange</button><button aria-current={review ? "page" : undefined} onClick={() => setReview(true)}>Review <span className="cp-nav-count">{approvals.length}/5</span></button></nav>
      <div className="cp-header-end">{signature && <button className="cp-replay-header" onClick={() => setReplayToken(n => n + 1)}>Replay opening</button>}<span className="cp-preview-label">Sample preview</span><button className="cp-icon-button" onClick={reset} aria-label="Reset preview"><Icon name="reset" /></button><a className="cp-working-link" href="#board">Working app <Icon name="external" size={13} /></a></div>
    </header>

    <div className="cp-desk">
      <div className="cp-room-heading"><div><h1>Laptop exchange <span className="cp-sample-mini">Sample</span></h1><p>Independent offers. A shared way forward.</p></div><div className={`cp-condition${isFit ? " is-ready" : ""}`} role="status"><span className="cp-condition-line" aria-hidden="true" /><span>{isFit ? "Terms aligned" : `$${gap} still needed`}</span><span className="cp-contribution">${(1200 - gap).toLocaleString("en-US")} <span>/ $1,200</span></span></div></div>

      <main className="cp-layout">
        <section className="cp-offer-area" aria-label="Proposed exchange">
          <div className="cp-area-toolbar"><div className="cp-segment" aria-label="Offer view"><button aria-pressed={mapOpen} onClick={() => setMapOpen(true)}><Icon name="map" /> Connections</button><button aria-pressed={!mapOpen} onClick={() => setMapOpen(false)}><Icon name="list" /> Offers only</button></div><span className="cp-offer-count">5 IFs <span>·</span> {connected ? 5 : 4} linked</span></div>

          {mapOpen && signature && <FitsPad offers={people} selected={selected} connected={connected} bid={bid} gap={gap} isFit={isFit} onSelect={select} />}
          {mapOpen && !signature && <div className="cp-diagram-scroll"><div className="cp-diagram" aria-label="Sam connects to Maya, Maya to Ari, Ari to Jules; the shop’s bid connects to Maya">
            <svg className="cp-wires" viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
              <path className={`cp-wire${selected === "sam" || selected === "maya" ? " is-selected" : ""}`} d="M210 87H270" />
              <path className={`cp-wire${selected === "maya" || selected === "ari" ? " is-selected" : ""}`} d="M450 87H510" />
              <path className={`cp-wire${selected === "ari" || selected === "jules" ? " is-selected" : ""}`} d="M690 87H750" />
              <path className={`cp-bridge${connected ? " is-connected" : ""}`} d={connected ? "M360 126V158.4" : "M360 126V134M360 150V158.4"} />

            </svg>
            {people.map((p) => <button key={p.id} onClick={() => select(p.id)} aria-pressed={selected === p.id} aria-label={`Inspect ${p.name}`} className={`cp-node cp-node-${p.id}${selected === p.id ? " is-selected" : ""}${p.id === "shop" && connected ? " is-connected" : ""}`} style={{ "--node-x": `${p.x}%`, "--node-y": `${p.y}%` } as CSSProperties}>
              <span className="cp-node-top"><span className="cp-avatar">{p.initials}</span><span>{p.name}</span></span>
              <span className="cp-node-term">{p.short}</span><span className="cp-node-value">{p.id === "jules" ? "Asking price" : p.id === "shop" ? `$${bid} bid · ${connected ? "linked" : "open"}` : p.id === "sam" ? "$450 offer" : p.id === "maya" ? "Trade + $300" : "Trade + $400"}</span>
            </button>)}
            <span className={`cp-bridge-label${isFit ? " is-ready" : ""}`}>{isFit ? <><Icon name="check" size={12} /> The last piece fits</> : connected ? `$${gap} opening remains` : "$50 opening"}</span>
            <span className="cp-map-note">Proposed relationships</span>
            <div className="cp-map-key"><i /> Offered <i className="cp-key-link" /> Dock bid</div>
          </div></div>}

          <div className="cp-table-heading"><h2>Open offers</h2><span>Select a person to inspect their terms</span></div>
          <div className="cp-offer-table" role="table" aria-label="Sample conditional offers">
            <div className="cp-offer-columns" role="row"><span role="columnheader">Participant</span><span role="columnheader">Gives</span><span role="columnheader">Receives</span><span role="columnheader">Status</span></div>
            {people.map((p) => <div role="row" key={p.id} className={`cp-offer-row${selected === p.id ? " is-selected" : ""}`}>
              <div role="cell"><button onClick={() => select(p.id)} aria-pressed={selected === p.id}><span className="cp-avatar">{p.initials}</span>{p.name}<Icon name="arrow" size={13} /></button></div>
              <div role="cell">{terms(p.id)}</div><div role="cell">{p.wants}</div><div role="cell"><span className={p.id === "shop" ? connected ? "cp-status-linked" : "cp-status-open" : "cp-status-neutral"}>{p.id === "shop" ? connected ? "Linked" : "Not linked" : "In proposal"}</span></div>
            </div>)}
          </div>
          <div className="cp-table-footer"><span>{connected ? "5 offers in this proposal" : "4 offers in this proposal · shop bid is separate"}</span><span>USD story prices</span></div>
        </section>

        <div className="cp-inspector-frame"><aside ref={inspector} className="cp-inspector ps-specular" aria-label={review ? "Preview approvals" : "Selected offer"}>
          {review ? <>
            <div className="cp-inspector-heading"><h2 tabIndex={-1}>Review this Fit</h2><span>{approvals.length} / 5</span></div>
            <p className="cp-inspector-intro">{isFit ? "Try each participant’s approval. This stays inside the preview." : `The proposal still needs $${gap}. Connect the $50 bid to try approvals.`}</p>
            {!isFit && <button className="cp-action" onClick={() => change(true, 50)}>Connect $50 bid <Icon name="link" /></button>}
            <div className="cp-approvals">{people.map((p) => <button key={p.id} disabled={!isFit} aria-pressed={approvals.includes(p.id)} onClick={() => setApprovals((list) => list.includes(p.id) ? list.filter((id) => id !== p.id) : [...list, p.id])}><span className="cp-avatar">{p.initials}</span><span>{p.name}<small>{approvals.includes(p.id) ? "Preview approval" : "Awaiting approval"}</small></span><span className="cp-check">{approvals.includes(p.id) && <Icon name="check" size={13} />}</span></button>)}</div>
            <p className="cp-approval-note" role="status">{approvals.length === 5 ? "5 preview approvals. No agreement recorded." : "Changing terms clears these approvals."}</p>
            <button className="cp-text-action" onClick={() => setReview(false)}>Back to the offer <Icon name="arrow" size={13} /></button>
          </> : <>
            <div className="cp-selected-person"><span className="cp-avatar cp-avatar-selected">{current.initials}</span><div><h2 tabIndex={-1}>{current.name}</h2><span>{selected === "shop" ? "Independent dock bid" : "Conditional offer"}</span></div><span className="cp-if-mark">IF</span></div>
            <p className="cp-condition-quote">{current.quote}</p>
            <dl className="cp-selected-terms"><div><dt>Gives</dt><dd>{terms(selected)}</dd></div><div><dt>Receives</dt><dd>{current.wants}</dd></div>{selected === "shop" && <div><dt>To / from</dt><dd>Maya</dd></div>}</dl>
            {selected === "shop" ? <div className="cp-bid-block"><div className="cp-bid-heading"><span>Offer amount</span><span>USD</span></div><div className="cp-bids" role="group" aria-label="Sample dock bid">{[35, 50].map((amount) => <button aria-pressed={bid === amount} key={amount} onClick={() => change(connected, amount)}>${amount}<span>{amount === 50 ? "Closes the gap" : "Leaves $15"}</span></button>)}</div><button className={`cp-action${connected ? " cp-action-connected" : ""}`} onClick={() => change(!connected)}>{connected ? "Disconnect bid" : "Connect this bid"}<Icon name={connected ? "close" : "link"} /></button><p className="cp-bid-note">{connected ? "Included in the proposal. No money has moved." : "Connect to see how the proposal changes."}</p></div> : <div className="cp-inspector-context"><span>Part of Sam’s sample proposal.</span><button className="cp-text-action" onClick={() => setSelected("shop")}>Inspect the missing piece <Icon name="arrow" size={13} /></button></div>}
            <div className="cp-inspector-bottom"><span className={isFit ? "cp-ready" : ""}>{isFit ? "Ready to review" : `$${gap} remaining`}</span><button className="cp-text-action" onClick={() => setReview(true)}>Review Fit <Icon name="arrow" size={13} /></button></div>
          </>}
          <div className="cp-payment-note"><span className="cp-payment-dot" /><span>Fiber payment <strong>Unverified</strong></span></div>
        </aside></div>

        <section className="cp-transfers" aria-label="Proposed cash transfers"><div className="cp-transfer-heading"><h2>Cash path</h2><span>Separate transfers, each awaiting authorization</span></div><div className="cp-transfer-items">{["sam", "shop", "maya", "ari"].map(id => {
          const leg = cashLegs.find(leg => leg.from === id);
          return <div key={id}><span>{id === "shop" ? "Shop" : people.find(person => person.id === id)!.name} <Icon name="arrow" size={12} /> Jules</span><strong>{leg ? `$${(leg.quantity / 100).toLocaleString("en-US")}` : "—"}</strong><small>{!leg ? "Not linked" : !isFit ? "Conditional" : "Not sent"}</small></div>;
        })}</div></section>
      </main>
      <footer className="cp-footer"><span>{signature ? "Fits pad preview" : "Compact baseline"} <span>·</span> No transactions or approvals are saved.</span><div className="cp-footer-actions">{signature && <button className="cp-replay-phone" onClick={() => setReplayToken(n => n + 1)}>Replay opening</button>}<button onClick={() => setNotes(!notes)} aria-expanded={notes} aria-controls="cp-design-notes">Design notes <Icon name="chevron" size={13} /></button></div></footer>
      {notes && <section className="cp-notes" id="cp-design-notes"><h2>{signature ? "One connection changes the proposal." : "Compact, by composition."}</h2><p>{signature ? "The compact scale stays. A work mat or architectural drawing sits beneath glass offers. The full wordmark meets a blue-white flare and settles into the header. Connecting a bid seats the offer; the shared matcher confirms a Fit before the short corner cue plays. Replay and reduced motion are supported. This remains a sample proposal, with no payment or agreement recorded." : "One header. A 22px title. 12–13px working text. Short offer rows, with the selected bid always close at hand. Rulebook informed the working scale; ClashX informed the selective glass; Chessdict informed the reflected rim. This is an original preview, not a live payment flow."}</p><div><a href={signature ? "#preview-compact" : "#preview"}>{signature ? "Compare the compact baseline" : "View the cinematic Fits pad"} <Icon name="external" size={12} /></a><a href="#board">Open the working exchange <Icon name="external" size={12} /></a><a href="#preview-archive/obsidian/landing">View the rejected first round <Icon name="external" size={12} /></a></div></section>}
    </div>
  </div>;
}
