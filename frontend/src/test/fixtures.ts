// Jeux de données de test, calqués sur les vraies réponses de l'API.

import type { ClientRow, Meta, TopClients } from "../api";

export const makeMeta = (over: Partial<Meta> = {}): Meta => ({
  coverage_start: "2026-01-01T00:47:06+01:00",
  coverage_end: "2026-12-11T09:24:38+01:00",
  success_transactions: 130253,
  clients: 373,
  timezone: "Africa/Douala",
  reference_date: "2026-12-11",
  reference_date_active: false,
  ...over,
});

export const makeClient = (over: Partial<ClientRow> = {}): ClientRow => ({
  rank: 1,
  client: "DINOSAT",
  aliases: ["68 - DINOSAT", "DINOSAT"],
  amount: 873000,
  share_pct: 2.13,
  transactions: 325,
  attempts: 384,
  success_rate_pct: 84.64,
  average_amount: 2686,
  amount_change_pct: 8.41,
  orange_money_amount: 227900,
  mtn_momo_amount: 645100,
  last_transaction: "2026-12-10T18:22:43+01:00",
  ...over,
});

export const makeTopClients = (over: Partial<TopClients> = {}): TopClients => ({
  period: {
    start: "2026-11-13T00:00:00+01:00",
    end: "2026-12-11T00:00:00+01:00",
    label: "Last 28 days",
    is_partial: false,
    coverage_warning: null,
  },
  totals: { total_amount: 41003118, transactions: 10729, active_clients: 271, top_share_pct: 21.04 },
  clients: [
    makeClient({
      rank: 1,
      client: "MBAPPE CABLE",
      aliases: ["147 - MBAPPE CABLE", "MBAPPE CABLE"],
      amount: 1995500,
      share_pct: 4.87,
      transactions: 124,
      average_amount: 16093,
      success_rate_pct: 87.94,
      amount_change_pct: -0.23,
    }),
    makeClient({ rank: 2 }),
  ],
  comparison: {
    previous_start: "2026-10-16T00:00:00+01:00",
    previous_end: "2026-11-13T00:00:00+01:00",
    previous_total_amount: 41273294,
    total_amount_change_pct: -0.65,
  },
  generated_at: "2026-12-11T10:00:00+01:00",
  ...over,
});
