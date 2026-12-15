export function TestAssetNotice({ symbols, marketReference = true }: { symbols: readonly string[]; marketReference?: boolean }) {
  if (!symbols.includes("CWBTC")) return null;
  return <p className="live-note">Testnet cWBTC has no monetary value or BTC redemption.
    {marketReference && " Market quotes use BTC prices only as a demonstration reference."}</p>;
}
