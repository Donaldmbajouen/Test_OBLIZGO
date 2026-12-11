import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import StatusBanner from "./StatusBanner";

describe("StatusBanner", () => {
  it("annonce une erreur avec role=alert", () => {
    render(<StatusBanner variant="error">Problème</StatusBanner>);
    expect(screen.getByRole("alert")).toHaveTextContent("Problème");
  });

  it.each(["info", "warning"] as const)("annonce un bandeau %s avec role=status", (variant) => {
    render(<StatusBanner variant={variant}>Information</StatusBanner>);
    expect(screen.getByRole("status")).toHaveTextContent("Information");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("n'affiche aucun bouton sans action", () => {
    render(<StatusBanner variant="info">Texte</StatusBanner>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("appelle l'action au clic", async () => {
    const onClick = vi.fn();
    render(
      <StatusBanner variant="error" action={{ label: "Réessayer", onClick }}>
        Erreur
      </StatusBanner>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
