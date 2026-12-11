// Calculs d'affichage pour les deux panneaux d'analyse. Ils portent sur les clients affichés (top N).

import type { ClientRow } from "./api";

export interface PaymentSplit {
  orange: number;
  mtn: number;
  total: number;
  orangePct: number;
  mtnPct: number;
}

/** Montants encaissés par Orange Money et MTN MoMo, additionnés sur les clients affichés. */
export function paymentSplit(clients: ClientRow[]): PaymentSplit {
  const orange = clients.reduce((sum, c) => sum + c.orange_money_amount, 0);
  const mtn = clients.reduce((sum, c) => sum + c.mtn_momo_amount, 0);
  const total = orange + mtn;
  const orangePct = total > 0 ? (orange / total) * 100 : 0;
  return { orange, mtn, total, orangePct, mtnPct: total > 0 ? 100 - orangePct : 0 };
}

export interface Concentration {
  top3: number; // part des trois premiers clients (% du montant total de la période)
  rest: number; // part des clients du rang 4 au dernier affiché
  others: number; // part de tous les autres clients
}

/** Répartition du montant total entre le podium, le reste du classement affiché et les autres clients. */
export function concentration(clients: ClientRow[], topSharePct: number): Concentration {
  const top3 = Math.min(
    clients.slice(0, 3).reduce((sum, c) => sum + c.share_pct, 0),
    topSharePct,
  );
  return { top3, rest: Math.max(0, topSharePct - top3), others: Math.max(0, 100 - topSharePct) };
}

/** Largeur (en %) de la barre de fond d'une ligne : proportionnelle à la part, le n°1 occupe 94 % de la ligne. */
export function barWidth(sharePct: number, maxSharePct: number): number {
  return maxSharePct > 0 ? (sharePct / maxSharePct) * 94 : 0;
}
