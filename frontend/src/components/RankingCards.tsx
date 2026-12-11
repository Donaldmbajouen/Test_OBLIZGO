import type { ClientRow } from "../api";
import {
  aliasesText,
  formatAmount,
  formatDateTime,
  formatNumber,
  formatOptionalPercent,
  formatPercent,
} from "../format";
import type { CSSProperties } from "react";
import { barWidth } from "../insights";
import ChangeBadge from "./ChangeBadge";
import WalletBar from "./WalletBar";

/** Classement sous forme de cartes (affichées sous 1024 px, sans défilement horizontal). */
export default function RankingCards({ clients, compared }: { clients: ClientRow[]; compared: boolean }) {
  const maxPct = clients[0]?.share_pct ?? 0;
  return (
    <ol className="ranking-cards">
      {clients.map((row, index) => {
        const aliases = aliasesText(row);
        const bar = { "--w": `${barWidth(row.share_pct, maxPct)}%`, "--i": index } as CSSProperties;
        return (
          <li className="client-card" key={row.client} style={bar}>
            <div className="client-card-head">
              <span className="rank">{row.rank}</span>
              <span className="client-name">{row.client}</span>
              <span className="client-amount">
                {formatAmount(row.amount)} <ChangeBadge pct={row.amount_change_pct} compared={compared} />
              </span>
            </div>
            {aliases && <div className="aliases">{aliases}</div>}
            <WalletBar row={row} />
            <p className="client-card-details">
              <span>{formatPercent(row.share_pct)} du total</span>
              <span>{formatNumber(row.transactions)} transactions</span>
              <span>Succès {formatOptionalPercent(row.success_rate_pct)}</span>
              <span>Moyenne {formatAmount(row.average_amount)}</span>
              <span>Dernière : {formatDateTime(row.last_transaction)}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
