import { useEffect, useRef } from "react";
import { ExchangeIdentity } from "./ExchangeIdentity";
import "./opening-sequence.css";

const SEEN_KEY = "im-in-if.cinematic-opening.v1";
const MOTION = { opening: 1840, fit: 890, openingContact: .38, fitContact: .42, lightInterval: 1050 };
type Cue = "opening" | "fit";
type Props = { replayToken: number; targetSelector: string; fitValid: boolean; fitKnown?: boolean; proposalKey: string };

function Flare() {
  return <div className="oi-light" aria-hidden="true"><i className="oi-streak" /><i className="oi-ghost" /></div>;
}

/** Opening is skippable; a verified Fit gets a smaller, nonblocking corner cue. */
export function OpeningSequence({ replayToken, targetSelector, fitValid, fitKnown = true, proposalKey }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<(kind: Cue) => void>(() => {});
  const finishRef = useRef<(only?: Cue) => void>(() => {});
  const previousFit = useRef({ fitValid, proposalKey, known: fitKnown });
  const lastContact = useRef(-Infinity);

  useEffect(() => {
    const dialog = dialogRef.current;
    const fitStage = fitRef.current;
    if (!dialog || !fitStage) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let tracks: Animation[] = [];
    let current: Cue | null = null;
    let generation = 0;
    let restoreTarget = () => {};
    let priorFocus: HTMLElement | null = null;

    const finish = (only?: Cue) => {
      if (only && current !== only) return;
      ++generation;
      const wasOpening = current === "opening";
      current = null;
      tracks.forEach(track => track.cancel());
      tracks = [];
      restoreTarget();
      restoreTarget = () => {};
      fitStage.hidden = true;
      delete fitStage.dataset.cinema;
      if (dialog.open) dialog.close();
      delete dialog.dataset.cinema;
      if (wasOpening && priorFocus?.isConnected && priorFocus !== document.body) priorFocus.focus({ preventScroll: true });
      priorFocus = null;
    };

    const play = async (kind: Cue) => {
      if (reduce.matches) {
        if (kind === "opening") {
          try { sessionStorage.setItem(SEEN_KEY, "seen"); } catch { /* Storage is optional. */ }
        }
        return;
      }
      if (document.hidden) return;
      // Repeated replay requests do not restart a flash already in progress.
      if (current === kind) return;
      finish();
      current = kind;
      const token = ++generation;
      // Measure the real letterforms, including on a cold font load.
      await document.fonts.ready;
      if (generation !== token || reduce.matches || document.hidden) return;
      const target = document.querySelector<HTMLElement>(targetSelector);
      let destination = target?.getBoundingClientRect();
      if (!target || !destination || !destination.width || !destination.height) { finish(); return; }
      const opening = kind === "opening";
      const revealHeader = opening && (destination.top < 0 || destination.bottom > window.innerHeight);
      if (revealHeader) {
        (target.closest("header") ?? target).scrollIntoView({ block: "start", behavior: "instant" });
        destination = target.getBoundingClientRect();
      }
      const stage = opening ? dialog : fitStage;
      const flight = stage.querySelector<HTMLElement>(".oi-flight")!;
      const wordmark = flight.querySelector<HTMLElement>(".exchange-identity")!;
      const duration = opening ? MOTION.opening : MOTION.fit;
      const contact = opening ? MOTION.openingContact : MOTION.fitContact;
      const contactAt = performance.now() + duration * contact;
      const showLight = contactAt - lastContact.current >= MOTION.lightInterval;
      if (showLight) lastContact.current = contactAt;

      if (opening) {
        // After a footer replay, restore visible focus beside the landed identity.
        priorFocus = revealHeader ? target.closest<HTMLElement>("button,a") : document.activeElement instanceof HTMLElement ? document.activeElement : null;
        try { dialog.showModal(); } catch { finish(); return; }
        try { sessionStorage.setItem(SEEN_KEY, "seen"); } catch { /* Storage is optional. */ }
        dialog.querySelector<HTMLButtonElement>(".oi-skip")?.focus({ preventScroll: true });
      } else fitStage.hidden = false;
      stage.dataset.cinema = kind;
      stage.dataset.light = showLight ? "on" : "off";
      stage.dataset.anchor = !opening && (destination.top < 0 || destination.bottom > window.innerHeight) ? "detached" : "header";
      const visibility = target.style.visibility;
      target.style.visibility = "hidden";
      restoreTarget = () => { target.style.visibility = visibility; };

      const rect = stage.getBoundingClientRect();
      const targetX = destination.left - rect.left + destination.width / 2;
      const targetY = destination.top - rect.top + destination.height / 2;
      // A Fit never moves the user's scroll. Keep its short corner cue in view.
      const cx = opening ? targetX : Math.max(destination.width / 2 + 8, Math.min(rect.width - destination.width / 2 - 8, targetX));
      const cy = opening ? targetY : Math.max(destination.height / 2 + 8, Math.min(rect.height - destination.height / 2 - 8, targetY));
      const x = opening ? rect.width * .5 : cx;
      const y = opening ? rect.height * .46 : cy;
      stage.style.setProperty("--source-x", `${x}px`);
      stage.style.setProperty("--source-y", `${y}px`);
      const small = destination.height / wordmark.offsetHeight;
      const large = opening ? Math.min(1.45, rect.width / (wordmark.offsetWidth * 1.7)) : small;
      const pose = (px: number, py: number, scale: number) => `translate(${px - wordmark.offsetWidth * scale / 2}px,${py - wordmark.offsetHeight * scale / 2}px) scale(${scale})`;
      const animate = (node: Element | null, frames: Keyframe[]) => {
        if (!node) return null;
        const track = node.animate(frames, { duration, fill: "both" });
        tracks.push(track);
        return track;
      };
      const main = animate(flight, [
        { transform: pose(x, y, large), offset: 0 },
        { transform: pose(x, y, large), offset: opening ? .60 : .59, easing: "cubic-bezier(.60,.02,.20,1)" },
        { transform: pose(cx, cy, small), offset: .94 },
        { transform: pose(cx, cy, small), offset: 1 },
      ]);
      Array.from(wordmark.children).forEach((slice, index) => {
        const sign = index === 0 ? -1 : 1;
        const split = opening ? 32 : 17;
        const shift = (dx: number, dy: number) => `translate(${sign * dx}px,${sign * dy}px)`;
        animate(slice, [
          { transform: shift(split, -split * .46), opacity: opening ? 0 : 1, offset: 0, easing: "ease-out" },
          { transform: shift(split * .81, -split * .37), opacity: 1, offset: .17, easing: "cubic-bezier(.7,.05,.48,1)" },
          { transform: "translate(0,0)", opacity: 1, offset: contact },
          { transform: "translate(0,0)", opacity: 1, offset: 1 },
        ]);
      });
      if (showLight) {
        animate(stage.querySelector(".oi-light"), [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: contact - .10, easing: "ease-in" },
          { opacity: opening ? .94 : .64, offset: contact },
          { opacity: opening ? .30 : .14, offset: contact + .09, easing: "ease-out" },
          { opacity: 0, offset: .85 }, { opacity: 0, offset: 1 },
        ]);
        animate(stage.querySelector(".oi-streak"), [
          { transform: "translate(-50%,-50%) scaleX(.08)", offset: 0 },
          { transform: "translate(-50%,-50%) scaleX(.12)", offset: contact - .08, easing: "ease-out" },
          { transform: "translate(-50%,-50%) scaleX(1)", offset: contact + .045 },
          { transform: "translate(-50%,-50%) scaleX(1.12)", offset: 1 },
        ]);
      }
      if (opening) {
        for (const side of ["left", "right"]) animate(stage.querySelector(`.oi-curtain-${side}`), [
          { transform: "translateX(0)", offset: 0 },
          { transform: "translateX(0)", offset: .59, easing: "cubic-bezier(.16,1,.3,1)" },
          { transform: `translateX(${side === "left" ? -102 : 102}%)`, offset: 1 },
        ]);
        animate(stage.querySelector(".oi-caption"), [{ opacity: 0, offset: 0 }, { opacity: 1, offset: .24 }, { opacity: 1, offset: .60 }, { opacity: 0, offset: .76 }, { opacity: 0, offset: 1 }]);
        animate(stage.querySelector(".oi-skip"), [{ opacity: 1, offset: 0 }, { opacity: 1, offset: .80 }, { opacity: 0, offset: 1 }]);
      }
      if (main) main.onfinish = () => { if (generation === token) finish(); };
    };
    playRef.current = kind => { void play(kind).catch(() => finish()); };
    finishRef.current = finish;
    const onVisibility = () => { if (document.hidden) finish(); };
    const onResize = () => finish();
    const onMotionChange = () => finish();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    reduce.addEventListener("change", onMotionChange);
    return () => {
      finish();
      playRef.current = () => {};
      finishRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      reduce.removeEventListener("change", onMotionChange);
    };
  }, [targetSelector]);

  useEffect(() => {
    if (replayToken === 0) {
      try { if (sessionStorage.getItem(SEEN_KEY) === "seen") return; } catch { /* Storage is optional. */ }
    }
    playRef.current("opening");
  }, [replayToken, targetSelector]);

  useEffect(() => {
    if (!fitKnown) return;
    const previous = previousFit.current;
    previousFit.current = { fitValid, proposalKey, known: true };
    if (!previous.known) return;
    if (!fitValid || proposalKey !== previous.proposalKey) finishRef.current("fit");
    else if (!previous.fitValid) playRef.current("fit");
  }, [fitValid, fitKnown, proposalKey]);

  return <>
    <dialog ref={dialogRef} className="opening-sequence" aria-label="I’m In If opening" onCancel={event => { event.preventDefault(); finishRef.current("opening"); }}>
      <div className="oi-curtain oi-curtain-left" aria-hidden="true" />
      <div className="oi-curtain oi-curtain-right" aria-hidden="true" />
      <Flare />
      <div className="oi-flight" aria-hidden="true"><ExchangeIdentity /></div>
      <p className="oi-caption">Independent offers. A shared way forward.</p>
      <button className="oi-skip" type="button" onClick={() => finishRef.current("opening")}>Skip opening <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M3 10h12m-4-4 4 4-4 4M17 4v12" /></svg></button>
    </dialog>
    <div ref={fitRef} className="fit-flare" hidden aria-hidden="true"><Flare /><div className="oi-flight"><ExchangeIdentity /></div></div>
  </>;
}
