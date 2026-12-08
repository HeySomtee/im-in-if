import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { ccc } from "@ckb-ccc/shell";
import { Store, Conflict, Denied } from "../src/server/store.ts";
import { WalletProofs } from "../src/payments/wallet-proofs.ts";
test("wallet ownership proof verifies a real CKB signature and rejects cross-browser replay, tampering and reuse", async (t) => {
  const store = new Store(":memory:", false),
    service = new WalletProofs(store),
    owner = ccc.ClientPublicTestnet.open({
      urls: ["https://testnet.ckbapp.dev/"],
    });
  t.after(async () => {
    store.db.close();
    await owner.dispose();
  });
  const signer = new ccc.SignerCkbPrivateKey(
    owner.value,
    "0x" + randomBytes(32).toString("hex"),
  );
  const challenge = service.challenge("a", "http://127.0.0.1:4173"),
    sig = await signer.signMessage(challenge.message);
  await assert.rejects(() => service.verify("b", challenge.id, sig), Conflict);
  await assert.rejects(
    () => service.verify("a", challenge.id, { ...sig, identity: "wrong" }),
    Denied,
  );
  const proof = await service.verify("a", challenge.id, sig);
  assert.equal(proof.proof!.identity, sig.identity);
  assert.equal(proof.proof!.scheme, ccc.SignerSignType.CkbSecp256k1);
  await assert.rejects(() => service.verify("a", challenge.id, sig), Conflict);
  assert.equal(service.snapshot("b").proof, null);
  service.challenge("a", "http://127.0.0.1:4173");
  assert.equal(service.snapshot("a").proof, null);
  service.disconnect("a");
  assert.equal(service.snapshot("a").proof, null);
  const old = service.challenge("a", "http://127.0.0.1:4173"),
    signed = await signer.signMessage(old.message);
  service.challenge("a", "http://127.0.0.1:4173");
  await assert.rejects(() => service.verify("a", old.id, signed), Conflict);
  const expired = service.challenge("a", "http://127.0.0.1:4173");
  store.db
    .prepare("UPDATE wallet_challenges SET expires=0 WHERE actor=?")
    .run("a");
  await assert.rejects(() => service.verify("a", expired.id, signed), Conflict);
});
test("wallet proof uses the exact domain-bound message and limits invalid retries", async (t) => {
  const store = new Store(":memory:", false),
    service = new WalletProofs(store),
    owner = ccc.ClientPublicTestnet.open({
      urls: ["https://testnet.ckbapp.dev/"],
    });
  t.after(async () => {
    store.db.close();
    await owner.dispose();
  });
  const signer = new ccc.SignerCkbPrivateKey(
    owner.value,
    "0x" + randomBytes(32).toString("hex"),
  );
  const challenge = service.challenge("a", "http://127.0.0.1:4173"),
    wrong = await signer.signMessage(challenge.message.replace("4173", "4174"));
  for (let i = 0; i < 5; i++)
    await assert.rejects(
      () => service.verify("a", challenge.id, wrong),
      Denied,
    );
  const correct = await signer.signMessage(challenge.message);
  await assert.rejects(
    () => service.verify("a", challenge.id, correct),
    Conflict,
  );
});
