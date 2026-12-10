export function CurrencyNavigation({
  section,
}: {
  section: "rates" | "providers" | "requests";
}) {
  return (
    <nav className="app-tabs currency-tabs" aria-label="Currency desk sections">
      <a href="#market" aria-current={section === "rates" ? "page" : undefined}>
        Market rates
      </a>
      <a
        href="#providers"
        aria-current={section === "providers" ? "page" : undefined}
      >
        Provider IFs
      </a>
      <a
        href="#providers/requests"
        aria-current={section === "requests" ? "page" : undefined}
      >
        Your requests
      </a>
    </nav>
  );
}
