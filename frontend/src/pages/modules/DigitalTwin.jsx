import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Map as MapIcon } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import DigitalTwinDashboard from "../DigitalTwinDashboard";
import { getPathForPage } from "../../components/navigation";

export default function DigitalTwin({ farm, onFarmUpdated }) {
  const navigate = useNavigate();

  const handleNavigatePage = useCallback((pageName) => {
    navigate(getPathForPage(pageName));
  }, [navigate]);

  return (
    <ModuleLayout
      title="Farm Digital Twin"
      subtitle="Monitor mapped plots, crop phenology, SoilGrids layers, NDVI trends, and farm history timeline."
      icon={MapIcon}
    >
      <div className="digital-twin-module">
        <DigitalTwinDashboard
          farm={farm}
          setActivePage={handleNavigatePage}
          onFarmUpdated={onFarmUpdated}
        />
      </div>
    </ModuleLayout>
  );
}
