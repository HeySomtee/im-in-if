/** Keep a second click on the same payment or channel from repeating the check-and-submit sequence. */
export function coalesceWalletRequests<Args extends unknown[], Result>(
  keyFor: (...args: Args) => string,
  submit: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  const pending = new Map<string, Promise<Result>>();
  return (...args) => {
    const key = keyFor(...args);
    const existing = pending.get(key);
    if (existing) return existing;
    const result = Promise.resolve()
      .then(() => submit(...args))
      .finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  };
}
