import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeClient } from "../test/fixtures";
import PaymentSplit from "./PaymentSplit";

const norm = (text: string | null) => (text ?? "").replace(/[  ]/g, " ");

describe("PaymentSplit", () => {
  const clients = [
    makeClient({ orange_money_amount: 600_000, mtn_momo_amount: 150_000 }),
    makeClient({ orange_money_amount: 150_000, mtn_momo_amount: 100_000 }),
  ];

  it("affiche les montants et les parts de chaque moyen de paiement", () => {
    render(<PaymentSplit clients={clients} />);
    const text = norm(screen.getByRole("region", { name: "Moyens de paiement" }).textContent);
    expect(text).toContain("750 000 FCFA");
    expect(text).toContain("75,00 %");
    expect(text).toContain("250 000 FCFA");
    expect(text).toContain("25,00 %");
  });

  it("précise qu'il porte sur les clients affichés", () => {
    render(<PaymentSplit clients={clients} />);
    expect(screen.getByText("Montants encaissés par les 2 clients affichés")).toBeInTheDocument();
  });

  it("décrit la barre pour les lecteurs d'écran", () => {
    render(<PaymentSplit clients={clients} />);
    expect(norm(screen.getByRole("img").getAttribute("aria-label"))).toBe("Orange Money 75,00 %, MTN MoMo 25,00 %");
  });

  it("n'affiche rien sans montant", () => {
    const { container } = render(<PaymentSplit clients={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
