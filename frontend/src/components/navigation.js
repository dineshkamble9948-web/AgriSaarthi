import {
  Calculator,
  CalendarDays,
  CloudSun,
  Droplets,
  FileCheck,
  FlaskConical,
  History,
  Landmark,
  LayoutDashboard,
  Lightbulb,
  Map,
  PhoneCall,
  Satellite,
  ScanSearch,
  Sprout,
  TrendingUp
} from "lucide-react";

const navigation = [
  {
    title: "MAIN MENU",
    items: [
      { name: "Dashboard", path: "/", icon: LayoutDashboard },
      { name: "Crop Recommendation", path: "/crops", icon: Sprout },
      { name: "Disease Detection", path: "/disease", icon: ScanSearch },
      { name: "Weather Intelligence", path: "/weather", icon: CloudSun },
      { name: "Fertilizer & Soil", path: "/soil", icon: FlaskConical },
      { name: "Smart Irrigation", path: "/irrigation", icon: Droplets },
      { name: "Satellite Monitoring", path: "/satellite", icon: Satellite },
      { name: "Farming Calendar", path: "/calendar", icon: CalendarDays },
      { name: "Farm Health Report", path: "/health-report", icon: FileCheck }
    ]
  },
  {
    title: "FARM MANAGEMENT",
    items: [
      { name: "Farm History", path: "/farm-history", icon: History },
      { name: "Farm Digital Twin", path: "/digital-twin", icon: Map },
      { name: "What-If Simulation", path: "/simulator", icon: Calculator },
      { name: "Next Best Action", path: "/actions", icon: Lightbulb },
      { name: "Market Intelligence", path: "/market", icon: TrendingUp },
      { name: "Government Schemes", path: "/schemes", icon: Landmark },
      { name: "Agricultural Expert Support", path: "/officers", icon: PhoneCall }
    ]
  }
];

export const routeItems = [
  ...navigation.flatMap((group) => group.items),
  { name: "Fertilizer Schedule", path: "/fertilizer", icon: FlaskConical }
];

export function getPathForPage(pageName) {
  if (!pageName) return "/";
  const match = routeItems.find((item) => item.name === pageName);
  return match ? match.path : "/";
}

export function getPageTitleByPath(pathname) {
  const normalized = pathname && pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
  const match = routeItems.find((item) => item.path === normalized);
  return match ? match.name : "Dashboard";
}

export default navigation;
