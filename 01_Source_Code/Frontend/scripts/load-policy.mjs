import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const ALLOWED_PRIORITIES = new Set(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
const ALLOWED_FIELD_TYPES = new Set(["text", "integer", "boolean", "enum"]);
const ALLOWED_EVIDENCE_MODES = new Set(["before_after", "officer_note"]);
const DEFAULT_SUPERVISOR_HOURS = 24;
const DEFAULT_SENIOR_HOURS = 12;
const ADVISORY_LOCK_KEY = 9966441122n; // Fixed lock key for policy activation transactions

class PolicyValidationError extends Error {
  constructor(file, row, field, reason) {
    super(`${file}${row ? ` (row ${row})` : ""}${field ? ` [${field}]` : ""}: ${reason}`);
    this.name = "PolicyValidationError";
    this.file = file;
    this.row = row ?? null;
    this.field = field ?? null;
    this.reason = reason;
  }
}

function parseArgs(argv) {
  const args = {
    dir: null,
    version: null,
    activate: false,
    skipHistory: false,
    actor: "CLI_LOADER",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--dir" && argv[i + 1]) {
      args.dir = argv[++i];
    } else if (token === "--version" && argv[i + 1]) {
      args.version = argv[++i];
    } else if (token === "--actor" && argv[i + 1]) {
      args.actor = argv[++i];
    } else if (token === "--activate") {
      args.activate = true;
    } else if (token === "--skip-history") {
      args.skipHistory = true;
    } else {
      throw new Error(`Unknown or incomplete argument: ${token}`);
    }
  }

  if (!args.dir) {
    throw new Error(
      "Usage: node scripts/load-policy.mjs --dir data/V1 [--version V1] [--activate] [--skip-history]",
    );
  }

  const resolvedDir = path.resolve(args.dir);
  if (path.basename(resolvedDir).toLowerCase() === "policy_cases.csv") {
    throw new Error("Refusing to import policy_cases.csv as policy or history.");
  }
  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    throw new Error(`Policy directory not found: ${args.dir}`);
  }

  const rawVersion = args.version ?? path.basename(resolvedDir);
  const normalizedVersion = normalizeVersionKey(rawVersion);
  return { ...args, resolvedDir, version: normalizedVersion };
}

function normalizeVersionKey(input) {
  const normalized = String(input).trim().toUpperCase();
  if (!/^V[1-9]\d*$/.test(normalized)) {
    throw new Error(
      `Invalid policy version key "${input}". Expected V1, V2, V3, V4, etc. (use --version when validating a test copy).`,
    );
  }
  return normalized;
}

/**
 * Strict RFC-4180 CSV parser that strips UTF-8 BOM and maps rows by header name.
 * Preserves 1-based CSV file line numbers (header is line 1, first data row is line 2).
 */
function parseCsvWithHeaders(rawBuffer, fileName) {
  let text = rawBuffer.toString("utf8");
  if (text.startsWith("\uFEFF")) {
    text = text.slice(1);
  }

  const records = [];
  let row = [];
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
          if (text[i + 1] === "\n") {
            i += 1;
          }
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
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      field = "";
      const isBlank = row.length === 1 && row[0].trim() === "";
      if (!isBlank) {
        records.push({ lineNumber: recordStartLine, cells: row });
      }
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
    const isBlank = row.length === 1 && row[0].trim() === "";
    if (!isBlank) {
      records.push({ lineNumber: recordStartLine, cells: row });
    }
  }

  if (records.length === 0) {
    throw new PolicyValidationError(fileName, 1, null, "CSV file is empty");
  }

  const headers = records[0].cells.map((h) => h.trim());
  const headerSet = new Set();
  for (const h of headers) {
    if (!h) {
      throw new PolicyValidationError(fileName, 1, null, "Empty column header found");
    }
    if (headerSet.has(h)) {
      throw new PolicyValidationError(fileName, 1, h, `Duplicate column header "${h}"`);
    }
    headerSet.add(h);
  }

  const rows = [];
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
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = rec.cells[c].trim();
    }
    rows.push({ lineNumber: rec.lineNumber, data: obj });
  }

  return { headers, rows };
}

function assertRequiredColumns(headers, required, fileName) {
  const present = new Set(headers);
  for (const col of required) {
    if (!present.has(col)) {
      throw new PolicyValidationError(fileName, 1, col, `Missing required column "${col}"`);
    }
  }
}

function requireNonEmpty(value, fileName, row, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new PolicyValidationError(fileName, row, field, "Value must be non-empty");
  }
  return value.trim();
}

function parseStrictBool(value, fileName, row, field) {
  if (value === "True") return true;
  if (value === "False") return false;
  throw new PolicyValidationError(fileName, row, field, `Invalid boolean "${value}" (expected "True" or "False")`);
}

function parsePositiveInt(value, fileName, row, field) {
  if (!/^-?\d+$/.test(value)) {
    throw new PolicyValidationError(fileName, row, field, `Invalid integer "${value}"`);
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new PolicyValidationError(fileName, row, field, `Deadline/value must be a positive integer, got ${value}`);
  }
  return n;
}

function parseIsoDate(value, fileName, row, field, allowEmpty = false) {
  if (value === "" && allowEmpty) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new PolicyValidationError(fileName, row, field, `Invalid ISO date "${value}" (expected YYYY-MM-DD)`);
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new PolicyValidationError(fileName, row, field, `Non-existent calendar date "${value}"`);
  }
  return value;
}

function parseEscalationHours(value, fileName, row, field) {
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

function loadAndValidateSnapshot(resolvedDir, version, skipHistory) {
  const deptFile = "department_directory.csv";
  const catFile = "grievance_category_master.csv";
  const fieldsFile = "fields.csv";
  const localRulesFile = "local_rules.csv";
  const historyFile = "mock_grievance_history.csv";

  const skippedFiles = [];
  if (fs.existsSync(path.join(resolvedDir, "policy_cases.csv"))) {
    skippedFiles.push("policy_cases.csv");
  }

  const deptPath = path.join(resolvedDir, deptFile);
  const catPath = path.join(resolvedDir, catFile);
  if (!fs.existsSync(deptPath)) {
    throw new PolicyValidationError(deptFile, null, null, "Required file missing from policy directory");
  }
  if (!fs.existsSync(catPath)) {
    throw new PolicyValidationError(catFile, null, null, "Required file missing from policy directory");
  }

  const configBuffers = [];
  const deptBuf = fs.readFileSync(deptPath);
  const catBuf = fs.readFileSync(catPath);
  configBuffers.push([deptFile, deptBuf], [catFile, catBuf]);

  const fieldsPath = path.join(resolvedDir, fieldsFile);
  const hasFields = fs.existsSync(fieldsPath);
  const fieldsBuf = hasFields ? fs.readFileSync(fieldsPath) : null;
  if (fieldsBuf) configBuffers.push([fieldsFile, fieldsBuf]);

  const localRulesPath = path.join(resolvedDir, localRulesFile);
  const hasLocalRules = fs.existsSync(localRulesPath);
  const localRulesBuf = hasLocalRules ? fs.readFileSync(localRulesPath) : null;
  if (localRulesBuf) configBuffers.push([localRulesFile, localRulesBuf]);

  // Deterministic checksum over policy configuration files only (never policy_cases.csv)
  const hash = crypto.createHash("sha256");
  hash.update(version);
  hash.update("\0");
  for (const [name, buf] of configBuffers.sort((a, b) => a[0].localeCompare(b[0]))) {
    hash.update(name);
    hash.update("\0");
    hash.update(buf);
    hash.update("\0");
  }
  const checksumSha256 = hash.digest("hex");

  // 1. Validate department_directory.csv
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
  const deptMap = new Map();
  const departments = [];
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
      notes: data.notes,
    };
    deptMap.set(departmentId, rec);
    departments.push(rec);
  }

  // 2. Validate fields.csv (optional in V1, required when present)
  const fieldMap = new Map();
  const fields = [];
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
      const constraint = data.constraint;
      if (type === "integer") {
        const match = /^(-?\d+)\.\.(-?\d+)$/.exec(constraint);
        if (!match) {
          throw new PolicyValidationError(
            fieldsFile,
            lineNumber,
            "constraint",
            `Invalid integer range "${constraint}" (expected a..b)`,
          );
        }
        const lo = Number(match[1]);
        const hi = Number(match[2]);
        if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || lo > hi) {
          throw new PolicyValidationError(fieldsFile, lineNumber, "constraint", `Invalid range bounds "${constraint}"`);
        }
      } else if (type === "enum") {
        const options = constraint.split("|").map((x) => x.trim());
        if (options.length === 0 || options.some((x) => x === "") || new Set(options).size !== options.length) {
          throw new PolicyValidationError(
            fieldsFile,
            lineNumber,
            "constraint",
            `Invalid enum options "${constraint}" (expected unique non-empty values separated by |)`,
          );
        }
      }
      const rec = { fieldId, prompt, type, constraint };
      fieldMap.set(fieldId, rec);
      fields.push(rec);
    }
  }

  // 3. Validate grievance_category_master.csv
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

  const catIds = new Set();
  const categories = [];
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
      throw new PolicyValidationError(
        catFile,
        lineNumber,
        "default_priority",
        `Invalid default_priority "${data.default_priority}"`,
      );
    }

    let requiredFields = [];
    if (hasRequiredFieldsCol && data.required_fields !== "") {
      const tokens = data.required_fields.split("|").map((t) => t.trim());
      const seenFields = new Set();
      for (const token of tokens) {
        if (!token) {
          throw new PolicyValidationError(
            catFile,
            lineNumber,
            "required_fields",
            `Empty token in required_fields "${data.required_fields}"`,
          );
        }
        if (seenFields.has(token)) {
          throw new PolicyValidationError(
            catFile,
            lineNumber,
            "required_fields",
            `Duplicate field "${token}" in required_fields`,
          );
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

    let evidenceMode = null;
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

    let escalationHours = null;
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
      policyNote: data.policy_note,
      requiredFields,
      evidenceMode,
      escalationHours,
      supervisorEscalationHours,
      seniorEscalationHours,
    });
  }

  // 4. Validate local_rules.csv (optional in V1)
  const localRules = [];
  const seenRuleKeys = new Set();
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
        throw new PolicyValidationError(
          localRulesFile,
          lineNumber,
          "category_id|taluka",
          `Duplicate local rule for (${categoryId}, ${taluka})`,
        );
      }
      if (!catIds.has(categoryId)) {
        throw new PolicyValidationError(
          localRulesFile,
          lineNumber,
          "category_id",
          `Unknown category_id "${categoryId}"`,
        );
      }
      const departmentId = requireNonEmpty(data.department_id, localRulesFile, lineNumber, "department_id");
      if (!deptMap.has(departmentId)) {
        throw new PolicyValidationError(
          localRulesFile,
          lineNumber,
          "department_id",
          `Unknown department_id "${departmentId}"`,
        );
      }
      const slaDays = parsePositiveInt(data.sla_days, localRulesFile, lineNumber, "sla_days");
      const requireReview = parseStrictBool(data.require_review, localRulesFile, lineNumber, "require_review");
      seenRuleKeys.add(key);
      localRules.push({ categoryId, taluka, departmentId, slaDays, requireReview });
    }
  }

  // 5. Validate mock_grievance_history.csv (ONLY loaded for V1)
  const historyRows = [];
  const historyPath = path.join(resolvedDir, historyFile);
  if (fs.existsSync(historyPath) && !skipHistory) {
    if (version !== "V1") {
      skippedFiles.push(`${historyFile} (ignored on ${version}; V1 history is preserved)`);
    } else {
      const histBuf = fs.readFileSync(historyPath);
      const histParsed = parseCsvWithHeaders(histBuf, historyFile);
      assertRequiredColumns(
        histParsed.headers,
        [
          "grievance_id",
          "complaint_text",
          "category_id",
          "category",
          "subcategory",
          "department_id",
          "broad_location_taluka",
          "broad_location_locality",
          "submission_date",
          "resolution_date",
          "status",
          "resolution_text",
          "citizen_feedback",
          "priority",
          "sla_days",
          "sensitive",
          "identity_hiding",
          "resolution_actor",
          "ai_auto_closed",
          "data_origin",
        ],
        historyFile,
      );
      const seenGrvIds = new Set();
      for (const { lineNumber, data } of histParsed.rows) {
        const grievanceId = requireNonEmpty(data.grievance_id, historyFile, lineNumber, "grievance_id");
        if (seenGrvIds.has(grievanceId)) {
          throw new PolicyValidationError(
            historyFile,
            lineNumber,
            "grievance_id",
            `Duplicate grievance_id "${grievanceId}"`,
          );
        }
        const categoryId = requireNonEmpty(data.category_id, historyFile, lineNumber, "category_id");
        if (!catIds.has(categoryId)) {
          throw new PolicyValidationError(
            historyFile,
            lineNumber,
            "category_id",
            `Unknown category_id "${categoryId}"`,
          );
        }
        const departmentId = requireNonEmpty(data.department_id, historyFile, lineNumber, "department_id");
        if (!deptMap.has(departmentId)) {
          throw new PolicyValidationError(
            historyFile,
            lineNumber,
            "department_id",
            `Unknown department_id "${departmentId}"`,
          );
        }
        const priority = requireNonEmpty(data.priority, historyFile, lineNumber, "priority").toUpperCase();
        if (!ALLOWED_PRIORITIES.has(priority)) {
          throw new PolicyValidationError(historyFile, lineNumber, "priority", `Invalid priority "${data.priority}"`);
        }
        seenGrvIds.add(grievanceId);
        historyRows.push({
          grievanceId,
          complaintText: requireNonEmpty(data.complaint_text, historyFile, lineNumber, "complaint_text"),
          categoryId,
          category: requireNonEmpty(data.category, historyFile, lineNumber, "category"),
          subcategory: requireNonEmpty(data.subcategory, historyFile, lineNumber, "subcategory"),
          departmentId,
          broadLocationTaluka: requireNonEmpty(
            data.broad_location_taluka,
            historyFile,
            lineNumber,
            "broad_location_taluka",
          ),
          broadLocationLocality: requireNonEmpty(
            data.broad_location_locality,
            historyFile,
            lineNumber,
            "broad_location_locality",
          ),
          submissionDate: parseIsoDate(data.submission_date, historyFile, lineNumber, "submission_date", false),
          resolutionDate: parseIsoDate(data.resolution_date, historyFile, lineNumber, "resolution_date", true),
          status: requireNonEmpty(data.status, historyFile, lineNumber, "status"),
          resolutionText: data.resolution_text === "" ? null : data.resolution_text,
          citizenFeedback: requireNonEmpty(data.citizen_feedback, historyFile, lineNumber, "citizen_feedback"),
          priority,
          slaDays: parsePositiveInt(data.sla_days, historyFile, lineNumber, "sla_days"),
          sensitive: parseStrictBool(data.sensitive, historyFile, lineNumber, "sensitive"),
          identityHiding: parseStrictBool(data.identity_hiding, historyFile, lineNumber, "identity_hiding"),
          resolutionActor: requireNonEmpty(data.resolution_actor, historyFile, lineNumber, "resolution_actor"),
          aiAutoClosed: parseStrictBool(data.ai_auto_closed, historyFile, lineNumber, "ai_auto_closed"),
          dataOrigin: requireNonEmpty(data.data_origin, historyFile, lineNumber, "data_origin"),
        });
      }
    }
  }

  return {
    version,
    checksumSha256,
    hasLocalRules,
    hasFields,
    hasEvidenceMode,
    hasEscalationHours,
    departments,
    fields,
    categories,
    localRules,
    historyRows,
    skippedFiles,
  };
}

function validateAnswerValue(fieldDef, answersObj) {
  if (!answersObj || typeof answersObj !== "object" || Array.isArray(answersObj)) {
    return false;
  }
  if (!Object.prototype.hasOwnProperty.call(answersObj, fieldDef.fieldId)) {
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
      const lo = Number(match[1]);
      const hi = Number(match[2]);
      return value >= lo && value <= hi;
    }
    case "enum": {
      if (typeof value !== "string") return false;
      const options = new Set(fieldDef.constraint.split("|"));
      return options.has(value);
    }
    default:
      return false;
  }
}

function addCalendarDaysUtc(dateValue, days) {
  const base = dateValue instanceof Date ? new Date(dateValue.getTime()) : new Date(dateValue);
  base.setUTCDate(base.getUTCDate() + days);
  return base;
}

async function reevaluateOpenComplaintStates(client, snapshot) {
  const existing = await client.query(`
    SELECT
      "complaintId",
      "categoryId",
      "taluka",
      "policyVersion",
      "dueAt",
      "escalationLevel",
      "answersJson",
      "originalSubmittedAt"
    FROM "ComplaintPolicyState"
    ORDER BY "complaintId" ASC
  `);

  if (existing.rows.length === 0) {
    return 0;
  }

  const catMap = new Map(snapshot.categories.map((c) => [c.categoryId, c]));
  const deptMap = new Map(snapshot.departments.map((d) => [d.departmentId, d]));
  const fieldMap = new Map(snapshot.fields.map((f) => [f.fieldId, f]));
  const ruleMap = new Map(snapshot.localRules.map((r) => [`${r.categoryId}\0${r.taluka}`, r]));

  let reevaluated = 0;
  for (const row of existing.rows) {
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
    // Local rule require_review=false must NEVER weaken master category protections
    const needsHumanReview =
      cat.sensitive ||
      cat.identityHiding ||
      !cat.autoResolutionAllowed ||
      Boolean(rule && rule.requireReview);

    const newDueAt = addCalendarDaysUtc(row.originalSubmittedAt, effectiveSlaDays);
    const missingOrInvalidFields = [];
    for (const reqFieldId of cat.requiredFields) {
      const fdef = fieldMap.get(reqFieldId);
      if (!fdef || !validateAnswerValue(fdef, row.answersJson)) {
        missingOrInvalidFields.push(reqFieldId);
      }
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
    reevaluated += 1;
  }

  return reevaluated;
}

async function fetchTableCounts(client) {
  const tables = [
    "PolicyVersion",
    "PolicyDepartment",
    "PolicyField",
    "PolicyCategory",
    "PolicyLocalRule",
    "PolicyActivationLog",
    "GrievanceHistory",
    "Complaint",
    "ComplaintPolicyState",
    "ComplaintPolicyDecision",
  ];
  const counts = {};
  for (const t of tables) {
    const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM "${t}"`);
    counts[t] = res.rows[0].cnt;
  }
  return counts;
}

async function insertLog(client, entry) {
  await client.query(
    `
    INSERT INTO "PolicyActivationLog" (
      "id", "policyVersion", "eventType", "previousActiveVersion", "actor",
      "summary", "errorFile", "errorRow", "errorField", "errorReason",
      "countsJson", "checksumSha256"
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
    `,
    [
      crypto.randomUUID(),
      entry.policyVersion,
      entry.eventType,
      entry.previousActiveVersion ?? null,
      entry.actor,
      entry.summary,
      entry.errorFile ?? null,
      entry.errorRow ?? null,
      entry.errorField ?? null,
      entry.errorReason ?? null,
      entry.countsJson ? JSON.stringify(entry.countsJson) : null,
      entry.checksumSha256 ?? null,
    ],
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Configure .env before running the policy loader.");
  }

  const pool = new pg.Pool({ connectionString, max: 2, connectionTimeoutMillis: 10_000 });
  const client = await pool.connect();

  try {
    let snapshot;
    try {
      snapshot = loadAndValidateSnapshot(opts.resolvedDir, opts.version, opts.skipHistory);
    } catch (err) {
      if (err instanceof PolicyValidationError) {
        await insertLog(client, {
          policyVersion: opts.version,
          eventType: "VALIDATION_FAILED",
          actor: opts.actor,
          summary: `Rejected ${opts.version} during validation; active policy left unchanged.`,
          errorFile: err.file,
          errorRow: err.row,
          errorField: err.field,
          errorReason: err.reason,
        });
      }
      throw err;
    }

    const relativeSourceDir = path.relative(process.cwd(), opts.resolvedDir) || opts.resolvedDir;
    const summaryCounts = {
      departments: snapshot.departments.length,
      fields: snapshot.fields.length,
      categories: snapshot.categories.length,
      localRules: snapshot.localRules.length,
      historyRowsInFile: snapshot.historyRows.length,
    };

    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [ADVISORY_LOCK_KEY.toString()]);

    const existingVersionRes = await client.query(
      `SELECT "version", "isActive", "status", "checksumSha256" FROM "PolicyVersion" WHERE "version" = $1`,
      [snapshot.version],
    );
    const existingVersion = existingVersionRes.rows[0] ?? null;

    const currentActiveRes = await client.query(
      `SELECT "version" FROM "PolicyVersion" WHERE "isActive" = true LIMIT 1`,
    );
    const previousActiveVersion = currentActiveRes.rows[0]?.version ?? null;

    let action = "IMPORTED";
    let historyInserted = 0;
    let reevaluatedComplaints = 0;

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
          relativeSourceDir,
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

      // Clear previous rows for this version only (safe inside the same transaction)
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
          `
          INSERT INTO "PolicyField" ("policyVersion", "fieldId", "prompt", "type", "constraint")
          VALUES ($1,$2,$3,$4,$5)
          `,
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
          `
          INSERT INTO "PolicyLocalRule" (
            "policyVersion", "categoryId", "taluka", "departmentId", "slaDays", "requireReview"
          ) VALUES ($1,$2,$3,$4,$5,$6)
          `,
          [snapshot.version, r.categoryId, r.taluka, r.departmentId, r.slaDays, r.requireReview],
        );
      }
    }

    // Original V1 grievance history: idempotent insert only (never overwrite existing rows or embeddings)
    for (const h of snapshot.historyRows) {
      const ins = await client.query(
        `
        INSERT INTO "GrievanceHistory" (
          "grievanceId", "complaintText", "categoryId", "category", "subcategory",
          "departmentId", "broadLocationTaluka", "broadLocationLocality",
          "submissionDate", "resolutionDate", "status", "resolutionText",
          "citizenFeedback", "priority", "slaDays", "sensitive", "identityHiding",
          "resolutionActor", "aiAutoClosed", "dataOrigin"
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10::date,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
        ON CONFLICT ("grievanceId") DO NOTHING
        `,
        [
          h.grievanceId,
          h.complaintText,
          h.categoryId,
          h.category,
          h.subcategory,
          h.departmentId,
          h.broadLocationTaluka,
          h.broadLocationLocality,
          h.submissionDate,
          h.resolutionDate,
          h.status,
          h.resolutionText,
          h.citizenFeedback,
          h.priority,
          h.slaDays,
          h.sensitive,
          h.identityHiding,
          h.resolutionActor,
          h.aiAutoClosed,
          h.dataOrigin,
        ],
      );
      historyInserted += ins.rowCount ?? 0;
    }

    if (action === "IMPORTED") {
      await insertLog(client, {
        policyVersion: snapshot.version,
        eventType: "IMPORTED",
        previousActiveVersion,
        actor: opts.actor,
        summary: `Imported validated snapshot ${snapshot.version} (${snapshot.departments.length} depts, ${snapshot.categories.length} cats, ${snapshot.localRules.length} rules, ${snapshot.fields.length} fields, ${historyInserted} new history rows).`,
        countsJson: { ...summaryCounts, historyInserted },
        checksumSha256: snapshot.checksumSha256,
      });
    } else if (!opts.activate || previousActiveVersion === snapshot.version) {
      await insertLog(client, {
        policyVersion: snapshot.version,
        eventType: "NOOP_IDEMPOTENT",
        previousActiveVersion,
        actor: opts.actor,
        summary: `Re-run skipped policy writes for ${snapshot.version} (matching checksum); ${historyInserted} new history rows added.`,
        countsJson: { ...summaryCounts, historyInserted },
        checksumSha256: snapshot.checksumSha256,
      });
    }

    let activated = false;
    if (opts.activate && previousActiveVersion !== snapshot.version) {
      if (previousActiveVersion) {
        await client.query(
          `UPDATE "PolicyVersion" SET "isActive" = false, "status" = 'SUPERSEDED', "updatedAt" = NOW() WHERE "version" = $1`,
          [previousActiveVersion],
        );
        await insertLog(client, {
          policyVersion: previousActiveVersion,
          eventType: "SUPERSEDED",
          previousActiveVersion,
          actor: opts.actor,
          summary: `Superseded by ${snapshot.version}.`,
        });
      }

      await client.query(
        `UPDATE "PolicyVersion" SET "isActive" = true, "status" = 'ACTIVE', "activatedAt" = NOW(), "updatedAt" = NOW() WHERE "version" = $1`,
        [snapshot.version],
      );

      reevaluatedComplaints = await reevaluateOpenComplaintStates(client, snapshot);

      await insertLog(client, {
        policyVersion: snapshot.version,
        eventType: "ACTIVATED",
        previousActiveVersion,
        actor: opts.actor,
        summary: `Activated ${snapshot.version} atomically; re-evaluated ${reevaluatedComplaints} open complaint policy state(s).`,
        countsJson: { ...summaryCounts, historyInserted, reevaluatedComplaints },
        checksumSha256: snapshot.checksumSha256,
      });
      activated = true;
    }

    await client.query("COMMIT");

    const tableCounts = await fetchTableCounts(client);
    const versionRows = await client.query(
      `SELECT "version", "isActive", "status", "departmentCount", "categoryCount", "localRuleCount", "fieldCount" FROM "PolicyVersion" ORDER BY "version" ASC`,
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          version: snapshot.version,
          action,
          activated,
          previousActiveVersion,
          historyInserted,
          reevaluatedComplaints,
          skippedFiles: snapshot.skippedFiles,
          tableCounts,
          policyVersions: versionRows.rows,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors if no transaction is active
    }
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(`[load-policy] FAILED: ${err.message}`);
  process.exit(1);
});
