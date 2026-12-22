import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";

type Theme = "dark" | "light" | "system";

/** Also read by the inline script in index.html, to avoid a flash on load */
const STORAGE_KEY = "theme";

function storedTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "dark" || stored === "light" ? stored : "system";
}

const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

function applyTheme(theme: Theme) {
  const dark = theme === "system" ? darkQuery().matches : theme === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.classList.toggle("light", !dark);
}

const ThemeContext = createContext<(theme: Theme) => void>(() => {});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(storedTheme);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return undefined;
    const query = darkQuery();
    const follow = () => applyTheme("system");
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, [theme]);

  const change = useCallback((next: Theme) => {
    localStorage.setItem(STORAGE_KEY, next);
    // Synchronously, so that a view transition captures the new colors
    applyTheme(next);
    setTheme(next);
  }, []);

  return (
    <ThemeContext.Provider value={change}>{children}</ThemeContext.Provider>
  );
}

export const useSetTheme = () => useContext(ThemeContext);
