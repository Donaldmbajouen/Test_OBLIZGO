import { useEffect, useState } from "react";
import { ApiError, fetchTopClients, type TopClients } from "./api";
import type { Query } from "./query";

export type TopClientsState =
  | { status: "idle" } // période personnalisée sans dates : rien à demander
  | { status: "loading" }
  | { status: "success"; data: TopClients }
  | { status: "error"; error: ApiError };

/** Charge le classement à chaque changement de requête ; la requête précédente est annulée. */
export function useTopClients(query: Query) {
  const [state, setState] = useState<TopClientsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0); // incrémenté par « Réessayer »

  const { period, limit, referenceDate } = query;
  // start et end ne comptent que pour la période personnalisée.
  const start = period === "custom" ? query.start : "";
  const end = period === "custom" ? query.end : "";

  useEffect(() => {
    if (period === "custom" && !(start && end)) {
      setState({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchTopClients({ period, limit, start, end, referenceDate }, controller.signal)
      .then((data) => {
        // Une réponse qui arrive après un changement de période ne doit pas écraser la nouvelle vue.
        if (!controller.signal.aborted) setState({ status: "success", data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return; // changement de période : on ignore
        setState({ status: "error", error: error instanceof ApiError ? error : new ApiError(0, String(error)) });
      });
    return () => controller.abort();
  }, [period, limit, start, end, referenceDate, attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}
