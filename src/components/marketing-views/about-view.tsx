import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Globe, Heart, MessageSquare, PhoneCall, Sparkles } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";

const GLOBAL_CITIES = [
  { city: "Melbourne", country: "Australia", note: "Where it began" },
  { city: "New York", country: "United States", note: "Pizzeria rush" },
  { city: "London", country: "United Kingdom", note: "Curry house evenings" },
  { city: "Mumbai", country: "India", note: "Family kitchens" },
  { city: "Auckland", country: "New Zealand", note: "Neighbourhood cafés" },
];

const WAVE_BARS = [34, 68, 96, 52, 100, 76, 44, 88, 60, 38];

export function AboutView({ region: propRegion = DEFAULT_REGION }: { region?: RegionConfig }) {
  const region = useResolvedRegion(propRegion);

  return (
    <PublicLayout region={region}>
      {/* Chapter 1: Cinematic Hero */}
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-10 sm:px-8 sm:pt-10 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">OUR STORY</p>
            <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.06] tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              It All Started With a Ring.
              <span className="block italic text-primary">And Then Another One.</span>
            </h1>
            <div className="mt-7 space-y-4 text-base leading-8 text-muted-foreground">
              <p className="font-semibold text-foreground">
                Picture this. It's 7:30 on a Friday evening somewhere in Melbourne.
              </p>
              <p>
                The kitchen is firing. Tables are full. Takeaway orders are piling up. A waiter is
                carrying three plates, the chef is calling out an order, and somewhere behind the
                counter… <strong className="text-foreground">the phone rings. Nobody answers.</strong>
              </p>
              <p>
                Meanwhile, someone is browsing the restaurant's website, trying to place an order.
                Another customer wants to reserve a table for Saturday night.
              </p>
              <p>
                Three customers. Three opportunities. Everyone's busy. And possibly, three sales
                walking out the door before they even walked in.
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[2.25rem] border bg-[#102D19] shadow-2xl">
            <img
              src="/about-friday-rush.jpg"
              alt="Busy Melbourne restaurant during Friday night dinner rush with a ringing phone"
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="border-t border-white/10 bg-[#102D19] px-6 py-4 text-xs text-white/85">
              <span className="font-semibold text-[#F35C02]">7:30 PM · Friday Night</span> — That
              everyday reality captures the problem we set out to solve.
            </div>
          </div>
        </div>
      </section>

      {/* Chapter 2: Extra Pair of Hands */}
      <section className="border-y bg-card/60 py-10 sm:py-14">
        <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="size-6" />
          </span>
          <h2 className="mt-5 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
            What If Restaurants Had an Extra Pair of Hands?
          </h2>
          <div className="mx-auto mt-6 grid gap-3 text-left sm:grid-cols-2">
            {[
              "Someone who could answer the phone while everyone else was busy.",
              "Someone who knew every dish on the menu, every special offer and every available table.",
              "Someone who could help customers place orders, organise payments and confirm reservations.",
              "Someone who could do all of this simultaneously, day or night.",
            ].map((line) => (
              <div key={line} className="rounded-2xl border bg-background p-5 text-sm leading-6 text-foreground shadow-sm">
                {line}
              </div>
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground">
            That's where our curiosity about artificial intelligence met our passion for solving
            everyday business problems. And from that idea came{" "}
            <strong className="text-foreground">3onShift</strong>.
          </p>
        </div>
      </section>

      {/* Chapter 3: Why 3onShift? */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
            So, Why the Name <span className="text-primary">3onShift</span>?
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            If you've ever worked in hospitality, you've probably heard this question a thousand
            times: <strong className="text-foreground">“Who's on shift tonight?”</strong>
          </p>
        </div>

        {/* 3 + onShift Reveal Card */}
        <div className="mx-auto mt-10 flex max-w-xl items-center justify-center gap-4 rounded-3xl bg-[#102D19] px-8 py-9 text-white shadow-xl">
          <span className="font-display text-6xl font-bold text-[#F35C02] sm:text-7xl">3</span>
          <span className="text-3xl font-light text-white/40">+</span>
          <span className="font-display text-4xl font-semibold sm:text-5xl">onShift</span>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: PhoneCall,
              num: "01",
              title: "Answering the Phone",
              text: "Taking orders, answering questions and recommending something delicious to go with that meal.",
            },
            {
              icon: MessageSquare,
              num: "02",
              title: "Taking Website Orders",
              text: "Helping hungry customers explore the menu and order directly from the restaurant.",
            },
            {
              icon: CalendarDays,
              num: "03",
              title: "Managing Table Bookings",
              text: "Checking availability, taking reservations and keeping the booking calendar organised.",
            },
          ].map(({ icon: Icon, num, title, text }) => (
            <article key={num} className="rounded-3xl border bg-card p-6 shadow-sm">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <p className="mt-4 text-xs font-bold uppercase tracking-wider text-primary">{num}</p>
              <h3 className="mt-1 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>

        <p className="mt-8 text-center text-sm font-medium text-muted-foreground">
          The number <strong className="text-foreground">3</strong> represents what we do.{" "}
          <strong className="text-foreground">OnShift</strong> represents when we're there.{" "}
          <span className="block pt-1 font-semibold text-primary">
            One AI. Three Tasks. Always on Shift.
          </span>
        </p>
      </section>

      {/* Chapter 4: Behind Every Restaurant Is a Dream (with portrait photo) */}
      <section className="border-y bg-card/50 py-12">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:px-10">
          <div className="overflow-hidden rounded-[2rem] border shadow-lg">
            <img
              src="/about-owner-portrait.jpg"
              alt="Proud independent restaurant owner inside their neighbourhood bistro"
              className="aspect-[3/4] w-full object-cover"
            />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Zero-Commission Conviction
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
              Behind Every Restaurant Is a Dream
            </h2>
            <div className="mt-5 space-y-4 text-base leading-7 text-muted-foreground">
              <p>
                For some, it started with a family recipe. For others, it was a little food truck, a
                neighbourhood café or a lifelong ambition to open their own restaurant.
              </p>
              <p>
                Behind those businesses are early mornings, late nights, personal sacrifices and
                years of hard work. We understand that every order matters, every customer matters,
                and every dollar matters.
              </p>
              <p className="rounded-2xl border-l-4 border-[#F35C02] bg-card p-5 font-medium text-foreground shadow-sm">
                “You created the recipe. You prepared the food. You earned the customer. Why should
                your technology take a percentage of every meal you sell?”
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter 5: We Love Technology. We Love People Even More. (with hospitality photo) */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Heart className="size-5" />
            </span>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.6px] sm:text-4xl">
              We Love Technology. We Love People Even More.
            </h2>
            <div className="mt-5 space-y-4 text-base leading-7 text-muted-foreground">
              <p>
                AI can answer a phone. It can recommend a dessert. It can organise a reservation for
                eight people next Friday.
              </p>
              <p>
                But it can't recreate the warmth of your favourite restaurant owner remembering your
                name, the smile of a familiar waiter or the love that goes into a family recipe.
              </p>
              <p className="text-lg font-semibold text-primary">
                Let AI handle the routine. Let people deliver the hospitality.
              </p>
            </div>
          </div>
          <div className="overflow-hidden rounded-[2rem] border shadow-lg">
            <img
              src="/about-hospitality-people.jpg"
              alt="Restaurant owner and server presenting woodfired dishes to smiling guests"
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Chapter 6 & 7: Born in Australia. Making Noise Globally. */}
      <section className="border-t bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
              <Globe className="size-3.5" /> Global Vision
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
              Born in Australia. <span className="text-primary">Making Noise Globally.</span>
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">
              Different menus. Different languages. Different time zones. The same Friday night
              rush. And that's why we're building 3onShift for the world.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {GLOBAL_CITIES.map((item, idx) => (
              <div
                key={item.city}
                className={
                  idx === 0
                    ? "rounded-2xl border border-[#F35C02]/40 bg-[#102D19] p-5 text-center text-white shadow-md"
                    : "rounded-2xl border bg-background p-5 text-center shadow-sm"
                }
              >
                <p className={idx === 0 ? "text-xs font-bold text-[#F35C02]" : "text-xs font-semibold text-primary"}>
                  {item.country}
                </p>
                <p className="mt-1 font-display text-lg font-semibold">{item.city}</p>
                <p className={idx === 0 ? "mt-1 text-xs text-white/75" : "mt-1 text-xs text-muted-foreground"}>
                  {item.note}
                </p>
              </div>
            ))}
          </div>

          <div className="mx-auto mt-12 max-w-2xl text-center">
            <h3 className="text-2xl font-semibold tracking-[-0.6px]">
              And We're Just Getting Started.
            </h3>
            <p className="mt-3 text-sm leading-7 text-muted-foreground sm:text-base">
              We see a future where intelligent automation is as common in restaurants as the
              kitchen printer. One restaurant at a time.
            </p>
          </div>
        </div>
      </section>

      {/* Bold Orange Closing Banner */}
      <section className="px-5 py-12 sm:px-8 lg:px-10">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#F35C02] px-6 py-10 text-center text-white sm:px-12 sm:py-16">
          <div className="dot-grid absolute inset-0 opacity-15" />
          <div className="relative">
            <div className="mb-6 flex h-10 items-center justify-center gap-1.5" aria-hidden="true">
              {WAVE_BARS.map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-white/90"
                  style={{
                    height: `${h}%`,
                    animation: `pulse ${1.0 + (i % 4) * 0.2}s ease-in-out ${i * 0.08}s infinite alternate`,
                  }}
                />
              ))}
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">
              One AI. Three Tasks. Always on Shift.
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-[-0.6px] sm:text-5xl lg:text-6xl">
              So, Who's On Shift Tonight?
              <span className="block italic">We are.</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-white/90">
              Ready to answer your calls, take your orders and manage your bookings. You take care
              of the food. We'll take care of the rest.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-[#102D19] px-8 text-white hover:bg-[#102D19]/90"
              >
                <Link to={localizePath("/book", region)}>
                  Put 3onShift to Work <ArrowRight />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-8 text-[#102D19] hover:bg-white/90"
              >
                <Link to={localizePath("/solutions/website-widget", region)}>
                  Meet Your AI Assistant <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
