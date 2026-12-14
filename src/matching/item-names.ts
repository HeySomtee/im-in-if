import { resourceKey } from "./model.ts";

export interface ItemName {
  name: string;
  detail?: string;
}

export interface RoomItemPage {
  items: ItemName[];
  nextOffset: number | null;
}

// These are suggestions for the composer only. Published item identities are
// still compared exactly by the matcher, including an explicitly kept alias.
const starters = [
  { name: "notebook", detail: "Paper stationery", aliases: ["notebooks", "ntbk", "paper notebook", "notepad", "exercise book", "cuaderno", "cahier", "buku tulis"] },
  { name: "laptop", detail: "Portable computer", aliases: ["laptops", "ntbk", "notebook", "notebook computer", "ordenador portátil", "ordinateur portable"] },
  { name: "pen", detail: "Writing instrument", aliases: ["pens", "bolígrafo", "stylo", "pulpen"] },
  { name: "ticket", detail: "Admission", aliases: ["tickets", "entrada", "tiket"] },
  { name: "bicycle", detail: "Pedal cycle", aliases: ["bicycles", "bike", "bikes", "bicicleta", "vélo", "sepeda"] },
];

export const maxItemNames = 6;

export function starterItems(query: string, exactOnly: boolean): ItemName[] {
  const ranked = starters.map(({ name, detail, aliases }, index) => {
    let rank = Infinity;
    if (name === query) rank = 0;
    else if (aliases.includes(query)) rank = 1;
    else if (!exactOnly && name.startsWith(query)) rank = 2;
    else if (!exactOnly && query.length >= 2 && aliases.some(alias => alias.startsWith(query))) rank = 3;
    return { name, detail, rank, index };
  });
  if (exactOnly && ranked.some(item => item.rank === 0)) return ranked.filter(item => item.rank === 0)
    .map(({ name, detail }) => ({ name, detail }));
  return ranked.filter(item => Number.isFinite(item.rank))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ name, detail }) => ({ name, detail }));
}

export function reservedItemName(value: string) {
  const name = resourceKey(value);
  return name.startsWith("fiber:") || /^(ckb|ckb shannon|usd cent|usdc|usdt|cwbtc|test cwbtc|usd coin|tether)$/.test(name);
}
