import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
export function assertRestoredStore(base: string) {
  const current=resolve(base,"fiber/store/CURRENT"), info=statSync(current);
  if (!info.isFile() || info.size<1 || info.size>256) throw Error("Missing restored channel-store marker.");
  const manifest=readFileSync(current,"utf8").trim();
  if (!/^MANIFEST-\d+$/.test(manifest)) throw Error("Invalid restored channel-store marker.");
  const target=statSync(resolve(base,"fiber/store",manifest));
  if (!target.isFile() || target.size<1) throw Error("Missing restored channel manifest.");
}
