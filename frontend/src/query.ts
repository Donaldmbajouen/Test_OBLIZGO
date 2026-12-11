// Période choisie <-> paramètres d'URL (?period=last_28_days&limit=10), pour qu'un lien ou un
// rechargement conserve la vue.

import type { PeriodName } from "./api";

export const PERIODS: { value: PeriodName; label: string }[] = [
  { value: "today", label: "Aujourd'hui" },
  { value: "yesterday", label: "Hier" },
  { value: "last_week", label: "7 derniers jours" },
  { value: "last_28_days", label: "28 derniers jours" },
  { value: "custom", label: "Personnalisée" },
];
export const LIMITS = [10, 20, 50];

export interface Query {
  period: PeriodName;
  limit: number;
  start: string; // plage personnalisée appliquée ("" si aucune)
  end: string;
  referenceDate: string | null; // ?reference_date=YYYY-MM-DD : remplace « aujourd'hui »
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function readQuery(search: string = window.location.search): Query {
  const params = new URLSearchParams(search);
  const period = PERIODS.find((p) => p.value === params.get("period"))?.value ?? "last_28_days";
  const limit = Number(params.get("limit"));
  const date = (name: string) => {
    const value = params.get(name) ?? "";
    return DATE_PATTERN.test(value) ? value : "";
  };
  return {
    period,
    limit: LIMITS.includes(limit) ? limit : 10,
    start: date("start"),
    end: date("end"),
    referenceDate: date("reference_date") || null,
  };
}

/** Met à jour l'URL sans recharger la page ni polluer l'historique. */
export function writeQuery(query: Query): void {
  const params = new URLSearchParams({ period: query.period, limit: String(query.limit) });
  if (query.period === "custom" && query.start && query.end) {
    params.set("start", query.start);
    params.set("end", query.end);
  }
  if (query.referenceDate) params.set("reference_date", query.referenceDate);
  window.history.replaceState(null, "", `?${params}`);
}
