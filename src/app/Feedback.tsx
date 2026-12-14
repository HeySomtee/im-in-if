import { useEffect, useRef, useState } from "react";
import "./feedback.css";

type Tone = "success" | "error";
type Message = { text: string; tone: Tone; id: number };
const eventName = "im-in-if:feedback";
let sequence = 0;

export function notify(text: string, tone: Tone = "success") {
  if (text.trim())
    window.dispatchEvent(
      new CustomEvent<Message>(eventName, {
        detail: { text, tone, id: ++sequence },
      }),
    );
}

export function FeedbackHost() {
  const [message, setMessage] = useState<Message | null>(null);
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const receive = (event: Event) =>
      setMessage((event as CustomEvent<Message>).detail);
    window.addEventListener(eventName, receive);
    return () => window.removeEventListener(eventName, receive);
  }, []);
  useEffect(() => {
    if (!message || paused) return;
    const timer = window.setTimeout(
      () => setMessage(null),
      message.tone === "error" ? 12000 : 5500,
    );
    return () => window.clearTimeout(timer);
  }, [message, paused]);
  return (
    <div className="feedback-layer" aria-live="polite" aria-atomic="true">
      {message && (
        <div
          className="feedback-toast"
          data-tone={message.tone}
          ref={box}
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() =>
            setPaused(!!box.current?.contains(document.activeElement))
          }
          onFocus={() => setPaused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setPaused(false);
          }}
        >
          <svg
            viewBox="0 0 20 20"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {message.tone === "success" ? (
              <path d="m4 10 4 4 8-9" />
            ) : (
              <>
                <circle cx="10" cy="10" r="7" />
                <path d="M10 6v5m0 2v1" />
              </>
            )}
          </svg>
          <span>{message.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              setMessage(null);
              setPaused(false);
            }}
          >
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m4 4 8 8m0-8-8 8" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
