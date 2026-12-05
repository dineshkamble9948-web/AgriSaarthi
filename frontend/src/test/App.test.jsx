import { describe, it, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { axe } from "vitest-axe";

import { LanguageProvider } from "../utils/LanguageContext";
import AuthPage from "../pages/AuthPage";
import Dashboard from "../pages/Dashboard";
import WhatIfSimulator from "../pages/modules/WhatIfSimulator";
import SourceBadge from "../components/SourceBadge";
import Header from "../components/Header";
import ProtectedRoute from "../components/ProtectedRoute";

const sampleFarm = {
  _id: "f1",
  farmName: "Raichur Black Soil Farm",
  location: "Raichur, Karnataka",
  state: "Karnataka",
  district: "Raichur",
  area: 5,
  areaUnit: "acres",
  soilType: "Black Soil"
};

const sampleUser = {
  _id: "u1",
  name: "Ramesh Patil",
  email: "ramesh@example.com"
};

function renderWithProviders(ui, { route = "/" } = {}) {
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[route]}>
        {ui}
      </MemoryRouter>
    </LanguageProvider>
  );
}

describe("AgriSaarthi Frontend Tests & Accessibility", () => {
  it("renders SourceBadge variants cleanly and passes axe a11y", async () => {
    const { container } = renderWithProviders(
      <div>
        <SourceBadge source="live_api" />
        <SourceBadge source="official_dataset" />
        <SourceBadge source="synthetic_model" />
        <SourceBadge source="ml_model" />
        <SourceBadge source="fallback" />
      </div>
    );

    expect(screen.getByText(/Live API/i)).toBeInTheDocument();
    expect(screen.getByText(/Official Dataset/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic Model/i)).toBeInTheDocument();
    expect(screen.getByText(/ML Model/i)).toBeInTheDocument();
    expect(screen.getByText(/Cached \/ Fallback/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("renders AuthPage sign-in and register tabs and passes axe a11y", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AuthPage onAuth={() => {}} />);

    expect(screen.getByRole("heading", { name: /Welcome back/i })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Create Account/i }));
    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("redirects unauthenticated access away from protected routes to /login", () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/"
          element={(
            <ProtectedRoute token={null} user={null} farm={null}>
              <div>Secret Farm Dashboard</div>
            </ProtectedRoute>
          )}
        />
        <Route path="/login" element={<div>Login Screen Redirected</div>} />
      </Routes>,
      { route: "/" }
    );

    expect(screen.getByText("Login Screen Redirected")).toBeInTheDocument();
    expect(screen.queryByText("Secret Farm Dashboard")).not.toBeInTheDocument();
  });

  it("switches language between English, Kannada, and Hindi cleanly and persists selection", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <Header setMobileOpen={() => {}} user={sampleUser} onLogout={() => {}} onSwitchAccount={() => {}} />,
      { route: "/" }
    );

    const select = screen.getByLabelText(/Switch Language/i);
    await user.selectOptions(select, "kn");
    expect(localStorage.getItem("agrisaarthi_lang")).toBe("kn");
    expect(screen.getByRole("heading", { name: /ಡ್ಯಾಶ್‌ಬೋರ್ಡ್/i })).toBeInTheDocument();

    await user.selectOptions(select, "hi");
    expect(localStorage.getItem("agrisaarthi_lang")).toBe("hi");
    expect(screen.getByRole("heading", { name: /डैशबोर्ड/i })).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("renders Dashboard Today's Actions card from /api/actions/next MSW mock", async () => {
    renderWithProviders(<Dashboard farm={sampleFarm} user={sampleUser} />);

    await waitFor(() => {
      expect(screen.getByText(/Inspect Cotton bolls for moisture stress/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/No rain forecast in next 48h/i)).toBeInTheDocument();
  });

  it("renders WhatIfSimulator side-by-side comparison & highlights from /api/simulate", async () => {
    const { container } = renderWithProviders(<WhatIfSimulator farm={sampleFarm} />);

    await waitFor(() => {
      expect(screen.getByText(/Best by Profit/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Best by Lowest Water/i)).toBeInTheDocument();
    expect(screen.getByText(/Best by Lowest Risk/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });
});
