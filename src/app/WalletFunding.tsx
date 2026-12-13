import { ExchangeIdentity } from "./ExchangeIdentity";
import { ccc } from "@ckb-ccc/ccc";
import { useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
import { prepare, supported, type Plan } from "./wallet-transfers";
import type { FiberAsset } from "../payments/assets";
import { api, establishSession } from "./navigation";
import {
  exportDepositKey,
  onchainKey,
  recoverDepositKey,
  saveWalletRecord,
  walletRecord,
  walletMode,
} from "./wallet-vault";
import { rememberedWallet } from "./wallet-connection";
import { preparePaymentWallet } from "./payment-wallet-setup";
import { assetAmount } from "./asset-display";
import "./personal-checkout.css";

type Choice = { name: string; signer: ccc.Signer };
type Receipt = {
  hash: ccc.Hex;
  signed: Uint8Array;
  amount: string;
  destination: string;
};
const kind = new URLSearchParams(location.search).get("mode");
const deposit = kind !== "withdraw" && kind !== "recover" && kind !== "backup";
const recovery = kind === "recover",
  backup = kind === "backup";
const clientOptions = { urls: ["https://testnet.ckbapp.dev/"] as [string] };
export default function WalletFunding() {
  const [choices, setChoices] = useState<Choice[]>([]),
    [selected, setSelected] = useState(""),
    [address, setAddress] = useState(""),
    [dest, setDest] = useState(""),
    [quantity, setQuantity] = useState("");
  const [assets, setAssets] = useState<FiberAsset[]>([]),
    [assetId, setAssetId] = useState(""),
    [all, setAll] = useState(false);
  const [device, setDevice] = useState(false);
  const [pass, setPass] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [unlocked, setUnlocked] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const actor = useRef(""),
    gate = useRef(false),
    active = useRef(true),
    owner = useRef<ccc.Signer | null>(null),
    client = useRef<ccc.Client | null>(null);
  const slot = (source: string) =>
    "chain/" + (deposit ? "fund/" : "withdraw/") + source;
  const asset = assets.find((a) => a.resource === assetId);
  async function loadReceipt(src: string) {
    const saved = await walletRecord<Receipt>(slot(src));
    if (saved && active.current) {
      setReceipt(saved);
      setStatus("Checking chain");
    }
  }
  useEffect(() => {
    let live = true;
    active.current = true;
    const rpc = ccc.ClientPublicTestnet.open(clientOptions),
      controller = new ccc.SignersController();
    client.current = rpc.value;
    void establishSession()
      .then(async (session) => {
        const result = await api<{ assets: FiberAsset[] }>("fiber/assets");
        const supportedAssets = result.assets.filter(supported);
        if (!live) return;
        actor.current = session.actor;
        setAssets(supportedAssets);
        setAssetId(supportedAssets[0]?.resource ?? "");
        if (!recovery) {
          await preparePaymentWallet(session.actor);
          setDevice((await walletMode(session.actor)) === "device");
          const target = await walletRecord<string>("address/" + session.actor);
          if (!target?.startsWith("ckt1"))
            throw Error(
              "Open your in-app wallet first. Use its existing passphrase if requested.",
            );
          if (!live) return;
          setAddress(target);
          if (deposit) {
            setDest(target);
            await loadReceipt(target);
          }
        }
        if (!deposit || !live) return;
        await controller.refresh(
          rpc.value,
          (list) => {
            const saved = rememberedWallet();
            const preferred = list
              .find((w) => w.name === saved?.wallet)
              ?.signers.find((s) => s.name === saved?.signer);
            if (live && preferred)
              setSelected(
                (current) => current || saved!.wallet + " · " + preferred.name,
              );
            if (live)
              setChoices(
                list.flatMap((w) =>
                  w.signers
                    .filter((s) => !(s.signer instanceof ccc.SignerDummy))
                    .map((s) => ({
                      name: w.name + " · " + s.name,
                      signer: s.signer,
                    })),
                ),
              );
          },
          {
            name: "I’m In If",
            icon: location.origin + "/assets/wallet-mark.svg",
          },
        );
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
      active.current = false;
      owner.current = null;
      controller.disconnect();
      void rpc.dispose();
    };
  }, []);
  async function confirmedIdentity() {
    if (
      !recovery &&
      (await api<{ actor: string }>("session")).actor !== actor.current
    )
      throw Error("Your account changed. Reopen your payment wallet.");
  }
  async function work(fn: () => Promise<void>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to complete this wallet action.",
      );
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  async function unlock() {
    await confirmedIdentity();
    if (backup) {
      const data = await exportDepositKey(actor.current, pass),
        a = document.createElement("a"),
        url = URL.createObjectURL(
          new Blob([data], { type: "application/json" }),
        );
      a.href = url;
      a.download = "im-in-if-testnet-deposit-" + address.slice(-8) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setPass("");
      setNote(
        "Recovery file saved. Keep it and your wallet passphrase separately.",
      );
      return;
    }
    if (!client.current || (recovery && !file))
      throw Error("Select the encrypted recovery file first.");
    const bytes = recovery
      ? await recoverDepositKey(file!, pass)
      : await onchainKey(actor.current, pass);
    try {
      const signer = new ccc.SignerCkbPrivateKey(client.current, bytes),
        source = await signer.getRecommendedAddress();
      if (!recovery && source !== address)
        throw Error("The wallet signing key and deposit address do not match.");
      owner.current = signer;
      setAddress(source);
      setUnlocked(true);
      setPass("");
      await loadReceipt(source);
    } finally {
      bytes.fill(0);
    }
  }
  async function inspect(r: Receipt) {
    const found = await client.current!.getTransaction(r.hash);
    setStatus(found?.status ?? "Awaiting chain confirmation");
  }
  useEffect(() => {
    if (!receipt) return;
    let alive = true;
    const refresh = async () => {
      try {
        const found = await client.current?.getTransaction(receipt.hash);
        if (alive) setStatus(found?.status ?? "Awaiting chain confirmation");
      } catch {
        if (alive) setStatus("Unable to reach testnet");
      }
    };
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 13000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [receipt]);
  async function act() {
    await confirmedIdentity();
    if (!asset || !address)
      throw Error("Wait for the wallet and asset list to load.");
    if (plan) {
      const key = slot(address);
      await navigator.locks.request("if-" + key, async () => {
        const earlier = await walletRecord<Receipt>(key);
        if (earlier) {
          setReceipt(earlier);
          setPlan(null);
          throw Error("Check the saved transfer first.");
        }
        if ((await plan.signer.getRecommendedAddress()) !== plan.source)
          throw Error("The connected wallet changed. Review a new transfer.");
        const signed = await plan.signer.signTransaction(plan.tx.clone());
        if (signed.hash() !== plan.tx.hash())
          throw Error("The wallet changed the reviewed transaction.");
        await confirmedIdentity();
        const record = {
          hash: signed.hash(),
          signed: signed.toBytes(),
          amount: assetAmount(plan.amount.toString(), plan.asset),
          destination: plan.dest,
        };
        await saveWalletRecord(key, record);
        setReceipt(record);
        setPlan(null);
        await plan.signer.client.sendTransaction(signed);
      });
      return;
    }
    let signer = owner.current;
    if (deposit) {
      const choice = choices.find((c) => c.name === selected);
      if (!choice) throw Error("Choose a CKB wallet to fund from.");
      await choice.signer.connect();
      signer = choice.signer;
      if ((await walletRecord("address/" + actor.current)) !== dest)
        throw Error("The receiving wallet changed. Reopen the funding page.");
    }
    if (!signer) throw Error("Unlock your wallet first.");
    setPlan(
      await prepare(
        signer,
        dest.trim(),
        asset,
        quantity,
        all && !deposit && !asset.typeScript,
      ),
    );
  }
  const submit = (fn: () => Promise<void>) => (e: React.FormEvent) => {
    e.preventDefault();
    void work(fn);
  };
  return (
    <main className="compact-preview payment-wallet">
      <nav className="wallet-topbar">
        <a href="/#me" aria-label="I’m In If home">
          <ExchangeIdentity />
        </a>
        <a className="app-back" href="/wallet">
          My payment wallet
        </a>
      </nav>
      <header>
        <h1>
          {backup
            ? "Back up deposit key"
            : recovery
              ? "Recover on-chain funds"
              : deposit
                ? "Fund your own wallet"
                : "Withdraw on-chain funds"}
        </h1>
        <p>
          {backup
            ? "Save an encrypted file for unchannelled deposits. Keep your current browser profile for active Fiber channels."
            : recovery
              ? "Use your encrypted deposit key to move available testnet funds to an external wallet."
              : deposit
                ? "Transfer testnet funds from your CKB wallet to your personal payment wallet."
                : "Move funds outside your channels to a CKB testnet address you control."}
        </p>
      </header>
      {error && (
        <p role="alert" className="personal-error">
          {error}
        </p>
      )}
      {note && <p role="status">{note}</p>}
      {!deposit && !unlocked && (
        <section>
          <form onSubmit={submit(unlock)}>
            {recovery && (
              <label>
                Encrypted deposit key
                <input
                  required
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
            {(!device || backup || recovery) && (
              <label>
                {device && backup
                  ? "Recovery-file password"
                  : "Wallet passphrase"}
                <input
                  required
                  type="password"
                  autoComplete={
                    device && backup ? "new-password" : "current-password"
                  }
                  minLength={backup ? 12 : 1}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                />
              </label>
            )}
            <Action
              primary
              type="submit"
              disabled={busy || (!recovery && !address)}
            >
              {backup
                ? "Download encrypted deposit key"
                : device
                  ? "Continue to withdrawal"
                  : "Unlock deposit key"}
            </Action>
          </form>
        </section>
      )}
      {receipt && (
        <section>
          <h2>Transfer record</h2>
          <p>
            {receipt.amount} to <code>{receipt.destination}</code>
          </p>
          <p role="status">{status}</p>
          <a
            href={
              "https://pudge.explorer.nervos.org/transaction/" + receipt.hash
            }
            target="_blank"
            rel="noreferrer"
          >
            View transaction
          </a>
          {["committed", "rejected"].includes(status) ? (
            <Action
              disabled={busy}
              onClick={() =>
                void work(async () => {
                  await confirmedIdentity();
                  const key = slot(address);
                  await navigator.locks.request("if-" + key, async () => {
                    const latest = await walletRecord<Receipt>(key);
                    if (latest?.hash !== receipt.hash)
                      throw Error(
                        "The saved transfer changed. Reload this page.",
                      );
                    await saveWalletRecord(key, null);
                  });
                  setReceipt(null);
                  setQuantity("");
                  setAll(false);
                })
              }
            >
              Start another transfer
            </Action>
          ) : (
            <div className="wallet-row">
              <Action
                disabled={busy}
                onClick={() => void work(() => inspect(receipt))}
              >
                Check transfer
              </Action>
              <Action
                disabled={busy}
                onClick={() =>
                  void work(async () => {
                    await confirmedIdentity();
                    const tx = ccc.Transaction.fromBytes(receipt.signed);
                    if (tx.hash() !== receipt.hash)
                      throw Error("The saved transaction changed.");
                    await client.current!.sendTransaction(tx);
                    await inspect(receipt);
                  })
                }
              >
                Resubmit same transaction
              </Action>
            </div>
          )}
        </section>
      )}
      {!backup && !receipt && ((deposit && address) || unlocked) && (
        <section>
          <h2>{plan ? "Confirm transfer" : "Transfer details"}</h2>
          <label>
            {deposit ? "Your receiving address" : "From your payment wallet"}
            <code>{address}</code>
          </label>
          <form onSubmit={submit(act)}>
            {deposit ? (
              <label>
                Funding wallet
                <select
                  required
                  disabled={!!plan}
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Choose wallet</option>
                  {choices.map((c, i) => (
                    <option key={i} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                Receiving testnet address
                <input
                  type="text"
                  required
                  value={dest}
                  readOnly={!!plan}
                  spellCheck={false}
                  onChange={(e) => setDest(e.target.value)}
                />
              </label>
            )}
            <label>
              Asset
              <select
                value={assetId}
                disabled={!!plan}
                onChange={(e) => {
                  setAssetId(e.target.value);
                  setAll(false);
                }}
              >
                {assets.map((a) => (
                  <option key={a.resource} value={a.resource}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            {(!all || deposit) && (
              <label>
                Amount in {asset?.label}
                <input
                  required
                  readOnly={!!plan}
                  value={quantity}
                  inputMode="decimal"
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </label>
            )}
            {!deposit && !asset?.typeScript && !plan && (
              <Action onClick={() => setAll(!all)}>
                {all ? "Enter an amount" : "Withdraw all available CKB"}
              </Action>
            )}
            {plan && (
              <>
                <p>
                  Sending{" "}
                  <strong>
                    {assetAmount(plan.amount.toString(), plan.asset)}
                  </strong>{" "}
                  to <code>{plan.dest}</code>.
                </p>
                {!!plan.carrier && (
                  <p>
                    {ccc.fixedPointToString(plan.carrier)} test CKB accompanies
                    the recipient’s token cell.
                  </p>
                )}
                <p>Network fee {ccc.fixedPointToString(plan.fee)} CKB.</p>
              </>
            )}
            <div className="wallet-row">
              <Action primary type="submit" disabled={busy || !asset}>
                {busy
                  ? "Working…"
                  : plan
                    ? deposit
                      ? "Sign in my wallet"
                      : "Confirm withdrawal"
                    : "Review transfer"}
              </Action>
              {plan && (
                <Action disabled={busy} onClick={() => setPlan(null)}>
                  Edit transfer
                </Action>
              )}
            </div>
          </form>
        </section>
      )}
      {!deposit && !recovery && (
        <a href="/fund-wallet?mode=recover">Recover on-chain funds</a>
      )}
    </main>
  );
}
