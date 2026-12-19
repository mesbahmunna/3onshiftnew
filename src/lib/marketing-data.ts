export type SolutionSlug = "ai-phone-receptionist" | "website-widget" | "table-reservations";

export type SolutionRoutePath =
  | "/solutions/ai-phone-receptionist"
  | "/solutions/website-widget"
  | "/solutions/table-reservations";

export type SolutionMeta = {
  slug: SolutionSlug;
  to: SolutionRoutePath;
  title: string;
  tagline: string;
  eyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  metrics: ReadonlyArray<{ value: string; label: string }>;
  comparison: {
    heading: string;
    beforeTitle: string;
    beforePoints: readonly string[];
    afterTitle: string;
    afterPoints: readonly string[];
  };
  capabilities: ReadonlyArray<{ title: string; text: string }>;
  workflow: ReadonlyArray<{ step: string; title: string; text: string }>;
  faqs: ReadonlyArray<{ q: string; a: string }>;
  related: readonly SolutionSlug[];
};

export const SOLUTIONS: readonly SolutionMeta[] = [
  {
    slug: "ai-phone-receptionist",
    to: "/solutions/ai-phone-receptionist",
    title: "AI Phone, Orders & Menu Setup",
    tagline:
      "24/7 Australian voice calls, validated pickup & delivery orders, SMS payment links, and AI menu import.",
    eyebrow: "Phone, orders & setup",
    heroTitle: "Answer calls and take orders with AI",
    heroSubtitle:
      "3onShift combines a 24/7 Australian AI phone receptionist, commission-free pickup & delivery ordering with kitchen tickets, and AI PDF/photo menu import in one 4-step setup.",
    metrics: [
      { value: "24/7", label: "Calls answered, with 12 language and accent options" },
      { value: "0%", label: "Commission on direct pickup & delivery orders" },
      { value: "4 steps", label: "From PDF/photo menu import to live calls" },
    ],
    comparison: {
      heading: "Stop losing rush-hour calls and unpaid pickup no-shows.",
      beforeTitle: "Single counter phone",
      beforePoints: [
        "Only handles 1 caller at a time while staff plate meals",
        "Callers hit voicemail and order from competitors or 30% delivery apps",
        "Verbal phone orders risk unpaid no-shows or scribbled mistakes",
      ],
      afterTitle: "With 3onShift AI Phone & Orders",
      afterPoints: [
        "Several callers answered at once in a natural Australian voice",
        "Validates menu modifiers, sold-out dishes, and delivery postcodes live",
        "Can text an SMS payment link when enabled, or take pay on pickup",
      ],
    },
    capabilities: [
      {
        title: "Forward your existing number or activate an AU line",
        text: "Keep your venue phone via call forwarding or choose an active Australian number. Pick from 12 language and accent options, preview voices with audio samples, and transfer calls to staff where configured, otherwise take a callback request.",
      },
      {
        title: "Pickup & delivery rules enforced on every call",
        text: "Checks opening hours, pickup prep and lead times, approved delivery postcodes and suburbs, delivery fees, and minimum spend before confirming.",
      },
      {
        title: "Menu modifiers, sold-out toggles & allergen safety",
        text: "Enforces required sizes, extras, and live sold-out status while reading back your approved allergen wording and capturing structured staff callbacks when needed.",
      },
      {
        title: "Verified SMS order links & live kitchen tickets",
        text: "Confirmed orders read back plainly, can send an SMS payment link when enabled, and appear on your live Orders screen with kitchen tickets you print from the dashboard.",
      },
      {
        title: "AI menu extraction from PDF, photo, or text",
        text: "Upload your existing menu PDF, image, or text to automatically generate sections, AUD prices, dietary tags, allergens, and size/choice option groups.",
      },
      {
        title: "Google Places autofill & browser test calls",
        text: "Pre-fill address, Australian timezone, and opening hours automatically, then test simulated voice calls and orders before switching on real phone traffic.",
      },
    ],
    workflow: [
      {
        step: "01",
        title: "Import menu & set rules",
        text: "Autofill hours from Google Places, extract your PDF/photo menu with AI, preview receptionist voices, and configure pickup/delivery postcodes.",
      },
      {
        step: "02",
        title: "AI answers & validates",
        text: "Callers place pickup or delivery orders, book tables, or ask dietary questions while 3onShift verifies prices, modifiers, and opening hours live.",
      },
      {
        step: "03",
        title: "Kitchen preps & prints",
        text: "Orders require explicit verbal confirmation before saving, then appear on your live Orders board, where you can print kitchen tickets from the dashboard.",
      },
    ],
    faqs: [
      {
        q: "Can we keep our existing restaurant phone number?",
        a: "Yes. Set call forwarding from your current landline or mobile number to 3onShift, or choose an active Australian number from the platform pool.",
      },
      {
        q: "How do SMS payment links protect against fake or unpaid orders?",
        a: "When enabled, customers can receive an SMS payment link alongside their order summary. Pay on pickup stays available where you allow it.",
      },
      {
        q: "What if two or three people call at the same time?",
        a: "3onShift can handle several calls at the same time, helping reduce busy tones and voicemail during the Friday dinner rush.",
      },
      {
        q: "What happens if a caller asks about allergies or an event booking?",
        a: "3onShift reads your exact approved allergen wording and transfers callers to your staff where configured, otherwise captures a callback request.",
      },
      {
        q: "How fast is PDF/photo menu setup?",
        a: "Upload your menu PDF or photo and AI extracts categories, items, modifiers, dietary tags, and AUD prices ready for you to review.",
      },
    ],
    related: ["website-widget", "table-reservations"],
  },
  {
    slug: "website-widget",
    to: "/solutions/website-widget",
    title: "Website Chat & Talk Widget",
    tagline: "Customisable floating AI assistant for live text chat and browser voice calls.",
    eyebrow: "Website widget",
    heroTitle: "Turn website visitors into confirmed orders and tables.",
    heroSubtitle:
      "Paste one script snippet on WordPress, Wix, Squarespace, Shopify, or custom HTML. Guests message live or start a browser voice call matched to your brand colours.",
    metrics: [
      { value: "2 modes", label: "Live text Chat & in-browser Talk call" },
      { value: "1 line", label: "Shadow-DOM script paste before </body>" },
      { value: "0 fees", label: "No per-order marketplace commissions" },
    ],
    comparison: {
      heading: "Turn browsing visitors into confirmed orders without third-party apps.",
      beforeTitle: "Static Contact page",
      beforePoints: [
        "Diners checking menus on their phone bounce to delivery platforms",
        "Website forms leave after-hours menu and dietary questions unanswered",
        "Generic chatbots guess prices or fail to capture real takeaway details",
      ],
      afterTitle: "With 3onShift Website Chat & Talk",
      afterPoints: [
        "Answers menu, allergen, and delivery questions directly in a branded launcher",
        "Opens interactive booking calendars & pickup/delivery forms right inside Chat",
        "Lets visitors tap Talk for an instant browser voice call with 0% commission",
      ],
    },
    capabilities: [
      {
        title: "Match your restaurant website colours & icon",
        text: "Pick brand hex colours, preset swatches, custom icons (Dining, Chat, Phone, Sparkles, AI), and custom button labels with instant live preview.",
      },
      {
        title: "Interactive calendar & order checkout inside chat",
        text: "When a visitor asks to book a table or order dishes, chat opens interactive date/time selectors and pickup/delivery contact forms automatically.",
      },
      {
        title: "Live Talk calls right from the browser",
        text: "Visitors can tap Talk to speak with your AI receptionist directly over their microphone using the exact same rules and voice as your phone line.",
      },
      {
        title: "Zero host-site CSS conflicts",
        text: "Renders inside an isolated Shadow DOM launcher with responsive iframe framing so your restaurant website layout stays untouched.",
      },
    ],
    workflow: [
      {
        step: "01",
        title: "Customise in Website integration",
        text: "Choose your button colour, icon, and label in 3onShift and preview both Chat and Talk states before copying.",
      },
      {
        step: "02",
        title: "Paste one script tag",
        text: "Drop the generated embed code onto any site platform—WordPress, Wix, Squarespace, Shopify, or plain HTML.",
      },
      {
        step: "03",
        title: "Convert visitors live",
        text: "Chat questions, web voice calls, interactive orders, and table bookings flow straight into your 3onShift workspace.",
      },
    ],
    faqs: [
      {
        q: "Does embed.js affect our WordPress, Wix, Squarespace, or Shopify styling?",
        a: "No. The widget button renders inside an isolated Shadow DOM container with clean iframe chat/talk sizing, leaving your site’s CSS and layout untouched.",
      },
      {
        q: "Can we match the launcher button colour, icon, and text to our brand?",
        a: "Yes. Pick custom hex colours, icons, and labels (or icon-only) inside 3onShift’s Website integration screen with instant live preview.",
      },
      {
        q: "Does browser Talk require visitors to download an app or dial a number?",
        a: "No. Guests tap Talk and speak over their desktop or mobile microphone straight from your website using the same menu and booking rules.",
      },
      {
        q: "Does Chat use the same menu and sold-out toggles as Phone Orders?",
        a: "Yes. Turning an item off or updating holiday hours updates phone calls and website chat/talk simultaneously.",
      },
      {
        q: "Can staff see website orders and bookings on the same board?",
        a: "Yes. Every Chat and Talk order or booking lands in your unified Live Orders and Reservations boards.",
      },
    ],
    related: ["table-reservations", "ai-phone-receptionist"],
  },
  {
    slug: "table-reservations",
    to: "/solutions/table-reservations",
    title: "Table Reservations & Embed",
    tagline: "Book tables via AI phone calls, AI Website Wizard, or your website booking calendar — synced with live capacity.",
    eyebrow: "Reservations",
    heroTitle: "Take table bookings via AI Chatting Wizard, and AI calls.",
    heroSubtitle:
      "Let diners book a table through your embedded website calendar, chat with the AI Website Wizard, or call your AI receptionist — all synced live to one shared capacity pool.",
    metrics: [
      { value: "3 steps", label: "Party size & date → time slot → confirmed" },
      { value: "Live", label: "Overlap capacity & opening hours checks" },
      { value: ".ics + GCal", label: "Instant guest calendar exports" },
    ],
    comparison: {
      heading: "Replace per-cover booking fees and paper-diary double-bookings.",
      beforeTitle: "Paper books & per-cover apps",
      beforePoints: [
        "Per-cover fees eat into margin on every seated dinner reservation",
        "Phone bookings and website requests accidentally double-book peak tables",
        "Staff waste service minutes manually texting changes and cancellations",
      ],
      afterTitle: "With 3onShift Table Reservations",
      afterPoints: [
        "0% per-cover booking commission on the Complete plan",
        "Shared overlap capacity checks across phone, website chat, and calendar embed",
        "Automatic confirmation or staff approval, plus self-service change and cancel links",
      ],
    },
    capabilities: [
      {
        title: "Dedicated inline website reservation embed",
        text: 'Embed `<div id="dineline-reservations">` on your Bookings page with auto-resizing iframe height and custom accent colour—or share your standalone `/reserve/<slug>` link.',
      },
      {
        title: "Lunch / Afternoon & Dinner / Evening slot grouping",
        text: "Splits open service windows into readable Lunch and Dinner periods, hiding slots without enough remaining capacity for the chosen party size.",
      },
      {
        title: "True overlap duration capacity protection",
        text: "Respects closed days, opening hours, max party size, advance booking days, and overlapping guests across the configured dining duration.",
      },
      {
        title: "Front-of-house board with Today, Upcoming & Past-Due tracking",
        text: "Filter reservations by Today (with cover totals), Upcoming, or History, search by guest/phone/reference, and mark Arrived, Completed, or Cancelled.",
      },
    ],
    workflow: [
      {
        step: "01",
        title: "Set rules once",
        text: "Configure max party size, time-slot guest capacity, dining duration, advance days, and weekly opening hours in Settings.",
      },
      {
        step: "02",
        title: "Embed on your site & enable AI",
        text: "Guests book through your embedded reservation calendar, AI Website Wizard, or AI phone call using one shared capacity pool.",
      },
      {
        step: "03",
        title: "Seat guests smoothly",
        text: "New bookings appear live on your Reservations screen while guests receive instant Google Calendar and `.ics` download links.",
      },
    ],
    faqs: [
      {
        q: "Do inline bookings share capacity with AI phone & chat reservations?",
        a: "Yes. Every reservation from your website embed, standalone /reserve link, AI phone call, and front-of-house board checks the same real-time table capacity.",
      },
      {
        q: "How are Lunch and Dinner windows handled?",
        a: "Available slots automatically group into Lunch / Afternoon and Dinner / Evening windows based on your venue’s opening hours and dining duration.",
      },
      {
        q: "Can guests cancel or modify their booking without ringing during service?",
        a: "Yes. Confirmations include a secure random-token link for self-service changes/cancellations within your configured cutoff notice window.",
      },
      {
        q: "Can we close specific holidays or offer seating areas?",
        a: "Yes. Configure special-date overrides (e.g. closed public holidays) and optional seating areas (Indoor, Patio, Private) inside Settings → Reservations.",
      },
      {
        q: "What if we don’t have a website yet?",
        a: "Every venue gets a dedicated mobile-friendly /reserve/<restaurant> booking URL ready to share on Instagram, Google Maps, or menus.",
      },
    ],
    related: ["website-widget", "ai-phone-receptionist"],
  },
];

export function findSolutionBySlug(slug: string): SolutionMeta | undefined {
  return SOLUTIONS.find((s) => s.slug === slug);
}

export type PricingTier = {
  id: "starter" | "growth" | "complete";
  name: string;
  solutionsIncluded: string;
  badge?: string;
  priceLabel: string;
  priceNote: string;
  description: string;
  recommended?: boolean;
  ctaLabel: string;
  features: readonly string[];
};

export const PRICING_TIERS: readonly PricingTier[] = [
  {
    id: "starter",
    name: "Starter",
    solutionsIncluded: "AI Phone, Orders & Menu Setup",
    priceLabel: "$99 AUD",
    priceNote: "per month · per venue · Ex GST",
    description:
      "Everything needed to answer phone calls 24/7, take direct pickup & delivery orders with zero commission, and launch from your menu.",
    ctaLabel: "Contact us",
    features: [
      "AI Phone, Orders & Menu Setup",
      "24/7 AI phone receptionist (call forwarding or AU line)",
      "Validated pickup & delivery orders with postcode checks",
      "AI PDF/photo menu extraction & 4-step guided setup",
      "Live Orders screen, email alerts & kitchen ticket print",
      "12 language and accent options, voice preview & staff callbacks",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    solutionsIncluded: "Phone, Orders + Website Widget",
    priceLabel: "$129 AUD",
    priceNote: "per month · per venue · Ex GST",
    description:
      "Add our customisable floating Website Chat & live browser Talk widget on top of your full AI phone & ordering system.",
    ctaLabel: "Contact us",
    features: [
      "Includes everything in Starter",
      "Website Chat & Talk Widget (embed.js)",
      "Brand-matched button colours, icons & labels",
      "In-chat interactive pickup/delivery & booking flows",
      "Browser microphone Talk calls using live menu rules",
    ],
  },
  {
    id: "complete",
    name: "Complete",
    solutionsIncluded: "All 3 Solutions · Full Venue Suite",
    badge: "Best value",
    priceLabel: "$159 AUD",
    priceNote: "per month · per venue · Ex GST",
    description:
      "The complete restaurant suite combining AI Phone & Orders, Website Chat & Talk Widget, and Inline Table Reservations — with zero commission.",
    recommended: true,
    ctaLabel: "Contact us",
    features: [
      "Includes everything in Growth",
      "Table Reservations & Website Embed (reserve.js)",
      "Inline booking calendar with Lunch & Dinner time slots",
      "Overlap capacity rules & restaurant-timezone availability",
      "Front-of-house Reservations board + Google Calendar & .ics",
    ],
  },
];

export const COMPARISON_ROWS: readonly {
  category: string;
  feature: string;
  planA: boolean;
  planB: boolean;
  planC: boolean;
}[] = [
  {
    category: "AI Phone, Orders & Menu Setup",
    feature: "24/7 AI phone receptionist (AU numbers & forwarding)",
    planA: true,
    planB: true,
    planC: true,
  },
  {
    category: "AI Phone, Orders & Menu Setup",
    feature: "Pickup & delivery validation (postcodes, fees, minimums)",
    planA: true,
    planB: true,
    planC: true,
  },
  {
    category: "AI Phone, Orders & Menu Setup",
    feature: "AI PDF/image menu extraction & 4-step guided setup",
    planA: true,
    planB: true,
    planC: true,
  },
  {
    category: "AI Phone, Orders & Menu Setup",
    feature: "Live Orders board, email alerts & kitchen ticket printing",
    planA: true,
    planB: true,
    planC: true,
  },
  {
    category: "AI Phone, Orders & Menu Setup",
    feature: "Voice preview, 12 language and accent options & staff handover",
    planA: true,
    planB: true,
    planC: true,
  },
  {
    category: "Website Chat & Talk Widget",
    feature: "Customisable floating Chat & Talk widget (embed.js)",
    planA: false,
    planB: true,
    planC: true,
  },
  {
    category: "Website Chat & Talk Widget",
    feature: "In-chat interactive order checkout & booking forms",
    planA: false,
    planB: true,
    planC: true,
  },
  {
    category: "Table Reservations & Embed",
    feature: "Inline website booking calendar embed (reserve.js)",
    planA: false,
    planB: false,
    planC: true,
  },
  {
    category: "Table Reservations & Embed",
    feature: "Lunch/Dinner slot grouping & overlap capacity rules",
    planA: false,
    planB: false,
    planC: true,
  },
  {
    category: "Table Reservations & Embed",
    feature: "Reservations dashboard filters & Google Calendar / .ics",
    planA: false,
    planB: false,
    planC: true,
  },
];

export const CONTACT_TOPICS = [
  { value: "demo", label: "Book a live walkthrough" },
  { value: "setup", label: "Help setting up phone or website embeds" },
  { value: "multi-venue", label: "Multi-venue / hospitality group inquiry" },
  { value: "general", label: "General question" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];

/**
 * Paste your Calendly scheduling URL here (for example "https://calendly.com/your-team/3onshift-demo")
 * or set VITE_CALENDLY_URL in your environment to automatically load the live Calendly calendar on /book.
 */
export const CALENDLY_BOOKING_URL = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_CALENDLY_URL"] ?? ""
).trim();
