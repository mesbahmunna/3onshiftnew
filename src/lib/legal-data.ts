export type LegalSlug =
  | "privacy-policy"
  | "terms-of-service"
  | "refund-policy"
  | "cookie-policy";

export type LegalDoc = {
  slug: LegalSlug;
  title: string;
  description: string;
  lastUpdated: string;
  sections: { heading: string; body: string[] }[];
};

export const LEGAL_LINKS: { slug: LegalSlug; label: string; to: string }[] = [
  { slug: "privacy-policy", label: "Privacy Policy", to: "/privacy-policy" },
  { slug: "terms-of-service", label: "Terms of Service", to: "/terms-of-service" },
  { slug: "refund-policy", label: "Refund Policy", to: "/refund-policy" },
  { slug: "cookie-policy", label: "Cookie Policy", to: "/cookie-policy" },
];

export const LEGAL_DOCS: Record<LegalSlug, LegalDoc> = {
  "privacy-policy": {
    slug: "privacy-policy",
    title: "Privacy Policy",
    description:
      "How 3onShift collects, uses, stores, and protects personal information for restaurants and their guests.",
    lastUpdated: "19 December 2026",
    sections: [
      {
        heading: "1. Information We Collect",
        body: [
          "We collect information you provide when setting up a restaurant account, contacting our team, booking a demo, or communicating with our AI assistant. This may include names, email addresses, phone numbers, restaurant details, menu data, order summaries, and reservation details.",
        ],
      },
      {
        heading: "2. How We Use Information",
        body: [
          "We use collected information to deliver, maintain, and improve the 3onShift platform, process orders and table bookings on behalf of participating restaurants, send transactional confirmations and payment links, provide customer support, and meet legal obligations.",
          "3onShift does not sell personal information to third parties.",
        ],
      },
      {
        heading: "3. Restaurant Guest Data",
        body: [
          "When diners place an order or request a table booking through a restaurant powered by 3onShift, that data is processed on behalf of the restaurant to fulfil the order or reservation.",
          "Call recording: a restaurant may choose to record phone calls answered by its AI receptionist. When it does, callers hear a notice at the start of the call. Only the part of the call answered by the AI is recorded. Recordings are stored privately, can be played only by that restaurant's own team, and are deleted automatically after 30 or 90 days, as the restaurant has chosen. Website calls and chats are not recorded as audio.",
        ],
      },
      {
        heading: "4. Security & Data Retention",
        body: [
          "We apply reasonable technical and organisational safeguards to protect account and customer records. Data is retained only for as long as necessary to provide our services and comply with applicable laws.",
        ],
      },
      {
        heading: "5. Your Rights & Contact",
        body: [
          "You may request access to, correction of, or deletion of your personal information by contacting our team through the Contact Us page.",
        ],
      },
    ],
  },
  "terms-of-service": {
    slug: "terms-of-service",
    title: "Terms of Service",
    description:
      "The terms and conditions governing use of the 3onShift website, dashboard, and AI restaurant assistant services.",
    lastUpdated: "13 December 2026",
    sections: [
      {
        heading: "1. Acceptance of Terms",
        body: [
          "By accessing or using 3onShift, you agree to be bound by these Terms of Service and all applicable laws and regulations.",
        ],
      },
      {
        heading: "2. Services & Subscriptions",
        body: [
          "3onShift provides AI-powered phone ordering, website chat ordering, and table booking tools under flat monthly subscription plans (Starter, Growth, and Complete). Available features depend on the plan assigned to your restaurant account.",
          "3onShift charges 0% commission on direct orders and bookings processed through the platform. Standard third-party payment processing fees and applicable usage charges may apply.",
        ],
      },
      {
        heading: "3. Restaurant Responsibilities",
        body: [
          "Restaurants are responsible for keeping their menu items, pricing, allergen information, trading hours, delivery zones, and reservation rules accurate and up to date.",
          "3onShift's AI assistant relies on information supplied by the restaurant and does not independently guarantee that any dish is allergen-free.",
        ],
      },
      {
        heading: "4. Acceptable Use",
        body: [
          "You agree not to misuse the platform, attempt to bypass security or access controls, interfere with service availability, or use 3onShift for unlawful purposes.",
        ],
      },
      {
        heading: "5. Limitation of Liability",
        body: [
          "To the maximum extent permitted by law, 3onShift is provided on an 'as is' and 'as available' basis without warranties of uninterrupted service. Our liability is limited to the fees paid for the affected service period.",
        ],
      },
    ],
  },
  "refund-policy": {
    slug: "refund-policy",
    title: "Refund Policy",
    description:
      "Information on subscription billing, cancellations, and refund eligibility for 3onShift services.",
    lastUpdated: "13 December 2026",
    sections: [
      {
        heading: "1. Subscription Billing",
        body: [
          "3onShift plans are billed monthly per restaurant location with $0 setup fees and no order commissions.",
        ],
      },
      {
        heading: "2. Cancellations",
        body: [
          "You may request cancellation of your subscription by contacting our team prior to your next billing cycle. Upon cancellation, your restaurant retains access through the end of the current paid period.",
        ],
      },
      {
        heading: "3. Refund Eligibility",
        body: [
          "Subscription fees are generally non-refundable for partial billing periods. If you believe a billing error has occurred or experienced a verified service issue, please contact us within 14 days of the charge so our team can review your request.",
        ],
      },
      {
        heading: "4. Restaurant Guest Orders",
        body: [
          "Refunds for food orders placed by diners are handled directly by the restaurant fulfilling the order, in accordance with that restaurant's own refund policy.",
        ],
      },
    ],
  },
  "cookie-policy": {
    slug: "cookie-policy",
    title: "Cookie Policy",
    description:
      "How 3onShift uses cookies and browser storage to remember preferences and keep the platform secure.",
    lastUpdated: "13 December 2026",
    sections: [
      {
        heading: "1. What Are Cookies?",
        body: [
          "Cookies and similar browser storage technologies (such as localStorage) are small pieces of data stored on your device to help websites remember your preferences and operate reliably.",
        ],
      },
      {
        heading: "2. How We Use Cookies & Storage",
        body: [
          "Essential cookies and storage are used to keep signed-in users authenticated, maintain security, and preserve session state inside the restaurant dashboard.",
          "Preference storage remembers selections such as your chosen country and currency so you see local pricing on future visits.",
        ],
      },
      {
        heading: "3. Managing Cookies",
        body: [
          "You can manage or clear cookies and site storage at any time through your browser settings. Please note that disabling essential cookies may prevent sign-in and dashboard features from functioning properly.",
        ],
      },
    ],
  },
};
