import { formatChange } from "../format";

interface Props {
  pct: number | null; // variation en % ; null = indéfinie (pas de montant avant)
  compared: boolean; // vrai si l'API a fait une comparaison (périodes prédéfinies)
  newLabel?: string; // texte quand la variation est indéfinie
}

/** Variation par rapport à la période précédente : flèche + texte, jamais la couleur seule. */
export default function ChangeBadge({ pct, compared, newLabel = "nouveau" }: Props) {
  if (!compared) return null;
  if (pct === null) return <span className="change change-flat">{newLabel}</span>;
  const direction = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  const arrow = direction === "up" ? "▲" : direction === "down" ? "▼" : "■";
  return (
    <span className={`change change-${direction}`} title="Par rapport à la période précédente de même durée">
      <span aria-hidden="true">{arrow}</span> {formatChange(pct)}
    </span>
  );
}
