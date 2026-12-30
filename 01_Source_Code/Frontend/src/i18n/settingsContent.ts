import type { Locale } from "@/i18n/config";

export interface SettingsPageCopy {
  statusPills: {
    granted: string;
    denied: string;
    unsupported: string;
    checking: string;
    prompt: string;
  };
  tabs: {
    permissionsLabel: string;
    permissionsSub: (enabled: number, total: number) => string;
    appearanceLabel: string;
    preferencesLabel: string;
    preferencesSub: string;
    accountLabel: string;
    accountSignedIn: string;
    accountGuest: string;
  };
  toasts: {
    prefSaved: string;
    permsRefreshed: string;
    themeSwitched: (label: string) => string;
    langUpdated: (label: string) => string;
    notifsCleared: string;
    dataReset: string;
    permTurnedOff: (title: string) => string;
    permEnabled: (title: string) => string;
  };
  permissionsSection: {
    heading: string;
    subheading: string;
    refreshBtn: string;
    usedInLabel: string;
    feedbackDisabled: (title: string) => string;
    feedbackEnabled: (title: string) => string;
    feedbackCameraGranted: string;
    feedbackMicGranted: string;
    feedbackLocGranted: string;
    feedbackNotifGranted: string;
    feedbackNotifDenied: string;
    feedbackClipboardGranted: string;
    feedbackBlocked: string;
    items: {
      camera: { title: string; description: string; usedIn: string };
      location: { title: string; description: string; usedIn: string };
      notifications: { title: string; description: string; usedIn: string };
      microphone: { title: string; description: string; usedIn: string };
      clipboard: { title: string; description: string; usedIn: string };
    };
  };
  preferencesSection: {
    notifHeading: string;
    notifSubheading: string;
    statusAlertsLabel: string;
    statusAlertsDesc: string;
    incidentAlertsLabel: string;
    incidentAlertsDesc: string;
    verificationRemindersLabel: string;
    verificationRemindersDesc: string;
    defaultsHeading: string;
    defaultsSubheading: string;
    rememberWardLabel: string;
    rememberWardDesc: string;
    defaultWardLabel: string;
    defaultWardDesc: string;
    hideNameLabel: string;
    hideNameDesc: string;
  };
  accountSection: {
    heading: string;
    subheading: string;
    signedInFallback: string;
    notSignedIn: string;
    signInHint: string;
    manageAccountBtn: string;
    signInBtn: string;
    logoutBtn: string;
    localDataHeading: string;
    localDataSubheading: string;
    submittedComplaintsLabel: string;
    savedNotificationsLabel: string;
    clearNotificationsBtn: string;
    resetLocalDataBtn: string;
    resetDialogTitle: string;
    resetDialogDesc: string;
    cancelBtn: string;
    resetConfirmBtn: string;
  };
}

export const SETTINGS_CONTENT: Record<Locale, SettingsPageCopy> = {
  en: {
    statusPills: {
      granted: "Allowed",
      denied: "Blocked",
      unsupported: "Unsupported",
      checking: "Checking...",
      prompt: "Not Asked",
    },
    tabs: {
      permissionsLabel: "Device Permissions",
      permissionsSub: (enabled, total) => `${enabled}/${total} enabled`,
      appearanceLabel: "Appearance & Language",
      preferencesLabel: "Alerts & Defaults",
      preferencesSub: "Notifications & ward",
      accountLabel: "Account & Data",
      accountSignedIn: "Signed in",
      accountGuest: "Guest session",
    },
    toasts: {
      prefSaved: "Preference saved",
      permsRefreshed: "Permission statuses refreshed",
      themeSwitched: (label) => `Theme switched to ${label}`,
      langUpdated: (label) => `Language updated to ${label}`,
      notifsCleared: "All notifications cleared",
      dataReset: "Local notifications & preferences reset",
      permTurnedOff: (title) => `${title} turned off`,
      permEnabled: (title) => `${title} enabled`,
    },
    permissionsSection: {
      heading: "Device & Browser Permissions",
      subheading:
        "Manage camera, GPS location, notifications, microphone, and clipboard access for NEXTCIV.",
      refreshBtn: "Refresh Status",
      usedInLabel: "Used in:",
      feedbackDisabled: (title) =>
        `${title} turned off in NEXTCIV. To also revoke browser-level permission, update it in your browser's address bar site settings.`,
      feedbackEnabled: (title) => `${title} enabled for NEXTCIV.`,
      feedbackCameraGranted: "Camera access granted for civic evidence photos.",
      feedbackMicGranted: "Microphone access granted for voice reporting.",
      feedbackLocGranted: "Location access granted for complaint GPS pinning.",
      feedbackNotifGranted: "Browser notifications enabled for complaint updates.",
      feedbackNotifDenied: "Notification permission was not granted.",
      feedbackClipboardGranted: "Clipboard access verified for Ticket ID copy.",
      feedbackBlocked:
        "Permission was blocked or dismissed. You can allow it anytime from your browser's address bar lock/site settings icon.",
      items: {
        camera: {
          title: "Camera Access",
          description:
            "Capture live photos of potholes, broken streetlights, or civic issues directly while filing a complaint.",
          usedIn: "Submit Complaint",
        },
        location: {
          title: "Location (GPS)",
          description:
            "Automatically detect your coordinates and pin the exact spot on the ward map.",
          usedIn: "Submit Complaint · Map",
        },
        notifications: {
          title: "Browser Notifications",
          description:
            "Receive instant alerts when your complaint is registered, assigned, or resolved.",
          usedIn: "Notifications · Track",
        },
        microphone: {
          title: "Microphone Access",
          description:
            "Enable voice-assisted complaint description input in English, Hindi, or Marathi.",
          usedIn: "Voice Input (Ready)",
        },
        clipboard: {
          title: "Clipboard Copy",
          description:
            "One-click copy for generated Complaint Ticket IDs and shareable tracking links.",
          usedIn: "Submit · Track Complaint",
        },
      },
    },
    preferencesSection: {
      notifHeading: "Notification Preferences",
      notifSubheading: "Choose which grievance updates appear in your Notifications center.",
      statusAlertsLabel: "Complaint Status Updates",
      statusAlertsDesc: "Notify me when a complaint is registered, assigned, or resolved.",
      incidentAlertsLabel: "Community Incident Alerts",
      incidentAlertsDesc:
        "Alert me when similar complaints in my ward are grouped into an incident.",
      verificationRemindersLabel: "Resolution Verification Reminders",
      verificationRemindersDesc:
        "Remind me to confirm whether field work actually fixed the issue.",
      defaultsHeading: "Grievance & Privacy Defaults",
      defaultsSubheading: "Speed up complaint filing and control what appears publicly.",
      rememberWardLabel: "Remember Default Ward",
      rememberWardDesc: "Keep your primary ward selected for faster complaint submission.",
      defaultWardLabel: "Default Ward",
      defaultWardDesc: "Used as your home ward for community alerts and quick reporting.",
      hideNameLabel: "Hide My Name on Public Summaries",
      hideNameDesc: "Show only your Complaint Ticket ID on shared ward hotspot views.",
    },
    accountSection: {
      heading: "Account & Session",
      subheading: "Connected via Firebase Authentication.",
      signedInFallback: "Signed-in Citizen",
      notSignedIn: "Not signed in",
      signInHint: "Sign in with Google or Email to link your complaints.",
      manageAccountBtn: "Manage Account",
      signInBtn: "Sign In / Sign Up",
      logoutBtn: "Logout",
      localDataHeading: "Local Data & Storage",
      localDataSubheading: "Clear notifications and settings saved on this device.",
      submittedComplaintsLabel: "Submitted Complaints",
      savedNotificationsLabel: "Saved Notifications",
      clearNotificationsBtn: "Clear Notifications",
      resetLocalDataBtn: "Reset Local Data",
      resetDialogTitle: "Reset Local Data?",
      resetDialogDesc:
        "This will remove locally saved notifications and custom preferences on this browser.",
      cancelBtn: "Cancel",
      resetConfirmBtn: "Reset Everything",
    },
  },

  hi: {
    statusPills: {
      granted: "अनुमति प्राप्त",
      denied: "अवरुद्ध",
      unsupported: "समर्थित नहीं",
      checking: "जाँच हो रही है...",
      prompt: "पूछा नहीं गया",
    },
    tabs: {
      permissionsLabel: "डिवाइस अनुमतियाँ",
      permissionsSub: (enabled, total) => `${enabled}/${total} चालू`,
      appearanceLabel: "रूप और भाषा",
      preferencesLabel: "अलर्ट और प्राथमिकताएँ",
      preferencesSub: "सूचनाएँ और वार्ड",
      accountLabel: "खाता और डेटा",
      accountSignedIn: "साइन इन है",
      accountGuest: "अतिथि सत्र",
    },
    toasts: {
      prefSaved: "प्राथमिकता सहेजी गई",
      permsRefreshed: "अनुमति स्थिति रीफ़्रेश की गई",
      themeSwitched: (label) => `थीम बदलकर ${label} की गई`,
      langUpdated: (label) => `भाषा बदलकर ${label} की गई`,
      notifsCleared: "सभी सूचनाएँ साफ़ कर दी गईं",
      dataReset: "स्थानीय सूचनाएँ और प्राथमिकताएँ रीसेट हो गईं",
      permTurnedOff: (title) => `${title} बंद किया गया`,
      permEnabled: (title) => `${title} चालू किया गया`,
    },
    permissionsSection: {
      heading: "डिवाइस और ब्राउज़र अनुमतियाँ",
      subheading:
        "NEXTCIV के लिए कैमरा, GPS लोकेशन, सूचनाएँ, माइक्रोफ़ोन और क्लिपबोर्ड की अनुमति प्रबंधित करें।",
      refreshBtn: "स्थिति रीफ़्रेश करें",
      usedInLabel: "उपयोग:",
      feedbackDisabled: (title) =>
        `NEXTCIV में ${title} बंद कर दिया गया है। ब्राउज़र स्तर पर अनुमति हटाने के लिए एड्रेस बार की साइट सेटिंग्स से बदलें।`,
      feedbackEnabled: (title) => `NEXTCIV के लिए ${title} चालू कर दिया गया है।`,
      feedbackCameraGranted: "शिकायत के फ़ोटो प्रमाण के लिए कैमरा अनुमति मिल गई है।",
      feedbackMicGranted: "आवाज़ से शिकायत दर्ज करने के लिए माइक्रोफ़ोन अनुमति मिल गई है।",
      feedbackLocGranted: "शिकायत की सटीक GPS लोकेशन के लिए अनुमति मिल गई है।",
      feedbackNotifGranted: "शिकायत अपडेट के लिए ब्राउज़र सूचनाएँ चालू हो गई हैं।",
      feedbackNotifDenied: "सूचना की अनुमति नहीं दी गई।",
      feedbackClipboardGranted: "टिकट ID कॉपी करने के लिए क्लिपबोर्ड अनुमति सत्यापित है।",
      feedbackBlocked:
        "अनुमति अवरुद्ध या रद्द की गई। आप ब्राउज़र के एड्रेस बार के लॉक/सेटिंग्स आइकन से इसे कभी भी चालू कर सकते हैं।",
      items: {
        camera: {
          title: "कैमरा अनुमति",
          description:
            "शिकायत दर्ज करते समय गड्ढों, खराब स्ट्रीटलाइट या अन्य नागरिक समस्याओं की सीधी फ़ोटो खींचें।",
          usedIn: "शिकायत दर्ज करें",
        },
        location: {
          title: "लोकेशन (GPS)",
          description:
            "आपकी वर्तमान लोकेशन अपने-आप पहचानें और वार्ड मैप पर सटीक स्थान पिन करें।",
          usedIn: "शिकायत दर्ज करें · मैप",
        },
        notifications: {
          title: "ब्राउज़र सूचनाएँ",
          description:
            "आपकी शिकायत दर्ज, असाइन या हल होने पर तुरंत अलर्ट प्राप्त करें।",
          usedIn: "सूचनाएँ · ट्रैक करें",
        },
        microphone: {
          title: "माइक्रोफ़ोन अनुमति",
          description:
            "अंग्रेज़ी, हिंदी या मराठी में बोलकर शिकायत लिखने की सुविधा चालू करें।",
          usedIn: "वॉइस इनपुट (तैयार)",
        },
        clipboard: {
          title: "क्लिपबोर्ड कॉपी",
          description:
            "शिकायत टिकट ID और ट्रैकिंग लिंक को एक क्लिक में कॉपी करें।",
          usedIn: "शिकायत दर्ज · ट्रैक करें",
        },
      },
    },
    preferencesSection: {
      notifHeading: "सूचना प्राथमिकताएँ",
      notifSubheading: "चुनें कि आपके सूचना केंद्र में कौन-से अपडेट दिखाई दें।",
      statusAlertsLabel: "शिकायत स्थिति अपडेट",
      statusAlertsDesc: "शिकायत दर्ज, असाइन या हल होने पर मुझे सूचित करें।",
      incidentAlertsLabel: "सामुदायिक घटना अलर्ट",
      incidentAlertsDesc:
        "जब मेरे वार्ड की समान शिकायतों को एक घटना में जोड़ा जाए तो सूचित करें।",
      verificationRemindersLabel: "समाधान सत्यापन अनुस्मारक",
      verificationRemindersDesc:
        "यह पुष्टि करने के लिए याद दिलाएँ कि कार्य वास्तव में समस्या हल कर पाया या नहीं।",
      defaultsHeading: "शिकायत और गोपनीयता डिफ़ॉल्ट",
      defaultsSubheading: "शिकायत दर्ज करने की प्रक्रिया तेज़ करें और सार्वजनिक दृश्यता नियंत्रित करें।",
      rememberWardLabel: "डिफ़ॉल्ट वार्ड याद रखें",
      rememberWardDesc: "तेज़ शिकायत दर्ज करने के लिए अपना मुख्य वार्ड चयनित रखें।",
      defaultWardLabel: "डिफ़ॉल्ट वार्ड",
      defaultWardDesc: "सामुदायिक अलर्ट और त्वरित रिपोर्टिंग के लिए आपका होम वार्ड।",
      hideNameLabel: "सार्वजनिक सारांश में मेरा नाम छिपाएँ",
      hideNameDesc: "साझा वार्ड हॉटस्पॉट दृश्यों में केवल आपका शिकायत टिकट ID दिखाएँ।",
    },
    accountSection: {
      heading: "खाता और सत्र",
      subheading: "Firebase Authentication से जुड़ा हुआ।",
      signedInFallback: "साइन-इन नागरिक",
      notSignedIn: "साइन इन नहीं है",
      signInHint: "अपनी शिकायतें जोड़ने के लिए Google या ईमेल से साइन इन करें।",
      manageAccountBtn: "खाता प्रबंधित करें",
      signInBtn: "साइन इन / साइन अप",
      logoutBtn: "लॉगआउट",
      localDataHeading: "स्थानीय डेटा और स्टोरेज",
      localDataSubheading: "इस डिवाइस पर सहेजी गई सूचनाएँ और सेटिंग्स प्रबंधित करें।",
      submittedComplaintsLabel: "दर्ज की गई शिकायतें",
      savedNotificationsLabel: "सहेजी गई सूचनाएँ",
      clearNotificationsBtn: "सूचनाएँ साफ़ करें",
      resetLocalDataBtn: "स्थानीय डेटा रीसेट करें",
      resetDialogTitle: "स्थानीय डेटा रीसेट करें?",
      resetDialogDesc:
        "इससे इस ब्राउज़र में स्थानीय रूप से सहेजी गई सूचनाएँ और प्राथमिकताएँ हट जाएँगी।",
      cancelBtn: "रद्द करें",
      resetConfirmBtn: "सब कुछ रीसेट करें",
    },
  },

  mr: {
    statusPills: {
      granted: "परवानगी दिली",
      denied: "अवरोधित",
      unsupported: "असमर्थित",
      checking: "तपासत आहे...",
      prompt: "विचारले नाही",
    },
    tabs: {
      permissionsLabel: "डिव्हाइस परवानग्या",
      permissionsSub: (enabled, total) => `${enabled}/${total} सुरू`,
      appearanceLabel: "देखावा आणि भाषा",
      preferencesLabel: "अलर्ट्स आणि प्राधान्ये",
      preferencesSub: "सूचना आणि प्रभाग",
      accountLabel: "खाते आणि डेटा",
      accountSignedIn: "साइन इन आहे",
      accountGuest: "अतिथी सत्र",
    },
    toasts: {
      prefSaved: "प्राधान्य जतन केले",
      permsRefreshed: "परवानगी स्थिती रिफ्रेश केली",
      themeSwitched: (label) => `थीम ${label} वर बदलली`,
      langUpdated: (label) => `भाषा ${label} वर बदलली`,
      notifsCleared: "सर्व सूचना साफ केल्या",
      dataReset: "स्थानिक सूचना आणि प्राधान्ये रीसेट केली",
      permTurnedOff: (title) => `${title} बंद केले`,
      permEnabled: (title) => `${title} सुरू केले`,
    },
    permissionsSection: {
      heading: "डिव्हाइस आणि ब्राउझर परवानग्या",
      subheading:
        "NEXTCIV साठी कॅमेरा, GPS लोकेशन, सूचना, मायक्रोफोन आणि क्लिपबोर्ड परवानग्या व्यवस्थापित करा.",
      refreshBtn: "स्थिती रिफ्रेश करा",
      usedInLabel: "वापर:",
      feedbackDisabled: (title) =>
        `NEXTCIV मध्ये ${title} बंद केले आहे. ब्राउझर स्तरावर परवानगी काढण्यासाठी अ‍ॅड्रेस बारमधील साइट सेटिंग्ज बदला.`,
      feedbackEnabled: (title) => `NEXTCIV साठी ${title} सुरू केले आहे.`,
      feedbackCameraGranted: "तक्रारीच्या फोटो पुराव्यासाठी कॅमेरा परवानगी मिळाली.",
      feedbackMicGranted: "आवाजाने तक्रार नोंदवण्यासाठी मायक्रोफोन परवानगी मिळाली.",
      feedbackLocGranted: "तक्रारीच्या अचूक GPS लोकेशनसाठी परवानगी मिळाली.",
      feedbackNotifGranted: "तक्रार अपडेट्ससाठी ब्राउझर सूचना सुरू झाल्या.",
      feedbackNotifDenied: "सूचना परवानगी दिली गेली नाही.",
      feedbackClipboardGranted: "तिकीट क्रमांक कॉपी करण्यासाठी क्लिपबोर्ड परवानगी तपासली.",
      feedbackBlocked:
        "परवानगी नाकारली किंवा बंद केली आहे. ब्राउझरच्या अ‍ॅड्रेस बारमधील लॉक/सेटिंग्ज चिन्हावरून तुम्ही ती कधीही सुरू करू शकता.",
      items: {
        camera: {
          title: "कॅमेरा परवानगी",
          description:
            "तक्रार नोंदवताना खड्डे, बंद पथदिवे किंवा इतर नागरी समस्यांचे थेट फोटो काढा.",
          usedIn: "तक्रार नोंदवा",
        },
        location: {
          title: "लोकेशन (GPS)",
          description:
            "तुमचे सध्याचे ठिकाण आपोआप ओळखा आणि प्रभाग नकाशावर अचूक पिन करा.",
          usedIn: "तक्रार नोंदवा · नकाशा",
        },
        notifications: {
          title: "ब्राउझर सूचना",
          description:
            "तुमची तक्रार नोंदवली, नेमली किंवा सोडवली गेल्यावर तात्काळ सूचना मिळवा.",
          usedIn: "सूचना · ट्रॅक करा",
        },
        microphone: {
          title: "मायक्रोफोन परवानगी",
          description:
            "इंग्रजी, हिंदी किंवा मराठीत बोलून तक्रारीचे वर्णन नोंदवा.",
          usedIn: "व्हॉइस इनपुट (तयार)",
        },
        clipboard: {
          title: "क्लिपबोर्ड कॉपी",
          description:
            "तक्रार तिकीट क्रमांक आणि ट्रॅकिंग लिंक एका क्लिकमध्ये कॉपी करा.",
          usedIn: "तक्रार नोंदवा · ट्रॅक करा",
        },
      },
    },
    preferencesSection: {
      notifHeading: "सूचना प्राधान्ये",
      notifSubheading: "तुमच्या सूचना केंद्रात कोणते अपडेट्स दिसावेत ते निवडा.",
      statusAlertsLabel: "तक्रार स्थिती अपडेट्स",
      statusAlertsDesc: "तक्रार नोंदवली, नेमली किंवा सोडवली गेल्यावर मला कळवा.",
      incidentAlertsLabel: "सामुदायिक घटना अलर्ट्स",
      incidentAlertsDesc:
        "माझ्या प्रभागातील समान तक्रारी एका घटनेत एकत्र केल्यावर मला कळवा.",
      verificationRemindersLabel: "निराकरण पडताळणी स्मरणपत्रे",
      verificationRemindersDesc:
        "प्रत्यक्ष कामाने समस्या सुटली का हे तपासण्यासाठी मला आठवण करून द्या.",
      defaultsHeading: "तक्रार आणि गोपनीयता प्राधान्ये",
      defaultsSubheading: "तक्रार नोंदणी जलद करा आणि सार्वजनिक दृश्यता नियंत्रित करा.",
      rememberWardLabel: "डिफॉल्ट प्रभाग लक्षात ठेवा",
      rememberWardDesc: "जलद तक्रार नोंदवण्यासाठी तुमचा मुख्य प्रभाग निवडलेला ठेवा.",
      defaultWardLabel: "डिफॉल्ट प्रभाग",
      defaultWardDesc: "सामुदायिक सूचना आणि जलद तक्रारीसाठी तुमचा मुख्य प्रभाग.",
      hideNameLabel: "सार्वजनिक सारांशात माझे नाव लपवा",
      hideNameDesc: "सामायिक प्रभाग हॉटस्पॉट दृश्यांमध्ये फक्त तुमचा तिकीट क्रमांक दाखवा.",
    },
    accountSection: {
      heading: "खाते आणि सत्र",
      subheading: "Firebase Authentication द्वारे जोडलेले.",
      signedInFallback: "साइन-इन नागरिक",
      notSignedIn: "साइन इन केलेले नाही",
      signInHint: "तुमच्या तक्रारी जोडण्यासाठी Google किंवा ईमेलने साइन इन करा.",
      manageAccountBtn: "खाते व्यवस्थापित करा",
      signInBtn: "साइन इन / साइन अप",
      logoutBtn: "लॉगआउट",
      localDataHeading: "स्थानिक डेटा आणि स्टोरेज",
      localDataSubheading: "या डिव्हाइसवर जतन केलेल्या सूचना आणि सेटिंग्ज व्यवस्थापित करा.",
      submittedComplaintsLabel: "नोंदवलेल्या तक्रारी",
      savedNotificationsLabel: "जतन केलेल्या सूचना",
      clearNotificationsBtn: "सूचना साफ करा",
      resetLocalDataBtn: "स्थानिक डेटा रीसेट करा",
      resetDialogTitle: "स्थानिक डेटा रीसेट करायचा का?",
      resetDialogDesc:
        "यामुळे या ब्राउझरमध्ये स्थानिक पातळीवर जतन केलेल्या सूचना आणि प्राधान्ये हटवली जातील.",
      cancelBtn: "रद्द करा",
      resetConfirmBtn: "सर्व रीसेट करा",
    },
  },
};
