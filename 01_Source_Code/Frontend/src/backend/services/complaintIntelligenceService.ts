import crypto from "node:crypto";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed } from "ai";
import { getPgPool, getPrisma } from "@/backend/database/prisma";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import {
  buildGoogleEmbeddingOptions,
  getEmbeddingModelId,
  toPgVectorLiteral,
} from "@/backend/services/ragEmbedding";
import {
  extractSavedOfficerSuggestion,
  type OfficerAiSuggestion,
} from "@/backend/services/officerSuggestionService";
import {
  findSimilarGrievancesByVector,
  type SimilarGrievanceMatch,
} from "@/backend/services/ragSearchService";
import type { Prisma } from "@/generated/prisma/client";

const KNOWN_NANDED_TALUKAS = [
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

const DEFAULT_FALLBACK_SLA_DAYS = 5;
const DEFAULT_SUPERVISOR_HOURS = 24;
const DEFAULT_SENIOR_HOURS = 12;
const DEFAULT_DUPLICATE_MIN_SIMILARITY = 0.88;
const DEFAULT_DUPLICATE_TIME_WINDOW_DAYS = 30;
const AI_ACTOR = "AI_SYSTEM";

export function getDuplicateMinSimilarity(): number {
  const raw = Number(process.env.DUPLICATE_MIN_SIMILARITY ?? "");
  if (Number.isFinite(raw) && raw > 0 && raw <= 1) {
    return raw;
  }
  return DEFAULT_DUPLICATE_MIN_SIMILARITY;
}

export function getDuplicateTimeWindowDays(): number {
  const raw = Number(process.env.DUPLICATE_TIME_WINDOW_DAYS ?? "");
  if (Number.isInteger(raw) && raw >= 1 && raw <= 365) {
    return raw;
  }
  return DEFAULT_DUPLICATE_TIME_WINDOW_DAYS;
}

export interface PolicyEvaluationResult {
  policyVersion: string | null;
  categoryId: string;
  taluka: string;
  departmentId: string;
  departmentName: string;
  assignee: string;
  slaDays: number;
  dueAt: Date;
  needsHumanReview: boolean;
  reviewReason: string;
  sensitive: boolean;
  identityHiding: boolean;
  autoResolutionAllowed: boolean;
  escalationLevel: number;
  supervisorEscalationHours: number;
  seniorEscalationHours: number;
  evidenceMode: string | null;
  requiredFields: string[];
  missingOrInvalidFields: string[];
  usedLocalRule: boolean;
  categoryUnclear: boolean;
  talukaUnclear: boolean;
  categoryDerived: boolean;
  talukaDerived: boolean;
}

export interface DuplicateSuggestionResult {
  id: string;
  candidateComplaintId: string;
  candidateTicketCode: string;
  candidateTitle: string;
  candidateStatus: string;
  candidateCategory: string;
  candidateCategoryId: string | null;
  candidateWard: string;
  candidateTaluka: string | null;
  similarityScore: number;
  cosineDistance: number;
  sameCategory: boolean;
  sameArea: boolean;
  areaKey: string;
  timeWindowDays: number;
  daysApart: number;
  status: "SUGGESTED";
  masked: boolean;
  reason: string;
}

export interface ComplaintAiStatus {
  status: "ok" | "degraded";
  traceId: string;
  model: string;
  reason: string | null;
  duplicateThreshold: number;
  timeWindowDays: number;
}

export interface ComplaintIntelligenceOutput {
  policyState: PolicyEvaluationResult | null;
  similarCases: Array<SimilarGrievanceMatch & { rank: number }>;
  duplicateSuggestions: DuplicateSuggestionResult[];
  aiStatus: ComplaintAiStatus;
  auditActions: string[];
}

function addCalendarDaysUtc(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function normalizeTaluka(raw: string | undefined, knownTalukas: Set<string>): string | null {
  if (!raw?.trim()) return null;
  const target = raw.trim().toLowerCase();
  for (const t of knownTalukas) {
    if (t.toLowerCase() === target) return t;
  }
  return null;
}

/**
 * Attempts to derive a single unambiguous taluka ONLY from explicit location fields
 * (ward, location, landmark). Returns null if 0 or >1 known talukas appear.
 */
function deriveTalukaFromLocationFields(
  fields: Array<string | null | undefined>,
  knownTalukas: Set<string>,
): string | null {
  const combined = fields.filter(Boolean).join(" ");
  if (!combined.trim()) return null;
  const matches: string[] = [];
  for (const taluka of knownTalukas) {
    const escaped = taluka.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "i");
    if (re.test(combined)) {
      matches.push(taluka);
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

const SUBCATEGORY_KEYWORD_RULES: ReadonlyArray<{
  uiCategory: string;
  categoryId: string;
  pattern: RegExp;
}> = [
  // Roads & Infrastructure (C001 vs C002)
  { uiCategory: "Roads & Infrastructure", categoryId: "C001", pattern: /\b(pothole|potholes|damaged road|broken road|road crater)\b|खड्ड|गड्ढ/i },
  { uiCategory: "Roads & Infrastructure", categoryId: "C002", pattern: /\b(footpath|sidewalk|pavement|walkway)\b|पदमार्ग|फुटपाथ/i },
  // Water Supply (C003 vs C004 vs C005)
  { uiCategory: "Water Supply", categoryId: "C003", pattern: /\b(pipe\s*line|pipeline|pipe)\s*(leak|leakage|burst|broken)|\bleak(?:ing|age)?\b|गळती|लीकेज|लीक/i },
  { uiCategory: "Water Supply", categoryId: "C004", pattern: /\b(irregular water|no water|low water pressure|low pressure|water supply.{0,18}(?:stop|miss|irregular|not coming))\b|अनियमित.{0,12}पाण|कमी दाब|पाणी येत नाही|पानी नहीं/i },
  { uiCategory: "Water Supply", categoryId: "C005", pattern: /\b(water quality|dirty water|contaminated|muddy water|bad smell.{0,12}water|foul water)\b|गढूळ|दूषित|गंदा पानी/i },
  // Sanitation (C006 vs C007 vs C008)
  { uiCategory: "Sanitation", categoryId: "C006", pattern: /\b(missed.{0,12}(?:waste|garbage|pickup|collection)|garbage not collected|waste not collected|collection van)\b|कचरा.{0,12}(?:उचलल|नहीं उठ|गाडी)/i },
  { uiCategory: "Sanitation", categoryId: "C007", pattern: /\b(open dumping|litter|garbage pile|garbage dumped|trash pile)\b|उघड्यावर कचरा|खुले में कचरा/i },
  { uiCategory: "Sanitation", categoryId: "C008", pattern: /\b(blocked drain|drainage|clogged drain|overflowing drain|sewer|gutter)\b|नाली|गटार|ड्रेनेज/i },
  // Electricity (C009 vs C010)
  { uiCategory: "Electricity", categoryId: "C009", pattern: /\b(street\s*light|streetlight|lamp\s*post)\b|पथदिव|स्ट्रीट\s*लाइट/i },
  { uiCategory: "Electricity", categoryId: "C010", pattern: /\b(exposed wire|live wire|electric shock|short circuit|sparking wire|open wire)\b|उघड.{0,8}तार|करंट|शॉक/i },
];

/**
 * Derives a policy categoryId ONLY when there is a single unambiguous match in the active policy:
 * 1) Active policy has exactly 1 category matching the broad UI category name (e.g. "Public Safety" -> C026), OR
 * 2) Exactly 1 subcategory keyword rule matches title + description AND exists in the active policy.
 * Returns null if 0 or >1 match — never guesses.
 */
function deriveCategoryIdFromUiFields(
  uiCategory: string,
  title: string,
  description: string,
  activeCategories: Array<{ categoryId: string; category: string }>,
): string | null {
  const activeIds = new Set(activeCategories.map((c) => c.categoryId));

  // Rule 1: unique exact category label match (e.g., "Public Safety" -> C026)
  const exactLabelMatches = activeCategories.filter(
    (c) => c.category.trim().toLowerCase() === uiCategory.trim().toLowerCase(),
  );
  if (exactLabelMatches.length === 1) {
    return exactLabelMatches[0].categoryId;
  }

  // Rule 2: single unambiguous subcategory keyword match within this UI category
  const text = `${title}\n${description}`;
  const matchedIds = new Set<string>();
  for (const rule of SUBCATEGORY_KEYWORD_RULES) {
    if (
      rule.uiCategory === uiCategory &&
      activeIds.has(rule.categoryId) &&
      rule.pattern.test(text)
    ) {
      matchedIds.add(rule.categoryId);
    }
  }
  if (matchedIds.size === 1) {
    return [...matchedIds][0];
  }

  return null;
}

function validateAnswerValue(
  fieldDef: { fieldId: string; type: string; constraint: string },
  answersObj: Record<string, unknown> | undefined,
): boolean {
  if (!answersObj || !Object.prototype.hasOwnProperty.call(answersObj, fieldDef.fieldId)) {
    return false;
  }
  const value = answersObj[fieldDef.fieldId];
  switch (fieldDef.type) {
    case "text":
      return typeof value === "string" && value.trim().length > 0;
    case "boolean":
      return typeof value === "boolean";
    case "integer": {
      if (typeof value !== "number" || !Number.isInteger(value)) return false;
      const match = /^(-?\d+)\.\.(-?\d+)$/.exec(fieldDef.constraint);
      if (!match) return false;
      return value >= Number(match[1]) && value <= Number(match[2]);
    }
    case "enum": {
      if (typeof value !== "string") return false;
      return new Set(fieldDef.constraint.split("|")).has(value);
    }
    default:
      return false;
  }
}

function classifySafeAiError(err: unknown): string {
  if (!err || typeof err !== "object") return "EMBEDDING_UNAVAILABLE";
  const rec = err as { statusCode?: unknown; status?: unknown; message?: unknown; cause?: unknown };
  const msg = typeof rec.message === "string" ? rec.message : "";
  if (msg === "GEMINI_API_KEY_MISSING") return "GEMINI_API_KEY_MISSING";
  if (
    rec.statusCode === 429 ||
    rec.status === 429 ||
    /\b(429|rate\s*limit|quota|resource_exhausted)\b/i.test(msg)
  ) {
    return "GEMINI_QUOTA_OR_RATE_LIMIT";
  }
  if (rec.cause) return classifySafeAiError(rec.cause);
  return "EMBEDDING_UNAVAILABLE";
}

function buildComplaintEmbeddingText(input: {
  title: string;
  description: string;
  category: string;
  categoryId: string;
  ward: string;
  taluka: string;
  location: string;
  landmark?: string | null;
}): string {
  const safeTitle = redactPiiForLlm(input.title);
  const safeDesc = redactPiiForLlm(input.description);
  const safeLoc = redactPiiForLlm(input.location);
  const safeLandmark = input.landmark ? redactPiiForLlm(input.landmark) : "";
  const categoryLine =
    input.categoryId !== "UNSPECIFIED"
      ? `Category: ${input.category} (${input.categoryId})`
      : `Category: ${input.category}`;

  return [
    categoryLine,
    `Area: ${input.taluka !== "UNCLEAR" ? `${input.taluka}, ` : ""}${input.ward}, ${safeLoc}${safeLandmark ? ` near ${safeLandmark}` : ""}`,
    `Title: ${safeTitle}`,
    `Complaint: ${safeDesc}`,
  ].join("\n");
}

async function writeAuditLog(params: {
  complaintId: string;
  action: string;
  model?: string | null;
  confidence?: number | null;
  reasoning: string;
  policyVersion?: string | null;
  traceId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const prisma = getPrisma();
  await prisma.aiAuditLog.create({
    data: {
      complaintId: params.complaintId,
      actor: AI_ACTOR,
      action: params.action,
      model: params.model ?? null,
      confidence: params.confidence ?? null,
      reasoning: params.reasoning,
      policyVersion: params.policyVersion ?? null,
      traceId: params.traceId,
      metadataJson: params.metadata
        ? (params.metadata as Prisma.InputJsonValue)
        : undefined,
    },
  });
}

export interface EvaluatePolicyForNewComplaintInput {
  categoryId?: string;
  title?: string;
  description?: string;
  ward?: string;
  location?: string;
  landmark?: string | null;
  fallbackCategory: string;
  fallbackDepartment: string;
  taluka?: string;
  answersJson?: Record<string, unknown>;
  submittedAt: Date;
}

/**
 * Resolves the active PolicyVersion against an incoming complaint WITHOUT guessing.
 * Missing or unknown categoryId / taluka always flags needsHumanReview with a clear reason.
 */
export async function evaluateActivePolicy(
  input: EvaluatePolicyForNewComplaintInput,
): Promise<PolicyEvaluationResult> {
  const prisma = getPrisma();
  const activeVersion = await prisma.policyVersion.findFirst({
    where: { isActive: true },
    orderBy: { activatedAt: "desc" },
  });

  if (!activeVersion) {
    return {
      policyVersion: null,
      categoryId: input.categoryId?.trim() || "UNSPECIFIED",
      taluka: input.taluka?.trim() || "UNCLEAR",
      departmentId: "UNASSIGNED",
      departmentName: input.fallbackDepartment,
      assignee: `${input.fallbackDepartment} - Duty Officer (Fallback)`,
      slaDays: DEFAULT_FALLBACK_SLA_DAYS,
      dueAt: addCalendarDaysUtc(input.submittedAt, DEFAULT_FALLBACK_SLA_DAYS),
      needsHumanReview: true,
      reviewReason: "No active policy version found; fallback routing applied and flagged for human review.",
      sensitive: false,
      identityHiding: false,
      autoResolutionAllowed: false,
      escalationLevel: 0,
      supervisorEscalationHours: DEFAULT_SUPERVISOR_HOURS,
      seniorEscalationHours: DEFAULT_SENIOR_HOURS,
      evidenceMode: null,
      requiredFields: [],
      missingOrInvalidFields: [],
      usedLocalRule: false,
      categoryUnclear: true,
      talukaUnclear: true,
      categoryDerived: false,
      talukaDerived: false,
    };
  }

  const knownTalukas = new Set<string>(KNOWN_NANDED_TALUKAS);
  const localTalukaRows = await prisma.policyLocalRule.findMany({
    where: { policyVersion: activeVersion.version },
    select: { taluka: true },
    distinct: ["taluka"],
  });
  for (const row of localTalukaRows) {
    knownTalukas.add(row.taluka);
  }

  const rawCategoryId = input.categoryId?.trim().toUpperCase() || "";
  let effectiveCategoryId = rawCategoryId;
  let categoryDerived = false;

  if (!effectiveCategoryId) {
    const activeCategories = await prisma.policyCategory.findMany({
      where: { policyVersion: activeVersion.version },
      select: { categoryId: true, category: true },
    });
    const derivedCat = deriveCategoryIdFromUiFields(
      input.fallbackCategory,
      input.title ?? "",
      input.description ?? "",
      activeCategories,
    );
    if (derivedCat) {
      effectiveCategoryId = derivedCat;
      categoryDerived = true;
    }
  }

  const categoryRow = effectiveCategoryId
    ? await prisma.policyCategory.findUnique({
        where: {
          policyVersion_categoryId: {
            policyVersion: activeVersion.version,
            categoryId: effectiveCategoryId,
          },
        },
        include: { department: true },
      })
    : null;

  let matchedTaluka = normalizeTaluka(input.taluka, knownTalukas);
  let talukaDerived = false;
  if (!matchedTaluka && !input.taluka?.trim()) {
    const derivedTaluka = deriveTalukaFromLocationFields(
      [input.ward, input.location, input.landmark],
      knownTalukas,
    );
    if (derivedTaluka) {
      matchedTaluka = derivedTaluka;
      talukaDerived = true;
    }
  }

  const categoryUnclear = !categoryRow;
  const talukaUnclear = !matchedTaluka;

  const reasons: string[] = [];
  if (!rawCategoryId && categoryDerived && categoryRow) {
    reasons.push(`Derived category ${categoryRow.categoryId} from clear issue/category match in ${activeVersion.version}.`);
  } else if (!rawCategoryId) {
    reasons.push("Policy categoryId not provided and could not be mapped unambiguously; flagged for human review without guessing.");
  } else if (!categoryRow) {
    reasons.push(`Category "${rawCategoryId}" not found in active policy ${activeVersion.version}; flagged for human review.`);
  }

  if (talukaDerived && matchedTaluka) {
    reasons.push(`Derived taluka ${matchedTaluka} from explicit location field.`);
  } else if (!input.taluka?.trim()) {
    reasons.push("Taluka not provided and not found in ward/location/landmark; master default applied and flagged for human review without guessing.");
  } else if (!matchedTaluka) {
    reasons.push(`Taluka "${input.taluka.trim()}" not recognized in district directory; flagged for human review.`);
  }

  if (!categoryRow) {
    return {
      policyVersion: activeVersion.version,
      categoryId: rawCategoryId || "UNSPECIFIED",
      taluka: matchedTaluka ?? (input.taluka?.trim() || "UNCLEAR"),
      departmentId: "UNASSIGNED",
      departmentName: input.fallbackDepartment,
      assignee: `${input.fallbackDepartment} - Duty Officer (Fallback)`,
      slaDays: DEFAULT_FALLBACK_SLA_DAYS,
      dueAt: addCalendarDaysUtc(input.submittedAt, DEFAULT_FALLBACK_SLA_DAYS),
      needsHumanReview: true,
      reviewReason: reasons.join(" "),
      sensitive: false,
      identityHiding: false,
      autoResolutionAllowed: false,
      escalationLevel: 0,
      supervisorEscalationHours: DEFAULT_SUPERVISOR_HOURS,
      seniorEscalationHours: DEFAULT_SENIOR_HOURS,
      evidenceMode: null,
      requiredFields: [],
      missingOrInvalidFields: [],
      usedLocalRule: false,
      categoryUnclear,
      talukaUnclear,
      categoryDerived,
      talukaDerived,
    };
  }

  const localRule = matchedTaluka
    ? await prisma.policyLocalRule.findUnique({
        where: {
          policyVersion_categoryId_taluka: {
            policyVersion: activeVersion.version,
            categoryId: categoryRow.categoryId,
            taluka: matchedTaluka,
          },
        },
        include: { department: true },
      })
    : null;

  const departmentId = localRule ? localRule.departmentId : categoryRow.responsibleDepartmentId;
  const departmentName = localRule
    ? localRule.department.departmentName
    : categoryRow.department.departmentName;
  const assignee = localRule
    ? `${departmentName} - Duty Officer (Demo)`
    : categoryRow.defaultAssignee;
  const slaDays = localRule ? localRule.slaDays : categoryRow.slaDays;

  if (categoryRow.sensitive) {
    reasons.push(`Sensitive category ${categoryRow.categoryId} requires human review.`);
  }
  if (categoryRow.identityHiding) {
    reasons.push(`Identity protection enabled for ${categoryRow.categoryId}; mask details in logs and displays.`);
  }
  if (!categoryRow.autoResolutionAllowed) {
    reasons.push(`Auto-resolution disabled for ${categoryRow.categoryId}; human decision required.`);
  }
  if (localRule?.requireReview) {
    reasons.push(`Local rule (${categoryRow.categoryId}, ${matchedTaluka}) requires human review.`);
  }

  // Validate required intake fields against active policy field definitions
  const missingOrInvalidFields: string[] = [];
  if (categoryRow.requiredFields.length > 0) {
    const fieldDefs = await prisma.policyField.findMany({
      where: {
        policyVersion: activeVersion.version,
        fieldId: { in: categoryRow.requiredFields },
      },
    });
    const defMap = new Map(fieldDefs.map((f) => [f.fieldId, f]));
    for (const fieldId of categoryRow.requiredFields) {
      const def = defMap.get(fieldId);
      if (!def || !validateAnswerValue(def, input.answersJson)) {
        missingOrInvalidFields.push(fieldId);
      }
    }
    if (missingOrInvalidFields.length > 0) {
      reasons.push(
        `Missing or invalid required intake fields: ${missingOrInvalidFields.join(", ")}.`,
      );
    }
  }

  // Local rule requireReview=false must NEVER weaken master protections
  const needsHumanReview =
    categoryUnclear ||
    talukaUnclear ||
    categoryRow.sensitive ||
    categoryRow.identityHiding ||
    !categoryRow.autoResolutionAllowed ||
    Boolean(localRule?.requireReview) ||
    missingOrInvalidFields.length > 0;

  if (reasons.length === 0) {
    reasons.push(
      localRule
        ? `Routine routing applied via ${activeVersion.version} local rule (${categoryRow.categoryId}, ${matchedTaluka}).`
        : `Routine routing applied via ${activeVersion.version} master default (${categoryRow.categoryId}).`,
    );
  }

  return {
    policyVersion: activeVersion.version,
    categoryId: categoryRow.categoryId,
    taluka: matchedTaluka ?? (input.taluka?.trim() || "UNCLEAR"),
    departmentId,
    departmentName,
    assignee,
    slaDays,
    dueAt: addCalendarDaysUtc(input.submittedAt, slaDays),
    needsHumanReview,
    reviewReason: reasons.join(" "),
    sensitive: categoryRow.sensitive,
    identityHiding: categoryRow.identityHiding,
    autoResolutionAllowed: categoryRow.autoResolutionAllowed,
    escalationLevel: 0,
    supervisorEscalationHours: categoryRow.supervisorEscalationHours,
    seniorEscalationHours: categoryRow.seniorEscalationHours,
    evidenceMode: categoryRow.evidenceMode,
    requiredFields: categoryRow.requiredFields,
    missingOrInvalidFields,
    usedLocalRule: Boolean(localRule),
    categoryUnclear,
    talukaUnclear,
    categoryDerived,
    talukaDerived,
  };
}

interface DuplicateCandidateRow {
  complaintId: string;
  ticketCode: string;
  title: string;
  status: string;
  category: string;
  ward: string;
  createdAt: Date;
  policyCategoryId: string | null;
  policyTaluka: string | null;
  sensitive: boolean | null;
  identityHiding: boolean | null;
  cosineDistance: number;
}

export async function persistPolicyStateInTx(
  tx: Prisma.TransactionClient,
  params: {
    complaintId: string;
    submittedAt: Date;
    policy: PolicyEvaluationResult;
    answersJson?: Record<string, unknown>;
  },
): Promise<void> {
  if (!params.policy.policyVersion) return;

  await tx.complaintPolicyState.create({
    data: {
      complaintId: params.complaintId,
      categoryId: params.policy.categoryId,
      taluka: params.policy.taluka,
      policyVersion: params.policy.policyVersion,
      departmentId: params.policy.departmentId,
      departmentName: params.policy.departmentName,
      assignee: params.policy.assignee,
      slaDays: params.policy.slaDays,
      dueAt: params.policy.dueAt,
      needsHumanReview: params.policy.needsHumanReview,
      sensitive: params.policy.sensitive,
      identityHiding: params.policy.identityHiding,
      autoResolutionAllowed: params.policy.autoResolutionAllowed,
      escalationLevel: params.policy.escalationLevel,
      supervisorEscalationHours: params.policy.supervisorEscalationHours,
      seniorEscalationHours: params.policy.seniorEscalationHours,
      evidenceMode: params.policy.evidenceMode,
      requiredFields: params.policy.requiredFields,
      answersJson: params.answersJson
        ? (params.answersJson as Prisma.InputJsonValue)
        : undefined,
      missingOrInvalidFields: params.policy.missingOrInvalidFields,
      originalSubmittedAt: params.submittedAt,
      requiresHumanIntervention: false,
      reviewReason: params.policy.reviewReason,
    },
  });

  await tx.complaintPolicyDecision.create({
    data: {
      complaintId: params.complaintId,
      policyVersion: params.policy.policyVersion,
      previousPolicyVersion: null,
      triggerEvent: "INITIAL_EVALUATION",
      departmentId: params.policy.departmentId,
      departmentName: params.policy.departmentName,
      assignee: params.policy.assignee,
      slaDays: params.policy.slaDays,
      dueAt: params.policy.dueAt,
      previousDueAt: null,
      needsHumanReview: params.policy.needsHumanReview,
      sensitive: params.policy.sensitive,
      identityHiding: params.policy.identityHiding,
      autoResolutionAllowed: params.policy.autoResolutionAllowed,
      escalationLevel: 0,
      previousEscalationLevel: null,
      supervisorEscalationHours: params.policy.supervisorEscalationHours,
      seniorEscalationHours: params.policy.seniorEscalationHours,
      evidenceMode: params.policy.evidenceMode,
      requiredFields: params.policy.requiredFields,
      missingOrInvalidFields: params.policy.missingOrInvalidFields,
      reason: params.policy.reviewReason,
    },
  });
}

export async function runComplaintIntelligencePipeline(params: {
  complaintId: string;
  title: string;
  description: string;
  category: string;
  ward: string;
  location: string;
  landmark?: string | null;
  submittedAt: Date;
  policy: PolicyEvaluationResult;
  answersJson?: Record<string, unknown>;
  policyAlreadyPersisted?: boolean;
}): Promise<ComplaintIntelligenceOutput> {
  const prisma = getPrisma();
  const pool = getPgPool();
  const traceId = crypto.randomUUID();
  const modelId = getEmbeddingModelId();
  const minSimilarity = getDuplicateMinSimilarity();
  const timeWindowDays = getDuplicateTimeWindowDays();
  const auditActions: string[] = [];

  // 1. Save ComplaintPolicyState + initial ComplaintPolicyDecision (unless already written atomically with Complaint)
  if (!params.policyAlreadyPersisted && params.policy.policyVersion) {
    await prisma.$transaction((tx) =>
      persistPolicyStateInTx(tx, {
        complaintId: params.complaintId,
        submittedAt: params.submittedAt,
        policy: params.policy,
        answersJson: params.answersJson,
      }),
    );
  }

  await writeAuditLog({
    complaintId: params.complaintId,
    action: "POLICY_APPLIED",
    policyVersion: params.policy.policyVersion,
    confidence: params.policy.categoryUnclear || params.policy.talukaUnclear ? 0 : 1,
    reasoning: params.policy.reviewReason,
    traceId,
    metadata: {
      categoryId: params.policy.categoryId,
      categoryDerived: params.policy.categoryDerived,
      taluka: params.policy.sensitive || params.policy.identityHiding ? "[Masked]" : params.policy.taluka,
      talukaDerived: params.policy.talukaDerived,
      departmentId: params.policy.departmentId,
      slaDays: params.policy.slaDays,
      needsHumanReview: params.policy.needsHumanReview,
      usedLocalRule: params.policy.usedLocalRule,
      sensitive: params.policy.sensitive,
    },
  });
  auditActions.push("POLICY_APPLIED");

  // 2–4. Single Gemini embedding call -> save embedding + top 5 similar cases + duplicate suggestions
  let similarCases: Array<SimilarGrievanceMatch & { rank: number }> = [];
  let duplicateSuggestions: DuplicateSuggestionResult[] = [];
  let aiStatus: ComplaintAiStatus = {
    status: "ok",
    traceId,
    model: modelId,
    reason: null,
    duplicateThreshold: minSimilarity,
    timeWindowDays,
  };

  // Hard privacy gate: NEVER call external Gemini embedding on sensitive or identityHiding cases.
  if (params.policy.sensitive || params.policy.identityHiding) {
    params.policy.needsHumanReview = true;
    if (params.policy.policyVersion) {
      await prisma.complaintPolicyState.update({
        where: { complaintId: params.complaintId },
        data: {
          needsHumanReview: true,
          lastEvaluatedAt: new Date(),
        },
      });
    }

    await writeAuditLog({
      complaintId: params.complaintId,
      action: "EMBEDDING_SKIPPED_SENSITIVE",
      model: null,
      policyVersion: params.policy.policyVersion,
      reasoning:
        "Skipped external Gemini embedding and vector similarity search because policy marks this complaint sensitive or identity-hiding. Human review preserved.",
      traceId,
      metadata: {
        sensitive: params.policy.sensitive,
        identityHiding: params.policy.identityHiding,
        needsHumanReview: true,
        externalEmbeddingCalled: false,
      },
    });
    auditActions.push("EMBEDDING_SKIPPED_SENSITIVE");

    return {
      policyState: params.policy,
      similarCases: [],
      duplicateSuggestions: [],
      aiStatus: {
        status: "ok",
        traceId,
        model: "none",
        reason: "EMBEDDING_SKIPPED_SENSITIVE",
        duplicateThreshold: minSimilarity,
        timeWindowDays,
      },
      auditActions,
    };
  }

  try {
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY_MISSING");
    }

    const docText = buildComplaintEmbeddingText({
      title: params.title,
      description: params.description,
      category: params.category,
      categoryId: params.policy.categoryId,
      ward: params.ward,
      taluka: params.policy.taluka,
      location: params.location,
      landmark: params.landmark,
    });

    const google = createGoogleGenerativeAI({ apiKey });
    const { embedding } = await embed({
      model: google.embedding(modelId),
      value: docText,
      providerOptions: {
        google: buildGoogleEmbeddingOptions(modelId, "document"),
      },
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
    });

    const vectorLiteral = toPgVectorLiteral(embedding);

    // Save embedding in dedicated ComplaintEmbedding table
    await pool.query(
      `
      INSERT INTO "ComplaintEmbedding" ("complaintId", "model", "dimensions", "embedding", "createdAt")
      VALUES ($1, $2, 768, $3::vector, NOW())
      ON CONFLICT ("complaintId") DO UPDATE SET
        "model" = EXCLUDED."model",
        "dimensions" = EXCLUDED."dimensions",
        "embedding" = EXCLUDED."embedding",
        "createdAt" = NOW()
      `,
      [params.complaintId, modelId, vectorLiteral],
    );

    await writeAuditLog({
      complaintId: params.complaintId,
      action: "COMPLAINT_EMBEDDED",
      model: modelId,
      policyVersion: params.policy.policyVersion,
      reasoning: `Embedded sanitized complaint text into ComplaintEmbedding (${embedding.length} dims).`,
      traceId,
      metadata: { dimensions: embedding.length, piiRedacted: true },
    });
    auditActions.push("COMPLAINT_EMBEDDED");

    // Search top 5 similar cases from GrievanceHistory and persist them
    const ragResult = await findSimilarGrievancesByVector(embedding, {
      limit: 5,
      modelId,
    });

    similarCases = ragResult.matches.map((match, idx) => ({
      ...match,
      rank: idx + 1,
    }));

    if (similarCases.length > 0) {
      await prisma.complaintSimilarCase.createMany({
        data: similarCases.map((m) => ({
          complaintId: params.complaintId,
          rank: m.rank,
          historyGrievanceId: m.grievanceId,
          categoryId: m.categoryId,
          cosineDistance: m.cosineDistance,
          similarityScore: m.similarityScore,
          masked: m.masked,
          model: modelId,
        })),
        skipDuplicates: true,
      });
    }

    await writeAuditLog({
      complaintId: params.complaintId,
      action: "SIMILAR_CASES_SEARCHED",
      model: modelId,
      confidence: similarCases[0]?.similarityScore ?? null,
      policyVersion: params.policy.policyVersion,
      reasoning: `Saved top ${similarCases.length} similar historical cases from GrievanceHistory using cosine distance.`,
      traceId,
      metadata: {
        topCases: similarCases.map((c) => ({
          rank: c.rank,
          historyGrievanceId: c.grievanceId,
          categoryId: c.categoryId,
          similarityScore: c.similarityScore,
          masked: c.masked,
        })),
      },
    });
    auditActions.push("SIMILAR_CASES_SEARCHED");

    // Suggest possible duplicates among open complaints (same category OR same area + time window)
    const windowStart = new Date(
      params.submittedAt.getTime() - timeWindowDays * 24 * 60 * 60 * 1000,
    );
    const maxDistance = 1 - minSimilarity;

    const dupCandidatesRes = await pool.query<DuplicateCandidateRow>(
      `
      SELECT
        c."id" AS "complaintId",
        c."ticketCode",
        c."title",
        c."status",
        c."category",
        c."ward",
        c."createdAt",
        ps."categoryId" AS "policyCategoryId",
        ps."taluka" AS "policyTaluka",
        ps."sensitive",
        ps."identityHiding",
        (e."embedding" <=> $1::vector)::float8 AS "cosineDistance"
      FROM "ComplaintEmbedding" e
      INNER JOIN "Complaint" c ON c."id" = e."complaintId"
      LEFT JOIN "ComplaintPolicyState" ps ON ps."complaintId" = c."id"
      WHERE e."model" = $2
        AND c."id" <> $3
        AND c."status" NOT IN ('Resolved', 'Closed', 'Rejected', 'Withdrawn')
        AND c."createdAt" >= $4
        AND (e."embedding" <=> $1::vector) <= $5
      ORDER BY (e."embedding" <=> $1::vector) ASC
      LIMIT 25
      `,
      [vectorLiteral, modelId, params.complaintId, windowStart, maxDistance],
    );

    const newCatIdKnown =
      params.policy.categoryId !== "UNSPECIFIED" && !params.policy.categoryUnclear
        ? params.policy.categoryId
        : null;
    const newTalukaKnown =
      params.policy.taluka !== "UNCLEAR" && !params.policy.talukaUnclear
        ? params.policy.taluka.toLowerCase()
        : null;
    const newWardNorm = params.ward.trim().toLowerCase();

    for (const row of dupCandidatesRes.rows) {
      const sameCategoryByPolicyId = Boolean(
        newCatIdKnown && row.policyCategoryId && row.policyCategoryId === newCatIdKnown,
      );
      const sameCategoryByLabel =
        row.category.trim().toLowerCase() === params.category.trim().toLowerCase();
      const sameCategory = sameCategoryByPolicyId || sameCategoryByLabel;

      const candTalukaNorm =
        row.policyTaluka && row.policyTaluka !== "UNCLEAR"
          ? row.policyTaluka.trim().toLowerCase()
          : null;
      const sameTaluka = Boolean(newTalukaKnown && candTalukaNorm && candTalukaNorm === newTalukaKnown);
      const sameWard = Boolean(newWardNorm && row.ward.trim().toLowerCase() === newWardNorm);
      const sameArea = sameTaluka || sameWard;

      // Enforce rule: duplicates require same category OR same area, never similarity alone.
      if (!sameCategory && !sameArea) {
        continue;
      }

      const distance = Number(row.cosineDistance);
      const similarityScore = Number(Math.max(-1, Math.min(1, 1 - distance)).toFixed(4));
      const cosineDistance = Number(distance.toFixed(6));
      const daysApart = Number(
        Math.max(
          0,
          Math.abs(params.submittedAt.getTime() - row.createdAt.getTime()) / (24 * 60 * 60 * 1000),
        ).toFixed(2),
      );
      const areaKey = sameTaluka
        ? params.policy.taluka
        : sameWard
          ? params.ward
          : `category:${newCatIdKnown ?? params.category}`;

      const matchReasons: string[] = [];
      if (sameCategory) {
        matchReasons.push(
          sameCategoryByPolicyId
            ? `same category (${newCatIdKnown})`
            : `same category (${params.category})`,
        );
      }
      if (sameArea) {
        matchReasons.push(
          sameTaluka ? `same taluka (${params.policy.taluka})` : `same ward (${params.ward})`,
        );
      }

      const candidateProtected = Boolean(row.sensitive || row.identityHiding);
      const reason = `Similarity ${similarityScore} (>= ${minSimilarity}); matched ${matchReasons.join(" & ")}; ${daysApart} days apart (window ${timeWindowDays}d). Suggest only — never auto-merged.`;

      const saved = await prisma.duplicateSuggestion.create({
        data: {
          complaintId: params.complaintId,
          candidateComplaintId: row.complaintId,
          similarityScore,
          cosineDistance,
          areaKey,
          timeWindowDays,
          daysApart,
          status: "SUGGESTED",
          model: modelId,
          reason,
        },
      });

      duplicateSuggestions.push({
        id: saved.id,
        candidateComplaintId: row.complaintId,
        candidateTicketCode: row.ticketCode,
        candidateTitle: candidateProtected
          ? "[Sensitive case — title masked; officer review required]"
          : redactPiiForLlm(row.title),
        candidateStatus: row.status,
        candidateCategory: row.category,
        candidateCategoryId: row.policyCategoryId,
        candidateWard: candidateProtected ? "[Masked]" : row.ward,
        candidateTaluka: row.policyTaluka,
        similarityScore,
        cosineDistance,
        sameCategory,
        sameArea,
        areaKey: candidateProtected ? "[Masked]" : areaKey,
        timeWindowDays,
        daysApart,
        status: "SUGGESTED",
        masked: candidateProtected,
        reason,
      });

      if (duplicateSuggestions.length >= 5) {
        break;
      }
    }

    await writeAuditLog({
      complaintId: params.complaintId,
      action: "DUPLICATES_SUGGESTED",
      model: modelId,
      confidence: duplicateSuggestions[0]?.similarityScore ?? null,
      policyVersion: params.policy.policyVersion,
      reasoning: `Suggested ${duplicateSuggestions.length} possible open duplicate(s) (threshold >= ${minSimilarity}, window ${timeWindowDays}d, same category or same area). No complaints were merged.`,
      traceId,
      metadata: {
        threshold: minSimilarity,
        timeWindowDays,
        suggestions: duplicateSuggestions.map((d) => ({
          candidateComplaintId: d.candidateComplaintId,
          similarityScore: d.similarityScore,
          sameCategory: d.sameCategory,
          sameArea: d.sameArea,
          status: d.status,
          masked: d.masked,
        })),
      },
    });
    auditActions.push("DUPLICATES_SUGGESTED");
  } catch (err) {
    const safeReason = classifySafeAiError(err);
    const fallbackNote = `AI embedding/similarity unavailable (${safeReason}); complaint saved and flagged for human review.`;
    const combinedReason = params.policy.reviewReason
      ? `${params.policy.reviewReason} ${fallbackNote}`
      : fallbackNote;

    params.policy.needsHumanReview = true;
    params.policy.reviewReason = combinedReason;

    if (params.policy.policyVersion) {
      await prisma.complaintPolicyState.update({
        where: { complaintId: params.complaintId },
        data: {
          needsHumanReview: true,
          reviewReason: combinedReason,
          lastEvaluatedAt: new Date(),
        },
      });

      await prisma.complaintPolicyDecision.create({
        data: {
          complaintId: params.complaintId,
          policyVersion: params.policy.policyVersion,
          previousPolicyVersion: params.policy.policyVersion,
          triggerEvent: "AI_FALLBACK_HUMAN_REVIEW",
          departmentId: params.policy.departmentId,
          departmentName: params.policy.departmentName,
          assignee: params.policy.assignee,
          slaDays: params.policy.slaDays,
          dueAt: params.policy.dueAt,
          previousDueAt: params.policy.dueAt,
          needsHumanReview: true,
          sensitive: params.policy.sensitive,
          identityHiding: params.policy.identityHiding,
          autoResolutionAllowed: params.policy.autoResolutionAllowed,
          escalationLevel: params.policy.escalationLevel,
          previousEscalationLevel: params.policy.escalationLevel,
          supervisorEscalationHours: params.policy.supervisorEscalationHours,
          seniorEscalationHours: params.policy.seniorEscalationHours,
          evidenceMode: params.policy.evidenceMode,
          requiredFields: params.policy.requiredFields,
          missingOrInvalidFields: params.policy.missingOrInvalidFields,
          reason: fallbackNote,
        },
      });
    }

    await writeAuditLog({
      complaintId: params.complaintId,
      action: "AI_FALLBACK_HUMAN_REVIEW",
      model: modelId,
      policyVersion: params.policy.policyVersion,
      reasoning: fallbackNote,
      traceId,
      metadata: { errorCode: safeReason },
    });
    auditActions.push("AI_FALLBACK_HUMAN_REVIEW");

    aiStatus = {
      status: "degraded",
      traceId,
      model: modelId,
      reason: safeReason,
      duplicateThreshold: minSimilarity,
      timeWindowDays,
    };
  }

  return {
    policyState: params.policy,
    similarCases,
    duplicateSuggestions,
    aiStatus,
    auditActions,
  };
}

/**
 * Officer-only lookup returning a complaint's saved policy state, decision history,
 * top 5 similar historical cases (sensitive masked), duplicate suggestions (officer-only
 * candidate IDs/titles/relatedIds), and AI_SYSTEM audit logs.
 */
export async function getComplaintIntelligenceForOfficer(idOrTicket: string) {
  const prisma = getPrisma();
  const cleaned = idOrTicket.trim();
  const complaint = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: cleaned, mode: "insensitive" } },
        { ticketCode: { equals: cleaned, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      status: true,
      category: true,
      ward: true,
      department: true,
      policyState: true,
      policyDecisions: { orderBy: { createdAt: "asc" } },
      similarCases: {
        orderBy: { rank: "asc" },
        include: { historyGrievance: true },
      },
      duplicateSources: {
        orderBy: { similarityScore: "desc" },
        include: {
          candidateComplaint: {
            select: {
              id: true,
              ticketCode: true,
              title: true,
              status: true,
              category: true,
              ward: true,
              createdAt: true,
              policyState: {
                select: { categoryId: true, taluka: true, sensitive: true, identityHiding: true },
              },
            },
          },
        },
      },
      incidentLinks: {
        orderBy: { linkedAt: "desc" },
        include: {
          incident: {
            include: {
              complaints: { select: { complaintId: true } },
            },
          },
        },
      },
      mockWebhooks: { orderBy: { createdAt: "desc" }, take: 20 },
      simulatedNotifications: { orderBy: { createdAt: "desc" }, take: 30 },
      aiAuditLogs: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!complaint) return null;

  const similarCases = complaint.similarCases.map((sc) => {
    const h = sc.historyGrievance;
    const isProtected = Boolean(sc.masked || h.sensitive || h.identityHiding);
    return {
      rank: sc.rank,
      grievanceId: sc.historyGrievanceId,
      categoryId: sc.categoryId,
      category: h.category,
      subcategory: h.subcategory,
      cosineDistance: sc.cosineDistance,
      similarityScore: sc.similarityScore,
      status: h.status,
      broadLocationTaluka: h.broadLocationTaluka,
      broadLocationLocality: isProtected ? "[Masked]" : h.broadLocationLocality,
      complaintText: isProtected
        ? "[Sensitive case — content masked; human review required]"
        : redactPiiForLlm(h.complaintText),
      resolutionText: isProtected
        ? h.resolutionText
          ? "[Sensitive case — resolution masked; authorized officer review required]"
          : null
        : h.resolutionText
          ? redactPiiForLlm(h.resolutionText)
          : null,
      masked: isProtected,
      requiresHumanReview: isProtected,
      model: sc.model,
    };
  });

  const duplicateSuggestions = complaint.duplicateSources.map((d) => {
    const c = d.candidateComplaint;
    const isProtected = Boolean(c.policyState?.sensitive || c.policyState?.identityHiding);
    return {
      id: d.id,
      candidateComplaintId: d.candidateComplaintId,
      candidateTicketCode: c.ticketCode,
      candidateTitle: isProtected
        ? "[Sensitive case — title masked; authorized officer review required]"
        : redactPiiForLlm(c.title),
      candidateStatus: c.status,
      candidateCategory: c.category,
      candidateCategoryId: c.policyState?.categoryId ?? null,
      candidateWard: isProtected ? "[Masked]" : c.ward,
      candidateTaluka: isProtected ? "[Masked]" : (c.policyState?.taluka ?? null),
      candidateSubmittedOn: c.createdAt.toISOString().slice(0, 10),
      similarityScore: d.similarityScore,
      cosineDistance: d.cosineDistance,
      areaKey: isProtected ? "[Masked]" : d.areaKey,
      timeWindowDays: d.timeWindowDays,
      daysApart: d.daysApart,
      status: d.status,
      incidentId: d.incidentId,
      decisionNote: d.decisionNote,
      decidedAt: d.decidedAt ? d.decidedAt.toISOString() : null,
      masked: isProtected,
      reason: d.reason,
    };
  });

  const lastAiSuggestion: OfficerAiSuggestion | null = extractSavedOfficerSuggestion(
    complaint.aiAuditLogs,
  );

  const incidents = complaint.incidentLinks.map((lnk) => ({
    incidentId: lnk.incident.id,
    title: lnk.incident.title,
    status: lnk.incident.status,
    sensitive: lnk.incident.sensitive,
    linkedComplaintIds: lnk.incident.complaints.map((c) => c.complaintId),
  }));

  return {
    complaintId: complaint.id,
    ticketCode: complaint.ticketCode,
    status: complaint.status,
    department: complaint.department,
    relatedIds: duplicateSuggestions.map((d) => d.candidateComplaintId),
    policyState: complaint.policyState,
    policyDecisions: complaint.policyDecisions,
    similarCases,
    duplicateSuggestions,
    incidents,
    mockWebhooks: complaint.mockWebhooks,
    simulatedNotifications: complaint.simulatedNotifications,
    aiAuditLogs: complaint.aiAuditLogs,
    lastAiSuggestion,
  };
}
