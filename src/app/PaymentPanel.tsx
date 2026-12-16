import { useId, useState, type ReactNode } from "react";
import { Action } from "../design/system";
import { WalletDialog } from "./WalletDialog";
import { PaymentActivity } from "./PaymentActivity";
import "./trade-surfaces.css";

export function PaymentPanel({
  title,
  instruction,
  complete,
  amounts,
  inWallet,
  activity,
  children,
}: {
  title: string;
  instruction: string;
  complete: boolean;
  amounts: string;
  inWallet?: boolean;
  activity: { status: string; attention: boolean; cancelled: boolean; loading: boolean };
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const heading = useId();
  if (inWallet) {
    if (activity.loading) return <p role="status">Checking your payment…</p>;
    return (
      <PaymentActivity
        title={complete ? "Exchange receipt" : "Payment details"}
        status={activity.status}
        detail={
          complete
            ? "View receipt" + (amounts ? " · " + amounts.replace(/^Your total · /, "") : "")
            : activity.cancelled
              ? "View details"
              : amounts || "View payment"
        }
        success={complete}
        attention={activity.attention}
        finished={complete || activity.cancelled}
      >
        <div className="personal-checkout payment-sheet-body">{children}</div>
      </PaymentActivity>
    );
  }
  return (
    <>
      <section className="payment-panel-summary" aria-labelledby={heading}>
        <div>
          <h2 id={heading}>{title}</h2>
          <p>{instruction}</p>
          {amounts && <span className="payment-summary-amount">{amounts}</span>}
        </div>
        <Action primary aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {complete ? "View receipts" : "Review payments"}
        </Action>
      </section>
      {open && (
        <WalletDialog
          title={complete ? "Exchange receipt" : "Payment details"}
          sheet
          onClose={() => setOpen(false)}
        >
          <div className="personal-checkout payment-sheet-body">{children}</div>
        </WalletDialog>
      )}
    </>
  );
}
