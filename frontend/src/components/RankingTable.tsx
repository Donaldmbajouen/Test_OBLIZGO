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

/** Classement sous forme de tableau (affiché à partir de 1024 px). */
export default function RankingTable({ clients, compared }: { clients: ClientRow[]; compared: boolean }) {
  const maxPct = clients[0]?.share_pct ?? 0;
  return (
    <table className="ranking-table">
      <caption className="sr-only">Classement des clients par montant encaissé</caption>
      <thead>
        <tr>
          <th scope="col">Rang</th>
          <th scope="col">Client</th>
          <th scope="col" className="num">Montant</th>
          <th scope="col" className="num">Part</th>
          <th scope="col" className="num">Transactions</th>
          <th scope="col" className="num">Taux de succès</th>
          <th scope="col" className="num">Montant moyen</th>
          <th scope="col">
            <span className="legend-orange">Orange</span> / <span className="legend-mtn">MTN</span>
          </th>
          <th scope="col">Dernière transaction</th>
        </tr>
      </thead>
      <tbody>
        {clients.map((row, index) => {
          const aliases = aliasesText(row);
          // La barre de part est dessinée en fond de ligne (voir index.css).
          const bar = { "--w": `${barWidth(row.share_pct, maxPct)}%`, "--i": index } as CSSProperties;
          return (
            <tr key={row.client} style={bar}>
              <td className="rank">{row.rank}</td>
              <td>
                <div className="client-name">{row.client}</div>
                {aliases && <div className="aliases">{aliases}</div>}
              </td>
              <td className="num strong">
                {formatAmount(row.amount)}
                <div>
                  <ChangeBadge pct={row.amount_change_pct} compared={compared} />
                </div>
              </td>
              <td className="num">{formatPercent(row.share_pct)}</td>
              <td className="num">{formatNumber(row.transactions)}</td>
              <td className="num" title={`${row.transactions} réussies sur ${row.attempts} tentatives`}>
                {formatOptionalPercent(row.success_rate_pct)}
              </td>
              <td className="num">{formatAmount(row.average_amount)}</td>
              <td>
                <WalletBar row={row} />
              </td>
              <td>{formatDateTime(row.last_transaction)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
