import axios from "axios";

const rawBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const baseURL = rawBaseUrl.endsWith("/api")
  ? rawBaseUrl
  : `${rawBaseUrl.replace(/\/+$/, "")}/api`;

const SESSION_TOKEN_KEY = "agrisaarthi_session_token";
let inMemorySessionToken = null;

export function setSessionAuthToken(token) {
  inMemorySessionToken = token ? String(token) : null;
  if (typeof window === "undefined") return;
  try {
    if (inMemorySessionToken) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, inMemorySessionToken);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions in private browsing modes
  }
}

export function getSessionAuthToken() {
  if (inMemorySessionToken) return inMemorySessionToken;
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (stored) {
      inMemorySessionToken = stored;
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    "X-Requested-With": "AgriSaarthi"
  }
});

api.interceptors.request.use((config) => {
  const token = getSessionAuthToken();
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || "");
    const isAuthCheckOrAttempt =
      reqUrl.includes("/auth/login") ||
      reqUrl.includes("/auth/register") ||
      reqUrl.includes("/auth/demo-login") ||
      reqUrl.includes("/auth/me") ||
      reqUrl.includes("/auth/logout");

    if (status === 401 && !isAuthCheckOrAttempt && !error?.config?.skipUnauthorizedEvent) {
      setSessionAuthToken(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("agrisaarthi:unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
