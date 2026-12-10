import { createContext, useContext } from "react";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "crashcard_theme";

export interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {}
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function getInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      return stored;
    }
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // Ignore storage/matchMedia access issues.
  }
  return "light";
}

export function applyTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota issues.
  }
}

export function initTheme(): ThemeMode {
  const initial = getInitialTheme();
  applyTheme(initial);
  return initial;
}
