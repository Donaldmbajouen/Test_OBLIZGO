import type { ClientRow, Totals } from "../api";
import { formatPercent } from "../format";
import { concentration } from "../insights";

interface Props {
  clients: ClientRow[];
  totals: Totals;
}

/** Qui pèse quoi dans le montant total : le podium, le reste du classement, les autres clients. */
export default function Concentration({ clients, totals }: Props) {
  const { top3, rest, others } = concentration(clients, totals.top_share_pct);
  const rows = [
    { key: "top3", label: "Les 3 premiers", value: top3, className: "seg-strong" },
    ...(clients.length > 3 ? [{ key: "rest", label: `Rang 4 à ${clients.length}`, value: rest, className: "seg-soft" }] : []),
    { key: "others", label: "Autres clients", value: others, className: "seg-track" },
  ];
  const summary = rows.map((r) => `${r.label} ${formatPercent(r.value)}`).join(", ");

  return (
    <section className="insight" aria-labelledby="concentration-title">
      <h2 id="concentration-title">Concentration</h2>
      <p className="insight-sub">Part du montant total de la période</p>
      <div className="stack" role="img" aria-label={summary}>
        {rows.map((r) => (
          <span key={r.key} className={r.className} style={{ width: `${r.value}%` }} />
        ))}
      </div>
      <ul className="legend">
        {rows.map((r) => (
          <li key={r.key}>
            <span className={`dot ${r.className}`} aria-hidden="true" />
            <span className="legend-label">{r.label}</span>
            <span className="legend-value">{formatPercent(r.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
