import { AUSTRALIAN_STATES, STATE_TIMEZONES } from "@/lib/format";

export type AdminRestaurantFilter = "all" | "live" | "paused" | "setup" | "no_phone" | "no_ghl";

export function filterAdminRestaurants<
  T extends {
    name: string;
    suburb: string;
    state: string;
    postcode: string;
    slug: string;
    phone_number: string | null;
    ghlConnected?: boolean;
    is_live: boolean;
    ai_paused: boolean;
    payoutState?: string;
  },
>(
  rows: T[],
  opts: {
    search?: string;
    status?: AdminRestaurantFilter;
    state?: string;
    payout?: string;
  },
): T[] {
  const q = opts.search?.trim().toLowerCase() ?? "";
  const state = opts.state?.trim().toUpperCase() ?? "";
  const status = opts.status ?? "all";

  return rows.filter((row) => {
    if (state && state !== "ALL" && row.state.toUpperCase() !== state) {
      return false;
    }
    if (opts.payout && opts.payout !== "all" && row.payoutState !== opts.payout) return false;
    if (status === "live" && (!row.is_live || row.ai_paused)) return false;
    if (status === "paused" && !row.ai_paused) return false;
    if (status === "setup" && row.is_live) return false;
    if (status === "no_phone" && Boolean(row.phone_number)) return false;
    if (status === "no_ghl" && Boolean(row.ghlConnected)) return false;

    if (!q) return true;
    const haystack = [row.name, row.suburb, row.postcode, row.slug, row.phone_number ?? ""]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function resolveStateTimezone(state: string): string {
  const upper = state.toUpperCase();
  if ((AUSTRALIAN_STATES as readonly string[]).includes(upper)) {
    return STATE_TIMEZONES[upper] ?? "Australia/Melbourne";
  }
  return "Australia/Melbourne";
}

// ----- Admin levels -----

export type AdminLevel = "full" | "support";
export const ADMIN_LEVELS: readonly AdminLevel[] = ["full", "support"];
export const ADMIN_LEVEL_LABELS: Record<AdminLevel, string> = {
  full: "Full admin",
  support: "Support",
};

/** What a level may do. "support" is everything both levels share. */
export type AdminCapability =
  "support" | "delete_restaurant" | "manage_admins" | "finance" | "platform_settings";

export function parseAdminLevel(value: unknown): AdminLevel | null {
  return value === "full" || value === "support" ? value : null;
}

/** Support admins view and fix restaurants; only full admins delete, manage admins or see finance. */
export function adminCan(level: AdminLevel, capability: AdminCapability): boolean {
  return level === "full" || capability === "support";
}

/** A change to one admin (null = not an admin) is allowed only while a full admin remains. */
export function canChangeAdminLevel(
  fullAdminCount: number,
  current: AdminLevel | null,
  next: AdminLevel | null,
): boolean {
  const after = fullAdminCount - (current === "full" ? 1 : 0) + (next === "full" ? 1 : 0);
  return after >= 1;
}

/** Only a full admin may block or unblock another admin. */
export function canBlockUser(actor: AdminLevel, targetIsAdmin: boolean): boolean {
  return !targetIsAdmin || actor === "full";
}

// ----- Admin history -----

export const ADMIN_ACTION_LABELS = {
  "restaurant.create": "Created restaurant",
  "restaurant.package": "Changed restaurant package",
  "restaurant.call_quality": "Changed call quality",
  "restaurant.update": "Changed restaurant settings",
  "restaurant.ghl_updated": "Updated GoHighLevel settings",
  "restaurant.ghl_key_rotated": "Rotated GoHighLevel API key",
  "restaurant.delete": "Deleted restaurant",
  "restaurant.hours": "Changed opening hours",
  "restaurant.delivery_areas": "Changed delivery areas",
  "restaurant.seating": "Saved seating area",
  "restaurant.special_date": "Saved special date",
  "restaurant.special_date_delete": "Removed special date",
  "menu.copy": "Copied menu from another restaurant",
  "menu.section_save": "Saved menu section",
  "menu.section_delete": "Deleted menu section",
  "menu.item_save": "Saved menu item",
  "menu.item_availability": "Changed menu item availability",
  "menu.item_delete": "Deleted menu item",
  "phone.assign": "Assigned AI number",
  "phone.release": "Released AI number",
  "phone.repair": "Repaired number call address",
  "phone.enable": "Made number available",
  "phone.disable": "Made number unavailable",
  "phone.enable_all": "Made all free numbers available",
  "phone.clear_request": "Cleared number request",
  "phone.review": "Reviewed business check",
  "user.invite": "Invited user",
  "user.profile": "Changed user details",
  "user.temp_password": "Issued temporary password",
  "user.role_set": "Set restaurant role",
  "user.role_remove": "Removed restaurant role",
  "user.block": "Blocked user",
  "user.unblock": "Unblocked user",
  "user.reset_sent": "Sent password reset email",
  "user.ownership": "Moved restaurant ownership",
  "admin.grant": "Made admin",
  "admin.level": "Changed admin level",
  "admin.revoke": "Removed admin",
  "activity.order_status": "Changed order status",
  "activity.reservation_status": "Changed reservation status",
  "activity.callback_status": "Changed callback status",
  "finance.payout_refresh": "Refreshed payout status",
  "finance.subscription_reconcile": "Refreshed subscription status from Stripe",
  "platform.settings": "Changed platform settings",
  "platform.billing_email": "Updated admin billing notification settings",
  "platform.plan_prices": "Updated subscription plan prices",
  "platform.regional_plan_prices": "Updated country plan prices",
  "platform.coupon_create": "Created coupon code",
  "platform.coupon_toggle": "Updated coupon code status",
  "platform.connection_test": "Ran connection tests",
  "note.add": "Added note",
  "note.delete": "Deleted note",
} as const;

export type AdminAction = keyof typeof ADMIN_ACTION_LABELS;

export const ADMIN_ACTION_GROUPS = {
  restaurant: "Restaurants",
  menu: "Menu",
  phone: "Phone",
  user: "Users",
  admin: "Admins",
  activity: "Orders and bookings",
  finance: "Finance",
  platform: "Platform settings",
  note: "Notes",
} as const;

export type AdminActionGroup = keyof typeof ADMIN_ACTION_GROUPS;

export function parseActionGroup(value: unknown): AdminActionGroup | null {
  return typeof value === "string" && value in ADMIN_ACTION_GROUPS
    ? (value as AdminActionGroup)
    : null;
}

export function adminActionLabel(action: string): string {
  return (ADMIN_ACTION_LABELS as Record<string, string>)[action] ?? action;
}

export type FieldChange = { from: unknown; to: unknown };

/** The fields of `patch` whose value differs from `before`, with both values. */
export function changedFields(
  before: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, FieldChange> {
  const changes: Record<string, FieldChange> = {};
  for (const [key, to] of Object.entries(patch)) {
    if (to === undefined) continue;
    const from = before[key] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to ?? null))
      changes[key] = { from, to: to ?? null };
  }
  return changes;
}

/** Shows a stored value in plain words for the history list. */
export function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  return "updated";
}

/** "reservation_max_party_size" -> "Reservation max party size". */
export function auditFieldLabel(field: string): string {
  const words = field
    .replace(/_cents$/, "")
    .replace(/_/g, " ")
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function isFieldChange(value: unknown): value is FieldChange {
  return typeof value === "object" && value !== null && "from" in value && "to" in value;
}

/** Turns the saved details of one change into short readable lines. */
export function auditDetailLines(details: Record<string, unknown>): string[] {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(details)) {
    if (key === "changes" && typeof value === "object" && value !== null) {
      for (const [field, change] of Object.entries(value)) {
        if (isFieldChange(change)) {
          lines.push(
            `${auditFieldLabel(field)}: ${formatAuditValue(change.from)} → ${formatAuditValue(change.to)}`,
          );
        }
      }
    } else if (key === "from" && "to" in details) {
      lines.push(`${formatAuditValue(value)} → ${formatAuditValue(details["to"])}`);
    } else if (key !== "to" && value !== null && value !== undefined && value !== "") {
      lines.push(
        `${auditFieldLabel(key.replace(/([A-Z])/g, " $1").toLowerCase())}: ${formatAuditValue(value)}`,
      );
    }
  }
  return lines;
}

// ----- Restaurant setup -----

export type SetupFacts = {
  hasDetails: boolean;
  hoursDays: number;
  menuItems: number;
  hasNumber: boolean;
  hadPhoneCall: boolean;
  isLive: boolean;
};

/** What a restaurant needs before it can take real calls, in order. */
export function setupChecklist(facts: SetupFacts & { hasGhl?: boolean }): { label: string; done: boolean }[] {
  return [
    { label: "Address", done: facts.hasDetails },
    { label: "Opening hours", done: facts.hoursDays > 0 },
    { label: "Menu", done: facts.menuItems > 0 },
    {
      label: facts.hasGhl !== undefined ? "GoHighLevel" : "AI number",
      done: facts.hasGhl !== undefined ? facts.hasGhl : facts.hasNumber,
    },
    { label: "First real call", done: facts.hadPhoneCall },
    { label: "Live", done: facts.isLive },
  ];
}

export const PAYOUT_STATE_LABELS: Record<string, string> = {
  not_started: "Not started",
  incomplete: "In progress",
  action_needed: "Needs action",
  in_review: "In review",
  ready: "Verified",
};

// ----- Users -----

export type AdminUserFilter =
  "all" | "admins" | "owners" | "staff" | "blocked" | "never_signed_in" | "no_restaurant";

export const ADMIN_USER_FILTERS: { id: AdminUserFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "admins", label: "Platform admins" },
  { id: "owners", label: "Owners" },
  { id: "staff", label: "Staff" },
  { id: "blocked", label: "Blocked" },
  { id: "never_signed_in", label: "Never signed in" },
  { id: "no_restaurant", label: "No restaurant" },
];

export function matchesUserFilter(
  user: {
    isPlatformAdmin: boolean;
    disabled: boolean;
    lastSignInAt: string | null;
    memberships: { role: string }[];
  },
  filter: AdminUserFilter,
): boolean {
  switch (filter) {
    case "admins":
      return user.isPlatformAdmin;
    case "owners":
      return user.memberships.some((m) => m.role === "owner");
    case "staff":
      return user.memberships.some((m) => m.role === "staff");
    case "blocked":
      return user.disabled;
    case "never_signed_in":
      return !user.lastSignInAt;
    case "no_restaurant":
      return user.memberships.length === 0;
    default:
      return true;
  }
}
