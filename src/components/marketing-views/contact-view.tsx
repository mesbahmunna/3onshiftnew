import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Globe,
  Headphones,
  LoaderCircle,
  Mail,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  ContactFinalCtaSection,
  ContactHeroSection,
  FloatingAiAssistant,
  HowCanWeHelpSection,
} from "@/components/contact-page/contact-sections";
import { PublicLayout } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useResolvedRegion } from "@/hooks/use-resolved-region";
import {
  ENQUIRY_TYPES,
  submitContactInquiry,
  type EnquiryType,
} from "@/lib/contact.functions";
import type { ContactTopic } from "@/lib/marketing-data";
import { DEFAULT_REGION, localizePath, type RegionConfig } from "@/lib/regions";
import { cn } from "@/lib/utils";

const COUNTRIES = [
  "Australia",
  "New Zealand",
  "India",
  "United Kingdom",
  "United States",
  "Canada",
  "Singapore",
  "United Arab Emirates",
  "Ireland",
  "Malaysia",
  "South Africa",
  "Germany",
  "France",
  "Netherlands",
  "Japan",
  "Other",
];

const SERVICE_OPTIONS = [
  "AI Phone Ordering",
  "AI Website Ordering",
  "AI Table Booking",
  "All Three Services",
  "Not Sure Yet",
];

function topicToEnquiryType(topic: ContactTopic): EnquiryType {
  switch (topic) {
    case "demo":
      return "Product Demonstration";
    case "setup":
      return "Restaurant Onboarding";
    case "multi-venue":
      return "Multi-Location & Enterprise";
    default:
      return "General Enquiry";
  }
}

function enquiryTypeToTopic(enquiryType: EnquiryType): ContactTopic {
  switch (enquiryType) {
    case "Product Demonstration":
    case "Sales & Pricing":
      return "demo";
    case "Restaurant Onboarding":
      return "setup";
    case "Multi-Location & Enterprise":
    case "Partnerships & Collaboration":
      return "multi-venue";
    default:
      return "general";
  }
}

export function ContactView({
  region: propRegion = DEFAULT_REGION,
  initialTopic = "demo",
}: {
  region?: RegionConfig;
  initialTopic?: ContactTopic | undefined;
}) {
  const region = useResolvedRegion(propRegion);
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    restaurantName: "",
    country: region.name,
    enquiryType: topicToEnquiryType(initialTopic) as EnquiryType,
    interestedServices: [] as string[],
    message: "",
    attachmentName: "",
  });
  const [countrySearch, setCountrySearch] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{ referenceId: string; routingDestination: string } | null>(
    null,
  );

  const showInterestedServices =
    form.enquiryType === "Sales & Pricing" || form.enquiryType === "Restaurant Onboarding";

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((c) => c.toLowerCase().includes(q));
  }, [countrySearch]);

  function scrollToElement(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSelectEnquiry(type: EnquiryType) {
    setForm((prev) => ({ ...prev, enquiryType: type }));
    setReceipt(null);
    scrollToElement("contact-form-section");
  }

  function toggleService(service: string) {
    setForm((prev) => {
      const exists = prev.interestedServices.includes(service);
      return {
        ...prev,
        interestedServices: exists
          ? prev.interestedServices.filter((s) => s !== service)
          : [...prev.interestedServices, service],
      };
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await submitContactInquiry({
        data: {
          name: form.name,
          email: form.email,
          ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
          ...(form.restaurantName.trim() ? { restaurantName: form.restaurantName.trim() } : {}),
          country: form.country,
          enquiryType: form.enquiryType,
          ...(showInterestedServices && form.interestedServices.length > 0
            ? { interestedServices: form.interestedServices }
            : {}),
          topic: enquiryTypeToTopic(form.enquiryType),
          message: form.message.trim(),
        },
      });
      setReceipt({
        referenceId: res.referenceId,
        routingDestination: res.routingDestination,
      });
      toast.success("Enquiry received! We'll be in touch shortly.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send enquiry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout region={region}>
      {/* Section 01: Hero */}
      <ContactHeroSection
        onScrollToDemo={() => void navigate({ to: localizePath("/book", region) })}
        onScrollToForm={() => scrollToElement("contact-form-section")}
      />

      {/* Section 02: How Can We Help? */}
      <HowCanWeHelpSection
        onSelectEnquiry={handleSelectEnquiry}
        onScrollToDemo={() => void navigate({ to: localizePath("/book", region) })}
      />

      {/* Section 03: Contact Information & Enquiry Form */}
      <section
        id="contact-form-section"
        className="scroll-mt-24 border-y bg-muted/30 py-10 sm:py-14"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              GET IN TOUCH
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.6px] text-[#102D19] sm:text-4xl">
              We&apos;d Love to Hear From You.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">
              Have a question, an idea or something you&apos;d like to discuss? Send us a message
              and our team will get back to you.
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-[0.82fr_1.18fr]">
            {/* Left Side: Contact Information */}
            <div className="space-y-4">
              {[
                {
                  icon: Mail,
                  title: "Email Us",
                  desc: "For general enquiries, product information and assistance.",
                  email: "hello@3onshift.com",
                },
                {
                  icon: Headphones,
                  title: "Customer Support",
                  desc: "For existing customers requiring account or technical assistance.",
                  email: "support@3onshift.com",
                },
                {
                  icon: Briefcase,
                  title: "Sales & Partnerships",
                  desc: "For business enquiries, enterprise solutions and collaboration opportunities.",
                  email: "sales@3onshift.com",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-3xl border bg-card p-6 shadow-sm">
                    <div className="flex items-start gap-4">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Icon className="size-5" />
                      </span>
                      <div>
                        <h3 className="font-sans text-base font-semibold text-[#102D19]">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.desc}</p>
                        <a
                          href={`mailto:${item.email}`}
                          className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
                        >
                          {item.email}
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="rounded-3xl border bg-[#102D19] p-6 text-white shadow-sm">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#F35C02]">
                  <Globe className="size-3.5" /> Our Global Presence
                </p>
                <p className="mt-2 font-serif text-lg font-semibold">
                  Founded in Melbourne, Australia.
                </p>
                <p className="mt-2 text-sm leading-6 text-white/75">
                  3onShift is available in Australia. For other countries, send us an enquiry and
                  we&apos;ll confirm availability for your location.
                </p>
              </div>
            </div>

            {/* Right Side: Enquiry Form */}
            <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
              {receipt ? (
                <div className="space-y-5 py-10 text-center">
                  <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-success/15 text-success">
                    <CheckCircle2 className="size-8" />
                  </span>
                  <h3 className="text-3xl font-semibold tracking-[-0.6px] text-[#102D19]">
                    Thank You for Getting in Touch!
                  </h3>
                  <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
                    We&apos;ve received your enquiry and our team will be in touch shortly.
                  </p>
                  <div className="mx-auto inline-flex flex-col items-center rounded-2xl border bg-muted/40 px-6 py-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Your enquiry reference
                    </span>
                    <code className="mt-1 font-mono text-lg font-bold text-[#102D19]">
                      {receipt.referenceId}
                    </code>
                    <span className="mt-1 text-[11px] text-muted-foreground">
                      Routed to: {receipt.routingDestination}
                    </span>
                  </div>
                  <p className="mx-auto max-w-md text-sm text-muted-foreground">
                    In the meantime, feel free to experience our AI assistant or explore our
                    subscription plans.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <Button asChild className="rounded-full bg-primary px-6 text-primary-foreground">
                      <Link to={localizePath("/demo", region)}>
                        Try AI Live <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" className="rounded-full px-6">
                      <Link to={localizePath("/pricing", region)}>Explore Pricing</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="rounded-full"
                      onClick={() => {
                        setReceipt(null);
                        setForm((prev) => ({
                          ...prev,
                          name: "",
                          email: "",
                          phone: "",
                          restaurantName: "",
                          interestedServices: [],
                          message: "",
                          attachmentName: "",
                        }));
                      }}
                    >
                      Send another message
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="border-b pb-4">
                    <h3 className="font-sans text-xl font-semibold text-[#102D19]">
                      Send Us a Message
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Tell us a little about yourself and how we can help.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-name">
                        Full Name <span className="text-primary">*</span>
                      </Label>
                      <Input
                        id="contact-name"
                        required
                        minLength={2}
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Alex Nguyen"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-email">
                        Email Address <span className="text-primary">*</span>
                      </Label>
                      <Input
                        id="contact-email"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="owner@restaurant.com"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-phone">Contact Number</Label>
                      <Input
                        id="contact-phone"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder={region.samplePhone}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-restaurant">Restaurant / Business Name</Label>
                      <Input
                        id="contact-restaurant"
                        value={form.restaurantName}
                        onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
                        placeholder="Bistro Verde"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>
                        Country <span className="text-primary">*</span>
                      </Label>
                      <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm"
                          >
                            <span className="truncate">{form.country}</span>
                            <Search className="size-3.5 text-muted-foreground" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-72 p-2">
                          <Input
                            placeholder="Search country…"
                            value={countrySearch}
                            onChange={(e) => setCountrySearch(e.target.value)}
                            className="mb-2 h-9"
                          />
                          <div className="max-h-52 space-y-0.5 overflow-y-auto">
                            {filteredCountries.map((country) => (
                              <button
                                key={country}
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({ ...prev, country }));
                                  setCountryOpen(false);
                                  setCountrySearch("");
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted",
                                  form.country === country && "bg-primary/10 font-medium text-primary",
                                )}
                              >
                                <span>{country}</span>
                                {form.country === country && <Check className="size-3.5" />}
                              </button>
                            ))}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-enquiry-type">
                        Enquiry Type <span className="text-primary">*</span>
                      </Label>
                      <select
                        id="contact-enquiry-type"
                        required
                        value={form.enquiryType}
                        onChange={(e) =>
                          setForm({ ...form, enquiryType: e.target.value as EnquiryType })
                        }
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        {ENQUIRY_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {showInterestedServices && (
                    <div className="space-y-2 rounded-2xl border bg-muted/30 p-4">
                      <Label className="text-sm font-semibold text-[#102D19]">
                        Interested Services
                      </Label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {SERVICE_OPTIONS.map((service) => {
                          const checked = form.interestedServices.includes(service);
                          return (
                            <label
                              key={service}
                              className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleService(service)}
                              />
                              <span>{service}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-message">
                      Message <span className="text-primary">*</span>
                    </Label>
                    <Textarea
                      id="contact-message"
                      required
                      minLength={10}
                      rows={4}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder="Tell us about your restaurant, your requirements or any questions you have."
                    />
                  </div>

                  <p className="text-xs leading-5 text-muted-foreground">
                    By submitting this form, you agree to our{" "}
                    <Link
                      to="/privacy-policy"
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Privacy Policy
                    </Link>{" "}
                    and acknowledge that our team may contact you regarding your enquiry. Please
                    avoid including passwords, payment card details or sensitive customer
                    information.
                  </p>

                  <Button
                    type="submit"
                    size="lg"
                    disabled={submitting}
                    className="w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {submitting && <LoaderCircle className="size-4 animate-spin" />}
                    Send My Enquiry <ArrowRight className="size-4" />
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 07: Final CTA */}
      <ContactFinalCtaSection
        region={region}
        onScrollToDemo={() => void navigate({ to: localizePath("/book", region) })}
      />

      {/* Floating "Talk to 3onShift AI" Assistant */}
      <FloatingAiAssistant
        region={region}
        onScrollToDemo={() => void navigate({ to: localizePath("/book", region) })}
        onSelectEnquiry={handleSelectEnquiry}
      />
    </PublicLayout>
  );
}
