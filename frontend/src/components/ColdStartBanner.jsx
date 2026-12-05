import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import api from "../services/api";

export default function ColdStartBanner() {
  const [visible, setVisible] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) return undefined;
    let active = true;
    let retryTimer = null;

    const slowTimer = setTimeout(() => {
      if (active) setVisible(true);
    }, 3000);

    const pingHealth = async (retryCount = 0) => {
      try {
        await api.get("/health", { timeout: 10000 });
        if (!active) return;
        clearTimeout(slowTimer);
        setReady(true);
        setVisible(false);
      } catch {
        if (!active) return;
        setVisible(true);
        const delayMs = Math.min(15000, 2000 * Math.pow(1.5, retryCount));
        setAttempt(retryCount + 1);
        retryTimer = setTimeout(() => pingHealth(retryCount + 1), delayMs);
      }
    };

    pingHealth(0);

    return () => {
      active = false;
      clearTimeout(slowTimer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [ready]);

  if (!visible || ready) return null;

  const progress = Math.min(92, 20 + attempt * 18);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        padding: "10px 16px",
        background: "#eff6ff",
        borderBottom: "1px solid #93c5fd",
        color: "#1e40af",
        fontSize: "13px"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", maxWidth: "1200px", margin: "0 auto" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
          <Loader2 size={15} className="spin" aria-hidden="true" />
          Waking up the server, this can take up to a minute…
        </span>
        <span style={{ fontSize: "12px", fontWeight: 600 }}>{progress}%</span>
      </div>
      <div style={{ maxWidth: "1200px", margin: "6px auto 0", height: "4px", borderRadius: "999px", background: "#dbeafe", overflow: "hidden" }}>
        <div style={{ width: `${progress}%`, height: "100%", background: "#2563eb", transition: "width 0.4s ease" }} />
      </div>
    </div>
  );
}
