// Formatage fr-FR (Intl). Les dates de l'API sont en heure de Douala (ex. 2026-11-13T00:00:00+01:00).

import type { ClientRow } from "./api";

const TIMEZONE = "Africa/Douala";

const numberFormat = new Intl.NumberFormat("fr-FR");
const percentFormat = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
// Un jour "YYYY-MM-DD" est affiché en UTC : aucune conversion de fuseau ne peut le décaler.
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIMEZONE,
});
const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIMEZONE,
});

export const formatNumber = (value: number) => numberFormat.format(value);
/** 1995500 -> "1 995 500 FCFA" (espace insécable avant FCFA). */
export const formatAmount = (value: number) => `${numberFormat.format(value)} FCFA`;
/** 4.87 -> "4,87 %" (l'API renvoie déjà un pourcentage). */
export const formatPercent = (value: number) => percentFormat.format(value / 100);

/** Pourcentage nullable : "–" quand il n'y a rien à afficher. */
export const formatOptionalPercent = (value: number | null) => (value === null ? "–" : formatPercent(value));

/** "2026-11-13" -> "13/11/2026". */
export function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return dayFormat.format(new Date(Date.UTC(year, month - 1, date)));
}

export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));

/** Jour (YYYY-MM-DD) d'une date ISO de l'API : on lit directement le texte, sans conversion. */
export const dayOf = (iso: string) => iso.slice(0, 10);

const isMidnight = (iso: string) => iso.slice(11, 19) === "00:00:00";

/** Dernier jour inclus d'un intervalle [début, fin) : la veille de `fin` si `fin` tombe à minuit. */
export function lastIncludedDay(endIso: string): string {
  const day = dayOf(endIso);
  if (!isMidnight(endIso)) return day;
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date - 1)).toISOString().slice(0, 10);
}

/** Décrit un intervalle [début, fin) de l'API : "du 13/11/2026 au 10/12/2026 inclus". */
export function describeRange(startIso: string, endIso: string): string {
  const first = dayOf(startIso);
  const last = lastIncludedDay(endIso);
  if (!isMidnight(endIso)) {
    // « Aujourd'hui » sans date de référence : la plage s'arrête à l'heure courante.
    return `le ${formatDay(first)}, de 00:00 à ${timeFormat.format(new Date(endIso))}`;
  }
  if (first === last) return `le ${formatDay(first)}`;
  return `du ${formatDay(first)} au ${formatDay(last)} inclus`;
}

/** Variation en %, avec signe : 12.34 -> "+12,34 %", -5 -> "-5,00 %". */
export const formatChange = (pct: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(pct / 100);

/** Appellations regroupées, ex. "68 - DINOSAT, DINOSAT" ; null s'il n'y a rien à ajouter au nom. */
export function aliasesText(row: ClientRow): string | null {
  const onlyName = row.aliases.length === 1 && row.aliases[0].toUpperCase() === row.client;
  return onlyName || row.aliases.length === 0 ? null : row.aliases.join(", ");
}
