import { CKB_RESOURCE, FIT_FEE, SHANNONS_PER_CKB } from "../matching/fee";
import type { Lot } from "../matching/model";
import "./trade-surfaces.css";

const display = (n: number) => (n / SHANNONS_PER_CKB).toLocaleString("en-US", {maximumFractionDigits: 8}) + " CKB";

export function OfferCkbTerms({ lots, side, compact = false }: { lots: Lot[]; side: "give" | "need"; compact?: boolean }) {
  const total = lots.find(lot => lot.resource === CKB_RESOURCE)?.quantity;
  if (!total || !Number.isSafeInteger(total)) return null;
  if (compact) return <small className="offer-cash-note">{side === "need" ? "Net minimum after fees" :
    total > FIT_FEE ? "Up to " + display(total - FIT_FEE) + " after fee on its own" : "Other CKB needed to cover the fee"}</small>;
  return <div className="offer-cash-terms">
    {side === "need" ? <>
      <strong>You receive at least {display(total)}</strong>
      <span>If you are the main CKB recipient, the trade needs {display(total + FIT_FEE)} including the {display(FIT_FEE)} success fee.</span>
    </> : <>
      <strong>{display(total)} total available</strong>
      <span>{total > FIT_FEE ? "On its own, this offer can pay " + display(total - FIT_FEE) + " to a recipient after the " + display(FIT_FEE) + " success fee."
        : "A completed CKB payout also needs " + display(FIT_FEE) + " for the success fee. Other offers can help fund it."}</span>
    </>}
  </div>;
}
