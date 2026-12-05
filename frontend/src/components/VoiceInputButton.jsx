import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { useLanguage } from "../utils/LanguageContext";

const SPEECH_LOCALE_MAP = {
  en: "en-IN",
  kn: "kn-IN",
  hi: "hi-IN"
};

export default function VoiceInputButton({ onTranscript, ariaLabel, compact = false }) {
  const { lang, t } = useLanguage();
  const [supported] = useState(() => (
    typeof window !== "undefined"
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  ));
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup stop errors
      }
    };
  }, []);

  if (!supported) return null;

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = SPEECH_LOCALE_MAP[lang] || "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim() && typeof onTranscript === "function") {
        onTranscript(transcript.trim());
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={toggleVoice}
      aria-label={ariaLabel || t("voiceInputLabel")}
      aria-pressed={listening}
      title={listening ? t("listeningLabel") : t("voiceInputLabel")}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "5px",
        minHeight: "38px",
        minWidth: "38px",
        padding: compact ? "6px 10px" : "8px 12px",
        borderRadius: "8px",
        border: listening ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
        background: listening ? "#fef2f2" : "#f8fafc",
        color: listening ? "#991b1b" : "#166534",
        fontSize: "12px",
        fontWeight: 600,
        cursor: "pointer"
      }}
    >
      {listening ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
      {!compact && <span>{listening ? t("listeningLabel") : t("voiceInputLabel")}</span>}
    </button>
  );
}
