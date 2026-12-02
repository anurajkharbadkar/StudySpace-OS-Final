"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  TRANSLATIONS,
  type SupportedLocale,
  type TranslationDictionary,
} from "@/lib/i18n/translations";

const STORAGE_KEY = "studyspace_locale";
const LOCALE_EVENT = "studyspace-locale-change";

function getStoredLocale(): SupportedLocale {
  if (typeof window === "undefined") return "en";
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "en" || val === "mr" || val === "hi") return val;
  } catch {
    // Ignore storage access errors
  }
  return "en";
}

function subscribeLocale(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCALE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCALE_EVENT, onChange);
  };
}

interface LanguageContextValue {
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: "en",
  setLocale: () => {},
  t: TRANSLATIONS.en,
});

export function LanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = useSyncExternalStore<SupportedLocale>(
    subscribeLocale,
    getStoredLocale,
    () => "en"
  );

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: SupportedLocale) => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event(LOCALE_EVENT));
    }
  }, []);

  return (
    <LanguageContext.Provider
      value={{
        locale,
        setLocale,
        t: TRANSLATIONS[locale] ?? TRANSLATIONS.en,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
