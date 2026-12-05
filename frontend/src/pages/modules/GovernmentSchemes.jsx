import { Landmark } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import GovernmentSchemesPanel from "../GovernmentSchemesPanel";

export default function GovernmentSchemes({ farm }) {
  return (
    <ModuleLayout
      title="Government Schemes"
      subtitle="Browse verified Karnataka & Central agricultural subsidies, crop insurance, and farm credit programs."
      icon={Landmark}
    >
      <GovernmentSchemesPanel farm={farm} />
    </ModuleLayout>
  );
}
