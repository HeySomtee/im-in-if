import "./opening-sequence.css";

/** Original cut-letter IF monogram, drawn for this project. */
export function ExchangeIdentity({ className = "" }: { className?: string }) {
  return <span className={`exchange-identity ${className}`} role="img" aria-label="I’m In If">
    <svg className="ei-symbol" viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <path className="ei-piece ei-piece-i" d="M3 4H12L9 8V26L12 30H3L6 26V8L3 4Z" fill="currentColor" />
      <path className="ei-piece ei-piece-f" d="M17 4H33L29 8H21V14H29L25 18H21V30H17V4Z" fill="currentColor" />
      <path className="ei-seam" d="M13.5 11V23" stroke="currentColor" strokeWidth="1" />
    </svg>
    <span className="ei-wordmark" aria-hidden="true"><span className="ei-word">I’m</span><span className="ei-word ei-word-middle">in</span><span className="ei-word">if</span></span>
  </span>;
}
