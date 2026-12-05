import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { translations, SUPPORTED_LANGUAGES } from "./translations";

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem("agrisaarthi_lang");
    return saved && translations[saved] ? saved : "en";
  });

  useEffect(() => {
    localStorage.setItem("agrisaarthi_lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    if (translations[nextLang]) {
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
    return translations[lang]?.[key] || translations.en?.[key] || key;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLanguage, t, supportedLanguages: SUPPORTED_LANGUAGES }}>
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
      t: (key) => translations.en?.[key] || key
    };
  }
  return context;
}
