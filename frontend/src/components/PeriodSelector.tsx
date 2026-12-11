import { useState, type FormEvent } from "react";
import type { PeriodName } from "../api";
import { LIMITS, PERIODS } from "../query";

interface Props {
  period: PeriodName;
  limit: number;
  start: string; // plage personnalisée déjà appliquée
  end: string;
  minDate?: string; // bornes issues de /api/meta (YYYY-MM-DD)
  maxDate?: string;
  onPeriodChange: (period: PeriodName) => void;
  onLimitChange: (limit: number) => void;
  onApplyCustom: (start: string, end: string) => void;
}

/** Boutons de période, dates de la période personnalisée et taille du classement. */
export default function PeriodSelector({
  period,
  limit,
  start,
  end,
  minDate,
  maxDate,
  onPeriodChange,
  onLimitChange,
  onApplyCustom,
}: Props) {
  // Dates en cours de saisie : l'API n'est appelée qu'au clic sur « Appliquer ».
  const [draftStart, setDraftStart] = useState(start);
  const [draftEnd, setDraftEnd] = useState(end);

  const reversed = draftStart !== "" && draftEnd !== "" && draftStart > draftEnd;
  const canApply = draftStart !== "" && draftEnd !== "" && !reversed;

  function apply(event: FormEvent) {
    event.preventDefault();
    if (canApply) onApplyCustom(draftStart, draftEnd);
  }

  return (
    <section className="toolbar" aria-label="Choix de la période">
      <div className="segmented" role="group" aria-label="Période">
        {PERIODS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segment"
            aria-pressed={period === option.value}
            onClick={() => onPeriodChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {period === "custom" && (
        <form className="custom-range" onSubmit={apply}>
          <label>
            Début
            <input
              type="date"
              value={draftStart}
              min={minDate}
              max={maxDate}
              onChange={(e) => setDraftStart(e.target.value)}
            />
          </label>
          <label>
            Fin
            <input
              type="date"
              value={draftEnd}
              min={minDate}
              max={maxDate}
              onChange={(e) => setDraftEnd(e.target.value)}
            />
          </label>
          <button type="submit" className="button button-primary" disabled={!canApply}>
            Appliquer
          </button>
          {reversed && (
            <p className="field-error" role="alert">
              La date de début doit être antérieure ou égale à la date de fin.
            </p>
          )}
        </form>
      )}

      <label className="limit">
        Afficher
        <select value={limit} onChange={(e) => onLimitChange(Number(e.target.value))}>
          {LIMITS.map((n) => (
            <option key={n} value={n}>
              Top {n}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
