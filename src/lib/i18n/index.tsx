"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";

import { en } from "./en";
import { vi, type Dictionary } from "./vi";

export type Locale = "vi" | "en";

const STORAGE_KEY = "erp.locale";
const LOCALE_EVENT = "erp:locale";

function subscribe(callback: () => void) {
  window.addEventListener(LOCALE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LOCALE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
const dictionaries: Record<Locale, unknown> = { vi, en };

type Paths<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TranslationKey = Paths<Dictionary>;

function lookup(dict: unknown, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split(".")) {
    if (node && typeof node === "object" && part in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const template = lookup(dictionaries[locale], key) ?? lookup(vi, key) ?? key;
  return vars ? template.replace(/\{(\w+)\}/g, (_, v: string) => String(vars[v] ?? `{${v}}`)) : template;
}

type I18nContextValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  /** For dynamic keys such as error codes; falls back to `fallback` when the key is unknown. */
  tDynamic: (key: string, fallback?: string, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // localStorage is an external store: read it hydration-safely (server snapshot = default "vi").
  const locale = useSyncExternalStore<Locale>(
    subscribe,
    () => (window.localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "vi"),
    () => "vi",
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    window.localStorage.setItem(STORAGE_KEY, l);
    window.dispatchEvent(new Event(LOCALE_EVENT));
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      tDynamic: (key, fallback, vars) => {
        const found = lookup(dictionaries[locale], key) ?? lookup(vi, key);
        if (!found) return fallback ?? key;
        return translate(locale, key, vars);
      },
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
