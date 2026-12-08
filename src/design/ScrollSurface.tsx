import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import "./scroll-surface.css";

/** Native scrolling with a proportional, keyboard-operable horizontal navigator. */
export function ScrollSurface({ children, label, className = "" }: { children: ReactNode; label: string; className?: string }) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 0, total: 0 });

  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    let frame = 0;
    let content: Element | null = null;
    const measure = () => {
      frame = 0;
      const next = { left: node.scrollLeft, width: node.clientWidth, total: node.scrollWidth };
      setView(previous => previous.left === next.left && previous.width === next.width && previous.total === next.total ? previous : next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const resize = new ResizeObserver(schedule);
    const observeContent = () => {
      if (content) resize.unobserve(content);
      content = node.firstElementChild;
      if (content) resize.observe(content);
      schedule();
    };
    resize.observe(node);
    observeContent();
    const childrenChanged = new MutationObserver(observeContent);
    childrenChanged.observe(node, { childList: true });
    node.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      childrenChanged.disconnect();
      node.removeEventListener("scroll", schedule);
    };
  }, []);

  const maximum = Math.max(0, view.total - view.width);
  const overflow = maximum > 1;
  const left = Math.max(0, Math.min(maximum, view.left));
  const from = view.total ? Math.round(left / view.total * 100) : 0;
  const to = view.total ? Math.round((left + view.width) / view.total * 100) : 100;
  const position = maximum ? left / maximum * 100 : 0;
  function step(direction: number) {
    const node = viewport.current;
    if (!node) return;
    node.scrollBy({ left: direction * node.clientWidth * .75, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  function Arrow({ right = false }: { right?: boolean }) {
    return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d={right ? "m8 5 5 5-5 5M4 10h9" : "m12 5-5 5 5 5M7 10h9"} /></svg>;
  }

  return <div className="scroll-surface">
    <div ref={viewport} id={id} className={`scroll-surface-viewport ${className}`} data-scroll-enhanced={overflow ? "true" : undefined} tabIndex={0} role="region" aria-label={label}>{children}</div>
    <div className="scroll-rail" hidden={!overflow} style={{ "--scroll-window": `${view.total ? view.width / view.total * 100 : 100}%` } as CSSProperties}>
      <button type="button" className="scroll-rail-step" onClick={() => step(-1)} disabled={left <= 1} aria-label={`Scroll ${label} left`} aria-controls={id}><Arrow /></button>
      <div className="scroll-rail-track">
        <span className="scroll-rail-scale" aria-hidden="true" />
        <input type="range" min="0" max="100" step="1" value={position} aria-label={`${label} horizontal position`} aria-controls={id} aria-valuetext={`${from} to ${to} percent of the board visible`} onChange={event => viewport.current?.scrollTo({ left: maximum * Number(event.target.value) / 100, behavior: "instant" })} />
      </div>
      <button type="button" className="scroll-rail-step" onClick={() => step(1)} disabled={maximum - left <= 1} aria-label={`Scroll ${label} right`} aria-controls={id}><Arrow right /></button>
      <span className="scroll-rail-readout" aria-hidden="true"><span>{from.toString().padStart(2, "0")}</span><i />{to.toString().padStart(2, "0")}%</span>
    </div>
  </div>;
}
