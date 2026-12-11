import { describe, expect, it, vi } from "vitest";
import { ApiError, fetchMeta, fetchTopClients } from "./api";
import { calledUrls, stubFetch } from "./test/fetchMock";
import { makeMeta, makeTopClients } from "./test/fixtures";

describe("fetchTopClients", () => {
  it("appelle /api/top-clients avec la période et la taille", async () => {
    const fetchMock = stubFetch({ "/api/top-clients": () => ({ body: makeTopClients() }) });
    const result = await fetchTopClients({ period: "last_28_days", limit: 10 });
    expect(calledUrls(fetchMock)).toEqual(["/api/top-clients?period=last_28_days&limit=10"]);
    expect(result.clients).toHaveLength(2);
  });

  it("ajoute start et end seulement pour la période personnalisée", async () => {
    const fetchMock = stubFetch({ "/api/top-clients": () => ({ body: makeTopClients() }) });
    await fetchTopClients({ period: "custom", limit: 20, start: "2026-11-01", end: "2026-11-30" });
    await fetchTopClients({ period: "yesterday", limit: 20, start: "2026-11-01", end: "2026-11-30" });
    expect(calledUrls(fetchMock)).toEqual([
      "/api/top-clients?period=custom&limit=20&start=2026-11-01&end=2026-11-30",
      "/api/top-clients?period=yesterday&limit=20",
    ]);
  });

  it("transmet la date de référence", async () => {
    const fetchMock = stubFetch({ "/api/top-clients": () => ({ body: makeTopClients() }) });
    await fetchTopClients({ period: "today", limit: 10, referenceDate: "2026-12-11" });
    expect(calledUrls(fetchMock)[0]).toBe("/api/top-clients?period=today&limit=10&reference_date=2026-12-11");
  });

  it("transmet le signal d'annulation à fetch", async () => {
    const fetchMock = stubFetch({ "/api/top-clients": () => ({ body: makeTopClients() }) });
    const controller = new AbortController();
    await fetchTopClients({ period: "today", limit: 10 }, controller.signal);
    expect(fetchMock.mock.calls[0][1]).toEqual({ signal: controller.signal });
  });
});

describe("fetchMeta", () => {
  it("appelle /api/meta, avec la date de référence si elle existe", async () => {
    const fetchMock = stubFetch({ "/api/meta": () => ({ body: makeMeta() }) });
    await fetchMeta();
    await fetchMeta("2026-12-11");
    expect(calledUrls(fetchMock)).toEqual(["/api/meta", "/api/meta?reference_date=2026-12-11"]);
  });
});

describe("erreurs", () => {
  it("transforme une erreur de l'API en ApiError avec son message", async () => {
    stubFetch({ "/api/top-clients": () => ({ status: 422, body: { detail: "La date de début doit être antérieure." } }) });
    const error = await fetchTopClients({ period: "custom", limit: 10 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, message: "La date de début doit être antérieure." });
  });

  it("garde le code 503 pour que l'écran affiche le message dédié", async () => {
    stubFetch({ "/api/top-clients": () => ({ status: 503, body: { detail: "Données non chargées : absent." } }) });
    await expect(fetchTopClients({ period: "today", limit: 10 })).rejects.toMatchObject({ status: 503 });
  });

  it("fabrique un message quand la réponse d'erreur n'est pas du JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>oups</html>", { status: 502 })));
    await expect(fetchTopClients({ period: "today", limit: 10 })).rejects.toMatchObject({
      status: 502,
      message: "Erreur 502",
    });
  });

  it("signale un serveur injoignable avec le statut 0", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(fetchTopClients({ period: "today", limit: 10 })).rejects.toMatchObject({
      status: 0,
      message: "Impossible de joindre le serveur.",
    });
  });

  it("laisse passer l'annulation volontaire telle quelle (ce n'est pas une erreur serveur)", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("annulé", "AbortError"))));
    const error = await fetchTopClients({ period: "today", limit: 10 }, controller.signal).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as DOMException).name).toBe("AbortError");
  });
});
