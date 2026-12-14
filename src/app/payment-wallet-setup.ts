import {
  provisionWallet,
  walletMode,
  walletRecord,
  saveWalletRecord,
  onchainKey,
} from "./wallet-vault";
export async function preparePaymentWallet(actor: string) {
  await provisionWallet(actor);
  // Old password-protected wallets keep their original identity and unlock flow.
  if (
    (await walletMode(actor)) !== "device" ||
    (await walletRecord("address/" + actor))
  )
    return;
  const { ccc } = await import("@ckb-ccc/ccc");
  const raw = await onchainKey(actor, "");
  try {
    const client = new ccc.ClientPublicTestnet({
      url: "https://testnet.ckbapp.dev/",
    });
    const signer = new ccc.SignerCkbPrivateKey(client, raw);
    await saveWalletRecord(
      "address/" + actor,
      await signer.getRecommendedAddress(),
    );
  } finally {
    raw.fill(0);
  }
}
