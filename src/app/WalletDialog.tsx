import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { Action } from "../design/system";

export function WalletDialog({
  title,
  onClose,
  pending = false,
  sheet = false,
  visible = true,
  children,
}: {
  title: string;
  onClose: () => void;
  pending?: boolean;
  sheet?: boolean;
  visible?: boolean;
  children: ReactNode;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const label = useId();
  useLayoutEffect(() => {
    if (!visible) return;
    const dialog = element.current!;
    const opener = document.activeElement;
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [visible]);
  return (
    <dialog
      ref={element}
      className={sheet ? "wallet-dialog wallet-payment-sheet" : "wallet-dialog"}
      aria-labelledby={label}
      onCancel={(event) => {
        // React bubbles cancel from nested confirmations to the parent dialog.
        event.stopPropagation();
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="wallet-dialog-heading">
        <h2 id={label} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <Action disabled={pending} onClick={onClose} aria-label="Close dialog">
          {sheet ? (
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 4l10 10M14 4 4 14" />
            </svg>
          ) : (
            "Close"
          )}
        </Action>
      </div>
      {children}
    </dialog>
  );
}
