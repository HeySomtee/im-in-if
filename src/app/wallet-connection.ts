import type { ccc } from "@ckb-ccc/ccc";
import { useSyncExternalStore } from "react";

export type WalletChoice = {
  wallet: string;
  info: ccc.SignerInfo;
  install: boolean;
};
type Selection = { wallet: string; signer: string };
type Connection = {
  choices: WalletChoice[];
  active: WalletChoice | null;
  address: string;
  balance: string;
  busy: boolean;
  error: string;
  discoveryFailed?: boolean;
};
export const walletSelectionKey = "im-in-if.connected-wallet";
let snapshot: Connection = {
  choices: [],
  active: null,
  address: "",
  balance: "",
  busy: false,
  error: "",
};
const listeners = new Set<() => void>();
let discovery: Promise<void> | undefined;
let runtime: typeof ccc | undefined;
let sequence = 0;
let stopReplaced: (() => void) | undefined;
let balanceTimer: ReturnType<typeof setInterval> | undefined;
let readingBalance = false;
const restoring = new Set<ccc.Signer>();
let selectionRevision = 0;

function update(patch: Partial<Connection>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useWalletConnection() {
  return useSyncExternalStore(subscribe, () => snapshot);
}
export function rememberedWallet(): Selection | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(walletSelectionKey) ?? "null",
    );
    return typeof value?.wallet === "string" &&
      typeof value?.signer === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}
function remember(choice: WalletChoice | null) {
  selectionRevision++;
  try {
    if (choice)
      localStorage.setItem(
        walletSelectionKey,
        JSON.stringify({ wallet: choice.wallet, signer: choice.info.name }),
      );
    else localStorage.removeItem(walletSelectionKey);
  } catch {
    /* This tab still retains the connection when storage is unavailable. */
  }
}
function clearActive() {
  sequence++;
  stopReplaced?.();
  stopReplaced = undefined;
  clearInterval(balanceTimer);
  balanceTimer = undefined;
  update({ active: null, address: "", balance: "", busy: false });
}
async function refreshBalance() {
  const choice = snapshot.active;
  if (!choice || readingBalance || document.hidden) return;
  const ticket = sequence;
  readingBalance = true;
  try {
    const amount = await choice.info.signer.getBalance();
    const [whole, fraction] = runtime!.fixedPointToString(amount).split(".");
    if (ticket === sequence)
      update({
        balance:
          BigInt(whole).toLocaleString("en-US") +
          (fraction ? "." + fraction : "") +
          " CKB",
      });
  } catch {
    if (ticket === sequence) update({ balance: "Balance unavailable" });
  } finally {
    readingBalance = false;
    if (ticket !== sequence && snapshot.active) void refreshBalance();
  }
}
async function activate(choice: WalletChoice, ticket: number) {
  const address = await choice.info.signer.getRecommendedAddress();
  if (!address.startsWith("ckt1")) throw Error("Choose a CKB testnet account.");
  if (ticket !== sequence) return;
  stopReplaced?.();
  update({ active: choice, address, balance: "", error: "" });
  remember(choice);
  stopReplaced = choice.info.signer.onReplaced(() => {
    clearActive();
    restoring.delete(choice.info.signer);
    void restoreChoice(choice);
  });
  clearInterval(balanceTimer);
  balanceTimer = setInterval(() => void checkConnection(), 30_000);
  void refreshBalance();
}
async function checkConnection() {
  if (document.hidden || !snapshot.active) return;
  const choice = snapshot.active,
    ticket = sequence;
  try {
    if (!(await choice.info.signer.isConnected())) {
      if (ticket === sequence) clearActive();
      return;
    }
    const address = await choice.info.signer.getRecommendedAddress();
    if (ticket !== sequence) return;
    if (!address.startsWith("ckt1")) {
      clearActive();
      return;
    }
    if (address !== snapshot.address) {
      clearActive();
      await activate(choice, sequence);
      return;
    }
    await refreshBalance();
  } catch {
    if (ticket === sequence) update({ balance: "Balance unavailable" });
  }
}
async function restoreChoice(choice: WalletChoice) {
  const saved = rememberedWallet();
  if (
    choice.install ||
    snapshot.active ||
    snapshot.busy ||
    restoring.has(choice.info.signer) ||
    saved?.wallet !== choice.wallet ||
    saved.signer !== choice.info.name
  )
    return;
  restoring.add(choice.info.signer);
  const ticket = sequence,
    revision = selectionRevision;
  try {
    // Never request a new connection or signature during automatic restoration.
    if (await choice.info.signer.isConnected()) {
      if (
        ticket === sequence &&
        revision === selectionRevision &&
        !snapshot.active &&
        !snapshot.busy
      )
        await activate(choice, ticket);
    }
  } catch {
    /* A locked or unavailable wallet can be reconnected explicitly. */
  }
}

function resume() {
  if (document.hidden) return;
  if (snapshot.active) {
    void checkConnection();
    return;
  }
  restoring.clear();
  snapshot.choices.forEach((choice) => void restoreChoice(choice));
}
export async function discoverWallets() {
  if (discovery) return discovery;
  update({ error: "", discoveryFailed: false });
  discovery = (async () => {
    runtime = (await import("@ckb-ccc/ccc")).ccc;
    const client = runtime.ClientPublicTestnet.open({
      urls: ["https://testnet.ckbapp.dev/"],
    });
    const controller = new runtime.SignersController();
    await controller.refresh(
      client.value,
      (wallets) => {
        const choices = wallets.flatMap((w) =>
          w.signers.map((info) => ({
            wallet: w.name,
            info,
            install: info.signer instanceof runtime!.SignerDummy,
          })),
        );
        const rank = (c: WalletChoice) =>
          c.info.name === "CKB"
            ? 0
            : c.info.signer.type === runtime!.SignerType.EVM
              ? 1
              : c.info.name.includes("Testnet")
                ? 2
                : 3;
        const defaults = [...new Set(choices.map((c) => c.wallet))]
          .map(
            (name) =>
              choices
                .filter((c) => c.wallet === name)
                .sort((a, b) => rank(a) - rank(b))[0],
          )
          .sort((a, b) => {
            const order = (name: string) =>
              name.startsWith("JoyID") ? 0 : name.startsWith("UTXO") ? 1 : 2;
            return (
              order(a.wallet) - order(b.wallet) ||
              a.wallet.localeCompare(b.wallet)
            );
          });
        update({ choices: defaults });
        choices.forEach((choice) => void restoreChoice(choice));
      },
      { name: "I’m In If", icon: location.origin + "/assets/wallet-mark.svg" },
    );
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("storage", (event) => {
      if (event.key !== walletSelectionKey) return;
      selectionRevision++;
      clearActive();
      restoring.clear();
      snapshot.choices.forEach((choice) => void restoreChoice(choice));
    });
  })().catch((error) => {
    discovery = undefined;
    update({
      error: "Wallet discovery failed. Try connecting again.",
      discoveryFailed: true,
    });
    throw error;
  });
  return discovery;
}
export function restoreWalletConnection() {
  if (rememberedWallet()) void discoverWallets().catch(() => {});
}
export async function connectWallet(choice: WalletChoice) {
  if (snapshot.busy) return;
  const ticket = ++sequence;
  update({ busy: true, error: "" });
  try {
    await choice.info.signer.connect();
    if (!choice.install) await activate(choice, ticket);
  } catch (error) {
    if (ticket === sequence)
      update({
        error:
          error instanceof Error ? error.message : "Wallet connection failed.",
      });
  } finally {
    if (ticket === sequence) update({ busy: false });
  }
}
export async function disconnectWallet() {
  const old = snapshot.active;
  remember(null);
  clearActive();
  update({ error: "" });
  await old?.info.signer.disconnect().catch(() => {});
}
