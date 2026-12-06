import axios from "axios";

const rawBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const baseURL = rawBaseUrl.endsWith("/api")
  ? rawBaseUrl
  : `${rawBaseUrl.replace(/\/+$/, "")}/api`;

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    "X-Requested-With": "AgriSaarthi"
  }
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
      reqUrl.includes("/auth/me");

    if (status === 401 && !isAuthCheckOrAttempt) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("agrisaarthi:unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
