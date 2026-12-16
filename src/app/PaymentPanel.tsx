import { useId, useState, type ReactNode } from "react";
import { Action } from "../design/system";
import { WalletDialog } from "./WalletDialog";
import "./trade-surfaces.css";

export function PaymentPanel({ title, instruction, complete, amounts, inWallet, children }: {
  title: string;
  instruction: string;
  complete: boolean;
  amounts: string;
  inWallet?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!!inWallet);
  const heading = useId();
  return <>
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
    {open && <WalletDialog title={complete ? "Exchange receipt" : "Payment details"} sheet onClose={() => setOpen(false)}>
      <div className="personal-checkout payment-sheet-body">{children}</div>
    </WalletDialog>}
  </>;
}
