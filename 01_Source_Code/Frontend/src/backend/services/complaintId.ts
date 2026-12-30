import crypto from "node:crypto";

/**
 * Unambiguous uppercase ASCII alphabets excluding O, 0, I, and 1.
 */
const SAFE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const SAFE_DIGITS = "23456789";

const NANDED_TALUKAS = [
  "ardhapur",
  "bhokar",
  "biloli",
  "degloor",
  "dharmabad",
  "hadgaon",
  "himayatnagar",
  "kandhar",
  "kinwat",
  "loha",
  "mahur",
  "mudkhed",
  "mukhed",
  "naigaon",
  "nanded",
  "umri",
] as const;

const STATE_CODE_MAP: ReadonlyArray<[RegExp, string]> = [
  [/\bmaharashtra\b|महाराष्ट्र/i, "MH"],
  [/\bkarnataka\b|कर्नाटक/i, "KA"],
  [/\btelangana\b|तेलंगणा|तेलंगाना/i, "TS"],
  [/\bgujarat\b|गुजरात/i, "GJ"],
  [/\bmadhya\s*pradesh\b|मध्य\s*प्रदेश/i, "MP"],
  [/\brajasthan\b|राजस्थान/i, "RJ"],
  [/\buttar\s*pradesh\b|उत्तर\s*प्रदेश/i, "UP"],
  [/\bdelhi\b|दिल्ली/i, "DL"],
  [/\btamil\s*nadu\b|तमिळनाडू|तमिलनाडु/i, "TN"],
  [/\bandhra\s*pradesh\b|आंध्र\s*प्रदेश/i, "AP"],
  [/\bkerala\b|केरळ|केरल/i, "KL"],
  [/\bwest\s*bengal\b|पश्चिम\s*बंगाल/i, "WB"],
  [/\bbihar\b|बिहार/i, "BR"],
  [/\bgoa\b|गोवा/i, "GA"],
];

const KNOWN_DISTRICT_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/\bnanded\b|नांदेड/i, "Nanded"],
  [/\bpune\b|पुणे/i, "Pune"],
  [/\bmumbai\b|मुंबई/i, "Mumbai"],
  [/\bnagpur\b|नागपूर|नागपुर/i, "Nagpur"],
  [/\bnashik\b|नाशिक/i, "Nashik"],
  [/\baurangabad\b|chhatrapati\s*sambhajinagar|छत्रपती\s*संभाजीनगर|संभाजीनगर/i, "Sambhajinagar"],
  [/\bparbhani\b|परभणी/i, "Parbhani"],
  [/\bhingoli\b|हिंगोली/i, "Hingoli"],
  [/\blatur\b|लातूर|लातुर/i, "Latur"],
  [/\bsolapur\b|सोलापूर|सोलापुर/i, "Solapur"],
  [/\bkolhapur\b|कोल्हापूर|कोल्हापुर/i, "Kolhapur"],
  [/\bamravati\b|अमरावती/i, "Amravati"],
  [/\bakola\b|अकोला/i, "Akola"],
  [/\bbeed\b|बीड/i, "Beed"],
  [/\bjalna\b|जालना/i, "Jalna"],
  [/\bthane\b|ठाणे/i, "Thane"],
  [/\bjalgaon\b|जळगाव|जलगांव/i, "Jalgaon"],
  [/\bsatara\b|सातारा/i, "Satara"],
  [/\bsangli\b|सांगली/i, "Sangli"],
  [/\bwardha\b|वर्धा/i, "Wardha"],
  [/\bchandrapur\b|चंद्रपूर|चंद्रपुर/i, "Chandrapur"],
  [/\byavatmal\b|यवतमाळ|यवतमाल/i, "Yavatmal"],
  [/\bwashim\b|वाशीम|वाशिम/i, "Washim"],
  [/\bbuldhana\b|बुलढाणा|बुलढाना/i, "Buldhana"],
  [/\bdharashiv\b|osmanabad|धाराशिव|उस्मानाबाद/i, "Dharashiv"],
  [/\braigad\b|रायगड|रायगढ़/i, "Raigad"],
  [/\bpalghar\b|पालघर/i, "Palghar"],
  [/\bratnagiri\b|रत्नागिरी/i, "Ratnagiri"],
  [/\bsindhudurg\b|सिंधुदुर्ग/i, "Sindhudurg"],
  [/\bdhule\b|धुळे|धुले/i, "Dhule"],
  [/\bnandurbar\b|नंदुरबार/i, "Nandurbar"],
  [/\bahu?m[ae]dnagar\b|ahilyanagar|अहमदनगर|अहिल्यानगर/i, "Ahilyanagar"],
  [/\bgadchiroli\b|गडचिरोली/i, "Gadchiroli"],
  [/\bgondia\b|गोंदिया/i, "Gondia"],
  [/\bbhandara\b|भंडारा/i, "Bhandara"],
];

const DEVANAGARI_TERM_OVERRIDES: ReadonlyArray<[RegExp, string]> = [
  [/विष्णुपुरी|विष्णुपूर/g, "Vishnupuri"],
  [/नांदेड/g, "Nanded"],
  [/अर्धापूर|अर्धापुर/g, "Ardhapur"],
  [/भोकर/g, "Bhokar"],
  [/बिलोली/g, "Biloli"],
  [/देगलूर|देगलुर/g, "Degloor"],
  [/धर्माबाद/g, "Dharmabad"],
  [/हदगाव|हदगांव/g, "Hadgaon"],
  [/हिमायतनगर/g, "Himayatnagar"],
  [/कंधार/g, "Kandhar"],
  [/किनवट/g, "Kinwat"],
  [/लोहा/g, "Loha"],
  [/माहूर|माहुर/g, "Mahur"],
  [/मुदखेड/g, "Mudkhed"],
  [/मुखेड/g, "Mukhed"],
  [/नायगाव|नायगांव/g, "Naigaon"],
  [/उमरी/g, "Umri"],
  [/शिवाजी/g, "Shivaji"],
  [/गणेश/g, "Ganesh"],
  [/वाजीराबाद|वजीराबाद/g, "Vazirabad"],
  [/सिडको/g, "Cidco"],
  [/तरोडा/g, "Taroda"],
  [/असदवना|असदवन/g, "Asadvan"],
  [/इतवारा/g, "Itwara"],
  [/महात्मा/g, "Mahatma"],
];

const DEVANAGARI_CHAR_MAP: Record<string, string> = {
  "अ": "A", "आ": "A", "इ": "I", "ई": "I", "उ": "U", "ऊ": "U", "ऋ": "R", "ए": "E", "ऐ": "A", "ओ": "O", "औ": "A",
  "ा": "A", "ि": "I", "ी": "I", "ु": "U", "ू": "U", "ृ": "R", "े": "E", "ै": "A", "ो": "O", "ौ": "A",
  "ं": "N", "ँ": "N", "ः": "H", "्": "",
  "क": "K", "ख": "K", "ग": "G", "घ": "G", "ङ": "N",
  "च": "C", "छ": "C", "ज": "J", "झ": "J", "ञ": "N",
  "ट": "T", "ठ": "T", "ड": "D", "ढ": "D", "ण": "N",
  "त": "T", "थ": "T", "द": "D", "ध": "D", "न": "N",
  "प": "P", "फ": "P", "ब": "B", "भ": "B", "म": "M",
  "य": "Y", "र": "R", "ल": "L", "ळ": "L", "व": "V",
  "श": "S", "ष": "S", "स": "S", "ह": "H",
  "क़": "K", "ख़": "K", "ग़": "G", "ज़": "Z", "ड़": "D", "ढ़": "D", "फ़": "F",
};

const GENERIC_AREA_WORDS = new Set([
  "main",
  "road",
  "rd",
  "street",
  "st",
  "lane",
  "ln",
  "marg",
  "near",
  "opp",
  "opposite",
  "behind",
  "front",
  "beside",
  "cross",
  "chowk",
  "circle",
  "plot",
  "house",
  "flat",
  "building",
  "bldg",
  "gate",
  "india",
  "maharashtra",
  "district",
  "dist",
  "taluka",
  "tq",
  "village",
  "ward",
  "sector",
  "zone",
  "area",
  "general",
  "unknown",
  "unspecified",
  "pin",
  "pincode",
]);

/**
 * Converts Hindi/Marathi Devanagari text to clean uppercase ASCII letters.
 */
export function transliterateToAscii(raw: string): string {
  let text = raw.normalize("NFKD");
  for (const [pattern, replacement] of DEVANAGARI_TERM_OVERRIDES) {
    text = text.replace(pattern, replacement);
  }
  let out = "";
  for (const ch of text) {
    if (ch in DEVANAGARI_CHAR_MAP) {
      out += DEVANAGARI_CHAR_MAP[ch];
    } else if (/[\u0041-\u005A\u0061-\u007A]/.test(ch)) {
      out += ch;
    }
  }
  return out;
}

/**
 * Extracts strictly uppercase ASCII letters of length `len`, falling back to `fallback`.
 */
export function normalizeLocationCode(
  raw: string | null | undefined,
  len: number,
  fallback: string,
): string {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw.trim();
  if (/^(unspecified|unknown|general|n\/a|none)$/i.test(cleaned)) {
    return fallback;
  }
  const letters = transliterateToAscii(cleaned).toUpperCase().replace(/[^A-Z]/g, "");
  if (letters.length === 0) return fallback;
  if (letters.length < len) {
    return letters.length >= 2 ? letters : fallback;
  }
  return letters.slice(0, len);
}

function cleanAreaLabel(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/^\s*ward\s*\d+\s*[-–—:,]?\s*/i, "")
    .replace(/^\s*sector\s*\d+\s*[-–—:,]?\s*/i, "")
    .replace(/^\s*(near|opp\.?|opposite|behind|beside)\s+/i, "")
    .trim();
}

/**
 * Scans comma-separated segments and word tokens for the first specific locality name
 * that is not a generic address word, state name, or duplicate of `districtCode`.
 */
function extractDistinctLocalityCode(
  rawText: string | null | undefined,
  districtCode: string,
): string | null {
  if (!rawText || !rawText.trim()) return null;
  const segments = rawText.split(/[,;/|–—-]+/);
  for (const seg of segments) {
    const cleaned = cleanAreaLabel(seg);
    if (!cleaned) continue;
    // Skip state segments entirely
    if (STATE_CODE_MAP.some(([re]) => re.test(cleaned))) continue;

    // Check individual space-separated words first so "Vishnupuri Main Road" -> "VIS"
    // and "Main Road Vishnupuri" -> skips "Main" & "Road" -> "VIS".
    const words = cleaned.split(/\s+/).filter(Boolean);
    for (const word of words) {
      const ascii = transliterateToAscii(word).replace(/[^A-Za-z]/g, "");
      if (ascii.length < 2) continue;
      if (GENERIC_AREA_WORDS.has(ascii.toLowerCase())) continue;
      const code = ascii.slice(0, 3).toUpperCase();
      if (code.length < 3) continue;
      if (code === districtCode) continue;
      return code;
    }
  }
  return null;
}

export interface ComplaintIdLocationInput {
  state?: string | null;
  district?: string | null;
  taluka?: string | null;
  ward?: string | null;
  location?: string | null;
  landmark?: string | null;
  year?: number;
}

function resolveStateCode(input: ComplaintIdLocationInput): string {
  if (input.state?.trim()) {
    const rawState = input.state.trim();
    for (const [re, code] of STATE_CODE_MAP) {
      if (re.test(rawState)) return code;
    }
    return normalizeLocationCode(rawState, 2, "MH");
  }
  const combined = [input.location, input.ward, input.taluka].filter(Boolean).join(" ");
  for (const [re, code] of STATE_CODE_MAP) {
    if (re.test(combined)) return code;
  }
  return "MH";
}

function resolveDistrictCode(input: ComplaintIdLocationInput): string {
  if (input.district?.trim()) {
    return normalizeLocationCode(input.district, 3, "GEN");
  }
  const combined = [input.location, input.ward, input.taluka].filter(Boolean).join(" ");
  for (const [re, name] of KNOWN_DISTRICT_PATTERNS) {
    if (re.test(combined)) {
      return normalizeLocationCode(name, 3, "GEN");
    }
  }
  const talukaLower = (input.taluka ?? "").trim().toLowerCase();
  if (NANDED_TALUKAS.includes(talukaLower as (typeof NANDED_TALUKAS)[number])) {
    return "NAN";
  }
  const lowerCombined = combined.toLowerCase();
  if (NANDED_TALUKAS.some((t) => new RegExp(`\\b${t}\\b`).test(lowerCombined))) {
    return "NAN";
  }
  return "GEN";
}

function resolveAreaCode(input: ComplaintIdLocationInput, districtCode: string): string {
  const cleanedTaluka =
    input.taluka && !/^(unspecified|unknown|general)$/i.test(input.taluka.trim())
      ? input.taluka.trim()
      : "";

  // 1. Prefer a specific ward/area when distinct from the district (e.g., Vishnupuri -> VIS).
  const wardCode = extractDistinctLocalityCode(input.ward, districtCode);
  if (wardCode) return wardCode;

  // 2. Check specific location address tokens before falling back to broad taluka
  //    (prevents "Nanded" + "Vishnupuri, Nanded, Maharashtra" from producing NAN-NAN!).
  const locCode = extractDistinctLocalityCode(input.location, districtCode);
  if (locCode) return locCode;

  // 3. Check landmark tokens if distinct from district.
  const landmarkCode = extractDistinctLocalityCode(input.landmark, districtCode);
  if (landmarkCode) return landmarkCode;

  // 4. Use taluka if it is distinct from district (e.g., Mukhed -> MUK under NAN).
  if (cleanedTaluka) {
    const talukaCode = normalizeLocationCode(cleanedTaluka, 3, "");
    if (talukaCode && talukaCode !== districtCode) return talukaCode;
  }

  // 5. Never duplicate the district code (avoid NAN-NAN); fall back cleanly to GEN.
  return "GEN";
}

/**
 * Generates a crypto-safe alphanumeric suffix guaranteed to mix uppercase letters
 * and digits (for length 4: 2 letters + 2 digits shuffled, e.g. A7K2, 4M9R)
 * excluding ambiguous O, 0, I, and 1.
 */
export function generateRandomIdSuffix(length = 4): string {
  const safeLen = Math.max(2, length);
  const digitCount = Math.max(1, Math.floor(safeLen / 2));
  const letterCount = safeLen - digitCount;

  const chars: string[] = [];
  for (let i = 0; i < letterCount; i += 1) {
    chars.push(SAFE_LETTERS[crypto.randomInt(0, SAFE_LETTERS.length)]);
  }
  for (let i = 0; i < digitCount; i += 1) {
    chars.push(SAFE_DIGITS[crypto.randomInt(0, SAFE_DIGITS.length)]);
  }
  // Fisher-Yates shuffle with crypto.randomInt
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

/**
 * Formats a unified location-prefixed, privacy-safe anonymous ID:
 * `[STATE]-[DISTRICT]-[AREA]-[YEAR]-[CODE4]`
 * Example: `MH-NAN-VIS-2026-A7K2`
 */
export function buildComplaintIdPrefix(input: ComplaintIdLocationInput): string {
  const stateCode = resolveStateCode(input);
  const districtCode = resolveDistrictCode(input);
  const areaCode = resolveAreaCode(input, districtCode);
  const year = input.year ?? new Date().getFullYear();
  return `${stateCode}-${districtCode}-${areaCode}-${year}`;
}

export function generateCandidateComplaintId(
  input: ComplaintIdLocationInput,
  suffixLength = 4,
): string {
  return `${buildComplaintIdPrefix(input)}-${generateRandomIdSuffix(suffixLength)}`;
}
