import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AppHeader from "./AppHeader";

describe("AppHeader", () => {
  it("affiche le titre et la couverture des données", () => {
    render(<AppHeader coverageStart="2026-01-01T00:47:06+01:00" coverageEnd="2026-12-11T09:24:38+01:00" referenceDate={null} />);
    expect(screen.getByRole("heading", { level: 1, name: "Top clients" })).toBeInTheDocument();
    expect(screen.getByText("Données du 01/01/2026 au 11/12/2026")).toBeInTheDocument();
  });

  it("n'affiche pas de couverture tant que les métadonnées ne sont pas là", () => {
    render(<AppHeader coverageStart={null} coverageEnd={null} referenceDate={null} />);
    expect(screen.queryByText(/Données du/)).not.toBeInTheDocument();
  });

  it("affiche le badge seulement quand une date de référence est forcée", () => {
    const { rerender } = render(<AppHeader coverageStart={null} coverageEnd={null} referenceDate={null} />);
    expect(screen.queryByText(/Date de référence/)).not.toBeInTheDocument();
    rerender(<AppHeader coverageStart={null} coverageEnd={null} referenceDate="2026-12-11" />);
    expect(screen.getByText("Date de référence : 11/12/2026")).toBeInTheDocument();
  });

  it("propose le changement de thème", () => {
    render(<AppHeader coverageStart={null} coverageEnd={null} referenceDate={null} />);
    expect(screen.getByRole("button", { name: /thème/ })).toBeInTheDocument();
  });
});
