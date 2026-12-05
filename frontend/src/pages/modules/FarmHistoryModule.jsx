import { History } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import FarmHistory from "../FarmHistory";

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
