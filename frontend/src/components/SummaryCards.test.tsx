import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeTopClients } from "../test/fixtures";
import SummaryCards from "./SummaryCards";

const { totals, comparison } = makeTopClients();
const norm = (text: string | null) => (text ?? "").replace(/[  ]/g, " ");

describe("SummaryCards", () => {
  it("affiche les quatre indicateurs", () => {
    render(<SummaryCards totals={totals} limit={10} comparison={null} />);
    expect(norm(screen.getByText("Montant total encaissé").nextElementSibling!.textContent)).toBe("41 003 118 FCFA");
    expect(norm(screen.getByText("Transactions").nextElementSibling!.textContent)).toBe("10 729");
    expect(screen.getByText("Clients actifs").nextElementSibling).toHaveTextContent("271");
    expect(norm(screen.getByText("Part du top 10").nextElementSibling!.textContent)).toBe("21,04 %");
  });

  it("reprend la taille du classement dans le libellé de la part", () => {
    render(<SummaryCards totals={totals} limit={50} comparison={null} />);
    expect(screen.getByText("Part du top 50")).toBeInTheDocument();
  });

  it("n'affiche pas de variation sans comparaison", () => {
    render(<SummaryCards totals={totals} limit={10} comparison={null} />);
    expect(screen.queryByText(/vs période précédente/)).not.toBeInTheDocument();
  });

  it("affiche la variation du total par rapport à la période précédente", () => {
    render(<SummaryCards totals={totals} limit={10} comparison={comparison} />);
    const card = screen.getByText("Montant total encaissé").closest(".card") as HTMLElement;
    expect(within(card).getByText(/vs période précédente/)).toBeInTheDocument();
    expect(norm(card.textContent)).toContain("-0,7 %");
  });
});
