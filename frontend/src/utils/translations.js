import en from "../locales/en.json";
import kn from "../locales/kn.json";
import hi from "../locales/hi.json";

export const translations = { en, kn, hi };

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English (EN)", speechLocale: "en-IN" },
  { code: "kn", label: "ಕನ್ನಡ (KN)", speechLocale: "kn-IN" },
  { code: "hi", label: "हिन्दी (HI)", speechLocale: "hi-IN" }
];
