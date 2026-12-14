import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Fit, Order } from "../matching/model";
import { ScrollSurface } from "../design/ScrollSurface";
import { LotAmount, amount } from "../design/system";

const CARD_WIDTH = 160;
const CARD_HEIGHT = 100;

/** Cards and verified wires share the same CSS-pixel coordinate space. */
export function ExchangeCanvas({
  orders,
  fit,
  selected,
  onSelect,
  agreed = false,
  completed = false,
}: {
  agreed?: boolean;
  completed?: boolean;
  orders: Order[];
  fit: Fit | null;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [plan, setPlan] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(480);
  const marker = useId().replace(/:/g, "");
  useLayoutEffect(() => {
    const node = host.current;
    if (!node) return;
    const measure = () => setAvailable(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const width = Math.max(available, 480, orders.length * 208 + 16);
  const height =
    300 + Math.max(0, Math.min(fit?.transfers.length ?? 0, 16) - 5) * 8;
  const positions = new Map(
    orders.map((order, i) => [
      order.id,
      {
        x:
          orders.length === 1
            ? (width - CARD_WIDTH) / 2
            : 28 +
              (i * (width - CARD_WIDTH - 56)) / Math.max(1, orders.length - 1),
        y: i % 2 ? 116 : 42,
      },
    ]),
  );
  return (
    <div
      ref={host}
      className={`fits-pad live-fits-pad${plan ? " fp-plan" : ""}${completed ? " is-settled" : ""}`}
    >
      <ScrollSurface label="Fits pad">
        <div className="live-canvas" style={{ width, height }}>
          <svg
            className="fp-drawing"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <marker
                id={marker}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M1 1 6 3.5 1 6" fill="none" stroke="currentColor" />
              </marker>
            </defs>
            <path
              className="fp-construction"
              d={`M14 18H${width - 14}V${height - 28}H14ZM14 ${height - 28}L180 18M${width - 180} ${height - 28}L${width - 14} 42`}
            />
            <g className="fp-plan-lines">
              <path
                d={`M42 222V26H182V222ZM50 214V34H174V214ZM260 24V248M268 24V248M320 208H${width - 26}V244H320ZM330 218H${width - 36}V234H330Z`}
              />
              <path d="M76 222a36 36 0 0 0 36-36H76V222M340 208a30 30 0 0 1 30-30V208" />
            </g>
            {fit && (
              <rect
                className="fp-fit-boundary"
                x="14"
                y="28"
                width={width - 28}
                height={height - 68}
                rx="4"
              />
            )}
            {fit?.transfers.map((leg, i) => {
              const a = positions.get(leg.from),
                b = positions.get(leg.to);
              if (!a || !b) return null;
              const forward = a.x < b.x;
              const ax = a.x + (forward ? CARD_WIDTH : 0),
                bx = b.x + (forward ? 0 : CARD_WIDTH);
              const ay = a.y + CARD_HEIGHT / 2,
                by = b.y + CARD_HEIGHT / 2;
              const track = 236 + (i % 16) * 8;
              const selectedLeg = selected === leg.from || selected === leg.to;
              return (
                <g
                  key={`${leg.from}-${leg.to}-${leg.resource}`}
                  className={`live-wire${selectedLeg ? " is-selected" : ""}`}
                >
                  <title>{`${orders.find((o) => o.id === leg.from)?.name} gives ${amount(leg)} to ${orders.find((o) => o.id === leg.to)?.name}`}</title>
                  <path
                    className={selectedLeg ? "is-selected" : ""}
                    d={`M${ax} ${ay}h${forward ? 12 : -12}V${track}H${bx + (forward ? -12 : 12)}V${by}H${bx}`}
                    markerEnd={`url(#${marker})`}
                  />
                  <circle cx={ax} cy={ay} r="2.5" />
                  <circle cx={bx} cy={by} r="2.5" />
                </g>
              );
            })}
          </svg>
          {orders.map((order, i) => (
            <button
              key={order.id}
              className={`fp-node live-node${selected === order.id ? " is-selected" : ""}`}
              style={{
                left: positions.get(order.id)!.x,
                top: positions.get(order.id)!.y,
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
              }}
              onClick={() => onSelect(order.id)}
              aria-pressed={selected === order.id}
              aria-label={`Inspect ${order.name}`}
              title={`${order.name} · Needs ${order.need.map(amount).join(", ")} · Gives ${order.give.map(amount).join(", ")}`}
            >
              <span className="fp-node-surface" aria-hidden="true" />
              <span className="fp-person">
                <span className="fp-initial" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{order.name}</span>
              </span>
              <span className="fp-resource">
                <span className="sr-only">Needs </span>
                <LotAmount lot={order.need[0]} />
              </span>
              <span className="fp-terms">
                <span className="sr-only">Gives </span>
                <LotAmount lot={order.give[0]} />
                {order.give.length > 1 ? ` +${order.give.length - 1}` : ""}
              </span>
            </button>
          ))}
          {!orders.length && (
            <div className="live-canvas-empty">
              <svg
                width="30"
                height="30"
                viewBox="0 0 30 30"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path d="M4 9V4h5m12 0h5v5m0 12v5h-5M9 26H4v-5M15 9v12M9 15h12" />
              </svg>
              <strong>Your trade starts here</strong>
              <span>Add offers below to see how their conditions connect.</span>
            </div>
          )}
          {!!orders.length && (
            <span className="live-canvas-caption">
              {completed
                ? "Exchange complete · recorded transfers"
                : fit
                  ? `${fit.transfers.length} ${agreed ? "agreed transfers" : "proposed transfers"}`
                  : "Waiting for matching offers"}
            </span>
          )}
        </div>
      </ScrollSurface>
      <div className="fp-rail">
        <span>{orders.length} IFs on the pad</span>
        <div role="group" aria-label="Fits pad background">
          <button aria-pressed={!plan} onClick={() => setPlan(false)}>
            Work mat
          </button>
          <button aria-pressed={plan} onClick={() => setPlan(true)}>
            Schematic
          </button>
        </div>
      </div>
    </div>
  );
}
