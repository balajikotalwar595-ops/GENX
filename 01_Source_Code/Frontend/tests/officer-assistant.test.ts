import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock Prisma completely so tests NEVER write complaints or audit rows into PostgreSQL.
const mockOfficerSessions = new Map<
  string,
  {
    id: string;
    title: string;
    officerUid: string;
    activeCaseId: string | null;
    messagesJson: unknown[];
    createdAt: Date;
    updatedAt: Date;
  }
>();

const mockAuditLogs: Array<Record<string, unknown>> = [];

const mockPrisma = {
  officerChatSession: {
    findMany: vi.fn(async ({ where }: { where: { officerUid: string } }) =>
      Array.from(mockOfficerSessions.values()).filter(
        (s) => s.officerUid === where.officerUid,
      ),
    ),
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
      mockOfficerSessions.get(where.id) ?? null,
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { id: string };
        create: {
          id: string;
          title: string;
          officerUid: string;
          activeCaseId: string | null;
          messagesJson: unknown[];
        };
        update: { title: string; activeCaseId?: string | null; messagesJson: unknown[] };
      }) => {
        const existing = mockOfficerSessions.get(where.id);
        const now = new Date();
        if (!existing) {
          const rec = { ...create, createdAt: now, updatedAt: now };
          mockOfficerSessions.set(where.id, rec);
          return rec;
        }
        const updated = {
          ...existing,
          title: update.title,
          activeCaseId:
            update.activeCaseId !== undefined ? update.activeCaseId : existing.activeCaseId,
          messagesJson: update.messagesJson,
          updatedAt: now,
        };
        mockOfficerSessions.set(where.id, updated);
        return updated;
      },
    ),
    update: vi.fn(
      async ({ where, data }: { where: { id: string }; data: { title: string } }) => {
        const existing = mockOfficerSessions.get(where.id);
        if (!existing) throw new Error("Not found");
        const updated = { ...existing, title: data.title, updatedAt: new Date() };
        mockOfficerSessions.set(where.id, updated);
        return updated;
      },
    ),
    deleteMany: vi.fn(
      async ({ where }: { where: { id: string; officerUid: string } }) => {
        const existing = mockOfficerSessions.get(where.id);
        if (existing && existing.officerUid === where.officerUid) {
          mockOfficerSessions.delete(where.id);
          return { count: 1 };
        }
        return { count: 0 };
      },
    ),
  },
  complaint: {
    findFirst: vi.fn(async () => ({
      id: "MH-NAN-HAD-2026-SENS",
      title: "Secret bribery report from House 42",
      description: "Officer demanded money at Street 9, House 42",
      category: "Public Safety",
      status: "Pending",
      workflowStatus: "Under Review",
      priority: "High",
      ward: "Ward 9 – Private Lane",
      location: "House 42, Street 9, Hadgaon",
      landmark: "Opposite Private Gate",
      department: "Vigilance Cell",
      lat: 19.499912,
      lng: 77.669912,
      submittedByUid: "uid-secret",
      submittedByName: "Hidden Citizen",
      submittedByEmail: "hidden@example.test",
      createdAt: new Date("2026-12-20T00:00:00.000Z"),
      policyState: {
        policyVersion: "V1",
        categoryId: "C017",
        taluka: "Hadgaon",
        sensitive: true,
        identityHiding: true,
        autoResolutionAllowed: false,
        needsHumanReview: true,
        escalationLevel: 0,
      },
      incidentLinks: [],
      evidence: [
        {
          id: "ev-1",
          fileName: "secret.png",
          kind: "Photo",
          sizeLabel: "2 KB",
          metadataJson: {
            mimeType: "image/png",
            artist: "Secret Author",
            copyright: "Private Copy",
            exifGps: { lat: 19.499912, lng: 77.669912, resolvedAddress: "House 42" },
            rawTextChunks: [{ key: "Author", value: "Hidden" }],
          },
        },
      ],
    })),
    findMany: vi.fn(async () => [
      {
        id: "MH-NAN-HAD-2026-OVRS",
        title: "Secret harassment complaint",
        status: "Pending",
        priority: "High",
        ward: "Ward 9 – Secret",
        department: "Vigilance Cell",
        policyState: {
          policyVersion: "V1",
          originalSubmittedAt: new Date("2026-12-01T00:00:00.000Z"),
          dueAt: new Date("2026-12-05T00:00:00.000Z"),
          demoTimeOffsetHours: 0,
          slaReminderSentAt: null,
          escalationLevel: 0,
          supervisorEscalationHours: 24,
          seniorEscalationHours: 12,
          escalationTimerStartedAt: null,
          lastEscalationTriggerKey: null,
          requiresHumanIntervention: false,
          sensitive: true,
          identityHiding: false,
          autoResolutionAllowed: false,
          needsHumanReview: true,
          taluka: "Hadgaon",
        },
      },
    ]),
  },
  duplicateSuggestion: {
    findMany: vi.fn(async () => [
      {
        id: "dup-sens-1",
        complaintId: "CASE-A",
        candidateComplaintId: "CASE-B",
        similarityScore: 0.94,
        status: "SUGGESTED",
        incidentId: null,
        complaint: {
          id: "CASE-A",
          title: "Private harassment detail A",
          policyState: {
            sensitive: true,
            identityHiding: false,
            autoResolutionAllowed: false,
          },
        },
        candidateComplaint: {
          id: "CASE-B",
          title: "Related detail B",
          policyState: {
            sensitive: false,
            identityHiding: false,
            autoResolutionAllowed: true,
          },
        },
      },
    ]),
  },
  aiAuditLog: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      mockAuditLogs.push(data);
      return data;
    }),
  },
};

vi.mock("@/backend/database/prisma", () => ({
  getPrisma: () => mockPrisma,
}));

import {
  deleteOwnedOfficerChatSession,
  deriveOfficerSessionTitle,
  getOwnedOfficerChatSession,
  listOfficerChatSessions,
  renameOwnedOfficerChatSession,
  upsertOwnedOfficerChatSession,
} from "@/backend/services/officerChatSessionService";
import {
  runGetCaseDetailsTool,
  runListDuplicateSuggestionsTool,
  runListOverdueCasesTool,
} from "@/backend/services/officerAssistantTools";
import { officerConfirmActionSchema } from "@/backend/validators/officerAssistant";

describe("Officer AI Assistant session ownership", () => {
  beforeEach(() => {
    mockOfficerSessions.clear();
    mockAuditLogs.length = 0;
  });

  it("auto-titles session from first user message and restricts list/read/rename/delete to owner", async () => {
    const title = deriveOfficerSessionTitle([
      { id: "m1", role: "user", content: "Summarize overdue water complaints in Nanded" },
    ]);
    expect(title).toContain("Summarize overdue");

    const saved = await upsertOwnedOfficerChatSession({
      id: "sess-off-a",
      officerUid: "uid-officer-a",
      messages: [{ id: "m1", role: "user", content: "Check case SLA" }],
    });
    expect(saved?.id).toBe("sess-off-a");
    expect(saved?.title).toBe("Check case SLA");

    // Other officer cannot read, list, overwrite, rename, or delete Officer A's session
    expect(await listOfficerChatSessions("uid-officer-b")).toHaveLength(0);
    expect(await getOwnedOfficerChatSession("sess-off-a", "uid-officer-b")).toBeNull();
    expect(
      await upsertOwnedOfficerChatSession({
        id: "sess-off-a",
        officerUid: "uid-officer-b",
        messages: [{ id: "x", role: "user", content: "hijack" }],
      }),
    ).toBeNull();
    expect(
      await renameOwnedOfficerChatSession({
        id: "sess-off-a",
        officerUid: "uid-officer-b",
        title: "Hijacked",
      }),
    ).toBeNull();
    expect(await deleteOwnedOfficerChatSession("sess-off-a", "uid-officer-b")).toBe(false);

    // Owner still has full access
    expect(await getOwnedOfficerChatSession("sess-off-a", "uid-officer-a")).not.toBeNull();
    expect(
      await renameOwnedOfficerChatSession({
        id: "sess-off-a",
        officerUid: "uid-officer-a",
        title: "Updated title",
      }),
    ).toMatchObject({ title: "Updated title" });
    expect(await deleteOwnedOfficerChatSession("sess-off-a", "uid-officer-a")).toBe(true);
    expect(await getOwnedOfficerChatSession("sess-off-a", "uid-officer-a")).toBeNull();
  });
});

describe("Officer assistant tools — sensitive masking & audit logging", () => {
  beforeEach(() => {
    mockAuditLogs.length = 0;
  });

  it("masks title, description, location, coords, EXIF, and submitter PII in getCaseDetails", async () => {
    const res = await runGetCaseDetailsTool({
      complaintId: "MH-NAN-HAD-2026-SENS",
      traceId: "trace-test-1",
      model: "gemini-test",
    });
    expect(res.card.masked).toBe(true);
    expect(res.details?.title).toBe("[Protected case — title withheld]");
    expect(String(res.details?.location)).not.toContain("House 42");
    expect(res.details?.landmark).toBeUndefined();
    expect((res.details?.coordinates as { lat: number }).lat).not.toBe(19.499912);
    expect(res.details).not.toHaveProperty("submittedByEmail");
    expect(res.details).not.toHaveProperty("submittedByName");
    expect(res.details).not.toHaveProperty("submittedByUid");

    const evList = res.details?.evidence as Array<{ metadata?: Record<string, unknown> }>;
    expect(evList[0].metadata?.exifGps).toBeUndefined();
    expect(evList[0].metadata?.artist).toBeUndefined();
    expect(evList[0].metadata?.copyright).toBeUndefined();
    expect(evList[0].metadata?.rawTextChunks).toBeUndefined();

    expect(mockAuditLogs).toHaveLength(1);
    expect(mockAuditLogs[0].actor).toBe("AI_SYSTEM");
    expect(mockAuditLogs[0].traceId).toBe("trace-test-1");
  });

  it("masks sensitive cases in listOverdueCases and listDuplicateSuggestions", async () => {
    const overdue = await runListOverdueCasesTool({
      limit: 5,
      traceId: "trace-test-2",
      model: "gemini-test",
    });
    expect(overdue.cases).toHaveLength(1);
    expect(overdue.cases[0].masked).toBe(true);
    expect(overdue.cases[0].title).toBe("[Protected case]");
    expect(String(overdue.cases[0].ward)).toContain("Hadgaon");

    const dups = await runListDuplicateSuggestionsTool({
      limit: 5,
      traceId: "trace-test-3",
      model: "gemini-test",
    });
    expect(dups.suggestions).toHaveLength(1);
    expect(dups.suggestions[0].masked).toBe(true);
    expect(dups.suggestions[0].titleA).toBe("[Protected case]");
    expect(dups.suggestions[0].titleB).toBe("[Protected case]");
    expect(mockAuditLogs).toHaveLength(2);
  });

  it("strictly allowlists confirmed actions and rejects close/reject/merge/reassign", () => {
    expect(
      officerConfirmActionSchema.safeParse({
        toolName: "sendMockWebhook",
        args: { complaintId: "MH-NAN-VIS-2026-A1B2", eventType: "SLA_REMINDER" },
      }).success,
    ).toBe(true);
    expect(
      officerConfirmActionSchema.safeParse({
        toolName: "escalate",
        args: { complaintId: "MH-NAN-VIS-2026-A1B2", reason: "Overdue" },
      }).success,
    ).toBe(true);
    expect(
      officerConfirmActionSchema.safeParse({
        toolName: "runSlaSweep",
        args: {},
      }).success,
    ).toBe(true);

    for (const forbidden of [
      "closeComplaint",
      "rejectComplaint",
      "mergeIncidents",
      "reassignDepartment",
      "deleteComplaint",
    ]) {
      expect(
        officerConfirmActionSchema.safeParse({
          toolName: forbidden,
          args: { complaintId: "MH-NAN-VIS-2026-A1B2" },
        }).success,
      ).toBe(false);
    }
  });
});
