// Petit client fetch. L'URL est relative (/api) : le front et l'API partagent la même origine.

export type PeriodName = "today" | "yesterday" | "last_week" | "last_28_days" | "custom";

export interface Meta {
  coverage_start: string | null;
  coverage_end: string | null;
  success_transactions: number;
  clients: number;
  timezone: string;
  reference_date: string;
  reference_date_active: boolean; // vrai si la date est forcée (paramètre ou REFERENCE_DATE)
}

export interface PeriodInfo {
  start: string; // inclus
  end: string; // exclu
  label: string;
  is_partial: boolean;
  coverage_warning: string | null;
}

export interface Totals {
  total_amount: number;
  transactions: number;
  active_clients: number;
  top_share_pct: number;
}

export interface ClientRow {
  rank: number;
  client: string;
  aliases: string[];
  amount: number;
  share_pct: number;
  transactions: number;
  attempts: number;
  success_rate_pct: number | null;
  average_amount: number;
  amount_change_pct: number | null;
  orange_money_amount: number;
  mtn_momo_amount: number;
  last_transaction: string;
}

export interface Comparison {
  previous_start: string;
  previous_end: string;
  previous_total_amount: number;
  total_amount_change_pct: number | null;
}

export interface TopClients {
  period: PeriodInfo;
  totals: Totals;
  clients: ClientRow[];
  comparison: Comparison | null; // absent pour une période personnalisée
  generated_at: string;
}

export interface TopClientsParams {
  period: PeriodName;
  limit: number;
  start?: string; // utilisés seulement si period = custom
  end?: string;
  referenceDate?: string | null;
}

/** Erreur renvoyée par l'API (`{"detail": "..."}`) ; status = 0 si le serveur est injoignable. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error; // annulation voulue : l'appelant l'ignore
    throw new ApiError(0, "Impossible de joindre le serveur.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string" ? body.detail : `Erreur ${response.status}`;
    throw new ApiError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export function fetchMeta(referenceDate?: string | null, signal?: AbortSignal): Promise<Meta> {
  const query = referenceDate ? `?reference_date=${encodeURIComponent(referenceDate)}` : "";
  return getJson<Meta>(`/meta${query}`, signal);
}

export function fetchTopClients(params: TopClientsParams, signal?: AbortSignal): Promise<TopClients> {
  const query = new URLSearchParams({ period: params.period, limit: String(params.limit) });
  if (params.period === "custom" && params.start && params.end) {
    query.set("start", params.start);
    query.set("end", params.end);
  }
  if (params.referenceDate) query.set("reference_date", params.referenceDate);
  return getJson<TopClients>(`/top-clients?${query}`, signal);
}
