import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createSessionCookieValue,
  isOfficerAuthorized,
  isOwnerOrOfficer,
  isOwnerStrict,
  resolveRole,
  verifyFirebaseIdToken,
  verifySessionCookieValue,
  type VerifiedUser,
} from "@/backend/auth/firebaseAuth";
import {
  hasValidPdfMagicBytes,
  validateImageDataUrlMagicBytes,
} from "@/backend/security/fileMagic";
import { normalizeIndicDigits, redactPiiForLlm } from "@/backend/security/piiRedactor";
import { computeSlaSnapshotFromState } from "@/backend/services/agentPolicyGuard";
import { sendRealCitizenEmail } from "@/backend/services/emailService";
import { evaluateIntakePolicy } from "@/backend/services/intakePolicyGate";
import {
  ALLOWED_INVALID_V3_FILES,
  PolicyValidationError,
  loadAndValidateSnapshot,
} from "@/backend/services/policyActivationService";

const ORIG_ENV = { ...process.env };

function createTestRsaPair() {
  return crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
}

function makeFakeJwt(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  header: Record<string, unknown> = { alg: "RS256", kid: "test-kid" },
): string {
  const h = Buffer.from(JSON.stringify(header)).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${h}.${p}`);
  signer.end();
  const sig = signer.sign(privateKey).toString("base64url");
  return `${h}.${p}.${sig}`;
}

function makeSelfSignedCertPem(publicKey: crypto.KeyObject, privateKey: crypto.KeyObject): string {
  // Node 24 doesn't ship X509 cert generation directly, so we derive an SPKI-based test via forge-less mock:
  // Use verifySessionCookieValue for HMAC tests and test verifyFirebaseIdToken header/alg/missing-kid rejection cleanly.
  void publicKey;
  void privateKey;
  return "";
}
void makeSelfSignedCertPem;

describe("Auth token & session cookie tampering", () => {
  beforeEach(() => {
    process.env.SESSION_COOKIE_SECRET = "a".repeat(64);
    process.env.OFFICER_ALLOWED_EMAILS = "officer@nextciv.test";
    process.env.FIREBASE_PROJECT_ID = "nextciv-test-proj";
  });

  afterEach(() => {
    process.env = { ...ORIG_ENV };
  });

  it("round-trips valid HMAC-signed session cookies and re-checks live allowlist", () => {
    const val = createSessionCookieValue({
      uid: "u1",
      email: "officer@nextciv.test",
      emailVerified: true,
      name: "Officer Test",
    });
    expect(val).toBeTruthy();

    const verified = verifySessionCookieValue(val);
    expect(verified?.uid).toBe("u1");
    expect(verified?.role).toBe("OFFICER");

    // Removing email from allowlist revokes officer role immediately even with old valid cookie
    process.env.OFFICER_ALLOWED_EMAILS = "";
    const revoked = verifySessionCookieValue(val);
    expect(revoked?.role).toBe("CITIZEN");
  });

  it("rejects tampered payload, truncated signature, wrong secret, and expired cookies", () => {
    const val = createSessionCookieValue({
      uid: "u1",
      email: "citizen@nextciv.test",
      emailVerified: true,
      name: "Citizen",
    })!;

    const [payloadB64, sigB64] = val.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        uid: "u1",
        email: "officer@nextciv.test",
        emailVerified: true,
        name: "Evil",
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString("base64url");

    expect(verifySessionCookieValue(`${tamperedPayload}.${sigB64}`)).toBeNull();
    expect(verifySessionCookieValue(`${payloadB64}.bad`)).toBeNull();
    expect(verifySessionCookieValue("not-a-cookie")).toBeNull();
    expect(verifySessionCookieValue(val, Math.floor(Date.now() / 1000) + 90_000)).toBeNull();

    process.env.SESSION_COOKIE_SECRET = "b".repeat(64);
    expect(verifySessionCookieValue(val)).toBeNull();
  });

  it("rejects malformed or alg:none Firebase ID tokens", async () => {
    const { privateKey } = createTestRsaPair();
    const now = Math.floor(Date.now() / 1000);
    const algNone = makeFakeJwt(
      {
        aud: "nextciv-test-proj",
        iss: "https://securetoken.google.com/nextciv-test-proj",
        sub: "u1",
        iat: now - 5,
        exp: now + 3600,
      },
      privateKey,
      { alg: "none", kid: "test-kid" },
    );

    const mockCerts = async () => ({ "test-kid": "invalid-pem" });
    expect(
      await verifyFirebaseIdToken(algNone, {
        projectId: "nextciv-test-proj",
        nowSec: now,
        getCerts: mockCerts,
      }),
    ).toBeNull();
    expect(
      await verifyFirebaseIdToken("bad.token", {
        projectId: "nextciv-test-proj",
        nowSec: now,
        getCerts: mockCerts,
      }),
    ).toBeNull();
  });
});

describe("Ownership & unverified-email rules", () => {
  beforeEach(() => {
    process.env.OFFICER_ALLOWED_EMAILS = "officer@nextciv.test";
  });

  afterEach(() => {
    process.env = { ...ORIG_ENV };
  });

  const citizenVerified: VerifiedUser = {
    uid: "uid-c1",
    email: "c1@example.test",
    emailVerified: true,
    name: "C1",
    role: "CITIZEN",
    source: "cookie",
  };
  const citizenUnverified: VerifiedUser = {
    uid: "uid-c2",
    email: "c1@example.test",
    emailVerified: false,
    name: "C2",
    role: "CITIZEN",
    source: "cookie",
  };
  const officer: VerifiedUser = {
    uid: "uid-off",
    email: "officer@nextciv.test",
    emailVerified: true,
    name: "Off",
    role: "OFFICER",
    source: "cookie",
  };

  it("never grants OFFICER role to unverified allowlisted emails", () => {
    expect(isOfficerAuthorized("officer@nextciv.test", false)).toBe(false);
    expect(resolveRole("officer@nextciv.test", false)).toBe("CITIZEN");
    expect(isOfficerAuthorized("officer@nextciv.test", true)).toBe(true);
    expect(resolveRole("officer@nextciv.test", true)).toBe("OFFICER");
  });

  it("blocks email-based ownership takeover when emailVerified is false", () => {
    expect(isOwnerStrict(citizenVerified, "other-uid", "c1@example.test")).toBe(true);
    expect(isOwnerStrict(citizenUnverified, "other-uid", "c1@example.test")).toBe(false);
    expect(isOwnerOrOfficer(citizenUnverified, "other-uid", "c1@example.test")).toBe(false);
    expect(isOwnerOrOfficer(officer, "other-uid", "c1@example.test")).toBe(true);
    expect(isOwnerStrict(officer, "other-uid", "c1@example.test")).toBe(false);
  });

  it("refuses sending transactional email to unverified recipients", async () => {
    process.env.RESEND_API_KEY = "re_dummy_test";
    const res = await sendRealCitizenEmail({
      to: "unverified@example.test",
      emailVerified: false,
      subject: "Test",
      bodyText: "Update",
      complaintId: "TEST-1",
      sensitive: false,
    });
    expect(res.sent).toBe(false);
    expect(res.status).toBe("SKIPPED_POLICY");
  });
});

describe("Devanagari PII redactor", () => {
  it("normalizes Devanagari digits to ASCII digits", () => {
    expect(normalizeIndicDigits("९८७६५४३२१०")).toBe("9876543210");
  });

  it("redacts Devanagari phone, Aadhaar, PAN, coordinates, email, and EN/HI/MR names", () => {
    expect(redactPiiForLlm("माझा नंबर ९८७६५४३२१० आहे")).toContain("[redacted-phone]");
    expect(redactPiiForLlm("आधार १२३४ ५६७८ ९०१२")).toContain("[redacted-id]");
    expect(redactPiiForLlm("PAN ABCDE1234F attached")).toContain("[redacted-pan]");
    expect(redactPiiForLlm("GPS १९.१३८३, ७७.३२१०")).toContain("[redacted-coords]");
    expect(redactPiiForLlm("Email test.user@example.com")).toContain("[redacted-email]");
    expect(redactPiiForLlm("My name is Rajesh Kumar and there is a pothole")).toContain(
      "[redacted-name]",
    );
    expect(redactPiiForLlm("मेरा नाम सुरेश शर्मा है")).toContain("[redacted-name]");
    expect(redactPiiForLlm("माझे नाव अजित पाटील आहे")).toContain("[redacted-name]");
  });

  it("leaves non-PII civic complaint details intact", () => {
    const text = "Streetlight near Ward 5 water tank has been broken since 3 days.";
    expect(redactPiiForLlm(text)).toBe(text);
  });
});

describe("Policy validation rules & invalid_V3 rejection", () => {
  it("validates clean V1-V4 policy snapshots without errors", () => {
    for (const version of ["V1", "V2", "V3", "V4"] as const) {
      const snap = loadAndValidateSnapshot(version);
      expect(snap.categories.length).toBeGreaterThan(0);
      expect(snap.departments.length).toBeGreaterThan(0);
    }
  });

  it("rejects all 4 invalid_V3 fixtures cleanly", () => {
    for (const fixture of ALLOWED_INVALID_V3_FILES) {
      expect(() => loadAndValidateSnapshot("V3", fixture)).toThrow(PolicyValidationError);
    }
  });

  it("never allows AI to auto-close or reject sensitive or emergency cases", () => {
    const emergency = evaluateIntakePolicy({
      rawUserTexts: ["There is a fire and electric shock on main road"],
      locale: "en",
      confidence: 0.99,
    });
    expect(emergency.emergency).toBe(true);
    expect(emergency.emergencyMessage).toContain("112");
    expect(emergency.needsHumanReview).toBe(true);
    expect(emergency.canRejectOrClose).toBe(false);

    const sensitive = evaluateIntakePolicy({
      rawUserTexts: ["Officer demanded bribe and threatened me"],
      locale: "en",
      confidence: 0.95,
    });
    expect(sensitive.needsHumanReview).toBe(true);
    expect(sensitive.canRejectOrClose).toBe(false);
  });
});

describe("Idempotent SLA escalation", () => {
  const baseDate = new Date("2026-12-01T00:00:00.000Z");
  const dueDate = new Date("2026-12-03T00:00:00.000Z");

  it("does not escalate before deadline and emits reminder inside 24h", () => {
    const snap = computeSlaSnapshotFromState({
      complaintId: "SLA-1",
      status: "Pending",
      policyVersion: "V1",
      originalSubmittedAt: baseDate,
      dueAt: dueDate,
      demoTimeOffsetHours: 0,
      slaReminderSentAt: null,
      escalationLevel: 0,
      supervisorEscalationHours: 24,
      seniorEscalationHours: 12,
      escalationTimerStartedAt: null,
      lastEscalationTriggerKey: null,
      requiresHumanIntervention: false,
      sensitive: false,
      identityHiding: false,
      needsHumanReview: false,
      now: new Date("2026-12-02T12:00:00.000Z"), // 12h left
    });
    expect(snap.isOverdue).toBe(false);
    expect(snap.reminderDue).toBe(true);
    expect(snap.escalationDue).toBe(false);
  });

  it("triggers L1 once, suppresses duplicate triggerKey idempotently, then escalates L2", () => {
    const l1 = computeSlaSnapshotFromState({
      complaintId: "SLA-2",
      status: "Pending",
      policyVersion: "V1",
      originalSubmittedAt: baseDate,
      dueAt: dueDate,
      demoTimeOffsetHours: 0,
      slaReminderSentAt: null,
      escalationLevel: 0,
      supervisorEscalationHours: 24,
      seniorEscalationHours: 12,
      escalationTimerStartedAt: null,
      lastEscalationTriggerKey: null,
      requiresHumanIntervention: false,
      sensitive: false,
      identityHiding: false,
      needsHumanReview: false,
      now: new Date("2026-12-03T02:00:00.000Z"), // 2h overdue
    });
    expect(l1.isOverdue).toBe(true);
    expect(l1.escalationDue).toBe(true);
    expect(l1.triggerKey).toBe(`OVERDUE_L1:${dueDate.toISOString()}`);

    const duplicate = computeSlaSnapshotFromState({
      complaintId: "SLA-2",
      status: "Pending",
      policyVersion: "V1",
      originalSubmittedAt: baseDate,
      dueAt: dueDate,
      demoTimeOffsetHours: 0,
      slaReminderSentAt: null,
      escalationLevel: 0,
      supervisorEscalationHours: 24,
      seniorEscalationHours: 12,
      escalationTimerStartedAt: null,
      lastEscalationTriggerKey: l1.triggerKey,
      requiresHumanIntervention: false,
      sensitive: false,
      identityHiding: false,
      needsHumanReview: false,
      now: new Date("2026-12-03T05:00:00.000Z"),
    });
    expect(duplicate.escalationDue).toBe(false);

    const l2 = computeSlaSnapshotFromState({
      complaintId: "SLA-2",
      status: "Pending",
      policyVersion: "V1",
      originalSubmittedAt: baseDate,
      dueAt: dueDate,
      demoTimeOffsetHours: 0,
      slaReminderSentAt: null,
      escalationLevel: 1,
      supervisorEscalationHours: 24,
      seniorEscalationHours: 12,
      escalationTimerStartedAt: null,
      lastEscalationTriggerKey: l1.triggerKey,
      requiresHumanIntervention: false,
      sensitive: false,
      identityHiding: false,
      needsHumanReview: false,
      now: new Date("2026-12-04T02:00:00.000Z"), // 26h overdue
    });
    expect(l2.escalationDue).toBe(true);
    expect(l2.triggerKey).toBe(`OVERDUE_L2:${dueDate.toISOString()}`);
  });
});

describe("Binary magic-byte validation", () => {
  it("accepts valid PNG and PDF headers and rejects spoofed JPEG", () => {
    const pngB64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect(validateImageDataUrlMagicBytes(`data:image/png;base64,${pngB64}`)).toBe(true);
    expect(
      validateImageDataUrlMagicBytes(
        `data:image/jpeg;base64,${Buffer.from("not a jpeg at all").toString("base64")}`,
      ),
    ).toBe(false);
    expect(hasValidPdfMagicBytes(Buffer.from("%PDF-1.7\n"))).toBe(true);
    expect(hasValidPdfMagicBytes(Buffer.from("PK\x03\x04fake"))).toBe(false);
  });
});
