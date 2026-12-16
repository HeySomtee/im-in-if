type Topic = "ready" | "trades" | "inbox" | "personal";
const listeners = new Set<(topic: Topic) => void>();
let connected = false;
export const liveConnected = () => connected;
export function onLive(listener: (topic: Topic) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function watchTrades() {
  let socket: WebSocket | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false, failures = 0;
  function connect() {
    clearTimeout(timer);
    if (stopped || !navigator.onLine || (socket && socket.readyState < WebSocket.CLOSING)) return;
    const endpoint = new URL("/api/live", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    try { socket = new WebSocket(endpoint); } catch { reconnect(); return; }
    socket.onmessage = event => {
      if (stopped || !["ready", "trades", "inbox", "personal"].includes(event.data)) return;
      connected = true; failures = 0;
      for (const notify of listeners) notify(event.data as Topic);
    };
    socket.onclose = () => { connected = false; reconnect(); };
    socket.onerror = () => socket?.close();
  }
  function reconnect() {
    if (!stopped && navigator.onLine) timer = setTimeout(connect, Math.min(20_000, 500 * 2 ** Math.min(6, failures++)) + Math.random() * 350);
  }
  const resume = () => {
    if (document.visibilityState !== "visible") return;
    if (connected) { for (const notify of listeners) notify("ready"); }
    else connect();
  };
  connect();
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  return () => {
    stopped = true; connected = false; clearTimeout(timer);
    if (socket) { socket.onclose = null; socket.onmessage = null; socket.close(); }
    window.removeEventListener("online", resume);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("pageshow", resume);
  };
}
export function liveTopic(path: string): Exclude<Topic, "ready"> | null {
  const name = path.split("?")[0];
  if (name === "trade-inbox" || name === "activity") return "inbox";
  if (["rooms", "board", "openings", "opening", "providers", "room-items"].includes(name)) return "trades";
  if (/^(?:account|wallet|fiber|checkout|capacity|provider(?:s)?|currency-fit(?:s)?|currency-orders)(?:\/|$)/.test(name)) return "personal";
  return null;
}
