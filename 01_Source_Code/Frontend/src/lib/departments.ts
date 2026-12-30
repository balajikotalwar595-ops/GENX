import type { ComplaintCategory } from "@/types/dashboard";

export const CATEGORY_DEPARTMENTS: Record<ComplaintCategory, string> = {
  "Roads & Infrastructure": "Public Works Department",
  "Water Supply": "Municipal Water & Sewerage Board",
  Sanitation: "Solid Waste & Sanitation Department",
  Electricity: "Civic Streetlight & Electrical Division",
  "Public Safety": "Municipal Traffic & Public Safety Cell",
  "Parks & Environment": "Parks & Horticulture Wing",
};

export const REAL_DEPARTMENTS: readonly string[] = Object.values(CATEGORY_DEPARTMENTS);
