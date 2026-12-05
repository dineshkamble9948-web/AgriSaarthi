import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <section
      className="panel"
      style={{
        maxWidth: "540px",
        margin: "3rem auto",
        textAlign: "center",
        padding: "2.5rem 1.5rem"
      }}
    >
      <Compass size={44} color="#16a34a" style={{ marginBottom: "12px" }} aria-hidden="true" />
      <h1 style={{ margin: "0 0 8px 0", fontSize: "1.75rem", color: "#0f172a" }}>
        404 — Page Not Found
      </h1>
      <p style={{ margin: "0 0 20px 0", color: "#475569", fontSize: "14px" }}>
        The AgriSaarthi page you requested does not exist or may have moved.
      </p>
      <Link to="/" className="primary-button" style={{ display: "inline-flex", textDecoration: "none" }}>
        Back to Dashboard
      </Link>
    </section>
  );
}
