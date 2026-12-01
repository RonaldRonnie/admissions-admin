import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Step = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
type Scale = Record<Step, string>;

/**
 * The accent colours the administrator can pick (the dots in the top bar). This map is the one
 * source: applyAccent() writes it into the --accent-* variables the brand-* utilities read, and
 * charts read the same hex values through useAccentColor().
 */
export const ACCENTS = {
  teal: {
    label: "Teal",
    scale: { 50: "#f0fdfa", 100: "#ccfbf1", 200: "#99f6e4", 300: "#5eead4", 400: "#2dd4bf", 500: "#14b8a6", 600: "#0d9488", 700: "#0f766e", 800: "#115e59", 900: "#134e4a", 950: "#042f2e" },
  },
  violet: {
    label: "Violet",
    scale: { 50: "#f5f3ff", 100: "#ede9fe", 200: "#ddd6fe", 300: "#c4b5fd", 400: "#a78bfa", 500: "#8b5cf6", 600: "#7c3aed", 700: "#6d28d9", 800: "#5b21b6", 900: "#4c1d95", 950: "#2e1065" },
  },
  blue: {
    label: "Blue",
    scale: { 50: "#eef4ff", 100: "#dbe6fe", 200: "#bfdbfe", 300: "#93c5fd", 400: "#60a5fa", 500: "#3b82f6", 600: "#1d4ed8", 700: "#1e40af", 800: "#1e3a8a", 900: "#14234b", 950: "#0b1530" },
  },
} satisfies Record<string, { label: string; scale: Scale }>;

export type Accent = keyof typeof ACCENTS;
export const ACCENT_KEYS = Object.keys(ACCENTS) as Accent[];

// A per-browser display preference, so localStorage (unlike the session, which is per tab).
const STORAGE_KEY = "admissions-admin.accent";

export function isAccent(value: unknown): value is Accent {
  return typeof value === "string" && value in ACCENTS;
}

export function readAccent(): Accent {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isAccent(stored) ? stored : "teal";
  } catch {
    return "teal";
  }
}

export function applyAccent(accent: Accent): void {
  const root = document.documentElement;
  root.dataset.accent = accent;
  for (const [step, hex] of Object.entries(ACCENTS[accent].scale)) root.style.setProperty(`--accent-${step}`, hex);
}

const AccentContext = createContext<{ accent: Accent; setAccent: (a: Accent) => void }>({ accent: "teal", setAccent: () => {} });

export function AccentProvider({ children }: { children: ReactNode }) {
  const [accent, setAccent] = useState<Accent>(readAccent);
  useEffect(() => {
    applyAccent(accent);
    try {
      localStorage.setItem(STORAGE_KEY, accent);
    } catch {
      // Storage blocked: the choice still holds for this page load.
    }
  }, [accent]);
  return <AccentContext.Provider value={{ accent, setAccent }}>{children}</AccentContext.Provider>;
}

export const useAccent = () => useContext(AccentContext);

/** The current accent's hex at a step, for SVG fills and strokes. */
export function useAccentColor(step: Step): string {
  return ACCENTS[useAccent().accent].scale[step];
}
