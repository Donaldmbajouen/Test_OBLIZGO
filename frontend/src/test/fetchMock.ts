// Faux fetch pour les tests : répond selon l'URL et mémorise les appels.

import { vi } from "vitest";

export type Handler = (url: string) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>;

/** Installe un faux fetch global. `routes` associe un début d'URL (ex. "/api/meta") à un gestionnaire. */
export function stubFetch(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    const key = Object.keys(routes).find((prefix) => url.startsWith(prefix));
    if (!key) throw new Error(`Appel inattendu : ${url}`);
    const { status = 200, body } = await routes[key](url);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** URLs appelées, dans l'ordre. */
export const calledUrls = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map((call) => String(call[0]));

/** Promesse résolue à la main, pour contrôler l'ordre des réponses. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
