import ModuleLayout from "../../components/ModuleLayout";
import { useState, useEffect } from "react";
import api from "../../services/api";
import { useLanguage } from "../../utils/LanguageContext";
import SourceBadge from "../../components/SourceBadge";
import {
  enrichProcessTasks,
  getFallbackStepsForCrop,
  MAJOR_PROCESS_CROPS as MAJOR_CROPS
} from "../../utils/cropProcessFallback";
import { getActiveCropName, hasExplicitActiveCrop, matchCropProcessId } from "../../utils/activeCrop";
import { getSavedModulePrefs, saveModulePrefs } from "../../utils/userPreferences";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  Sparkles,
  BookOpen,
  PlayCircle
} from "lucide-react";

function FarmingCalendarPanel({ farm }) {
  const { lang, tx } = useLanguage();
  const savedCalendar = getSavedModulePrefs("farmingCalendar");
  const activeCropName = getActiveCropName(farm);
  const initialCrop = (hasExplicitActiveCrop(farm) || !savedCalendar?.selectedCrop)
    ? (activeCropName
        ? matchCropProcessId(activeCropName, "cotton")
        : (MAJOR_CROPS.find(
            (c) => c.id === String(farm?.currentCrop || "").toLowerCase() || c.name.toLowerCase().includes(String(farm?.currentCrop || "").toLowerCase())
          )?.id || "cotton"))
    : savedCalendar.selectedCrop;

  const [selectedCrop, setSelectedCrop] = useState(initialCrop);
  const [sowingDate, setSowingDate] = useState(() => savedCalendar?.sowingDate || new Date().toISOString().split("T")[0]);

  useEffect(() => {
    saveModulePrefs("farmingCalendar", { selectedCrop, sowingDate });
  }, [selectedCrop, sowingDate]);

  useEffect(() => {
    if (!farm?._id) return undefined;
    let active = true;
    api.get(`/farms/${farm._id}/crops`)
      .then((res) => {
        if (!active) return;
        const cycles = Array.isArray(res.data?.cycles) ? res.data.cycles : Array.isArray(res.data?.cropCycles) ? res.data.cropCycles : [];
        const currentCycle = cycles.find((c) => !c.actualHarvestDate) || cycles[0];
        if (currentCycle?.sowingDate) {
          setSowingDate(String(currentCycle.sowingDate).split("T")[0]);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [farm?._id]);
  const [tasks, setTasks] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    let active = true;
    const fetchCalendar = async () => {
      try {
        const response = await api.get("/calendar", {
          params: { crop: selectedCrop, sowingDate }
        });
        if (!active) return;
        const rawList = response.data?.tasks || [];
        setTasks(enrichProcessTasks(rawList, selectedCrop, sowingDate));
      } catch (err) {
        console.error("Calendar fetch error:", err);
        if (active) setTasks(getFallbackStepsForCrop(selectedCrop, sowingDate));
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchCalendar();
    return () => { active = false; };
  }, [selectedCrop, sowingDate]);

  const handleToggleTask = async (taskId, currentStatus) => {
    setTogglingId(taskId);
    const newStatus = !currentStatus;

    setTasks((prev) => prev.map((t) => (t.taskId === taskId ? { ...t, isCompleted: newStatus } : t)));

    try {
      await api.post("/calendar/toggle", { taskId, isCompleted: newStatus });
    } catch (err) {
      console.error("Task toggle failed:", err);
      setTasks((prev) => prev.map((t) => (t.taskId === taskId ? { ...t, isCompleted: currentStatus } : t)));
    } finally {
      setTogglingId(null);
    }
  };

  const completedCount = tasks.filter((t) => t.isCompleted).length;
  const progressPercent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const visibleTasks = tasks.filter((t) => {
    if (statusFilter === "pending") return !t.isCompleted;
    if (statusFilter === "completed") return t.isCompleted;
    return true;
  });

  return (
    <div className="panel farming-calendar-panel">
      <div className="panel-header" style={{ marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: 0 }}>
            <CalendarDays size={24} className="text-emerald-600" />
            {lang === "kn"
              ? "ಪ್ರಮುಖ ಬೆಳೆಗಳ ಕೃಷಿ ಪ್ರಕ್ರಿಯೆ ಮತ್ತು ಪ್ರಗತಿ ಟ್ರ್ಯಾಕರ್"
              : lang === "hi"
                ? "प्रमुख फसलों की खेती प्रक्रिया और प्रगति ट्रैकर"
                : "Major Crops Farming Process & Progress Tracker"}
          </h2>
          <SourceBadge source="official_dataset" label="UAS / ICAR Guide" />
        </div>
        <p style={{ color: "#64748b", margin: "0.25rem 0 0" }}>
          {tx(
            "Clear step-by-step farming guide for major crops—how to perform each step, common mistakes to avoid, YouTube videos, and progress tracking.",
            "ಪ್ರಮುಖ ಬೆಳೆಗಳ ಹಂತ-ಹಂತದ ಮಾರ್ಗದರ್ಶಿ, ತಪ್ಪುಗಳ ಎಚ್ಚರಿಕೆ, ವೀಡಿಯೊ ಟ್ಯುಟೋರಿಯಲ್ ಮತ್ತು ಪ್ರಗತಿ ಟ್ರ್ಯಾಕಿಂಗ್.",
            "प्रमुख फसलों के लिए चरण-दर-चरण खेती गाइड, आम गलतियों की चेतावनी, यूट्यूब वीडियो और प्रगति ट्रैकिंग।"
          )}
        </p>
      </div>

      {/* Major Crop Quick Chips */}
      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        {MAJOR_CROPS.map((crop) => {
          const isSelected = selectedCrop === crop.id;
          const label = lang === "kn" ? crop.kannada : lang === "hi" ? crop.hindi : crop.name;
          return (
            <button
              key={crop.id}
              type="button"
              onClick={() => setSelectedCrop(crop.id)}
              style={{
                padding: "0.4rem 0.85rem",
                borderRadius: "999px",
                fontSize: "0.85rem",
                fontWeight: "600",
                border: isSelected ? "1px solid #047857" : "1px solid #cbd5e1",
                background: isSelected ? "#047857" : "#ffffff",
                color: isSelected ? "#ffffff" : "#334155",
                cursor: "pointer"
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Controls: Crop, Sowing Date, and Progress */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "1rem", marginBottom: "1rem", background: "#f8fafc", padding: "1.1rem", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
        <div>
          <label htmlFor="process-crop-select" style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#334155", marginBottom: "0.35rem" }}>
            {tx("Select Major Crop", "ಪ್ರಮುಖ ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ", "प्रमुख फसल चुनें")}
          </label>
          <select
            id="process-crop-select"
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            style={{ width: "100%", padding: "0.55rem", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.92rem", background: "#ffffff" }}
          >
            {MAJOR_CROPS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {lang === "kn" ? `(${c.kannada})` : lang === "hi" ? `(${c.hindi})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="process-sowing-date" style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#334155", marginBottom: "0.35rem" }}>
            {tx("Sowing Date", "ಬಿತ್ತನೆ ದಿನಾಂಕ", "बुवाई की तारीख")}
          </label>
          <input
            id="process-sowing-date"
            type="date"
            value={sowingDate}
            onChange={(e) => setSowingDate(e.target.value)}
            style={{ width: "100%", padding: "0.52rem", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.92rem", background: "#ffffff" }}
          />
        </div>

        <div>
          <span style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "#334155", marginBottom: "0.35rem" }}>
            {tx("Process Progress", "ಕೃಷಿ ಪ್ರಗತಿ", "प्रक्रिया प्रगति")}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", height: "38px" }}>
            <div style={{ flex: 1, height: "10px", background: "#e2e8f0", borderRadius: "5px", overflow: "hidden" }}>
              <div style={{ width: `${progressPercent}%`, height: "100%", background: "#16a34a", transition: "width 0.3s ease" }} />
            </div>
            <span style={{ fontSize: "0.88rem", fontWeight: "700", color: "#15803d", minWidth: "74px" }}>
              {completedCount}/{tasks.length} ({progressPercent}%)
            </span>
          </div>
        </div>
      </div>

      {/* Step Filter Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem", flexWrap: "wrap" }}>
        {[
          { id: "all", label: `${tx("All Steps", "ಎಲ್ಲಾ ಹಂತಗಳು", "सभी चरण")} (${tasks.length})` },
          { id: "pending", label: `${tx("Remaining", "ಬಾಕಿ ಇರುವವು", "शेष")} (${tasks.length - completedCount})` },
          { id: "completed", label: `${tx("Completed", "ಪೂರ್ಣಗೊಂಡವು", "पूर्ण")} (${completedCount})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            style={{
              padding: "0.35rem 0.8rem",
              borderRadius: "6px",
              fontSize: "0.8rem",
              fontWeight: "600",
              border: statusFilter === tab.id ? "1px solid #16a34a" : "1px solid #cbd5e1",
              background: statusFilter === tab.id ? "#f0fdf4" : "#ffffff",
              color: statusFilter === tab.id ? "#166534" : "#475569",
              cursor: "pointer"
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "#64748b" }}>
          <Sparkles className="animate-spin" size={28} style={{ margin: "0 auto 0.5rem", color: "#16a34a" }} />
          <p>{lang === "kn" ? "ವೇಳಾಪಟ್ಟಿಯನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ..." : "Loading step-by-step crop farming process..."}</p>
        </div>
      ) : (
        <div style={{ position: "relative", paddingLeft: "1.25rem" }}>
          <div style={{ position: "absolute", left: "24px", top: "15px", bottom: "15px", width: "2px", background: "#cbd5e1" }} />

          <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
            {visibleTasks.map((task, idx) => {
              const isChecked = task.isCompleted;
              const isCurrent = task.isCurrentStage && !isChecked;
              return (
                <div
                  key={task.taskId}
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "1rem",
                    padding: "1.1rem",
                    background: isChecked ? "#f0fdf4" : isCurrent ? "#fefce8" : "#ffffff",
                    border: "1.5px solid",
                    borderColor: isChecked ? "#86efac" : isCurrent ? "#facc15" : "#e2e8f0",
                    borderRadius: "12px",
                    boxShadow: "0 2px 4px rgba(0,0,0,0.03)"
                  }}
                >
                  <button
                    type="button"
                    disabled={togglingId === task.taskId}
                    onClick={() => handleToggleTask(task.taskId, isChecked)}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      zIndex: 1,
                      marginTop: "2px"
                    }}
                    aria-label={isChecked ? `Mark ${task.stage} pending` : `Mark ${task.stage} completed`}
                    title={isChecked ? "Mark as pending" : "Mark step as completed"}
                  >
                    {isChecked ? (
                      <CheckCircle2 size={24} style={{ color: "#16a34a", background: "#ffffff", borderRadius: "50%" }} />
                    ) : (
                      <Circle size={24} style={{ color: isCurrent ? "#ca8a04" : "#94a3b8", background: "#ffffff", borderRadius: "50%" }} />
                    )}
                  </button>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: "700", padding: "0.2rem 0.55rem", borderRadius: "4px", backgroundColor: "#0f172a", color: "#ffffff" }}>
                          {tx("Step", "ಹಂತ", "चरण")} {idx + 1} · {task.dayRange || `Day ${task.dayOffset}`}
                        </span>
                        {isCurrent && (
                          <span style={{ fontSize: "0.72rem", fontWeight: "700", padding: "0.2rem 0.5rem", borderRadius: "999px", background: "#fef08a", color: "#854d0e" }}>
                            {tx("Active Stage Today", "ಇಂದಿನ ಸಕ್ರಿಯ ಹಂತ", "आज का सक्रिय चरण")}
                          </span>
                        )}
                        <strong style={{ fontSize: "1rem", color: isChecked ? "#15803d" : "#0f172a" }}>
                          {task.stage}
                        </strong>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span style={{ fontSize: "0.75rem", color: "#64748b", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                          <Clock size={12} />
                          {task.scheduledDate}
                        </span>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: "600",
                            padding: "0.15rem 0.45rem",
                            borderRadius: "10px",
                            background: task.category === "Fertilizer" ? "#e0e7ff" : task.category === "Sowing" ? "#fef3c7" : "#ecfdf5",
                            color: task.category === "Fertilizer" ? "#3730a3" : task.category === "Sowing" ? "#b45309" : "#065f46"
                          }}
                        >
                          {task.category}
                        </span>
                      </div>
                    </div>

                    <p style={{ margin: "0.5rem 0 0.75rem", fontSize: "0.9rem", color: "#334155", lineHeight: "1.45" }}>
                      {task.activity}
                    </p>

                    {/* How to Do This Step + Mistakes to Avoid */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.75rem", marginBottom: "0.75rem" }}>
                      {task.howToDoIt?.length > 0 && (
                        <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0.75rem" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", fontWeight: "700", color: "#166534", marginBottom: "0.35rem" }}>
                            <BookOpen size={14} /> {tx("How to Do This Step Correctly", "ಈ ಹಂತವನ್ನು ಸರಿಯಾಗಿ ಮಾಡುವ ವಿಧಾನ", "इस चरण को सही तरीके से कैसे करें")}
                          </div>
                          <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "0.8rem", color: "#334155", lineHeight: "1.45" }}>
                            {task.howToDoIt.map((point, pIdx) => (
                              <li key={pIdx}>{point}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {task.commonMistakes?.length > 0 && (
                        <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "0.75rem" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "0.8rem", fontWeight: "700", color: "#b45309", marginBottom: "0.35rem" }}>
                            <AlertTriangle size={14} /> {tx("Common Mistakes Farmers Make", "ರೈತರು ಮಾಡುವ ಸಾಮಾನ್ಯ ತಪ್ಪುಗಳು", "किसान द्वारा की जाने वाली आम गलतियाँ")}
                          </div>
                          <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "0.8rem", color: "#78350f", lineHeight: "1.45" }}>
                            {task.commonMistakes.map((mistake, mIdx) => (
                              <li key={mIdx}>{mistake}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Step-by-Step YouTube Tutorial Buttons */}
                    {task.youtubeVideo && (
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                        <a
                          href={task.youtubeVideo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "0.42rem 0.8rem",
                            borderRadius: "6px",
                            background: "#dc2626",
                            color: "#ffffff",
                            fontSize: "0.8rem",
                            fontWeight: "600",
                            textDecoration: "none"
                          }}
                        >
                          <PlayCircle size={15} />
                          {tx("Watch Step Video (YouTube)", "ಹಂತದ ವೀಡಿಯೊ ನೋಡಿ (YouTube)", "चरण वीडियो देखें (YouTube)")}
                        </a>
                        {task.youtubeVideo.kannadaUrl && (
                          <a
                            href={task.youtubeVideo.kannadaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "0.42rem 0.8rem",
                              borderRadius: "6px",
                              background: "#ffffff",
                              border: "1px solid #fca5a5",
                              color: "#b91c1c",
                              fontSize: "0.8rem",
                              fontWeight: "600",
                              textDecoration: "none"
                            }}
                          >
                            <PlayCircle size={15} />
                            ಕನ್ನಡ ವೀಡಿಯೊ ನೋಡಿ (Kannada Video)
                          </a>
                        )}
                        {task.youtubeVideo.hindiUrl && (
                          <a
                            href={task.youtubeVideo.hindiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "0.42rem 0.8rem",
                              borderRadius: "6px",
                              background: "#ffffff",
                              border: "1px solid #fca5a5",
                              color: "#991b1b",
                              fontSize: "0.8rem",
                              fontWeight: "600",
                              textDecoration: "none"
                            }}
                          >
                            <PlayCircle size={15} />
                            हिंदी वीडियो देखें (Hindi)
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Package of Practices Provenance */}
      <div style={{ marginTop: "2rem", padding: "1rem", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px", fontSize: "0.8rem", color: "#64748b", textAlign: "center" }}>
        <p style={{ margin: "0 0 0.35rem", fontWeight: "600", color: "#334155" }}>
          Official Provenance: University of Agricultural Sciences, Raichur / Dharwad & ICAR Package of Practices
        </p>
        <p style={{ margin: 0, lineHeight: "1.4" }}>
          Step-by-step operations cover Karnataka’s major crops with practical field mistakes highlighted so growers follow exact depth, spacing, and split nutrition schedules.
        </p>
      </div>
    </div>
  );
}

export default function FarmingCalendar({ farm }) {
  return (
    <ModuleLayout
      title="Crop Farming Process"
      subtitle="Step-by-step major crop cultivation guide, common mistake alerts, YouTube video tutorials, and progress tracking."
      icon={CalendarDays}
    >
      <FarmingCalendarPanel farm={farm} />
    </ModuleLayout>
  );
}
