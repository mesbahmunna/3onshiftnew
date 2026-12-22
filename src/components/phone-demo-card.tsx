import { PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";

const DEMO_PHONE = { label: "+61 481 608 046", href: "tel:+61481608046" };

export function PhoneDemoCard() {
  return (
    <div className="mt-5 flex flex-col items-center rounded-3xl border bg-secondary/30 px-4 py-12 text-center sm:py-16">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <PhoneCall className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
        Your next call, answered by AI
      </p>
      <a
        href={DEMO_PHONE.href}
        className="mt-3 rounded-md text-3xl font-semibold tracking-tight text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary sm:text-5xl"
      >
        {DEMO_PHONE.label}
      </a>
      <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">
        Ask about the menu, try a sample order or ask to book a table. Experience the conversation
        just like your guests would.
      </p>
      <Button asChild size="lg" className="mt-7 rounded-full px-8">
        <a href={DEMO_PHONE.href}>
          <PhoneCall aria-hidden="true" /> Call the AI demo
        </a>
      </Button>
      <p className="mt-4 text-xs text-muted-foreground">
        Tap to call, or dial the number from your phone.
      </p>
    </div>
  );
}
