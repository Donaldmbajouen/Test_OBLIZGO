import { dayOf, formatDay } from "../format";
import ThemeToggle from "./ThemeToggle";

interface Props {
  coverageStart: string | null;
  coverageEnd: string | null;
  referenceDate: string | null; // renseignée seulement si elle est forcée
}

/** Barre du haut : identité, couverture des données, date de référence, thème. */
export default function AppHeader({ coverageStart, coverageEnd, referenceDate }: Props) {
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <svg className="logo" viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="currentColor" />
          <rect x="7" y="17" width="4.5" height="8" rx="1.2" fill="var(--logo-bar)" />
          <rect x="13.75" y="12" width="4.5" height="13" rx="1.2" fill="var(--logo-bar)" />
          <rect x="20.5" y="7" width="4.5" height="18" rx="1.2" fill="var(--logo-bar)" />
        </svg>
        <div className="topbar-title">
          <h1>Top clients</h1>
          {coverageStart && coverageEnd && (
            <p>
              Données du {formatDay(dayOf(coverageStart))} au {formatDay(dayOf(coverageEnd))}
            </p>
          )}
        </div>
        {referenceDate && <p className="badge">Date de référence : {formatDay(referenceDate)}</p>}
        <ThemeToggle />
      </div>
    </header>
  );
}
