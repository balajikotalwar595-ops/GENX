import { redactPiiForLlm } from "@/backend/security/piiRedactor";

export interface RealEmailInput {
  to: string | null | undefined;
  subject: string;
  bodyText: string;
  complaintId: string;
  sensitive: boolean;
}

export interface RealEmailResult {
  sent: boolean;
  status: "LIVE_SENT" | "NOT_CONFIGURED" | "SKIPPED_POLICY" | "FAILED";
  provider: "resend";
  error?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a real transactional email via the Resend REST API (free tier: 3,000/month, zero deps).
 * Reads RESEND_API_KEY and RESEND_FROM_EMAIL from env.
 * Fails closed on sensitive cases and fails gracefully when env keys are unset.
 */
export async function sendRealCitizenEmail(input: RealEmailInput): Promise<RealEmailResult> {
  if (input.sensitive) {
    return { sent: false, status: "SKIPPED_POLICY", provider: "resend" };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM_EMAIL?.trim() || "NEXTCIV <onboarding@resend.dev>";
  const to = input.to?.trim() ?? "";

  if (!apiKey || !to || !to.includes("@")) {
    return { sent: false, status: "NOT_CONFIGURED", provider: "resend" };
  }

  const safeSubject = redactPiiForLlm(input.subject).slice(0, 180);
  const safeText = redactPiiForLlm(input.bodyText).slice(0, 2000);
  const html = `
    <div style="font-family: Georgia, serif; color: #0f172a; line-height: 1.6; max-width: 560px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">NEXTCIV Grievance Update</h2>
      <p style="font-family: system-ui, sans-serif; font-size: 14px; color: #334155; margin: 0 0 12px;">
        <strong>Reference ID:</strong> ${escapeHtml(input.complaintId)}
      </p>
      <div style="font-family: system-ui, sans-serif; font-size: 14px; color: #1e293b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; white-space: pre-line;">${escapeHtml(safeText)}</div>
    </div>
  `.trim();

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: safeSubject,
        text: safeText,
        html,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        sent: false,
        status: "FAILED",
        provider: "resend",
        error: `RESEND_HTTP_${res.status}`,
      };
    }

    return { sent: true, status: "LIVE_SENT", provider: "resend" };
  } catch (err) {
    return {
      sent: false,
      status: "FAILED",
      provider: "resend",
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
