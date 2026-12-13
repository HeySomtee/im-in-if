import { isMap, isSeq, parseDocument } from "yaml";
import type { Document } from "yaml";
import type { FiberAsset } from "../src/payments/assets.ts";

// Testnet cWBTC faucet contract, as used in the December 10 verified channel.
export const cwbtcTypeScript = {
  code_hash:
    "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb",
  hash_type: "type",
  args: "0x9a1086531ed6dc69e0bd44cef5278e03faf3015b31aff60b08fb87663ce8507100000000",
} as const;
export const cwbtcCellDep = {
  out_point: {
    tx_hash:
      "0xbf6fb538763efec2a70a6a3dcb7242787087e1030c4e7d86585bc63a9d337f5f",
    index: "0x0",
  },
  dep_type: "code",
} as const;

export function configurePeerFunding(
  doc: Document,
  assets: readonly FiberAsset[] = [],
) {
  if (doc.errors.length || !isMap(doc.get("fiber"))) {
    throw Error("Could not read the original Fiber configuration.");
  }
  // The failsafe serializer expects text scalars. Fiber reads the emitted plain 0 as u64.
  doc.setIn(["fiber", "auto_accept_channel_ckb_funding_amount"], "0");
  doc.setIn(["fiber", "sync_network_graph"], "true");
  const path = ["ckb", "udt_whitelist"];
  const installCwbtc = assets.some(
    ({ typeScript }) =>
      typeScript?.code_hash === cwbtcTypeScript.code_hash &&
      typeScript.hash_type === cwbtcTypeScript.hash_type &&
      typeScript.args === cwbtcTypeScript.args,
  );
  if (doc.getIn(path) == null) {
    if (!installCwbtc) return;
    doc.setIn(path, []);
  }
  const list = doc.getIn(path);
  if (!isSeq(list))
    throw Error("Could not verify the complete token channel policy.");
  for (let i = list.items.length - 1; i >= 0; i--) {
    const row = list.items[i];
    if (!isMap(row)) throw Error("Could not verify the token channel policy.");
    row.delete("auto_accept_amount");
    if (
      installCwbtc &&
      (String(row.get("name")).toLowerCase() === "cwbtc" ||
        (row.getIn(["script", "code_hash"]) === cwbtcTypeScript.code_hash &&
          [cwbtcTypeScript.args, "^" + cwbtcTypeScript.args + "$"].includes(
            String(row.getIn(["script", "args"])),
          )))
    ) {
      list.delete(i);
    }
  }
  if (installCwbtc) {
    doc.addIn(
      path,
      doc.createNode({
        name: "cWBTC",
        script: { ...cwbtcTypeScript, args: "^" + cwbtcTypeScript.args + "$" },
        cell_deps: [{ cell_dep: cwbtcCellDep }],
      }),
    );
  }
}

/** Preserve unquoted full-width hex scripts until Fiber parses the generated YAML. */
export function peerConfig(source: string, assets: readonly FiberAsset[] = []) {
  const doc = parseDocument(source, { schema: "failsafe" });
  configurePeerFunding(doc, assets);
  return doc.toString({ lineWidth: 0 });
}
