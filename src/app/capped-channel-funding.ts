import { ccc } from "@ckb-ccc/ccc";
import type { Fiber } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets.ts";
import type { CapacityLimit } from "../payments/capacity-plan.ts";
import { ckbScript } from "./wallet-asset-balance.ts";

// FundingLock from the same v0.11.0-rc1 testnet configuration used by the pinned browser node.
// https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc1/config/testnet/config.yml
export const testnetFundingCode = "0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c";

export type NegotiatedFunding = Awaited<ReturnType<Fiber["openChannelWithExternalFunding"]>>;
type Raw = NegotiatedFunding["unsigned_funding_tx"];
function transaction(raw: Raw) {
  const point = (p: { tx_hash: string; index: string }) => ({ txHash: p.tx_hash, index: p.index });
  return ccc.Transaction.from({
    version: raw.version,
    headerDeps: raw.header_deps,
    witnesses: raw.witnesses,
    outputsData: raw.outputs_data,
    cellDeps: raw.cell_deps.map((d) => ({
      outPoint: point(d.out_point),
      depType: d.dep_type === "dep_group" ? "depGroup" : "code",
    })),
    inputs: raw.inputs.map((i) => ({ previousOutput: point(i.previous_output), since: i.since })),
    outputs: raw.outputs.map((o) => ({
      capacity: o.capacity,
      lock: ckbScript(o.lock),
      type: o.type ? ckbScript(o.type) : undefined,
    })),
  });
}
/** Verify the actual negotiated joint funding transaction before the browser adds any signatures. */
export async function checkNegotiatedFunding(
  raw: Raw,
  client: ccc.Client,
  owner: ccc.Script,
  asset: FiberAsset,
  limit: CapacityLimit,
) {
  const tx = transaction(raw),
    type = asset.typeScript && ckbScript(asset.typeScript);
  if (
    limit.resource !== asset.resource ||
    !tx.inputs.length ||
    raw.outputs.length !== raw.outputs_data.length ||
    tx.inputs.length > 1024 ||
    raw.outputs.length > 1024
  )
    throw Error("The negotiated channel funding is invalid.");
  let totalInput = 0n,
    totalOutput = 0n,
    ownCkb = 0n,
    ownToken = 0n,
    hasOwn = false;
  const points = new Set<string>();
  const inputLocks = new Set<string>();
  function count(output: ccc.CellOutput, data: string, sign: bigint) {
    if (!output.lock.eq(owner)) return;
    ownCkb += sign * output.capacity;
    if (output.type) {
      if (!type || !output.type.eq(type) || !/^0x[0-9a-f]{32}$/i.test(data))
        throw Error("Funding would use an unapproved token or extended cell.");
      ownToken += sign * ccc.numLeFromBytes(data);
    } else if (data !== "0x") throw Error("Funding would consume a wallet data cell.");
  }
  for (const input of tx.inputs) {
    const key = ccc.hexFrom(input.previousOutput.toBytes());
    if (points.has(key)) throw Error("Funding contains a duplicate input.");
    points.add(key);
    const cell = await input.getCell(client);
    inputLocks.add(cell.cellOutput.lock.hash());
    if (cell.cellOutput.lock.eq(owner)) hasOwn = true;
    totalInput += cell.cellOutput.capacity;
    count(cell.cellOutput, cell.outputData, 1n);
  }
  tx.outputs.forEach((output, i) => {
    totalOutput += output.capacity;
    count(output, tx.outputsData[i], -1n);
  });
  const fee = totalInput - totalOutput,
    send = BigInt(limit.send);
  const channelUnits = send + BigInt(limit.receive);
  const channel = tx.outputs[0];
  const data = tx.outputsData[0];
  if (
    !hasOwn ||
    !channel ||
    channel.lock.codeHash !== testnetFundingCode ||
    channel.lock.hashType !== "type" ||
    channel.lock.args === "0x" ||
    tx.outputs.slice(1).some((o) => !inputLocks.has(o.lock.hash())) ||
    (type
      ? !channel.type?.eq(type) || !/^0x[0-9a-f]{32}$/i.test(data) || ccc.numLeFromBytes(data) !== channelUnits
      : !!channel.type || data !== "0x" || channel.capacity < channelUnits) ||
    fee < 0n ||
    fee > BigInt(limit.networkFee) ||
    ownCkb < 0n ||
    ownCkb > BigInt(limit.reserve) + (type ? 0n : send) + fee ||
    ownToken !== (type ? send : 0n)
  )
    throw Error(
      "The negotiated transaction exceeds the approved funds, reserve or network fee. Nothing was signed.",
    );
  return tx;
}
export async function signNegotiatedFunding(
  raw: Raw,
  signer: ccc.SignerCkbPrivateKey,
  owner: ccc.Script,
  asset: FiberAsset,
  limit: CapacityLimit,
): Promise<Raw> {
  const tx = await checkNegotiatedFunding(raw, signer.client, owner, asset, limit);
  const prepared = tx.clone();
  await prepared.prepareSighashAllWitness(owner, 65, signer.client);
  const group = await prepared.getSignHashInfo(owner, signer.client);
  if (!group) throw Error("The approved wallet input is missing.");
  const signed = await signer.signOnlyTransaction(prepared);
  if (tx.hash() !== signed.hash() || !signed.getWitnessArgs(group.position)?.lock ||
      signed.witnesses.some((witness, index) => index !== group.position && witness !== (raw.witnesses[index] ?? "0x")))
    throw Error("The wallet changed the funding transaction. Nothing was submitted.");
  return { ...raw, witnesses: signed.witnesses };
}
