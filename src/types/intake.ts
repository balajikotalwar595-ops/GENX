import type { ComplaintCategory, ComplaintPriority } from "./dashboard";

export type IntakeMode = "ai" | "manual";

export type IntakeStep = "issue" | "duration" | "location" | "impact" | "review";

export type IntakeFieldKey =
  | "title"
  | "category"
  | "priority"
  | "description"
  | "ward"
  | "location"
  | "landmark"
  | "duration"
  | "impact";

export interface IntakeDraft {
  title: string;
  category: ComplaintCategory | "";
  priority: ComplaintPriority;
  description: string;
  ward: string;
  location: string;
  landmark: string;
  duration: string;
  impact: string;
}

export type PartialIntakeDraft = Partial<Record<IntakeFieldKey, string>>;

export type ManualFieldsMap = Partial<Record<IntakeFieldKey, boolean>>;

export type PendingSuggestionsMap = Partial<Record<IntakeFieldKey, string>>;

export type EmergencyKind = "fire" | "electric_shock" | "injury" | "violence";

export type PolicyReasonCode =
  | "emergency_fire"
  | "emergency_electric_shock"
  | "emergency_injury"
  | "emergency_violence"
  | "sensitive_harassment"
  | "sensitive_corruption"
  | "sensitive_minor_safety"
  | "sensitive_structural_hazard"
  | "sensitive_gas_chemical"
  | "sensitive_medical_crisis"
  | "low_confidence"
  | "llm_flagged_sensitive"
  | "ai_unavailable";

export interface PolicyAssessment {
  emergency: boolean;
  emergencyCategories: EmergencyKind[];
  emergencyMessage: string | null;
  needsHumanReview: boolean;
  reviewReasons: PolicyReasonCode[];
  minimumPriority: ComplaintPriority | null;
  canRejectOrClose: false;
}

export interface IntakeChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  quickReplies?: string[];
  step?: IntakeStep;
  createdAt: string;
}

export interface AiTurnPayload {
  assistantMessage: string;
  nextQuestion: string | null;
  activeStep: IntakeStep;
  skippedSteps: Array<"duration" | "impact">;
  quickReplies: string[];
  readyForDraft: boolean;
  extractedDraft: PartialIntakeDraft;
  confidence: number;
  reasoningSummary: string;
}

export type IntakeStreamEvent =
  | { type: "policy"; policy: PolicyAssessment }
  | {
      type: "partial";
      assistantMessage?: string;
      nextQuestion?: string | null;
      quickReplies?: string[];
      activeStep?: IntakeStep;
    }
  | { type: "done"; data: AiTurnPayload; policy: PolicyAssessment; authTodo: true }
  | {
      type: "error";
      errorCode: "ai_not_configured" | "ai_unavailable" | "rate_limited" | "invalid_request";
      message: string;
      fallbackToManual: true;
      policy: PolicyAssessment;
    };
