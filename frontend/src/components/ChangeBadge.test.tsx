import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ChangeBadge from "./ChangeBadge";

const text = () => screen.getByText(/%|nouveau|–/).closest(".change") as HTMLElement;

describe("ChangeBadge", () => {
  it("n'affiche rien quand il n'y a pas de comparaison", () => {
    const { container } = render(<ChangeBadge pct={12} compared={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("affiche une hausse avec une flèche vers le haut et le signe +", () => {
    render(<ChangeBadge pct={8.41} compared />);
    expect(text()).toHaveClass("change-up");
    expect(text()).toHaveTextContent("▲");
    expect(text()).toHaveTextContent("+8,4");
  });

  it("affiche une baisse avec une flèche vers le bas", () => {
    render(<ChangeBadge pct={-2.9} compared />);
    expect(text()).toHaveClass("change-down");
    expect(text()).toHaveTextContent("▼");
    expect(text()).toHaveTextContent("-2,9");
  });

  it("affiche une variation nulle sans couleur de hausse ni de baisse", () => {
    render(<ChangeBadge pct={0} compared />);
    expect(text()).toHaveClass("change-flat");
  });

  it("affiche « nouveau » quand la variation est indéfinie", () => {
    render(<ChangeBadge pct={null} compared />);
    expect(screen.getByText("nouveau")).toBeInTheDocument();
  });

  it("accepte un texte personnalisé pour la variation indéfinie", () => {
    render(<ChangeBadge pct={null} compared newLabel="–" />);
    expect(screen.getByText("–")).toBeInTheDocument();
  });

  it("la flèche est décorative : le texte porte l'information", () => {
    render(<ChangeBadge pct={5} compared />);
    expect(screen.getByText("▲")).toHaveAttribute("aria-hidden", "true");
  });
});
