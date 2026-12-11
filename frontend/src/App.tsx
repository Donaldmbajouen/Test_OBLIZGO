import { useEffect, useState } from "react";
import { fetchMeta, type Meta, type PeriodName } from "./api";
import { dayOf, describeRange } from "./format";
import { readQuery, writeQuery, type Query } from "./query";
import { useTopClients } from "./useTopClients";
import AppHeader from "./components/AppHeader";
import Concentration from "./components/Concentration";
import PaymentSplit from "./components/PaymentSplit";
import PeriodSelector from "./components/PeriodSelector";
import RankingCards from "./components/RankingCards";
import RankingTable from "./components/RankingTable";
import StatusBanner from "./components/StatusBanner";
import SummaryCards from "./components/SummaryCards";

export default function App() {
  const [query, setQuery] = useState<Query>(readQuery);
  const [meta, setMeta] = useState<Meta | null>(null);
  const { state, retry } = useTopClients(query);

  // L'URL reflète toujours la vue courante.
  useEffect(() => writeQuery(query), [query]);

  // Les métadonnées servent au sous-titre, au badge et aux bornes des dates. Si elles échouent,
  // l'erreur est déjà visible via le classement : on les ignore ici.
  useEffect(() => {
    const controller = new AbortController();
    fetchMeta(query.referenceDate, controller.signal)
      .then(setMeta)
      .catch(() => undefined);
    return () => controller.abort();
  }, [query.referenceDate]);

  const setPeriod = (period: PeriodName) => setQuery((q) => ({ ...q, period }));

  return (
    <>
      <AppHeader
        coverageStart={meta?.coverage_start ?? null}
        coverageEnd={meta?.coverage_end ?? null}
        referenceDate={meta?.reference_date_active ? meta.reference_date : null}
      />

      <main className="shell page">
        <PeriodSelector
          period={query.period}
          limit={query.limit}
          start={query.start}
          end={query.end}
          minDate={meta?.coverage_start ? dayOf(meta.coverage_start) : undefined}
          maxDate={meta?.coverage_end ? dayOf(meta.coverage_end) : undefined}
          onPeriodChange={setPeriod}
          onLimitChange={(limit) => setQuery((q) => ({ ...q, limit }))}
          onApplyCustom={(start, end) => setQuery((q) => ({ ...q, period: "custom", start, end }))}
        />

        <div aria-live="polite" aria-busy={state.status === "loading"}>
          {state.status === "idle" && (
            <StatusBanner variant="info">Choisissez une date de début et une date de fin, puis cliquez sur Appliquer.</StatusBanner>
          )}

          {state.status === "loading" && <Skeleton />}

          {state.status === "error" && (
            <StatusBanner variant="error" action={{ label: "Réessayer", onClick: retry }}>
              {state.error.status === 503 ? (
                <>
                  <strong>Données non chargées, voir le README.</strong>
                  <br />
                  {state.error.message.replace(/^Données non chargées\s*:\s*/, "")}
                </>
              ) : (
                state.error.message
              )}
            </StatusBanner>
          )}

          {state.status === "success" && (
            <>
              <div className="range">
                <p className="range-main">Plage analysée : {describeRange(state.data.period.start, state.data.period.end)}</p>
                {state.data.comparison && (
                  <p className="range-previous">
                    Comparé à : {describeRange(state.data.comparison.previous_start, state.data.comparison.previous_end)}
                  </p>
                )}
              </div>
              {state.data.period.is_partial && (
                <StatusBanner variant="info">Journée en cours : données partielles.</StatusBanner>
              )}
              {state.data.period.coverage_warning && (
                <StatusBanner variant="warning">{state.data.period.coverage_warning}</StatusBanner>
              )}

              <SummaryCards totals={state.data.totals} limit={query.limit} comparison={state.data.comparison} />

              {state.data.clients.length === 0 ? (
                <div className="empty">
                  <p>Aucune transaction réussie sur cette période.</p>
                  <p className="empty-hint">Essayez une autre période.</p>
                </div>
              ) : (
                <>
                  <div className="insights">
                    <Concentration clients={state.data.clients} totals={state.data.totals} />
                    <PaymentSplit clients={state.data.clients} />
                  </div>

                  <section className="ranking" aria-labelledby="ranking-title">
                    <div className="ranking-head">
                      <h2 id="ranking-title">Classement</h2>
                      <p>
                        {state.data.totals.active_clients > query.limit
                          ? `Top ${query.limit} sur ${state.data.totals.active_clients} clients actifs`
                          : `${state.data.totals.active_clients} clients actifs`}
                      </p>
                    </div>
                    <RankingTable clients={state.data.clients} compared={state.data.comparison !== null} />
                    <RankingCards clients={state.data.clients} compared={state.data.comparison !== null} />
                  </section>
                </>
              )}
            </>
          )}
        </div>

        <footer className="footer">
          Montants en FCFA : volumes encaissés (statut Success), pas des revenus. Dates et heures de Douala.
        </footer>
      </main>
    </>
  );
}

/** Squelette affiché pendant le chargement. */
function Skeleton() {
  return (
    <div className="skeleton-block" aria-label="Chargement en cours">
      <div className="skeleton skeleton-kpis" />
      <div className="skeleton skeleton-insights" />
      <div className="skeleton skeleton-table" />
    </div>
  );
}
