import { create } from "zustand";

export type AppLanguage = "en" | "de";
export type AppTheme = "dark" | "light";
export type UiMode = "citizen" | "expert";

const LANG_STORAGE_KEY = "klimaatlas_at_lang";
const LEGACY_LANG_STORAGE_KEY = "geosphere_austria_lang";
const THEME_STORAGE_KEY = "klimaatlas_at_theme";
const LEGACY_THEME_STORAGE_KEY = "geosphere_austria_theme";
const UI_MODE_STORAGE_KEY = "klimaatlas_at_ui_mode";

function readStoredLanguage(): AppLanguage {
  try {
    const val =
      window.localStorage.getItem(LANG_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_LANG_STORAGE_KEY);
    if (val === "de" || val === "en") return val;
  } catch {
    // Ignore storage errors in sandboxed/test contexts
  }
  // Austrian German (de-AT) default for Austrian citizens on first visit
  return "de";
}

function readStoredTheme(): AppTheme {
  try {
    const val =
      window.localStorage.getItem(THEME_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // Ignore storage errors
  }
  return "dark";
}

function readStoredUiMode(): UiMode {
  try {
    const val = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (val === "citizen" || val === "expert") return val;
  } catch {
    // Ignore storage errors
  }
  // Guided Citizen Mode ("Mein Ort im Klimawandel") on first visit
  return "citizen";
}

function applyDocumentPreferences(lang: AppLanguage, theme: AppTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = lang === "de" ? "de-AT" : "en";
}

interface PreferencesState {
  language: AppLanguage;
  theme: AppTheme;
  uiMode: UiMode;
  setLanguage: (language: AppLanguage) => void;
  toggleLanguage: () => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setUiMode: (mode: UiMode) => void;
}

const initialLanguage = readStoredLanguage();
const initialTheme = readStoredTheme();
const initialUiMode = readStoredUiMode();
applyDocumentPreferences(initialLanguage, initialTheme);

export const usePreferencesStore = create<PreferencesState>((set) => ({
  language: initialLanguage,
  theme: initialTheme,
  uiMode: initialUiMode,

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

  setUiMode: (uiMode) => {
    try {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, uiMode);
    } catch {
      // Ignore
    }
    set({ uiMode });
  },
}));
