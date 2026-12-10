import { InputError } from "../matching/model.ts";

export const PRICE_ASSETS = {
  CKB: { gecko: "nervos-network", paprika: "ckb-nervos-network", decimals: 8 },
  USDT: { gecko: "tether", paprika: "usdt-tether", decimals: 6 },
  USDC: { gecko: "usd-coin", paprika: "usdc-usd-coin", decimals: 6 },
  CWBTC: { gecko: "bitcoin", paprika: "btc-bitcoin", decimals: 8 },
} as const;
export type PriceAsset = keyof typeof PRICE_ASSETS;
export type PriceSource = {
  provider: "CoinGecko" | "CoinPaprika";
  usdE12: string;
  updatedAt: string;
};
export type PricePoint = {
  asset: PriceAsset;
  status: "confirmed" | "single-source" | "disputed" | "unavailable";
  reference: PriceSource | null;
  sources: PriceSource[];
  disagreementBps: number | null;
};
export type PriceSnapshot = {
  checkedAt: string;
  expiresAt: string;
  assets: PricePoint[];
  referenceOnly: true;
};
const FRESH_MS = 10 * 60_000,
  CACHE_MS = 60_000,
  MAX_DIFFERENCE_BPS = 200n;
export class PriceUnavailable extends Error {}
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
function source(
  provider: PriceSource["provider"],
  price: unknown,
  updated: unknown,
  now: number,
): PriceSource | null {
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price <= 0 ||
    price > 1_000_000_000 ||
    typeof updated !== "number" ||
    !Number.isFinite(updated) ||
    updated > now + 30_000 ||
    now - updated > FRESH_MS
  )
    return null;
  const scaled = BigInt(price.toFixed(12).replace(".", ""));
  if (scaled < 1n) return null;
  return {
    provider,
    usdE12: String(scaled),
    updatedAt: new Date(updated).toISOString(),
  };
}
export class MarketPrices {
  private key: string;
  private fetcher: typeof fetch;
  private clock: () => number;
  private cache: PriceSnapshot | null = null;
  private inflight: Promise<PriceSnapshot> | null = null;
  constructor(
    options: {
      key?: string;
      fetcher?: typeof fetch;
      clock?: () => number;
    } = {},
  ) {
    this.key = options.key ?? "";
    this.fetcher = options.fetcher ?? fetch;
    this.clock = options.clock ?? Date.now;
  }
  private async json(
    url: string,
    headers: Record<string, string> = {},
  ): Promise<Record<string, unknown> | null> {
    try {
      const response = await this.fetcher(url, {
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const text = await response.text();
      if (text.length > 200_000) return null;
      const value: unknown = JSON.parse(text);
      return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  async read(): Promise<PriceSnapshot> {
    const now = this.clock();
    if (this.cache && now < Date.parse(this.cache.expiresAt)) return this.cache;
    if (this.inflight) return this.inflight;
    this.inflight = this.refresh().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }
  private async refresh(): Promise<PriceSnapshot> {
    const symbols = Object.keys(PRICE_ASSETS) as PriceAsset[];
    const [gecko, ...paprika] = await Promise.all([
      this.json(
        "https://api.coingecko.com/api/v3/simple/price?ids=nervos-network,tether,usd-coin,bitcoin&vs_currencies=usd&include_last_updated_at=true",
        this.key ? { "x-cg-demo-api-key": this.key } : {},
      ),
      ...symbols.map((asset) =>
        this.json(
          "https://api.coinpaprika.com/v1/tickers/" +
            PRICE_ASSETS[asset].paprika,
        ),
      ),
    ]);
    const now = this.clock();
    const assets = symbols.map((asset, index): PricePoint => {
      const ids = PRICE_ASSETS[asset],
        g = object(gecko?.[ids.gecko]),
        p = paprika[index];
      const primary = source(
        "CoinGecko",
        g?.usd,
        typeof g?.last_updated_at === "number"
          ? g.last_updated_at * 1000
          : null,
        now,
      );
      const secondary =
        p?.id === ids.paprika && p?.symbol === (asset === "CWBTC" ? "BTC" : asset)
          ? source(
              "CoinPaprika",
              object(object(p?.quotes).USD).price,
              typeof p?.last_updated === "string"
                ? Date.parse(p.last_updated)
                : NaN,
              now,
            )
          : null;
      const sources = [primary, secondary].filter((p): p is PriceSource => !!p);
      if (!sources.length)
        return {
          asset,
          status: "unavailable",
          reference: null,
          sources,
          disagreementBps: null,
        };
      if (sources.length === 1)
        return {
          asset,
          status: "single-source",
          reference: sources[0],
          sources,
          disagreementBps: null,
        };
      const a = BigInt(primary!.usdE12),
        b = BigInt(secondary!.usdE12),
        difference = a > b ? a - b : b - a;
      const disagreementBps = Number((difference * 10_000n + a - 1n) / a);
      return {
        asset,
        status:
          difference * 10_000n <= a * MAX_DIFFERENCE_BPS
            ? "confirmed"
            : "disputed",
        reference: primary,
        sources,
        disagreementBps,
      };
    });
    // A cache cannot extend the provider's own freshness horizon.
    const deadline = Math.min(
      now + CACHE_MS,
      ...assets.flatMap((a) =>
        a.sources.map((s) => Date.parse(s.updatedAt) + FRESH_MS),
      ),
    );
    this.cache = {
      checkedAt: new Date(now).toISOString(),
      expiresAt: new Date(deadline).toISOString(),
      assets,
      referenceOnly: true,
    };
    return this.cache;
  }
}
export function priceAsset(value: unknown): PriceAsset {
  if (
    typeof value !== "string" ||
    !(value in PRICE_ASSETS) ||
    !Object.hasOwn(PRICE_ASSETS, value)
  )
    throw new InputError("Choose CKB, USDT, USDC or testnet CWBTC.");
  return value as PriceAsset;
}
export function referenceConversion(
  snapshot: PriceSnapshot,
  input: { from: PriceAsset; to: PriceAsset; amount: string; feeBps: number },
  now = Date.now(),
) {
  if (input.from === input.to)
    throw new InputError("Choose two different currencies.");
  if (
    !/^\d{1,16}$/.test(input.amount) ||
    BigInt(input.amount) < 1n ||
    BigInt(input.amount) > 1_000_000_000_000n
  )
    throw new InputError(
      "Use a positive amount within the supported base-unit limit.",
    );
  if (!Number.isInteger(input.feeBps) || input.feeBps < 0 || input.feeBps > 500)
    throw new InputError("The provider fee must be between 0% and 5%.");
  if (Date.parse(snapshot.expiresAt) <= now)
    throw new PriceUnavailable(
      "Prices expired. Refresh before requesting a quote.",
    );
  const from = snapshot.assets.find((a) => a.asset === input.from),
    to = snapshot.assets.find((a) => a.asset === input.to);
  if (
    from?.status !== "confirmed" ||
    to?.status !== "confirmed" ||
    !from.reference ||
    !to.reference
  )
    throw new PriceUnavailable(
      "Two fresh, agreeing sources are needed for a quote. Try again shortly.",
    );
  if (
    [...from.sources, ...to.sources].some(
      (s) => now - Date.parse(s.updatedAt) > FRESH_MS,
    )
  )
    throw new PriceUnavailable(
      "A source price expired. Refresh before requesting a quote.",
    );
  const numerator =
    BigInt(input.amount) *
    BigInt(from.reference.usdE12) *
    10n ** BigInt(PRICE_ASSETS[input.to].decimals);
  const denominator =
    BigInt(to.reference.usdE12) *
    10n ** BigInt(PRICE_ASSETS[input.from].decimals);
  const gross = numerator / denominator,
    fee = (gross * BigInt(input.feeBps)) / 10_000n,
    net = gross - fee;
  if (net < 1n || gross > 1_000_000_000_000n)
    throw new InputError(
      "The converted amount is outside supported precision or size.",
    );
  return {
    from: input.from,
    to: input.to,
    input: input.amount,
    grossOutput: String(gross),
    providerFee: String(gross - net),
    netOutput: String(net),
    feeBps: input.feeBps,
    expiresAt: snapshot.expiresAt,
    prices: [from, to],
    referenceOnly: true as const,
  };
}
