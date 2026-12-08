import { History } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import { useEffect, useState } from "react";
import api from "../../services/api";
import { useLanguage } from "../../utils/LanguageContext";
import { formatCropDisplay, getActiveCropName } from "../../utils/activeCrop";

const initialForm = {
  activityType: "Planting",
  cropName: "",
  date: "",
  quantity: "",
  unit: "",
  cost: "",
  notes: ""
};

function FarmHistory({ farm }) {
  const { tx } = useLanguage();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => ({
    ...initialForm,
    cropName: formatCropDisplay(getActiveCropName(farm)) || ""
  }));

  const loadRecords = async () => {
    try {
      const response = await api.get("/records");
      setRecords(response.data.records || []);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || tx("Unable to load farm records.", "ಕೃಷಿ ದಾಖಲೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.", "कृषि रिकॉर्ड लोड नहीं हो सके।"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        quantity: Number(form.quantity || 0),
        cost: Number(form.cost || 0)
      };

      if (editingId) {
        await api.put(`/records/${editingId}`, payload);
      } else {
        await api.post("/records", payload);
      }

      resetForm();
      setForm((prev) => ({ ...prev, cropName: formatCropDisplay(getActiveCropName(farm)) || "" }));
      await loadRecords();
    } catch (err) {
      setError(err.response?.data?.message || tx("Unable to save record.", "ದಾಖಲೆಯನ್ನು ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.", "रिकॉर्ड सहेजा नहीं जा सका।"));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (record) => {
    setEditingId(record._id);
    setForm({
      activityType: record.activityType,
      cropName: record.cropName,
      date: record.date ? new Date(record.date).toISOString().slice(0, 10) : "",
      quantity: record.quantity ?? "",
      unit: record.unit || "",
      cost: record.cost ?? "",
      notes: record.notes || ""
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm(tx("Delete this farm record?", "ಈ ಕೃಷಿ ದಾಖಲೆಯನ್ನು ಅಳಿಸುವುದೇ?", "क्या इस कृषि रिकॉर्ड को हटाएं?"))) return;

    try {
      await api.delete(`/records/${id}`);
      if (editingId === id) resetForm();
      await loadRecords();
    } catch (err) {
      setError(err.response?.data?.message || tx("Unable to delete record.", "ದಾಖಲೆಯನ್ನು ಅಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.", "रिकॉर्ड हटाया नहीं जा सका।"));
    }
  };

  return (
    <div className="farm-history-page dashboard">
      <div className="panel module-hero">
        <span className="welcome-label">{tx("FARM HISTORY", "ಕೃಷಿ ಇತಿಹಾಸ", "कृषि इतिहास")}</span>
        <h1>{tx("Recent Agricultural Records", "ಇತ್ತೀಚಿನ ಕೃಷಿ ದಾಖಲೆಗಳು", "हाल के कृषि रिकॉर्ड")}</h1>
        <p>{tx("Track planting, irrigation, fertilizers, pesticides and harvest activity.", "ಬಿತ್ತನೆ, ನೀರಾವರಿ, ರಸಗೊಬ್ಬರ, ಕೀಟನಾಶಕ ಮತ್ತು ಕೊಯ್ಲು ಚಟುವಟಿಕೆಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.", "बुवाई, सिंचाई, उर्वरक, कीटनाशक और कटाई की गतिविधियों को ट्रैक करें।")}</p>
      </div>

      <form onSubmit={handleSubmit} className="farm-record-form panel">
        <h2>{editingId ? tx("Edit Farm Activity", "ಕೃಷಿ ಚಟುವಟಿಕೆ ತಿದ್ದುಪಡಿ", "कृषि गतिविधि संपादित करें") : tx("Add Farm Activity", "ಕೃಷಿ ಚಟುವಟಿಕೆ ಸೇರಿಸಿ", "कृषि गतिविधि जोड़ें")}</h2>

        <div className="farm-form-grid">
          <div className="farm-input-group">
            <label>{tx("Activity Type", "ಚಟುವಟಿಕೆಯ ಪ್ರಕಾರ", "गतिविधि प्रकार")}</label>
            <select name="activityType" value={form.activityType} onChange={handleChange}>
              {[
                "Planting",
                "Fertilizer",
                "Irrigation",
                "Pesticide",
                "Harvest",
                "Other"
              ].map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="farm-input-group">
            <label>{tx("Crop Name", "ಬೆಳೆಯ ಹೆಸರು", "फसल का नाम")}</label>
            <input
              name="cropName"
              value={form.cropName}
              onChange={handleChange}
              placeholder="Example: Paddy, Cotton, Groundnut"
              required
            />
          </div>

          <div className="farm-input-group">
            <label>{tx("Date", "ದಿನಾಂಕ", "तारीख")}</label>
            <input type="date" name="date" value={form.date} onChange={handleChange} required />
          </div>

          <div className="farm-input-group">
            <label>{tx("Quantity", "ಪ್ರಮಾಣ", "मात्रा")}</label>
            <input type="number" name="quantity" min="0" step="0.01" value={form.quantity} onChange={handleChange} />
          </div>

          <div className="farm-input-group">
            <label>{tx("Unit", "ಘಟಕ", "इकाई")}</label>
            <input name="unit" value={form.unit} onChange={handleChange} placeholder="kg, litres, bags" />
          </div>

          <div className="farm-input-group">
            <label>{tx("Cost (₹)", "ವೆಚ್ಚ (₹)", "लागत (₹)")}</label>
            <input type="number" name="cost" min="0" step="0.01" value={form.cost} onChange={handleChange} />
          </div>
        </div>

        <div className="farm-input-group">
          <label>{tx("Notes", "ಟಿಪ್ಪಣಿಗಳು", "टिप्पणियाँ")}</label>
          <textarea name="notes" value={form.notes} onChange={handleChange} placeholder="Additional details..." />
        </div>

        <div className="record-form-actions">
          <button type="submit" className="primary-button" disabled={saving}>
            {saving
              ? tx("Saving...", "ಉಳಿಸಲಾಗುತ್ತಿದೆ...", "सहेजा जा रहा है...")
              : editingId
                ? tx("Update Activity", "ಚಟುವಟಿಕೆ ನವೀಕರಿಸಿ", "गतिविधि अपडेट करें")
                : tx("Save Farm Activity", "ಕೃಷಿ ಚಟುವಟಿಕೆ ಉಳಿಸಿ", "कृषि गतिविधि सहेजें")}
          </button>

          {editingId && (
            <button type="button" className="secondary-button" onClick={resetForm}>
              {tx("Cancel", "ರದ್ದುಮಾಡಿ", "रद्द करें")}
            </button>
          )}
        </div>
      </form>

      {error && <div className="auth-error">{error}</div>}

      <section className="farm-record-list panel">
        <h2>{tx("Farm Activity History", "ಕೃಷಿ ಚಟುವಟಿಕೆಗಳ ಇತಿಹಾಸ", "कृषि गतिविधि इतिहास")}</h2>

        {loading ? (
          <p>{tx("Loading records...", "ದಾಖಲೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...", "रिकॉर्ड लोड हो रहे हैं...")}</p>
        ) : records.length === 0 ? (
          <p>{tx("No farm activities recorded yet.", "ಇನ್ನೂ ಯಾವುದೇ ಕೃಷಿ ಚಟುವಟಿಕೆ ದಾಖಲಾಗಿಲ್ಲ.", "अभी तक कोई कृषि गतिविधि दर्ज नहीं की गई है।")}</p>
        ) : (
          records.map((record) => (
            <article key={record._id} className="farm-record-card">
              <div className="record-card-header">
                <div>
                  <h3>{record.cropName}</h3>
                  <span>{record.activityType}</span>
                </div>
                <strong>₹{Number(record.cost || 0)}</strong>
              </div>

              <p><strong>{tx("Date:", "ದಿನಾಂಕ:", "तारीख:")}</strong> {new Date(record.date).toLocaleDateString()}</p>
              <p><strong>{tx("Quantity:", "ಪ್ರಮಾಣ:", "मात्रा:")}</strong> {record.quantity || 0} {record.unit || tx("units", "ಘಟಕಗಳು", "इकाइयाँ")}</p>
              {record.notes && <p><strong>{tx("Notes:", "ಟಿಪ್ಪಣಿಗಳು:", "टिप्पणियाँ:")}</strong> {record.notes}</p>}

              <div className="record-actions">
                <button className="secondary-button" onClick={() => handleEdit(record)}>{tx("Edit", "ತಿದ್ದುಪಡಿ", "संपादित करें")}</button>
                <button className="danger-button" onClick={() => handleDelete(record._id)}>{tx("Delete", "ಅಳಿಸಿ", "हटाएं")}</button>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export default function FarmHistoryModule({ farm }) {
  return (
    <ModuleLayout
      title="Farm History"
      subtitle="Record and review sowing, irrigation, fertilizer, harvest, and input expenses for your farm."
      icon={History}
    >
      <FarmHistory farm={farm} />
    </ModuleLayout>
  );
}
