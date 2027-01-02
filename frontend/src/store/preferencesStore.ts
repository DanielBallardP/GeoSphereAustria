import { create } from "zustand";

export type AppLanguage = "en" | "de";
export type AppTheme = "dark" | "light";

const LANG_STORAGE_KEY = "geosphere_austria_lang";
const THEME_STORAGE_KEY = "geosphere_austria_theme";

function readStoredLanguage(): AppLanguage {
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (val === "de" || val === "en") return val;
  } catch {
    // Ignore storage errors in sandboxed/test contexts
  }
  return "en";
}

function readStoredTheme(): AppTheme {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // Ignore storage errors
  }
  return "dark";
}

function applyDocumentPreferences(lang: AppLanguage, theme: AppTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = lang;
}

interface PreferencesState {
  language: AppLanguage;
  theme: AppTheme;
  setLanguage: (language: AppLanguage) => void;
  toggleLanguage: () => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
}

const initialLanguage = readStoredLanguage();
const initialTheme = readStoredTheme();
applyDocumentPreferences(initialLanguage, initialTheme);

export const usePreferencesStore = create<PreferencesState>((set) => ({
  language: initialLanguage,
  theme: initialTheme,

  setLanguage: (language) => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore
    }
    set((state) => {
      applyDocumentPreferences(language, state.theme);
      return { language };
    });
  },

  toggleLanguage: () =>
    set((state) => {
      const next: AppLanguage = state.language === "en" ? "de" : "en";
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // Ignore
      }
      applyDocumentPreferences(next, state.theme);
      return { language: next };
    }),

  setTheme: (theme) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
    set((state) => {
      applyDocumentPreferences(state.language, theme);
      return { theme };
    });
  },

  toggleTheme: () =>
    set((state) => {
      const next: AppTheme = state.theme === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore
      }
      applyDocumentPreferences(state.language, next);
      return { theme: next };
    }),
}));
