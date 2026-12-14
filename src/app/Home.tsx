import { useState } from "react";
import type { Store } from "../server/store";
import type { Order } from "../matching/model";
import { inspectProposal } from "../matching/proposal";
import { Action } from "../design/system";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  roomUrl,
  useRemote,
} from "./navigation";
import "./home.css";

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      {diagonal ? (
        <path d="M6 18 18 6M6 6h12v12" />
      ) : (
        <path d="M4 12h16m-6-6 6 6-6 6" />
      )}
    </svg>
  );
}
const example: Order[] = [
  {
    id: "home-maya",
    actor: "sample-home-maya",
    room: "home-example",
    name: "Maya",
    give: [{ resource: "spare dock", quantity: 1 }],
    need: [{ resource: "bike repair", quantity: 1 }],
    from: null,
    until: null,
  },
  {
    id: "home-ari",
    actor: "sample-home-ari",
    room: "home-example",
    name: "Ari",
    give: [{ resource: "bike repair", quantity: 1 }],
    need: [{ resource: "headphones", quantity: 1 }],
    from: null,
    until: null,
  },
  {
    id: "home-sam",
    actor: "sample-home-sam",
    room: "home-example",
    name: "Sam",
    give: [{ resource: "headphones", quantity: 1 }],
    need: [{ resource: "spare dock", quantity: 1 }],
    from: null,
    until: null,
  },
];
function TradeConnection({ connected, complete, toggle }: { connected: boolean; complete: boolean; toggle: () => void }) {
  return (
    <section className="home-connection" aria-label="Interactive example trade">
      <div className="home-connection-heading">
        <h2>One more person. A new possibility.</h2>
        <span>Interactive example</span>
      </div>
      <div className={`home-trade-map${complete ? " is-connected" : ""}`}>
        <svg
          className="home-trade-wires"
          viewBox="0 0 560 330"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="home-wire-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path
                d="M1 1 6 3.5 1 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
            </marker>
          </defs>
          <path
            className="home-wire-active"
            d="M314 91H246"
            markerEnd="url(#home-wire-arrow)"
          />
          <path
            className={complete ? "home-wire-active" : "home-wire-missing"}
            d="M135 157V190H214V215"
            markerEnd={complete ? "url(#home-wire-arrow)" : undefined}
          />
          <path
            className={complete ? "home-wire-active" : "home-wire-missing"}
            d="M346 215V190H425V157"
            markerEnd={complete ? "url(#home-wire-arrow)" : undefined}
          />
        </svg>
        {example.map((person, index) => (
          <article
            key={person.id}
            className={`home-trade-person home-trade-person-${index}${index === 2 && !connected ? " is-missing" : ""}`}
          >
            <div className="home-person-heading">
              <span className="home-person-monogram" aria-hidden="true">
                {person.name[0]}
              </span>
              <h3>{person.name}</h3>
              {index === 2 && (
                <span className="home-new-person">
                  {connected ? "Connected" : "Could join"}
                </span>
              )}
            </div>
            <dl>
              <div>
                <dt>Offers</dt>
                <dd>
                  {person.give[0].quantity} {person.give[0].resource}
                </dd>
              </div>
              <div>
                <dt>Wants</dt>
                <dd>
                  {person.need[0].quantity} {person.need[0].resource}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      <div className="home-connection-result" aria-live="polite">
        <span
          className={`home-fit-state${complete ? " is-fit" : ""}`}
          aria-hidden="true"
        >
          {complete ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="m4 10 4 4 8-8" />
            </svg>
          ) : (
            <span />
          )}
        </span>
        <div>
          <strong>
            {complete
              ? "Everyone’s conditions fit."
              : "Ari still needs headphones."}
          </strong>
          <p>
            {complete
              ? "That is a Fit. Each person would review and approve it next."
              : "Sam wants Maya’s dock and has what Ari needs."}
          </p>
        </div>
      </div>
      <div className="home-connection-actions">
        <Action
          primary
          onClick={toggle}
          aria-pressed={connected}
        >
          {connected ? "Reset example" : "Add Sam’s offer"}
          <Arrow />
        </Action>
        <span>Illustration only · nothing is posted</span>
      </div>
    </section>
  );
}

export function Home() {
  const [connected, setConnected] = useState(false);
  const complete = !!inspectProposal(connected ? example : example.slice(0, 2))
    .fit;
  const [query, setQuery] = useState("");
  const rooms = useRemote<ReturnType<Store["listRooms"]>>("rooms?limit=3");
  return (
    <AppShell home fitValid={complete} proposalKey="home-illustrated-trade">
      <main className="landing-page home-redesign">
        <section className="home-introduction">
          <div className="home-welcome">
            <h1>
              What you have.
              <br />
              <span>What someone needs.</span>
              <br />A trade waiting to happen.
            </h1>
            <p>
              Offer an item, a skill, or a contribution. Set what you want in
              return. The right combination can work for everyone.
            </p>
            <div className="home-start-actions">
              <a className="ui-action ui-primary" href="#new-if">
                Make an offer <Arrow />
              </a>
              <a className="ui-action" href="#me">
                My trades <Arrow diagonal />
              </a>
            </div>
            <span className="home-entry-note">
              Start with your terms. Posting is free.
            </span>
            <div className="home-rule">
              <svg
                width="30"
                height="30"
                viewBox="0 0 30 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                aria-hidden="true"
              >
                <path d="M2 9h10v12H2zm16 0h10v12H18M12 15h6m-3-3 3 3-3 3" />
              </svg>
              <p>
                Two people can trade directly.
                <br />A third can make a blocked exchange work.
              </p>
            </div>
          </div>
          <TradeConnection connected={connected} complete={complete} toggle={() => setConnected(current => !current)}/>
        </section>
        <section className="home-discovery" aria-labelledby="home-rooms-title">
          <div className="home-discovery-heading">
            <div>
              <h2 id="home-rooms-title">Find your people.</h2>
              <p>
                Rooms bring offers together around a place, an item or an idea.
              </p>
            </div>
            <a className="ui-action" href="#rooms">
              Browse rooms <Arrow />
            </a>
          </div>
          <div className="home-discovery-layout">
            <div className="home-search-panel">
              <form
                className="app-search"
                role="search"
                onSubmit={(event) => {
                  event.preventDefault();
                  location.hash =
                    "#rooms" +
                    (query.trim()
                      ? `?q=${encodeURIComponent(query.trim())}`
                      : "");
                }}
              >
                <label className="sr-only" htmlFor="home-room-search">
                  Search trade rooms
                </label>
                <input
                  id="home-room-search"
                  type="search"
                  maxLength={80}
                  autoComplete="off"
                  placeholder="Find a room…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      document.getElementById("home-room-search")?.focus();
                    }}
                  >
                    Clear
                  </button>
                )}
                <button type="submit" aria-label="Search trade rooms">
                  <Arrow />
                </button>
              </form>
              <p>Trading with a group you know?</p>
              <a className="ui-action" href="#rooms/new">
                Create a room <Arrow diagonal />
              </a>
            </div>
            <div className="home-room-results">
              {rooms.error ? (
                <ErrorNotice
                  message="Rooms couldn’t load. Try again to see current offers."
                  retry={rooms.refresh}
                />
              ) : !rooms.data ? (
                <p className="home-loading" role="status">
                  Finding trade rooms…
                </p>
              ) : rooms.data.items.length ? (
                <ul>
                  {rooms.data.items.map((room) => (
                    <li key={room.id}>
                      <a href={roomUrl(room.id)}>
                        <div>
                          <h3>{room.name}</h3>
                          <p>
                            {room.description ||
                              "See what people are offering."}
                          </p>
                        </div>
                        <span>
                          {room.example
                            ? "Try an example"
                            : `${room.offerCount} open ${room.offerCount === 1 ? "offer" : "offers"}`}
                          <Arrow diagonal />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="home-empty">
                  <h3>Make room for the first trade.</h3>
                  <p>
                    Create a room, then share it with the people you want to
                    trade with.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
        <section className="home-next">
          <div>
            <h2>Agree on the trade. Then complete it.</h2>
            <p>
              Review exact transfers together. Authorize any Fiber payment
              separately. Confirm the physical handover when it is done.
            </p>
          </div>
          <a className="ui-action" href="#rooms/exchange">
            Try the laptop trade <Arrow />
          </a>
        </section>
        <details className="home-payment-details">
          <summary>Fees and testnet payments</summary>
          <p>
            Posting and finding a Fit are free. A completed Fit with a CKB
            payout carries one 10 CKB fee from the main recipient’s approved
            gross. Their stated minimum is the net amount. Trades without a CKB
            payout and unsettled trades are free.
          </p>
          <p>
            Each participant funds their own payment wallet and authorizes their
            own payment. This deployment uses CKB testnet. A payment receipt
            proves its bound transfer; physical handover is confirmed
            separately.
          </p>
        </details>
        <PageFooter />
      </main>
    </AppShell>
  );
}
