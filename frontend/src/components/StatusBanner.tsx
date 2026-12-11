import type { ReactNode } from "react";

interface Props {
  variant: "info" | "warning" | "error";
  children: ReactNode;
  action?: { label: string; onClick: () => void };
}

/** Bandeau d'information, d'avertissement ou d'erreur (avec bouton optionnel). */
export default function StatusBanner({ variant, children, action }: Props) {
  return (
    <div className={`banner banner-${variant}`} role={variant === "error" ? "alert" : "status"}>
      <div className="banner-text">{children}</div>
      {action && (
        <button type="button" className="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
