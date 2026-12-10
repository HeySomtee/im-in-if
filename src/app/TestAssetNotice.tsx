export function TestAssetNotice({symbols}:{symbols: readonly string[]}) {
  return symbols.includes("CWBTC") ? <p className="live-note">Testnet cWBTC has no monetary value or BTC redemption. This quote uses BTC market prices only as a demonstration reference.</p> : null;
}
