import type { ClientRow } from "../api";
import { formatAmount, formatPercent } from "../format";
import { paymentSplit } from "../insights";

/** Orange Money contre MTN MoMo, sur les clients affichés. */
export default function PaymentSplit({ clients }: { clients: ClientRow[] }) {
  const split = paymentSplit(clients);
  if (split.total === 0) return null;
  const rows = [
    { key: "orange", label: "Orange Money", amount: split.orange, pct: split.orangePct, className: "seg-orange" },
    { key: "mtn", label: "MTN MoMo", amount: split.mtn, pct: split.mtnPct, className: "seg-mtn" },
  ];
  const summary = rows.map((r) => `${r.label} ${formatPercent(r.pct)}`).join(", ");

  return (
    <section className="insight" aria-labelledby="payment-title">
      <h2 id="payment-title">Moyens de paiement</h2>
      <p className="insight-sub">Montants encaissés par les {clients.length} clients affichés</p>
      <div className="stack" role="img" aria-label={summary}>
        {rows.map((r) => (
          <span key={r.key} className={r.className} style={{ width: `${r.pct}%` }} />
        ))}
      </div>
      <ul className="legend">
        {rows.map((r) => (
          <li key={r.key}>
            <span className={`dot ${r.className}`} aria-hidden="true" />
            <span className="legend-label">{r.label}</span>
            <span className="legend-value">
              {formatAmount(r.amount)} <span className="legend-pct">{formatPercent(r.pct)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
