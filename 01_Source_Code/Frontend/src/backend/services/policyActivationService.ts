import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getPgPool } from "@/backend/database/prisma";

export const ALLOWED_POLICY_VERSIONS = ["V1", "V2", "V3", "V4"] as const;
export type PolicyVersionKey = (typeof ALLOWED_POLICY_VERSIONS)[number];

export const ALLOWED_INVALID_V3_FILES = [
  "duplicate_id.csv",
  "unknown_department.csv",
  "unknown_field.csv",
  "unsafe_closure.csv",
] as const;
export type InvalidV3File = (typeof ALLOWED_INVALID_V3_FILES)[number];

const ALLOWED_PRIORITIES = new Set(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
const ALLOWED_FIELD_TYPES = new Set(["text", "integer", "boolean", "enum"]);
const ALLOWED_EVIDENCE_MODES = new Set(["before_after", "officer_note"]);
const DEFAULT_SUPERVISOR_HOURS = 24;
const DEFAULT_SENIOR_HOURS = 12;
const ADVISORY_LOCK_KEY = "9966441122";

export class PolicyValidationError extends Error {
  constructor(
    public readonly file: string,
    public readonly row: number | null,
    public readonly field: string | null,
    public readonly reason: string,
  ) {
    super(`${file}${row ? ` (row ${row})` : ""}${field ? ` [${field}]` : ""}: ${reason}`);
    this.name = "PolicyValidationError";
  }
}

interface ParsedCsv {
  headers: string[];
  rows: Array<{ lineNumber: number; data: Record<string, string> }>;
}

function parseCsvWithHeaders(rawBuffer: Buffer, fileName: string): ParsedCsv {
  let text = rawBuffer.toString("utf8");
  if (text.startsWith("\uFEFF")) text = text.slice(1);

  const records: Array<{ lineNumber: number; cells: string[] }> = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") {
          lineNumber += 1;
        } else if (ch === "\r") {
          if (text[i + 1] === "\n") i += 1;
          lineNumber += 1;
        }
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length > 0) {
        throw new PolicyValidationError(fileName, lineNumber, null, "Unexpected quote inside unquoted field");
      }
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      const isBlank = row.length === 1 && row[0].trim() === "";
      if (!isBlank) records.push({ lineNumber: recordStartLine, cells: row });
      row = [];
      lineNumber += 1;
      recordStartLine = lineNumber;
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new PolicyValidationError(fileName, recordStartLine, null, "Unclosed quoted field at end of file");
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (!(row.length === 1 && row[0].trim() === "")) {
      records.push({ lineNumber: recordStartLine, cells: row });
    }
  }
  if (records.length === 0) {
    throw new PolicyValidationError(fileName, 1, null, "CSV file is empty");
  }

  const headers = records[0].cells.map((h) => h.trim());
  const headerSet = new Set<string>();
  for (const h of headers) {
    if (!h) throw new PolicyValidationError(fileName, 1, null, "Empty column header found");
    if (headerSet.has(h)) throw new PolicyValidationError(fileName, 1, h, `Duplicate column header "${h}"`);
    headerSet.add(h);
  }

  const rows: Array<{ lineNumber: number; data: Record<string, string> }> = [];
  for (let i = 1; i < records.length; i += 1) {
    const rec = records[i];
    if (rec.cells.length !== headers.length) {
      throw new PolicyValidationError(
        fileName,
        rec.lineNumber,
        null,
        `Expected ${headers.length} columns, found ${rec.cells.length}`,
      );
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = rec.cells[c].trim();
    }
    rows.push({ lineNumber: rec.lineNumber, data: obj });
  }

  return { headers, rows };
}

function assertRequiredColumns(headers: string[], required: string[], fileName: string) {
  const present = new Set(headers);
  for (const col of required) {
    if (!present.has(col)) {
      throw new PolicyValidationError(fileName, 1, col, `Missing required column "${col}"`);
    }
  }
}

function requireNonEmpty(value: string | undefined, fileName: string, row: number, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new PolicyValidationError(fileName, row, field, "Value must be non-empty");
  }
  return value.trim();
}

function parseStrictBool(value: string, fileName: string, row: number, field: string): boolean {
  if (value === "True") return true;
  if (value === "False") return false;
  throw new PolicyValidationError(fileName, row, field, `Invalid boolean "${value}" (expected "True" or "False")`);
}

function parsePositiveInt(value: string, fileName: string, row: number, field: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new PolicyValidationError(fileName, row, field, `Invalid integer "${value}"`);
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new PolicyValidationError(fileName, row, field, `Deadline/value must be a positive integer, got ${value}`);
  }
  return n;
}

function parseEscalationHours(value: string, fileName: string, row: number, field: string) {
  const parts = value.split("|");
  if (parts.length !== 2) {
    throw new PolicyValidationError(
      fileName,
      row,
      field,
      `Invalid escalation_hours "${value}" (expected "supervisor|senior" positive integers)`,
    );
  }
  const supervisor = parsePositiveInt(parts[0].trim(), fileName, row, field);
  const senior = parsePositiveInt(parts[1].trim(), fileName, row, field);
  return { raw: `${supervisor}|${senior}`, supervisor, senior };
}

interface ValidatedSnapshot {
  version: PolicyVersionKey;
  checksumSha256: string;
  hasLocalRules: boolean;
  hasFields: boolean;
  hasEvidenceMode: boolean;
  hasEscalationHours: boolean;
  departments: Array<{
    departmentId: string;
    departmentName: string;
    serviceScope: string;
    jurisdictionType: string;
    jurisdictionMapping: string;
    contactEmailDemo: string;
    contactChannel: string;
    mockWebhookId: string;
    isRealContact: boolean;
    notes: string;
  }>;
  fields: Array<{ fieldId: string; prompt: string; type: string; constraint: string }>;
  categories: Array<{
    categoryId: string;
    category: string;
    subcategory: string;
    responsibleDepartmentId: string;
    responsibleDepartment: string;
    defaultAssignee: string;
    slaDays: number;
    sensitive: boolean;
    identityHiding: boolean;
    defaultPriority: string;
    autoResolutionAllowed: boolean;
    policyNote: string;
    requiredFields: string[];
    evidenceMode: string | null;
    escalationHours: string | null;
    supervisorEscalationHours: number;
    seniorEscalationHours: number;
  }>;
  localRules: Array<{
    categoryId: string;
    taluka: string;
    departmentId: string;
    slaDays: number;
    requireReview: boolean;
  }>;
  skippedFiles: string[];
}

function getDataRoot(): string {
  return path.resolve(process.cwd(), "data");
}

export function loadAndValidateSnapshot(
  version: PolicyVersionKey,
  invalidMasterOverride?: InvalidV3File,
): ValidatedSnapshot {
  const dataRoot = getDataRoot();
  const baseDir = path.resolve(dataRoot, version);
  if (!baseDir.startsWith(dataRoot + path.sep) || !fs.existsSync(baseDir)) {
    throw new PolicyValidationError(version, null, null, `Policy directory data/${version} not found`);
  }

  const deptFile = "department_directory.csv";
  const catFile = invalidMasterOverride ? `invalid_V3/${invalidMasterOverride}` : "grievance_category_master.csv";
  const fieldsFile = "fields.csv";
  const localRulesFile = "local_rules.csv";

  const skippedFiles: string[] = [];
  if (fs.existsSync(path.join(baseDir, "policy_cases.csv"))) {
    skippedFiles.push("policy_cases.csv");
  }
  if (version !== "V1" && fs.existsSync(path.join(baseDir, "mock_grievance_history.csv"))) {
    skippedFiles.push("mock_grievance_history.csv");
  }

  const deptPath = path.join(baseDir, deptFile);
  if (!fs.existsSync(deptPath)) {
    throw new PolicyValidationError(deptFile, null, null, "Required file missing from policy directory");
  }

  let catPath = path.join(baseDir, "grievance_category_master.csv");
  if (invalidMasterOverride) {
    if (!ALLOWED_INVALID_V3_FILES.includes(invalidMasterOverride)) {
      throw new PolicyValidationError(catFile, null, null, "Unsupported invalid fixture name");
    }
    const overridePath = path.resolve(dataRoot, "invalid_V3", invalidMasterOverride);
    if (!overridePath.startsWith(dataRoot + path.sep) || !fs.existsSync(overridePath)) {
      throw new PolicyValidationError(catFile, null, null, `Fixture ${catFile} not found`);
    }
    catPath = overridePath;
  } else if (!fs.existsSync(catPath)) {
    throw new PolicyValidationError(catFile, null, null, "Required file missing from policy directory");
  }

  const deptBuf = fs.readFileSync(deptPath);
  const catBuf = fs.readFileSync(catPath);
  const configBuffers: Array<[string, Buffer]> = [
    [deptFile, deptBuf],
    [catFile, catBuf],
  ];

  const fieldsPath = path.join(baseDir, fieldsFile);
  const fieldsBuf = fs.existsSync(fieldsPath) ? fs.readFileSync(fieldsPath) : null;
  if (fieldsBuf) configBuffers.push([fieldsFile, fieldsBuf]);

  const localRulesPath = path.join(baseDir, localRulesFile);
  const localRulesBuf = fs.existsSync(localRulesPath) ? fs.readFileSync(localRulesPath) : null;
  if (localRulesBuf) configBuffers.push([localRulesFile, localRulesBuf]);

  const hash = crypto.createHash("sha256");
  hash.update(version);
  hash.update("\0");
  for (const [name, buf] of [...configBuffers].sort((a, b) => a[0].localeCompare(b[0]))) {
    hash.update(name);
    hash.update("\0");
    hash.update(buf);
    hash.update("\0");
  }
  const checksumSha256 = hash.digest("hex");

  // 1. Departments
  const deptParsed = parseCsvWithHeaders(deptBuf, deptFile);
  assertRequiredColumns(
    deptParsed.headers,
    [
      "department_id",
      "department_name",
      "service_scope",
      "jurisdiction_type",
      "jurisdiction_mapping",
      "contact_email_demo",
      "contact_channel",
      "mock_webhook_id",
      "is_real_contact",
      "notes",
    ],
    deptFile,
  );
  const deptMap = new Map<string, ValidatedSnapshot["departments"][number]>();
  const departments: ValidatedSnapshot["departments"] = [];
  for (const { lineNumber, data } of deptParsed.rows) {
    const departmentId = requireNonEmpty(data.department_id, deptFile, lineNumber, "department_id");
    if (deptMap.has(departmentId)) {
      throw new PolicyValidationError(deptFile, lineNumber, "department_id", `Duplicate department_id "${departmentId}"`);
    }
    const rec = {
      departmentId,
      departmentName: requireNonEmpty(data.department_name, deptFile, lineNumber, "department_name"),
      serviceScope: requireNonEmpty(data.service_scope, deptFile, lineNumber, "service_scope"),
      jurisdictionType: requireNonEmpty(data.jurisdiction_type, deptFile, lineNumber, "jurisdiction_type"),
      jurisdictionMapping: requireNonEmpty(data.jurisdiction_mapping, deptFile, lineNumber, "jurisdiction_mapping"),
      contactEmailDemo: requireNonEmpty(data.contact_email_demo, deptFile, lineNumber, "contact_email_demo"),
      contactChannel: requireNonEmpty(data.contact_channel, deptFile, lineNumber, "contact_channel"),
      mockWebhookId: requireNonEmpty(data.mock_webhook_id, deptFile, lineNumber, "mock_webhook_id"),
      isRealContact: parseStrictBool(data.is_real_contact, deptFile, lineNumber, "is_real_contact"),
      notes: data.notes ?? "",
    };
    deptMap.set(departmentId, rec);
    departments.push(rec);
  }

  // 2. Fields
  const fieldMap = new Map<string, ValidatedSnapshot["fields"][number]>();
  const fields: ValidatedSnapshot["fields"] = [];
  if (fieldsBuf) {
    const fieldsParsed = parseCsvWithHeaders(fieldsBuf, fieldsFile);
    assertRequiredColumns(fieldsParsed.headers, ["field_id", "prompt", "type", "constraint"], fieldsFile);
    for (const { lineNumber, data } of fieldsParsed.rows) {
      const fieldId = requireNonEmpty(data.field_id, fieldsFile, lineNumber, "field_id");
      if (fieldMap.has(fieldId)) {
        throw new PolicyValidationError(fieldsFile, lineNumber, "field_id", `Duplicate field_id "${fieldId}"`);
      }
      const prompt = requireNonEmpty(data.prompt, fieldsFile, lineNumber, "prompt");
      const type = requireNonEmpty(data.type, fieldsFile, lineNumber, "type");
      if (!ALLOWED_FIELD_TYPES.has(type)) {
        throw new PolicyValidationError(
          fieldsFile,
          lineNumber,
          "type",
          `Invalid field type "${type}" (expected text, integer, boolean, or enum)`,
        );
      }
      const constraint = data.constraint ?? "";
      if (type === "integer") {
        const match = /^(-?\d+)\.\.(-?\d+)$/.exec(constraint);
        if (!match) {
          throw new PolicyValidationError(fieldsFile, lineNumber, "constraint", `Invalid integer range "${constraint}"`);
        }
        const lo = Number(match[1]);
        const hi = Number(match[2]);
        if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || lo > hi) {
          throw new PolicyValidationError(fieldsFile, lineNumber, "constraint", `Invalid range bounds "${constraint}"`);
        }
      } else if (type === "enum") {
        const options = constraint.split("|").map((x) => x.trim());
        if (options.length === 0 || options.some((x) => x === "") || new Set(options).size !== options.length) {
          throw new PolicyValidationError(fieldsFile, lineNumber, "constraint", `Invalid enum options "${constraint}"`);
        }
      }
      const rec = { fieldId, prompt, type, constraint };
      fieldMap.set(fieldId, rec);
      fields.push(rec);
    }
  }

  // 3. Categories
  const catParsed = parseCsvWithHeaders(catBuf, catFile);
  assertRequiredColumns(
    catParsed.headers,
    [
      "category_id",
      "category",
      "subcategory",
      "responsible_department_id",
      "responsible_department",
      "default_assignee",
      "sla_days",
      "sensitive",
      "identity_hiding",
      "default_priority",
      "auto_resolution_allowed",
      "policy_note",
    ],
    catFile,
  );
  const hasRequiredFieldsCol = catParsed.headers.includes("required_fields");
  const hasEvidenceMode = catParsed.headers.includes("evidence_mode");
  const hasEscalationHours = catParsed.headers.includes("escalation_hours");

  const catIds = new Set<string>();
  const categories: ValidatedSnapshot["categories"] = [];
  for (const { lineNumber, data } of catParsed.rows) {
    const categoryId = requireNonEmpty(data.category_id, catFile, lineNumber, "category_id");
    if (catIds.has(categoryId)) {
      throw new PolicyValidationError(catFile, lineNumber, "category_id", `Duplicate category_id "${categoryId}"`);
    }
    const responsibleDepartmentId = requireNonEmpty(
      data.responsible_department_id,
      catFile,
      lineNumber,
      "responsible_department_id",
    );
    const dept = deptMap.get(responsibleDepartmentId);
    if (!dept) {
      throw new PolicyValidationError(
        catFile,
        lineNumber,
        "responsible_department_id",
        `Unknown department_id "${responsibleDepartmentId}"`,
      );
    }
    const responsibleDepartment = requireNonEmpty(
      data.responsible_department,
      catFile,
      lineNumber,
      "responsible_department",
    );
    if (responsibleDepartment !== dept.departmentName) {
      throw new PolicyValidationError(
        catFile,
        lineNumber,
        "responsible_department",
        `Department name "${responsibleDepartment}" does not match directory entry "${dept.departmentName}" for ${responsibleDepartmentId}`,
      );
    }

    const slaDays = parsePositiveInt(data.sla_days, catFile, lineNumber, "sla_days");
    const sensitive = parseStrictBool(data.sensitive, catFile, lineNumber, "sensitive");
    const identityHiding = parseStrictBool(data.identity_hiding, catFile, lineNumber, "identity_hiding");
    const autoResolutionAllowed = parseStrictBool(
      data.auto_resolution_allowed,
      catFile,
      lineNumber,
      "auto_resolution_allowed",
    );
    if ((sensitive || identityHiding) && autoResolutionAllowed) {
      throw new PolicyValidationError(
        catFile,
        lineNumber,
        "auto_resolution_allowed",
        `Protected category "${categoryId}" (sensitive=${sensitive}, identity_hiding=${identityHiding}) cannot allow auto-resolution`,
      );
    }

    const defaultPriority = requireNonEmpty(data.default_priority, catFile, lineNumber, "default_priority").toUpperCase();
    if (!ALLOWED_PRIORITIES.has(defaultPriority)) {
      throw new PolicyValidationError(catFile, lineNumber, "default_priority", `Invalid default_priority "${data.default_priority}"`);
    }

    const requiredFields: string[] = [];
    if (hasRequiredFieldsCol && data.required_fields !== "") {
      const tokens = data.required_fields.split("|").map((t) => t.trim());
      const seenFields = new Set<string>();
      for (const token of tokens) {
        if (!token) {
          throw new PolicyValidationError(catFile, lineNumber, "required_fields", `Empty token in required_fields`);
        }
        if (seenFields.has(token)) {
          throw new PolicyValidationError(catFile, lineNumber, "required_fields", `Duplicate field "${token}"`);
        }
        if (!fieldMap.has(token)) {
          throw new PolicyValidationError(
            catFile,
            lineNumber,
            "required_fields",
            `Unknown required field "${token}" (not declared in ${fieldsFile})`,
          );
        }
        seenFields.add(token);
        requiredFields.push(token);
      }
    }

    let evidenceMode: string | null = null;
    if (hasEvidenceMode) {
      evidenceMode = requireNonEmpty(data.evidence_mode, catFile, lineNumber, "evidence_mode");
      if (!ALLOWED_EVIDENCE_MODES.has(evidenceMode)) {
        throw new PolicyValidationError(
          catFile,
          lineNumber,
          "evidence_mode",
          `Invalid evidence_mode "${evidenceMode}" (expected before_after or officer_note)`,
        );
      }
    }

    let escalationHours: string | null = null;
    let supervisorEscalationHours = DEFAULT_SUPERVISOR_HOURS;
    let seniorEscalationHours = DEFAULT_SENIOR_HOURS;
    if (hasEscalationHours) {
      const parsed = parseEscalationHours(data.escalation_hours, catFile, lineNumber, "escalation_hours");
      escalationHours = parsed.raw;
      supervisorEscalationHours = parsed.supervisor;
      seniorEscalationHours = parsed.senior;
    }

    catIds.add(categoryId);
    categories.push({
      categoryId,
      category: requireNonEmpty(data.category, catFile, lineNumber, "category"),
      subcategory: requireNonEmpty(data.subcategory, catFile, lineNumber, "subcategory"),
      responsibleDepartmentId,
      responsibleDepartment,
      defaultAssignee: requireNonEmpty(data.default_assignee, catFile, lineNumber, "default_assignee"),
      slaDays,
      sensitive,
      identityHiding,
      defaultPriority,
      autoResolutionAllowed,
      policyNote: data.policy_note ?? "",
      requiredFields,
      evidenceMode,
      escalationHours,
      supervisorEscalationHours,
      seniorEscalationHours,
    });
  }

  // 4. Local rules
  const localRules: ValidatedSnapshot["localRules"] = [];
  const seenRuleKeys = new Set<string>();
  if (localRulesBuf) {
    const lrParsed = parseCsvWithHeaders(localRulesBuf, localRulesFile);
    assertRequiredColumns(
      lrParsed.headers,
      ["category_id", "taluka", "department_id", "sla_days", "require_review"],
      localRulesFile,
    );
    for (const { lineNumber, data } of lrParsed.rows) {
      const categoryId = requireNonEmpty(data.category_id, localRulesFile, lineNumber, "category_id");
      const taluka = requireNonEmpty(data.taluka, localRulesFile, lineNumber, "taluka");
      const key = `${categoryId}\0${taluka}`;
      if (seenRuleKeys.has(key)) {
        throw new PolicyValidationError(localRulesFile, lineNumber, "category_id|taluka", `Duplicate local rule for (${categoryId}, ${taluka})`);
      }
      if (!catIds.has(categoryId)) {
        throw new PolicyValidationError(localRulesFile, lineNumber, "category_id", `Unknown category_id "${categoryId}"`);
      }
      const departmentId = requireNonEmpty(data.department_id, localRulesFile, lineNumber, "department_id");
      if (!deptMap.has(departmentId)) {
        throw new PolicyValidationError(localRulesFile, lineNumber, "department_id", `Unknown department_id "${departmentId}"`);
      }
      const slaDays = parsePositiveInt(data.sla_days, localRulesFile, lineNumber, "sla_days");
      const requireReview = parseStrictBool(data.require_review, localRulesFile, lineNumber, "require_review");
      seenRuleKeys.add(key);
      localRules.push({ categoryId, taluka, departmentId, slaDays, requireReview });
    }
  }

  return {
    version,
    checksumSha256,
    hasLocalRules: Boolean(localRulesBuf),
    hasFields: Boolean(fieldsBuf),
    hasEvidenceMode,
    hasEscalationHours,
    departments,
    fields,
    categories,
    localRules,
    skippedFiles,
  };
}

function validateAnswerValue(
  fieldDef: { fieldId: string; type: string; constraint: string },
  answersObj: unknown,
): boolean {
  if (!answersObj || typeof answersObj !== "object" || Array.isArray(answersObj)) return false;
  const rec = answersObj as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(rec, fieldDef.fieldId)) return false;
  const value = rec[fieldDef.fieldId];
  switch (fieldDef.type) {
    case "text":
      return typeof value === "string" && value.trim().length > 0;
    case "boolean":
      return typeof value === "boolean";
    case "integer": {
      if (typeof value !== "number" || !Number.isInteger(value)) return false;
      const m = /^(-?\d+)\.\.(-?\d+)$/.exec(fieldDef.constraint);
      if (!m) return false;
      return value >= Number(m[1]) && value <= Number(m[2]);
    }
    case "enum":
      return typeof value === "string" && new Set(fieldDef.constraint.split("|")).has(value);
    default:
      return false;
  }
}

function addCalendarDaysUtc(dateValue: Date | string, days: number): Date {
  const base = dateValue instanceof Date ? new Date(dateValue.getTime()) : new Date(dateValue);
  base.setUTCDate(base.getUTCDate() + days);
  return base;
}

export interface PolicyCaseSnapshot {
  policyVersion: string;
  departmentId: string;
  departmentName: string;
  assignee: string;
  slaDays: number;
  dueAt: string;
  needsHumanReview: boolean;
  evidenceMode: string | null;
  requiredFields: string[];
  missingOrInvalidFields: string[];
  supervisorEscalationHours: number;
  seniorEscalationHours: number;
}

export interface ReevaluatedCaseDiff {
  complaintId: string;
  ticketCode: string;
  title: string;
  status: string;
  categoryId: string;
  taluka: string;
  originalSubmittedAt: string;
  usedLocalRule: boolean;
  before: PolicyCaseSnapshot;
  after: PolicyCaseSnapshot;
  changedFields: string[];
}

export interface PolicyActivationResult {
  ok: true;
  version: PolicyVersionKey;
  previousActiveVersion: string | null;
  action: "IMPORTED" | "NOOP_IDEMPOTENT";
  activated: boolean;
  counts: {
    departments: number;
    fields: number;
    categories: number;
    localRules: number;
  };
  skippedFiles: string[];
  reevaluatedComplaints: number;
  beforeAfter: ReevaluatedCaseDiff[];
}

export async function activatePolicyVersion(params: {
  version: PolicyVersionKey;
  invalidMasterOverride?: InvalidV3File;
  actor: string;
}): Promise<PolicyActivationResult> {
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    let snapshot: ValidatedSnapshot;
    try {
      snapshot = loadAndValidateSnapshot(params.version, params.invalidMasterOverride);
    } catch (err) {
      if (err instanceof PolicyValidationError) {
        const currentActive = await client.query(
          `SELECT "version" FROM "PolicyVersion" WHERE "isActive" = true LIMIT 1`,
        );
        await client.query(
          `
          INSERT INTO "PolicyActivationLog" (
            "id", "policyVersion", "eventType", "previousActiveVersion", "actor",
            "summary", "errorFile", "errorRow", "errorField", "errorReason"
          ) VALUES ($1,$2,'VALIDATION_FAILED',$3,$4,$5,$6,$7,$8,$9)
          `,
          [
            crypto.randomUUID(),
            params.version,
            currentActive.rows[0]?.version ?? null,
            params.actor,
            `Rejected ${params.version}${params.invalidMasterOverride ? ` (${params.invalidMasterOverride})` : ""} during validation; active policy left unchanged.`,
            err.file,
            err.row,
            err.field,
            err.reason,
          ],
        );
      }
      throw err;
    }

    const summaryCounts = {
      departments: snapshot.departments.length,
      fields: snapshot.fields.length,
      categories: snapshot.categories.length,
      localRules: snapshot.localRules.length,
    };

    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [ADVISORY_LOCK_KEY]);

    const existingVersionRes = await client.query(
      `SELECT "version", "isActive", "checksumSha256" FROM "PolicyVersion" WHERE "version" = $1`,
      [snapshot.version],
    );
    const existingVersion = existingVersionRes.rows[0] ?? null;

    const currentActiveRes = await client.query(
      `SELECT "version" FROM "PolicyVersion" WHERE "isActive" = true LIMIT 1`,
    );
    const previousActiveVersion: string | null = currentActiveRes.rows[0]?.version ?? null;

    let action: "IMPORTED" | "NOOP_IDEMPOTENT" = "IMPORTED";
    if (existingVersion && existingVersion.checksumSha256 === snapshot.checksumSha256) {
      action = "NOOP_IDEMPOTENT";
    } else {
      await client.query(
        `
        INSERT INTO "PolicyVersion" (
          "version", "isActive", "status", "sourceDir", "checksumSha256",
          "departmentCount", "categoryCount", "localRuleCount", "fieldCount",
          "hasLocalRules", "hasFields", "hasEvidenceMode", "hasEscalationHours",
          "loadedAt", "updatedAt"
        ) VALUES ($1, false, 'VALIDATED', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        ON CONFLICT ("version") DO UPDATE SET
          "sourceDir" = EXCLUDED."sourceDir",
          "checksumSha256" = EXCLUDED."checksumSha256",
          "departmentCount" = EXCLUDED."departmentCount",
          "categoryCount" = EXCLUDED."categoryCount",
          "localRuleCount" = EXCLUDED."localRuleCount",
          "fieldCount" = EXCLUDED."fieldCount",
          "hasLocalRules" = EXCLUDED."hasLocalRules",
          "hasFields" = EXCLUDED."hasFields",
          "hasEvidenceMode" = EXCLUDED."hasEvidenceMode",
          "hasEscalationHours" = EXCLUDED."hasEscalationHours",
          "updatedAt" = NOW()
        `,
        [
          snapshot.version,
          `data/${snapshot.version}`,
          snapshot.checksumSha256,
          snapshot.departments.length,
          snapshot.categories.length,
          snapshot.localRules.length,
          snapshot.fields.length,
          snapshot.hasLocalRules,
          snapshot.hasFields,
          snapshot.hasEvidenceMode,
          snapshot.hasEscalationHours,
        ],
      );

      await client.query(`DELETE FROM "PolicyLocalRule" WHERE "policyVersion" = $1`, [snapshot.version]);
      await client.query(`DELETE FROM "PolicyCategory" WHERE "policyVersion" = $1`, [snapshot.version]);
      await client.query(`DELETE FROM "PolicyField" WHERE "policyVersion" = $1`, [snapshot.version]);
      await client.query(`DELETE FROM "PolicyDepartment" WHERE "policyVersion" = $1`, [snapshot.version]);

      for (const d of snapshot.departments) {
        await client.query(
          `
          INSERT INTO "PolicyDepartment" (
            "policyVersion", "departmentId", "departmentName", "serviceScope",
            "jurisdictionType", "jurisdictionMapping", "contactEmailDemo",
            "contactChannel", "mockWebhookId", "isRealContact", "notes"
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
          `,
          [
            snapshot.version,
            d.departmentId,
            d.departmentName,
            d.serviceScope,
            d.jurisdictionType,
            d.jurisdictionMapping,
            d.contactEmailDemo,
            d.contactChannel,
            d.mockWebhookId,
            d.isRealContact,
            d.notes,
          ],
        );
      }

      for (const f of snapshot.fields) {
        await client.query(
          `INSERT INTO "PolicyField" ("policyVersion", "fieldId", "prompt", "type", "constraint") VALUES ($1,$2,$3,$4,$5)`,
          [snapshot.version, f.fieldId, f.prompt, f.type, f.constraint],
        );
      }

      for (const c of snapshot.categories) {
        await client.query(
          `
          INSERT INTO "PolicyCategory" (
            "policyVersion", "categoryId", "category", "subcategory",
            "responsibleDepartmentId", "responsibleDepartment", "defaultAssignee",
            "slaDays", "sensitive", "identityHiding", "defaultPriority",
            "autoResolutionAllowed", "policyNote", "requiredFields",
            "evidenceMode", "escalationHours", "supervisorEscalationHours",
            "seniorEscalationHours"
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::text[],$15,$16,$17,$18)
          `,
          [
            snapshot.version,
            c.categoryId,
            c.category,
            c.subcategory,
            c.responsibleDepartmentId,
            c.responsibleDepartment,
            c.defaultAssignee,
            c.slaDays,
            c.sensitive,
            c.identityHiding,
            c.defaultPriority,
            c.autoResolutionAllowed,
            c.policyNote,
            c.requiredFields,
            c.evidenceMode,
            c.escalationHours,
            c.supervisorEscalationHours,
            c.seniorEscalationHours,
          ],
        );
      }

      for (const r of snapshot.localRules) {
        await client.query(
          `INSERT INTO "PolicyLocalRule" ("policyVersion", "categoryId", "taluka", "departmentId", "slaDays", "requireReview") VALUES ($1,$2,$3,$4,$5,$6)`,
          [snapshot.version, r.categoryId, r.taluka, r.departmentId, r.slaDays, r.requireReview],
        );
      }

      await client.query(
        `
        INSERT INTO "PolicyActivationLog" (
          "id", "policyVersion", "eventType", "previousActiveVersion", "actor",
          "summary", "countsJson", "checksumSha256"
        ) VALUES ($1,$2,'IMPORTED',$3,$4,$5,$6::jsonb,$7)
        `,
        [
          crypto.randomUUID(),
          snapshot.version,
          previousActiveVersion,
          params.actor,
          `Imported validated snapshot ${snapshot.version} (${snapshot.departments.length} depts, ${snapshot.categories.length} cats, ${snapshot.localRules.length} rules, ${snapshot.fields.length} fields).`,
          JSON.stringify(summaryCounts),
          snapshot.checksumSha256,
        ],
      );
    }

    const beforeAfter: ReevaluatedCaseDiff[] = [];
    let activated = false;

    if (previousActiveVersion !== snapshot.version) {
      if (previousActiveVersion) {
        await client.query(
          `UPDATE "PolicyVersion" SET "isActive" = false, "status" = 'SUPERSEDED', "updatedAt" = NOW() WHERE "version" = $1`,
          [previousActiveVersion],
        );
        await client.query(
          `INSERT INTO "PolicyActivationLog" ("id","policyVersion","eventType","previousActiveVersion","actor","summary") VALUES ($1,$2,'SUPERSEDED',$3,$4,$5)`,
          [
            crypto.randomUUID(),
            previousActiveVersion,
            previousActiveVersion,
            params.actor,
            `Superseded by ${snapshot.version}.`,
          ],
        );
      }

      await client.query(
        `UPDATE "PolicyVersion" SET "isActive" = true, "status" = 'ACTIVE', "activatedAt" = NOW(), "updatedAt" = NOW() WHERE "version" = $1`,
        [snapshot.version],
      );

      // Re-evaluate OPEN complaints only; original submission date, ID, ticket, owner & history remain preserved.
      const openRows = await client.query(`
        SELECT
          ps."complaintId",
          c."ticketCode",
          c."title",
          c."status",
          ps."categoryId",
          ps."taluka",
          ps."policyVersion",
          ps."departmentId",
          ps."departmentName",
          ps."assignee",
          ps."slaDays",
          ps."dueAt",
          ps."needsHumanReview",
          ps."evidenceMode",
          ps."requiredFields",
          ps."missingOrInvalidFields",
          ps."supervisorEscalationHours",
          ps."seniorEscalationHours",
          ps."escalationLevel",
          ps."answersJson",
          ps."originalSubmittedAt"
        FROM "ComplaintPolicyState" ps
        JOIN "Complaint" c ON c."id" = ps."complaintId"
        WHERE c."status" NOT IN ('Resolved', 'Rejected', 'Withdrawn')
        ORDER BY ps."complaintId" ASC
      `);

      const catMap = new Map(snapshot.categories.map((c) => [c.categoryId, c]));
      const deptMap = new Map(snapshot.departments.map((d) => [d.departmentId, d]));
      const fieldMap = new Map(snapshot.fields.map((f) => [f.fieldId, f]));
      const ruleMap = new Map(snapshot.localRules.map((r) => [`${r.categoryId}\0${r.taluka}`, r]));

      for (const row of openRows.rows) {
        const cat = catMap.get(row.categoryId);
        if (!cat) continue;

        const rule = ruleMap.get(`${row.categoryId}\0${row.taluka}`);
        const effectiveDeptId = rule ? rule.departmentId : cat.responsibleDepartmentId;
        const effectiveDept = deptMap.get(effectiveDeptId);
        const effectiveDeptName = effectiveDept ? effectiveDept.departmentName : cat.responsibleDepartment;
        const effectiveAssignee = rule
          ? `${effectiveDeptName} - Duty Officer (Demo)`
          : cat.defaultAssignee;
        const effectiveSlaDays = rule ? rule.slaDays : cat.slaDays;
        const needsHumanReview =
          cat.sensitive ||
          cat.identityHiding ||
          !cat.autoResolutionAllowed ||
          Boolean(rule && rule.requireReview);

        const newDueAt = addCalendarDaysUtc(row.originalSubmittedAt, effectiveSlaDays);
        const missingOrInvalidFields: string[] = [];
        for (const reqFieldId of cat.requiredFields) {
          const fdef = fieldMap.get(reqFieldId);
          if (!fdef || !validateAnswerValue(fdef, row.answersJson)) {
            missingOrInvalidFields.push(reqFieldId);
          }
        }

        const before: PolicyCaseSnapshot = {
          policyVersion: row.policyVersion,
          departmentId: row.departmentId,
          departmentName: row.departmentName,
          assignee: row.assignee,
          slaDays: Number(row.slaDays),
          dueAt: new Date(row.dueAt).toISOString(),
          needsHumanReview: Boolean(row.needsHumanReview),
          evidenceMode: row.evidenceMode ?? null,
          requiredFields: Array.isArray(row.requiredFields) ? row.requiredFields : [],
          missingOrInvalidFields: Array.isArray(row.missingOrInvalidFields) ? row.missingOrInvalidFields : [],
          supervisorEscalationHours: Number(row.supervisorEscalationHours),
          seniorEscalationHours: Number(row.seniorEscalationHours),
        };

        const after: PolicyCaseSnapshot = {
          policyVersion: snapshot.version,
          departmentId: effectiveDeptId,
          departmentName: effectiveDeptName,
          assignee: effectiveAssignee,
          slaDays: effectiveSlaDays,
          dueAt: newDueAt.toISOString(),
          needsHumanReview,
          evidenceMode: cat.evidenceMode,
          requiredFields: cat.requiredFields,
          missingOrInvalidFields,
          supervisorEscalationHours: cat.supervisorEscalationHours,
          seniorEscalationHours: cat.seniorEscalationHours,
        };

        const changedFields: string[] = [];
        if (before.departmentId !== after.departmentId) changedFields.push("department");
        if (before.slaDays !== after.slaDays) changedFields.push("slaDays");
        if (before.dueAt !== after.dueAt) changedFields.push("dueAt");
        if (before.needsHumanReview !== after.needsHumanReview) changedFields.push("needsHumanReview");
        if (before.evidenceMode !== after.evidenceMode) changedFields.push("evidenceMode");
        if (JSON.stringify(before.requiredFields) !== JSON.stringify(after.requiredFields)) {
          changedFields.push("requiredFields");
        }
        if (
          before.supervisorEscalationHours !== after.supervisorEscalationHours ||
          before.seniorEscalationHours !== after.seniorEscalationHours
        ) {
          changedFields.push("escalationHours");
        }

        await client.query(
          `
          UPDATE "ComplaintPolicyState"
          SET
            "policyVersion" = $1,
            "departmentId" = $2,
            "departmentName" = $3,
            "assignee" = $4,
            "slaDays" = $5,
            "dueAt" = $6,
            "needsHumanReview" = $7,
            "sensitive" = $8,
            "identityHiding" = $9,
            "autoResolutionAllowed" = $10,
            "supervisorEscalationHours" = $11,
            "seniorEscalationHours" = $12,
            "evidenceMode" = $13,
            "requiredFields" = $14::text[],
            "missingOrInvalidFields" = $15::text[],
            "lastEvaluatedAt" = NOW(),
            "updatedAt" = NOW()
          WHERE "complaintId" = $16
          `,
          [
            snapshot.version,
            effectiveDeptId,
            effectiveDeptName,
            effectiveAssignee,
            effectiveSlaDays,
            newDueAt,
            needsHumanReview,
            cat.sensitive,
            cat.identityHiding,
            cat.autoResolutionAllowed,
            cat.supervisorEscalationHours,
            cat.seniorEscalationHours,
            cat.evidenceMode,
            cat.requiredFields,
            missingOrInvalidFields,
            row.complaintId,
          ],
        );

        const reason = rule
          ? `Re-evaluated under ${snapshot.version} using local rule (${row.categoryId}, ${row.taluka})`
          : `Re-evaluated under ${snapshot.version} using category master default (${row.categoryId})`;

        await client.query(
          `
          INSERT INTO "ComplaintPolicyDecision" (
            "id", "complaintId", "policyVersion", "previousPolicyVersion",
            "triggerEvent", "departmentId", "departmentName", "assignee",
            "slaDays", "dueAt", "previousDueAt", "needsHumanReview",
            "sensitive", "identityHiding", "autoResolutionAllowed",
            "escalationLevel", "previousEscalationLevel",
            "supervisorEscalationHours", "seniorEscalationHours",
            "evidenceMode", "requiredFields", "missingOrInvalidFields", "reason"
          ) VALUES (
            $1, $2, $3, $4,
            'POLICY_ACTIVATION', $5, $6, $7,
            $8, $9, $10, $11,
            $12, $13, $14,
            $15, $15,
            $16, $17,
            $18, $19::text[], $20::text[], $21
          )
          `,
          [
            crypto.randomUUID(),
            row.complaintId,
            snapshot.version,
            row.policyVersion,
            effectiveDeptId,
            effectiveDeptName,
            effectiveAssignee,
            effectiveSlaDays,
            newDueAt,
            row.dueAt,
            needsHumanReview,
            cat.sensitive,
            cat.identityHiding,
            cat.autoResolutionAllowed,
            row.escalationLevel,
            cat.supervisorEscalationHours,
            cat.seniorEscalationHours,
            cat.evidenceMode,
            cat.requiredFields,
            missingOrInvalidFields,
            reason,
          ],
        );

        beforeAfter.push({
          complaintId: row.complaintId,
          ticketCode: row.ticketCode,
          title: row.title,
          status: row.status,
          categoryId: row.categoryId,
          taluka: row.taluka,
          originalSubmittedAt: new Date(row.originalSubmittedAt).toISOString(),
          usedLocalRule: Boolean(rule),
          before,
          after,
          changedFields,
        });
      }

      await client.query(
        `
        INSERT INTO "PolicyActivationLog" (
          "id", "policyVersion", "eventType", "previousActiveVersion", "actor",
          "summary", "countsJson", "checksumSha256"
        ) VALUES ($1,$2,'ACTIVATED',$3,$4,$5,$6::jsonb,$7)
        `,
        [
          crypto.randomUUID(),
          snapshot.version,
          previousActiveVersion,
          params.actor,
          `Activated ${snapshot.version} atomically; re-evaluated ${beforeAfter.length} open complaint(s).`,
          JSON.stringify({ ...summaryCounts, reevaluatedComplaints: beforeAfter.length }),
          snapshot.checksumSha256,
        ],
      );
      activated = true;
    }

    await client.query("COMMIT");

    return {
      ok: true,
      version: snapshot.version,
      previousActiveVersion,
      action,
      activated,
      counts: summaryCounts,
      skippedFiles: snapshot.skippedFiles,
      reevaluatedComplaints: beforeAfter.length,
      beforeAfter,
    };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore if no active tx
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function listPolicyOverview() {
  const pool = getPgPool();
  const versionsRes = await pool.query(`
    SELECT
      "version", "isActive", "status", "sourceDir",
      "departmentCount", "categoryCount", "localRuleCount", "fieldCount",
      "hasLocalRules", "hasFields", "hasEvidenceMode", "hasEscalationHours",
      "activatedAt", "loadedAt", "updatedAt"
    FROM "PolicyVersion"
    ORDER BY "version" ASC
  `);
  const logsRes = await pool.query(`
    SELECT
      "id", "policyVersion", "eventType", "previousActiveVersion", "actor",
      "summary", "errorFile", "errorRow", "errorField", "errorReason",
      "countsJson", "createdAt"
    FROM "PolicyActivationLog"
    ORDER BY "createdAt" DESC
    LIMIT 30
  `);
  const dataRoot = getDataRoot();
  const availableVersions = ALLOWED_POLICY_VERSIONS.filter((v) =>
    fs.existsSync(path.join(dataRoot, v, "grievance_category_master.csv")),
  );
  const availableInvalidFixtures = ALLOWED_INVALID_V3_FILES.filter((f) =>
    fs.existsSync(path.join(dataRoot, "invalid_V3", f)),
  );
  const activeVersion = versionsRes.rows.find((r) => r.isActive)?.version ?? null;

  return {
    activeVersion,
    availableVersions,
    availableInvalidFixtures,
    versions: versionsRes.rows.map((r) => ({
      ...r,
      activatedAt: r.activatedAt ? new Date(r.activatedAt).toISOString() : null,
      loadedAt: new Date(r.loadedAt).toISOString(),
      updatedAt: new Date(r.updatedAt).toISOString(),
    })),
    logs: logsRes.rows.map((r) => ({
      ...r,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
  };
}
