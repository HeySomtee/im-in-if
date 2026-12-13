const storeName = "wallet";
const encoder = new TextEncoder();
type Envelope = {
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  sealed: ArrayBuffer;
};
type DeviceEnvelope = {
  mode: "device";
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  sealed: ArrayBuffer;
};
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("im-in-if-personal-testnet-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function walletRecord<T>(key: string): Promise<T | undefined> {
  const db = await database();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export async function saveWalletRecord(
  key: string,
  value: unknown,
  unique = false,
) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite"),
        table = tx.objectStore(storeName);
      if (unique) table.add(value, key);
      else table.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(tx.error ?? Error("Wallet storage is unavailable."));
    });
  } finally {
    db.close();
  }
}
async function wrappingKey(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function walletKeys(
  actor: string,
  pass: string,
  create: boolean,
  generate: () => Uint8Array,
) {
  const id = "identity/" + actor,
    aad = encoder.encode("im-in-if/testnet/v1/" + actor);
  const existing = await walletRecord<Envelope | DeviceEnvelope>(id);
  if (existing) {
    if (create)
      throw Error(
        "This account already has a payment wallet in this browser. Unlock it.",
      );
    try {
      const key =
        "mode" in existing
          ? existing.key
          : await wrappingKey(pass, existing.salt);
      return new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: existing.iv, additionalData: aad },
          key,
          existing.sealed,
        ),
      );
    } catch {
      throw Error(
        "mode" in existing
          ? "This browser could not unlock its saved wallet. Keep this profile and use your deposit-key backup for on-chain recovery."
          : "Unable to unlock this payment wallet. Check your wallet passphrase.",
      );
    }
  }
  if (!create)
    throw Error("This browser has no saved payment wallet for this account.");
  if (pass.length < 12)
    throw Error("Choose a wallet passphrase with at least 12 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new Uint8Array(64);
  bytes.set(generate());
  bytes.set(generate(), 32);
  const key = await wrappingKey(pass, salt);
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    bytes,
  );
  await saveWalletRecord(id, { salt, iv, sealed }, true);
  return bytes;
}

/** Prepare an unfunded identity once; never start a node or authorize a spend. */
export async function provisionWallet(actor: string) {
  if (!actor) throw Error("Sign in before opening your wallet.");
  const id = "identity/" + actor;
  if (await walletRecord(id)) return;
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const raw = new Uint8Array(64);
  const order = BigInt(
    "0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141",
  );
  // Both identities use valid independent secp256k1 scalars.
  for (const offset of [0, 32]) {
    let scalar: Uint8Array<ArrayBuffer>, value: bigint;
    do {
      scalar = crypto.getRandomValues(new Uint8Array(32));
      value = BigInt(
        "0x" +
          Array.from(scalar, (b) => b.toString(16).padStart(2, "0")).join(""),
      );
    } while (value === 0n || value >= order);
    raw.set(scalar, offset);
    scalar.fill(0);
  }
  try {
    const sealed = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: encoder.encode("im-in-if/testnet/v1/" + actor),
      },
      key,
      raw,
    );
    try {
      await saveWalletRecord(id, { mode: "device", key, iv, sealed }, true);
    } catch (error) {
      // IDB add is atomic across tabs. Keep the winner, including legacy wallets.
      if (!(await walletRecord(id))) throw error;
    }
  } finally {
    raw.fill(0);
  }
}
export async function walletMode(
  actor: string,
): Promise<"device" | "passphrase" | "missing"> {
  const record = await walletRecord<Envelope | DeviceEnvelope>(
    "identity/" + actor,
  );
  return !record ? "missing" : "mode" in record ? "device" : "passphrase";
}

export async function onchainKey(actor: string, passphrase: string) {
  const pair = await walletKeys(actor, passphrase, false, () => {
    throw Error("Unlock the existing wallet.");
  });
  try {
    return pair.slice(32);
  } finally {
    pair.fill(0);
  }
}

// Only the CKB deposit key leaves this browser in encrypted form. An old channel
// database or channel signing identity must never be imported as a fresh node.
const purpose = "im-in-if/ckb-testnet/onchain-recovery/v1";
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
function bytes(text: unknown, length: number) {
  if (
    typeof text !== "string" ||
    text.length !== length * 2 ||
    !/^[a-f0-9]+$/i.test(text)
  )
    throw Error("Select a valid testnet recovery file.");
  return Uint8Array.from(text.match(/../g)!, (b) => parseInt(b, 16));
}
export async function exportDepositKey(actor: string, passphrase: string) {
  if (passphrase.length < 12)
    throw Error("Use at least 12 characters for the recovery-file password.");
  const raw = await onchainKey(actor, passphrase);
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(purpose) },
      await wrappingKey(passphrase, salt),
      raw,
    );
    return JSON.stringify({
      format: purpose,
      salt: toHex(salt),
      iv: toHex(iv),
      ciphertext: toHex(new Uint8Array(ciphertext)),
    });
  } finally {
    raw.fill(0);
  }
}
export async function recoverDepositKey(file: File, passphrase: string) {
  if (file.size > 2048)
    throw Error("Select an I’m In If testnet recovery file.");
  let record;
  try {
    record = JSON.parse(await file.text());
  } catch {
    throw Error("Select an I’m In If testnet recovery file.");
  }
  if (record?.format !== purpose)
    throw Error("This file does not contain a testnet deposit key.");
  const salt = bytes(record.salt, 16),
    iv = bytes(record.iv, 12),
    sealed = bytes(record.ciphertext, 48);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(purpose) },
        await wrappingKey(passphrase, salt),
        sealed,
      ),
    );
  } catch {
    throw Error("Check the recovery file and its wallet passphrase.");
  }
}
