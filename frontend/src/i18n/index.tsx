import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { en } from '../i18n/en';
import { am } from '../i18n/am';
import { offlineDb } from '../lib/offlineDb';
import type { Language } from '../types/common';

// Recursive type that preserves structure while allowing both en and am string literals
type DeepStringStruct<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringStruct<T[K]>;
};

export type TranslationDict = DeepStringStruct<typeof en>;

const DICTIONARIES: Record<Language, TranslationDict> = {
  en,
  am,
};

interface I18nContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: TranslationDict;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = 'agfms_language';

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === 'am' ? 'am' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    offlineDb.getPreferences().then((prefs) => {
      if (prefs.language === 'am' || prefs.language === 'en') {
        setLanguageState(prefs.language);
        window.localStorage.setItem(STORAGE_KEY, prefs.language);
      }
    });
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    document.documentElement.lang = lang;
    window.localStorage.setItem(STORAGE_KEY, lang);
    void offlineDb.savePreferences({ language: lang });
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'am' : 'en');
  }, [language, setLanguage]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t: DICTIONARIES[language],
    }),
    [language, setLanguage, toggleLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
