import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/spectral/latin-400-italic.css";
import "./opening-sequence.css";

/** The same two text pieces compose the resting and cinematic wordmark. */
export function ExchangeIdentity({ className = "" }: { className?: string }) {
  return <span className={`exchange-identity ${className}`} role="img" aria-label="I’m In If">
    <span className="ei-wordblock" aria-hidden="true">I<span className="ei-apostrophe">’</span>m<br /> In</span>{" "}
    <span className="ei-wordtail" aria-hidden="true">If</span>
  </span>;
}
