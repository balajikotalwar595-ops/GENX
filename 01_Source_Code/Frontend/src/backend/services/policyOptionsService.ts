import { getPrisma } from "@/backend/database/prisma";
import type { ComplaintCategory } from "@/types/dashboard";

export const KNOWN_NANDED_TALUKAS = [
  "Ardhapur",
  "Bhokar",
  "Biloli",
  "Degloor",
  "Dharmabad",
  "Hadgaon",
  "Himayatnagar",
  "Kandhar",
  "Kinwat",
  "Loha",
  "Mahur",
  "Mudkhed",
  "Mukhed",
  "Naigaon",
  "Nanded",
  "Umri",
] as const;

export interface PolicyCategoryOption {
  categoryId: string;
  category: string;
  subcategory: string;
  defaultPriority: string;
  uiCategory: ComplaintCategory | "";
}

export interface PolicyOptionsPayload {
  policyVersion: string | null;
  categories: PolicyCategoryOption[];
  talukas: string[];
}

export function mapPolicyCategoryToUiCategory(
  policyCategory: string,
  subcategory?: string,
): ComplaintCategory | "" {
  const cat = policyCategory.trim().toLowerCase();
  const sub = (subcategory ?? "").trim().toLowerCase();

  if (cat.includes("road") || cat.includes("transport")) return "Roads & Infrastructure";
  if (cat.includes("water")) return "Water Supply";
  if (cat.includes("sanitation") || cat.includes("drainage")) return "Sanitation";
  if (cat.includes("electric") || cat.includes("lighting")) return "Electricity";
  if (
    cat.includes("safety") ||
    cat.includes("women") ||
    cat.includes("child") ||
    cat.includes("disaster")
  ) {
    return "Public Safety";
  }
  if (sub.includes("park") || cat.includes("park") || cat.includes("environment")) {
    return "Parks & Environment";
  }
  return "";
}

/**
 * Returns non-PII active policy categories and district talukas for citizen dropdowns
 * and AI intake validation. Never exposes internal webhooks, duty emails, or rules.
 */
export async function getActivePolicyOptions(): Promise<PolicyOptionsPayload> {
  const prisma = getPrisma();
  const activeVersion = await prisma.policyVersion.findFirst({
    where: { isActive: true },
    orderBy: { activatedAt: "desc" },
    select: { version: true },
  });

  if (!activeVersion) {
    return {
      policyVersion: null,
      categories: [],
      talukas: [...KNOWN_NANDED_TALUKAS],
    };
  }

  const [categoryRows, localTalukaRows] = await Promise.all([
    prisma.policyCategory.findMany({
      where: { policyVersion: activeVersion.version },
      orderBy: [{ category: "asc" }, { categoryId: "asc" }],
      select: {
        categoryId: true,
        category: true,
        subcategory: true,
        defaultPriority: true,
      },
    }),
    prisma.policyLocalRule.findMany({
      where: { policyVersion: activeVersion.version },
      select: { taluka: true },
      distinct: ["taluka"],
    }),
  ]);

  const talukaSet = new Set<string>(KNOWN_NANDED_TALUKAS);
  for (const row of localTalukaRows) {
    if (row.taluka.trim()) talukaSet.add(row.taluka.trim());
  }

  return {
    policyVersion: activeVersion.version,
    categories: categoryRows.map((c) => ({
      categoryId: c.categoryId,
      category: c.category,
      subcategory: c.subcategory,
      defaultPriority: c.defaultPriority,
      uiCategory: mapPolicyCategoryToUiCategory(c.category, c.subcategory),
    })),
    talukas: Array.from(talukaSet).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Server-only lookup returning active policy category IDs that require sensitive
 * or identity-hiding handling so external LLM calls can be short-circuited.
 */
export async function getProtectedPolicyCategoryIds(): Promise<Set<string>> {
  const prisma = getPrisma();
  const activeVersion = await prisma.policyVersion.findFirst({
    where: { isActive: true },
    orderBy: { activatedAt: "desc" },
    select: { version: true },
  });
  if (!activeVersion) return new Set();
  const rows = await prisma.policyCategory.findMany({
    where: {
      policyVersion: activeVersion.version,
      OR: [{ sensitive: true }, { identityHiding: true }],
    },
    select: { categoryId: true },
  });
  return new Set(rows.map((r) => r.categoryId.trim().toUpperCase()));
}
