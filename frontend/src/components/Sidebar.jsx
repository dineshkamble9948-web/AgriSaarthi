
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Sprout,
  X,
  Leaf
} from "lucide-react";
import navigation from "./navigation";
import { useLanguage } from "../utils/LanguageContext";
import { ACTIVE_CROP_EVENT, formatCropDisplay, getActiveCropName } from "../utils/activeCrop";

export default function Sidebar({ mobileOpen, setMobileOpen }) {
  const { t } = useLanguage();
  const [activeCrop, setActiveCrop] = useState(() => getActiveCropName());

  useEffect(() => {
    const refreshCrop = () => setActiveCrop(getActiveCropName());
    window.addEventListener(ACTIVE_CROP_EVENT, refreshCrop);
    window.addEventListener("storage", refreshCrop);
    return () => {
      window.removeEventListener(ACTIVE_CROP_EVENT, refreshCrop);
      window.removeEventListener("storage", refreshCrop);
    };
  }, []);

  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`} aria-label="Primary Sidebar Navigation">
        <div className="brand">
          <div className="brand-icon">
            <Leaf size={23} />
          </div>

          <div>
            <h2>AgriSaarthi</h2>
            <span>{t("platformSub")}</span>
          </div>

          <button className="mobile-close" type="button" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="farm-selector">
          <div className="farm-avatar">F</div>
          <div>
            <strong>{t("myFarm")}</strong>
            <span>{activeCrop ? `${formatCropDisplay(activeCrop)} · ${t("primaryFarmland")}` : t("primaryFarmland")}</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main Menu">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-heading">{t(group.title)}</p>

              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === "/"}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                    style={{ textDecoration: "none" }}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={19} strokeWidth={1.8} />
                    <span>{t(item.name)}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <Sprout size={22} aria-hidden="true" />
            <strong>{t("growingSmarter")}</strong>
            <span>{t("growingSmarterSub")}</span>
          </div>

          <div className="sidebar-version">AgriSaarthi v1.0 · Smart Farming</div>
        </div>
      </aside>
    </>
  );
}
