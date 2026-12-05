import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import MobileBottomNav from "./components/MobileBottomNav";
import ErrorBoundary from "./components/ErrorBoundary";
import OfflineBanner from "./components/OfflineBanner";
import ColdStartBanner from "./components/ColdStartBanner";
import ProtectedRoute from "./components/ProtectedRoute";
import api from "./services/api";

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
    <div className="panel" role="status" aria-live="polite" style={{ margin: "20px", padding: "24px" }}>
      <div className="status-pill">Loading view...</div>
    </div>
  );
}

function AuthenticatedShell({ mobileOpen, setMobileOpen, user, onLogout }) {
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
          © 2026 AgriSaarthi. Smart farming for a better tomorrow.
        </footer>
      </main>

      <MobileBottomNav />
    </div>
  );
}

export function AppRoutes() {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => localStorage.getItem("agrisaarthi_token"));
  const [user, setUser] = useState(null);
  const [farm, setFarm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = useCallback(() => {
    localStorage.removeItem("agrisaarthi_token");
    setToken(null);
    setUser(null);
    setFarm(null);
    navigate("/login", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const onUnauthorized = () => handleLogout();
    window.addEventListener("agrisaarthi:unauthorized", onUnauthorized);
    return () => window.removeEventListener("agrisaarthi:unauthorized", onUnauthorized);
  }, [handleLogout]);

  useEffect(() => {
    let active = true;

    const initializeApp = async () => {
      if (!token) {
        if (active) setLoading(false);
        return;
      }

      if (active) setLoading(true);
      try {
        const [userResponse, farmResponse] = await Promise.all([
          api.get("/auth/me"),
          api.get("/farms/me")
        ]);
        if (!active) return;
        setUser(userResponse.data.user);
        setFarm(farmResponse.data.farm || null);
      } catch {
        if (!active) return;
        localStorage.removeItem("agrisaarthi_token");
        setToken(null);
        setUser(null);
        setFarm(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    initializeApp();
    return () => { active = false; };
  }, [token]);

  const handleAuth = useCallback((newToken, newUser) => {
    localStorage.setItem("agrisaarthi_token", newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const handleFarmSaved = useCallback((savedFarm) => {
    setFarm(savedFarm);
    navigate("/", { replace: true });
  }, [navigate]);

  const handleFarmUpdated = useCallback((updatedFarm) => {
    setFarm(updatedFarm);
  }, []);

  if (loading) {
    return (
      <div className="app-loading" role="status" aria-live="polite">
        <h2>AgriSaarthi</h2>
        <p>Loading your farm...</p>
      </div>
    );
  }

  return (
    <>
      <ColdStartBanner />
      <OfflineBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route
            path="/login"
            element={token && user ? <Navigate to={farm ? "/" : "/farm-setup"} replace /> : <AuthPage onAuth={handleAuth} initialMode="login" />}
          />
          <Route
            path="/register"
            element={token && user ? <Navigate to={farm ? "/" : "/farm-setup"} replace /> : <AuthPage onAuth={handleAuth} initialMode="register" />}
          />
          <Route
            path="/farm-setup"
            element={(
              <ProtectedRoute token={token} user={user} farm={farm} requireFarm={false}>
                <FarmSetup onFarmSaved={handleFarmSaved} userLocation={user} />
              </ProtectedRoute>
            )}
          />

          <Route
            element={(
              <ProtectedRoute token={token} user={user} farm={farm}>
                <AuthenticatedShell
                  mobileOpen={mobileOpen}
                  setMobileOpen={setMobileOpen}
                  user={user}
                  onLogout={handleLogout}
                />
              </ProtectedRoute>
            )}
          >
            <Route index element={<Dashboard farm={farm} user={user} />} />
            <Route path="/crops" element={<CropRecommendation farm={farm} />} />
            <Route path="/disease" element={<DiseaseDetection farm={farm} />} />
            <Route path="/weather" element={<Weather farm={farm} />} />
            <Route path="/soil" element={<Soil farm={farm} />} />
            <Route path="/fertilizer" element={<Fertilizer farm={farm} />} />
            <Route path="/irrigation" element={<Irrigation farm={farm} />} />
            <Route path="/satellite" element={<Satellite farm={farm} />} />
            <Route path="/calendar" element={<FarmingCalendar farm={farm} />} />
            <Route path="/health-report" element={<FarmHealthReport farm={farm} />} />
            <Route path="/farm-history" element={<FarmHistoryModule farm={farm} />} />
            <Route path="/digital-twin" element={<DigitalTwin farm={farm} onFarmUpdated={handleFarmUpdated} />} />
            <Route path="/simulator" element={<WhatIfSimulator farm={farm} />} />
            <Route path="/actions" element={<NextBestAction farm={farm} />} />
            <Route path="/market" element={<Market farm={farm} />} />
            <Route path="/schemes" element={<GovernmentSchemes farm={farm} />} />
            <Route path="/officers" element={<AgriculturalOfficers farm={farm} />} />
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
