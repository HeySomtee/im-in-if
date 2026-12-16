import { useEffect, useRef, useState, type ReactNode } from "react";
import { WalletDialog } from "./WalletDialog";
import "./payment-activity.css";

type Props = {
  title: string;
  status: string;
  detail: string;
  finished: boolean;
  success: boolean;
  attention?: boolean;
  children: ReactNode;
};

// Minimize only the presentation. The parent still owns the original order,
// receipt polling and any already-authorized work, including recovery.
export function PaymentActivity({ title, status, detail, finished, success, attention, children }: Props) {
  const [open, setOpen] = useState(
    () => !finished || new URLSearchParams(location.search).get("receipt") === "1",
  );
  const [dismissed, setDismissed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  useEffect(() => {
    if (!open && restore.current) {
      restore.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [open]);
  function dismiss() {
    if (!finished) return;
    const url = new URL(location.href);
    for (const name of ["fit", "order", "receipt"]) url.searchParams.delete(name);
    history.replaceState(history.state, "", url);
    setDismissed(true);
    document.querySelector<HTMLElement>(".wallet-return")?.focus();
  }
  if (dismissed && finished) return null;
  return (
    <>
      <div
        className="payment-activity"
        hidden={open}
        data-tone={attention ? "attention" : success ? "success" : finished ? "closed" : "active"}
      >
        <button
          type="button"
          ref={trigger}
          aria-haspopup="dialog"
          className="payment-resume"
          onClick={() => setOpen(true)}
        >
          <svg className="activity-mark" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.25" />
            <path
              d={
                attention
                  ? "M12 7v6m0 3v.2"
                  : success
                    ? "m7.8 12 2.8 2.8 5.6-5.6"
                    : finished
                      ? "M8 12h8"
                      : "M12 6.8V12l3.2 2"
              }
            />
          </svg>
          <span className="activity-copy">
            <strong aria-live="polite" aria-atomic="true">
              {status}
            </strong>
            <span>{detail}</span>
          </span>
          <svg className="activity-arrow" viewBox="0 0 20 20" aria-hidden="true">
            <path d="m7.5 5 5 5-5 5" />
          </svg>
        </button>
        {finished && (
          <button
            type="button"
            className="activity-dismiss"
            aria-label="Dismiss payment update"
            onClick={dismiss}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5.5 5.5 9 9m0-9-9 9" />
            </svg>
          </button>
        )}
      </div>
      <WalletDialog
        title={title}
        sheet
        visible={open}
        onClose={() => {
          restore.current = true;
          setOpen(false);
        }}
      >
        {children}
      </WalletDialog>
    </>
  );
}
