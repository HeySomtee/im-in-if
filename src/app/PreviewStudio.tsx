import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import "../design/specular.css";
import "./preview.css";

type Direction = "obsidian" | "petrol" | "ivory";
type Screen = "landing" | "board" | "review";
type PersonId = "sam" | "maya" | "ari" | "jules" | "shop";
type IconName = "arrow" | "plus" | "check" | "link" | "grid" | "reset" | "close";

const directions: { id: Direction; name: string; note: string; colors: string[] }[] = [
  { id: "obsidian", name: "Obsidian Exchange", note: "Warm precision. Smoked glass. Electric connections.", colors: ["#1e1e1c", "#d8cbb3", "#2f6bff"] },
  { id: "petrol", name: "Petrol Observatory", note: "A living schematic. Mineral light. Quiet confidence.", colors: ["#0c2529", "#cbe7df", "#8de3d4"] },
  { id: "ivory", name: "Ivory Instrument", note: "An editorial exchange. Warm paper. A bronze signature.", colors: ["#ece6d9", "#292820", "#80613e"] },
];
const screens: { id: Screen; name: string }[] = [
  { id: "landing", name: "Landing" }, { id: "board", name: "Exchange" }, { id: "review", name: "Fit review" },
];
const people: { id: PersonId; name: string; initial: string; wants: string; gives: string; quote: string; item: string }[] = [
  { id: "sam", name: "Sam", initial: "S", wants: "Maya’s ThinkPad", gives: "$450", quote: "I’m in if I can get the ThinkPad for $450.", item: "ThinkPad" },
  { id: "maya", name: "Maya", initial: "M", wants: "Ari’s Dell XPS", gives: "ThinkPad + dock + $300", quote: "I’m in if I can trade up to the Dell.", item: "Dell XPS" },
  { id: "ari", name: "Ari", initial: "A", wants: "Jules’s MacBook", gives: "Dell XPS + $400", quote: "I’m in if I can move from the Dell to the MacBook.", item: "MacBook" },
  { id: "jules", name: "Jules", initial: "J", wants: "$1,200", gives: "MacBook", quote: "I’m in if I receive $1,200 for my MacBook.", item: "$1,200" },
  { id: "shop", name: "Repair shop", initial: "R", wants: "Maya’s spare USB-C dock", gives: "$50", quote: "I’m in if I can get Maya’s spare dock.", item: "USB-C dock" },
];

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, string> = {
    arrow: "M4 12h15m-6-6 6 6-6 6", plus: "M12 5v14M5 12h14",
    check: "m5 12 4 4L19 6", link: "m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1",
    grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    reset: "M5 8a8 8 0 1 1-1 8M5 3v5h5", close: "m6 6 12 12M18 6 6 18",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Brand() {
  return <span className="ps-brand"><svg viewBox="0 0 30 30" width="26" height="26" fill="none" aria-hidden="true"><path d="M5 7h9v7H5zM16 16h9v7h-9zM14 10h7v6M9 14v6h7" stroke="currentColor" strokeWidth="1.5" /><circle cx="14" cy="10" r="2" fill="currentColor" /></svg><span>I’m In <i>If</i></span></span>;
}

function readRoute(): { direction: Direction; screen: Screen } {
  const [, direction, screen] = location.hash.split("/");
  return {
    direction: directions.some((d) => d.id === direction) ? direction as Direction : "obsidian",
    screen: screens.some((s) => s.id === screen) ? screen as Screen : "landing",
  };
}

type Scenario = {
  connected: boolean; bid: number; gap: number; selected: PersonId;
  select: (id: PersonId) => void; change: (connected: boolean, bid?: number) => void;
};

function Network({ scenario, compact = false }: { scenario: Scenario; compact?: boolean }) {
  const { connected, bid, selected, select, gap } = scenario;
  return <div className={`ps-network${compact ? " ps-network-compact" : ""}`} aria-label="Sample proposal connections">
    <div className="ps-network-guide" aria-hidden="true"><span>Give</span><span>Receive</span></div>
    <svg className="ps-network-lines" viewBox="0 0 1000 340" preserveAspectRatio="none" aria-hidden="true">
      <path className="ps-wire" d="M140 112H365M365 112H600M600 112H850" />
      <path className={`ps-dock-wire${connected ? " is-connected" : ""}`} d={connected ? "M575 284C575 216 365 258 365 140" : "M575 284C575 251 533 240 510 237M454 225C409 216 365 208 365 140"} />
      <circle className="ps-junction" cx="365" cy="140" r="4" />
      <circle className="ps-junction" cx="575" cy="284" r="4" />
    </svg>
    <svg className="ps-network-mobile-lines" viewBox="0 0 100 550" preserveAspectRatio="none" aria-hidden="true">
      <path className="ps-wire" d="M26 87V477" />
      <path className={`ps-dock-wire${connected ? " is-connected" : ""}`} d={connected ? "M26 217H75" : "M26 217H49M52 217H75"} />
    </svg>
    <span className="ps-wire-caption">Proposed item & cash transfers</span>
    {people.map((p, index) => <button
      key={p.id} className={`ps-node ps-node-${p.id}${selected === p.id ? " is-selected" : ""}${p.id === "shop" && connected ? " is-connected" : ""}`}
      style={{ "--node-index": index } as CSSProperties}
      aria-pressed={selected === p.id} onClick={() => select(p.id)}>
      <span className="ps-node-person"><span className="ps-avatar">{p.initial}</span><span>{p.name}</span>{p.id === "shop" && connected && <Icon name="link" size={14} />}</span>
      <strong>{p.id === "shop" ? `Dock · $${bid}` : p.item}</strong>
      <span className="ps-node-foot">{p.id === "shop" ? (connected ? "Bid connected" : "Bid not connected") : p.id === "jules" ? "Asking price" : "Wants to receive"}</span>
    </button>)}
    <div className={`ps-gap-tag${gap === 0 ? " is-ready" : ""}`} aria-live="polite">{gap === 0 ? <><Icon name="check" size={13} /> Terms align</> : <><span className="ps-break" /> ${gap} opening</>}</div>
  </div>;
}

function ShopControl({ scenario, long = false }: { scenario: Scenario; long?: boolean }) {
  return <div className={`ps-shop-control${long ? " ps-shop-long" : ""}`}>
    <div><span className="ps-small-label">Shop’s dock bid</span><div className="ps-bid-options" role="group" aria-label="Sample shop bid amount">{[35, 50].map((amount) => <button key={amount} aria-pressed={scenario.bid === amount} onClick={() => scenario.change(scenario.connected, amount)}>${amount}</button>)}</div></div>
    <button className={scenario.connected ? "ps-button ps-button-quiet" : "ps-button ps-button-primary"} onClick={() => scenario.change(!scenario.connected)}><Icon name={scenario.connected ? "close" : "plus"} size={16} />{scenario.connected ? "Disconnect bid" : "Connect shop’s bid"}</button>
  </div>;
}

function Funding({ scenario }: { scenario: Scenario }) {
  return <div className="ps-funding"><div><span>Net contributions</span><strong>${(1200 - scenario.gap).toLocaleString("en-US")} <span>/ $1,200</span></strong></div><div className="ps-funding-track" aria-hidden="true"><span style={{ width: `${(1200 - scenario.gap) / 12}%` }} /></div><span className="ps-muted">Toward Jules’s asking price</span></div>;
}

function Inspector({ scenario, onReview }: { scenario: Scenario; onReview: () => void }) {
  const person = people.find((p) => p.id === scenario.selected)!;
  return <aside className="ps-inspector ps-specular ps-specular-quiet" aria-label="Selected participant">
    <div className="ps-inspector-person"><span className="ps-avatar ps-avatar-large">{person.initial}</span><div><strong>{person.name}</strong><span>Sample participant</span></div><span className="ps-if-tag">IF</span></div>
    <blockquote>{person.quote}</blockquote>
    <dl className="ps-terms"><div><dt>Gives</dt><dd>{person.id === "shop" ? `$${scenario.bid}${scenario.connected ? "" : " · inactive bid"}` : person.id === "maya" && !scenario.connected ? "ThinkPad + $300" : person.gives}{person.id === "maya" && !scenario.connected && <small className="ps-term-conditional">Dock not included</small>}</dd></div><div><dt>Gets</dt><dd>{person.wants}{person.id === "shop" && !scenario.connected && <small className="ps-term-conditional">Only if its bid is connected</small>}</dd></div></dl>
    {person.id === "shop" ? <ShopControl scenario={scenario} /> : <p className="ps-context-note">Select the repair shop to see how one more independent offer changes this proposal.</p>}
    <div className="ps-inspector-bottom"><span className={`ps-state${scenario.gap === 0 ? " is-ready" : ""}`}><span />{scenario.gap === 0 ? "Ready for review" : `$${scenario.gap} still needed`}</span><button className="ps-text-button" onClick={onReview}>Review proposal <Icon name="arrow" size={16} /></button></div>
  </aside>;
}

function Landing({ direction, scenario, go }: { direction: Direction; scenario: Scenario; go: (screen: Screen) => void }) {
  const headings: Record<Direction, React.ReactNode> = {
    obsidian: <>A little <em>if.</em><br />{" "}A whole new deal.</>,
    petrol: <>Your next trade<br />{" "}might need<br />{" "}<em>one more person.</em></>,
    ivory: <>The art of<br />{" "}a better <em>exchange.</em></>,
  };
  return <div className={`ps-landing ps-landing-${direction}`}>
    <div className="ps-landing-intro"><h1>{headings[direction]}</h1><div className="ps-landing-copy"><p>Offer what you have. Name what you need. Discover a combination where everyone’s terms fit.</p><button className="ps-button ps-button-primary" onClick={() => go("board")}>Explore the exchange <Icon name="arrow" /></button><span className="ps-copy-note">Independent offers. Unexpected possibilities.</span></div></div>
    <section className="ps-landing-mechanism" aria-label="Try a sample exchange">
      <div className="ps-example-heading"><span>Sam’s laptop proposal <span className="ps-sample">Sample</span></span><span className="ps-muted">{!scenario.connected ? "Four participants. One open dock bid." : scenario.gap === 0 ? "Five participants. Terms aligned for review." : `Five participants. $${scenario.gap} still needed.`}</span></div>
      <Network scenario={scenario} />
      <div className="ps-landing-action"><div><h2>{scenario.gap === 0 ? "One spare dock changes everything." : scenario.gap === 15 ? "Closer. Still $15 apart." : "The missing $50 is on Maya’s desk."}</h2><p>{scenario.gap === 0 ? "The shop’s $50 dock bid completes this sample proposal. Everyone can review their part." : scenario.connected ? "The shop’s $35 dock bid helps, but this proposal still needs $15." : "The shop wants her spare dock. Its offer could unlock the trade for everyone."}</p></div><ShopControl scenario={scenario} long /></div>
    </section>
    <section className="ps-landing-close"><p>Nothing moves<br />{" "}until the terms <em>fit.</em></p><div><span className="ps-small-label">A clearer path from if to yes</span><p>See what each person gives and receives. Review the same proposal together. Keep agreement, payment, and pickup separate.</p><button className="ps-text-button" onClick={() => go("review")}>See a Fit review <Icon name="arrow" /></button></div></section>
  </div>;
}

function ParticipantList({ scenario }: { scenario: Scenario }) {
  return <div className="ps-participant-list"><div className="ps-list-heading"><h2>Participants</h2><span>5 IFs</span></div>{people.map((p) => <button key={p.id} className={scenario.selected === p.id ? "is-selected" : ""} onClick={() => scenario.select(p.id)} aria-pressed={scenario.selected === p.id}><span className="ps-avatar">{p.initial}</span><span><strong>{p.name}</strong><small>{p.wants}</small></span><span className={`ps-list-status${p.id === "shop" && scenario.connected ? " is-ready" : ""}`}>{p.id === "shop" ? scenario.connected ? "Linked" : "Open" : "IF"}</span></button>)}</div>;
}

function Board({ scenario, go, direction }: { scenario: Scenario; go: (screen: Screen) => void; direction: Direction }) {
  return <div className={`ps-workspace ps-workspace-${direction}`}>
    <aside className="ps-sidebar"><span className="ps-small-label">Your workspace</span><button className="ps-room is-active"><Icon name="grid" /><span>Laptop exchange<small>Sam’s sample proposal</small></span></button><a className="ps-room" href="#board"><Icon name="plus" /><span>Open working app<small>Create your own room</small></span></a><div className="ps-sidebar-bottom"><span className="ps-dot" /><span>Local design study<br />{" "}<small>Nothing is submitted</small></span></div></aside>
    <section className="ps-board-content"><div className="ps-board-heading"><div><h1>Laptop exchange</h1><p>Separate offers. A shared way forward.</p></div><span className="ps-sample">Sample proposal</span></div>
      <div className="ps-board-summary"><div className="ps-summary-condition"><span className="ps-small-label">Selected proposal</span><strong>{scenario.gap === 0 ? "The terms fit." : `$${scenario.gap} from a Fit.`}</strong><span>{scenario.gap === 0 ? "Five people can review their part." : "An independent offer can close the opening."}</span></div><Funding scenario={scenario} /></div>
      <div className="ps-board-body"><ParticipantList scenario={scenario} /><div className="ps-board-map"><div className="ps-map-toolbar"><span>Proposal map</span><span>Click a participant to inspect</span></div><Network scenario={scenario} compact /><div className="ps-map-legend"><span><i /> Proposed transfer</span><span><i className="ps-legend-dock" /> Dock bid</span><span>Not a payment receipt</span></div></div><Inspector scenario={scenario} onReview={() => go("review")} /></div>
    </section>
  </div>;
}

function FitReview({ scenario, approvals, toggleApproval, go }: { scenario: Scenario; approvals: PersonId[]; toggleApproval: (id: PersonId) => void; go: (screen: Screen) => void }) {
  const ready = scenario.gap === 0;
  const ledger = [
    { from: "Sam", to: "Maya", reason: "ThinkPad", amount: 450 },
    { from: "Repair shop", to: "Maya", reason: "USB-C dock", amount: scenario.bid },
    { from: "Maya", to: "Ari", reason: "Dell XPS", amount: 800 },
    { from: "Ari", to: "Jules", reason: "MacBook", amount: 1200 },
  ];
  return <section className="ps-review"><button className="ps-text-button ps-back" onClick={() => go("board")}><Icon name="arrow" size={15} /> Back to exchange</button><div className="ps-review-heading"><div><h1>A Fit everyone<br />{" "}can say <em>yes</em> to.</h1><p>Sam’s sample proposal · Laptop exchange</p></div><span className={`ps-state${ready ? " is-ready" : ""}`}><span />{ready ? "Terms align · preview" : `$${scenario.gap} opening · not ready`}</span></div>
    {!ready && <div className="ps-review-notice" role="status"><div><strong>This proposal still needs ${scenario.gap}.</strong><span>Connect the shop’s $50 bid to preview a complete Fit and its approval states.</span></div><button className="ps-button ps-button-primary" onClick={() => scenario.change(true, 50)}>Connect $50 bid <Icon name="link" size={16} /></button></div>}
    <div className="ps-review-grid"><div className="ps-review-main"><div className="ps-section-heading"><h2>Everyone’s side of the deal</h2><span>Proposed terms</span></div><div className="ps-terms-table"><div className="ps-table-head"><span>Participant</span><span>Gives</span><span>Receives</span></div>{people.map((p) => <div className="ps-table-row" key={p.id}><span><span className="ps-avatar">{p.initial}</span><strong>{p.name}</strong>{p.id === "shop" && !scenario.connected && <small className="ps-term-conditional">Inactive bid</small>}</span><span><small className="ps-mobile-term-label">Gives</small>{p.id === "shop" ? `$${scenario.bid}${scenario.connected ? "" : " if connected"}` : p.id === "maya" && !scenario.connected ? "ThinkPad + $300" : p.gives}{p.id === "maya" && !scenario.connected && <small className="ps-term-conditional">Dock not included</small>}</span><span><small className="ps-mobile-term-label">Receives</small>{p.wants}{p.id === "shop" && !scenario.connected && <small className="ps-term-conditional">Only if connected</small>}</span></div>)}</div>
      <div className="ps-section-heading ps-ledger-heading"><h2>Follow the money</h2><span>Proposed · USD story prices</span></div><p className="ps-ledger-note">Each transfer is separate. Later payments depend on earlier proceeds.</p><div className="ps-ledger">{ledger.map((leg, index) => <div key={leg.from} className={!ready ? "is-unfunded" : ""}><span className="ps-step-number">{index + 1}</span><div><span>{leg.from} <Icon name="arrow" size={14} /> {leg.to}</span><small>{leg.reason}</small></div><strong>{leg.from === "Repair shop" && !scenario.connected ? "—" : `$${leg.amount.toLocaleString("en-US")}`}</strong><span>{leg.from === "Repair shop" && !scenario.connected ? "Inactive bid" : ready ? "Not sent" : "Conditional"}</span></div>)}</div><p className="ps-ledger-disclosure">These figures illustrate the cash path; they are not Fiber receipts or a currency conversion.</p>
    </div><aside className="ps-approval-panel ps-specular"><div className="ps-approval-title"><h2>One proposal.<br />{" "}Every person.</h2><span className="ps-approval-count">{approvals.length}<span>/ 5</span></span></div><p>Try the approval states below. These controls only affect this preview.</p><div className="ps-approvals">{people.map((p) => <button key={p.id} disabled={!ready} aria-pressed={approvals.includes(p.id)} onClick={() => toggleApproval(p.id)}><span className="ps-avatar">{p.initial}</span><span><strong>{p.name}</strong><small>{approvals.includes(p.id) ? "Preview approval" : "Awaiting preview approval"}</small></span><span className={`ps-checkbox${approvals.includes(p.id) ? " is-checked" : ""}`}>{approvals.includes(p.id) && <Icon name="check" size={13} />}</span></button>)}</div><div className="ps-approval-result" role="status">{approvals.length === 5 ? <><Icon name="check" /><span>5 preview approvals<br />{" "}<small>No agreement recorded</small></span></> : <><Icon name="link" /><span>{ready ? "Review before committing" : "Resolve the opening first"}<br />{" "}<small>Terms changes clear these approvals</small></span></>}</div><div className="ps-payment-status"><span className="ps-small-label">Fiber payment</span><strong>Unverified</strong><span>No transaction sent</span></div></aside></div>
  </section>;
}

export function PreviewStudio() {
  const [route, setRoute] = useState(readRoute);
  const [connected, setConnected] = useState(false);
  const [bid, setBid] = useState(50);
  const [selected, setSelected] = useState<PersonId>("shop");
  const [approvals, setApprovals] = useState<PersonId[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  useEffect(() => {
    const update = () => setRoute(readRoute());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const currentDirection = directions.find((d) => d.id === route.direction)!;
  function navigate(direction: Direction, screen: Screen) { location.hash = `preview-archive/${direction}/${screen}`; }
  function go(screen: Screen) { navigate(route.direction, screen); }
  function change(nextConnected: boolean, nextBid = bid) {
    if (nextConnected !== connected || nextBid !== bid) setApprovals([]);
    setConnected(nextConnected); setBid(nextBid);
  }
  const scenario: Scenario = { connected, bid, gap: 50 - (connected ? bid : 0), selected, select: setSelected, change };
  function reset() { change(false, 50); setApprovals([]); setSelected("shop"); }
  return <div className={`preview-studio ps-${route.direction}`}>
    <div className="ps-studio-bar"><div className="ps-studio-title"><span className="ps-studio-symbol"><Icon name="grid" size={17} /></span><div><strong>Design studio</strong><span>Explorations · not the working app</span></div></div><div className="ps-directions" role="group" aria-label="Visual direction">{directions.map((d) => <button key={d.id} aria-pressed={route.direction === d.id} onClick={() => navigate(d.id, route.screen)}><span className="ps-palette" aria-hidden="true">{d.colors.map((color) => <i key={color} style={{ background: color }} />)}</span><span>{d.name}</span></button>)}</div><a className="ps-live-link" href="#board">Working app <Icon name="arrow" size={16} /></a></div>
    <div className="ps-studio-subbar"><nav aria-label="Preview screen">{screens.map((s) => <button key={s.id} aria-current={route.screen === s.id ? "page" : undefined} onClick={() => go(s.id)}>{s.name}</button>)}</nav><span>Sample data · no payments</span><button className="ps-reset" onClick={reset}><Icon name="reset" size={14} /> Reset demo</button></div>
    <div className="ps-site"><header className="ps-site-header"><button className="ps-brand-button" onClick={() => go("landing")} aria-label="Preview home"><Brand /></button><nav aria-label="Product preview">{route.screen === "landing" ? <><button onClick={() => go("board")}>The exchange</button><button onClick={() => go("review")}>How a Fit works</button></> : <span className="ps-breadcrumb">Workspace <span>/</span> Laptop exchange</span>}</nav><button className="ps-header-action ps-specular" onClick={() => go(route.screen === "landing" ? "board" : "review")}>{route.screen === "landing" ? "Find your Fit" : "Review Fit"}<Icon name="arrow" size={15} /></button></header>
      <main className="ps-main">{route.screen === "landing" ? <Landing direction={route.direction} scenario={scenario} go={go} /> : route.screen === "board" ? <Board scenario={scenario} go={go} direction={route.direction} /> : <FitReview scenario={scenario} approvals={approvals} toggleApproval={(id) => setApprovals((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])} go={go} />}</main>
      <footer className="ps-site-footer"><Brand /><span>Conditions first. Possibilities next.</span><span>Design preview · Fiber unverified</span></footer>
    </div>
    <div className="ps-studio-footer"><div><strong>{currentDirection.name}</strong><span>{currentDirection.note}</span></div><button onClick={() => setNotesOpen(!notesOpen)} aria-expanded={notesOpen} aria-controls="ps-material-notes">{notesOpen ? "Hide" : "Show"} material notes <Icon name={notesOpen ? "close" : "plus"} size={14} /></button></div>
    {notesOpen && <section id="ps-material-notes" className="ps-material-notes"><div><h2>The reflection has a purpose.</h2><p>The brightest 1px rim sits on the primary header action and the review panel. Upper light travels from the left; the lower reflection answers from the right. Both fade before turning the far corner. No perpetual shimmer.</p></div><div><h2>Choose the system, not just the color.</h2><p>Obsidian uses a wide exchange map and sand typography. Petrol brings the diagram forward with a compact participant rail. Ivory uses an editorial title and paper-like term tables. Each keeps the same sample trade so the comparison is fair.</p></div></section>}
  </div>;
}
