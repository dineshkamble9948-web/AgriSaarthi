import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

const memoryCache = new Map();

/**
 * Reusable data fetching hook with loading, error, retry, and memory + localStorage caching.
 */
export default function useApi(url, { params = null, enabled = true, cacheKey = "" } = {}) {
  const effectiveKey = cacheKey || `${url}:${JSON.stringify(params || {})}`;
  const [data, setData] = useState(() => {
    if (memoryCache.has(effectiveKey)) return memoryCache.get(effectiveKey);
    try {
      const saved = localStorage.getItem(`agrisaarthi_cache_${effectiveKey}`);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState("");
  const [reloadIndex, setReloadIndex] = useState(0);

  const retry = useCallback(() => {
    setReloadIndex((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !url) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError("");

    api.get(url, params ? { params } : undefined)
      .then((res) => {
        if (!active) return;
        memoryCache.set(effectiveKey, res.data);
        try {
          localStorage.setItem(`agrisaarthi_cache_${effectiveKey}`, JSON.stringify(res.data));
        } catch {
          // ignore quota error
        }
        setData(res.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || err.message || "Request failed.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [url, effectiveKey, enabled, reloadIndex]);

  return { data, loading, error, retry };
}
