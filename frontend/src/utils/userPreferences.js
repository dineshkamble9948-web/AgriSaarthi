import api from "../services/api";
import { setActiveRecommendedCrop } from "./activeCrop";

const PREFS_STORAGE_KEY = "agrisaarthi_module_prefs_v1";
const ACTIVE_CROP_STORAGE_KEY = "agrisaarthi_active_crop";
export const USER_PREFS_EVENT = "agrisaarthi:user-prefs-updated";

let memoryPrefs = {
  userId: null,
  activeCrop: "",
  modules: {}
};

const syncTimers = new Map();

function readStoredPrefs() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredPrefs(next) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function hydrateUserPreferences(user, farm = null) {
  const userId = user?.id || user?._id || null;
  const serverModules =
    user?.modulePreferences && typeof user.modulePreferences === "object" && !Array.isArray(user.modulePreferences)
      ? user.modulePreferences
      : {};
  const serverCrop = String(user?.activeCrop || farm?.currentCrop || farm?.primaryCrop || "").trim();

  const existing = readStoredPrefs();
  const sameUser = !userId || !existing?.userId || String(existing.userId) === String(userId);
  const mergedModules = sameUser
    ? { ...(existing?.modules || {}), ...serverModules }
    : { ...serverModules };

  if (!sameUser && !serverCrop && typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(ACTIVE_CROP_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  memoryPrefs = {
    userId: userId ? String(userId) : existing?.userId || null,
    activeCrop: serverCrop || (sameUser ? String(existing?.activeCrop || "") : ""),
    modules: mergedModules
  };
  writeStoredPrefs(memoryPrefs);

  if (memoryPrefs.activeCrop) {
    setActiveRecommendedCrop(memoryPrefs.activeCrop, farm?._id || farm?.id || null);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(USER_PREFS_EVENT, { detail: memoryPrefs }));
  }
  return memoryPrefs;
}

export function clearSessionClientPrefs() {
  for (const timer of syncTimers.values()) {
    clearTimeout(timer);
  }
  syncTimers.clear();

  memoryPrefs = {
    userId: null,
    activeCrop: "",
    modules: {}
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_CROP_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function getSavedModulePrefs(moduleKey) {
  if (!moduleKey) return null;
  if (typeof window !== "undefined") {
    const stored = readStoredPrefs();
    if (!stored) {
      memoryPrefs = { userId: null, activeCrop: "", modules: {} };
      return null;
    }
    memoryPrefs = {
      userId: stored.userId || null,
      activeCrop: stored.activeCrop || "",
      modules: stored.modules || {}
    };
    return stored.modules?.[moduleKey] || null;
  }
  return memoryPrefs.modules?.[moduleKey] || null;
}

export function saveModulePrefs(moduleKey, data, { immediate = false } = {}) {
  if (!moduleKey || !data || typeof data !== "object" || Array.isArray(data)) return;

  const existing = readStoredPrefs();
  const baseModules = Object.keys(memoryPrefs.modules || {}).length > 0
    ? memoryPrefs.modules
    : (existing?.modules || {});

  memoryPrefs = {
    userId: memoryPrefs.userId || existing?.userId || null,
    activeCrop: memoryPrefs.activeCrop || existing?.activeCrop || "",
    modules: {
      ...baseModules,
      [moduleKey]: data
    }
  };
  writeStoredPrefs(memoryPrefs);

  const sendToServer = () => {
    api.patch("/auth/preferences", { module: moduleKey, data }).catch(() => {});
  };

  if (immediate) {
    if (syncTimers.has(moduleKey)) {
      clearTimeout(syncTimers.get(moduleKey));
      syncTimers.delete(moduleKey);
    }
    sendToServer();
    return;
  }

  if (syncTimers.has(moduleKey)) {
    clearTimeout(syncTimers.get(moduleKey));
  }
  const timer = setTimeout(() => {
    syncTimers.delete(moduleKey);
    sendToServer();
  }, 600);
  syncTimers.set(moduleKey, timer);
}

export function persistModuleChanges(moduleKey, data, initialSnapshot, options) {
  if (!moduleKey || !data || typeof data !== "object" || Array.isArray(data)) return;
  const serialized = JSON.stringify(data);
  const existing = getSavedModulePrefs(moduleKey);
  if (existing) {
    if (JSON.stringify(existing) === serialized) return;
  } else if (serialized === initialSnapshot) {
    return;
  }
  saveModulePrefs(moduleKey, data, options);
}

export async function persistActiveCropSelection(cropName, farmId = null) {
  const saved = setActiveRecommendedCrop(cropName, farmId);
  if (!saved) return null;

  const existing = readStoredPrefs();
  memoryPrefs = {
    userId: memoryPrefs.userId || existing?.userId || null,
    activeCrop: saved.displayName || saved.crop,
    modules: { ...(existing?.modules || {}), ...(memoryPrefs.modules || {}) }
  };
  writeStoredPrefs(memoryPrefs);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(USER_PREFS_EVENT, { detail: memoryPrefs }));
  }

  try {
    await api.patch("/auth/preferences", {
      activeCrop: saved.displayName || saved.crop,
      ...(farmId ? { farmId } : {})
    });
  } catch {
    // Saved locally in browser storage; server sync best-effort
  }

  return saved;
}
