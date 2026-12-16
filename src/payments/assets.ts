import { createHash } from "node:crypto";
import { CKB_RESOURCE } from "../matching/fee.ts";
export type TypeScript = {
  code_hash: string;
  hash_type: "data" | "type" | "data1" | "data2";
  args: string;
};
export type FiberAsset = {
  symbol: string;
  label: string;
  decimals: number;
  resource: string;
  network: "CKB testnet";
  typeScript: TypeScript | null;
  source: string;
};
export const nativeCkb: FiberAsset = {
  symbol: "CKB",
  label: "CKB",
  decimals: 8,
  resource: CKB_RESOURCE,
  network: "CKB testnet",
  typeScript: null,
  source: "https://www.fiber.world/docs",
};
export function scriptBytes(script: TypeScript): string {
  const kinds = { data: 0, type: 1, data1: 2, data2: 4 };
  if (
    !script ||
    !/^0x[0-9a-f]{64}$/i.test(script.code_hash) ||
    !Object.hasOwn(kinds, script.hash_type) ||
    !/^0x(?:[0-9a-f]{2}){0,256}$/i.test(script.args)
  )
    throw Error("Invalid exact UDT type script.");
  const args = Buffer.from(script.args.slice(2), "hex"),
    bytes = Buffer.alloc(53 + args.length);
  bytes.writeUInt32LE(bytes.length, 0);
  bytes.writeUInt32LE(16, 4);
  bytes.writeUInt32LE(48, 8);
  bytes.writeUInt32LE(49, 12);
  Buffer.from(script.code_hash.slice(2), "hex").copy(bytes, 16);
  bytes[48] = kinds[script.hash_type];
  bytes.writeUInt32LE(args.length, 49);
  args.copy(bytes, 53);
  return "0x" + bytes.toString("hex");
}
export function tokenAsset(raw: unknown): FiberAsset {
  const row = raw as Partial<FiberAsset>;
  if (
    !row ||
    !/^[A-Z][A-Z0-9]{1,11}$/.test(row.symbol ?? "") ||
    row.symbol === "CKB" ||
    !row.label ||
    row.label.length > 80 ||
    !Number.isInteger(row.decimals) ||
    row.decimals! < 0 ||
    row.decimals! > 18 ||
    !row.typeScript ||
    row.network !== "CKB testnet"
  )
    throw Error(
      "Token configuration needs verified symbol, decimals, exact script and testnet network.",
    );
  const source = new URL(row.source ?? "");
  if (source.protocol !== "https:" || source.username || source.password)
    throw Error("Token metadata needs a public HTTPS provenance source.");
  const encoded = scriptBytes(row.typeScript);
  return {
    symbol: row.symbol!,
    label: row.label,
    decimals: row.decimals!,
    network: "CKB testnet",
    typeScript: {
      code_hash: row.typeScript.code_hash.toLowerCase(),
      hash_type: row.typeScript.hash_type,
      args: row.typeScript.args.toLowerCase(),
    },
    source: source.href,
    resource:
      "fiber:" +
      createHash("sha256")
        .update("CKB testnet:" + encoded)
        .digest("hex"),
  };
}
export function assetRegistry(tokens: unknown[] = []): FiberAsset[] {
  if (tokens.length >= 32)
    throw Error("Configure at most 32 assets including native CKB.");
  const all = [nativeCkb, ...tokens.map(tokenAsset)];
  if (
    new Set(all.map((a) => a.symbol)).size !== all.length ||
    new Set(all.map((a) => a.resource)).size !== all.length
  )
    throw Error("Asset symbols and exact scripts must be unique.");
  return all;
}
export function sameAsset(a: FiberAsset, b: FiberAsset) {
  return (
    a.network === b.network &&
    a.resource === b.resource &&
    a.decimals === b.decimals &&
    a.symbol === b.symbol &&
    (a.typeScript ? scriptBytes(a.typeScript) : null) ===
      (b.typeScript ? scriptBytes(b.typeScript) : null)
  );
}
