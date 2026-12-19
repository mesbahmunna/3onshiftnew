import { demoWidgetSrc } from "@/lib/marketing-demo";
import { useState } from "react";
import { MessageSquare, Monitor, Smartphone } from "lucide-react";
import type { RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

const SWATCHES = [
  { hex: "#F35C02", name: "3onShift Orange" },
  { hex: "#102D19", name: "Forest Green" },
  { hex: "#7C1D2E", name: "Burgundy" },
  { hex: "#1D4ED8", name: "Royal Blue" },
  { hex: "#18181B", name: "Charcoal" },
];

export function BrandOwnershipAndCustomiser({ region }: { region: RegionConfig }) {
  const [venueName, setVenueName] = useState("ABC Pizza");
  const [assistantName, setAssistantName] = useState("AI Assistant");
  const [brandColor, setBrandColor] = useState("#F35C02");
  const [welcome, setWelcome] = useState("Hi! Welcome to ABC Pizza. Would you like to explore our menu, place an order or book a table?");
  const [mode, setMode] = useState<"chat" | "voice">("chat");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  const sampleSites = [
    {
      name: "Spice Garden",
      cuisine: "Indian Restaurant",
      bg: "#4A121F",
      accent: "#D4AF37",
      greeting: "Namaste! Craving butter chicken or garlic naan tonight?",
    },
    {
      name: "ABC Pizza",
      cuisine: "Italian Pizzeria",
      bg: "#102D19",
      accent: "#F5F1E8",
      greeting: "Ciao! Want to build a woodfired pizza for pickup or delivery?",
    },
    {
      name: "Burger House",
      cuisine: "Burger Restaurant",
      bg: "#141414",
      accent: "#FACC15",
      greeting: "Hey! Ready for smash burgers, loaded fries, or a shake?",
    },
  ];

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      {/* Section 07 — Brand Ownership */}
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          BUILD YOUR OWN BRAND
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          They Came Looking for You.
          <span className="block text-primary">Let Them Order From You.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Every dollar you spend promoting your restaurant should help build your own business. Keep
          your name, colours, menu, pricing, offers, and customer relationships.
        </p>
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {sampleSites.map((site) => (
          <div
            key={site.name}
            className="overflow-hidden rounded-3xl border shadow-sm"
            style={{ backgroundColor: site.bg, color: "#FFFFFF" }}
          >
            <div className="p-6">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                {site.cuisine}
              </p>
              <h3 className="mt-1 font-display text-2xl font-semibold" style={{ color: site.accent }}>
                {site.name}
              </h3>
              <div className="mt-5 rounded-2xl bg-white/10 p-4 text-xs leading-5">
                “{site.greeting}”
              </div>
              <div className="mt-4 flex justify-end">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold"
                  style={{ backgroundColor: site.accent, color: site.bg }}
                >
                  <MessageSquare className="size-3" /> Order with AI
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Section 08 — Interactive Brand Customisation */}
      <div className="mt-16 rounded-[2.25rem] border bg-card p-6 shadow-sm sm:p-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              MAKE IT YOURS
            </p>
            <h3 className="mt-2 text-2xl font-semibold tracking-[-0.6px] sm:text-4xl">
              See How AI Could Look on Your Website.
            </h3>
          </div>
          <div className="inline-flex rounded-full border bg-background p-1">
            <button
              type="button"
              onClick={() => setDevice("desktop")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold",
                device === "desktop" ? "bg-[#102D19] text-white" : "text-muted-foreground",
              )}
            >
              <Monitor className="size-3.5" /> Desktop
            </button>
            <button
              type="button"
              onClick={() => setDevice("mobile")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold",
                device === "mobile" ? "bg-[#102D19] text-white" : "text-muted-foreground",
              )}
            >
              <Smartphone className="size-3.5" /> Mobile
            </button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          {/* Controls */}
          <div className="space-y-4">
            <label className="block text-xs font-semibold text-foreground">
              Restaurant name
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm font-normal outline-none focus:border-primary"
              />
            </label>
            <label className="block text-xs font-semibold text-foreground">
              Assistant name
              <input
                type="text"
                value={assistantName}
                onChange={(e) => setAssistantName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm font-normal outline-none focus:border-primary"
              />
            </label>
            <div>
              <p className="text-xs font-semibold text-foreground">Brand colour</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    type="button"
                    aria-label={s.name}
                    onClick={() => setBrandColor(s.hex)}
                    style={{ backgroundColor: s.hex }}
                    className={cn(
                      "size-8 rounded-full border-2 transition-transform",
                      brandColor === s.hex ? "scale-110 border-foreground" : "border-white shadow",
                    )}
                  />
                ))}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:bg-muted">
                  <span
                    className="size-4 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: brandColor }}
                  />
                  <span>Custom Color</span>
                  <input
                    type="color"
                    aria-label="Custom Color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            <label className="block text-xs font-semibold text-foreground">
              Welcome message
              <textarea
                rows={2}
                value={welcome}
                onChange={(e) => setWelcome(e.target.value)}
                className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2 text-sm font-normal outline-none focus:border-primary"
              />
            </label>
            <div>
              <p className="text-xs font-semibold text-foreground">Mode</p>
              <div className="mt-1.5 inline-flex w-full rounded-xl border bg-background p-1">
                <button
                  type="button"
                  onClick={() => setMode("chat")}
                  className={cn(
                    "flex-1 rounded-lg py-1.5 text-xs font-semibold",
                    mode === "chat" ? "bg-muted text-foreground" : "text-muted-foreground",
                  )}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setMode("voice")}
                  className={cn(
                    "flex-1 rounded-lg py-1.5 text-xs font-semibold",
                    mode === "voice" ? "bg-muted text-foreground" : "text-muted-foreground",
                  )}
                >
                  Voice
                </button>
              </div>
            </div>
          </div>

          {/* Live Real Widget Preview */}
          <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border bg-muted/35 p-4 sm:p-6">
            <div
              className={cn(
                "overflow-hidden rounded-2xl border bg-background shadow-lg transition-all",
                device === "mobile" ? "w-full max-w-[360px]" : "w-full",
              )}
            >
              <iframe
                key={`${brandColor}-${mode}`}
                src={demoWidgetSrc(mode === "voice" ? "talk" : "chat", brandColor)}
                loading="lazy"
                title="3onShift live AI website widget demo"
                allow="microphone"
                className="h-[520px] w-full border-0"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
