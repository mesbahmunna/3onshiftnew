import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

type CellVal = boolean | string;

type MatrixCategory = {
  id: string;
  title: string;
  rows: { label: string; starter: CellVal; growth: CellVal; complete: CellVal }[];
};

function getMatrixCategories(region: RegionConfig): MatrixCategory[] {
  const { starter, growth, complete } = region.plans;
  return [
    {
      id: "core",
      title: "Core AI Services",
      rows: [
        { label: "AI Phone Ordering", starter: true, growth: true, complete: true },
        { label: "AI Website Ordering", starter: false, growth: true, complete: true },
        { label: "AI Table Booking", starter: false, growth: false, complete: true },
        {
          label: "Monthly Subscription",
          starter: starter.formatted,
          growth: growth.formatted,
          complete: complete.formatted,
        },
      ],
    },
    {
      id: "phone",
      title: "AI Phone Ordering",
      rows: [
        { label: "24/7 AI Call Answering", starter: true, growth: true, complete: true },
        { label: "Simultaneous Call Handling", starter: true, growth: true, complete: true },
        { label: "Existing Number Forwarding", starter: true, growth: true, complete: true },
        { label: "Multilingual AI Options", starter: true, growth: true, complete: true },
        { label: "Customised AI Greeting", starter: true, growth: true, complete: true },
        { label: "Menu Enquiries", starter: true, growth: true, complete: true },
        { label: "Automated Upselling", starter: true, growth: true, complete: true },
        { label: "Pickup and Delivery Orders", starter: true, growth: true, complete: true },
        { label: "SMS Order Confirmations", starter: true, growth: true, complete: true },
        { label: "Online Payment Links", starter: true, growth: true, complete: true },
        { label: "Human Handover", starter: true, growth: true, complete: true },
      ],
    },
    {
      id: "chat",
      title: "AI Website Ordering",
      rows: [
        { label: "Website AI Chat", starter: false, growth: true, complete: true },
        { label: "Website Voice Ordering", starter: false, growth: true, complete: true },
        { label: "Interactive Menu", starter: false, growth: true, complete: true },
        { label: "Website Order Customisation", starter: false, growth: true, complete: true },
        { label: "Branded Chat Interface", starter: false, growth: true, complete: true },
        { label: "Website Payment Links", starter: false, growth: true, complete: true },
        { label: "Shared Menu Management", starter: false, growth: true, complete: true },
      ],
    },
    {
      id: "booking",
      title: "AI Table Booking",
      rows: [
        { label: "AI Phone Reservations", starter: false, growth: false, complete: true },
        { label: "AI Chat Reservations", starter: false, growth: false, complete: true },
        { label: "Website Booking Calendar", starter: false, growth: false, complete: true },
        { label: "Live Availability Checks", starter: false, growth: false, complete: true },
        { label: "Booking Confirmations", starter: false, growth: false, complete: true },
        { label: "Guest Capacity Management", starter: false, growth: false, complete: true },
        { label: "Lunch and Dinner Sessions", starter: false, growth: false, complete: true },
        { label: "Holiday and Closure Management", starter: false, growth: false, complete: true },
        { label: "Booking Modifications", starter: false, growth: false, complete: true },
        { label: "Booking Cancellations", starter: false, growth: false, complete: true },
        { label: "Dedicated Booking Link", starter: false, growth: false, complete: true },
        { label: "Centralised Booking Calendar", starter: false, growth: false, complete: true },
      ],
    },
    {
      id: "management",
      title: "Restaurant Management",
      rows: [
        { label: "Restaurant Dashboard", starter: true, growth: true, complete: true },
        { label: "Digital Menu Management", starter: true, growth: true, complete: true },
        { label: "Menu Upload and Import", starter: true, growth: true, complete: true },
        { label: "Price and Availability Updates", starter: true, growth: true, complete: true },
        { label: "Kitchen Order Notifications", starter: true, growth: true, complete: true },
        { label: "Kitchen Tickets (print from dashboard)", starter: true, growth: true, complete: true },
        { label: "Payment Status Tracking", starter: true, growth: true, complete: true },
        { label: "Business Hours Management", starter: true, growth: true, complete: true },
        { label: "Order Commission", starter: "0%", growth: "0%", complete: "0%" },
        { label: "Booking Commission", starter: false, growth: false, complete: "0%" },
        {
          label: "Setup Fee",
          starter: `${region.currencySymbol}0`,
          growth: `${region.currencySymbol}0`,
          complete: `${region.currencySymbol}0`,
        },
      ],
    },
  ];
}

function renderCell(val: CellVal) {
  if (val === true) return <Check className="mx-auto size-4 text-success" />;
  if (val === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" />;
  return <span className="font-semibold text-foreground">{val}</span>;
}

export function DetailedComparisonSection({ region }: { region: RegionConfig }) {
  const categories = getMatrixCategories(region);
  const [openIds, setOpenIds] = useState<string[]>(["core", "phone", "chat", "booking", "management"]);

  const toggle = (id: string) =>
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
          COMPARE OUR PLANS
        </p>
        <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.6px] sm:text-5xl">
          Find the Right Fit <span className="text-primary">for Your Restaurant.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground">
          Explore everything included in each plan and choose the level of automation that suits
          your business.
        </p>
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground sm:hidden">
        Swipe sideways to see every plan →
      </p>
      <div
        tabIndex={0}
        role="region"
        aria-label="Detailed plan comparison table, scrolls sideways"
        className="mt-3 overflow-x-auto rounded-[2rem] border bg-card shadow-sm focus-visible:outline-2 focus-visible:outline-primary sm:mt-10"
      >
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <th className="w-[40%] px-6 py-4 text-left font-bold">Features</th>
              <th className="px-4 py-4 text-center font-bold">Starter</th>
              <th className="px-4 py-4 text-center font-bold">Growth</th>
              <th className="bg-emerald-50/90 px-4 py-4 text-center font-bold text-[#102D19]">
                Complete ⭐
              </th>
            </tr>
          </thead>
          <tbody>
            {categories.map((cat) => {
              const isOpen = openIds.includes(cat.id);
              return (
                <>
                  <tr key={`${cat.id}-head`} className="border-b bg-muted/30">
                    <td colSpan={4} className="px-6 py-3">
                      <button
                        type="button"
                        onClick={() => toggle(cat.id)}
                        className="flex w-full items-center justify-between text-left text-xs font-bold uppercase tracking-wider text-[#102D19]"
                        aria-expanded={isOpen}
                      >
                        <span>{cat.title}</span>
                        <ChevronDown
                          className={cn("size-4 transition-transform", isOpen && "rotate-180")}
                        />
                      </button>
                    </td>
                  </tr>
                  {isOpen &&
                    cat.rows.map((row) => (
                      <tr key={`${cat.id}-${row.label}`} className="border-b last:border-b-0">
                        <td className="px-6 py-3 text-foreground">{row.label}</td>
                        <td className="px-4 py-3 text-center">{renderCell(row.starter)}</td>
                        <td className="px-4 py-3 text-center">{renderCell(row.growth)}</td>
                        <td className="bg-emerald-50/45 px-4 py-3 text-center">
                          {renderCell(row.complete)}
                        </td>
                      </tr>
                    ))}
                </>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/20">
              <td className="px-6 py-5 text-xs text-muted-foreground">
                Prices in {region.currency}, {region.taxLabel}, per location.
              </td>
              <td className="px-4 py-5 text-center">
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
                </Button>
              </td>
              <td className="px-4 py-5 text-center">
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
                </Button>
              </td>
              <td className="bg-emerald-50/45 px-4 py-5 text-center">
                <Button
                  asChild
                  size="sm"
                  className="rounded-full bg-[#F35C02] text-white hover:bg-[#d95202]"
                >
                  <Link to={localizePath("/book", region)}>Book a Free Demo</Link>
                </Button>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
