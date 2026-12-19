import {
  AudioLines,
  CalendarDays,
  Check,
  FileText,
  MessageSquare,
  Phone,
  Printer,
  Sparkles,
} from "lucide-react";
import type { SolutionSlug } from "@/lib/marketing-data";

/**
 * Animated HTML/CSS featured preview cards used in the homepage "Complete platform" showcase.
 */
export function SolutionFeaturedVisual({ slug }: { slug: SolutionSlug }) {
  if (slug === "ai-phone-receptionist") {
    return <PhoneOrdersFeaturedVisual />;
  }
  if (slug === "website-widget") {
    return <WebsiteWidgetFeaturedVisual />;
  }
  return <TableReservationsFeaturedVisual />;
}

function PhoneOrdersFeaturedVisual() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-56 w-full flex-col justify-between overflow-hidden rounded-2xl border bg-gradient-to-br from-sidebar via-sidebar to-sidebar-accent p-3.5 text-sidebar-foreground shadow-inner"
    >
      <div className="dot-grid absolute inset-0 opacity-15" />

      {/* Top call bar */}
      <div className="relative flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-sidebar-border bg-sidebar-accent/80 px-2 py-0.5">
          <span className="relative flex size-1.5 shrink-0">
            <span className="anim-pulse-soft absolute inline-flex size-full rounded-full bg-success" />
            <span className="relative inline-flex size-1.5 rounded-full bg-success" />
          </span>
          <span className="text-[9.5px] font-semibold tracking-wide text-sidebar-foreground">
            AU AI Voice · 00:24
          </span>
        </div>
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-primary/20 px-2 py-0.5 text-[9.5px] font-semibold text-primary-foreground/95">
          <FileText className="size-2.5 shrink-0 text-primary" /> Menu PDF
        </span>
      </div>

      {/* Live audio waveform */}
      <div className="relative flex h-9 items-center justify-center gap-1 rounded-xl border border-sidebar-border/80 bg-sidebar-accent/55 px-3">
        <AudioLines className="mr-1.5 size-3.5 shrink-0 text-primary" />
        {[12, 22, 16, 28, 20, 30, 14, 24, 29, 18, 25, 14, 22, 16].map((height, idx) => (
          <span
            key={idx}
            className="sound-bar w-1 rounded-full bg-primary"
            style={{ height: `${Math.round(height * 0.68)}px` }}
          />
        ))}
      </div>

      {/* Floating validated kitchen ticket card */}
      <div className="anim-float-slow relative rounded-xl border bg-card p-2.5 text-card-foreground shadow-lg transition-transform duration-300 group-hover:-translate-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Printer className="size-3.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[10.5px] font-bold tracking-tight">
                Ticket #DL-9C14 · Pickup
              </p>
              <p className="truncate text-[9.5px] text-muted-foreground">
                2× Margherita · 1× Focaccia
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-success/15 px-2 py-0.5 text-[9.5px] font-semibold text-success">
            <Check className="size-2.5" /> Ready
          </span>
        </div>
      </div>
    </div>
  );
}

function WebsiteWidgetFeaturedVisual() {
  return (
    <div
      aria-hidden="true"
      className="relative h-56 w-full overflow-hidden rounded-2xl border bg-gradient-to-br from-muted/70 via-background to-accent/40 p-3 shadow-inner"
    >
      {/* Mini browser frame */}
      <div className="flex h-full flex-col justify-between overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b bg-muted/50 px-2.5 py-1.5">
          <div className="flex shrink-0 items-center gap-1">
            <span className="size-1.5 rounded-full bg-border" />
            <span className="size-1.5 rounded-full bg-border" />
            <span className="size-1.5 rounded-full bg-border" />
          </div>
          <span className="truncate whitespace-nowrap rounded-full border bg-card px-2 py-0.5 text-[9.5px] font-medium text-muted-foreground">
            bistro-verde.com.au
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-semibold text-secondary-foreground">
            embed.js
          </span>
        </div>

        {/* Mini chat conversation + live web call FAB */}
        <div className="relative flex flex-1 flex-col justify-between p-2.5">
          <div className="space-y-1.5">
            <div className="ml-auto w-fit max-w-[84%] rounded-xl rounded-tr-sm bg-muted px-2.5 py-1 text-[10px] font-medium text-foreground">
              “Gluten-free pasta for pickup?”
            </div>
            <div className="w-fit max-w-[88%] rounded-xl rounded-tl-sm bg-sidebar px-2.5 py-1 text-[10px] leading-snug text-sidebar-foreground shadow-sm">
              “Yes — Truffle Pasta ($26.50), ready in 18 mins.”
            </div>
          </div>

          {/* Bottom status + Floating customized widget pill */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border bg-muted/60 px-2 py-1">
              <span className="anim-typing-dot size-1 rounded-full bg-primary" />
              <span className="anim-typing-dot size-1 rounded-full bg-primary" />
              <span className="anim-typing-dot size-1 rounded-full bg-primary" />
              <span className="ml-0.5 text-[9px] font-medium text-muted-foreground">
                Chat &amp; Talk
              </span>
            </div>

            <div className="anim-float-delayed inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground shadow-md transition-transform duration-300 group-hover:scale-105">
              <MessageSquare className="size-2.5" />
              <span>Chat with AI</span>
              <span className="h-2.5 w-px bg-primary-foreground/30" />
              <Phone className="size-2.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TableReservationsFeaturedVisual() {
  return (
    <div
      aria-hidden="true"
      className="relative h-56 w-full overflow-hidden rounded-2xl border bg-gradient-to-br from-secondary/45 via-background to-muted/60 p-3 shadow-inner"
    >
      <div className="flex h-full flex-col justify-between rounded-xl border bg-card p-2.5 shadow-sm">
        {/* Header */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <CalendarDays className="size-3.5 shrink-0 text-primary" />
            <span className="text-[10.5px] font-bold tracking-tight">Reserve a Table</span>
          </div>
          <span className="whitespace-nowrap rounded-full bg-primary/10 px-2 py-0.5 text-[9.5px] font-semibold text-primary">
            reserve.js
          </span>
        </div>

        {/* Mini week calendar strip */}
        <div className="grid grid-cols-7 gap-1 text-center text-[9.5px]">
          {[
            ["Mo", "12", false],
            ["Tu", "13", false],
            ["We", "14", false],
            ["Th", "15", false],
            ["Fr", "16", true],
            ["Sa", "17", false],
            ["Su", "18", false],
          ].map(([day, num, active]) => (
            <div
              key={num as string}
              className={
                active
                  ? "relative rounded-lg bg-primary py-1 font-bold text-primary-foreground shadow-sm"
                  : "rounded-lg bg-muted/60 py-1 font-medium text-muted-foreground"
              }
            >
              <span className="block text-[8px] opacity-80">{day as string}</span>
              <span>{num as string}</span>
            </div>
          ))}
        </div>

        {/* Interactive time slots */}
        <div className="grid grid-cols-3 gap-1.5 text-center text-[9.5px] font-semibold">
          <span className="whitespace-nowrap rounded-lg border bg-background py-1 text-muted-foreground">
            6:00 PM
          </span>
          <span className="whitespace-nowrap rounded-lg bg-sidebar py-1 text-sidebar-foreground shadow-sm">
            7:30 PM ✓
          </span>
          <span className="whitespace-nowrap rounded-lg border bg-background py-1 text-muted-foreground">
            8:15 PM
          </span>
        </div>

        {/* Animated booking confirmation pill */}
        <div className="anim-float-slow flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-2.5 py-1.5 text-[9.5px] transition-transform duration-300 group-hover:-translate-y-0.5">
          <span className="flex min-w-0 items-center gap-1 whitespace-nowrap font-semibold text-foreground">
            <Sparkles className="size-3 shrink-0 text-success" /> Fri 7:30 PM · 4 Guests
          </span>
          <span className="shrink-0 whitespace-nowrap font-bold text-success">Confirmed ✓</span>
        </div>
      </div>
    </div>
  );
}
