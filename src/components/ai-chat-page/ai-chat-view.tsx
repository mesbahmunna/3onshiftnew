import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Globe,
  MessageSquare,
  Mic,
  Monitor,
  Palette,
  Printer,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import {
  ChatJourneyAndModesSection,
  ChatLiveDemoSection,
} from "@/components/ai-chat-page/ai-chat-experience";
import {
  BrandOwnershipAndCustomiser,
} from "@/components/ai-chat-page/ai-chat-tools";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

const PROBLEM_ROWS = [
  ["Customers browse a static menu", "Customers interact with an intelligent menu"],
  ["Customers search for answers", "AI answers questions instantly"],
  ["Customers may leave to place an order", "Customers order directly through your website"],
  ["Limited personalised recommendations", "AI suggests relevant dishes and add-ons"],
  ["Manual telephone enquiries", "Automated customer conversations"],
  ["Third-party marketplace commissions", "0% commission on direct orders"],
  ["Basic website interactions", "Conversational ordering through chat and voice"],
] as const;

const CHAT_FEATURES = [
  { icon: MessageSquare, title: "Conversational Ordering", text: "Let customers order naturally through a conversation." },
  { icon: Mic, title: "Browser Voice Ordering", text: "Customers can speak directly through your website." },
  { icon: UtensilsCrossed, title: "Intelligent Menu Assistance", text: "Answer questions using your restaurant's menu information." },
  { icon: Sparkles, title: "Smart Recommendations", text: "Suggest dishes based on customer preferences." },
  { icon: ShoppingCart, title: "Automated Upselling", text: "Recommend drinks, desserts, extras and meal upgrades." },
  { icon: SlidersHorizontal, title: "Order Customisation", text: "Capture sizes, variations, quantities and special requests." },
  { icon: CheckCircle2, title: "Live Menu Availability", text: "Reflect updated prices and sold-out items." },
  { icon: Globe, title: "Multilingual Assistance", text: "Choose from 12 language and accent options, including 4 English accents." },
  { icon: CreditCard, title: "Payment Options", text: "Customers can receive an SMS payment link when enabled, or pay on pickup where allowed." },
  { icon: Printer, title: "Kitchen Tickets", text: "See confirmed orders on your tablet or computer and print tickets from the dashboard." },
  { icon: Palette, title: "Brand Customisation", text: "Match your assistant to your restaurant's visual identity." },
  { icon: Monitor, title: "Centralised Dashboard", text: "Monitor orders, payment statuses and customer requests." },
];

const CHAT_FAQS = [
  ["What is AI Website Ordering?", "AI Website Ordering allows customers to interact with your restaurant's menu, ask questions, customise meals and place orders through text or voice conversations directly on your website."],
  ["Do I need to build a new website?", "No. 3onShift can be added to compatible existing websites, allowing you to introduce AI-powered ordering without rebuilding your online presence."],
  ["Do customers need to download an app?", "No. Customers can interact with your ordering assistant directly through their supported website browser."],
  ["Can customers speak instead of typing?", "Yes. Customers can use browser-based voice ordering by allowing microphone access on a supported device."],
  ["Can I customise the assistant to match my website?", "Yes. You can customise supported elements such as colours, branding and greetings to create a consistent customer experience."],
  ["Can AI recommend dishes to my customers?", "Yes. Your AI assistant can recommend menu items, complementary dishes, drinks and special offers based on your restaurant's configuration."],
  ["Can customers customise their orders?", "Yes. Customers can select available variations, quantities, extras and special instructions according to your menu settings."],
  ["What happens when an item is sold out?", "Update the item's availability through your restaurant dashboard. Your connected AI ordering services will use the updated menu information."],
  ["How do customers make payments?", "Customers can receive an SMS payment link when enabled, sent with their order summary. Payment is not taken inside the chat itself, and pay on pickup is available where your restaurant allows it."],
  ["Does 3onShift charge commission on website orders?", "No. 3onShift charges zero order commission. Applicable subscription, usage and third-party payment processing fees are separate."],
  ["Can I continue using Uber Eats, DoorDash and other platforms?", "Yes. You can continue using third-party ordering platforms while developing your own direct website ordering channel."],
  ["Will phone and website orders appear in the same dashboard?", "Yes. Connected phone and website ordering services can be managed from your central restaurant dashboard."],
  ["Can customers order outside my trading hours?", "Your AI can respond to enquiries around the clock. Order acceptance depends on your configured trading hours and ordering preferences."],
  ["Can the AI answer questions about allergies?", "The assistant uses your restaurant's approved dietary information. Sensitive allergy enquiries should be referred to your team for confirmation."],
  ["Can I try AI Website Ordering before subscribing?", "Yes. Use our interactive demonstration to experience the ordering process or book a personalised demonstration with our team."],
] as const;

const PLATFORMS = [
  "WordPress",
  "Shopify",
  "Wix",
  "Squarespace",
  "Webflow",
  "Custom Websites",
];

function HeroWebsiteVideoCard() {
  return (
    <video
      className="mx-auto aspect-square w-full max-w-[520px] rounded-[2rem] border bg-sidebar object-contain shadow-2xl"
      src="/website-widget-demo.mp4"
      width={1080}
      height={1080}
      preload="metadata"
      playsInline
      controls
      aria-label="AI website ordering demo video"
    />
  );
}

export function AiChatOrderingView({
  region: propRegion = DEFAULT_REGION,
}: {
  region?: RegionConfig;
}) {
  const region = useResolvedRegion(propRegion);
  const { starter, growth, complete } = region.plans;
  const growthDaily = `${region.currencySymbol}${((growth.amount * 12) / 365).toFixed(2)}`;
  const [demoMode, setDemoMode] = useState<"chat" | "voice">("chat");

  const scrollToDemo = (nextMode?: "chat" | "voice") => {
    if (nextMode) setDemoMode(nextMode);
    document.getElementById("experience-chat")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <PublicLayout region={region}>
      {/* Section 01 — Hero */}
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-10 sm:px-8 sm:pt-10 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary shadow-sm">
              <MessageSquare className="size-3.5" /> AI WEBSITE ORDERING (CHAT + VOICE)
            </p>
            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              Your Website Can Do More Than Show a Menu.
              <span className="block italic text-primary">It Can Take Orders.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              Turn your restaurant's website into an intelligent ordering assistant that talks to
              customers, recommends dishes, takes orders and collects payments automatically.
              Customers can type or speak naturally, just like ordering from a member of your team.
            </p>
            <p className="mt-3 text-sm font-semibold text-foreground">
              Your Website. Your Orders. Your Revenue.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button size="lg" className="h-12 rounded-full px-7" onClick={() => scrollToDemo("chat")}>
                Try AI Ordering Live <ArrowRight />
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full px-7">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> No App Download Required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> Works With Your Existing Website
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> 0% Order Commission
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-foreground">
              Available from <strong>{growth.formatted}/month</strong>, including AI Phone Ordering.
            </p>
          </div>
          <HeroWebsiteVideoCard />
        </div>
      </section>

      {/* Section 02 — Value Highlights Strip */}
      <section className="mx-auto max-w-7xl px-5 pb-10 sm:px-8 lg:px-10">
        <div className="grid grid-cols-2 gap-6 rounded-3xl bg-[#102D19] px-6 py-8 text-center text-white shadow-lg md:grid-cols-4 sm:px-10">
          {[
            { value: "0%", label: "Order Commission" },
            { value: "24/7", label: "AI Assistance" },
            { value: "Chat + Voice", label: "Two Ways to Order" },
            { value: "Your Brand", label: "Direct Customer Experience" },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="font-display text-2xl font-semibold text-[#F35C02] sm:text-4xl">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-medium uppercase tracking-wider text-white/80">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 03 — The Problem */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              YOUR WEBSITE HAS MORE POTENTIAL
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              They Found Your Restaurant.
              <span className="block text-primary">Why Send Them Somewhere Else?</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
              You've invested in your website, your branding, your Google presence and your
              marketing. With 3onShift, customers can simply start a conversation and order directly
              from you.
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="grid grid-cols-2 border-b text-xs font-bold uppercase tracking-wider">
              <div className="flex items-center gap-2 bg-muted/60 px-6 py-4 text-muted-foreground">
                <X className="size-4 text-destructive" /> Traditional Restaurant Website
              </div>
              <div className="flex items-center gap-2 bg-emerald-50/80 px-6 py-4 text-[#102D19]">
                <Check className="size-4 text-success" /> AI-Powered Restaurant Website
              </div>
            </div>
            <div className="divide-y text-sm">
              {PROBLEM_ROWS.map(([oldWay, newWay]) => (
                <div key={oldWay} className="grid grid-cols-2">
                  <div className="flex items-center gap-2.5 bg-muted/25 px-6 py-3.5 text-muted-foreground">
                    <X className="size-4 shrink-0 text-destructive" /> {oldWay}
                  </div>
                  <div className="flex items-center gap-2.5 bg-emerald-50/45 px-6 py-3.5 font-medium text-[#102D19]">
                    <Check className="size-4 shrink-0 text-success" /> {newWay}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-5 text-center text-sm font-semibold text-foreground">
            You worked hard to bring customers to your website. Give them a reason to stay and order.
          </p>
        </div>
      </section>

      {/* Section 04 — Live Interactive Demonstration */}
      <ChatLiveDemoSection region={region} mode={demoMode} setMode={setDemoMode} />

      {/* Sections 05 & 06 — Journey + Chat or Talk */}
      <ChatJourneyAndModesSection onSelectMode={setDemoMode} />

      {/* Sections 07 & 08 — Brand Ownership + Interactive Customiser */}
      <BrandOwnershipAndCustomiser region={region} />

      {/* Section 10 — Powerful Features */}
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            BUILT FOR SMARTER ONLINE ORDERING
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            More Than a Chatbot.
            <span className="block text-primary">An Intelligent Ordering Experience.</span>
          </h2>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CHAT_FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-3xl border bg-card p-6 shadow-sm">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Section 11 — Website Compatibility */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-5 text-center sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            WORKS WITH YOUR EXISTING WEBSITE
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            Keep Your Website. <span className="text-primary">Give It AI Superpowers.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground">
            Bring intelligent ordering into your existing online experience without starting from
            scratch.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {PLATFORMS.map((p) => (
              <div
                key={p}
                className="flex items-center justify-center rounded-2xl border bg-background px-4 py-5 text-sm font-semibold text-foreground shadow-sm"
              >
                {p}
              </div>
            ))}
          </div>
          <p className="mt-8 text-sm text-muted-foreground">Not sure if your website is compatible?</p>
          <Button asChild size="lg" className="mt-3 rounded-full px-7">
            <Link to={localizePath("/contact", region)}>
              Check My Website Compatibility <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Section 12 — Getting Started */}
      <section className="mx-auto max-w-6xl px-5 py-12 text-center sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">SIMPLE SETUP</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Three Steps to Smarter Online Ordering.
        </h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Add Your Menu",
              text: "Upload your menu, pricing, trading hours and ordering preferences.",
            },
            {
              step: "02",
              title: "Make It Your Own",
              text: "Customise your AI assistant's appearance, greeting and brand identity.",
            },
            {
              step: "03",
              title: "Connect Your Website",
              text: "Add the ordering assistant to your website, test the experience and go live.",
            },
          ].map((s) => (
            <div key={s.step} className="rounded-3xl border bg-card p-6 text-left shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">{s.step}</p>
              <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-xl text-sm font-medium text-muted-foreground">
          No technical expertise required — with full human support from us.
        </p>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
          Already using 3onShift AI Phone Ordering? Your connected services share the same menu and
          restaurant information in one place.
        </p>
        <Button asChild size="lg" className="mt-5 rounded-full px-8">
          <Link to={localizePath("/book", region)}>
            Book a Free Demo <ArrowRight />
          </Link>
        </Button>
      </section>

      {/* Section 13 — Growth-Focused Pricing */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              MORE WAYS TO ORDER. ONE MONTHLY SUBSCRIPTION.
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Turn Your Website Into
              <span className="block text-primary">a Direct Ordering Channel.</span>
            </h2>
          </div>

          <div className="mt-10 grid items-stretch gap-6 md:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-3xl bg-[#102D19] p-8 text-white shadow-xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#F35C02]">Growth Plan</p>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-5xl font-semibold">{growth.formatted}</span>
                <span className="text-sm text-white/70">/ month · {region.taxLabel}</span>
              </div>
              <p className="mt-1 text-xs font-medium text-[#F35C02]">
                Approximately {growthDaily} per day.
              </p>
              <p className="mt-4 text-xs font-bold uppercase tracking-wider text-white/80">
                Everything in AI Phone Ordering, plus:
              </p>
              <ul className="mt-3 space-y-2 text-sm text-white/90">
                {[
                  "AI Website Ordering (chat + voice)",
                  "Website Voice Ordering",
                  "Intelligent Menu Assistance",
                  "Direct Online Orders",
                  "Automated Payment Links",
                  "Website Brand Customisation",
                  "Kitchen Order Notifications",
                  "0% Order Commission",
                  `${region.currencySymbol}0 Setup Fee`,
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="size-4 shrink-0 text-emerald-400" /> {item}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-8 w-full rounded-full bg-[#F35C02] hover:bg-[#d95202]">
                <Link to={localizePath("/book", region)}>
                  Book a Free Demo <ArrowRight />
                </Link>
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div className="rounded-3xl border bg-background p-6 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Already on Starter ({starter.formatted}/mo)?
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Add AI Website Ordering for just{" "}
                  <strong className="text-foreground">
                    {region.currencySymbol}
                    {Math.max(0, growth.amount - starter.amount)} more per month
                  </strong>
                  .
                </p>
              </div>
              <div className="rounded-3xl border bg-background p-6 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Want Table Bookings Too?
                </p>
                <p className="mt-1 font-display text-3xl font-semibold">{complete.formatted}/mo</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Upgrade to the Complete plan and access all three AI services.
                </p>
                <Link
                  to={localizePath("/solutions/table-reservations", region)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Explore Complete Plan <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 14 — FAQs */}
      <section className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">FAQs</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Your Website Ordering Questions, Answered.
          </h2>
        </div>
        <div className="mt-10 divide-y border-y">
          {CHAT_FAQS.map(([q, a], idx) => (
            <details key={q} open={idx === 0} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-foreground">
                {q}
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-base transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-2.5 pr-8 text-sm leading-6 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Section 15 — Final CTA */}
      <section className="px-5 pb-14 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-16">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">
              YOUR CUSTOMERS ARE ALREADY ONLINE
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              They Found You.
              <span className="block italic">Now Let Them Order From You.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-white/90">
              Turn website visitors into direct customers with an intelligent ordering experience
              that reflects your brand, supports your team and helps you keep more of every sale.
            </p>
            <p className="mt-3 text-sm font-semibold">Your Website. Your Customers. Your Revenue.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                onClick={() => scrollToDemo("chat")}
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                Try AI Website Ordering <ArrowRight />
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-8 text-[#102D19] hover:bg-white/90"
              >
                <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
              </Button>
            </div>
            <p className="mt-6 text-xs font-semibold text-white/95">
              ✓ No App Download &nbsp; ✓ Zero Order Commission &nbsp; ✓ From {growth.formatted}/month
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
