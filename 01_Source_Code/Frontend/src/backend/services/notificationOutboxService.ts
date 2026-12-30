import crypto from "node:crypto";
import { getPrisma } from "@/backend/database/prisma";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import { sendRealCitizenEmail } from "@/backend/services/emailService";

export type CitizenNotificationType =
  | "SUBMITTED"
  | "ASSIGNED"
  | "LINKED_TO_INCIDENT"
  | "STATUS_UPDATED"
  | "ESCALATED";

export type OutboxChannel = "EMAIL" | "WHATSAPP" | "WEBHOOK";
export type OutboxStatus = "SIMULATED_SENT" | "LIVE_SENT" | "SKIPPED_POLICY" | "FAILED";
export type RealEmailDeliveryStatus = "LIVE_SENT" | "NOT_CONFIGURED" | "SKIPPED_POLICY" | "FAILED";
export type OutboxLanguage = "en" | "hi" | "mr";

export interface EmitNotificationResult {
  emailStatus: RealEmailDeliveryStatus;
  emailMessageId?: string;
  emailError?: string;
}

export function maskEmailForOutbox(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return "citizen@masked";
  const [local, domain] = email.trim().split("@");
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskPhonePlaceholder(complaintId: string): string {
  const hash = crypto.createHash("sha256").update(complaintId).digest("hex").slice(0, 4).toUpperCase();
  return `+91-98****${hash.slice(0, 2)}${hash.slice(2, 4).replace(/[A-F]/g, "4")}`;
}

function normalizeLang(lang: string | null | undefined): OutboxLanguage {
  if (lang === "hi" || lang === "mr") return lang;
  return "en";
}

function renderLocalizedOutboxCopy(params: {
  lang: OutboxLanguage;
  eventType: CitizenNotificationType | "SLA_REMINDER" | "SLA_ESCALATION" | "DEPARTMENT_ASSIGNED";
  complaintId: string;
  department: string;
  status: string;
  detail?: string;
  sensitive: boolean;
}): { emailSubject: string; emailBody: string; whatsappBody: string } {
  const { lang, eventType, complaintId, department, status, sensitive } = params;
  const safeDetail = sensitive ? "" : redactPiiForLlm(params.detail ?? "").trim().slice(0, 240);

  if (sensitive) {
    if (lang === "hi") {
      return {
        emailSubject: `[NEXTCIV] संरक्षित शिकायत अपडेट · ${complaintId}`,
        emailBody: `[संवेदनशील/संरक्षित मामला — नीति के तहत बाहरी सामग्री रोकी गई है। संदर्भ: ${complaintId}। स्थिति देखने के लिए पोर्टल पर लॉगिन करें।]`,
        whatsappBody: `NEXTCIV सुरक्षा अपडेट: आपकी शिकायत ${complaintId} मानवीय समीक्षा के अधीन है। गोपनीयता के कारण विवरण यहाँ नहीं भेजा गया।`,
      };
    }
    if (lang === "mr") {
      return {
        emailSubject: `[NEXTCIV] संरक्षित तक्रार अपडेट · ${complaintId}`,
        emailBody: `[संवेदनशील/संरक्षित प्रकरण — धोरणानुसार बाह्य मजकूर रोखला आहे. संदर्भ: ${complaintId}. स्थिती पाहण्यासाठी पोर्टलवर लॉगिन करा.]`,
        whatsappBody: `NEXTCIV सुरक्षा अपडेट: तुमची तक्रार ${complaintId} मानवी तपासणीसाठी राखीव आहे. गोपनीयतेसाठी तपशील येथे पाठवलेला नाही.`,
      };
    }
    return {
      emailSubject: `[NEXTCIV] Protected Case Update · ${complaintId}`,
      emailBody: `[Protected/sensitive case — raw complaint content withheld from external delivery per policy. Reference ID: ${complaintId}. Sign in to NEXTCIV for human-reviewed status updates.]`,
      whatsappBody: `NEXTCIV Protected Update: Case ${complaintId} is under human review. Details are withheld for privacy.`,
    };
  }

  const labelMap: Record<OutboxLanguage, Record<string, string>> = {
    en: {
      SUBMITTED: "Complaint Registered",
      ASSIGNED: "Department Assigned",
      DEPARTMENT_ASSIGNED: "Department Assigned",
      LINKED_TO_INCIDENT: "Linked to Community Incident",
      STATUS_UPDATED: "Status Updated",
      ESCALATED: "SLA Escalation Alert",
      SLA_REMINDER: "SLA Reminder (Due Soon)",
      SLA_ESCALATION: "SLA Escalation Alert",
    },
    hi: {
      SUBMITTED: "शिकायत दर्ज हुई",
      ASSIGNED: "विभाग आवंटित हुआ",
      DEPARTMENT_ASSIGNED: "विभाग आवंटित हुआ",
      LINKED_TO_INCIDENT: "सामुदायिक घटना से जुड़ी",
      STATUS_UPDATED: "स्थिति अपडेट हुई",
      ESCALATED: "SLA एस्केलेशन अलर्ट",
      SLA_REMINDER: "SLA अनुस्मारक (समय सीमा निकट)",
      SLA_ESCALATION: "SLA एस्केलेशन अलर्ट",
    },
    mr: {
      SUBMITTED: "तक्रार नोंदवली गेली",
      ASSIGNED: "विभाग नेमला गेला",
      DEPARTMENT_ASSIGNED: "विभाग नेमला गेला",
      LINKED_TO_INCIDENT: "सामुदायिक घटनेशी जोडली",
      STATUS_UPDATED: "स्थिती अद्ययावत झाली",
      ESCALATED: "SLA एस्केलेशन सूचना",
      SLA_REMINDER: "SLA स्मरणपत्र (मुदत जवळ)",
      SLA_ESCALATION: "SLA एस्केलेशन सूचना",
    },
  };

  const eventLabel = labelMap[lang][eventType] ?? eventType;

  if (lang === "hi") {
    return {
      emailSubject: `[NEXTCIV] ${eventLabel} · ${complaintId}`,
      emailBody: `नमस्ते,\n\nआपकी शिकायत ${complaintId} के लिए नया अपडेट:\n• घटना: ${eventLabel}\n• विभाग: ${department}\n• वर्तमान स्थिति: ${status}${safeDetail ? `\n• विवरण: ${safeDetail}` : ""}\n\nट्रैक करें: /track?id=${complaintId}`,
      whatsappBody: `NEXTCIV अपडेट (${complaintId}): ${eventLabel}। विभाग: ${department}। स्थिति: ${status}।${safeDetail ? ` ${safeDetail}` : ""} ट्रैक करें: /track?id=${complaintId}`,
    };
  }
  if (lang === "mr") {
    return {
      emailSubject: `[NEXTCIV] ${eventLabel} · ${complaintId}`,
      emailBody: `नमस्कार,\n\nतुमच्या तक्रारीसाठी (${complaintId}) नवीन अपडेट:\n• घटना: ${eventLabel}\n• विभाग: ${department}\n• सध्याची स्थिती: ${status}${safeDetail ? `\n• तपशील: ${safeDetail}` : ""}\n\nट्रॅक करा: /track?id=${complaintId}`,
      whatsappBody: `NEXTCIV अपडेट (${complaintId}): ${eventLabel}. विभाग: ${department}. स्थिती: ${status}.${safeDetail ? ` ${safeDetail}` : ""} ट्रॅक करा: /track?id=${complaintId}`,
    };
  }
  return {
    emailSubject: `[NEXTCIV] ${eventLabel} · ${complaintId}`,
    emailBody: `Hello,\n\nUpdate for your complaint ${complaintId}:\n• Event: ${eventLabel}\n• Department: ${department}\n• Current Status: ${status}${safeDetail ? `\n• Details: ${safeDetail}` : ""}\n\nTrack anytime: /track?id=${complaintId}`,
    whatsappBody: `NEXTCIV (${complaintId}): ${eventLabel}. Dept: ${department}. Status: ${status}.${safeDetail ? ` ${safeDetail}` : ""} Track: /track?id=${complaintId}`,
  };
}

/**
 * Persists a server-side citizen notification + matching Email & WhatsApp simulated outbox entries.
 * Never fails the parent transaction/flow if optional logging throws.
 */
export async function emitCitizenAndOutboxNotifications(params: {
  complaintId: string;
  recipientUid?: string | null;
  recipientEmail?: string | null;
  recipientEmailVerified?: boolean;
  type: CitizenNotificationType;
  title: string;
  message: string;
  department: string;
  status: string;
  sensitive?: boolean;
  language?: string | null;
  traceId?: string;
  detailForOutbox?: string;
  skipCitizenBell?: boolean;
}): Promise<EmitNotificationResult> {
  const prisma = getPrisma();
  const traceId = params.traceId ?? crypto.randomUUID();
  const lang = normalizeLang(params.language);
  const sensitive = Boolean(params.sensitive);

  const safeTitle = sensitive
    ? `Protected Case Update (${params.complaintId})`
    : redactPiiForLlm(params.title).slice(0, 160);
  const safeMessage = sensitive
    ? `Case ${params.complaintId} has an internal human-review update. Details are hidden to protect privacy.`
    : redactPiiForLlm(params.message).slice(0, 600);

  const rendered = renderLocalizedOutboxCopy({
    lang,
    eventType: params.type,
    complaintId: params.complaintId,
    department: params.department,
    status: params.status,
    detail: params.detailForOutbox ?? params.message,
    sensitive,
  });

  const verifiedEmail =
    params.recipientEmailVerified === false
      ? null
      : params.recipientEmail?.trim().toLowerCase() || null;

  const outboxStatus: OutboxStatus = sensitive ? "SKIPPED_POLICY" : "SIMULATED_SENT";
  const maskedEmail = maskEmailForOutbox(verifiedEmail);
  const maskedPhone = maskPhonePlaceholder(params.complaintId);

  // Real transactional email via Resend on officer-triggered lifecycle events (no-op if keys unset).
  let emailStatus: OutboxStatus = outboxStatus;
  let realEmailStatus: RealEmailDeliveryStatus = sensitive ? "SKIPPED_POLICY" : "NOT_CONFIGURED";
  let emailMessageId: string | undefined;
  let emailError: string | undefined;
  if (
    !sensitive &&
    (params.type === "ASSIGNED" ||
      params.type === "STATUS_UPDATED" ||
      params.type === "ESCALATED")
  ) {
    const emailRes = await sendRealCitizenEmail({
      to: verifiedEmail,
      emailVerified: params.recipientEmailVerified,
      subject: rendered.emailSubject,
      bodyText: rendered.emailBody,
      complaintId: params.complaintId,
      sensitive,
    });
    realEmailStatus = emailRes.status;
    emailMessageId = emailRes.messageId;
    emailError = emailRes.error;
    if (emailRes.status === "LIVE_SENT") {
      emailStatus = "LIVE_SENT";
    } else if (emailRes.status === "FAILED") {
      emailStatus = "FAILED";
    }
  } else if (
    sensitive &&
    (params.type === "ASSIGNED" ||
      params.type === "STATUS_UPDATED" ||
      params.type === "ESCALATED")
  ) {
    console.info(`[email] skipped (policy) | complaint=${params.complaintId}`);
  }

  try {
    const writes = [];
    if (!params.skipCitizenBell) {
      writes.push(
        prisma.citizenNotification.create({
          data: {
            complaintId: params.complaintId,
            recipientUid: params.recipientUid?.trim() || null,
            recipientEmail: verifiedEmail,
            type: params.type,
            title: safeTitle,
            message: safeMessage,
            read: false,
          },
        }),
      );
    }

    writes.push(
      prisma.simulatedNotificationLog.create({
        data: {
          complaintId: params.complaintId,
          channel: "EMAIL",
          eventType: params.type,
          recipientMasked: maskedEmail,
          language: lang,
          subject: rendered.emailSubject,
          bodyPreview: rendered.emailBody,
          status: emailStatus,
          traceId,
        },
      }),
    );

    writes.push(
      prisma.simulatedNotificationLog.create({
        data: {
          complaintId: params.complaintId,
          channel: "WHATSAPP",
          eventType: params.type,
          recipientMasked: maskedPhone,
          language: lang,
          subject: null,
          bodyPreview: rendered.whatsappBody,
          status: outboxStatus,
          traceId,
        },
      }),
    );

    await prisma.$transaction(writes);
  } catch (err) {
    console.warn(
      "[notifications] Failed to persist notification/outbox rows:",
      err instanceof Error ? err.message : "Unknown error",
    );
  }

  return {
    emailStatus: realEmailStatus,
    ...(emailMessageId ? { emailMessageId } : {}),
    ...(emailError ? { emailError } : {}),
  };
}

export async function dispatchOptionalLiveWebhook(params: {
  complaintId: string;
  eventType: string;
  mockWebhookId: string;
  departmentName: string;
  payload: Record<string, unknown>;
  sensitive: boolean;
  traceId: string;
}): Promise<{ status: OutboxStatus; externalUrl: string | null }> {
  const prisma = getPrisma();
  const configuredUrl = process.env.DEMO_WEBHOOK_URL?.trim() ?? "";
  const validHttpUrl = /^https?:\/\/.+/i.test(configuredUrl) ? configuredUrl : null;

  let status: OutboxStatus;
  let bodyPreview: string;

  if (params.sensitive) {
    status = "SKIPPED_POLICY";
    bodyPreview = `[Protected/sensitive case ${params.complaintId} — outbound webhook dispatch blocked by policy; zero PII sent.]`;
  } else if (!validHttpUrl) {
    status = "SIMULATED_SENT";
    bodyPreview = JSON.stringify(params.payload).slice(0, 1200);
  } else {
    try {
      const res = await fetch(validHttpUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...params.payload,
          source: "NEXTCIV",
          traceId: params.traceId,
        }),
        signal: AbortSignal.timeout(5000),
      });
      status = res.ok ? "LIVE_SENT" : "FAILED";
      bodyPreview = `HTTP ${res.status} — ${JSON.stringify(params.payload).slice(0, 1100)}`;
    } catch (err) {
      status = "FAILED";
      bodyPreview = `Outbound webhook failed (${err instanceof Error ? err.message : "timeout/network"}) — ${JSON.stringify(params.payload).slice(0, 900)}`;
    }
  }

  try {
    await prisma.simulatedNotificationLog.create({
      data: {
        complaintId: params.complaintId,
        channel: "WEBHOOK",
        eventType: params.eventType,
        recipientMasked: validHttpUrl ? new URL(validHttpUrl).host : params.mockWebhookId,
        language: "en",
        subject: `${params.eventType} (${params.mockWebhookId})`,
        bodyPreview,
        status,
        externalUrl: params.sensitive ? null : validHttpUrl,
        traceId: params.traceId,
      },
    });
  } catch (err) {
    console.warn(
      "[outbox] Failed to log webhook outbox entry:",
      err instanceof Error ? err.message : "Unknown error",
    );
  }

  return { status, externalUrl: params.sensitive ? null : validHttpUrl };
}

export async function listCitizenNotificationsForUser(filter: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}) {
  const prisma = getPrisma();
  const clauses: Array<Record<string, unknown>> = [{ recipientUid: filter.uid }];
  if (filter.email && filter.emailVerified) {
    clauses.push({
      recipientEmail: { equals: filter.email.toLowerCase(), mode: "insensitive" },
    });
  }

  const rows = await prisma.citizenNotification.findMany({
    where: { OR: clauses },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return rows.map((r) => ({
    id: r.id,
    complaintId: r.complaintId,
    type: r.type,
    title: r.title,
    message: r.message,
    read: r.read,
    createdAt: r.createdAt.toISOString(),
    href: `/track?id=${encodeURIComponent(r.complaintId)}`,
  }));
}

export async function markCitizenNotificationReadForUser(params: {
  id: string;
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isOfficer: boolean;
}): Promise<"updated" | "not_found" | "forbidden"> {
  const prisma = getPrisma();
  const row = await prisma.citizenNotification.findUnique({
    where: { id: params.id },
    select: { id: true, recipientUid: true, recipientEmail: true },
  });
  if (!row) return "not_found";

  const owns =
    params.isOfficer ||
    (row.recipientUid && row.recipientUid === params.uid) ||
    (params.email &&
      params.emailVerified &&
      row.recipientEmail &&
      row.recipientEmail.toLowerCase() === params.email.toLowerCase());

  if (!owns) return "forbidden";

  await prisma.citizenNotification.update({
    where: { id: row.id },
    data: { read: true },
  });
  return "updated";
}
