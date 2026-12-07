import { createContext, useContext, useState, useEffect, useCallback } from "react";
import en from "../locales/en.json";
import kn from "../locales/kn.json";
import hi from "../locales/hi.json";

const TRANSLATIONS = { en, kn, hi };

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English (EN)", speechLocale: "en-IN" },
  { code: "kn", label: "ಕನ್ನಡ (KN)", speechLocale: "kn-IN" },
  { code: "hi", label: "हिन्दी (HI)", speechLocale: "hi-IN" }
];

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem("agrisaarthi_lang");
    return saved && TRANSLATIONS[saved] ? saved : "en";
  });

  useEffect(() => {
    localStorage.setItem("agrisaarthi_lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    if (TRANSLATIONS[nextLang]) {
      setLangState(nextLang);
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLangState((prev) => {
      const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
      const nextIdx = (codes.indexOf(prev) + 1) % codes.length;
      return codes[nextIdx];
    });
  }, []);

  const t = useCallback((key) => {
    return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en?.[key] || key;
  }, [lang]);

  const tx = useCallback((enText, knText, hiText) => {
    if (lang === "kn") return knText || enText;
    if (lang === "hi") return hiText || enText;
    return enText;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLanguage, t, tx, supportedLanguages: SUPPORTED_LANGUAGES }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    return {
      lang: "en",
      setLang: () => {},
      toggleLanguage: () => {},
      supportedLanguages: SUPPORTED_LANGUAGES,
      t: (key) => TRANSLATIONS.en?.[key] || key,
      tx: (enText) => enText
    };
  }
  return context;
}
