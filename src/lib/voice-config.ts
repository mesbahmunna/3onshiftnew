export type LiveVoiceId =
  | "quartz"
  | "ripple"
  | "coral"
  | "cedar"
  | "sage"
  | "ballad"
  | "alloy"
  | "echo"
  | "shimmer"
  | "ash"
  | "verse"
  | "nira";

export type VoiceOption = {
  id: LiveVoiceId;
  label: string;
  gender: "feminine" | "masculine";
  twilioVoice: string;
};

export type LanguageAccentOption = {
  code: string;
  label: string;
  instructionName: string;
  twilioLanguage: string;
  twilioTranscription: string;
  voices: VoiceOption[];
};

export const VOICE_LANGUAGES: LanguageAccentOption[] = [
  {
    code: "en-AU",
    label: "English — Australian",
    instructionName: "Australian English",
    twilioLanguage: "en-AU",
    twilioTranscription: "en-AU",
    voices: [
      {
        id: "quartz",
        label: "Quartz — Female (Australian)",
        gender: "feminine",
        twilioVoice: "en-AU-Chirp3-HD-Aoede",
      },
      {
        id: "ripple",
        label: "Ripple — Male (Australian)",
        gender: "masculine",
        twilioVoice: "en-AU-Chirp3-HD-Charon",
      },
      {
        id: "coral",
        label: "Coral — Warm Female (Australian)",
        gender: "feminine",
        twilioVoice: "en-AU-Chirp3-HD-Leda",
      },
      {
        id: "cedar",
        label: "Cedar — Calm Male (Australian)",
        gender: "masculine",
        twilioVoice: "en-AU-Chirp3-HD-Orus",
      },
    ],
  },
  {
    code: "en-GB",
    label: "English — British",
    instructionName: "British English",
    twilioLanguage: "en-GB",
    twilioTranscription: "en-GB",
    voices: [
      {
        id: "sage",
        label: "Sage — Female (British)",
        gender: "feminine",
        twilioVoice: "en-GB-Chirp3-HD-Aoede",
      },
      {
        id: "ballad",
        label: "Ballad — Male (British)",
        gender: "masculine",
        twilioVoice: "en-GB-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "en-US",
    label: "English — American",
    instructionName: "American English",
    twilioLanguage: "en-US",
    twilioTranscription: "en-US",
    voices: [
      {
        id: "alloy",
        label: "Alloy — Female (American)",
        gender: "feminine",
        twilioVoice: "en-US-Chirp3-HD-Aoede",
      },
      {
        id: "echo",
        label: "Echo — Male (American)",
        gender: "masculine",
        twilioVoice: "en-US-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "en-IN",
    label: "English — Indian",
    instructionName: "Indian English",
    twilioLanguage: "en-IN",
    twilioTranscription: "en-IN",
    voices: [
      {
        id: "shimmer",
        label: "Shimmer — Female (Indian English)",
        gender: "feminine",
        twilioVoice: "en-IN-Chirp3-HD-Aoede",
      },
      {
        id: "ash",
        label: "Ash — Male (Indian English)",
        gender: "masculine",
        twilioVoice: "en-IN-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "zh-CN",
    label: "Mandarin Chinese (中文)",
    instructionName: "Mandarin Chinese",
    twilioLanguage: "cmn-CN",
    twilioTranscription: "zh-CN",
    voices: [
      {
        id: "coral",
        label: "Coral — Female (Mandarin)",
        gender: "feminine",
        twilioVoice: "cmn-CN-Chirp3-HD-Aoede",
      },
      {
        id: "echo",
        label: "Echo — Male (Mandarin)",
        gender: "masculine",
        twilioVoice: "cmn-CN-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "it-IT",
    label: "Italian (Italiano)",
    instructionName: "Italian",
    twilioLanguage: "it-IT",
    twilioTranscription: "it-IT",
    voices: [
      {
        id: "sage",
        label: "Sage — Female (Italian)",
        gender: "feminine",
        twilioVoice: "it-IT-Chirp3-HD-Aoede",
      },
      {
        id: "verse",
        label: "Verse — Male (Italian)",
        gender: "masculine",
        twilioVoice: "it-IT-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "es-ES",
    label: "Spanish (Español)",
    instructionName: "Spanish",
    twilioLanguage: "es-ES",
    twilioTranscription: "es-ES",
    voices: [
      {
        id: "coral",
        label: "Coral — Female (Spanish)",
        gender: "feminine",
        twilioVoice: "es-ES-Chirp3-HD-Aoede",
      },
      {
        id: "ballad",
        label: "Ballad — Male (Spanish)",
        gender: "masculine",
        twilioVoice: "es-ES-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "fr-FR",
    label: "French (Français)",
    instructionName: "French",
    twilioLanguage: "fr-FR",
    twilioTranscription: "fr-FR",
    voices: [
      {
        id: "shimmer",
        label: "Shimmer — Female (French)",
        gender: "feminine",
        twilioVoice: "fr-FR-Chirp3-HD-Aoede",
      },
      {
        id: "ash",
        label: "Ash — Male (French)",
        gender: "masculine",
        twilioVoice: "fr-FR-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "ar-XA",
    label: "Arabic (العربية)",
    instructionName: "Arabic",
    twilioLanguage: "ar-XA",
    twilioTranscription: "ar-SA",
    voices: [
      {
        id: "nira",
        label: "Nira — Female (Arabic)",
        gender: "feminine",
        twilioVoice: "ar-XA-Chirp3-HD-Aoede",
      },
      {
        id: "cedar",
        label: "Cedar — Male (Arabic)",
        gender: "masculine",
        twilioVoice: "ar-XA-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "vi-VN",
    label: "Vietnamese (Tiếng Việt)",
    instructionName: "Vietnamese",
    twilioLanguage: "vi-VN",
    twilioTranscription: "vi-VN",
    voices: [
      {
        id: "coral",
        label: "Coral — Female (Vietnamese)",
        gender: "feminine",
        twilioVoice: "vi-VN-Chirp3-HD-Aoede",
      },
      {
        id: "echo",
        label: "Echo — Male (Vietnamese)",
        gender: "masculine",
        twilioVoice: "vi-VN-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "hi-IN",
    label: "Hindi (हिन्दी)",
    instructionName: "Hindi",
    twilioLanguage: "hi-IN",
    twilioTranscription: "hi-IN",
    voices: [
      {
        id: "shimmer",
        label: "Shimmer — Female (Hindi)",
        gender: "feminine",
        twilioVoice: "hi-IN-Chirp3-HD-Aoede",
      },
      {
        id: "ash",
        label: "Ash — Male (Hindi)",
        gender: "masculine",
        twilioVoice: "hi-IN-Chirp3-HD-Charon",
      },
    ],
  },
  {
    code: "bn-IN",
    label: "Bengali (বাংলা)",
    instructionName: "Bengali",
    twilioLanguage: "bn-IN",
    twilioTranscription: "bn-IN",
    voices: [
      {
        id: "coral",
        label: "Coral — Female (Bengali)",
        gender: "feminine",
        twilioVoice: "bn-IN-Chirp3-HD-Aoede",
      },
      {
        id: "echo",
        label: "Echo — Male (Bengali)",
        gender: "masculine",
        twilioVoice: "bn-IN-Chirp3-HD-Charon",
      },
    ],
  },
];

export type ResolvedVoiceConfig = {
  languageCode: string;
  languageLabel: string;
  instructionName: string;
  twilioLanguage: string;
  twilioTranscription: string;
  liveVoice: LiveVoiceId;
  twilioVoice: string;
  autoSwitchLanguage: boolean;
};

/**
 * Parses `restaurants.voice` cleanly while staying backwards-compatible with
 * legacy `"quartz"` and `"ripple"` values.
 * Encoded format: `"<languageCode>:<voiceId>"` or `"<languageCode>:<voiceId>:fixed"`.
 */
export function resolveVoiceConfig(raw?: string | null): ResolvedVoiceConfig {
  const value = raw?.trim() || "quartz";
  const defaultLang = VOICE_LANGUAGES[0]!;

  if (value === "quartz" || value === "ripple") {
    const picked = defaultLang.voices.find((v) => v.id === value) ?? defaultLang.voices[0]!;
    return {
      languageCode: defaultLang.code,
      languageLabel: defaultLang.label,
      instructionName: defaultLang.instructionName,
      twilioLanguage: defaultLang.twilioLanguage,
      twilioTranscription: defaultLang.twilioTranscription,
      liveVoice: picked.id,
      twilioVoice: picked.twilioVoice,
      autoSwitchLanguage: true,
    };
  }

  const [rawLang, rawVoice, rawMode] = value.split(":");
  const lang = VOICE_LANGUAGES.find((l) => l.code === rawLang) ?? defaultLang;
  const voice = lang.voices.find((v) => v.id === rawVoice) ?? lang.voices[0]!;

  return {
    languageCode: lang.code,
    languageLabel: lang.label,
    instructionName: lang.instructionName,
    twilioLanguage: lang.twilioLanguage,
    twilioTranscription: lang.twilioTranscription,
    liveVoice: voice.id,
    twilioVoice: voice.twilioVoice,
    autoSwitchLanguage: rawMode !== "fixed",
  };
}

/**
 * Amazon Polly Neural voices the phone provider lists for ConversationRelay, by language and gender.
 * A missing entry (for example masculine Australian English, Arabic, Vietnamese, Bengali) keeps the Google voice.
 */
const ECONOMY_PHONE_VOICES: Record<string, Partial<Record<VoiceOption["gender"], string>>> = {
  "en-AU": { feminine: "Olivia-Neural" },
  "en-GB": { feminine: "Amy-Neural", masculine: "Arthur-Neural" },
  "en-US": { feminine: "Joanna-Neural", masculine: "Matthew-Neural" },
  "en-IN": { feminine: "Kajal-Neural" },
  "zh-CN": { feminine: "Zhiyu-Neural" },
  "it-IT": { feminine: "Bianca-Neural", masculine: "Adriano-Neural" },
  "es-ES": { feminine: "Lucia-Neural", masculine: "Sergio-Neural" },
  "fr-FR": { feminine: "Lea-Neural", masculine: "Remi-Neural" },
  "hi-IN": { feminine: "Kajal-Neural" },
};

export type PhoneVoice = { ttsProvider: "google" | "Amazon"; voice: string };

/** The provider and voice a phone call speaks with for one language, given the restaurant's call quality. */
export function phoneVoiceFor(
  languageCode: string,
  voiceId: string | null | undefined,
  callQuality: "premium" | "economy" | "live",
): PhoneVoice {
  const lang = VOICE_LANGUAGES.find((l) => l.code === languageCode) ?? VOICE_LANGUAGES[0]!;
  const option = lang.voices.find((v) => v.id === voiceId) ?? lang.voices[0]!;
  const economy = callQuality === "economy" ? ECONOMY_PHONE_VOICES[lang.code]?.[option.gender] : undefined;
  return economy
    ? { ttsProvider: "Amazon", voice: economy }
    : { ttsProvider: "google", voice: option.twilioVoice };
}

export function encodeVoiceSetting(input: {
  languageCode: string;
  voiceId: string;
  autoSwitchLanguage: boolean;
}): string {
  const lang = VOICE_LANGUAGES.find((l) => l.code === input.languageCode) ?? VOICE_LANGUAGES[0]!;
  const voice = lang.voices.find((v) => v.id === input.voiceId) ?? lang.voices[0]!;
  return input.autoSwitchLanguage ? `${lang.code}:${voice.id}` : `${lang.code}:${voice.id}:fixed`;
}

export function isValidVoiceSetting(raw: string): boolean {
  if (raw === "quartz" || raw === "ripple") return true;
  const parts = raw.split(":");
  if (parts.length < 2 || parts.length > 3) return false;
  const [langCode, voiceId, mode] = parts;
  if (mode !== undefined && mode !== "fixed" && mode !== "auto") return false;
  const lang = VOICE_LANGUAGES.find((l) => l.code === langCode);
  return Boolean(lang && lang.voices.some((v) => v.id === voiceId));
}

export function findLanguageOption(codeOrName: string): LanguageAccentOption | null {
  const norm = codeOrName.trim().toLowerCase();
  return (
    VOICE_LANGUAGES.find(
      (l) =>
        l.code.toLowerCase() === norm ||
        l.twilioLanguage.toLowerCase() === norm ||
        l.instructionName.toLowerCase() === norm,
    ) ?? null
  );
}

export type PreviewTtsVoiceId =
  "alloy" | "ash" | "ballad" | "coral" | "echo" | "sage" | "shimmer" | "verse" | "cedar";

const LIVE_TO_PREVIEW_VOICE: Record<LiveVoiceId, PreviewTtsVoiceId> = {
  quartz: "coral",
  ripple: "cedar",
  coral: "coral",
  cedar: "cedar",
  sage: "sage",
  ballad: "ballad",
  alloy: "alloy",
  echo: "echo",
  shimmer: "shimmer",
  ash: "ash",
  verse: "verse",
  nira: "shimmer",
};

const LOCALIZED_PREVIEW_SAMPLES: Record<string, string> = {
  "en-AU": "Thanks for calling! Would you like to place an order or book a table?",
  "en-GB": "Hello, thank you for calling. How may I assist you with a booking or order today?",
  "en-US": "Hi, thanks for calling! How can I help you with an order or reservation today?",
  "en-IN": "Hello, thank you for calling! How can I help you with a table booking or order today?",
  "zh-CN": "您好，感谢致电。请问今天需要点餐还是预订座位呢？",
  "it-IT":
    "Buongiorno, grazie per aver chiamato. Desidera effettuare un ordine o prenotare un tavolo?",
  "es-ES": "Hola, gracias por llamar. ¿Le gustaría hacer un pedido o reservar una mesa hoy?",
  "fr-FR":
    "Bonjour, merci d'avoir appelé. Souhaitez-vous passer une commande ou réserver une table ?",
  "ar-XA": "مرحباً، شكراً لاتصالك. كيف يمكنني مساعدتك اليوم في طلب الطعام أو حجز طاولة؟",
  "vi-VN": "Xin chào, cảm ơn bạn đã gọi. Hôm nay tôi có thể giúp bạn đặt món hay đặt bàn không?",
  "hi-IN": "नमस्ते, कॉल करने के लिए धन्यवाद। आज मैं ऑर्डर या टेबल बुकिंग में आपकी कैसे मदद कर सकती हूँ?",
  "bn-IN": "নমস্কার, কল করার জন্য ধন্যবাদ। আজ আপনাকে অর্ডার বা টেবিল বুকিংয়ে কীভাবে সাহায্য করতে পারি?",
};

export type VoicePreviewInput = {
  ttsVoice: PreviewTtsVoiceId;
  text: string;
  instructions: string;
  languageCode: string;
  languageLabel: string;
};

/**
 * Builds the text, voice preset, and accent instructions for testing an AI receptionist
 * voice using the AI Gateway speech synthesis endpoint.
 */
export function buildVoicePreviewInput(options: {
  voice?: string | null | undefined;
  greeting?: string | null | undefined;
  receptionistName?: string | null | undefined;
  restaurantName?: string | null | undefined;
}): VoicePreviewInput {
  const cfg = resolveVoiceConfig(options.voice);
  const lang = VOICE_LANGUAGES.find((l) => l.code === cfg.languageCode) ?? VOICE_LANGUAGES[0]!;
  const voicePreset = lang.voices.find((v) => v.id === cfg.liveVoice) ?? lang.voices[0]!;
  const ttsVoice =
    LIVE_TO_PREVIEW_VOICE[cfg.liveVoice] ??
    (voicePreset.gender === "masculine" ? "cedar" : "coral");

  const trimmedGreeting = options.greeting?.trim() ?? "";
  const isEnglishLang = cfg.languageCode.startsWith("en-");
  const looksLikeDefaultEnglishGreeting = /^thanks for calling\b/i.test(trimmedGreeting);

  let text = LOCALIZED_PREVIEW_SAMPLES[cfg.languageCode] ?? LOCALIZED_PREVIEW_SAMPLES["en-AU"]!;
  if (trimmedGreeting && (isEnglishLang || !looksLikeDefaultEnglishGreeting)) {
    text = trimmedGreeting.slice(0, 400);
  } else if (isEnglishLang) {
    const restaurant = options.restaurantName?.trim();
    const receptionist = options.receptionistName?.trim();
    if (restaurant && receptionist) {
      text = `Thanks for calling ${restaurant}. I'm ${receptionist}. How can I help you today?`;
    } else if (restaurant) {
      text = `Thanks for calling ${restaurant}. How can I help you today?`;
    }
  }

  const instructions = `Speak naturally in ${cfg.instructionName} with a warm, clear, welcoming restaurant receptionist tone and authentic accent.`;

  return {
    ttsVoice,
    text,
    instructions,
    languageCode: cfg.languageCode,
    languageLabel: cfg.languageLabel,
  };
}

export const PUBLIC_AU_AGENT_VOICES = [
  { id: "en-AU:coral", label: "Coral · AU Female" },
  { id: "en-AU:cedar", label: "Cedar · AU Male" },
] as const;

export const PUBLIC_REGION_AGENT_VOICES = [
  { id: "en-AU:coral", label: "Coral · AU Female" },
  { id: "en-AU:cedar", label: "Cedar · AU Male" },
  { id: "en-GB:sage", label: "Sage · UK Female" },
  { id: "en-GB:ballad", label: "Ballad · UK Male" },
  { id: "en-US:alloy", label: "Alloy · US Female" },
  { id: "en-US:echo", label: "Echo · US Male" },
  { id: "en-IN:shimmer", label: "Shimmer · IN Female" },
  { id: "en-IN:ash", label: "Ash · IN Male" },
] as const;

export type PublicAuAgentVoiceId = (typeof PUBLIC_REGION_AGENT_VOICES)[number]["id"];

export const PUBLIC_CUISINE_VOICE_SCRIPTS = {
  "homepage:pizza":
    "Thanks for calling Tony’s Woodfire! Are you calling for pickup or delivery tonight, or would you like to book a table? Our gluten-free bases and extra buffalo mozzarella are ready to add.",
  "homepage:thai":
    "Thanks for calling Siam Lotus Kitchen! Would you like mild, medium or hot on your Pad Thai, and should I note any peanut or shellfish allergies for our kitchen?",
  "homepage:indian":
    "Welcome to Saffron Curry House! I can take your Butter Chicken and garlic naan order straight away, confirm your spice level, and text your payment link.",
  "homepage:italian":
    "Thanks for calling Fiori Cucina! I can book a table in our main dining room for 7:30 PM or take a fresh pasta pickup order right from tonight’s menu.",
  "homepage:fishchips":
    "Thanks for calling Bayside! Would you like grilled or battered flake, chicken salt on the chips, and tomato or tartare sauce on the side?",
  "homepage:burgers":
    "Hey there, Smash Lane speaking! Want to double the brisket patty, swap to loaded fries, and pay by SMS so you skip the queue?",
  "solution:pizza":
    "Thanks for calling Tony’s Woodfire! Are you calling for pickup or delivery tonight?",
  "solution:thai":
    "Thanks for calling Siam Lotus! Mild, medium or hot on your Pad Thai, and any allergies?",
  "solution:indian":
    "Welcome to Saffron Curry House! Ready for pickup or delivery — shall I add garlic naan?",
  "solution:fishchips":
    "Thanks for calling Bayside! Grilled or battered flake tonight, and chicken salt on chips?",
} as const;

export type PublicCuisineSampleKey = keyof typeof PUBLIC_CUISINE_VOICE_SCRIPTS;
