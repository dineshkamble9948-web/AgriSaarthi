import { CalendarDays } from "lucide-react";
import ModuleLayout from "../../components/ModuleLayout";
import FarmingCalendarPanel from "../FarmingCalendarPanel";

export default function FarmingCalendar({ farm }) {
  return (
    <ModuleLayout
      title="Farming Calendar"
      subtitle="Stage-by-stage agronomic timeline and fertilizer/irrigation interventions based on UAS Raichur & ICAR practices."
      icon={CalendarDays}
    >
      <FarmingCalendarPanel farm={farm} />
    </ModuleLayout>
  );
}
