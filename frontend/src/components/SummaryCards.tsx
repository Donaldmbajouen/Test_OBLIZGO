import type { Comparison, Totals } from "../api";
import { formatAmount, formatNumber, formatPercent } from "../format";
import ChangeBadge from "./ChangeBadge";

interface Props {
  totals: Totals;
  limit: number;
  comparison: Comparison | null;
}

/** Bande d'indicateurs : le montant total en grand, les trois autres à côté. */
export default function SummaryCards({ totals, limit, comparison }: Props) {
  return (
    <dl className="kpis">
      <div className="card kpi kpi-main">
        <dt>Montant total encaissé</dt>
        <dd>{formatAmount(totals.total_amount)}</dd>
        {comparison && (
          <p className="kpi-note">
            <ChangeBadge pct={comparison.total_amount_change_pct} compared newLabel="–" /> vs période précédente
          </p>
        )}
      </div>
      <div className="card kpi">
        <dt>Transactions</dt>
        <dd>{formatNumber(totals.transactions)}</dd>
      </div>
      <div className="card kpi">
        <dt>Clients actifs</dt>
        <dd>{formatNumber(totals.active_clients)}</dd>
      </div>
      <div className="card kpi">
        <dt>Part du top {limit}</dt>
        <dd>{formatPercent(totals.top_share_pct)}</dd>
      </div>
    </dl>
  );
}
