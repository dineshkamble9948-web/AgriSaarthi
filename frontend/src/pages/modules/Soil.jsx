import { FlaskConical } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import SoilIntelligence from "../SoilIntelligence";

export default function Soil({ farm }) {
  return (
    <ModuleLayout
      title="Fertilizer & Soil"
      subtitle="Soil Health Card nutrient diagnostics, SoilGrids modelled estimates, and ICAR STCR fertilizer doses."
      icon={FlaskConical}
    >
      <SoilIntelligence farm={farm} />
    </ModuleLayout>
  );
}
