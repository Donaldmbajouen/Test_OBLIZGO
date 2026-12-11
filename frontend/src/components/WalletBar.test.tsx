import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeClient } from "../test/fixtures";
import WalletBar from "./WalletBar";

describe("WalletBar", () => {
  it("décrit la répartition dans un libellé accessible", () => {
    render(<WalletBar row={makeClient({ orange_money_amount: 720, mtn_momo_amount: 280 })} />);
    expect(screen.getByRole("img", { name: "Orange Money 72 %, MTN MoMo 28 %" })).toBeInTheDocument();
  });

  it("donne 100 % à un seul wallet", () => {
    render(<WalletBar row={makeClient({ orange_money_amount: 0, mtn_momo_amount: 500 })} />);
    expect(screen.getByRole("img", { name: "Orange Money 0 %, MTN MoMo 100 %" })).toBeInTheDocument();
  });

  it("ne divise pas par zéro quand il n'y a aucun montant", () => {
    render(<WalletBar row={makeClient({ orange_money_amount: 0, mtn_momo_amount: 0 })} />);
    expect(screen.getByRole("img", { name: "Orange Money 0 %, MTN MoMo 0 %" })).toBeInTheDocument();
  });

  it("les deux parts font toujours 100 % (arrondi)", () => {
    render(<WalletBar row={makeClient({ orange_money_amount: 1, mtn_momo_amount: 2 })} />);
    expect(screen.getByRole("img", { name: "Orange Money 33 %, MTN MoMo 67 %" })).toBeInTheDocument();
  });
});
