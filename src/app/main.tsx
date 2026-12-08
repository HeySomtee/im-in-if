import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { Board } from "../server/store.ts";
import { Button, OfferCard, Wordmark, Mark } from "../design/components.tsx";
import { Landing } from "./Landing.tsx";
import { Composer } from "./Composer.tsx";
import { PreviewStudio } from "./PreviewStudio.tsx";
import { CompactPreview } from "./CompactPreview.tsx";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/spectral/latin-400.css";
import "../design/tokens.css";
import "../design/scrollbars.css";

async function api(path: string, data?: unknown) {
  const response = await fetch(
    "/api/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const value = await response.json();
  if (!response.ok) throw Error(value.error);
  return value;
}
function Design() {
  return (
    <section className="design">
      <div className="kicker">Identity</div>
      <h1>Design library</h1>
      <div className="swatches">
        {["Charcoal", "Sand", "Signal blue"].map((t, i) => (
          <div
            key={t}
            style={{
              background: ["#20211e", "#dfd4bc", "#adc4ff"][i],
              color: i === 0 ? "#dfd4bc" : "#20211e",
            }}
          >
            {t}
          </div>
        ))}
      </div>
      <h2>Type & controls</h2>
      <p>Room titles use Spectral. Terms and actions use DM Sans.</p>
      <Wordmark />{" "}
      <Button kind="accent" disabled>
        Publish IF
      </Button>
      <h2>Order card</h2>
      <OfferCard
        order={{
          id: "example",
          actor: "example",
          room: "example",
          name: "One hour in the studio",
          give: [{ resource: "studio hour", quantity: 1 }],
          need: [{ resource: "print sheet", quantity: 12 }],
          from: null,
          until: null,
        }}
      />
    </section>
  );
}
function App() {
  const [board, setBoard] = useState<Board | null>(null),
    [room, setRoom] = useState("exchange"),
    [error, se] = useState(""),
    [newRoom, snr] = useState(false),
    [compose, sc] = useState(false);
  const [design, sd] = useState(location.hash === "#design"),
    [compact, sk] = useState(false);
  const seq = useRef(0),
    currentRoom = useRef(room);
  currentRoom.current = room;
  async function load(id: string) {
    const n = ++seq.current;
    try {
      const data = await api("board?room=" + encodeURIComponent(id));
      if (n === seq.current && currentRoom.current === id) setBoard(data);
    } catch (e) {
      if (n === seq.current) se((e as Error).message);
    }
  }
  useEffect(() => {
    void load(room);
    const interval = setInterval(() => {
      void load(room);
    }, 4000);
    return () => clearInterval(interval);
  }, [room]);
  useEffect(() => {
    const hash = () => sd(location.hash === "#design"),
      scroll = () => sk(scrollY > 140);
    window.addEventListener("hashchange", hash);
    window.addEventListener("scroll", scroll);
    return () => {
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("scroll", scroll);
    };
  }, []);
  async function act(path: string, data: unknown) {
    try {
      se("");
      const value = await api(path, data);
      await load(currentRoom.current);
      return value;
    } catch (e) {
      se((e as Error).message);
      return null;
    }
  }
  function select(id: string) {
    setRoom(id);
    if (id !== room) setBoard(null);
    sc(false);
    se("");
  }
  const rooms = board?.rooms ?? [],
    orders = board?.orders ?? [],
    visible = orders.filter((o) => !room || o.room === room);
  const title = rooms.find((r) => r.id === room)?.name ?? "All rooms",
    resources = [
      ...new Set(
        orders.flatMap((o) => [...o.give, ...o.need].map((r) => r.resource)),
      ),
    ].sort();
  function name(id: string) {
    return orders.find((o) => o.id === id)?.name ?? id;
  }
  return (
    <>
      <header>
        <a className="brandLink" href="#home" aria-label="I’m In If home">
          <Wordmark />
        </a>
        <span className="local">Local workspace</span>
      </header>
      <main>
        {error && (
          <div role="alert">
            {error} <Button onClick={() => se("")}>Dismiss</Button>
          </div>
        )}
        {design ? (
          <Design />
        ) : !board ? (
          <p role="status">Loading board…</p>
        ) : (
          <>
            <div className="tools">
              <label>
                Room
                <select value={room} onChange={(e) => select(e.target.value)}>
                  <option value="">All rooms</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button onClick={() => snr(!newRoom)}>+ New room</Button>
            </div>
            {newRoom && (
              <form
                className="inlineForm"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const result = await act("rooms", { name: data.get("room") });
                  if (result) {
                    select(result.id);
                    snr(false);
                  }
                }}
              >
                <label>
                  Room name
                  <input name="room" required maxLength={64} autoFocus />
                </label>
                <Button type="submit" kind="accent">
                  Create room
                </Button>
              </form>
            )}
            <div className="heading">
              <div>
                <div className="kicker">Room board</div>
                <h1>{title}</h1>
              </div>
              <Button
                disabled={!room}
                kind="accent"
                onClick={() => sc(!compose)}
              >
                + Write an IF
              </Button>
            </div>
            {!room && <p className="hint">Choose a room to publish an IF.</p>}
            {compose && (
              <Composer
                resources={resources}
                close={() => sc(false)}
                save={async (data) =>
                  Boolean(await act("orders", { ...data, room }))
                }
              />
            )}
            <div className="board">
              <section>
                <h2>
                  Open IFs <small>{visible.length}</small>
                </h2>
                <div className="cards">
                  {visible.map((o) => (
                    <OfferCard key={o.id} order={o}>
                      {o.actor === board.actor ? (
                        <Button
                          onClick={() => void act("withdraw", { id: o.id })}
                        >
                          Withdraw
                        </Button>
                      ) : o.actor.startsWith("sample-") ? (
                        <small>Sample IF</small>
                      ) : null}
                    </OfferCard>
                  ))}
                </div>
                {!visible.length && (
                  <p className="hint">
                    This room is open. Publish its first IF.
                  </p>
                )}
              </section>
              <section className="fits">
                <h2>
                  Fits <small>{board.fits.length}</small>
                </h2>
                {!board.fits.length && (
                  <p className="hint">No compatible combination found yet.</p>
                )}
                {board.truncated && (
                  <p>Search limit reached. Additional Fits may exist.</p>
                )}
                {board.fits.map((fit, i) => {
                  const member = orders.some(
                    (o) => fit.orders.includes(o.id) && o.actor === board.actor,
                  );
                  return (
                    <details className="fit" key={fit.id}>
                      <summary>
                        <span>Fit {String(i + 1).padStart(2, "0")}</span>
                        <small>{fit.orders.length} IFs</small>
                      </summary>
                      <p>{fit.orders.map(name).join(" · ")}</p>
                      <ol>
                        {fit.transfers.map((t, j) => (
                          <li key={j}>
                            {name(t.from)} → {name(t.to)}
                            <br />
                            <b>
                              {t.quantity.toLocaleString()} {t.resource}
                            </b>
                          </li>
                        ))}
                      </ol>
                      {(fit.from || fit.until) && (
                        <p>
                          Available{" "}
                          {fit.from
                            ? new Date(fit.from).toLocaleString()
                            : "now"}{" "}
                          —{" "}
                          {fit.until
                            ? new Date(fit.until).toLocaleString()
                            : "open-ended"}
                        </p>
                      )}
                      <small>
                        {fit.voters.length} of {fit.orders.length} approved
                      </small>
                      {member && (
                        <Button
                          disabled={fit.voters.includes(board.actor)}
                          onClick={() => void act("approve", { id: fit.id })}
                        >
                          {fit.voters.includes(board.actor)
                            ? "Approved"
                            : "Approve this Fit"}
                        </Button>
                      )}
                    </details>
                  );
                })}
                {board.agreements.length > 0 && (
                  <>
                    <h2>Agreements</h2>
                    {board.agreements.map((a) => (
                      <article className="fit" key={a.fit.id}>
                        <strong>All participants approved</strong>
                        <p>{a.members.map((o) => o.name).join(" · ")}</p>
                        <small>Agreement recorded · payment unverified</small>
                      </article>
                    ))}
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </main>
      <nav
        aria-label="Workspace"
        className={"dock" + (compact ? " compact" : "")}
      >
        <a
          href="#board"
          aria-label="Room board"
          aria-current={!design ? "page" : undefined}
          onClick={() => window.scrollTo(0, 0)}
        >
          <Mark />
          <span>Board</span>
        </a>
        <a
          aria-label="Design library"
          href="#design"
          aria-current={design ? "page" : undefined}
          onClick={() => window.scrollTo(0, 0)}
        >
          Design
        </a>
      </nav>
    </>
  );
}
function Site() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const navigate = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return hash.startsWith("#preview-archive") ? <PreviewStudio /> : hash.startsWith("#preview") ? <CompactPreview signature={!hash.startsWith("#preview-compact")} /> : hash === "#board" || hash === "#design" ? <App /> : <Landing />;
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Site />
  </React.StrictMode>,
);
