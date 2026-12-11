import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeClient, makeTopClients } from "../test/fixtures";
import RankingCards from "./RankingCards";
import RankingTable from "./RankingTable";

const { clients } = makeTopClients();
const norm = (text: string | null) => (text ?? "").replace(/[  ]/g, " ");

describe("RankingTable", () => {
  it("affiche les colonnes demandées", () => {
    render(<RankingTable clients={clients} compared />);
    const headers = screen.getAllByRole("columnheader").map((h) => norm(h.textContent));
    expect(headers).toEqual([
      "Rang",
      "Client",
      "Montant",
      "Part",
      "Transactions",
      "Taux de succès",
      "Montant moyen",
      "Orange / MTN",
      "Dernière transaction",
    ]);
  });

  it("affiche une ligne par client, dans l'ordre reçu", () => {
    render(<RankingTable clients={clients} compared />);
    const rows = screen.getAllByRole("row").slice(1); // sans l'en-tête
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("MBAPPE CABLE")).toBeInTheDocument();
    expect(within(rows[1]).getByText("DINOSAT")).toBeInTheDocument();
  });

  it("formate montant, part, taux de succès et montant moyen", () => {
    render(<RankingTable clients={clients} compared />);
    const first = norm(screen.getAllByRole("row")[1].textContent);
    expect(first).toContain("1 995 500 FCFA");
    expect(first).toContain("4,87 %");
    expect(first).toContain("87,94 %");
    expect(first).toContain("124");
  });

  it("affiche les appellations regroupées sous le nom", () => {
    render(<RankingTable clients={clients} compared />);
    expect(screen.getByText("147 - MBAPPE CABLE, MBAPPE CABLE")).toBeInTheDocument();
  });

  it("n'affiche pas d'appellations quand elles n'apportent rien", () => {
    render(<RankingTable clients={[makeClient({ client: "SOLO", aliases: ["SOLO"] })]} compared />);
    expect(screen.queryByText("SOLO", { selector: ".aliases" })).not.toBeInTheDocument();
  });

  it("affiche un tiret quand le taux de succès est inconnu", () => {
    render(<RankingTable clients={[makeClient({ success_rate_pct: null })]} compared />);
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("–");
  });

  it("affiche la variation de chaque client seulement s'il y a une comparaison", () => {
    const { unmount } = render(<RankingTable clients={clients} compared />);
    expect(norm(screen.getAllByRole("row")[1].textContent)).toContain("-0,2 %");
    unmount();
    render(<RankingTable clients={clients} compared={false} />);
    expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
  });

  it("affiche « nouveau » pour un client absent de la période précédente", () => {
    render(<RankingTable clients={[makeClient({ amount_change_pct: null })]} compared />);
    expect(screen.getByText("nouveau")).toBeInTheDocument();
  });

  it("décrit la répartition Orange / MTN de chaque client", () => {
    render(<RankingTable clients={clients} compared />);
    expect(screen.getAllByRole("img", { name: /Orange Money \d+ %, MTN MoMo \d+ %/ })).toHaveLength(2);
  });
});

describe("RankingCards", () => {
  it("affiche une carte par client avec le rang, le nom et le montant", () => {
    render(<RankingCards clients={clients} compared />);
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("1");
    expect(cards[0]).toHaveTextContent("MBAPPE CABLE");
    expect(norm(cards[0].textContent)).toContain("1 995 500 FCFA");
  });

  it("affiche les détails secondaires : part, transactions, succès, moyenne, dernière transaction", () => {
    render(<RankingCards clients={clients} compared />);
    const text = norm(screen.getAllByRole("listitem")[0].textContent);
    expect(text).toContain("4,87 % du total");
    expect(text).toContain("124 transactions");
    expect(text).toContain("Succès 87,94 %");
    expect(text).toContain("Moyenne 16");
    expect(text).toContain("Dernière : 10/12/2026");
  });

  it("affiche les appellations et la variation", () => {
    render(<RankingCards clients={clients} compared />);
    expect(screen.getByText("147 - MBAPPE CABLE, MBAPPE CABLE")).toBeInTheDocument();
    expect(norm(screen.getAllByRole("listitem")[0].textContent)).toContain("-0,2 %");
  });

  it("n'affiche pas de variation sans comparaison", () => {
    render(<RankingCards clients={clients} compared={false} />);
    expect(screen.queryByText(/▲|▼/)).not.toBeInTheDocument();
  });
});


describe("barres de part", () => {
  const rows = [
    makeClient({ rank: 1, client: "A", share_pct: 4 }),
    makeClient({ rank: 2, client: "B", share_pct: 2 }),
  ];

  it("règle la largeur de la barre de chaque ligne du tableau (le n°1 sert d'échelle)", () => {
    render(<RankingTable clients={rows} compared={false} />);
    const [first, second] = screen.getAllByRole("row").slice(1);
    expect(first.style.getPropertyValue("--w")).toBe("94%");
    expect(second.style.getPropertyValue("--w")).toBe("47%");
  });

  it("décale l'apparition des lignes (--i)", () => {
    render(<RankingTable clients={rows} compared={false} />);
    const [first, second] = screen.getAllByRole("row").slice(1);
    expect(first.style.getPropertyValue("--i")).toBe("0");
    expect(second.style.getPropertyValue("--i")).toBe("1");
  });

  it("applique la même largeur aux cartes", () => {
    render(<RankingCards clients={rows} compared={false} />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first.style.getPropertyValue("--w")).toBe("94%");
    expect(second.style.getPropertyValue("--w")).toBe("47%");
  });
});
