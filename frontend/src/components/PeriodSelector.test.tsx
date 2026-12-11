import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PeriodSelector from "./PeriodSelector";

type Props = Parameters<typeof PeriodSelector>[0];

function setup(over: Partial<Props> = {}) {
  const props: Props = {
    period: "last_28_days",
    limit: 10,
    start: "",
    end: "",
    minDate: "2026-01-01",
    maxDate: "2026-12-11",
    onPeriodChange: vi.fn(),
    onLimitChange: vi.fn(),
    onApplyCustom: vi.fn(),
    ...over,
  };
  render(<PeriodSelector {...props} />);
  return props;
}

const setDates = (start: string, end: string) => {
  fireEvent.change(screen.getByLabelText("Début"), { target: { value: start } });
  fireEvent.change(screen.getByLabelText("Fin"), { target: { value: end } });
};

describe("boutons de période", () => {
  it("propose les cinq périodes", () => {
    setup();
    const labels = screen.getAllByRole("button").map((b) => b.textContent);
    expect(labels).toEqual(["Aujourd'hui", "Hier", "7 derniers jours", "28 derniers jours", "Personnalisée"]);
  });

  it("marque uniquement la période active avec aria-pressed", () => {
    setup({ period: "yesterday" });
    expect(screen.getByRole("button", { name: "Hier" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Aujourd'hui" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "28 derniers jours" })).toHaveAttribute("aria-pressed", "false");
  });

  it("signale la période choisie", async () => {
    const props = setup();
    await userEvent.click(screen.getByRole("button", { name: "7 derniers jours" }));
    expect(props.onPeriodChange).toHaveBeenCalledWith("last_week");
    await userEvent.click(screen.getByRole("button", { name: "Personnalisée" }));
    expect(props.onPeriodChange).toHaveBeenLastCalledWith("custom");
  });
});

describe("période personnalisée", () => {
  it("masque les dates tant que « Personnalisée » n'est pas choisie", () => {
    setup({ period: "yesterday" });
    expect(screen.queryByLabelText("Début")).not.toBeInTheDocument();
  });

  it("affiche deux champs date bornés par la couverture des données", () => {
    setup({ period: "custom" });
    for (const label of ["Début", "Fin"]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("type", "date");
      expect(input).toHaveAttribute("min", "2026-01-01");
      expect(input).toHaveAttribute("max", "2026-12-11");
    }
  });

  it("préremplit les dates déjà appliquées", () => {
    setup({ period: "custom", start: "2026-11-01", end: "2026-11-30" });
    expect(screen.getByLabelText("Début")).toHaveValue("2026-11-01");
    expect(screen.getByLabelText("Fin")).toHaveValue("2026-11-30");
  });

  it("désactive Appliquer tant que les deux dates ne sont pas saisies", () => {
    setup({ period: "custom" });
    expect(screen.getByRole("button", { name: "Appliquer" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Début"), { target: { value: "2026-11-01" } });
    expect(screen.getByRole("button", { name: "Appliquer" })).toBeDisabled();
  });

  it("applique les dates saisies au clic sur Appliquer", async () => {
    const props = setup({ period: "custom" });
    setDates("2026-11-01", "2026-11-30");
    await userEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    expect(props.onApplyCustom).toHaveBeenCalledWith("2026-11-01", "2026-11-30");
  });

  it("accepte un jour unique (début = fin)", async () => {
    const props = setup({ period: "custom" });
    setDates("2026-11-01", "2026-11-01");
    await userEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    expect(props.onApplyCustom).toHaveBeenCalledWith("2026-11-01", "2026-11-01");
  });

  it("affiche un message en ligne si le début est après la fin, sans appeler l'API", async () => {
    const props = setup({ period: "custom" });
    setDates("2026-11-30", "2026-11-01");
    expect(screen.getByRole("alert")).toHaveTextContent("La date de début doit être antérieure ou égale à la date de fin.");
    const apply = screen.getByRole("button", { name: "Appliquer" });
    expect(apply).toBeDisabled();
    await userEvent.click(apply);
    fireEvent.submit(apply.closest("form")!); // même un envoi forcé du formulaire est refusé
    expect(props.onApplyCustom).not.toHaveBeenCalled();
  });

  it("retire le message quand les dates redeviennent cohérentes", () => {
    setup({ period: "custom" });
    setDates("2026-11-30", "2026-11-01");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fin"), { target: { value: "2026-12-01" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Appliquer" })).toBeEnabled();
  });
});

describe("taille du classement", () => {
  it("propose Top 10, 20 et 50 avec la valeur courante sélectionnée", () => {
    setup({ limit: 20 });
    const select = screen.getByLabelText("Afficher");
    expect(select).toHaveValue("20");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Top 10", "Top 20", "Top 50"]);
  });

  it("signale le nouveau choix sous forme de nombre", async () => {
    const props = setup();
    await userEvent.selectOptions(screen.getByLabelText("Afficher"), "50");
    expect(props.onLimitChange).toHaveBeenCalledWith(50);
  });
});
