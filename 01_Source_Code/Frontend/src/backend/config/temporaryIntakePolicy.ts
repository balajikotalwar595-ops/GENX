import type { Locale } from "@/i18n/config";
import type { ComplaintCategory, ComplaintPriority } from "@/types/dashboard";
import type { EmergencyKind, PolicyReasonCode } from "@/types/intake";

/**
 * TEMPORARY DEMO POLICY CONFIG
 * ---------------------------------------------------------------------------
 * Real CSV category policies and database-backed rules are NOT available yet.
 * Keep all temporary intake limits, emergency rules, and sensitive-case
 * patterns in this single file until real policy CSVs/DB tables are loaded.
 *
 * Pure data module (no Node-only imports or secrets) so deterministic
 * emergency detection can also run client-side solely as an offline fallback.
 */

export const MAX_AI_QUESTIONS = 4;

export const LOW_CONFIDENCE_THRESHOLD = 0.65;

export const EMERGENCY_NUMBER = "112";

export const INTAKE_LIMITS = {
  maxMessagesPerRequest: 16,
  maxMessageChars: 1500,
  maxBodyBytes: 2 * 1024 * 1024, // 2 MB to support up to 4 compressed complaint photos
  maxQuickReplies: 4,
  rateLimitWindowSeconds: 60,
  rateLimitChatMaxRequests: 20,
  rateLimitSttMaxRequests: 15,
  rateLimitTtsMaxRequests: 30,
  maxAudioBytes: 5 * 1024 * 1024, // 5 MB
  maxAudioSeconds: 60,
  maxTtsChars: 600,
} as const;

export const DEFAULT_WHISPER_BASE_URL = "http://127.0.0.1:8001/v1";
export const DEFAULT_WHISPER_MODEL = "small";

export const EDGE_TTS_VOICES: Record<Locale, string> = {
  en: "en-IN-NeerjaNeural",
  hi: "hi-IN-SwaraNeural",
  mr: "mr-IN-AarohiNeural",
};

export const EMERGENCY_COPY: Record<Locale, string> = {
  en: "This sounds like an emergency. Please call 112 immediately for urgent help. Your report is flagged for human review.",
  hi: "यह आपातकालीन स्थिति लगती है। तुरंत मदद के लिए अभी 112 पर कॉल करें। आपकी शिकायत को मानवीय समीक्षा के लिए चिह्नित किया गया है।",
  mr: "ही तातडीची परिस्थिती वाटते. ताबडतोब मदतीसाठी आत्ताच 112 वर कॉल करा. तुमची तक्रार त्वरित मानवी तपासणीसाठी चिन्हांकित केली आहे.",
};

export interface PatternRule<Reason extends string> {
  reason: Reason;
  patterns: readonly RegExp[];
  minPriority: ComplaintPriority;
}

/**
 * Deterministic emergency rules across English, Hindi (Devanagari),
 * Marathi (Devanagari), and common transliterated Hinglish / Marathinglish.
 * Never rely on the LLM alone to trigger 112 emergency guidance.
 */
export const EMERGENCY_RULES: ReadonlyArray<{
  kind: EmergencyKind;
  reason: PolicyReasonCode;
  patterns: readonly RegExp[];
}> = [
  {
    kind: "fire",
    reason: "emergency_fire",
    patterns: [
      /\b(fire|burning|flames|blaze|smoke\s+and\s+fire|short\s*circuit\s+fire|gas\s+cylinder\s+blast|explosion|blast)\b/i,
      /\b(aag\s+lag\w*|aag\s+bhadak\w*|jal\s+raha|jal\s+rahi|dhadak|dhooa|dhur)\b/i,
      /(आग\s*लाग|आग\s*पसर|आगीत|धूर\s*आणि\s*आग|स्फोट|जळत\s*आहे|जल\s*रहा|जल\s*रही|भडका)/,
    ],
  },
  {
    kind: "electric_shock",
    reason: "emergency_electric_shock",
    patterns: [
      /\b(electric\s+shock|electrocut\w*|live\s+wire|naked\s+wire|sparking\s+wire|current\s+lag\w*|bijli\s+ka\s+jhatka|vijech[aei]\s+zhatk\w*)\b/i,
      /\b(current\s+marr?a|shock\s+lag\w*|wire\s+tut\w*|open\s+high\s*voltage|transformer\s+blast|sparks?\s+from\s+pole)\b/i,
      /(करंट\s*लाग|वीज\s*धक्का|विजेचा\s*धक्का|शॉक\s*लाग|बिजली\s*का\s*झटका|उघडी\s*तार|खुली\s*तार|जिवंत\s*तार|स्पार्क|शॉर्ट\s*सर्किट)/,
    ],
  },
  {
    kind: "injury",
    reason: "emergency_injury",
    patterns: [
      /\b(injur\w*|bleeding|blood\s+loss|unconscious|serious\s+accident|hit\s+and\s+run|fell\s+into\s+(?:open\s+)?(?:drain|manhole|pit)|bone\s+fracture|drowning|collapsed\s+person)\b/i,
      /\b(jakham|jakhmi|rakta|khoon\s+bah|behosh|apghat|hadse?\s+mein|gambhir\s+chot|mar\s+gaya|dub\s+raha|budat)\b/i,
      /(जखमी|जखम|रक्त\s*वाह|रक्तस्राव|खून\s*बह|बेशुद्ध|अपघात|गंभीर\s*चोट|मृत्यू|मरण|बुडत|डूब\s*रहा|मॅनहोलमध्ये\s*पड|नाली\s*में\s*गिर)/,
    ],
  },
  {
    kind: "violence",
    reason: "emergency_violence",
    patterns: [
      /\b(violence|violent|assault\w*|attacked|beating\s+up|stab\w*|knife|gun|weapon|murder|rape|molest\w*|kidnap\w*|death\s+threat|riot\w*|mob\s+attack)\b/i,
      /\b(marpit|marhaan|maarahana|halla|hamla|dhamki|chaku|talwar|banduk|hinsa|dagad\s*phek|danga|apaharan)\b/i,
      /(हिंसा|मारहाण|मारपीट|हल्ला|हमला|चाकू|तलवार|बंदूक|शस्त्र|जीवे\s*मारण्याची\s*धमकी|धमकी|दंगल|दंगा|अपहरण|बलात्कार|खून\s*करणे)/,
    ],
  },
] as const;

export const SENSITIVE_RULES: ReadonlyArray<PatternRule<PolicyReasonCode>> = [
  {
    reason: "sensitive_harassment",
    minPriority: "High",
    patterns: [
      /\b(harass\w*|stalk\w*|eve\s*teas\w*|sexual\s+abuse|domestic\s+violence|caste\s+slur|blackmail\w*|extortion|threat\w*)\b/i,
      /\b(chedchad|chhedchhad|chhal|shoshan|badtamiz\w*|dhamk\w*)\b/i,
      /(छळ|छेडछाड|छेड़छाड़|शोषण|ब्लॅकमेल|ब्लैकमेल|घरगुती\s*हिंसा|घरेलू\s*हिंसा|त्रास\s*देत)/,
    ],
  },
  {
    reason: "sensitive_corruption",
    minPriority: "High",
    patterns: [
      /\b(bribe\w*|corrupt\w*|demand(?:ing)?\s+money|rishwat|laach|lach)\b/i,
      /(लाच|रिश्वत|भ्रष्टाचार|पैसे\s*मागत|पैसे\s*मांग)/,
    ],
  },
  {
    reason: "sensitive_minor_safety",
    minPriority: "Critical",
    patterns: [
      /\b(child\s+abuse|missing\s+child|minor\s+harass\w*|school\s+bus\s+accident|unsafe\s+for\s+children)\b/i,
      /(लहान\s*मुल\w*\s*धोका|बच्चे?\s*का\s*अपहरण|बाल\s*शोषण|बेपत्ता\s*मुल)/,
    ],
  },
  {
    reason: "sensitive_gas_chemical",
    minPriority: "Critical",
    patterns: [
      /\b(gas\s+leak\w*|chemical\s+spill|toxic\s+fumes|poison\w*\s+water|sewage\s+mix\w*\s+drinking)\b/i,
      /(गॅस\s*गळती|गैस\s*लीक|विषारी|जहरीला|रासायनिक\s*गळती)/,
    ],
  },
  {
    reason: "sensitive_structural_hazard",
    minPriority: "High",
    patterns: [
      /\b(building\s+collaps\w*|wall\s+collaps\w*|bridge\s+crack\w*|open\s+manhole|deep\s+pit\s+unbarricaded|tree\s+fell\s+on)\b/i,
      /(इमारत\s*कोसळ|भिंत\s*पड|मकान\s*गिर|पुलावर\s*तडा|उघडं\s*मॅनहोल|उघडे\s*मॅनहोल|खुला\s*मैनहोल)/,
    ],
  },
  {
    reason: "sensitive_medical_crisis",
    minPriority: "Critical",
    patterns: [
      /\b(heart\s+attack|suicide|self[\s-]*harm|medical\s+emergency|ambulance\s+needed)\b/i,
      /(आत्महत्या|हृदयविकार|तातडीची\s*वैद्यकीय|एम्बुलेंस|रुग्णवाहिका)/,
    ],
  },
] as const;

export const TEMPORARY_CATEGORY_HINTS: Record<ComplaintCategory, readonly string[]> = {
  "Roads & Infrastructure": ["pothole", "road", "drain", "footpath", "manhole", "bridge", "खड्डा", "रस्ता", "गड्ढा", "सड़क"],
  "Water Supply": ["water", "leak", "pipe", "no water", "dirty water", "पाणी", "गळती", "नल", "पानी"],
  Sanitation: ["garbage", "waste", "trash", "sewage", "smell", "कचरा", "घाण", "गंदगी", "नाली"],
  Electricity: ["streetlight", "street light", "power cut", "wire", "pole", "transformer", "वीज", "दिवा", "बिजली", "लाइट"],
  "Public Safety": ["safety", "unsafe", "accident", "hazard", "violence", "threat", "धोका", "सुरक्षा", "खतरा", "अपघात"],
  "Parks & Environment": ["tree", "park", "garden", "pollution", "smoke", "झाड", "उद्यान", "पेड़", "प्रदूषण"],
};

export const PRIORITY_ORDER: Record<ComplaintPriority, number> = {
  Low: 0,
  Medium: 1,
  High: 2,
  Critical: 3,
};

export function detectEmergencyKindsFromText(text: string): EmergencyKind[] {
  const found = new Set<EmergencyKind>();
  for (const rule of EMERGENCY_RULES) {
    if (rule.patterns.some((re) => re.test(text))) {
      found.add(rule.kind);
    }
  }
  return Array.from(found);
}

const SIMPLE_GREETING_RE =
  /^(hi+|hello+|hey+|heyy+|hola|yo|sup|gm|good\s+(?:morning|afternoon|evening)|namaste|namaskar(?:am)?|pranam|ram\s+ram|jai\s+hind|how\s+are\s+you|what\s+can\s+you\s+do|help(?:\s+me)?|नमस्ते|नमस्कार(?:\s*जी)?|हॅलो|हेलो|हाय|हाई|प्रणाम|राम\s*राम|सुप्रभात|शुभ\s*सकाळ|कसे\s*आहात|कसा\s*आहेस|कशी\s*आहेस|कैसे\s*हो|कैसी\s*हो|मदत(?:\s*करा)?|मदद(?:\s*करो)?)$/iu;

/**
 * Detects pure greeting turns (e.g. "hi", "hello", "namaste", "नमस्कार")
 * so greetings never trigger low-confidence or human-review warnings.
 */
export function isSimpleGreeting(text: string): boolean {
  const cleaned = text
    .trim()
    .replace(/[.!?,।:;~…]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 40) return false;
  if (detectEmergencyKindsFromText(cleaned).length > 0) return false;
  return SIMPLE_GREETING_RE.test(cleaned);
}

export function isGreetingOnlyConversation(rawUserTexts: readonly string[]): boolean {
  return rawUserTexts.length > 0 && rawUserTexts.every((text) => isSimpleGreeting(text));
}
