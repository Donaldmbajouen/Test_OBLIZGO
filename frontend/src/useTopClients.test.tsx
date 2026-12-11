import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchTopClients, type TopClients } from "./api";
import type { Query } from "./query";
import { deferred } from "./test/fetchMock";
import { makeTopClients } from "./test/fixtures";
import { useTopClients } from "./useTopClients";

// On remplace seulement fetchTopClients : ApiError reste le vrai.
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  fetchTopClients: vi.fn(),
}));

const fetchMock = vi.mocked(fetchTopClients);
const query = (over: Partial<Query> = {}): Query => ({
  period: "last_28_days",
  limit: 10,
  start: "",
  end: "",
  referenceDate: null,
  ...over,
});

beforeEach(() => fetchMock.mockReset());

describe("useTopClients", () => {
  it("passe de chargement à succès", async () => {
    fetchMock.mockResolvedValue(makeTopClients());
    const { result } = renderHook(() => useTopClients(query()));
    expect(result.current.state.status).toBe("loading");
    await waitFor(() => expect(result.current.state.status).toBe("success"));
    expect(fetchMock).toHaveBeenCalledWith(
      { period: "last_28_days", limit: 10, start: "", end: "", referenceDate: null },
      expect.any(AbortSignal),
    );
  });

  it("expose l'erreur de l'API", async () => {
    fetchMock.mockRejectedValueOnce(new ApiError(503, "Données non chargées"));
    const { result } = renderHook(() => useTopClients(query()));
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect(fetchMock).toHaveBeenCalledTimes(1); // pas de relance automatique
    expect(result.current.state).toMatchObject({ error: { status: 503, message: "Données non chargées" } });
  });

  it("enveloppe une erreur inattendue dans une ApiError", async () => {
    fetchMock.mockRejectedValueOnce(new Error("boum"));
    const { result } = renderHook(() => useTopClients(query()));
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect((result.current.state as { error: ApiError }).error).toBeInstanceOf(ApiError);
  });

  it("ne demande rien pour une période personnalisée sans dates", () => {
    const { result } = renderHook(() => useTopClients(query({ period: "custom" })));
    expect(result.current.state.status).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("transmet les dates d'une période personnalisée complète", async () => {
    fetchMock.mockResolvedValue(makeTopClients());
    renderHook(() => useTopClients(query({ period: "custom", start: "2026-11-01", end: "2026-11-30" })));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toMatchObject({ period: "custom", start: "2026-11-01", end: "2026-11-30" });
  });

  it("n'envoie pas les dates quand la période n'est pas personnalisée", async () => {
    fetchMock.mockResolvedValue(makeTopClients());
    renderHook(() => useTopClients(query({ period: "yesterday", start: "2026-11-01", end: "2026-11-30" })));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toMatchObject({ period: "yesterday", start: "", end: "" });
  });

  it("annule la requête en vol quand la période change", async () => {
    const first = deferred<TopClients>();
    const second = deferred<TopClients>();
    fetchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const { result, rerender } = renderHook(({ q }) => useTopClients(q), { initialProps: { q: query() } });
    const firstSignal = fetchMock.mock.calls[0][1] as AbortSignal;
    expect(firstSignal.aborted).toBe(false);

    rerender({ q: query({ period: "yesterday" }) });
    expect(firstSignal.aborted).toBe(true); // la première requête est annulée

    // Même si la vieille réponse arrive après coup, elle ne remplace pas la nouvelle.
    await act(async () => {
      second.resolve(makeTopClients({ generated_at: "NOUVELLE" }));
      first.resolve(makeTopClients({ generated_at: "VIEILLE" }));
    });
    await waitFor(() => expect(result.current.state.status).toBe("success"));
    expect((result.current.state as { data: TopClients }).data.generated_at).toBe("NOUVELLE");
  });

  it("ignore l'erreur d'une requête annulée", async () => {
    const first = deferred<TopClients>();
    fetchMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce(makeTopClients());
    const { result, rerender } = renderHook(({ q }) => useTopClients(q), { initialProps: { q: query() } });
    rerender({ q: query({ limit: 20 }) });
    await act(async () => first.reject(new DOMException("annulé", "AbortError")));
    await waitFor(() => expect(result.current.state.status).toBe("success"));
  });

  it("relance la requête avec retry()", async () => {
    fetchMock.mockRejectedValueOnce(new ApiError(0, "Impossible de joindre le serveur.")).mockResolvedValueOnce(makeTopClients());
    const { result } = renderHook(() => useTopClients(query()));
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state.status).toBe("success"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
