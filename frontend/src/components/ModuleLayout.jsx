import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "../utils/LanguageContext";

export default function ModuleLayout({
  title,
  subtitle,
  icon: Icon,
  backTo = "/",
  children
}) {
  const { t } = useLanguage();

  return (
    <div className="module-page">
      <div className="panel module-hero">
        <div className="module-hero-left">
          <div className="module-hero-icon">
            {Icon && <Icon size={28} aria-hidden="true" />}
          </div>
          <div>
            <h1>{t(title)}</h1>
            {subtitle && <p>{t(subtitle)}</p>}
          </div>
        </div>

        <Link className="secondary-button" to={backTo} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <ArrowLeft size={16} aria-hidden="true" />
          {t("backToDashboard") || "Back to Dashboard"}
        </Link>
      </div>

      {children}
    </div>
  );
}
