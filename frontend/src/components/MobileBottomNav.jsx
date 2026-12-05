import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Map,
  Sprout,
  TrendingUp,
  Landmark
} from "lucide-react";
import { useLanguage } from "../utils/LanguageContext";

export default function MobileBottomNav() {
  const { lang } = useLanguage();

  const navItems = [
    {
      id: "Dashboard",
      label: lang === "kn" ? "ಮುಖಪುಟ" : lang === "hi" ? "होम" : "Home",
      icon: LayoutDashboard,
      path: "/"
    },
    {
      id: "My Farm",
      label: lang === "kn" ? "ನನ್ನ ಜಮೀನು" : lang === "hi" ? "मेरा खेत" : "My Farm",
      icon: Map,
      path: "/digital-twin"
    },
    {
      id: "Advisory",
      label: lang === "kn" ? "ಸಲಹೆ" : lang === "hi" ? "सलाह" : "Advisory",
      icon: Sprout,
      path: "/crops"
    },
    {
      id: "Market",
      label: lang === "kn" ? "ಮಾರುಕಟ್ಟೆ" : lang === "hi" ? "मंडी" : "Market",
      icon: TrendingUp,
      path: "/market"
    },
    {
      id: "Schemes",
      label: lang === "kn" ? "ಯೋಜನೆಗಳು" : lang === "hi" ? "योजनाएं" : "Schemes",
      icon: Landmark,
      path: "/schemes"
    }
  ];

  return (
    <nav
      className="mobile-bottom-nav"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        height: "64px",
        backgroundColor: "#ffffff",
        borderTop: "1px solid #e2e8f0",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-around",
        zIndex: 1000,
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        boxShadow: "0 -2px 10px rgba(0, 0, 0, 0.05)"
      }}
      aria-label="Mobile Bottom Navigation"
    >
      {navItems.map((item) => {
        const Icon = item.icon;

        return (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === "/"}
            style={({ isActive }) => ({
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minWidth: "48px",
              minHeight: "48px",
              textDecoration: "none",
              padding: "4px 8px",
              color: isActive ? "#15803d" : "#64748b",
              fontWeight: isActive ? "700" : "500",
              transition: "all 0.15s ease",
              touchAction: "manipulation"
            })}
          >
            {({ isActive }) => (
              <>
                <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} />
                <span style={{ fontSize: "0.68rem", marginTop: "3px" }}>
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}
