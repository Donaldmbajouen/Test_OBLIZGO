import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeClient, makeTopClients } from "../test/fixtures";
import Concentration from "./Concentration";

const norm = (text: string | null) => (text ?? "").replace(/[  ]/g, " ");
const totals = makeTopClients().totals; // top 10 = 21,04 %

const ten = Array.from({ length: 10 }, (_, i) => makeClient({ rank: i + 1, share_pct: 3 - i * 0.1 }));

describe("Concentration", () => {
  it("affiche le podium, le reste du classement et les autres clients", () => {
    render(<Concentration clients={ten} totals={totals} />);
    expect(screen.getByText("Les 3 premiers")).toBeInTheDocument();
    expect(screen.getByText("Rang 4 à 10")).toBeInTheDocument();
    expect(screen.getByText("Autres clients")).toBeInTheDocument();
  });

  it("chiffre chaque part (les trois parts font 100 %)", () => {
    render(<Concentration clients={ten} totals={totals} />);
    const text = norm(screen.getByRole("region", { name: "Concentration" }).textContent);
    expect(text).toContain("8,70 %"); // 3 + 2,9 + 2,8
    expect(text).toContain("12,34 %"); // 21,04 - 8,70
    expect(text).toContain("78,96 %"); // 100 - 21,04
  });

  it("décrit la barre pour les lecteurs d'écran", () => {
    render(<Concentration clients={ten} totals={totals} />);
    const label = screen.getByRole("img").getAttribute("aria-label")!;
    expect(norm(label)).toContain("Les 3 premiers 8,70 %");
    expect(norm(label)).toContain("Autres clients 78,96 %");
  });

  it("n'affiche pas de rang 4+ quand trois clients ou moins sont affichés", () => {
    render(<Concentration clients={ten.slice(0, 3)} totals={{ ...totals, top_share_pct: 8.7 }} />);
    expect(screen.queryByText(/Rang 4/)).not.toBeInTheDocument();
    expect(screen.getByText("Les 3 premiers")).toBeInTheDocument();
  });
});
