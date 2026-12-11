import { describe, expect, it } from "vitest";
import { readQuery, writeQuery, type Query } from "./query";

const base: Query = { period: "last_28_days", limit: 10, start: "", end: "", referenceDate: null };

describe("readQuery", () => {
  it("prend les valeurs par défaut quand l'URL est vide", () => {
    expect(readQuery("")).toEqual(base);
  });

  it("lit une vue complète", () => {
    expect(readQuery("?period=yesterday&limit=20&reference_date=2026-12-11")).toEqual({
      ...base,
      period: "yesterday",
      limit: 20,
      referenceDate: "2026-12-11",
    });
  });

  it("lit une plage personnalisée", () => {
    expect(readQuery("?period=custom&start=2026-11-01&end=2026-11-30")).toMatchObject({
      period: "custom",
      start: "2026-11-01",
      end: "2026-11-30",
    });
  });

  it("ignore une période inconnue", () => {
    expect(readQuery("?period=last_year").period).toBe("last_28_days");
  });

  it.each(["5", "abc", "100", ""])("ignore une taille de classement invalide (%s)", (limit) => {
    expect(readQuery(`?limit=${limit}`).limit).toBe(10);
  });

  it.each(["01/12/2026", "2026-1-1", "demain", ""])("ignore une date mal formée (%s)", (value) => {
    const query = readQuery(`?period=custom&start=${value}&end=${value}&reference_date=${value}`);
    expect(query.start).toBe("");
    expect(query.end).toBe("");
    expect(query.referenceDate).toBeNull();
  });
});

describe("writeQuery", () => {
  it("écrit la période et la taille dans l'URL sans recharger la page", () => {
    const historyBefore = window.history.length;
    writeQuery(base);
    expect(window.location.search).toBe("?period=last_28_days&limit=10");
    expect(window.history.length).toBe(historyBefore); // replaceState : pas d'entrée d'historique en plus
  });

  it("n'écrit start et end que pour la période personnalisée", () => {
    writeQuery({ ...base, period: "custom", start: "2026-11-01", end: "2026-11-30" });
    expect(window.location.search).toBe("?period=custom&limit=10&start=2026-11-01&end=2026-11-30");
    writeQuery({ ...base, period: "yesterday", start: "2026-11-01", end: "2026-11-30" });
    expect(window.location.search).toBe("?period=yesterday&limit=10");
  });

  it("conserve la date de référence", () => {
    writeQuery({ ...base, referenceDate: "2026-12-11" });
    expect(window.location.search).toBe("?period=last_28_days&limit=10&reference_date=2026-12-11");
  });

  it("relit ce qu'il vient d'écrire (aller-retour)", () => {
    const query: Query = { period: "custom", limit: 50, start: "2026-11-01", end: "2026-11-30", referenceDate: "2026-12-11" };
    writeQuery(query);
    expect(readQuery()).toEqual(query);
  });
});
