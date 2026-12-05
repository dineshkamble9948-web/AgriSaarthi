import { FileCheck } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import FarmHealthReportPanel from "../FarmHealthReportPanel";

export default function FarmHealthReport({ farm }) {
  return (
    <ModuleLayout
      title="Farm Health Report"
      subtitle="Generate and export a printable plot health report uniting soil, weather, fertilizer doses, and irrigation guidance."
      icon={FileCheck}
    >
      <FarmHealthReportPanel farm={farm} />
    </ModuleLayout>
  );
}
