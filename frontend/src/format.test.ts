import { describe, expect, it } from "vitest";
import {
  aliasesText,
  dayOf,
  describeRange,
  formatAmount,
  formatChange,
  formatDateTime,
  formatDay,
  formatNumber,
  formatOptionalPercent,
  formatPercent,
  lastIncludedDay,
} from "./format";
import { makeClient } from "./test/fixtures";

// Intl fr-FR utilise des espaces insécables (fines ou non) et parfois un vrai signe moins : on les normalise.
const norm = (text: string) => text.replace(/[  ]/g, " ").replace(/−/g, "-");

describe("nombres", () => {
  it("formate un montant en FCFA avec séparateur de milliers", () => {
    expect(norm(formatAmount(1995500))).toBe("1 995 500 FCFA");
    expect(norm(formatAmount(0))).toBe("0 FCFA");
  });

  it("garde un espace insécable entre le montant et FCFA (pas de retour à la ligne)", () => {
    expect(formatAmount(1000)).toContain(" FCFA");
  });

  it("formate un nombre simple", () => {
    expect(norm(formatNumber(10729))).toBe("10 729");
  });

  it("formate un pourcentage déjà exprimé en % (virgule française, 2 décimales)", () => {
    expect(norm(formatPercent(4.87))).toBe("4,87 %");
    expect(norm(formatPercent(100))).toBe("100,00 %");
  });

  it("affiche un tiret quand le pourcentage est nul", () => {
    expect(formatOptionalPercent(null)).toBe("–");
    expect(norm(formatOptionalPercent(87.94))).toBe("87,94 %");
  });

  it("formate une variation avec son signe et une décimale", () => {
    expect(norm(formatChange(12.34))).toBe("+12,3 %");
    expect(norm(formatChange(-0.65))).toBe("-0,7 %");
    expect(norm(formatChange(0))).toBe("0,0 %");
  });
});

describe("dates", () => {
  it("formate un jour en JJ/MM/AAAA sans décalage de fuseau", () => {
    expect(formatDay("2026-11-13")).toBe("13/11/2026");
    expect(formatDay("2026-01-01")).toBe("01/01/2026");
  });

  it("affiche l'heure de Douala quel que soit le fuseau du navigateur", () => {
    // 23:30 UTC le 10/12 = 00:30 le 11/12 à Douala (UTC+1).
    const text = norm(formatDateTime("2026-12-10T23:30:00Z"));
    expect(text).toContain("11/12/2026");
    expect(text).toContain("00:30");
  });

  it("lit le jour directement dans le texte ISO de l'API", () => {
    expect(dayOf("2026-12-10T23:59:59+01:00")).toBe("2026-12-10");
  });

  it("le dernier jour inclus est la veille d'une fin exclusive à minuit", () => {
    expect(lastIncludedDay("2026-12-11T00:00:00+01:00")).toBe("2026-12-10");
    expect(lastIncludedDay("2026-03-01T00:00:00+01:00")).toBe("2026-02-28"); // passage de mois
    expect(lastIncludedDay("2027-01-01T00:00:00+01:00")).toBe("2026-12-31"); // passage d'année
  });

  it("le dernier jour inclus est le jour même si la fin n'est pas à minuit (aujourd'hui partiel)", () => {
    expect(lastIncludedDay("2026-12-11T09:24:00+01:00")).toBe("2026-12-11");
  });
});

describe("describeRange", () => {
  it("décrit une plage de plusieurs jours, fin incluse", () => {
    expect(describeRange("2026-11-13T00:00:00+01:00", "2026-12-11T00:00:00+01:00")).toBe(
      "du 13/11/2026 au 10/12/2026 inclus",
    );
  });

  it("décrit un jour unique", () => {
    expect(describeRange("2026-12-10T00:00:00+01:00", "2026-12-11T00:00:00+01:00")).toBe("le 10/12/2026");
  });

  it("décrit une journée en cours avec son heure de fin", () => {
    expect(describeRange("2026-12-11T00:00:00+01:00", "2026-12-11T09:24:00+01:00")).toBe(
      "le 11/12/2026, de 00:00 à 09:24",
    );
  });
});

describe("aliasesText", () => {
  it("liste les appellations regroupées", () => {
    expect(aliasesText(makeClient())).toBe("68 - DINOSAT, DINOSAT");
  });

  it("n'affiche rien quand l'unique appellation est le nom lui-même", () => {
    expect(aliasesText(makeClient({ aliases: ["DINOSAT"] }))).toBeNull();
    expect(aliasesText(makeClient({ aliases: ["Dinosat"] }))).toBeNull(); // casse ignorée
    expect(aliasesText(makeClient({ aliases: [] }))).toBeNull();
  });

  it("affiche une appellation unique différente du nom", () => {
    expect(aliasesText(makeClient({ aliases: ["68 - DINOSAT"] }))).toBe("68 - DINOSAT");
  });
});
