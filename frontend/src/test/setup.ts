import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Vitest n'a pas de nettoyage automatique du DOM entre deux tests : on le fait ici.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals(); // retire le faux fetch
  window.history.replaceState(null, "", "/");
  delete document.documentElement.dataset.theme;
});
