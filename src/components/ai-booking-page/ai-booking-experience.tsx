import { useState } from "react";
import {
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  MessageSquare,
  Mic,
  PhoneCall,
  RefreshCw,
  Users,
} from "lucide-react";
import { demoReserveSrc, demoWidgetSrc } from "@/lib/marketing-demo";
import { cn } from "@/lib/utils";

const JOURNEY_STEPS = [
  {
    num: "01",
    icon: PhoneCall,
    title: "Customer Connects",
    text: "Guests call your restaurant, chat with your AI assistant or open the booking calendar on your website.",
  },
  {
    num: "02",
    icon: Users,
    title: "AI Collects Booking Details",
    text: "Your AI identifies the preferred date, time, number of guests and relevant reservation requirements.",
  },
  {
    num: "03",
    icon: Clock,
    title: "Live Availability Check",
    text: "3onShift checks your configured seating capacity, existing reservations, opening hours and dining availability.",
  },
  {
    num: "04",
    icon: RefreshCw,
    title: "Available Times Are Offered",
    text: "If the preferred time is unavailable, the system suggests alternative available times.",
  },
  {
    num: "05",
    icon: CalendarCheck2,
    title: "Reservation Confirmed",
    text: "The customer confirms their details and receives a booking confirmation with the relevant booking information.",
  },
  {
    num: "06",
    icon: LayoutDashboard,
    title: "Your Restaurant Is Updated",
    text: "The reservation appears in your central booking dashboard, updating availability across connected booking channels.",
  },
];

const SAMPLE_RESERVATIONS = [
  { time: "6:00 PM", guest: "James Wilson", guests: 2, source: "AI Phone", status: "Confirmed" },
  { time: "6:30 PM", guest: "Priya Sharma", guests: 4, source: "Website", status: "Confirmed" },
  { time: "7:00 PM", guest: "Michael Lee", guests: 6, source: "AI Chat", status: "Confirmed" },
  { time: "7:30 PM", guest: "Sarah Mitchell", guests: 4, source: "AI Phone", status: "Confirmed" },
  { time: "8:00 PM", guest: "Olivia Brown", guests: 2, source: "Website", status: "Confirmed" },
];

export function BookingLiveDemoSection() {
  const [channel, setChannel] = useState<"online" | "phone" | "chat">("online");

  return (
    <section
      id="experience-booking"
      className="mx-auto max-w-7xl scroll-mt-20 px-5 py-12 sm:px-8 lg:px-10"
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          EXPERIENCE IT YOURSELF
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          A Table for Two?
          <span className="block text-primary">Go Ahead. Make a Booking.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
          Experience how easy it is for your customers to reserve a table — by phone, website chat,
          or directly on the live booking calendar.
        </p>

        <div className="mt-6 inline-flex flex-wrap justify-center gap-1 rounded-full border bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setChannel("online")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
              channel === "online"
                ? "bg-[#102D19] text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarDays className="size-3.5" /> Book Online
          </button>
          <button
            type="button"
            onClick={() => setChannel("phone")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
              channel === "phone"
                ? "bg-[#F35C02] text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Mic className="size-3.5" /> Book by Phone
          </button>
          <button
            type="button"
            onClick={() => setChannel("chat")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
              channel === "chat"
                ? "bg-[#F35C02] text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <MessageSquare className="size-3.5" /> Book by Chat
          </button>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-[2rem] border bg-card p-4 shadow-xl sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
            <span className="size-2 animate-pulse rounded-full bg-success" />
            {channel === "online"
              ? "Live Online Booking Calendar"
              : channel === "phone"
                ? "Live AI Voice Booking Demo"
                : "Live AI Chat Booking Demo"}
          </span>
          <span className="text-[11px] font-medium text-muted-foreground">
            One shared live calendar
          </span>
        </div>

        {channel === "online" ? (
          <iframe
            key="reserve-calendar"
            src={demoReserveSrc()}
            title="Live sample: table booking calendar for a demo restaurant"
            loading="lazy"
            className="h-[min(780px,85svh)] min-h-[660px] w-full rounded-2xl border bg-background"
          />
        ) : (
          <iframe
            key={`booking-widget-${channel}`}
            src={demoWidgetSrc(channel === "phone" ? "talk" : "chat")}
            title="Live sample: book a table with the AI at a demo restaurant"
            allow="microphone"
            loading="lazy"
            className="h-[min(740px,85svh)] min-h-[620px] w-full rounded-2xl border bg-background"
          />
        )}
      </div>
    </section>
  );
}

export function BookingJourneyAndDashboardSection() {
  return (
    <section className="border-y bg-card/50 py-12">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section 05 — How It Works */}
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">HOW IT WORKS</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            From Booking Request <span className="text-primary">to Reserved Table.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-base text-muted-foreground">
            One intelligent reservation system working behind every customer interaction.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {JOURNEY_STEPS.map(({ num, icon: Icon, title, text }) => (
            <article key={num} className="rounded-3xl border bg-background p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <span className="text-xs font-bold tracking-wider text-primary">{num}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>

        {/* Animated Branching Flowchart */}
        <div className="mt-10 rounded-[2rem] border bg-background p-6 shadow-sm sm:p-10">
          <p className="mb-6 text-center text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Complete Booking Flow
          </p>
          <div className="mx-auto flex max-w-2xl flex-col items-center">
            <div className="grid w-full max-w-lg grid-cols-3 gap-2 text-center text-[11px] font-bold sm:text-xs">
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-2 py-3 text-[#102D19]">
                Phone Booking
              </div>
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-2 py-3 text-[#102D19]">
                Website Chat
              </div>
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-2 py-3 text-[#102D19]">
                Online Calendar
              </div>
            </div>
            <div
              className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]"
              aria-hidden="true"
            />
            <div className="w-full max-w-xs rounded-2xl bg-[#102D19] px-5 py-3 text-center text-sm font-semibold text-white shadow-md">
              3onShift AI Table Booking
            </div>
            <div
              className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]"
              aria-hidden="true"
            />
            <div className="w-full max-w-xs rounded-2xl border bg-card px-5 py-3 text-center text-sm font-semibold shadow-sm">
              Collect Guest Details → Check Live Availability
            </div>
            <div
              className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]"
              aria-hidden="true"
            />
            <div className="rounded-full border-2 border-dashed border-[#F35C02] bg-[#102D19] px-6 py-2 text-xs font-bold uppercase tracking-wider text-white">
              Preferred Time Available?
            </div>
            <div
              className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]"
              aria-hidden="true"
            />
            <div className="grid w-full max-w-md grid-cols-2 gap-3 text-xs font-bold">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-3 text-center text-[#102D19]">
                Yes → Confirm Reservation
              </div>
              <div className="rounded-2xl border border-[#F35C02]/40 bg-[#F35C02]/10 px-3 py-3 text-center text-[#102D19]">
                No → Suggest Alternative Times
              </div>
            </div>
            <div
              className="h-5 w-0.5 border-l-2 border-dashed border-[#F35C02]"
              aria-hidden="true"
            />
            <div className="grid w-full max-w-md grid-cols-2 gap-3 text-xs font-semibold">
              <div className="rounded-2xl border bg-card px-3 py-3 text-center">
                Guest Receives Confirmation
              </div>
              <div className="rounded-2xl border bg-card px-3 py-3 text-center">
                Dashboard &amp; Channels Updated
              </div>
            </div>
          </div>
          <p className="mt-6 text-center text-xs font-semibold text-muted-foreground">
            Three ways to book. One calendar. Everyone stays updated.
          </p>
        </div>

        {/* Section 06 — Centralised Dashboard Preview */}
        <div className="mt-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              EVERY RESERVATION IN ONE PLACE
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Phone. Chat. Website.
              <span className="block text-primary">One Connected Calendar.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
              Connected booking channels share the same availability information, helping prevent
              conflicting reservations.
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-[2rem] border bg-card shadow-sm">
            <div className="grid grid-cols-2 gap-4 border-b bg-[#102D19] px-6 py-5 text-center text-white sm:grid-cols-4">
              <div>
                <p className="font-display text-2xl font-semibold text-[#F35C02]">24</p>
                <p className="text-[11px] uppercase tracking-wider text-white/75">
                  Today's Reservations
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold">86</p>
                <p className="text-[11px] uppercase tracking-wider text-white/75">
                  Expected Guests
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-emerald-400">14</p>
                <p className="text-[11px] uppercase tracking-wider text-white/75">
                  Available Capacity
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold">2</p>
                <p className="text-[11px] uppercase tracking-wider text-white/75">Cancellations</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="px-6 py-3.5 font-bold">Time</th>
                    <th className="px-6 py-3.5 font-bold">Customer</th>
                    <th className="px-6 py-3.5 font-bold">Guests</th>
                    <th className="px-6 py-3.5 font-bold">Booking Source</th>
                    <th className="px-6 py-3.5 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {SAMPLE_RESERVATIONS.map((r) => (
                    <tr key={`${r.time}-${r.guest}`}>
                      <td className="px-6 py-3.5 font-semibold">{r.time}</td>
                      <td className="px-6 py-3.5">{r.guest}</td>
                      <td className="px-6 py-3.5">{r.guests}</td>
                      <td className="px-6 py-3.5">
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {r.source}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                          <CheckCircle2 className="size-3.5" /> {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t px-6 py-3 text-center text-[11px] text-muted-foreground">
              These figures are demonstration data only.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
