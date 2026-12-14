import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { Action } from "../design/system";

/** Protected review for a destructive or terms-changing trade action. */
export function TradeDialog({
  title,
  children,
  pending,
  onClose,
}: {
  title: string;
  children: ReactNode;
  pending?: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    node?.showModal();
    return () => {
      node?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="trade-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="trade-dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <Action disabled={pending} onClick={onClose} aria-label="Close review">
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </Action>
      </div>
      {children}
    </dialog>
  );
}
