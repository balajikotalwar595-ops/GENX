import type { IntakeStreamEvent } from "@/types/intake";

/**
 * Client-delegated AI tool contract for `request_location`.
 * Note: Emitted over NDJSON rather than mixed with Gemini `responseJsonSchema`
 * so structured draft extraction stays reliable across all Gemini models, and
 * exact GPS coordinates are NEVER sent back to the LLM.
 */
export const REQUEST_LOCATION_TOOL_NAME = "request_location" as const;

export function buildRequestLocationToolEvent(reason?: string | null): IntakeStreamEvent {
  return {
    type: "tool_call",
    toolName: REQUEST_LOCATION_TOOL_NAME,
    reason: reason?.trim() || "To identify the approximate area of the civic issue.",
  };
}
