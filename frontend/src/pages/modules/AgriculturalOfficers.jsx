import ModuleLayout from "../../components/ModuleLayout";
import { useState, useEffect } from "react";
import api from "../../services/api";
import { useLanguage } from "../../utils/LanguageContext";
import SourceBadge from "../../components/SourceBadge";
import {
  PhoneCall,
  MapPin,
  Mail,
  Clock,
  Compass,
  Store,
  ShieldCheck,
  ExternalLink,
  Phone,
  AlertCircle
} from "lucide-react";

const KARNATAKA_DISTRICTS = [
  "Raichur",
  "Bengaluru Urban",
  "Mysuru",
  "Belagavi",
  "Kalaburagi",
  "Ballari",
  "Vijayapura",
  "Dharwad"
];

const CATEGORIES = [
  "All",
  "Raitha Samparka Kendra",
  "Krishi Vigyan Kendra",
  "Joint Director of Agriculture",
  "University Extension",
  "Toll-Free Helpline"
];

function AgriculturalOfficersPanel({ farm }) {
  const { lang, tx } = useLanguage();
  const [district, setDistrict] = useState(farm?.district || "Raichur");
  const [taluk] = useState(farm?.taluk || farm?.village || "");
  const [category, setCategory] = useState("All");
  const [activeTab, setActiveTab] = useState("all");
  const [officers, setOfficers] = useState([]);
  const [shopsData, setShopsData] = useState(null);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchDirectoryAndShops = async () => {
      setLoading(true);
      setShopsLoading(true);
      setError(null);
      try {
        const params = { district };
        if (taluk) params.taluk = taluk;
        if (category !== "All") params.category = category;

        const shopParams = {
          district,
          ...(taluk ? { taluk } : {}),
          ...(farm?._id ? { farmId: farm._id } : {}),
          ...(farm?.latitude != null ? { latitude: farm.latitude } : {}),
          ...(farm?.longitude != null ? { longitude: farm.longitude } : {})
        };

        const [officersRes, shopsRes] = await Promise.all([
          api.get("/officers", { params }),
          api.get("/officers/shops", { params: shopParams }).catch(() => null)
        ]);
        const list = officersRes.data?.officers || officersRes.data?.data || [];
        setOfficers(list);
        if (shopsRes?.data?.success) {
          setShopsData(shopsRes.data);
        } else {
          setShopsData(null);
        }
      } catch (err) {
        console.error("Failed to load agricultural officers:", err);
        setError("Unable to load officer directory. Please try again.");
      } finally {
        setLoading(false);
        setShopsLoading(false);
      }
    };

    fetchDirectoryAndShops();
  }, [district, taluk, category, farm?._id, farm?.latitude, farm?.longitude]);

  return (
    <div className="panel officers-panel">
      <div className="panel-header" style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: 0 }}>
            <PhoneCall size={24} className="text-emerald-600" />
            {tx(
              "Agricultural Officers & Raitha Samparka Kendra (RSK) Directory",
              "ಕೃಷಿ ಅಧಿಕಾರಿಗಳು ಮತ್ತು ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK)",
              "कृषि अधिकारी और रैता संपर्क केंद्र (RSK) निर्देशिका"
            )}
          </h2>
          <SourceBadge source="official_dataset" />
        </div>
        <p style={{ color: "#64748b", margin: "0.25rem 0 0" }}>
          {tx(
            "Connect with Raitha Samparka Kendra (AAO), KVK Scientists, and nearby fertilizer, pesticide & insecticide advisory shops.",
            "ನಿಮ್ಮ ತಾಲೂಕಿನ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ ಅಧಿಕಾರಿಗಳು, KVK ವಿಜ್ಞಾನಿಗಳು ಮತ್ತು ಹತ್ತಿರದ ಗೊಬ್ಬರ, ಕೀಟನಾಶಕ ಅಂಗಡಿಗಳ ಮಾಹಿತಿ.",
            "अपने क्षेत्र के कृषि अधिकारियों (AAO), केवीके वैज्ञानिकों और नजदीकी उर्वरक व कीटनाशक दुकानों से जुड़ें।"
          )}
        </p>
      </div>

      {/* Quick Switch Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        {[
          { id: "all", label: tx("Officers & Nearby Input Shops", "ಎಲ್ಲಾ ಅಧಿಕಾರಿಗಳು ಮತ್ತು ಅಂಗಡಿಗಳು", "अधिकारी और नजदीकी दुकानें") },
          { id: "shops", label: tx("Fertilizer & Pesticide Shops Nearby", "ಹತ್ತಿರದ ಗೊಬ್ಬರ ಮತ್ತು ಕೀಟನಾಶಕ ಅಂಗಡಿಗಳು", "नजदीकी खाद व कीटनाशक दुकानें") },
          { id: "officers", label: tx("Agricultural Officers Only", "ಕೃಷಿ ಅಧಿಕಾರಿಗಳು ಮಾತ್ರ", "केवल कृषि अधिकारी") }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "0.45rem 0.9rem",
              borderRadius: "999px",
              fontSize: "0.85rem",
              fontWeight: "600",
              border: activeTab === tab.id ? "1px solid #047857" : "1px solid #cbd5e1",
              background: activeTab === tab.id ? "#047857" : "#ffffff",
              color: activeTab === tab.id ? "#ffffff" : "#334155",
              cursor: "pointer"
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Toll Free Helpline Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #047857 0%, #065f46 100%)",
          color: "#ffffff",
          borderRadius: "12px",
          padding: "1.25rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "1.5rem"
        }}
      >
        <div>
          <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", background: "rgba(255,255,255,0.2)", padding: "0.2rem 0.5rem", borderRadius: "4px" }}>
            {lang === "kn" ? "ಉಚಿತ ಸಹಾಯವಾಣಿ" : "TOLL-FREE GOVT HELPLINE"}
          </span>
          <h3 style={{ margin: "0.4rem 0 0.2rem", fontSize: "1.2rem", color: "#ffffff" }}>
            Kisan Call Center: 1800-180-1551
          </h3>
          <p style={{ margin: 0, fontSize: "0.85rem", opacity: 0.9 }}>
            {lang === "kn"
              ? "ಬೆಳೆ ರಕ್ಷಣೆ, ಹವಾಮಾನ ಮತ್ತು ಕೃಷಿ ಸಮಸ್ಯೆಗಳಿಗೆ 7 ದಿನಗಳೂ (ಬೆಳಿಗ್ಗೆ 6:00 - ರಾತ್ರಿ 10:00) ಲಭ್ಯ."
              : "Direct voice advisory in Kannada & English from agronomists (6:00 AM – 10:00 PM, 365 Days)."}
          </p>
        </div>

        <a
          href="tel:18001801551"
          style={{
            background: "#ffffff",
            color: "#065f46",
            padding: "0.6rem 1.2rem",
            borderRadius: "8px",
            fontWeight: "700",
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            fontSize: "0.9rem"
          }}
        >
          <Phone size={16} />
          {lang === "kn" ? "ಕರೆ ಮಾಡಿ" : "Call Now (Free)"}
        </a>
      </div>

      {/* Filter Controls */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "1.5rem", background: "#f8fafc", padding: "1rem", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
        <div>
          <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#475569", marginBottom: "0.3rem" }}>
            {lang === "kn" ? "ಜಿಲ್ಲೆ" : "District"}
          </label>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            style={{ width: "100%", padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.9rem", background: "#ffffff" }}
          >
            {KARNATAKA_DISTRICTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#475569", marginBottom: "0.3rem" }}>
            {lang === "kn" ? "ವಿಭಾಗ / ಪ್ರಕಾರ" : "Category"}
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{ width: "100%", padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.9rem", background: "#ffffff" }}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {activeTab !== "shops" && (loading ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "#64748b" }}>
          <p>{lang === "kn" ? "ಅಧಿಕಾರಿಗಳ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ..." : "Loading agricultural officers for your location..."}</p>
        </div>
      ) : error ? (
        <div style={{ padding: "1.5rem", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#991b1b", display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      ) : officers.length === 0 ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "8px" }}>
          <p>{lang === "kn" ? "ಯಾವುದೇ ಕಚೇರಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ." : "No officers found for the specified district or category."}</p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: "1.25rem" }}>
          {officers.map((officer) => (
            <div
              key={officer.id}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "1.25rem",
                boxShadow: "0 2px 4px rgba(0,0,0,0.02)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between"
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.5rem" }}>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: "600",
                      padding: "0.2rem 0.5rem",
                      borderRadius: "6px",
                      background: officer.category?.includes("Kendra") ? "#ecfdf5" : "#eff6ff",
                      color: officer.category?.includes("Kendra") ? "#047857" : "#1d4ed8"
                    }}
                  >
                    {officer.category}
                  </span>
                  <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: "500" }}>
                    {officer.district} {officer.taluk ? `• ${officer.taluk}` : ""}
                  </span>
                </div>

                <h3 style={{ fontSize: "1.05rem", fontWeight: "700", color: "#0f172a", margin: "0.25rem 0" }}>
                  {officer.name}
                </h3>
                <p style={{ fontSize: "0.85rem", color: "#047857", fontWeight: "600", margin: "0 0 0.5rem" }}>
                  {officer.officerName}
                </p>
                <p style={{ fontSize: "0.8rem", color: "#64748b", margin: "0 0 0.75rem" }}>
                  {officer.designation} • {officer.department}
                </p>

                <div style={{ fontSize: "0.85rem", color: "#475569", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem" }}>
                    <MapPin size={16} style={{ color: "#94a3b8", flexShrink: 0, marginTop: "2px" }} />
                    <span>{officer.officeAddress}</span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Clock size={16} style={{ color: "#94a3b8", flexShrink: 0 }} />
                    <span>{officer.officeTimings}</span>
                  </div>

                  {officer.email && (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <Mail size={16} style={{ color: "#94a3b8", flexShrink: 0 }} />
                      <a href={`mailto:${officer.email}`} style={{ color: "#0284c7", textDecoration: "none" }}>
                        {officer.email}
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem", paddingTop: "0.75rem", borderTop: "1px solid #f1f5f9" }}>
                <a
                  href={`tel:${officer.mobile || officer.phone}`}
                  style={{
                    flex: 1,
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: "0.4rem",
                    background: "#16a34a",
                    color: "#ffffff",
                    fontSize: "0.85rem",
                    fontWeight: "600",
                    padding: "0.5rem",
                    borderRadius: "6px",
                    textDecoration: "none"
                  }}
                >
                  <Phone size={14} />
                  <span>{officer.mobile || officer.phone}</span>
                </a>

                {officer.directionsUrl && (
                  <a
                    href={officer.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.3rem",
                      background: "#f1f5f9",
                      color: "#334155",
                      fontSize: "0.85rem",
                      fontWeight: "600",
                      padding: "0.5rem 0.75rem",
                      borderRadius: "6px",
                      textDecoration: "none"
                    }}
                  >
                    <Compass size={14} />
                    <span>{lang === "kn" ? "ಮಾರ್ಗ" : "Directions"}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}

      {/* Nearby Fertilizer, Pesticide & Insecticide Shops Section */}
      {activeTab !== "officers" && (
        <section style={{ marginTop: activeTab === "all" ? "2rem" : "0.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "0.75rem" }}>
            <div>
              <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: 0, fontSize: "1.15rem", color: "#0f172a" }}>
                <Store size={20} style={{ color: "#15803d" }} />
                {tx(
                  "Nearby Fertilizer, Pesticide & Insecticide Advisory Shops",
                  "ಹತ್ತಿರದ ಗೊಬ್ಬರ, ಕೀಟನಾಶಕ ಮತ್ತು ಶಿಲೀಂಧ್ರನಾಶಕ ಸಲಹಾ ಕೇಂದ್ರಗಳು",
                  "नजदीकी उर्वरक, कीटनाशक और कृषि सलाह केंद्र"
                )}
              </h3>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                {shopsData?.liveNote || `Find licensed fertilizer, pesticide, and insecticide advice centers around ${district}.`}
              </p>
            </div>
            <SourceBadge source={shopsData?.source || "official_dataset"} />
          </div>

          {shopsLoading ? (
            <div style={{ padding: "1.5rem", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "8px" }}>
              Checking nearby agro-input shops and RSK fertilizer counters...
            </div>
          ) : shopsData ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {/* Live Google Maps Proximity Search Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.9rem" }}>
                {(shopsData.quickNearbySearches || []).map((searchItem) => (
                  <a
                    key={searchItem.id}
                    href={searchItem.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      padding: "1rem",
                      borderRadius: "10px",
                      border: "1px solid #bbf7d0",
                      background: "#f0fdf4",
                      textDecoration: "none",
                      color: "#0f172a",
                      gap: "0.5rem"
                    }}
                  >
                    <div>
                      <span style={{ fontSize: "0.72rem", fontWeight: "700", color: "#166534", textTransform: "uppercase" }}>
                        {searchItem.category}
                      </span>
                      <h4 style={{ margin: "0.25rem 0", fontSize: "0.95rem", color: "#14532d" }}>{searchItem.title}</h4>
                      <p style={{ margin: 0, fontSize: "0.8rem", color: "#475569" }}>{searchItem.description}</p>
                    </div>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", fontWeight: "700", color: "#15803d" }}>
                      <ExternalLink size={14} /> {tx("Open Nearby Shops on Map", "ನಕ್ಷೆಯಲ್ಲಿ ಹತ್ತಿರದ ಅಂಗಡಿಗಳನ್ನು ತೆರೆಯಿರಿ", "मैप पर नजदीकी दुकानें देखें")}
                    </span>
                  </a>
                ))}
              </div>

              {/* Live Mapped OpenStreetMap Shops (when available) */}
              {shopsData.liveShops?.length > 0 && (
                <div>
                  <h4 style={{ margin: "0 0 0.65rem", fontSize: "0.95rem", color: "#1e293b" }}>
                    Mapped Agro-Input Locations Near {shopsData.locationLabel}
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "0.9rem" }}>
                    {shopsData.liveShops.map((shop) => (
                      <div
                        key={shop.id}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                          padding: "1rem",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: "0.65rem"
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem" }}>
                            <span style={{ fontSize: "0.72rem", fontWeight: "700", padding: "2px 7px", borderRadius: "999px", background: "#eff6ff", color: "#1d4ed8" }}>
                              {shop.category}
                            </span>
                            <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#475569" }}>
                              {shop.distanceKm} km away
                            </span>
                          </div>
                          <h5 style={{ margin: "0 0 0.25rem", fontSize: "0.98rem", color: "#0f172a" }}>{shop.name}</h5>
                          <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748b" }}>{shop.address}</p>
                        </div>
                        <a
                          href={shop.directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-flex",
                            justifyContent: "center",
                            alignItems: "center",
                            gap: "0.35rem",
                            padding: "0.45rem 0.75rem",
                            borderRadius: "6px",
                            background: "#16a34a",
                            color: "#ffffff",
                            fontSize: "0.82rem",
                            fontWeight: "600",
                            textDecoration: "none"
                          }}
                        >
                          <Compass size={14} /> Directions
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verified RSK / KVK Input & Spray Advisory Counters */}
              {shopsData.rskInputCounters?.length > 0 && (
                <div>
                  <h4 style={{ margin: "0 0 0.65rem", fontSize: "0.95rem", color: "#1e293b" }}>
                    {tx("Verified Govt RSK & KVK Input Advice Counters", "ಅಧಿಕೃತ ಸರ್ಕಾರಿ RSK & KVK ಸಲಹಾ ಕೇಂದ್ರಗಳು", "सत्यापित सरकारी RSK व KVK सलाह केंद्र")} ({district})
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "0.9rem" }}>
                    {shopsData.rskInputCounters.map((counter) => (
                      <div
                        key={counter.id}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #cbd5e1",
                          borderRadius: "10px",
                          padding: "1rem",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: "0.6rem"
                        }}
                      >
                        <div>
                          <span style={{ fontSize: "0.72rem", fontWeight: "700", color: "#047857", background: "#ecfdf5", padding: "2px 7px", borderRadius: "6px" }}>
                            {counter.type}
                          </span>
                          <h5 style={{ margin: "0.4rem 0 0.2rem", fontSize: "0.96rem", color: "#0f172a" }}>{counter.name}</h5>
                          <p style={{ margin: "0 0 0.35rem", fontSize: "0.8rem", color: "#64748b" }}>{counter.address}</p>
                          <p style={{ margin: 0, fontSize: "0.78rem", color: "#475569" }}>
                            <strong>Advice on:</strong> {(counter.advisoryTopics || []).join(" · ")}
                          </p>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <a
                            href={`tel:${counter.phone}`}
                            style={{ flex: 1, display: "inline-flex", justifyContent: "center", alignItems: "center", gap: "4px", padding: "0.45rem", background: "#047857", color: "#fff", borderRadius: "6px", fontSize: "0.8rem", fontWeight: "600", textDecoration: "none" }}
                          >
                            <Phone size={13} /> {counter.phone}
                          </a>
                          <a
                            href={counter.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "0.45rem 0.7rem", background: "#f1f5f9", color: "#334155", borderRadius: "6px", fontSize: "0.8rem", fontWeight: "600", textDecoration: "none" }}
                          >
                            <Compass size={13} /> Map
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Buyer Safety Checklist */}
              <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px", padding: "1rem" }}>
                <h4 style={{ display: "flex", alignItems: "center", gap: "6px", margin: "0 0 0.45rem", fontSize: "0.92rem", color: "#92400e" }}>
                  <ShieldCheck size={17} /> {tx("Safe Buying Checklist Before Purchasing Fertilizers or Insecticides", "ಗೊಬ್ಬರ ಅಥವಾ ಕೀಟನಾಶಕ ಖರೀದಿಸುವ ಮೊದಲು ಸುರಕ್ಷತಾ ಪರಿಶೀಲನೆ", "उर्वरक या कीटनाशक खरीदने से पहले सुरक्षित जांच सूची")}
                </h4>
                <ul style={{ margin: 0, paddingLeft: "1.2rem", fontSize: "0.82rem", color: "#78350f", lineHeight: "1.5" }}>
                  {(shopsData.buyerSafetyChecklist || []).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </section>
      )}

      {/* Official Directory Provenance */}
      <div style={{ marginTop: "2rem", padding: "1rem", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px", fontSize: "0.8rem", color: "#64748b", textAlign: "center" }}>
        <p style={{ margin: "0 0 0.35rem", fontWeight: "600", color: "#334155" }}>
          Official Government Data Provenance: Department of Agriculture, Karnataka (agri.karnataka.gov.in) & ICAR-ATARI
        </p>
        <p style={{ margin: 0, lineHeight: "1.4" }}>
          All contact details represent verified public offices for Raitha Samparka Kendras (RSK) and Krishi Vigyan Kendras (KVK). For immediate 24/7 central government agronomic advisory in Kannada, call the toll-free Kisan Call Center at 1800-180-1551.
        </p>
      </div>
    </div>
  );
}

export default function AgriculturalOfficers({ farm }) {
  return (
    <ModuleLayout
      title="Agricultural Expert Support"
      subtitle="District Raitha Samparka Kendra (RSK) officers, Krishi Vigyan Kendra (KVK) experts, and helpline contacts."
      icon={PhoneCall}
    >
      <AgriculturalOfficersPanel farm={farm} />
    </ModuleLayout>
  );
}
