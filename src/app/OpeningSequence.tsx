import { useEffect, useRef } from "react";
import { ExchangeIdentity } from "./ExchangeIdentity";
import "./opening-sequence.css";

const SEEN_KEY = "im-in-if.cinematic-opening.v1";
const OPENING = { fragment: 900, catchDelay: 760, catch: 500, pause: 320, flight: 1000, curtain: 850, reduced: 320 };

/** A local, skippable preview entrance; no application state changes. */
export function OpeningSequence({ replayToken, targetSelector }: { replayToken: number; targetSelector: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const dialog = dialogRef.current;
    const flight = flightRef.current;
    if (!dialog || !flight) return;
    if (replayToken === 0) {
      try { if (sessionStorage.getItem(SEEN_KEY) === "seen") return; } catch { /* Private browsing still gets an entrance. */ }
    }
    const target = document.querySelector<HTMLElement>(targetSelector);
    const priorFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const targetVisibility = target?.style.visibility ?? "";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations: Animation[] = [];
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let disposed = false;
    let finished = false;
    const cancelMotion = () => { animations.forEach((animation) => animation.cancel()); timers.forEach(clearTimeout); timers.clear(); };
    const restore = () => {
      if (target) target.style.visibility = targetVisibility;
      if (dialog.open) dialog.close();
      if (priorFocus?.isConnected && priorFocus !== document.body) priorFocus.focus({ preventScroll: true });
    };
    const finish = () => {
      if (finished || disposed) return;
      finished = true;
      try { sessionStorage.setItem(SEEN_KEY, "seen"); } catch { /* Storage is optional. */ }
      cancelMotion();
      restore();
    };
    finishRef.current = finish;
    const pause = (duration: number) => new Promise<void>((resolve) => {
      const timer = setTimeout(() => { timers.delete(timer); resolve(); }, duration);
      timers.add(timer);
    });
    const animate = (element: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (!element) return Promise.resolve();
      const animation = element.animate(frames, { fill: "both", easing: "cubic-bezier(.16,1,.3,1)", ...options });
      animations.push(animation);
      return animation.finished.then(() => {}, () => {});
    };
    const onVisibility = () => { if (document.hidden) finish(); };
    const onResize = () => finish();
    const onMotionChange = () => finish();
    const run = async () => {
      flight.removeAttribute("style");
      dialog.dataset.motion = reduce.matches ? "reduced" : "full";
      dialog.dataset.phase = "assembling";
      try { dialog.showModal(); } catch { finish(); return; }
      if (target) target.style.visibility = "hidden";
      dialog.querySelector<HTMLButtonElement>(".oi-skip")?.focus({ preventScroll: true });
      if (reduce.matches) { await pause(OPENING.reduced); finish(); return; }
      const pieces = [
        animate(dialog.querySelector(".ei-piece-i"), [{ transform: "translateX(-32px)", opacity: .12 }, { transform: "translateX(0)", opacity: 1 }], { duration: OPENING.fragment }),
        animate(dialog.querySelector(".ei-piece-f"), [{ transform: "translateX(32px)", opacity: .12 }, { transform: "translateX(0)", opacity: 1 }], { duration: OPENING.fragment, delay: 80 }),
        ...Array.from(dialog.querySelectorAll(".ei-word")).map((word, index) => animate(word, [{ transform: "translateY(7px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 500, delay: 440 + index * 80 })),
        animate(dialog.querySelector(".ei-seam"), [{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: .55 }], { duration: OPENING.catch, delay: OPENING.catchDelay }),
        animate(dialog.querySelector(".oi-catch"), [{ transform: "translateX(-52px)", opacity: 0 }, { opacity: .9, offset: .35 }, { transform: "translateX(52px)", opacity: 0 }], { duration: OPENING.catch, delay: OPENING.catchDelay }),
      ];
      await Promise.all(pieces);
      if (finished || disposed) return;
      dialog.dataset.phase = "held";
      await pause(OPENING.pause);
      if (finished || disposed) return;
      dialog.dataset.phase = "settling";
      const start = flight.getBoundingClientRect();
      const destination = target?.getBoundingClientRect();
      flight.style.left = `${start.left}px`;
      flight.style.top = `${start.top}px`;
      flight.style.transform = "none";
      flight.style.transformOrigin = "0 0";
      const endTransform = destination && destination.width > 0
        ? `translate(${destination.left - start.left}px, ${destination.top - start.top}px) scale(${destination.width / start.width}, ${destination.height / start.height})`
        : "translateY(-16px) scale(.85)";
      await Promise.all([
        animate(flight, [{ transform: "none", opacity: 1 }, { transform: endTransform, opacity: destination ? 1 : 0 }], { duration: OPENING.flight }),
        animate(dialog.querySelector(".oi-curtain-left"), [{ transform: "translateX(0)" }, { transform: "translateX(-102%)" }], { duration: OPENING.curtain }),
        animate(dialog.querySelector(".oi-curtain-right"), [{ transform: "translateX(0)" }, { transform: "translateX(102%)" }], { duration: OPENING.curtain }),
        animate(dialog.querySelector(".oi-caption"), [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }),
        animate(dialog.querySelector(".oi-skip"), [{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 600 }),
      ]);
      finish();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    reduce.addEventListener("change", onMotionChange);
    // A failed animation must never strand the user behind the opening.
    void run().catch(finish);
    return () => {
      disposed = true;
      cancelMotion();
      restore();
      finishRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      reduce.removeEventListener("change", onMotionChange);
    };
  }, [replayToken, targetSelector]);

  return <dialog ref={dialogRef} className="opening-sequence" aria-label="I’m In If opening" onCancel={(event) => { event.preventDefault(); finishRef.current(); }}>
    <div className="oi-curtain oi-curtain-left" aria-hidden="true" />
    <div className="oi-curtain oi-curtain-right" aria-hidden="true" />
    <div ref={flightRef} className="oi-flight"><ExchangeIdentity /><span className="oi-catch" aria-hidden="true" /></div>
    <p className="oi-caption">Independent offers. A shared way forward.</p>
    <button className="oi-skip" type="button" onClick={() => finishRef.current()}>Skip opening <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M3 10h12m-4-4 4 4-4 4M17 4v12" /></svg></button>
  </dialog>;
}
