/**
 * Strips direct personal identifiers and exact GPS coordinates from free text
 * BEFORE sending citizen messages to external LLM, TTS, email, or telemetry services.
 * Normalizes Devanagari digits (०-९) first so Hindi and Marathi numbers are redacted reliably.
 * Never mutates the citizen's local draft fields.
 */

const DEVANAGARI_DIGIT_RE = /[\u0966-\u096F]/g;

export function normalizeIndicDigits(input: string): string {
  return input.replace(DEVANAGARI_DIGIT_RE, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x0966 + 0x30),
  );
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

// Indian PAN format: 5 letters + 4 digits + 1 letter (e.g., ABCDE1234F).
const PAN_RE = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi;

// Matches Indian/international mobile/landline numbers (10-13 digits with optional separators).
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,11}\d(?!\d)/g;

// Matches 12-digit Aadhaar-like identifiers with optional spaces/hyphens.
const AADHAAR_RE = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;

// Matches decimal coordinate pairs like "19.0760, 72.8777" or "19.07609 72.87771".
const COORDS_PAIR_RE =
  /[-+]?(?:[1-8]?\d(?:\.\d{3,})|90(?:\.0{3,}))\s*[,;\s]\s*[-+]?(?:180(?:\.0{3,})|(?:1[0-7]\d|\d{1,2})(?:\.\d{3,}))/g;

// Matches labeled single coordinate values ("lat: 19.076", "lng 72.877", "अक्षांश: 19.152").
const LABELED_COORD_RE =
  /(?:\b(?:lat(?:itude)?|lng|lon(?:gitude)?)|अक्षांश|रेखांश)\s*[:=]?\s*[-+]?\d{1,3}\.\d{3,}/gi;

// Self-introduction name patterns across English, Hindi (Devanagari + Roman), and Marathi (Devanagari + Roman).
const EN_NAME_INTRO_RE =
  /\b(my\s+name\s+is|i\s+am\s+called|this\s+is\s+(?:mr|mrs|ms|dr|shri|smt)\.?\s*)\s*([A-Za-z][A-Za-z.'-]{1,24}(?:\s+(?!and\b|from\b|living\b|residing\b|calling\b|reporting\b|writing\b|at\b|in\b|near\b|on\b|who\b)[A-Za-z][A-Za-z.'-]{1,24}){0,2})/gi;

const ROMAN_INDIC_NAME_INTRO_RE =
  /\b(mera\s+naam|majhe\s+naav|majhe\s+nav|majha\s+naav|majha\s+nav|maze\s+naav|maze\s+nav)\s+([A-Za-z][A-Za-z.'-]{1,24}(?:\s+(?!hai\b|hota\b|aahe\b|ahe\b|asun\b|aur\b|ani\b|rahnar\b|rahta\b|rahti\b)[A-Za-z][A-Za-z.'-]{1,24}){0,2})/gi;

const HI_NAME_INTRO_RE =
  /(मेरा\s+नाम|मैं\s+(?:श्री|श्रीमती|कुमारी)\.?\s*)\s*([^\s,।.!?;:\n]+(?:\s+(?!है(?:\s|$|[,।.!?])|हूँ|हूं|बोल|निवासी|रहने|और(?:\s|$)|यहाँ|वार्ड)[^\s,।.!?;:\n]+){0,2})/gu;

const MR_NAME_INTRO_RE =
  /(माझे\s+नाव|माझं\s+नाव|माझा\s+नाव|मी\s+(?:श्री|सौ|श्रीमती)\.?\s*)\s*([^\s,।.!?;:\n]+(?:\s+(?!आहे(?:\s|$|[,।.!?])|असून|राहणार|येथील|बोलत|बोलतोय|बोलतेय|आणि(?:\s|$)|प्रभाग)[^\s,।.!?;:\n]+){0,2})/gu;

export function redactPiiForLlm(input: string): string {
  if (!input) return input;
  return normalizeIndicDigits(input)
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(PAN_RE, "[redacted-pan]")
    .replace(COORDS_PAIR_RE, "[redacted-coords]")
    .replace(LABELED_COORD_RE, "[redacted-coord]")
    .replace(AADHAAR_RE, "[redacted-id]")
    .replace(PHONE_RE, "[redacted-phone]")
    .replace(EN_NAME_INTRO_RE, "$1 [redacted-name]")
    .replace(ROMAN_INDIC_NAME_INTRO_RE, "$1 [redacted-name]")
    .replace(HI_NAME_INTRO_RE, "$1 [redacted-name]")
    .replace(MR_NAME_INTRO_RE, "$1 [redacted-name]");
}
