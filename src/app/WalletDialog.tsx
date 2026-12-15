import { useEffect, useId, useRef, type ReactNode } from "react";
import { Action } from "../design/system";

export function WalletDialog({
  title,
  onClose,
  pending = false,
  sheet = false,
  children,
}: {
  title: string;
  onClose: () => void;
  pending?: boolean;
  sheet?: boolean;
  children: ReactNode;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = element.current!;
    const opener = document.activeElement;
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={element}
      className={sheet ? "wallet-dialog wallet-payment-sheet" : "wallet-dialog"}
      aria-labelledby={label}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="wallet-dialog-heading">
        <h2 id={label} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <Action disabled={pending} onClick={onClose} aria-label="Close dialog">
          Close
        </Action>
      </div>
      {children}
    </dialog>
  );
}
