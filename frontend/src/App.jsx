import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import MobileBottomNav from "./components/MobileBottomNav";
import ErrorBoundary from "./components/ErrorBoundary";
import OfflineBanner from "./components/OfflineBanner";
import ColdStartBanner from "./components/ColdStartBanner";
import ProtectedRoute from "./components/ProtectedRoute";
import { CardSkeleton, FarmAppSkeleton } from "./components/SkeletonLoader";
import { useLanguage } from "./utils/LanguageContext";
import { ACTIVE_CROP_EVENT, getActiveCropName } from "./utils/activeCrop";
import { clearSessionClientPrefs, hydrateUserPreferences } from "./utils/userPreferences";
import api, { setSessionAuthToken } from "./services/api";

const AuthPage = lazy(() => import("./pages/AuthPage"));
const FarmSetup = lazy(() => import("./pages/FarmSetup"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const CropRecommendation = lazy(() => import("./pages/modules/CropRecommendation"));
const DiseaseDetection = lazy(() => import("./pages/modules/DiseaseDetection"));
const Weather = lazy(() => import("./pages/modules/Weather"));
const Soil = lazy(() => import("./pages/modules/Soil"));
const Fertilizer = lazy(() => import("./pages/modules/Fertilizer"));
const Irrigation = lazy(() => import("./pages/modules/Irrigation"));
const Satellite = lazy(() => import("./pages/modules/Satellite"));
const FarmingCalendar = lazy(() => import("./pages/modules/FarmingCalendar"));
const FarmHealthReport = lazy(() => import("./pages/modules/FarmHealthReport"));
const FarmHistoryModule = lazy(() => import("./pages/modules/FarmHistoryModule"));
const DigitalTwin = lazy(() => import("./pages/modules/DigitalTwin"));
const WhatIfSimulator = lazy(() => import("./pages/modules/WhatIfSimulator"));
const NextBestAction = lazy(() => import("./pages/modules/NextBestAction"));
const Market = lazy(() => import("./pages/modules/Market"));
const GovernmentSchemes = lazy(() => import("./pages/modules/GovernmentSchemes"));
const AgriculturalOfficers = lazy(() => import("./pages/modules/AgriculturalOfficers"));

function PageLoader() {
  return (
    <div style={{ padding: "20px" }}>
      <CardSkeleton lines={4} />
    </div>
  );
}

function AuthenticatedShell({ mobileOpen, setMobileOpen, user, onLogout }) {
  const { t } = useLanguage();
  return (
    <div className="app-layout">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      <main className="main-content" id="main-content">
        <Header
          setMobileOpen={setMobileOpen}
          user={user}
          onLogout={onLogout}
          onSwitchAccount={onLogout}
        />

        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>

        <footer className="app-footer">
          {t("footerCopyright")}
        </footer>
      </main>

      <MobileBottomNav />
    </div>
  );
}

export function AppRoutes() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [farm, setFarm] = useState(null);
  const [activeCropOverride, setActiveCropOverride] = useState(() => getActiveCropName(null));
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const syncActiveCrop = () => {
      setActiveCropOverride(getActiveCropName(farm));
    };
    window.addEventListener(ACTIVE_CROP_EVENT, syncActiveCrop);
    window.addEventListener("storage", syncActiveCrop);
    return () => {
      window.removeEventListener(ACTIVE_CROP_EVENT, syncActiveCrop);
      window.removeEventListener("storage", syncActiveCrop);
    };
  }, [farm]);

  const effectiveFarm = farm
    ? {
        ...farm,
        ...(activeCropOverride
          ? { currentCrop: activeCropOverride, primaryCrop: activeCropOverride }
          : {})
      }
    : farm;

  const handleLogout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Clear local session state even if logout request fails
    }
    setSessionAuthToken(null);
    clearSessionClientPrefs();
    setUser(null);
    setFarm(null);
    navigate("/login", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const onUnauthorized = () => {
      setSessionAuthToken(null);
      clearSessionClientPrefs();
      setUser(null);
      setFarm(null);
      navigate("/login", { replace: true });
    };
    window.addEventListener("agrisaarthi:unauthorized", onUnauthorized);
    return () => window.removeEventListener("agrisaarthi:unauthorized", onUnauthorized);
  }, [navigate]);

  useEffect(() => {
    let active = true;

    const initializeApp = async () => {
      if (active) setLoading(true);
      try {
        const userResponse = await api.get("/auth/me", { skipUnauthorizedEvent: true });
        if (!active) return;
        const me = userResponse.data?.user || null;
        if (me) {
          let loadedFarm = null;
          try {
            const farmResponse = await api.get("/farms/me", { skipUnauthorizedEvent: true });
            loadedFarm = farmResponse.data?.farm || null;
          } catch {
            loadedFarm = null;
          }
          if (active) {
            hydrateUserPreferences(me, loadedFarm);
            setFarm(loadedFarm);
            setUser(me);
          }
        } else {
          setUser(null);
          setFarm(null);
        }
      } catch {
        if (!active) return;
        setSessionAuthToken(null);
        setUser(null);
        setFarm(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    initializeApp();
    return () => { active = false; };
  }, []);

  const handleAuth = useCallback(async (authenticatedUser, sessionToken = null) => {
    if (sessionToken) {
      setSessionAuthToken(sessionToken);
    }

    if (!authenticatedUser) {
      setUser(null);
      setFarm(null);
      return;
    }

    let loadedFarm = null;
    try {
      const farmResponse = await api.get("/farms/me", { skipUnauthorizedEvent: true });
      loadedFarm = farmResponse.data?.farm || null;
    } catch (err) {
      if (err?.response?.status === 401) {
        setSessionAuthToken(null);
        setUser(null);
        setFarm(null);
        throw new Error(
          "Your browser blocked the cross-site login cookie. Please allow cookies for this site or ensure ENABLE_BEARER_AUTH=true is set on the backend service."
        );
      }
      loadedFarm = null;
    }

    hydrateUserPreferences(authenticatedUser, loadedFarm);
    setFarm(loadedFarm);
    setUser(authenticatedUser);
  }, []);

  const handleFarmSaved = useCallback((savedFarm) => {
    setFarm(savedFarm);
    navigate("/", { replace: true });
  }, [navigate]);

  const handleFarmUpdated = useCallback((updatedFarm) => {
    setFarm(updatedFarm);
  }, []);

  if (loading) {
    return <FarmAppSkeleton />;
  }

  return (
    <>
      <ColdStartBanner />
      <OfflineBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route
            path="/login"
            element={user ? <Navigate to={farm ? "/" : "/farm-setup"} replace /> : <AuthPage onAuth={handleAuth} initialMode="login" />}
          />
          <Route
            path="/register"
            element={user ? <Navigate to={farm ? "/" : "/farm-setup"} replace /> : <AuthPage onAuth={handleAuth} initialMode="register" />}
          />
          <Route
            path="/farm-setup"
            element={(
              <ProtectedRoute user={user} farm={farm} requireFarm={false}>
                <FarmSetup onFarmSaved={handleFarmSaved} userLocation={user} />
              </ProtectedRoute>
            )}
          />

          <Route
            element={(
              <ProtectedRoute user={user} farm={effectiveFarm}>
                <AuthenticatedShell
                  mobileOpen={mobileOpen}
                  setMobileOpen={setMobileOpen}
                  user={user}
                  onLogout={handleLogout}
                />
              </ProtectedRoute>
            )}
          >
            <Route index element={<Dashboard farm={effectiveFarm} user={user} />} />
            <Route path="/crops" element={<CropRecommendation farm={effectiveFarm} />} />
            <Route path="/disease" element={<DiseaseDetection farm={effectiveFarm} />} />
            <Route path="/weather" element={<Weather farm={effectiveFarm} />} />
            <Route path="/soil" element={<Soil farm={effectiveFarm} />} />
            <Route path="/fertilizer" element={<Fertilizer farm={effectiveFarm} />} />
            <Route path="/irrigation" element={<Irrigation farm={effectiveFarm} />} />
            <Route path="/satellite" element={<Satellite farm={effectiveFarm} />} />
            <Route path="/calendar" element={<FarmingCalendar farm={effectiveFarm} />} />
            <Route path="/health-report" element={<FarmHealthReport farm={effectiveFarm} user={user} />} />
            <Route path="/farm-history" element={<FarmHistoryModule farm={effectiveFarm} />} />
            <Route path="/digital-twin" element={<DigitalTwin farm={effectiveFarm} onFarmUpdated={handleFarmUpdated} />} />
            <Route path="/simulator" element={<WhatIfSimulator farm={effectiveFarm} />} />
            <Route path="/actions" element={<NextBestAction farm={effectiveFarm} />} />
            <Route path="/market" element={<Market farm={effectiveFarm} />} />
            <Route path="/schemes" element={<GovernmentSchemes farm={effectiveFarm} />} />
            <Route path="/officers" element={<AgriculturalOfficers farm={effectiveFarm} />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
