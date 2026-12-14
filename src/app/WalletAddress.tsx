import { useEffect, useRef, useState } from "react";

export const shortWalletAddress = (address: string) =>
  address.slice(0, 8) + "…" + address.slice(-6);
export function CopyWalletAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false),
    [error, setError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <span className="wallet-copy-control">
      <button
        type="button"
        className="wallet-copy"
        aria-label={copied ? "Address copied" : "Copy wallet address"}
        title={copied ? "Address copied" : "Copy wallet address"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(address);
            setCopied(true);
            setError(false);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1800);
          } catch {
            setError(true);
          }
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          {copied ? (
            <path d="m4 10 4 4 8-9" />
          ) : (
            <>
              <rect x="7" y="7" width="9" height="10" rx="2" />
              <path d="M12 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
            </>
          )}
        </svg>
      </button>
      <span className="sr-only" role="status">
        {copied ? "Wallet address copied." : ""}
      </span>
      {error && (
        <span className="wallet-copy-error" role="alert">
          Copy unavailable
        </span>
      )}
    </span>
  );
}
