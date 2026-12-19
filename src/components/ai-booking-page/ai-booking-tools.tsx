import { useState } from "react";
import { CalendarPlus, MailCheck, MessageSquarePlus, PencilLine, XCircle } from "lucide-react";

const AVAILABILITY_RULES = [
  { title: "Trading Hours", text: "Decide when your restaurant accepts reservations." },
  { title: "Lunch & Dinner Sessions", text: "Create separate booking windows for different dining periods." },
  { title: "Guest Capacity", text: "Set the maximum number of guests you can accommodate." },
  { title: "Dining Duration", text: "Configure how long each reservation occupies capacity." },
  { title: "Booking Intervals", text: "Control the time slots offered to customers." },
  { title: "Advance Reservations", text: "Decide how far ahead customers can book." },
  { title: "Group Booking Limits", text: "Set maximum guest numbers for automatic reservations." },
  { title: "Holiday Closures", text: "Block public holidays, private events and unavailable dates." },
  { title: "Special Opening Hours", text: "Adjust booking availability for special occasions." },
];

export function AvailabilityAndSelfServiceSection() {
  const [capacity, setCapacity] = useState(40);
  const [booked, setBooked] = useState(36);
  const [requested, setRequested] = useState(6);

  const remaining = Math.max(0, capacity - booked);
  const fits = requested <= remaining;

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      {/* Section 07 — Intelligent Availability Management */}
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          YOUR RESTAURANT. YOUR RULES.
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          You Decide When Guests Can Book.
          <span className="block text-primary">AI Takes Care of the Rest.</span>
        </h2>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {AVAILABILITY_RULES.map((rule) => (
          <div key={rule.title} className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="text-base font-semibold text-foreground">{rule.title}</h3>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{rule.text}</p>
          </div>
        ))}
      </div>

      {/* Interactive Capacity Tester */}
      <div className="mt-10 grid items-center gap-6 rounded-[2rem] border bg-[#102D19] p-6 text-white shadow-xl sm:p-8 lg:grid-cols-2">
        <div className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#F35C02]">
            Interactive Capacity Example
          </p>
          <label className="block text-xs">
            <div className="flex justify-between font-semibold text-white/85">
              <span>Seating capacity</span>
              <span>{capacity} guests</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={2}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
              className="mt-2 w-full accent-[#F35C02]"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-semibold text-white/85">
              <span>Existing reservations at 7:00 PM</span>
              <span>{booked} guests</span>
            </div>
            <input
              type="range"
              min={0}
              max={capacity}
              step={2}
              value={Math.min(booked, capacity)}
              onChange={(e) => setBooked(Number(e.target.value))}
              className="mt-2 w-full accent-[#F35C02]"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between font-semibold text-white/85">
              <span>Requested reservation</span>
              <span>{requested} guests</span>
            </div>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={requested}
              onChange={(e) => setRequested(Number(e.target.value))}
              className="mt-2 w-full accent-[#F35C02]"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-white/15 bg-black/25 p-5">
          <p className="text-xs font-semibold text-white/70">
            Remaining capacity at 7:00 PM:{" "}
            <strong className="text-white">{remaining} guests</strong>
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-[#F35C02]">
            AI Response
          </p>
          <p className="mt-2 text-sm leading-6 text-white/95">
            {fits
              ? `“We have a table available for ${requested} guests at 7:00 PM! May I take your name and number to confirm?”`
              : `“We don't have availability for ${requested} guests at 7:00 PM, but we can accommodate your group at 8:00 PM. Would you like me to reserve that for you?”`}
          </p>
        </div>
      </div>

      {/* Section 08 — Customer Self-Service */}
      <div className="mt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
            CONVENIENCE FOR EVERY GUEST
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            Plans Change. <span className="text-primary">Managing a Booking Should Be Easy.</span>
          </h2>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { icon: MailCheck, title: "Automated Confirmations", text: "Guests receive full reservation details right away." },
            { icon: PencilLine, title: "Modify Reservations", text: "Request date, time or party size changes subject to availability." },
            { icon: XCircle, title: "Cancel Reservations", text: "Cancel via management link to release reserved capacity." },
            { icon: CalendarPlus, title: "Add to Calendar", text: "Save bookings directly to Google Calendar or .ics." },
            { icon: MessageSquarePlus, title: "Special Requests", text: "Share celebrations, accessibility or seating preferences." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border bg-card p-5 shadow-sm">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-3.5 text-sm font-semibold">{title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
