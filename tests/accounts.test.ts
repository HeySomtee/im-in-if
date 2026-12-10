import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { ccc } from "@ckb-ccc/shell";
import { Store, Conflict, Denied } from "../src/server/store.ts";
import { Accounts } from "../src/server/accounts.ts";
const secret = () => randomBytes(32).toString("hex");
function fixture(t: any) {
  const store = new Store(":memory:", false);
  t.after(() => store.db.close());
  const service = new Accounts(store);
  return { store, service };
}
test("account migration preserves cookie ownership; expiry and revoked cookies cannot re-adopt an account", (t) => {
  const store = new Store(":memory:", false);
  t.after(() => store.db.close());
  let now = 1000000;
  const service = new Accounts(store, () => now),
    token = secret();
  const a = service.session(token);
  assert.equal(a.actor, createHash("sha256").update(token).digest("hex"));
  assert.equal(service.session(token).actor, a.actor);
  const next = service.signOut(a, true);
  assert.notEqual(next.actor, a.actor);
  assert.notEqual(service.session(token).actor, a.actor);
  const b = service.session();
  now += 31 * 86400000;
  assert.notEqual(service.session(b.token).actor, b.actor);
});
test("recovery changes are versioned and retry safe; restored account retains IFs and revokes other sessions", (t) => {
  const { store, service } = fixture(t),
    a = service.session(),
    key = secret();
  const room = store.createRoom("Recovery workshop", {
    actor: a.actor,
    requestId: "room-recover",
    description: "Private test",
  });
  const offer = store.publish(a.actor, {
    room: room.id,
    name: "Recovered IF",
    give: [{ resource: "book", quantity: 1 }],
    need: [{ resource: "print", quantity: 1 }],
  });
  const revision = service.snapshot(a).revision;
  service.saveRecovery(a, { key, revision, confirm: true });
  service.saveRecovery(a, { key, revision, confirm: true });
  assert.throws(
    () => service.saveRecovery(a, { key: secret(), revision, confirm: true }),
    Conflict,
  );
  const b = service.session(),
    restored = service.restore(b, { key, confirm: true });
  assert.equal(restored.actor, a.actor);
  assert.equal(service.snapshot(restored).sessions, 2);
  assert.equal(
    store.db.prepare("SELECT actor FROM offers WHERE id=?").get(offer.id)
      ?.actor,
    a.actor,
  );
  service.revokeOthers(restored);
  assert.notEqual(service.session(a.token).actor, a.actor);
  assert.equal(service.session(restored.token).actor, a.actor);
  const replacement = secret();
  service.saveRecovery(restored, {
    key: replacement,
    revision: service.snapshot(restored).revision,
    confirm: true,
  });
  assert.throws(
    () => service.restore(service.session(), { key, confirm: true }),
    Denied,
  );
  assert.equal(
    service.restore(service.session(), { key: replacement, confirm: true })
      .actor,
    a.actor,
  );
  assert(!JSON.stringify(service.snapshot(restored)).includes(replacement));
  assert.notEqual(
    store.db.prepare("SELECT recovery FROM accounts WHERE actor=?").get(a.actor)
      ?.recovery,
    replacement,
  );
});
test("invalid recovery keys are bounded and cannot select another account", (t) => {
  const { service } = fixture(t),
    a = service.session(),
    b = service.session(),
    key = secret();
  service.saveRecovery(a, {
    key,
    revision: service.snapshot(a).revision,
    confirm: true,
  });
  for (let i = 0; i < 12; i++)
    assert.throws(
      () => service.restore(b, { key: secret(), confirm: true }),
      Denied,
    );
  assert.throws(() => service.restore(b, { key, confirm: true }), /Too many/);
});
test("wallet account signatures link once, restore across browsers and reject proof reuse or cross-mode signing", async (t) => {
  const { service } = fixture(t),
    owner = ccc.ClientPublicTestnet.open({
      urls: ["https://testnet.ckbapp.dev/"],
    });
  t.after(() => owner.dispose());
  const signer = new ccc.SignerCkbPrivateKey(owner.value, "0x" + secret()),
    a = service.session(),
    b = service.session();
  const challenge = service.challenge(a, "http://127.0.0.1:4173", "link"),
    sig = await signer.signMessage(challenge.message);
  await assert.rejects(
    () => service.verifyWallet(b, challenge.id, sig),
    Conflict,
  );
  await service.verifyWallet(a, challenge.id, sig);
  assert(service.snapshot(a).wallet);
  await assert.rejects(
    () => service.verifyWallet(a, challenge.id, sig),
    Conflict,
  );
  const claim = service.challenge(b, "http://127.0.0.1:4173", "link");
  await assert.rejects(
    () => service.verifyWallet(b, claim.id, undefined),
    Denied,
  );
  const claimSig = await signer.signMessage(claim.message);
  await assert.rejects(
    () => service.verifyWallet(b, claim.id, claimSig),
    Conflict,
  );
  const restore = service.challenge(b, "http://127.0.0.1:4173", "signin");
  await assert.rejects(() => service.verifyWallet(b, restore.id, sig), Denied);
  const login = await service.verifyWallet(
    b,
    restore.id,
    await signer.signMessage(restore.message),
  );
  assert.equal(login.actor, a.actor);
  assert.notEqual(login.token, b.token);
  const key = secret();
  service.saveRecovery(login, {
    key,
    revision: service.snapshot(login).revision,
    confirm: true,
  });
  assert.throws(
    () => service.unlinkWallet(login, { key: secret(), confirm: true }),
    Denied,
  );
  service.unlinkWallet(login, { key, confirm: true });
  assert.equal(service.snapshot(login).wallet, null);
  assert(service.ended(a.token));
  const replacementSigner = new ccc.SignerCkbPrivateKey(
    owner.value,
    "0x" + secret(),
  );
  const replacement = service.challenge(login, "http://127.0.0.1:4173", "link");
  await service.verifyWallet(
    login,
    replacement.id,
    await replacementSigner.signMessage(replacement.message),
  );
  assert(service.snapshot(login).wallet);
  const unlinked = service.challenge(login, "http://127.0.0.1:4173", "signin");
  await assert.rejects(
    async () =>
      service.verifyWallet(
        login,
        unlinked.id,
        await signer.signMessage(unlinked.message),
      ),
    Denied,
  );
});
test("superseded challenges and sign-out during signature verification cannot restore access", async (t) => {
  const { service } = fixture(t),
    owner = ccc.ClientPublicTestnet.open({
      urls: ["https://testnet.ckbapp.dev/"],
    });
  t.after(() => owner.dispose());
  const signer = new ccc.SignerCkbPrivateKey(owner.value, "0x" + secret()),
    a = service.session();
  const old = service.challenge(a, "http://127.0.0.1:4173", "link"),
    sig = await signer.signMessage(old.message);
  service.challenge(a, "http://127.0.0.1:4173", "link");
  await assert.rejects(() => service.verifyWallet(a, old.id, sig), Conflict);
  const active = service.challenge(a, "http://127.0.0.1:4173", "link"),
    activeSig = await signer.signMessage(active.message);
  service.signOut(a, true);
  await assert.rejects(
    () => service.verifyWallet(a, active.id, activeSig),
    Denied,
  );
});
