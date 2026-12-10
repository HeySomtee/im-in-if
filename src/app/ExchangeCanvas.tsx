import { useId, useState } from 'react';
import type { Fit, Order } from '../matching/model';
import { ScrollSurface } from '../design/ScrollSurface';
import { amount } from '../design/system';

/** Positions are presentation only. Every line below comes from a verified transfer. */
export function ExchangeCanvas({ orders, fit, selected, onSelect, agreed = false }: { agreed?: boolean; orders: Order[]; fit: Fit | null; selected: string; onSelect: (id: string) => void }) {
  const [plan, setPlan] = useState(false);
  const marker = useId().replace(/:/g, '');
  const width = Math.max(660, orders.length * 190 + 40);
  const positions = new Map(orders.map((o, i) => [o.id, { x: 24 + i * 190, y: i % 2 ? 104 : 44 }]));
  return <div className={`fits-pad${plan ? ' fp-plan' : ''}`}>
    <ScrollSurface label="Fits pad">
      <div className="live-canvas" style={{ width }}>
        <svg className="fp-drawing" viewBox={`0 0 ${width} 280`} aria-hidden="true">
          <defs><marker id={marker} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 5 2.5 0 5" fill="none" stroke="currentColor" /></marker></defs>
          <path className="fp-construction" d={`M14 18H${width - 14}V262H14ZM14 238L180 18M${width - 180} 262L${width - 14} 42`} />
          <g className="fp-plan-lines"><path d={`M42 222V26H182V222ZM50 214V34H174V214ZM260 24V248M268 24V248M320 208H${width - 26}V244H320ZM330 218H${width - 36}V234H330Z`} /><path d="M76 222a36 36 0 0 0 36-36H76V222M340 208a30 30 0 0 1 30-30V208" /></g>
          {fit && <rect className="fp-fit-boundary" x="14" y="28" width={width - 28} height="224" rx="4" />}
          {fit?.transfers.map((leg, i) => {
            const a = positions.get(leg.from), b = positions.get(leg.to);
            if (!a || !b) return null;
            const forward = a.x < b.x;
            const ax = a.x + (forward ? 150 : 0), bx = b.x + (forward ? 0 : 150);
            const ay = a.y + 50, by = b.y + 50;
            const track = 204 + (i % 5) * 8;
            return <g key={`${leg.from}-${leg.to}-${leg.resource}`} className="live-wire"><path className={selected === leg.from || selected === leg.to ? 'is-selected' : ''} d={`M${ax} ${ay}h${forward ? 12 : -12}V${track}H${bx + (forward ? -12 : 12)}V${by}H${bx}`} markerEnd={`url(#${marker})`} /><circle cx={ax} cy={ay} r="2" /><circle cx={bx} cy={by} r="2" /></g>;
          })}
        </svg>
        {orders.map((order, i) => <button key={order.id} className={`fp-node live-node${selected === order.id ? ' is-selected' : ''}`} style={{ left: positions.get(order.id)!.x, top: positions.get(order.id)!.y }} onClick={() => onSelect(order.id)} aria-pressed={selected === order.id}>
          <span className="sr-only">Inspect </span><span className="fp-node-surface" /><span className="fp-person"><span className="fp-initial" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><span>{order.name}</span></span>
          <span className="fp-resource">{amount(order.need[0])}</span><span className="fp-terms">{amount(order.give[0])}{order.give.length > 1 ? ` + ${order.give.length - 1} more` : ''}</span>
        </button>)}
        {!orders.length && <p className="live-canvas-empty">Connect an IF below to begin a proposal.</p>}
        <span className="live-canvas-caption">{fit ? `${fit.transfers.length} ${agreed ? 'agreed transfers · payment status below' : 'verified transfer legs · proposal only'}` : 'Open conditions · no verified transfer path yet'}</span>
      </div>
    </ScrollSurface>
    <div className="fp-rail"><span>{orders.length} IFs on the pad</span><div><button aria-pressed={!plan} onClick={() => setPlan(false)}>Work mat</button><button aria-pressed={plan} onClick={() => setPlan(true)}>Schematic</button></div></div>
  </div>;
}
