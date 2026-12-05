import { PhoneCall } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import AgriculturalOfficersPanel from "../AgriculturalOfficersPanel";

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
