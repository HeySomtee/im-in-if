import { resourceKey } from "./model.ts";

export interface ItemName {
  name: string;
  detail?: string;
}

export interface RoomItemPage {
  items: ItemName[];
  nextOffset: number | null;
}

export type RoomCorrection = { side: "give" | "need"; index: number; original: string; suggested: string };

export function roomSpellingInTitle(title: string, original: string, suggested: string) {
  if (!original || !suggested) return title;
  const pos = title.toLowerCase().indexOf(original.toLowerCase());
  const end = pos + original.length;
  if (pos < 0 || /[\p{L}\p{N}]/u.test(title[pos-1] ?? "") || /[\p{L}\p{N}]/u.test(title[end] ?? "")) return title;
  const spelling = /^\p{Lu}/u.test(title.slice(pos)) ? suggested.charAt(0).toUpperCase()+suggested.slice(1) : suggested;
  return title.slice(0,pos) + spelling + title.slice(end);
}

// One changed word, one edit. Digits and model identifiers are exact terms.
export function closeRoomSpelling(typed: string, candidate: string) {
  const left = resourceKey(typed).split(" "), right = resourceKey(candidate).split(" ");
  if (left.length !== right.length) return false;
  const changed = left.map((word, i) => word === right[i] ? -1 : i).filter(i => i >= 0);
  if (changed.length !== 1) return false;
  const index = changed[0], a = [...left[index]], b = [...right[index]];
  if (!/^\p{L}+$/u.test(left[index]) || !/^\p{L}+$/u.test(right[index]) ||
      Math.min(a.length, b.length) < (left.length === 1 ? 6 : 4) || Math.abs(a.length-b.length) > 1) return false;
  let at = 0;
  while (at < Math.min(a.length,b.length) && a[at] === b[at]) at++;
  if (a.length !== b.length) {
    const longer = a.length > b.length ? a : b, shorter = longer === a ? b : a;
    return longer.slice(at + 1).join("") === shorter.slice(at).join("");
  }
  if (a.slice(at + 1).join("") === b.slice(at + 1).join("")) return true;
  return a[at] === b[at+1] && a[at+1] === b[at] && a.slice(at+2).join("") === b.slice(at+2).join("");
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
