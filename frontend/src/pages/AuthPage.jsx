import { useEffect, useRef, useState } from "react";
import {
  Sprout,
  Lock,
  Mail,
  User,
  ArrowRight,
  Globe,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  Database,
  CloudSun,
  Award,
  ShieldCheck
} from "lucide-react";
import api from "../services/api";
import { useLanguage } from "../utils/LanguageContext";

export default function AuthPage({ onAuth, initialMode = "login" }) {
  const { lang, toggleLanguage, t } = useLanguage();
  const [isRegister, setIsRegister] = useState(initialMode === "register");
  const [rememberMe, setRememberMe] = useState(true);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleConfig, setGoogleConfig] = useState({
    enabled: Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID),
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
    oauthRedirectEnabled: false
  });
  const [error, setError] = useState("");
  const gsiContainerRef = useRef(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const googleCode = params.get("google_code");
    const googleErr = params.get("google_error");

    if (googleErr) {
      setError(googleErr);
      params.delete("google_error");
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      window.history.replaceState({}, "", cleanUrl);
    }

    if (googleCode) {
      setGoogleLoading(true);
      params.delete("google_code");
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      window.history.replaceState({}, "", cleanUrl);

      api.post("/auth/google/exchange", { code: googleCode })
        .then(async (res) => {
          if (!active) return;
          const { user, token } = res.data || {};
          await onAuth(user, token);
        })
        .catch((err) => {
          if (!active) return;
          setError(err.response?.data?.message || err.message || "Google sign-in could not be completed.");
        })
        .finally(() => {
          if (active) setGoogleLoading(false);
        });
    }

    api.get("/auth/google/config", { skipUnauthorizedEvent: true })
      .then((res) => {
        if (!active || !res?.data) return;
        setGoogleConfig({
          enabled: Boolean(res.data.enabled || import.meta.env.VITE_GOOGLE_CLIENT_ID),
          clientId: res.data.clientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
          oauthRedirectEnabled: Boolean(res.data.oauthRedirectEnabled)
        });
      })
      .catch(() => {});

    return () => { active = false; };
  }, [onAuth]);

  const passwordChecks = {
    length: form.password.length >= 8,
    upper: /[A-Z]/.test(form.password),
    lower: /[a-z]/.test(form.password),
    number: /[0-9]/.test(form.password),
    special: /[^A-Za-z0-9]/.test(form.password),
    notOnlyNumbersOrLetters:
      !/^[A-Za-z]+$/.test(form.password) &&
      !/^\d+$/.test(form.password) &&
      form.password.length > 0
  };

  const isPasswordValid =
    passwordChecks.length &&
    passwordChecks.upper &&
    passwordChecks.lower &&
    passwordChecks.number &&
    passwordChecks.special &&
    passwordChecks.notOnlyNumbersOrLetters;

  const fulfilledCount = [
    passwordChecks.length,
    passwordChecks.upper,
    passwordChecks.lower,
    passwordChecks.number,
    passwordChecks.special
  ].filter(Boolean).length;

  const strengthLabel =
    fulfilledCount <= 2 ? t("pwdWeak") : fulfilledCount <= 4 ? t("pwdModerate") : t("pwdStrong");
  const strengthColor =
    fulfilledCount <= 2 ? "#ef4444" : fulfilledCount <= 4 ? "#f59e0b" : "#16a34a";

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (isRegister) {
      if (!isPasswordValid) {
        setError(t("pwdErrorDetails"));
        return;
      }
      if (!consentGiven) {
        setError(t("consentRequiredError"));
        return;
      }
    }

    setLoading(true);

    try {
      const endpoint = isRegister ? "/auth/register" : "/auth/login";
      const payload = isRegister
        ? form
        : { email: form.email, password: form.password };
      const response = await api.post(endpoint, payload);

      const { user, token } = response.data;
      await onAuth(user, token);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        (err.response
          ? "Unable to complete your request. Please verify credentials."
          : "Can't reach the AgriSaarthi server. Please make sure the service is online.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/demo-login");
      const { user, token } = response.data;
      await onAuth(user, token);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        (err.response
          ? "Unable to open the demo account. Please try standard login or registration."
          : "Can't reach the AgriSaarthi server. Start the backend and try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleContinue = async () => {
    setError("");
    if (googleConfig.oauthRedirectEnabled) {
      setGoogleLoading(true);
      const base = String(api.defaults.baseURL || "").replace(/\/+$/, "");
      window.location.assign(`${base}/auth/google/start?redirect=${encodeURIComponent(window.location.origin)}`);
      return;
    }

    const clientId = String(googleConfig.clientId || "").trim();
    if (!clientId) {
      setError(
        "Google Sign-In is not configured on the backend yet. Add GOOGLE_CLIENT_ID (and optional GOOGLE_CLIENT_SECRET) in your Render backend environment variables."
      );
      return;
    }

    setGoogleLoading(true);
    try {
      await new Promise((resolve, reject) => {
        if (window.google?.accounts?.id) {
          resolve();
          return;
        }
        const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
        if (existingScript) {
          existingScript.addEventListener("load", resolve, { once: true });
          existingScript.addEventListener("error", reject, { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = resolve;
        script.onerror = () => reject(new Error("Could not load Google Sign-In script."));
        document.head.appendChild(script);
      });

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          try {
            if (!response?.credential) {
              setError("Google Sign-In did not return a credential.");
              return;
            }
            const res = await api.post("/auth/google", { credential: response.credential });
            const { user, token } = res.data || {};
            await onAuth(user, token);
          } catch (err) {
            setError(err.response?.data?.message || err.message || "Google Sign-In failed.");
          } finally {
            setGoogleLoading(false);
          }
        }
      });

      if (gsiContainerRef.current) {
        gsiContainerRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(gsiContainerRef.current, {
          theme: "outline",
          size: "large",
          width: gsiContainerRef.current.offsetWidth || 360
        });
      }
      window.google.accounts.id.prompt((notification) => {
        if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
          setGoogleLoading(false);
        }
      });
    } catch (err) {
      setError(err?.message || "Could not launch Google Sign-In.");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Left Visual Branding Panel */}
      <div className="auth-visual">
        <div className="auth-brand">
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "10px",
              backgroundColor: "rgba(255, 255, 255, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backdropFilter: "blur(4px)"
            }}
          >
            <Sprout size={24} color="#a7e8b3" />
          </div>
          <span>AgriSaarthi 🌱</span>
        </div>

        <div className="auth-visual-content">
          <span>SMART FARMING • PRECISION AGRICULTURE</span>

          <h1>
            Grow smarter.
            <br />
            Farm better.
          </h1>

          <p>
            Your comprehensive agricultural intelligence platform powered by official
            Government of Karnataka & ICAR agricultural datasets.
          </p>

          <div className="auth-visual-highlights">
            <div className="auth-highlight-item">
              <Database size={18} />
              <span><strong>Government Data:</strong> Directorate of Economics & Statistics (DES) & Sujala-3 LRI</span>
            </div>
            <div className="auth-highlight-item">
              <CloudSun size={18} />
              <span><strong>Weather AI:</strong> Real-time agro-meteorological root-zone water balance</span>
            </div>
            <div className="auth-highlight-item">
              <Award size={18} />
              <span><strong>Agronomic POP:</strong> UAS Raichur & Dharwad Package of Practices</span>
            </div>
            <div className="auth-highlight-item">
              <ShieldCheck size={18} />
              <span><strong>Govt Schemes:</strong> PM-KISAN, Raitha Siri & Krishi Bhagya catalog</span>
            </div>
          </div>
        </div>

        <span className="auth-visual-footer">
          Empowering Farmers across Karnataka • From Data to Decisions
        </span>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="auth-form-side">
        <div style={{ width: "100%", maxWidth: "440px" }}>
          {/* Top Language Toggle */}
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "16px" }}>
            <button
              type="button"
              onClick={toggleLanguage}
              className="secondary-button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: "600",
                borderRadius: "20px",
                cursor: "pointer",
                backgroundColor: "#f0f7f1",
                border: "1px solid #c8dccb",
                color: "#1e713e"
              }}
            >
              <Globe size={14} />
              <span>{lang === "en" ? "ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ (Kannada)" : "Switch to English"}</span>
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {/* Mobile Brand */}
            <div className="auth-mobile-brand">
              <Sprout size={26} />
              <strong>AgriSaarthi 🌱</strong>
            </div>

            {/* Top Segmented Tabs: Sign In / Create Account */}
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                className={`auth-tab ${!isRegister ? "active" : ""}`}
                onClick={() => {
                  setIsRegister(false);
                  setError("");
                }}
              >
                <Lock size={15} aria-hidden="true" />
                <span>{t("signInTab")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                className={`auth-tab ${isRegister ? "active" : ""}`}
                onClick={() => {
                  setIsRegister(true);
                  setError("");
                }}
              >
                <User size={15} aria-hidden="true" />
                <span>{t("signUpTab")}</span>
              </button>
            </div>

            <span className="welcome-label">{t("farmerPortal")}</span>

            <h2>
              {isRegister ? t("createAccount") : `${t("welcomeBack")} 👋`}
            </h2>

            <p className="auth-description">
              {isRegister ? t("joinAgriSaarthi") : t("loginSubtitle")}
            </p>

            {/* Registration: Name Field */}
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="auth-name">{t("fullName")}</label>
                <div className="auth-input">
                  <User size={18} aria-hidden="true" />
                  <input
                    id="auth-name"
                    type="text"
                    name="name"
                    placeholder={t("enterName")}
                    value={form.name}
                    onChange={handleChange}
                    autoComplete="name"
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </div>
              </div>
            )}

            {/* Email Field */}
            <div className="auth-field">
              <label htmlFor="auth-email">{t("emailAddress")}</label>
              <div className="auth-input">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="auth-email"
                  type="email"
                  name="email"
                  placeholder={t("enterEmail")}
                  value={form.email}
                  onChange={handleChange}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="auth-field">
              <label htmlFor="auth-password">{t("password")}</label>
              <div className="auth-input">
                <Lock size={18} aria-hidden="true" />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder={t("enterPassword")}
                  value={form.password}
                  onChange={handleChange}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    color: "#6b7280",
                    padding: "6px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {/* Password Strength Indicator for Registration */}
              {isRegister && form.password.length > 0 && (
                <div style={{ marginTop: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontSize: "12px", color: "#6b7280" }}>
                      {t("password")}: <strong style={{ color: strengthColor }}>{strengthLabel}</strong>
                    </span>
                    <span style={{ fontSize: "11px", color: "#6b7280" }}>{fulfilledCount} / 5</span>
                  </div>
                  <div style={{ width: "100%", height: "4px", backgroundColor: "#e5e7eb", borderRadius: "2px", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${(fulfilledCount / 5) * 100}%`,
                        backgroundColor: strengthColor,
                        transition: "width 0.3s ease, background-color 0.3s ease"
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Password Requirements Checklist for Registration */}
              {isRegister && (
                <div
                  style={{
                    marginTop: "10px",
                    padding: "10px 12px",
                    backgroundColor: "#f9fafb",
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                    fontSize: "12px"
                  }}
                >
                  <div style={{ fontWeight: 600, color: "#374151", marginBottom: "6px" }}>
                    {t("passwordMustInclude")}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: passwordChecks.length ? "#15803d" : "#6b7280" }}>
                      {passwordChecks.length ? <CheckCircle2 size={14} color="#15803d" /> : <Circle size={14} color="#9ca3af" />}
                      <span>{t("pwdLength")}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: passwordChecks.upper ? "#15803d" : "#6b7280" }}>
                      {passwordChecks.upper ? <CheckCircle2 size={14} color="#15803d" /> : <Circle size={14} color="#9ca3af" />}
                      <span>{t("pwdUpper")}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: passwordChecks.lower ? "#15803d" : "#6b7280" }}>
                      {passwordChecks.lower ? <CheckCircle2 size={14} color="#15803d" /> : <Circle size={14} color="#9ca3af" />}
                      <span>{t("pwdLower")}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: passwordChecks.number ? "#15803d" : "#6b7280" }}>
                      {passwordChecks.number ? <CheckCircle2 size={14} color="#15803d" /> : <Circle size={14} color="#9ca3af" />}
                      <span>{t("pwdNumber")}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", color: passwordChecks.special ? "#15803d" : "#6b7280" }}>
                      {passwordChecks.special ? <CheckCircle2 size={14} color="#15803d" /> : <Circle size={14} color="#9ca3af" />}
                      <span>{t("pwdSpecial")}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Login: Remember Me & Forgot Password Row */}
            {!isRegister && (
              <div className="auth-remember-row">
                <label>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    style={{ accentColor: "#27864b", width: "15px", height: "15px" }}
                  />
                  <span>{t("rememberMe")}</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    alert("For credential recovery, please reach out to your local RSK Agricultural Officer or Kisan Call Center at 1800-180-1551.")
                  }
                >
                  {t("forgotPassword")}
                </button>
              </div>
            )}

            {/* Registration: Consent Checkbox */}
            {isRegister && (
              <div
                className="auth-consent-field"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  margin: "14px 0",
                  fontSize: "12px",
                  color: "#4b5563",
                  lineHeight: "1.4"
                }}
              >
                <input
                  type="checkbox"
                  id="userConsent"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  style={{ marginTop: "2px", width: "16px", height: "16px", cursor: "pointer", accentColor: "#15803d" }}
                  required
                />
                <label htmlFor="userConsent" style={{ cursor: "pointer" }}>
                  {t("userConsentText")}
                </label>
              </div>
            )}

            {/* Error Banner */}
            {error && <div className="auth-error">{error}</div>}

            {/* Primary Submit Button */}
            <button className="auth-submit" type="submit" disabled={loading || googleLoading}>
              {loading
                ? "Please wait..."
                : isRegister
                  ? t("registerButton")
                  : t("loginButton")}
              <ArrowRight size={18} />
            </button>

            <div className="auth-divider">
              <span>{t("orContinueWith")}</span>
            </div>

            <button
              type="button"
              className="auth-google"
              onClick={handleGoogleContinue}
              disabled={loading || googleLoading}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              <span>{googleLoading ? "Connecting to Google..." : t("continueWithGoogle")}</span>
            </button>
            <div ref={gsiContainerRef} style={{ marginTop: "8px", display: "flex", justifyContent: "center" }} />

            {/* Local dev demo button (only shown when explicitly enabled) */}
            {import.meta.env.VITE_ENABLE_DEMO_LOGIN === "true" && (
              <button
                className="auth-demo"
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
              >
                Continue with local demo account
              </button>
            )}

            {/* Bottom Switcher */}
            <div className="auth-switch">
              {isRegister ? t("alreadyHaveAccount") : t("dontHaveAccount")}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError("");
                }}
              >
                {isRegister ? t("loginLink") : t("registerLink")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
