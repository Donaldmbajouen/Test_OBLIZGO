import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App";
import { calledUrls, deferred, stubFetch } from "./test/fetchMock";
import { makeMeta, makeTopClients } from "./test/fixtures";

const norm = (text: string | null) => (text ?? "").replace(/[  ]/g, " ");
const topUrls = (fetchMock: ReturnType<typeof stubFetch>) => calledUrls(fetchMock).filter((u) => u.startsWith("/api/top-clients"));

/** Faux serveur : /api/meta et /api/top-clients renvoient les données données. */
function serve(top = makeTopClients(), meta = makeMeta()) {
  return stubFetch({
    "/api/meta": () => ({ body: meta }),
    "/api/top-clients": () => ({ body: top }),
  });
}

describe("affichage nominal", () => {
  it("affiche le titre, la couverture des données et le classement", async () => {
    serve();
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Top clients" })).toBeInTheDocument();
    expect(await screen.findByText("Données du 01/01/2026 au 11/12/2026")).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("MBAPPE CABLE")).toBeInTheDocument();
    expect(norm(table.textContent)).toContain("1 995 500 FCFA");
  });

  it("affiche un squelette pendant le chargement", async () => {
    const pending = deferred<{ body: unknown }>();
    stubFetch({
      "/api/meta": () => ({ body: makeMeta() }),
      "/api/top-clients": () => pending.promise,
    });
    render(<App />);
    expect(screen.getByLabelText("Chargement en cours")).toBeInTheDocument();
    pending.resolve({ body: makeTopClients() });
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByLabelText("Chargement en cours")).not.toBeInTheDocument();
  });

  it("charge 28 derniers jours par défaut et le montre sur le bon bouton", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    expect(topUrls(fetchMock)).toEqual(["/api/top-clients?period=last_28_days&limit=10"]);
    expect(screen.getByRole("button", { name: "28 derniers jours" })).toHaveAttribute("aria-pressed", "true");
  });

  it("indique la plage réellement calculée, avec la période de comparaison", async () => {
    serve();
    render(<App />);
    expect(await screen.findByText("Plage analysée : du 13/11/2026 au 10/12/2026 inclus")).toBeInTheDocument();
    expect(screen.getByText("Comparé à : du 16/10/2026 au 12/11/2026 inclus")).toBeInTheDocument();
  });

  it("affiche les cartes de totaux", async () => {
    serve();
    render(<App />);
    await screen.findByRole("table");
    expect(norm(screen.getByText("Montant total encaissé").nextElementSibling!.textContent)).toContain("41 003 118 FCFA");
    expect(screen.getByText("Part du top 10")).toBeInTheDocument();
  });

  it("affiche à la fois le tableau et les cartes (le CSS choisit lequel est visible)", async () => {
    serve();
    render(<App />);
    const ranking = await screen.findByRole("region", { name: "Classement" });
    expect(within(ranking).getByRole("table")).toBeInTheDocument();
    expect(within(ranking).getByRole("list")).toBeInTheDocument();
  });

  it("résume la taille du classement par rapport aux clients actifs", async () => {
    serve();
    render(<App />);
    expect(await screen.findByText("Top 10 sur 271 clients actifs")).toBeInTheDocument();
  });

  it("n'annonce pas de « top » quand tous les clients actifs sont affichés", async () => {
    const top = makeTopClients();
    top.totals = { ...top.totals, active_clients: 2 };
    serve(top);
    render(<App />);
    expect(await screen.findByText("2 clients actifs")).toBeInTheDocument();
  });

  it("affiche les deux panneaux d'analyse", async () => {
    serve();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Concentration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Moyens de paiement" })).toBeInTheDocument();
  });

  it("rappelle que les montants sont des volumes encaissés", async () => {
    serve();
    render(<App />);
    expect(await screen.findByText(/volumes encaissés \(statut Success\), pas des revenus/)).toBeInTheDocument();
  });
});

describe("badge de date de référence", () => {
  it("s'affiche quand l'API indique une date forcée", async () => {
    serve(makeTopClients(), makeMeta({ reference_date_active: true, reference_date: "2026-12-11" }));
    render(<App />);
    expect(await screen.findByText("Date de référence : 11/12/2026")).toBeInTheDocument();
  });

  it("n'apparaît pas quand la date est la date réelle", async () => {
    serve(makeTopClients(), makeMeta({ reference_date_active: false }));
    render(<App />);
    await screen.findByText(/Données du/);
    expect(screen.queryByText(/Date de référence/)).not.toBeInTheDocument();
  });

  it("transmet reference_date de l'URL à /api/meta et /api/top-clients", async () => {
    window.history.replaceState(null, "", "/?reference_date=2026-12-11");
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    expect(calledUrls(fetchMock)).toContain("/api/meta?reference_date=2026-12-11");
    expect(topUrls(fetchMock)[0]).toContain("reference_date=2026-12-11");
  });
});

describe("bandeaux", () => {
  it("signale une journée en cours", async () => {
    const top = makeTopClients();
    top.period = { ...top.period, is_partial: true, start: "2026-12-11T00:00:00+01:00", end: "2026-12-11T09:24:00+01:00" };
    serve(top);
    render(<App />);
    expect(await screen.findByText("Journée en cours : données partielles.")).toBeInTheDocument();
    expect(screen.getByText("Plage analysée : le 11/12/2026, de 00:00 à 09:24")).toBeInTheDocument();
  });

  it("ne signale pas de journée partielle pour une période complète", async () => {
    serve();
    render(<App />);
    await screen.findByRole("table");
    expect(screen.queryByText(/données partielles/)).not.toBeInTheDocument();
  });

  it("affiche l'avertissement de couverture envoyé par l'API", async () => {
    const top = makeTopClients();
    top.period = { ...top.period, coverage_warning: "La période demandée dépasse la couverture des données." };
    serve(top);
    render(<App />);
    expect(await screen.findByText("La période demandée dépasse la couverture des données.")).toBeInTheDocument();
  });

  it("n'affiche pas de comparaison pour une période personnalisée", async () => {
    window.history.replaceState(null, "", "/?period=custom&start=2026-11-01&end=2026-11-30");
    serve(makeTopClients({ comparison: null }));
    render(<App />);
    await screen.findByRole("table");
    expect(screen.queryByText(/Comparé à/)).not.toBeInTheDocument();
    expect(screen.queryByText(/vs période précédente/)).not.toBeInTheDocument();
  });
});

describe("états d'erreur et état vide", () => {
  it("affiche un message dédié quand les données ne sont pas chargées (503) et permet de réessayer", async () => {
    let attempts = 0;
    stubFetch({
      "/api/meta": () => ({ status: 503, body: { detail: "Données non chargées : absent." } }),
      "/api/top-clients": () => {
        attempts += 1;
        return attempts === 1
          ? { status: 503, body: { detail: "Données non chargées : Fichier introuvable. Déposez le CSV dans data/." } }
          : { body: makeTopClients() };
      },
    });
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Données non chargées, voir le README.");
    expect(alert).toHaveTextContent("Fichier introuvable. Déposez le CSV dans data/.");
    expect(alert).not.toHaveTextContent("Données non chargées : Données non chargées"); // pas de répétition

    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("affiche le message de l'API pour une autre erreur", async () => {
    stubFetch({
      "/api/meta": () => ({ body: makeMeta() }),
      "/api/top-clients": () => ({ status: 422, body: { detail: "limit : Input should be greater than or equal to 1" } }),
    });
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("limit : Input should be greater than or equal to 1");
  });

  it("indique quand le serveur est injoignable", async () => {
    stubFetch({}); // aucune route : le faux fetch lève une erreur, comme un réseau coupé
    render(<App />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("affiche l'état vide quand il n'y a aucune transaction", async () => {
    serve(
      makeTopClients({
        clients: [],
        totals: { total_amount: 0, transactions: 0, active_clients: 0, top_share_pct: 0 },
        comparison: null,
      }),
    );
    render(<App />);
    expect(await screen.findByText("Aucune transaction réussie sur cette période.")).toBeInTheDocument();
    expect(screen.getByText("Essayez une autre période.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Concentration" })).not.toBeInTheDocument();
    expect(norm(screen.getByText("Montant total encaissé").nextElementSibling!.textContent)).toContain("0 FCFA");
  });
});

describe("changement de période et URL", () => {
  it("change de période, met l'URL à jour et refait la requête", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Hier" }));
    await waitFor(() => expect(topUrls(fetchMock)).toContain("/api/top-clients?period=yesterday&limit=10"));
    expect(window.location.search).toBe("?period=yesterday&limit=10");
    expect(screen.getByRole("button", { name: "Hier" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "28 derniers jours" })).toHaveAttribute("aria-pressed", "false");
  });

  it("change la taille du classement", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    await userEvent.selectOptions(screen.getByLabelText("Afficher"), "20");
    await waitFor(() => expect(topUrls(fetchMock)).toContain("/api/top-clients?period=last_28_days&limit=20"));
    expect(window.location.search).toBe("?period=last_28_days&limit=20");
    expect(await screen.findByText("Part du top 20")).toBeInTheDocument();
  });

  it("reprend la vue décrite par l'URL au chargement (lien partagé, rechargement)", async () => {
    window.history.replaceState(null, "", "/?period=last_week&limit=50");
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    expect(topUrls(fetchMock)).toEqual(["/api/top-clients?period=last_week&limit=50"]);
    expect(screen.getByRole("button", { name: "7 derniers jours" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Afficher")).toHaveValue("50");
  });

  it("annule la requête en vol quand on change de période, et garde la dernière réponse", async () => {
    const first = deferred<{ body: unknown }>();
    let calls = 0;
    const fetchMock = stubFetch({
      "/api/meta": () => ({ body: makeMeta() }),
      "/api/top-clients": () => {
        calls += 1;
        return calls === 1 ? first.promise : { body: makeTopClients({ generated_at: "2026-12-11T10:00:00+01:00" }) };
      },
    });
    render(<App />);
    await waitFor(() => expect(topUrls(fetchMock)).toHaveLength(1));
    const firstSignal = fetchMock.mock.calls.find((c) => String(c[0]).startsWith("/api/top-clients"))![1]!.signal as AbortSignal;

    await userEvent.click(screen.getByRole("button", { name: "Hier" }));
    expect(firstSignal.aborted).toBe(true);

    // La réponse tardive de la première période (qui contient un client différent) ne doit rien changer.
    const stale = makeTopClients();
    stale.clients = [{ ...stale.clients[0], client: "CLIENT PÉRIMÉ" }];
    first.resolve({ body: stale });
    const table = await screen.findByRole("table");
    expect(within(table).queryByText("CLIENT PÉRIMÉ")).not.toBeInTheDocument();
    expect(within(table).getByText("MBAPPE CABLE")).toBeInTheDocument();
  });
});

describe("période personnalisée", () => {
  it("n'appelle pas l'API tant que les dates ne sont pas appliquées", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    const before = topUrls(fetchMock).length;

    await userEvent.click(screen.getByRole("button", { name: "Personnalisée" }));
    expect(screen.getByText(/Choisissez une date de début et une date de fin/)).toBeInTheDocument();
    expect(topUrls(fetchMock)).toHaveLength(before);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("borne les champs date avec la couverture des données de /api/meta", async () => {
    serve();
    render(<App />);
    await screen.findByText(/Données du/);
    await userEvent.click(screen.getByRole("button", { name: "Personnalisée" }));
    expect(screen.getByLabelText("Début")).toHaveAttribute("min", "2026-01-01");
    expect(screen.getByLabelText("Fin")).toHaveAttribute("max", "2026-12-11");
  });

  it("applique deux dates : requête, URL et plage affichée", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Personnalisée" }));
    fireEvent.change(screen.getByLabelText("Début"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Fin"), { target: { value: "2026-11-30" } });
    await userEvent.click(screen.getByRole("button", { name: "Appliquer" }));

    await waitFor(() =>
      expect(topUrls(fetchMock)).toContain("/api/top-clients?period=custom&limit=10&start=2026-11-01&end=2026-11-30"),
    );
    expect(window.location.search).toBe("?period=custom&limit=10&start=2026-11-01&end=2026-11-30");
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("refuse un début après la fin : message en ligne et aucun appel", async () => {
    const fetchMock = serve();
    render(<App />);
    await screen.findByRole("table");
    const before = topUrls(fetchMock).length;
    await userEvent.click(screen.getByRole("button", { name: "Personnalisée" }));
    fireEvent.change(screen.getByLabelText("Début"), { target: { value: "2026-11-30" } });
    fireEvent.change(screen.getByLabelText("Fin"), { target: { value: "2026-11-01" } });
    expect(screen.getByText("La date de début doit être antérieure ou égale à la date de fin.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Appliquer" })).toBeDisabled();
    expect(topUrls(fetchMock)).toHaveLength(before);
  });

  it("reprend une plage personnalisée décrite par l'URL", async () => {
    window.history.replaceState(null, "", "/?period=custom&start=2026-11-01&end=2026-11-30");
    const fetchMock = serve(makeTopClients({ comparison: null }));
    render(<App />);
    await screen.findByRole("table");
    expect(topUrls(fetchMock)).toEqual(["/api/top-clients?period=custom&limit=10&start=2026-11-01&end=2026-11-30"]);
    expect(screen.getByLabelText("Début")).toHaveValue("2026-11-01");
    expect(screen.getByLabelText("Fin")).toHaveValue("2026-11-30");
  });
});
