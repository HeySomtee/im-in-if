import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ScrollSurface } from "../design/ScrollSurface";
import "./fits-pad.css";

type Offer<T extends string> = { id: T; name: string; initials: string; short: string };
const layout = [{ x: 4, y: 30 }, { x: 28, y: 12 }, { x: 52, y: 30 }, { x: 76, y: 12 }, { x: 28, y: 60 }];
const paths = ["M220 114H246Q250 114 250 110V71Q250 67 254 67H280", "M460 67H486Q490 67 490 71V110Q490 114 494 114H520", "M700 114H726Q730 114 730 110V71Q730 67 734 67H760"];

export function FitsPad<T extends string>({ offers, selected, connected, bid, gap, isFit, onSelect }: { offers: Offer<T>[]; selected: T; connected: boolean; bid: number; gap: number; isFit: boolean; onSelect: (id: T) => void }) {
  const [material, setMaterial] = useState<"mat" | "plan">("mat");
  const [motion, setMotion] = useState<"still" | "link" | "fit">("still");
  const [take, setTake] = useState(0);
  const previous = useRef({ connected, bid, isFit });
  useEffect(() => {
    const changed = previous.current.connected !== connected || previous.current.bid !== bid;
    const formedFit = !previous.current.isFit && isFit;
    previous.current = { connected, bid, isFit };
    if (!changed || !connected) { setMotion("still"); return; }
    setTake(n => n + 1);
    setMotion(formedFit ? "fit" : "link");
    const timer = window.setTimeout(() => setMotion("still"), 1250);
    return () => window.clearTimeout(timer);
  }, [connected, bid, isFit]);

  return <div className={`fits-pad fp-${material}${connected ? " is-linked" : ""}${isFit ? " is-complete" : ""}`}>
    <ScrollSurface className="fp-scroll" label="Fits pad">
      <div className="fp-stage" data-motion={motion} key={take} aria-label="Proposed relationships: Sam to Maya, Maya to Ari, Ari to Jules; the repair shop bids for Maya’s dock">
        <svg className="fp-drawing" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="fp-fine" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" className="fp-grid-fine" /></pattern>
            <pattern id="fp-major" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#fp-fine)" /><path d="M100 0H0V100" fill="none" className="fp-grid-major" /></pattern>
          </defs>
          <rect width="1000" height="260" fill="url(#fp-major)" />
          <g className="fp-construction"><path d="M24 24H976V236H24ZM24 236 236 24M764 236 976 24M0 130H1000M500 0V260" /><path d="M12 24H36M24 12V36M964 24H988M976 12V36M12 236H36M24 224V248M964 236H988M976 224V248" /></g>
          <g className="fp-dimension"><path d="M40 19H940M40 14V24M220 14V24M280 14V24M460 14V24M520 14V24M700 14V24M760 14V24M940 14V24" /><path d="M18 31V228M13 31H23M13 103H23M13 156H23M13 228H23" /></g>
          <g className="fp-plan-lines"><path d="M70 200V48H210V200ZM80 190V58H200V190ZM520 182H940V218H520ZM530 192H930V208H530ZM480 26V232M488 26V232" /><path d="M110 200a40 40 0 0 0 40-40H110V200M800 182a32 32 0 0 1 32-32V182" /></g>
          <g className="fp-network">{paths.map((d, i) => <path key={d} d={d} className={selected === offers[i].id || selected === offers[i + 1].id ? "is-selected" : ""} />)}</g>
          <path className="fp-dock-route" d={connected ? "M370 103V156" : "M370 103V120M370 139V156"} />
          <g className="fp-ports">{[[220,114],[280,67],[460,67],[520,114],[700,114],[760,67],[370,103],[370,156]].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.8" />)}</g>
          {isFit && <g className="fp-fit-boundary"><path d="M31 157V76Q31 69 38 69H269V27Q269 22 276 22H947Q953 22 953 28V105H711V157H469V235H271V157Z" /></g>}
        </svg>
        {offers.map((offer,i) => <button key={offer.id} className={`fp-node${selected === offer.id ? " is-selected" : ""}${i === 4 ? " fp-independent" : ""}`} style={{ "--fp-x": `${layout[i].x}%`, "--fp-y": `${layout[i].y}%` } as CSSProperties} onClick={() => onSelect(offer.id)} aria-label={`Inspect ${offer.name}`} aria-pressed={selected === offer.id}>
          <span className="fp-node-surface" aria-hidden="true" />
          <span className="fp-person"><span className="fp-initial">{offer.initials}</span>{offer.name}</span>
          <span className="fp-resource">{offer.short}</span>
          <span className="fp-terms">{i === 0 ? "$450 offer" : i === 1 ? "Trade + $300" : i === 2 ? "Trade + $400" : i === 3 ? "Asking price" : `$${bid} bid · ${connected ? "linked" : "open"}`}</span>
        </button>)}
        <div className="fp-opening">{isFit ? <><span className="fp-joined-mark" aria-hidden="true" /> Fit ready to review</> : <><span className="fp-open-mark" aria-hidden="true" /> {gap > 0 ? `$${gap} opening` : "Terms still unmatched"}</>}</div>
      </div>
    </ScrollSurface>
    <div className="fp-rail"><span>Proposed relationships</span><div role="group" aria-label="Fits pad background"><button aria-pressed={material === "mat"} onClick={() => setMaterial("mat")}>Work mat</button><button aria-pressed={material === "plan"} onClick={() => setMaterial("plan")}>Schematic</button></div></div>
  </div>;
}
