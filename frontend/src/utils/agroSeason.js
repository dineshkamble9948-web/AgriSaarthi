export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

/**
 * Derive current Indian agricultural season (Kharif / Rabi / Summer) from a Date.
 * - Kharif (SW Monsoon): June (5) – October (9)
 * - Rabi (Winter / Post-Monsoon): November (10) – February (1)
 * - Summer (Zaid / Pre-Monsoon): March (2) – May (4)
 */
export function getCurrentKharifRabiSummerSeason(date = new Date()) {
  const monthIdx = date.getMonth();
  if (monthIdx >= 5 && monthIdx <= 9) return "Kharif";
  if (monthIdx === 10 || monthIdx === 11 || monthIdx <= 1) return "Rabi";
  return "Summer";
}

export function getCurrentMonthName(date = new Date()) {
  return MONTH_NAMES[date.getMonth()] || "June";
}

export function getSeasonForMonth(monthName = "") {
  const idx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === String(monthName || "").trim().toLowerCase());
  if (idx < 0) return getCurrentKharifRabiSummerSeason();
  if (idx >= 5 && idx <= 9) return "Kharif";
  if (idx === 10 || idx === 11 || idx <= 1) return "Rabi";
  return "Summer";
}
