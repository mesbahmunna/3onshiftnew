import type { RegionConfig } from "@/lib/regions";

export type FaqItem = {
  id: number;
  q: string;
  a: string;
};

export type FaqCategory = {
  id: string;
  title: string;
  items: FaqItem[];
};

export function getFaqCategories(region: RegionConfig): FaqCategory[] {
  const { starter, growth, complete } = region.plans;
  return [
    {
      id: "getting-started",
      title: "Getting Started",
      items: [
        {
          id: 1,
          q: "What is 3onShift?",
          a: "3onShift is an AI-powered restaurant assistant that handles three everyday tasks for your business — phone ordering, website ordering (chat + voice) and table bookings. It helps you automate customer interactions, reduce staff workload and generate more direct orders.",
        },
        {
          id: 2,
          q: "Do I need technical knowledge to use 3onShift?",
          a: "No. 3onShift is designed for restaurant owners and their teams. You can manage your menu, pricing, orders, bookings and AI preferences through a central dashboard without needing technical expertise.",
        },
        {
          id: 3,
          q: "Can I use 3onShift with my existing restaurant phone number?",
          a: "Yes. You can forward your existing restaurant number to your AI assistant, allowing customers to continue calling the number they already know. Alternatively, you can choose an available local number during setup.",
        },
        {
          id: 4,
          q: "Do I need a new website?",
          a: "No. Our AI website ordering and table booking tools can be added to compatible existing websites, allowing customers to interact with your restaurant directly.",
        },
        {
          id: 5,
          q: "How does the AI learn about my restaurant?",
          a: "You provide your menu, pricing, trading hours, special offers, booking preferences and relevant business information. Your AI assistant uses this information to respond to customers and manage orders according to your restaurant's requirements.",
        },
        {
          id: 6,
          q: "Can I personalise my AI assistant?",
          a: "Yes. You can customise your assistant's name, available voice options and greeting to reflect your restaurant's personality and brand.",
        },
      ],
    },
    {
      id: "ai-ordering",
      title: "AI, Ordering and Customer Experience",
      items: [
        {
          id: 7,
          q: "Can the AI handle multiple calls at the same time?",
          a: "Yes. 3onShift can manage multiple customer conversations simultaneously, helping reduce missed calls and waiting times during busy lunch and dinner periods.",
        },
        {
          id: 8,
          q: "Will the AI understand my menu, including complicated dishes?",
          a: "Your AI assistant works with your restaurant's menu, descriptions, prices, variations and available add-ons. It can ask customers clarifying questions and confirm their selections before completing an order.",
        },
        {
          id: 9,
          q: "What happens if the AI misunderstands an order?",
          a: "The AI reads back or displays the order for customer confirmation. Customers can correct their selections before finalising the order, helping reduce mistakes and misunderstandings.",
        },
        {
          id: 10,
          q: "Can the AI recommend additional items and special offers?",
          a: "Yes. Your AI can recommend drinks, sides, complementary dishes, meal upgrades and promotional offers based on your menu and business preferences, creating opportunities to increase average order value.",
        },
        {
          id: 11,
          q: "What happens when a menu item is sold out?",
          a: "Simply update the item's availability through your dashboard. Your AI assistant will use the updated menu across your connected ordering channels.",
        },
        {
          id: 12,
          q: "Can customers speak to a real person?",
          a: "Yes. Calls can be transferred to your staff where you have configured it; otherwise the AI assistant takes a callback request for your team.",
        },
        {
          id: 13,
          q: "Can the AI communicate in different languages?",
          a: "Yes. 3onShift offers 12 language and accent options, including 4 English accents.",
        },
        {
          id: 14,
          q: "How does 3onShift handle food allergies and dietary requirements?",
          a: "Your AI uses the dietary information and instructions supplied by your restaurant. Allergy-related enquiries requiring further clarification should be referred to your staff for confirmation. The AI does not independently guarantee that a dish is allergen-free.",
        },
        {
          id: 15,
          q: "Does 3onShift work outside my restaurant's opening hours?",
          a: "Yes. Your AI assistant can respond to customer enquiries around the clock. Orders and reservations are accepted according to your configured trading hours, availability and business rules.",
        },
      ],
    },
    {
      id: "payments-kitchen",
      title: "Payments and Kitchen Operations",
      items: [
        {
          id: 16,
          q: "How do customers pay for their orders?",
          a: "Customers can receive an SMS payment link when enabled, sent with their order summary and reference number. This applies to phone and website orders; payment is not taken inside the chat itself. Pay on pickup is available where your restaurant allows it.",
        },
        {
          id: 17,
          q: "Can customers pay when they collect their order?",
          a: "Yes, where your restaurant allows pay on pickup. When SMS payment links are enabled, customers can also pay before they arrive.",
        },
        {
          id: 18,
          q: "How does my kitchen receive an order?",
          a: "See confirmed orders on your tablet or computer and print kitchen tickets from the dashboard. Each order shows its payment status.",
        },
        {
          id: 19,
          q: "Do I need to replace my existing POS system?",
          a: "No. 3onShift is a standalone dashboard that runs alongside your existing POS. It does not connect to every POS or printer, so ask us to check your POS and hardware compatibility at your demo.",
        },
        {
          id: 20,
          q: "Can I manage orders and bookings from one place?",
          a: "Yes. Your central dashboard brings together customer orders, payment statuses, reservations and notifications, depending on your selected plan.",
        },
      ],
    },
    {
      id: "table-bookings",
      title: "Table Bookings",
      items: [
        {
          id: 21,
          q: "How does AI table booking work?",
          a: "Customers can request a reservation over the phone or through your website. Your AI checks availability, offers alternative times when a slot is full and collects guest details. Depending on your settings, the booking is confirmed straight away or held as a request until your team approves it. Guests can change or cancel through their booking link, up to your cutoff time.",
        },
        {
          id: 22,
          q: "Can I control table availability and booking times?",
          a: "Yes. You can configure your restaurant's operating hours, booking capacity, available time slots, dining durations and holiday schedules.",
        },
        {
          id: 23,
          q: "How does 3onShift help prevent double bookings?",
          a: "Phone and website reservations use a shared booking calendar, allowing the AI to check recorded availability before confirming a reservation. Keeping all reservation channels updated helps reduce booking conflicts.",
        },
      ],
    },
    {
      id: "pricing-subscriptions",
      title: "Pricing and Subscriptions",
      items: [
        {
          id: 24,
          q: "How much does 3onShift cost?",
          a: `We offer three simple monthly subscription plans per restaurant location (${region.currency}, ${region.taxLabel}): Starter — ${starter.formatted}/mo (AI Phone Ordering), Growth — ${growth.formatted}/mo (AI Phone + Website Ordering), and Complete — ${complete.formatted}/mo (AI Phone + Website Ordering + Table Booking). Payment processing fees and usage charges may apply.`,
        },
        {
          id: 25,
          q: "Does 3onShift charge commission on orders or bookings?",
          a: "No. 3onShift charges 0% commission on orders and reservations processed through the platform. Standard payment processing fees may apply.",
        },
        {
          id: 26,
          q: "Is there a setup fee?",
          a: `No. 3onShift offers ${region.currencySymbol}0 setup fees across all three subscription plans.`,
        },
        {
          id: 27,
          q: "Can I continue using third-party delivery platforms?",
          a: "Yes. You can continue using your existing delivery platforms while building your own direct ordering channel through 3onShift, giving customers another convenient way to order from your restaurant.",
        },
        {
          id: 28,
          q: "Does 3onShift replace my restaurant staff?",
          a: "3onShift is designed to support your existing team by automating repetitive customer interactions. Your staff can spend more time preparing food, serving customers and delivering great hospitality.",
        },
        {
          id: 29,
          q: "Is 3onShift suitable for my food business?",
          a: "3onShift is designed for restaurants, cafés, takeaway shops, pizza stores, food trucks, cloud kitchens and other food businesses that want to automate ordering and customer interactions.",
        },
        {
          id: 30,
          q: "Can I experience 3onShift before subscribing?",
          a: "Yes. Explore our interactive demonstrations to experience AI phone ordering, website ordering and table bookings, or book a personalised demonstration with our team.",
        },
      ],
    },
  ];
}

const HOMEPAGE_PRIORITY_IDS = [1, 5, 3, 7, 9, 16, 18, 19, 25, 30];

export function getHomepagePriorityFaqs(region: RegionConfig): FaqItem[] {
  const all = getFaqCategories(region).flatMap((c) => c.items);
  return HOMEPAGE_PRIORITY_IDS.map((id) => all.find((item) => item.id === id)).filter(
    (item): item is FaqItem => Boolean(item),
  );
}
