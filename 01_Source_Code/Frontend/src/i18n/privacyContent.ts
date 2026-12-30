import type { Locale } from "@/i18n/config";

export interface PrivacyPolicyContent {
  badges: {
    dpdp: string;
    responsibleAi: string;
    version: string;
  };
  heroTitle: string;
  heroLeadPrefix: string;
  heroLeadStrong: string;
  heroLeadSuffix: string;
  printBtn: string;
  managePermissionsBtn: string;
  tocTitle: string;
  emergencyBoxTitle: string;
  emergencyBoxDesc: string;
  pillars: ReadonlyArray<{
    title: string;
    description: string;
    badge: string;
  }>;
  sections: {
    dataCollection: {
      shortLabel: string;
      title: string;
      subtitle: string;
      colCategory: string;
      colFields: string;
      colPurpose: string;
      colStorage: string;
      mobileFieldsLabel: string;
      mobileWhyLabel: string;
      rows: ReadonlyArray<{
        category: string;
        fields: string;
        purpose: string;
        storage: string;
      }>;
    };
    aiEthics: {
      shortLabel: string;
      title: string;
      subtitle: string;
      cards: ReadonlyArray<{
        title: string;
        body: string;
      }>;
    };
    securityControls: {
      shortLabel: string;
      title: string;
      subtitle: string;
      items: ReadonlyArray<{
        title: string;
        detail: string;
      }>;
    };
    citizenRights: {
      shortLabel: string;
      title: string;
      subtitle: string;
      cards: ReadonlyArray<{
        title: string;
        body: string;
        linkText?: string;
      }>;
    };
    emergencyProtocol: {
      shortLabel: string;
      title: string;
      subtitle: string;
      alertTitle: string;
      alertBody: string;
      sensitiveNote: string;
    };
    retentionNever: {
      shortLabel: string;
      title: string;
      subtitle: string;
      rules: readonly string[];
    };
    governanceRoadmap: {
      shortLabel: string;
      title: string;
      subtitle: string;
      liveHeading: string;
      livePoints: readonly string[];
      roadmapHeading: string;
      roadmapPoints: readonly string[];
      footerPrompt: string;
      openSettingsBtn: string;
      submitComplaintBtn: string;
    };
  };
}

export const PRIVACY_CONTENT: Record<Locale, PrivacyPolicyContent> = {
  en: {
    badges: {
      dpdp: "DPDP Act 2023 Aligned",
      responsibleAi: "Responsible Civic AI",
      version: "Policy v1.0 · Effective Dec 2026",
    },
    heroTitle: "Citizen-First Privacy, Security & AI Governance Policy",
    heroLeadPrefix: "NEXTCIV is built on one core civic principle: ",
    heroLeadStrong:
      "technology should assist citizens and municipal officers without compromising dignity, privacy, or human accountability.",
    heroLeadSuffix:
      " Every policy below reflects active technical safeguards built directly into this platform.",
    printBtn: "Print / Save PDF",
    managePermissionsBtn: "Manage Permissions",
    tocTitle: "Policy Chapters",
    emergencyBoxTitle: "Emergency Helpline: 112",
    emergencyBoxDesc:
      "For fire, live electric shock, violence, or medical crises, always call 112 immediately.",
    pillars: [
      {
        title: "PII Redacted & Sensitive Withholding",
        description:
          "Emails, PAN, phone & Aadhaar digits (ASCII and Devanagari ०-९), self-disclosed names, and GPS coordinates are masked before Gemini or Edge TTS; sensitive/emergency cases skip external AI entirely.",
        badge: "Server-Side Filter",
      },
      {
        title: "Zero AI Auto-Rejection",
        description:
          "AI assists with categorization and drafting only. By schema design and server policy gate, AI can never reject, dismiss, or auto-close a grievance.",
        badge: "Human-in-the-Loop",
      },
      {
        title: "Citizen Data Isolation",
        description:
          "Citizens only access their own submitted complaints and chat history. Cross-citizen similarity matches remain strictly restricted to Officers.",
        badge: "Scoped Access",
      },
      {
        title: "Opt-In Device Control",
        description:
          "Camera, GPS location, microphone, notifications, and clipboard access are 100% consent-based and controllable anytime via Settings toggles.",
        badge: "DPDP Aligned",
      },
    ],
    sections: {
      dataCollection: {
        shortLabel: "Data Collected",
        title: "Data We Collect & Purpose Limitation",
        subtitle:
          "We follow strict data minimization — collecting only what is required to resolve civic issues.",
        colCategory: "Data Category",
        colFields: "What Is Collected",
        colPurpose: "Civic Purpose",
        colStorage: "Storage",
        mobileFieldsLabel: "Fields:",
        mobileWhyLabel: "Why:",
        rows: [
          {
            category: "Account Identity",
            fields: "Display name, email address, Firebase UID",
            purpose:
              "Authenticate citizens, prevent anonymous spam, and link tickets strictly to your account.",
            storage: "Firebase Auth + PostgreSQL",
          },
          {
            category: "Grievance Report",
            fields: "Title, category, priority, description, ward, landmark, evidence metadata",
            purpose:
              "Route civic issues to the right municipal department and track resolution timeline.",
            storage: "PostgreSQL (Prisma ORM)",
          },
          {
            category: "Location & Coordinates",
            fields: "Readable street address, nearest ward, optional GPS pin (lat/lng)",
            purpose:
              "Pinpoint the exact civic hazard for field inspection and ward hotspot analysis.",
            storage: "Consent-based · Redacted for LLM",
          },
          {
            category: "AI Intake Sessions",
            fields: "Guided conversation messages, draft state, selected language (EN/HI/MR)",
            purpose:
              "Let you resume, rename, or delete your complaint intake conversations anytime.",
            storage: "PostgreSQL (AiChatSession)",
          },
          {
            category: "Preferences & Alerts",
            fields: "Theme, language, notification toggles, permission preferences",
            purpose:
              "Keep your accessibility, language, and notification settings consistent on your device.",
            storage: "Local Browser Storage",
          },
        ],
      },
      aiEthics: {
        shortLabel: "AI & PII Ethics",
        title: "AI Transparency, PII Redaction & RAG Ethics",
        subtitle:
          "How NEXTCIV uses Gemini AI and pgvector RAG safely without compromising citizen privacy.",
        cards: [
          {
            title: "Pre-LLM & Pre-TTS Multilingual PII Redaction",
            body: "Before non-sensitive text reaches Gemini or Edge Neural TTS, our server normalizes Devanagari digits (०–९) and masks emails, PAN numbers, 10–13 digit phones, 12-digit Aadhaar IDs, self-introduction names (English, Hindi, Marathi), and GPS coordinates. Sensitive or emergency complaints and photos bypass external AI and embeddings completely.",
          },
          {
            title: "Prompt-Injection Defense",
            body: "Citizen inputs are escaped and wrapped inside isolated <citizen_data> boundaries so untrusted text cannot override system safety rules or alter structured JSON output policies.",
          },
          {
            title: "No Autonomous Rejections",
            body: "Our structured AI output schema intentionally omits any reject or close action, and a deterministic server policy gate enforces canRejectOrClose = false. Only verified human officers make final grievance decisions.",
          },
          {
            title: "RAG Duplicate Suggestions (Never Auto-Merged)",
            body: "Vector similarity search (PostgreSQL + pgvector) surfaces similar historical cases only to assist officer triage. Every citizen keeps their own unique Complaint ID (e.g., MH-NAN-VIS-2026-A7K2) and complaints are never silently merged or deleted.",
          },
        ],
      },
      securityControls: {
        shortLabel: "Security Controls",
        title: "Security Architecture & Technical Safeguards",
        subtitle:
          "Defense-in-depth engineering protecting every API, database query, and browser session.",
        items: [
          {
            title: "Hardened HTTP Security Headers",
            detail:
              "X-Frame-Options: DENY (anti-clickjacking), X-Content-Type-Options: nosniff, Referrer-Policy, COOP isolation, and strict Permissions-Policy.",
          },
          {
            title: "Per-IP Sliding-Window Rate Limiting",
            detail:
              "Protects PostgreSQL, Gemini AI, and reverse-geocoding endpoints against flooding with HTTP 429 + Retry-After headers.",
          },
          {
            title: "Strict Schema Validation & Payload Caps",
            detail:
              "Every API uses .strict() Zod validation, UTF-8 byte caps (413), control-character stripping, and regex route-ID sanitization.",
          },
          {
            title: "SQL Injection Prevention",
            detail:
              "All database reads, writes, and pgvector queries use parameterized Prisma ORM / bound SQL parameters — zero raw string interpolation.",
          },
          {
            title: "Mandatory Login for Submissions",
            detail:
              "Complaint filing requires an active signed-in session enforced on the UI, client submit guards, and server API (401 Unauthorized).",
          },
          {
            title: "Zero-Cache Sensitive APIs & Secret Isolation",
            detail:
              "All grievance APIs emit Cache-Control: no-store. Database URLs and AI keys stay strictly in server-only environment files and are never logged.",
          },
        ],
      },
      citizenRights: {
        shortLabel: "Citizen Rights",
        title: "Citizen Rights & Data Ownership",
        subtitle: "Inspired by India's Digital Personal Data Protection (DPDP) Act, 2023.",
        cards: [
          {
            title: "Right to Access & Track",
            body: "View every complaint you submitted, inspect its status timeline, and track progress anytime using your unique algorithmic Ticket ID.",
          },
          {
            title: "Right to Edit, Delete & Withdraw",
            body: "Edit any AI-extracted field before submitting. Permanently delete Pending unlinked complaints or chat sessions; once triaged or linked to an incident, deletion marks your complaint Withdrawn while preserving statutory policy decisions and audit logs.",
          },
          {
            title: "Right to Withdraw Consent",
            body: "Toggle Camera, GPS Location, Microphone, Notifications, or Clipboard permissions ON or OFF anytime from",
            linkText: "Settings → Device Permissions",
          },
          {
            title: "Right to Multilingual Clarity",
            body: "File and track civic grievances comfortably in English, Hindi (हिंदी), or Marathi (मराठी) — including voice and guided intake support.",
          },
        ],
      },
      emergencyProtocol: {
        shortLabel: "Safety & 112",
        title: "Emergency & Sensitive Case Protocol",
        subtitle: "Deterministic server-side safety rules protect citizens even if AI is offline.",
        alertTitle: "Life-Threatening Emergencies → Call 112 Immediately",
        alertBody:
          "NEXTCIV detects fire, live electric shock, severe injury, and violence using deterministic multilingual regex rules (English, Hindi, Marathi, Hinglish) before the LLM even runs — immediately displaying a direct 112 call action and setting priority floor to Critical.",
        sensitiveNote:
          "Reports involving harassment, corruption/bribery, minor safety, gas/chemical leaks, structural collapse hazards, or medical crises bypass external Gemini chat/embedding, Resend emails, and webhooks; officer maps coarsen coordinates to taluka level and strip EXIF GPS, artist, copyright, and raw text metadata.",
      },
      retentionNever: {
        shortLabel: "Strict Boundaries",
        title: "Data Minimization & What We Never Do",
        subtitle: "Clear non-negotiable red lines for public-sector citizen trust.",
        rules: [
          "Never sell, rent, or monetize citizen complaints, locations, or contact information.",
          "Never run third-party advertising trackers, behavioral profiling, or cross-site ad pixels.",
          "Never send sensitive/identity-protected complaints or unredacted Aadhaar, PAN, mobile numbers, emails, names, or exact GPS coordinates to Gemini, Edge TTS, Resend, or webhooks.",
          "Never allow AI to silently reject, dismiss, or close a citizen grievance without human officer review.",
          "Never expose another citizen's complaint IDs, titles, or similar-case links inside citizen API responses, or pin exact home coordinates for identity-protected cases on officer maps.",
          "Never store sensitive grievance API responses in shared browser or proxy caches.",
        ],
      },
      governanceRoadmap: {
        shortLabel: "Governance",
        title: "HackFusion 4 Transparency & Municipal Production Roadmap",
        subtitle:
          "Honest architectural disclosure of active runtime processors vs. enterprise municipal rollout.",
        liveHeading: "Live in This HackFusion 4 Build",
        livePoints: [
          "PostgreSQL + pgvector 768-dim RAG (skipped on sensitive cases) + append-only AI audit logs",
          "RS256 Firebase ID token verification, HttpOnly HMAC session cookies, CSRF origin guards & OFFICER_ALLOWED_EMAILS",
          "Multilingual (EN/HI/MR Devanagari) PII redaction before Gemini AI, Edge Neural TTS, and Langfuse traces",
          "Taluka-level GPS coarsening & EXIF GPS/artist stripping for protected cases",
          "OpenStreetMap Nominatim coordinate reverse-geocoding, local CPU Whisper STT, and verified-email Resend updates",
        ],
        roadmapHeading: "Municipal Production Hardening Path",
        roadmapPoints: [
          "Firebase Admin SDK server-side JWT & Officer RBAC claims",
          "Encrypted cloud object storage (S3/GCS) with antivirus scan for photos",
          "Distributed Redis rate limiting & WAF DDoS protection",
          "Automated retention archival & CERT-In compliant audit exports",
          "Official municipal Grievance Officer contact & SLA webhook integration",
        ],
        footerPrompt:
          "Questions about how your data is handled? Review your device controls anytime.",
        openSettingsBtn: "Open Settings",
        submitComplaintBtn: "Submit a Complaint",
      },
    },
  },

  hi: {
    badges: {
      dpdp: "DPDP अधिनियम 2023 अनुरूप",
      responsibleAi: "जिम्मेदार सिविक AI",
      version: "नीति v1.0 · प्रभावी दिसंबर 2026",
    },
    heroTitle: "नागरिक-प्रथम गोपनीयता, सुरक्षा एवं AI शासन नीति",
    heroLeadPrefix: "NEXTCIV एक मुख्य नागरिक सिद्धांत पर बना है: ",
    heroLeadStrong:
      "तकनीक को नागरिकों और नगर निगम अधिकारियों की मदद करनी चाहिए — बिना सम्मान, गोपनीयता या मानवीय जवाबदेही से समझौता किए।",
    heroLeadSuffix:
      " नीचे दी गई हर नीति इस प्लेटफ़ॉर्म में सक्रिय रूप से लागू तकनीकी सुरक्षा उपायों को दर्शाती है।",
    printBtn: "प्रिंट / PDF सहेजें",
    managePermissionsBtn: "अनुमतियाँ प्रबंधित करें",
    tocTitle: "नीति के अध्याय",
    emergencyBoxTitle: "आपातकालीन हेल्पलाइन: 112",
    emergencyBoxDesc:
      "आग, बिजली के झटके, हिंसा या गंभीर चिकित्सा आपात स्थिति में तुरंत 112 पर कॉल करें।",
    pillars: [
      {
        title: "AI से पहले PII की सुरक्षा",
        description:
          "ईमेल, मोबाइल नंबर, आधार जैसे 12-अंकीय ID और सटीक GPS निर्देशांक Gemini को भेजने से पहले सर्वर पर अपने-आप छिपा दिए जाते हैं।",
        badge: "सर्वर-साइड फ़िल्टर",
      },
      {
        title: "AI द्वारा स्वतः अस्वीकृति नहीं",
        description:
          "AI केवल वर्गीकरण और ड्राफ्ट बनाने में मदद करता है। स्कीमा और सर्वर पॉलिसी के तहत AI कभी भी किसी शिकायत को अस्वीकार या बंद नहीं कर सकता।",
        badge: "मानवीय नियंत्रण",
      },
      {
        title: "नागरिक डेटा अलगाव",
        description:
          "नागरिक केवल अपनी शिकायतें और चैट इतिहास देख सकते हैं। अन्य नागरिकों से जुड़े समान मामले केवल अधिकारी पोर्टल में दिखते हैं।",
        badge: "सीमित पहुँच",
      },
      {
        title: "डिवाइस अनुमतियों पर पूरा नियंत्रण",
        description:
          "कैमरा, GPS लोकेशन, माइक्रोफ़ोन, सूचनाएँ और क्लिपबोर्ड 100% आपकी सहमति पर आधारित हैं और सेटिंग्स से कभी भी बंद/चालू किए जा सकते हैं।",
        badge: "DPDP अनुरूप",
      },
    ],
    sections: {
      dataCollection: {
        shortLabel: "एकत्रित डेटा",
        title: "हम कौन-सा डेटा एकत्र करते हैं और क्यों",
        subtitle:
          "हम न्यूनतम डेटा संग्रह का पालन करते हैं — केवल वही जानकारी ली जाती है जो नागरिक समस्या सुलझाने के लिए ज़रूरी है।",
        colCategory: "डेटा श्रेणी",
        colFields: "क्या एकत्र किया जाता है",
        colPurpose: "नागरिक उद्देश्य",
        colStorage: "संग्रहण",
        mobileFieldsLabel: "विवरण:",
        mobileWhyLabel: "उद्देश्य:",
        rows: [
          {
            category: "खाता पहचान",
            fields: "नाम, ईमेल पता, Firebase UID",
            purpose:
              "नागरिक की पहचान सत्यापित करना, फर्जी स्पैम रोकना और टिकट को आपके खाते से जोड़ना।",
            storage: "Firebase Auth + PostgreSQL",
          },
          {
            category: "शिकायत विवरण",
            fields: "शीर्षक, श्रेणी, प्राथमिकता, विवरण, वार्ड, लैंडमार्क, प्रमाण फ़ाइल जानकारी",
            purpose:
              "शिकायत को सही नगर विभाग तक पहुँचाना और समाधान की समयरेखा ट्रैक करना।",
            storage: "PostgreSQL (Prisma ORM)",
          },
          {
            category: "लोकेशन व निर्देशांक",
            fields: "सड़क/क्षेत्र का पता, निकटतम वार्ड, वैकल्पिक GPS पिन (lat/lng)",
            purpose:
              "मौके पर निरीक्षण और वार्ड हॉटस्पॉट विश्लेषण के लिए समस्या का सही स्थान चिह्नित करना।",
            storage: "सहमति-आधारित · AI हेतु छिपाया गया",
          },
          {
            category: "AI चैट सत्र",
            fields: "मार्गदर्शित बातचीत के संदेश, ड्राफ्ट स्थिति, चयनित भाषा (EN/HI/MR)",
            purpose:
              "ताकि आप अपनी चैट कभी भी फिर से खोल सकें, नाम बदल सकें या हटा सकें।",
            storage: "PostgreSQL (AiChatSession)",
          },
          {
            category: "पसंद और अलर्ट",
            fields: "थीम, भाषा, नोटिफ़िकेशन टॉगल और अनुमति प्राथमिकताएँ",
            purpose:
              "आपके डिवाइस पर भाषा, डार्क/लाइट मोड और अलर्ट सेटिंग्स सुरक्षित रखना।",
            storage: "ब्राउज़र लोकल स्टोरेज",
          },
        ],
      },
      aiEthics: {
        shortLabel: "AI और PII नैतिकता",
        title: "AI पारदर्शिता, PII संरक्षण और RAG नैतिकता",
        subtitle:
          "NEXTCIV नागरिक गोपनीयता की रक्षा करते हुए Gemini AI और pgvector RAG का सुरक्षित उपयोग कैसे करता है।",
        cards: [
          {
            title: "AI व TTS से पहले बहुभाषी PII रेडैक्शन",
            body: "गैर-संवेदनशील टेक्स्ट Gemini या Edge Neural TTS तक जाने से पहले सर्वर देवनागरी अंकों (०–९) को सामान्य कर ईमेल, PAN, फ़ोन, आधार नंबर, स्वयं बताए गए नाम (अंग्रेज़ी/हिंदी/मराठी) और GPS निर्देशांक छिपा देता है। संवेदनशील या आपातकालीन शिकायतें व फ़ोटो बाहरी AI या एम्बेडिंग को बिल्कुल नहीं भेजे जाते।",
          },
          {
            title: "प्रॉम्प्ट-इंजेक्शन सुरक्षा",
            body: "नागरिक का टेक्स्ट सुरक्षित <citizen_data> सीमा के भीतर भेजा जाता है ताकि कोई भी अनचाहा इनपुट सिस्टम के सुरक्षा नियम या JSON आउटपुट नीति न बदल सके।",
          },
          {
            title: "कोई स्वचालित अस्वीकृति नहीं",
            body: "हमारे AI आउटपुट स्कीमा में अस्वीकार या बंद करने का विकल्प ही नहीं है, और सर्वर पॉलिसी गेट canRejectOrClose = false सुनिश्चित करता है। अंतिम निर्णय केवल मानव अधिकारी लेते हैं।",
          },
          {
            title: "RAG समान मामले (कभी स्वतः मर्ज नहीं)",
            body: "PostgreSQL + pgvector आधारित समान-मामला खोज केवल अधिकारियों की सहायता के लिए है। हर नागरिक का अपना अलग शिकायत ID (जैसे MH-NAN-VIS-2026-A7K2) सुरक्षित रहता है और शिकायतें कभी चुपचाप मर्ज या डिलीट नहीं होतीं।",
          },
        ],
      },
      securityControls: {
        shortLabel: "सुरक्षा उपाय",
        title: "सुरक्षा वास्तुकला और तकनीकी सुरक्षा उपाय",
        subtitle:
          "हर API, डेटाबेस क्वेरी और ब्राउज़र सत्र की रक्षा के लिए बहु-स्तरीय सुरक्षा।",
        items: [
          {
            title: "मजबूत HTTP सुरक्षा हेडर",
            detail:
              "X-Frame-Options: DENY (क्लिकजैकिंग रोकथाम), X-Content-Type-Options: nosniff, Referrer-Policy, COOP और सख्त Permissions-Policy।",
          },
          {
            title: "प्रति-IP रेट लिमिटिंग",
            detail:
              "PostgreSQL, Gemini AI और लोकेशन API को दुरुपयोग या फ्लडिंग से बचाने के लिए HTTP 429 + Retry-After सीमा।",
          },
          {
            title: "सख्त स्कीमा सत्यापन व पेलोड सीमा",
            detail:
              "हर API में .strict() Zod वैलिडेशन, पेलोड आकार सीमा (413), कंट्रोल-कैरेक्टर फ़िल्टर और रूट-ID रेगेक्स जाँच।",
          },
          {
            title: "SQL इंजेक्शन से बचाव",
            detail:
              "सभी डेटाबेस और pgvector क्वेरी पैरामीटराइज़्ड Prisma ORM के माध्यम से चलती हैं — कोई असुरक्षित रॉ SQL स्ट्रिंग नहीं।",
          },
          {
            title: "शिकायत दर्ज करने हेतु अनिवार्य लॉगिन",
            detail:
              "बिना लॉगिन कोई शिकायत दर्ज नहीं हो सकती — UI, क्लाइंट और बैकएंड API (401 Unauthorized) तीनों स्तरों पर जाँच।",
          },
          {
            title: "नो-कैश API और सीक्रेट अलगाव",
            detail:
              "संवेदनशील API पर Cache-Control: no-store लागू है। डेटाबेस पासवर्ड और AI कुंजियाँ केवल सर्वर की .env फ़ाइल में रहती हैं और कभी लॉग नहीं होतीं।",
          },
        ],
      },
      citizenRights: {
        shortLabel: "नागरिक अधिकार",
        title: "नागरिक अधिकार और डेटा स्वामित्व",
        subtitle: "भारत के डिजिटल व्यक्तिगत डेटा संरक्षण (DPDP) अधिनियम, 2023 से प्रेरित।",
        cards: [
          {
            title: "पहुँच और ट्रैकिंग का अधिकार",
            body: "अपनी दर्ज की गई हर शिकायत, उसकी स्थिति समयरेखा और अद्वितीय टिकट ID के ज़रिए लाइव प्रगति कभी भी देखें।",
          },
          {
            title: "संपादन, विलोपन और वापसी (Withdrawn) का अधिकार",
            body: "सबमिट से पहले AI फ़ील्ड बदलें। लंबित (Pending) व अनलिंक शिकायतें या चैट स्थायी रूप से हटाई जा सकती हैं; जाँच शुरू होने या घटना से जुड़ने के बाद हटाने पर शिकायत 'वापस लिया गया' (Withdrawn) बनती है ताकि नीति निर्णय व ऑडिट लॉग सुरक्षित रहें।",
          },
          {
            title: "सहमति वापस लेने का अधिकार",
            body: "कैमरा, GPS लोकेशन, माइक्रोफ़ोन, सूचनाएँ या क्लिपबोर्ड की अनुमति कभी भी बंद या चालू करें:",
            linkText: "सेटिंग्स → डिवाइस अनुमतियाँ",
          },
          {
            title: "बहुभाषी स्पष्टता का अधिकार",
            body: "अंग्रेज़ी, हिंदी या मराठी में आसानी से शिकायत दर्ज करें और ट्रैक करें — आवाज़ और मार्गदर्शित AI सहायता सहित।",
          },
        ],
      },
      emergencyProtocol: {
        shortLabel: "आपातकाल व 112",
        title: "आपातकालीन एवं संवेदनशील मामले की नीति",
        subtitle: "AI ऑफ़लाइन होने पर भी सर्वर-साइड सुरक्षा नियम नागरिकों की रक्षा करते हैं।",
        alertTitle: "जानलेवा आपात स्थिति → तुरंत 112 पर कॉल करें",
        alertBody:
          "NEXTCIV आग, खुले बिजली के तार/झटके, गंभीर चोट या हिंसा का पता LLM चलने से पहले ही बहुभाषी नियमों (अंग्रेज़ी, हिंदी, मराठी, हिंग्लिश) से लगाता है — तुरंत 112 कॉल बटन दिखाता है और प्राथमिकता को क्रिटिकल (Critical) सेट करता है।",
        sensitiveNote:
          "उत्पीड़न, भ्रष्टाचार, बाल सुरक्षा, गैस रिसाव, इमारत खतरे या चिकित्सा संकट वाले मामले बाहरी Gemini चैट/एम्बेडिंग, Resend ईमेल और वेबहुक से पूरी तरह रोके जाते हैं; अधिकारी पोर्टल पर लोकेशन तालुका स्तर तक सीमित होती है और फ़ोटो EXIF GPS/नाम हटा दिए जाते हैं।",
      },
      retentionNever: {
        shortLabel: "सख्त सीमाएँ",
        title: "डेटा न्यूनीकरण और हम कभी क्या नहीं करते",
        subtitle: "सार्वजनिक नागरिक विश्वास के लिए गैर-समझौतायोग्य सिद्धांत।",
        rules: [
          "नागरिकों की शिकायतें, स्थान या संपर्क जानकारी कभी बेची, किराए पर दी या मुद्रीकृत नहीं की जाती।",
          "कोई तृतीय-पक्ष विज्ञापन ट्रैकर, प्रोफ़ाइलिंग या क्रॉस-साइट विज्ञापन पिक्सेल नहीं चलाया जाता।",
          "कच्चे आधार नंबर, मोबाइल नंबर, ईमेल या सटीक GPS निर्देशांक कभी बाहरी AI मॉडल को नहीं भेजे जाते।",
          "मानव अधिकारी की समीक्षा के बिना AI को कभी कोई शिकायत अस्वीकार या बंद करने की अनुमति नहीं है।",
          "नागरिक API उत्तरों में कभी अन्य नागरिकों के शिकायत ID या शीर्षक उजागर नहीं किए जाते।",
          "संवेदनशील शिकायत API डेटा को कभी साझा ब्राउज़र या प्रॉक्सी कैश में सहेजा नहीं जाता।",
        ],
      },
      governanceRoadmap: {
        shortLabel: "शासन व रोडमैप",
        title: "HackFusion 4 पारदर्शिता और नगर उत्पादन रोडमैप",
        subtitle:
          "आज क्या लाइव है और बड़े नगर स्तर के उत्पादन के लिए अगले सुरक्षा कदम क्या हैं।",
        liveHeading: "इस HackFusion 4 बिल्ड में लाइव",
        livePoints: [
          "लाइव PostgreSQL 19 + pgvector 768-डायमेंशन RAG खोज",
          "संस्करण-आधारित नगर नीति डेटासेट और ऑडिट लॉगिंग",
          "Firebase Auth + शिकायत दर्ज करने हेतु अनिवार्य लॉगिन",
          "सर्वर-साइड PII रेडैक्शन के साथ रीयल-टाइम Gemini AI सहायक",
          "Nominatim रिवर्स जियोकोडिंग के साथ स्मार्ट ऑटो-लोकेशन",
        ],
        roadmapHeading: "नगर-स्तरीय उत्पादन सुरक्षा रोडमैप",
        roadmapPoints: [
          "Firebase Admin SDK सर्वर-साइड JWT व अधिकारी RBAC सत्यापन",
          "फ़ोटो प्रमाण के लिए एन्क्रिप्टेड क्लाउड स्टोरेज (S3/GCS) व एंटीवायरस स्कैन",
          "डिस्ट्रीब्यूटेड Redis रेट लिमिटिंग और WAF DDoS सुरक्षा",
          "स्वचालित डेटा रिटेंशन व CERT-In अनुरूप ऑडिट एक्सपोर्ट",
          "आधिकारिक नगर शिकायत अधिकारी संपर्क एवं SLA वेबहुक एकीकरण",
        ],
        footerPrompt:
          "अपने डेटा की सुरक्षा से जुड़े सवाल हैं? आप कभी भी अपनी डिवाइस अनुमतियाँ जाँच सकते हैं।",
        openSettingsBtn: "सेटिंग्स खोलें",
        submitComplaintBtn: "शिकायत दर्ज करें",
      },
    },
  },

  mr: {
    badges: {
      dpdp: "DPDP कायदा 2023 अनुरूप",
      responsibleAi: "जबाबदार सिविक AI",
      version: "धोरण v1.0 · लागू डिसेंबर 2026",
    },
    heroTitle: "नागरिक-प्रथम गोपनीयता, सुरक्षा आणि AI प्रशासन धोरण",
    heroLeadPrefix: "NEXTCIV एका मूलभूत नागरी तत्त्वावर आधारित आहे: ",
    heroLeadStrong:
      "तंत्रज्ञानाने नागरिक आणि महापालिका अधिकाऱ्यांना मदत करावी — सन्मान, गोपनीयता किंवा मानवी जबाबदारीशी कोणतीही तडजोड न करता.",
    heroLeadSuffix:
      " खालील प्रत्येक धोरण या प्लॅटफॉर्ममध्ये प्रत्यक्ष लागू केलेल्या तांत्रिक सुरक्षा उपायांवर आधारित आहे.",
    printBtn: "प्रिंट / PDF जतन करा",
    managePermissionsBtn: "परवानग्या व्यवस्थापित करा",
    tocTitle: "धोरण विभाग",
    emergencyBoxTitle: "तातडीची हेल्पलाइन: 112",
    emergencyBoxDesc:
      "आग, विजेचा धक्का, हिंसाचार किंवा गंभीर वैद्यकीय आणीबाणीत ताबडतोब 112 वर कॉल करा.",
    pillars: [
      {
        title: "AI पूर्वी PII संरक्षण",
        description:
          "ईमेल, मोबाईल नंबर, आधारसारखे 12-अंकी क्रमांक आणि अचूक GPS निर्देशांक Gemini कडे जाण्यापूर्वी सर्व्हरवर आपोआप लपवले जातात.",
        badge: "सर्व्हर-साइड फिल्टर",
      },
      {
        title: "AI कडून स्वयंचलित नकार नाही",
        description:
          "AI केवळ वर्गीकरण व मसुदा तयार करण्यात मदत करतो. स्कीमा व सर्व्हर धोरणानुसार AI कधीही तक्रार नाकारू किंवा बंद करू शकत नाही.",
        badge: "मानवी नियंत्रण",
      },
      {
        title: "नागरिक डेटा वेगळेपणा",
        description:
          "नागरिक फक्त स्वतःच्या तक्रारी व चॅट इतिहास पाहू शकतात. इतर नागरिकांच्या समान तक्रारी फक्त अधिकारी पोर्टलमध्ये दिसतात.",
        badge: "मर्यादित प्रवेश",
      },
      {
        title: "डिव्हाइस परवानग्यांवर पूर्ण ताबा",
        description:
          "कॅमेरा, GPS लोकेशन, मायक्रोफोन, सूचना आणि क्लिपबोर्ड 100% तुमच्या संमतीवर आधारित आहेत व सेटिंग्जमधून कधीही बंद/चालू करता येतात.",
        badge: "DPDP अनुरूप",
      },
    ],
    sections: {
      dataCollection: {
        shortLabel: "गोळा केलेला डेटा",
        title: "आम्ही कोणती माहिती गोळा करतो आणि का",
        subtitle:
          "आम्ही किमान डेटा संकलनाचे पालन करतो — नागरी समस्या सोडवण्यासाठी आवश्यक तेवढीच माहिती घेतली जाते.",
        colCategory: "डेटा प्रकार",
        colFields: "काय गोळा केले जाते",
        colPurpose: "नागरी उद्देश",
        colStorage: "साठवणूक",
        mobileFieldsLabel: "तपशील:",
        mobileWhyLabel: "उद्देश:",
        rows: [
          {
            category: "खाते ओळख",
            fields: "नाव, ईमेल पत्ता, Firebase UID",
            purpose:
              "नागरिकाची ओळख पडताळणे, बनावट स्पॅम रोखणे आणि तिकीट फक्त तुमच्या खात्याशी जोडणे.",
            storage: "Firebase Auth + PostgreSQL",
          },
          {
            category: "तक्रार तपशील",
            fields: "शीर्षक, प्रवर्ग, प्राधान्य, वर्णन, प्रभाग, खूण, पुरावा फाइल तपशील",
            purpose:
              "तक्रार योग्य महापालिका विभागाकडे पाठवणे आणि निराकरणाचा मागोवा ठेवणे.",
            storage: "PostgreSQL (Prisma ORM)",
          },
          {
            category: "ठिकाण व निर्देशांक",
            fields: "रस्त्याचा पत्ता, जवळचा प्रभाग, ऐच्छिक GPS पिन (lat/lng)",
            purpose:
              "प्रत्यक्ष पाहणी आणि प्रभाग हॉटस्पॉट विश्लेषणासाठी समस्येचे अचूक ठिकाण नोंदवणे.",
            storage: "संमती-आधारित · AI साठी लपवलेले",
          },
          {
            category: "AI चॅट सत्रे",
            fields: "मार्गदर्शित संभाषणाचे संदेश, मसुदा स्थिती, निवडलेली भाषा (EN/HI/MR)",
            purpose:
              "तुम्हाला तुमचे संभाषण कधीही पुन्हा उघडता, नाव बदलता किंवा हटवता यावे म्हणून.",
            storage: "PostgreSQL (AiChatSession)",
          },
          {
            category: "पसंती आणि अलर्ट्स",
            fields: "थीम, भाषा, सूचना टॉगल आणि परवानगी प्राधान्ये",
            purpose:
              "तुमच्या डिव्हाइसवर भाषा, डार्क/लाइट मोड आणि सूचना सेटिंग्ज जतन ठेवणे.",
            storage: "ब्राउझर लोकल स्टोरेज",
          },
        ],
      },
      aiEthics: {
        shortLabel: "AI व PII नैतिकता",
        title: "AI पारदर्शकता, PII संरक्षण आणि RAG नैतिकता",
        subtitle:
          "नागरिकांच्या गोपनीयतेचे रक्षण करून NEXTCIV मध्ये Gemini AI आणि pgvector RAG सुरक्षितपणे कसे वापरले जातात.",
        cards: [
          {
            title: "AI व TTS पूर्वी बहुभाषिक PII रेडॅक्शन",
            body: "असंवेदनशील मजकूर Gemini किंवा Edge Neural TTS कडे जाण्यापूर्वी सर्व्हर देवनागरी अंक (०–९) सामान्य करून ईमेल, PAN, फोन, आधार क्रमांक, स्वतः सांगितलेली नावे (इंग्रजी/हिंदी/मराठी) आणि GPS निर्देशांक लपवतो. संवेदनशील किंवा आणीबाणीच्या तक्रारी व फोटो बाह्य AI किंवा एम्बेडिंगकडे कधीही पाठवले जात नाहीत.",
          },
          {
            title: "प्रॉम्प्ट-इंजेक्शन संरक्षण",
            body: "नागरिकांचा मजकूर सुरक्षित <citizen_data> सीमेमध्ये पाठवला जातो, ज्यामुळे कोणताही अवांछित इनपुट सिस्टमचे सुरक्षा नियम किंवा JSON धोरण बदलू शकत नाही.",
          },
          {
            title: "स्वयंचलित नकार नाही",
            body: "आमच्या AI आउटपुट स्कीमामध्ये तक्रार नाकारण्याचा किंवा बंद करण्याचा पर्यायच नाही, आणि सर्व्हर पॉलिसी गेट canRejectOrClose = false लागू करतो. अंतिम निर्णय फक्त मानवी अधिकारी घेतात.",
          },
          {
            title: "RAG समान प्रकरणे (कधीही आपोआप मर्ज नाहीत)",
            body: "PostgreSQL + pgvector आधारित समान-प्रकरण शोध फक्त अधिकाऱ्यांच्या मदतीसाठी आहे. प्रत्येक नागरिकाचा स्वतंत्र तक्रार ID (उदा. MH-NAN-VIS-2026-A7K2) कायम राहतो व तक्रारी कधीही परस्पर मर्ज किंवा हटवल्या जात नाहीत.",
          },
        ],
      },
      securityControls: {
        shortLabel: "सुरक्षा उपाय",
        title: "सुरक्षा रचना आणि तांत्रिक संरक्षणे",
        subtitle:
          "प्रत्येक API, डेटाबेस क्वेरी आणि ब्राउझर सत्राच्या रक्षणासाठी बहुस्तरीय सुरक्षा.",
        items: [
          {
            title: "मजबूत HTTP सुरक्षा हेडर्स",
            detail:
              "X-Frame-Options: DENY (क्लिकजॅकिंग संरक्षण), X-Content-Type-Options: nosniff, Referrer-Policy, COOP आणि कडक Permissions-Policy.",
          },
          {
            title: "प्रति-IP रेट लिमिटिंग",
            detail:
              "PostgreSQL, Gemini AI आणि लोकेशन API ला गैरवापर किंवा फ्लडिंगपासून वाचवण्यासाठी HTTP 429 + Retry-After मर्यादा.",
          },
          {
            title: "कडक स्कीमा पडताळणी व पेलोड मर्यादा",
            detail:
              "प्रत्येक API मध्ये .strict() Zod पडताळणी, पेलोड आकार मर्यादा (413), कंट्रोल-कॅरेक्टर फिल्टर आणि रूट-ID रेगेक्स तपासणी.",
          },
          {
            title: "SQL इंजेक्शन प्रतिबंध",
            detail:
              "सर्व डेटाबेस व pgvector क्वेरी पॅरामीटराइज्ड Prisma ORM द्वारे चालतात — कोणतीही असुरक्षित रॉ SQL स्ट्रिंग नाही.",
          },
          {
            title: "तक्रार नोंदवण्यासाठी अनिवार्य लॉगिन",
            detail:
              "लॉगिनशिवाय तक्रार नोंदवता येत नाही — UI, क्लायंट आणि बॅकएंड API (401 Unauthorized) तिन्ही स्तरांवर तपासणी.",
          },
          {
            title: "नो-कॅश API आणि सीक्रेट सुरक्षा",
            detail:
              "संवेदनशील API वर Cache-Control: no-store लागू आहे. डेटाबेस पासवर्ड व AI कीज फक्त सर्व्हरच्या .env फाईलमध्ये सुरक्षित राहतात व कधीही लॉग होत नाहीत.",
          },
        ],
      },
      citizenRights: {
        shortLabel: "नागरिक हक्क",
        title: "नागरिक हक्क आणि डेटा मालकी",
        subtitle: "भारताच्या डिजिटल वैयक्तिक डेटा संरक्षण (DPDP) कायदा, 2023 वर आधारित.",
        cards: [
          {
            title: "प्रवेश व ट्रॅकिंगचा हक्क",
            body: "तुम्ही नोंदवलेली प्रत्येक तक्रार, तिचा प्रगती टप्पा आणि स्वतंत्र तिकीट क्रमांकाद्वारे थेट स्थिती कधीही पहा.",
          },
          {
            title: "दुरुस्ती, हटवणे व मागे घेण्याचा (Withdrawn) हक्क",
            body: "सबमिट करण्यापूर्वी AI तपशील बदला. प्रलंबित (Pending) व न जोडलेल्या तक्रारी किंवा चॅट कायमचे हटवता येतात; कार्यवाही सुरू झाल्यावर किंवा घटनेशी जोडल्यावर तक्रार 'मागे घेतले' (Withdrawn) म्हणून चिन्हांकित होते जेणेकरून धोरण निर्णय व ऑडिट नोंदी जतन राहतील.",
          },
          {
            title: "संमती मागे घेण्याचा हक्क",
            body: "कॅमेरा, GPS लोकेशन, मायक्रोफोन, सूचना किंवा क्लिपबोर्डची परवानगी कधीही बंद किंवा चालू करा:",
            linkText: "सेटिंग्ज → डिव्हाइस परवानग्या",
          },
          {
            title: "बहुभाषिक स्पष्टतेचा हक्क",
            body: "इंग्रजी, हिंदी किंवा मराठीत सहज तक्रार नोंदवा आणि ट्रॅक करा — आवाज आणि मार्गदर्शित AI मदतीसह.",
          },
        ],
      },
      emergencyProtocol: {
        shortLabel: "आणीबाणी व 112",
        title: "आणीबाणी आणि संवेदनशील प्रकरण धोरण",
        subtitle: "AI ऑफलाइन असले तरी सर्व्हर-साइड सुरक्षा नियम नागरिकांचे रक्षण करतात.",
        alertTitle: "जीवघेणी आणीबाणी → ताबडतोब 112 वर कॉल करा",
        alertBody:
          "NEXTCIV आग, उघड्या विजेच्या तारा/धक्का, गंभीर दुखापत किंवा हिंसाचार याची ओळख LLM चालण्यापूर्वीच बहुभाषिक नियमांद्वारे (इंग्रजी, हिंदी, मराठी) करतो — ताबडतोब 112 कॉल बटण दाखवतो आणि प्राधान्य क्रिटिकल (Critical) करतो.",
        sensitiveNote:
          "छळ, भ्रष्टाचार, बालसुरक्षा, गॅस गळती, इमारत धोका किंवा वैद्यकीय संकट यासंबंधीच्या तक्रारी बाह्य Gemini चॅट/एम्बेडिंग, Resend ईमेल आणि वेबहुकपासून पूर्णपणे रोखल्या जातात; अधिकारी नकाशावर ठिकाण तालुका स्तरावर मर्यादित ठेवले जाते व फोटो EXIF GPS/नाव काढून टाकले जाते.",
      },
      retentionNever: {
        shortLabel: "कठोर मर्यादा",
        title: "डेटा किमानीकरण आणि आम्ही कधीही काय करत नाही",
        subtitle: "सार्वजनिक नागरी विश्वासासाठी अटळ नियम.",
        rules: [
          "नागरिकांच्या तक्रारी, ठिकाणे किंवा संपर्क माहिती कधीही विकली, भाड्याने दिली किंवा व्यापारीकरणासाठी वापरली जात नाही.",
          "कोणतेही तृतीय-पक्ष जाहिरात ट्रॅकर्स, प्रोफाइलिंग किंवा क्रॉस-साइट जाहिरात पिक्सेल चालवले जात नाहीत.",
          "मूळ आधार क्रमांक, मोबाईल नंबर, ईमेल किंवा अचूक GPS निर्देशांक कधीही बाह्य AI मॉडेलकडे पाठवले जात नाहीत.",
          "मानवी अधिकाऱ्यांच्या तपासणीशिवाय AI ला कधीही तक्रार नाकारण्याची किंवा बंद करण्याची परवानगी नाही.",
          "नागरिक API प्रतिसादांमध्ये कधीही इतर नागरिकांचे तक्रार क्रमांक किंवा शीर्षके उघड केली जात नाहीत.",
          "संवेदनशील तक्रार API डेटा कधीही सामायिक ब्राउझर किंवा प्रॉक्सी कॅशमध्ये जतन केला जात नाही.",
        ],
      },
      governanceRoadmap: {
        shortLabel: "प्रशासन व रोडमॅप",
        title: "HackFusion 4 पारदर्शकता आणि महापालिका उत्पादन रोडमॅप",
        subtitle:
          "आज काय थेट कार्यरत आहे आणि मोठ्या शहर-स्तरीय वापरासाठी पुढील सुरक्षा पावले काय आहेत.",
        liveHeading: "या HackFusion 4 आवृत्तीत थेट कार्यरत",
        livePoints: [
          "थेट PostgreSQL 19 + pgvector 768-डायमेंशन RAG शोध",
          "आवृत्ती-आधारित महापालिका धोरण डेटासेट आणि ऑडिट नोंदी",
          "Firebase Auth + तक्रार नोंदणीसाठी अनिवार्य लॉगिन",
          "सर्व्हर-साइड PII रेडॅक्शनसह थेट Gemini AI सहाय्यक",
          "Nominatim रिव्हर्स जिओकोडिंगसह स्मार्ट ऑटो-लोकेशन",
        ],
        roadmapHeading: "महापालिका उत्पादन सुरक्षा रोडमॅप",
        roadmapPoints: [
          "Firebase Admin SDK सर्व्हर-साइड JWT आणि अधिकारी RBAC पडताळणी",
          "फोटो पुराव्यासाठी एन्क्रिप्टेड क्लाउड स्टोरेज (S3/GCS) व अँटीव्हायरस स्कॅन",
          "डिस्ट्रिब्युटेड Redis रेट लिमिटिंग आणि WAF DDoS संरक्षण",
          "स्वयंचलित डेटा रिटेन्शन व CERT-In अनुरूप ऑडिट एक्सपोर्ट",
          "अधिकृत महापालिका तक्रार अधिकारी संपर्क व SLA वेबहुक एकीकरण",
        ],
        footerPrompt:
          "तुमच्या डेटाच्या सुरक्षिततेबद्दल काही प्रश्न आहेत? तुम्ही कधीही तुमच्या डिव्हाइस परवानग्या तपासू शकता.",
        openSettingsBtn: "सेटिंग्ज उघडा",
        submitComplaintBtn: "तक्रार नोंदवा",
      },
    },
  },
};
