import {
  EMERGENCY_COPY,
  LOW_CONFIDENCE_THRESHOLD,
  PRIORITY_ORDER,
  SENSITIVE_RULES,
  detectEmergencyKindsFromText,
  EMERGENCY_RULES,
  isGreetingOnlyConversation,
} from "@/backend/config/temporaryIntakePolicy";
import type { Locale } from "@/i18n/config";
import type { ComplaintPriority } from "@/types/dashboard";
import type { EmergencyKind, PolicyAssessment, PolicyReasonCode } from "@/types/intake";

function escalatePriorityFloor(
  current: ComplaintPriority | null,
  candidate: ComplaintPriority,
): ComplaintPriority {
  if (!current) return candidate;
  return PRIORITY_ORDER[candidate] > PRIORITY_ORDER[current] ? candidate : current;
}

export function applyPriorityFloor(
  priority: ComplaintPriority,
  floor: ComplaintPriority | null,
): ComplaintPriority {
  if (!floor) return priority;
  return PRIORITY_ORDER[floor] > PRIORITY_ORDER[priority] ? floor : priority;
}

/**
 * Deterministic emergency-only evaluation run BEFORE calling the LLM.
 * Guarantees 112 guidance even if Gemini is unconfigured, slow, or fails.
 */
export function evaluateEmergencyOnly(
  rawUserTexts: readonly string[],
  locale: Locale,
): PolicyAssessment {
  const combined = rawUserTexts.join("\n");
  const emergencyCategories = detectEmergencyKindsFromText(combined);
  const reasons = new Set<PolicyReasonCode>();
  let minimumPriority: ComplaintPriority | null = null;

  for (const kind of emergencyCategories) {
    const matchedRule = EMERGENCY_RULES.find((r) => r.kind === kind);
    if (matchedRule) reasons.add(matchedRule.reason);
    minimumPriority = escalatePriorityFloor(minimumPriority, "Critical");
  }

  for (const rule of SENSITIVE_RULES) {
    if (rule.patterns.some((re) => re.test(combined))) {
      reasons.add(rule.reason);
      minimumPriority = escalatePriorityFloor(minimumPriority, rule.minPriority);
    }
  }

  const emergency = emergencyCategories.length > 0;
  return {
    emergency,
    emergencyCategories,
    emergencyMessage: emergency ? EMERGENCY_COPY[locale] : null,
    needsHumanReview: reasons.size > 0,
    reviewReasons: Array.from(reasons),
    minimumPriority,
    canRejectOrClose: false,
  };
}

/**
 * Full server-side policy gate executed AFTER Zod validation of LLM output.
 * Code — not prompt instructions alone — enforces emergency 112 guidance,
 * human-review flagging for low confidence or sensitive cases, priority floor,
 * and the hard invariant that AI can never reject or close a complaint.
 */
export function evaluateIntakePolicy(input: {
  rawUserTexts: readonly string[];
  locale: Locale;
  confidence?: number;
  llmFlaggedSensitive?: boolean;
  aiUnavailable?: boolean;
}): PolicyAssessment {
  const base = evaluateEmergencyOnly(input.rawUserTexts, input.locale);
  const greetingOnly = isGreetingOnlyConversation(input.rawUserTexts);

  // Pure greetings like "hi", "hello", or "नमस्कार" must never flag human review.
  if (greetingOnly && !base.emergency && base.reviewReasons.length === 0) {
    return {
      emergency: false,
      emergencyCategories: [],
      emergencyMessage: null,
      needsHumanReview: false,
      reviewReasons: [],
      minimumPriority: null,
      canRejectOrClose: false,
    };
  }

  const reasons = new Set<PolicyReasonCode>(base.reviewReasons);
  let minimumPriority: ComplaintPriority | null = base.minimumPriority;

  if (input.aiUnavailable) {
    reasons.add("ai_unavailable");
  }

  if (input.llmFlaggedSensitive) {
    reasons.add("llm_flagged_sensitive");
    minimumPriority = escalatePriorityFloor(minimumPriority, "High");
  }

  if (typeof input.confidence === "number" && input.confidence < LOW_CONFIDENCE_THRESHOLD) {
    reasons.add("low_confidence");
  }

  const emergencyCategories: EmergencyKind[] = base.emergencyCategories;
  const emergency = emergencyCategories.length > 0;

  return {
    emergency,
    emergencyCategories,
    emergencyMessage: emergency ? EMERGENCY_COPY[input.locale] : null,
    needsHumanReview: reasons.size > 0,
    reviewReasons: Array.from(reasons),
    minimumPriority,
    canRejectOrClose: false,
  };
}
