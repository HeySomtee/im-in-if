import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Lot, Order } from "../matching/model.ts";
export function Button({
  kind = "plain",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "plain" | "accent" }) {
  return (
    <button
      className={"button " + kind + " " + className}
      type="button"
      {...props}
    />
  );
}
export function Mark() {
  return (
    <span className="mark" aria-hidden="true">
      i<span>f</span>
    </span>
  );
}
export function Wordmark() {
  return (
    <span className="wordmark">
      <Mark /> I’m In If
    </span>
  );
}
export function Lots({ items }: { items: Lot[] }) {
  return (
    <>
      {items.map((l, i) => (
        <span key={l.resource}>
          {i > 0 ? " + " : ""}
          <b>{l.quantity.toLocaleString()}</b> {l.resource}
        </span>
      ))}
    </>
  );
}
export function OfferCard({
  order,
  children,
}: {
  order: Order;
  children?: ReactNode;
}) {
  return (
    <article className="offer">
      <div className="cardTop">
        <span className="kicker">IF</span>
        {children}
      </div>
      <h3>{order.name}</h3>
      <dl>
        <dt>Gives up to</dt>
        <dd>
          <Lots items={order.give} />
        </dd>
        <dt>Needs</dt>
        <dd>
          <Lots items={order.need} />
        </dd>
      </dl>
      {(order.from || order.until) && (
        <small>
          {order.from
            ? "From " + new Date(order.from).toLocaleString() + " "
            : ""}
          {order.until ? "Until " + new Date(order.until).toLocaleString() : ""}
        </small>
      )}
    </article>
  );
}
