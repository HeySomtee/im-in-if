import { useState } from "react";
import { Wordmark } from "../design/components.tsx";
import "./landing.css";

function TradeStudy() {
  const [withShop, setWithShop] = useState(false);
  return (
    <section className="tradeStudy" aria-label="Example laptop exchange">
      <div className="studyTitle">
        <span className="kicker">Laptop exchange</span>
        <small>Example</small>
      </div>
      <h2>
        {withShop
          ? "The shop wants the spare dock."
          : "The last $50 is missing."}
      </h2>
      <dl className="contributions">
        <div>
          <dt>Sam buys the ThinkPad</dt>
          <dd>$450</dd>
        </div>
        <div>
          <dt>Maya adds cash for the Dell</dt>
          <dd>$300</dd>
        </div>
        <div>
          <dt>Ari adds cash for the MacBook</dt>
          <dd>$400</dd>
        </div>
        {withShop && (
          <div>
            <dt>Shop buys Maya’s dock</dt>
            <dd>$50</dd>
          </div>
        )}
      </dl>
      <p className="total" aria-live="polite">
        <strong>{withShop ? "$1,200" : "$1,150"}</strong> of $1,200 needed for
        Jules’s MacBook
      </p>
      <button
        className="button"
        aria-pressed={withShop}
        onClick={() => setWithShop(!withShop)}
      >
        {withShop ? "Remove the shop’s IF" : "Add the shop’s $50 IF"}
      </button>
      {withShop && (
        <p className="studyNote">
          Five IFs now fit. Each person can review their part before agreeing.
        </p>
      )}
    </section>
  );
}

export function Landing() {
  return (
    <>
      <header>
        <Wordmark />
        <a className="landingLink" href="#board">
          Open the exchange ↗
        </a>
      </header>
      <main className="landing">
        <div className="landingHero">
          <div>
            <h1>“I’m in if I can get the Dell.”</h1>
            <p className="lead">
              Maya needs her old laptop until she has a replacement. Sam can buy
              it, but his offer leaves her $50 short. Someone else wants the
              spare dock on her desk.
            </p>
            <p>
              Write what you can give and what you need. That’s an{" "}
              <strong>IF</strong>. When several people’s terms work together,
              you get a <strong>Fit</strong>.
            </p>
            <a className="button accent enter" href="#board">
              Open the exchange
            </a>
          </div>
          <TradeStudy />
        </div>
        <div className="landingDetails">
          <section>
            <h2>Who would use it first?</h2>
            <p>
              Independent repair shops and their trade-in customers. A shop
              already hears from the person selling a ThinkPad and the person
              looking for a Dell. It can bring both offers into one room. The
              same matching rules work for seats, studio hours or print runs.
            </p>
          </section>
          <section>
            <h2>Why would people switch?</h2>
            <p>
              A listing gets offers for one item. A Fit can link several items
              and cash contributions, show competing options, and spell out what
              each person receives before anyone commits.
            </p>
          </section>
          <section>
            <h2>How much demand is there?</h2>
            <p>
              Back Market reported 17 million customers worldwide in 2025. That
              gives us a reference for refurbished electronics. How often a shop
              loses a deal over a missing trade, and what it would pay to
              recover one, are still open questions.
            </p>
            <a
              className="landingLink"
              href="https://www.backmarket.com/en-us/c/press-release/2025-business-growth"
            >
              Back Market’s business update ↗
            </a>
          </section>
          <section>
            <h2>How would the first room grow?</h2>
            <p>
              Our proposed pilot starts with one refurbisher. Ask about its last
              five stalled trade-ins, then invite willing customers through the
              shop’s existing trade-in chat. Count the trades that reach pickup
              and whether the shop brings another batch. Pilot results are
              pending.
            </p>
          </section>
          <section>
            <h2>Who pays?</h2>
            <p>
              We plan to test a disclosed shop-paid fee on a completed exchange.
              A useful pricing test is whether a shop that has recovered one
              sale will pay the fee on its next one.
            </p>
          </section>
          <section>
            <h2>Where does Fiber come in?</h2>
            <p>
              The repair shop could pay Maya directly for the dock that closes
              the gap. Today the board finds Fits and records everyone’s
              approval locally. The next milestone is one approved payment on
              Fiber testnet with a receipt tied to that exchange.
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
