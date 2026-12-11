import type { ClientRow } from "../api";

/** Mini-barre bicolore : part Orange Money / MTN MoMo du montant encaissé par le client. */
export default function WalletBar({ row }: { row: ClientRow }) {
  const total = row.orange_money_amount + row.mtn_momo_amount;
  const orange = total > 0 ? Math.round((row.orange_money_amount / total) * 100) : 0;
  const mtn = total > 0 ? 100 - orange : 0;
  const label = `Orange Money ${orange} %, MTN MoMo ${mtn} %`;
  return (
    <div className="wallet" role="img" aria-label={label} title={label}>
      <div className="wallet-bar" aria-hidden="true">
        <div className="wallet-orange" style={{ width: `${orange}%` }} />
        <div className="wallet-mtn" style={{ width: `${mtn}%` }} />
      </div>
      <div className="wallet-text" aria-hidden="true">
        {orange} % · {mtn} %
      </div>
    </div>
  );
}
