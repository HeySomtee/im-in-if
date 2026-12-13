import { ccc } from "@ckb-ccc/ccc";
import {
  cwbtcCellDep,
  cwbtcTypeScript,
} from "../../scripts/personal-peer-config.ts";
import type { FiberAsset } from "../payments/assets.ts";
export type Plan = {
  signer: ccc.Signer;
  tx: ccc.Transaction;
  source: string;
  dest: string;
  amount: bigint;
  asset: FiberAsset;
  fee: bigint;
  carrier: bigint;
};
export function supported(a: FiberAsset) {
  return (
    a.network === "CKB testnet" &&
    a.decimals === 8 &&
    (!a.typeScript
      ? a.symbol === "CKB"
      : a.symbol === "CWBTC" &&
        a.typeScript.args === cwbtcTypeScript.args &&
        a.typeScript.code_hash === cwbtcTypeScript.code_hash &&
        a.typeScript.hash_type === cwbtcTypeScript.hash_type)
  );
}
function makeAmount(value: string, decimals: number) {
  if (!/^[0-9]{1,12}(?:\.[0-9]{1,18})?$/.test(value))
    throw Error("Enter a positive amount.");
  const [whole, part = ""] = value.split(".");
  if (part.length > decimals)
    throw Error("Enter at most " + decimals + " decimal places.");
  const n = BigInt(whole + part.padEnd(decimals, "0"));
  if (n <= 0n || n > BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Enter an amount within the testnet limit.");
  return n;
}
export async function prepare(
  signer: ccc.Signer,
  destination: string,
  asset: FiberAsset,
  quantity: string,
  all: boolean,
): Promise<Plan> {
  if (!supported(asset))
    throw Error("The wallet cannot verify this asset’s testnet identity.");
  if (!/^ckt1[a-z0-9]+$/.test(destination))
    throw Error("Enter the receiving CKB testnet address.");
  const source = await signer.getRecommendedAddress();
  if (!source.startsWith("ckt1") || source === destination)
    throw Error("Choose a different testnet receiving address.");
  const lock = (await ccc.Address.fromString(destination, signer.client))
    .script;
  const tx = ccc.Transaction.default(),
    amount = all ? 0n : makeAmount(quantity, asset.decimals);
  if (asset.typeScript) {
    const type = ccc.Script.from({
      codeHash: asset.typeScript.code_hash,
      hashType: asset.typeScript.hash_type,
      args: asset.typeScript.args,
    });
    tx.addOutput({ lock, type }, ccc.numLeToBytes(amount, 16));
    tx.addCellDeps({
      outPoint: {
        txHash: cwbtcCellDep.out_point.tx_hash,
        index: cwbtcCellDep.out_point.index,
      },
      depType: "code",
    });
    await tx.completeInputsByUdt(signer, type);
    const change = (await tx.getInputsUdtBalance(signer.client, type)) - amount;
    if (change < 0n) throw Error("The wallet has too little of this token.");
    if (change > 0n)
      tx.addOutput(
        { lock: (await signer.getRecommendedAddressObj()).script, type },
        ccc.numLeToBytes(change, 16),
      );
  } else if (all) {
    tx.addOutput({ lock });
    await tx.completeInputsAll(signer);
    await tx.completeFeeChangeToOutput(signer, 0, undefined, undefined, {
      shouldAddInputs: false,
    });
  } else {
    const output = ccc.CellOutput.from({ capacity: amount, lock });
    if (amount < BigInt(output.occupiedSize) * 100000000n)
      throw Error(
        "This receiving address needs at least " +
          output.occupiedSize +
          " CKB for its cell.",
      );
    tx.addOutput(output);
  }
  if (!all) {
    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer);
  }
  const outputs = tx.outputs
    .map((v, i) => ccc.hexFrom(v.toBytes()) + ":" + tx.outputsData[i])
    .join(",");
  const prepared = await signer.prepareTransaction(tx.clone()),
    fee = await prepared.getFee(signer.client);
  if (
    outputs !==
    prepared.outputs
      .map((v, i) => ccc.hexFrom(v.toBytes()) + ":" + prepared.outputsData[i])
      .join(",")
  )
    throw Error(
      "The wallet changed the transfer outputs. Review a new transfer.",
    );
  if (fee < 0n || fee > 100000000n)
    throw Error("The network fee exceeds the 1 test CKB transaction limit.");
  return {
    signer,
    source,
    dest: destination,
    asset,
    tx: prepared,
    fee,
    amount: all ? prepared.outputs[0].capacity : amount,
    carrier: asset.typeScript ? prepared.outputs[0].capacity : 0n,
  };
}
