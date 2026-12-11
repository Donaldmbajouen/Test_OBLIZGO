import { describe, expect, it } from "vitest";
import { barWidth, concentration, paymentSplit } from "./insights";
import { makeClient } from "./test/fixtures";

describe("paymentSplit", () => {
  it("additionne les montants Orange Money et MTN MoMo des clients affichés", () => {
    const split = paymentSplit([
      makeClient({ orange_money_amount: 700, mtn_momo_amount: 100 }),
      makeClient({ orange_money_amount: 100, mtn_momo_amount: 100 }),
    ]);
    expect(split).toMatchObject({ orange: 800, mtn: 200, total: 1000 });
    expect(split.orangePct).toBe(80);
    expect(split.mtnPct).toBe(20);
  });

  it("donne toujours 100 % au total des deux parts", () => {
    const split = paymentSplit([makeClient({ orange_money_amount: 1, mtn_momo_amount: 2 })]);
    expect(split.orangePct + split.mtnPct).toBeCloseTo(100);
  });

  it("ne divise pas par zéro sans montant", () => {
    expect(paymentSplit([])).toEqual({ orange: 0, mtn: 0, total: 0, orangePct: 0, mtnPct: 0 });
  });
});

describe("concentration", () => {
  const clients = [10, 8, 6, 4, 2].map((share_pct, i) => makeClient({ rank: i + 1, share_pct }));

  it("sépare le podium, le reste du classement et les autres clients", () => {
    const result = concentration(clients, 30);
    expect(result.top3).toBe(24);
    expect(result.rest).toBe(6);
    expect(result.others).toBe(70);
    expect(result.top3 + result.rest + result.others).toBeCloseTo(100);
  });

  it("le podium ne dépasse jamais la part du top affiché", () => {
    expect(concentration(clients, 20).top3).toBe(20);
  });

  it("n'a pas de « reste » quand moins de quatre clients sont affichés", () => {
    const result = concentration(clients.slice(0, 2), 18);
    expect(result).toEqual({ top3: 18, rest: 0, others: 82 });
  });

  it("ne produit jamais de part négative (arrondis de l'API)", () => {
    const result = concentration(clients, 100.4);
    expect(result.others).toBe(0);
    expect(result.rest).toBeGreaterThanOrEqual(0);
  });
});

describe("barWidth", () => {
  it("donne 94 % au n°1 et le reste proportionnellement", () => {
    expect(barWidth(4.87, 4.87)).toBe(94);
    expect(barWidth(2.435, 4.87)).toBeCloseTo(47);
  });

  it("vaut 0 quand il n'y a pas de référence", () => {
    expect(barWidth(5, 0)).toBe(0);
  });
});
