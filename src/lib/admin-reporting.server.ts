// Read-only data access for the admin dashboard reports. Server only; nothing here writes.
import type { AdminDb } from "@/lib/admin-audit.server";
import type { OverviewPeriod } from "@/lib/admin-overview";
import {
  type BusinessRestaurantRow,
  type CallRow,
  type OrderRow,
  type ReportMode,
  type ReservationRow,
  type RestaurantFacts,
  type ServiceEvidence,
  KITCHEN_GRACE_MINUTES,
  STALE_CALL_MS,
  buildAlerts,
  buildOperations,
  buildServiceHealth,
  callChannel,
  inRange,
  isTestCall,
  isTestRecord,
  matchesMode,
  orderMoneySummary,
  resolveReportRange,
  summariseCalls,
  summariseSubscriptions,
  unacknowledgedPaidOrders,
} from "@/lib/admin-reporting";
import { payoutState } from "@/lib/payout-rules";
import { PHONE_PUBLIC_ORIGIN, PHONE_VOICE_PATH } from "@/lib/phone-rules";
import { buildPaymentsEnv, readPlans } from "@/lib/subscriptions.server";
import { listOwnedNumbers, phoneProviderReady } from "@/lib/twilio.server";

export type ReportFilters = {
  period: OverviewPeriod;
  from?: string | undefined;
  to?: string | undefined;
  timeZone: string;
  mode: ReportMode;
  restaurantId?: string | undefined;
};

const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const DAY_MS = 86_400_000;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Reads every row of a query a page at a time, newest first. A failed page or the row limit
 * is reported as a warning and the rows read so far are kept, so one bad read never blanks
 * the whole report.
 */
async function readAll<T>(
  label: string,
  page: (first: number, last: number) => PromiseLike<PageResult<T>>,
  warnings: string[],
): Promise<T[]> {
  const rows: T[] = [];
  for (let index = 0; index < MAX_PAGES; index++) {
    const { data, error } = await page(index * PAGE_SIZE, (index + 1) * PAGE_SIZE - 1);
    if (error) {
      console.error(`Admin report read failed (${label}):`, error.message);
      warnings.push(`${label} could not be loaded in full, so figures that use them are incomplete.`);
      return rows;
    }
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
  warnings.push(
    `${label}: only the newest ${(MAX_PAGES * PAGE_SIZE).toLocaleString("en-AU")} records were counted. Choose a shorter period for complete figures.`,
  );
  return rows;
}

const CALL_COLUMNS =
  "id, restaurant_id, direction, access_source, purpose, outcome, started_at, ended_at, error_message, usage_seconds";
const ORDER_COLUMNS =
  "id, restaurant_id, call_id, source, status, order_type, total_cents, payment_status, paid_at, created_at";

async function readCalls(db: AdminDb, from: Date, to: Date, restaurantId: string | undefined, warnings: string[]) {
  return readAll<CallRow>(
    "Calls",
    (first, last) => {
      let query = db
        .from("calls")
        .select(CALL_COLUMNS)
        .gte("started_at", from.toISOString())
        .lt("started_at", to.toISOString());
      if (restaurantId) query = query.eq("restaurant_id", restaurantId);
      return query.order("started_at", { ascending: false }).order("id").range(first, last);
    },
    warnings,
  );
}

async function readOrders(db: AdminDb, from: Date, to: Date, restaurantId: string | undefined, warnings: string[]) {
  return readAll<OrderRow>(
    "Orders",
    (first, last) => {
      let query = db
        .from("orders")
        .select(ORDER_COLUMNS)
        .gte("created_at", from.toISOString())
        .lt("created_at", to.toISOString());
      if (restaurantId) query = query.eq("restaurant_id", restaurantId);
      return query.order("created_at", { ascending: false }).order("id").range(first, last);
    },
    warnings,
  );
}

async function readReservations(db: AdminDb, from: Date, to: Date, restaurantId: string | undefined, warnings: string[]) {
  return readAll<ReservationRow>(
    "Reservations",
    (first, last) => {
      let query = db
        .from("reservations")
        .select("id, restaurant_id, call_id, source, status, created_at")
        .gte("created_at", from.toISOString())
        .lt("created_at", to.toISOString());
      if (restaurantId) query = query.eq("restaurant_id", restaurantId);
      return query.order("created_at", { ascending: false }).order("id").range(first, last);
    },
    warnings,
  );
}

/** Restaurants with the setup facts the reports need. Throws when the list itself cannot be read. */
async function readRestaurantFacts(db: AdminDb, warnings: string[]): Promise<RestaurantFacts[]> {
  const [{ data: restaurants, error }, stats] = await Promise.all([
    db
      .from("restaurants")
      .select(
        "id, name, suburb, phone_number, is_live, ai_paused, onboarding_step, package, created_at, address_line1",
      )
      .order("name"),
    db.rpc("admin_restaurant_stats"),
  ]);
  if (error) {
    console.error("Admin report read failed (restaurants):", error.message);
    throw new Error("Could not load restaurants");
  }
  if (stats.error) {
    console.error("Admin report read failed (restaurant stats):", stats.error.message);
    warnings.push("Setup progress and last activity could not be loaded.");
  }
  const byId = new Map((stats.data ?? []).map((row) => [row.restaurant_id, row]));
  return restaurants.map((row) => {
    const facts = byId.get(row.id);
    return {
      id: row.id,
      name: row.name,
      suburb: row.suburb,
      phone_number: row.phone_number,
      is_live: row.is_live,
      ai_paused: row.ai_paused,
      onboarding_step: row.onboarding_step,
      package: row.package,
      created_at: row.created_at,
      hasDetails: Boolean(row.address_line1.trim() && row.suburb.trim()),
      // Without the stats nothing is known, so no "missing menu" alert is raised from a guess.
      menuItems: facts?.menu_items ?? (stats.error ? 1 : 0),
      hoursDays: facts?.hours_days ?? (stats.error ? 1 : 0),
      lastCallAt: facts?.last_call_at ?? null,
      lastOrderAt: facts?.last_order_at ?? null,
      firstPhoneCallAt: facts?.first_phone_call_at ?? null,
    };
  });
}

/** Conversations linked from orders or reservations that started before the window. */
async function readLinkedCalls(
  db: AdminDb,
  known: readonly CallRow[],
  rows: readonly { call_id: string | null }[],
  warnings: string[],
) {
  const linked = new Map<string, Pick<CallRow, "access_source" | "purpose">>(known.map((row) => [row.id, row]));
  const missing = [...new Set(rows.flatMap((row) => (row.call_id && !linked.has(row.call_id) ? [row.call_id] : [])))];
  for (let index = 0; index < missing.length; index += 200) {
    const { data, error } = await db
      .from("calls")
      .select("id, access_source, purpose")
      .in("id", missing.slice(index, index + 200));
    if (error) {
      warnings.push("Some linked conversations could not be loaded, so a few orders show as not linked.");
      break;
    }
    for (const row of data) linked.set(row.id, row);
  }
  return linked;
}

function rangeOutput(range: ReturnType<typeof resolveReportRange>) {
  return {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    previousFrom: range.previousFrom.toISOString(),
    custom: range.custom,
    fromDate: range.fromDate,
    toDate: range.toDate,
    elapsedDays: (range.to.getTime() - range.from.getTime()) / DAY_MS,
  };
}

/** Current-state alerts from real records. Independent of the report filters. */
async function readAlerts(db: AdminDb, restaurants: RestaurantFacts[], includeFinance: boolean, now: Date, warnings: string[]) {
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const dayAgo = new Date(now.getTime() - DAY_MS).toISOString();
  const staleBefore = new Date(now.getTime() - STALE_CALL_MS).toISOString();
  const [paid, callbacks, requests, failedCalls, stale, payouts] = await Promise.all([
    db
      .from("orders")
      .select("id, restaurant_id, payment_status, paid_at, status, source")
      .eq("payment_status", "paid")
      .eq("status", "new")
      .neq("source", "test")
      .limit(500),
    db.from("callback_requests").select("restaurant_id").eq("status", "new").lt("created_at", hourAgo).limit(500),
    db.from("phone_number_requests").select("restaurant_id, requested_number").eq("status", "failed"),
    db
      .from("calls")
      .select("id", { count: "exact", head: true })
      .neq("direction", "test")
      .gte("started_at", dayAgo)
      .or("outcome.eq.failed,error_message.not.is.null"),
    db
      .from("calls")
      .select("id", { count: "exact", head: true })
      .neq("direction", "test")
      .eq("outcome", "in_progress")
      .lt("started_at", staleBefore),
    includeFinance
      ? db
          .from("restaurant_payout_accounts")
          .select("id, restaurant_id, environment, details_submitted, charges_enabled, payouts_enabled, requirements_due")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (paid.error || callbacks.error || requests.error || failedCalls.error || stale.error || payouts.error) {
    warnings.push("Some live alerts could not be checked, so the alert list may be incomplete.");
  }

  // Numbers whose call address no longer points at 3onShift cannot take calls.
  let wrongAddress: { phoneNumber: string; restaurantId: string }[] = [];
  if (phoneProviderReady().connected) {
    try {
      const voiceUrl = `${PHONE_PUBLIC_ORIGIN}${PHONE_VOICE_PATH}`;
      const byNumber = new Map((await listOwnedNumbers()).map((row) => [row.phone_number, row]));
      wrongAddress = restaurants.flatMap((row) => {
        const number = row.phone_number ? byNumber.get(row.phone_number) : undefined;
        return number && number.voice_url !== voiceUrl
          ? [{ phoneNumber: number.phone_number, restaurantId: row.id }]
          : [];
      });
    } catch (error) {
      console.error("Number address check failed:", error instanceof Error ? error.message : error);
      warnings.push("Number call addresses could not be checked with the phone provider.");
    }
  }

  return buildAlerts(
    {
      restaurants,
      wrongAddress,
      failedRequests: requests.data ?? [],
      paidOrders: paid.data ?? [],
      waitingCallbacks: callbacks.data ?? [],
      errorCalls24h: failedCalls.count ?? 0,
      staleCalls: stale.count ?? 0,
      payoutsNeedingDetails: (payouts.data ?? []).flatMap((account) =>
        payoutState({
          detailsSubmitted: account.details_submitted,
          chargesEnabled: account.charges_enabled,
          payoutsEnabled: account.payouts_enabled,
          requirementsDue: account.requirements_due,
        }) === "action_needed"
          ? [{ id: account.id, restaurant_id: account.restaurant_id, test: account.environment === "sandbox" }]
          : [],
      ),
    },
    now,
  );
}

/** Operations tab: activity for the window, live alerts and recent records. Holds no money figures. */
export async function readOperationsReport(db: AdminDb, filters: ReportFilters, includeFinanceAlerts: boolean) {
  const now = new Date();
  const warnings: string[] = [];
  const range = resolveReportRange(filters, now);
  const allRestaurants = await readRestaurantFacts(db, warnings);
  const restaurants = filters.restaurantId
    ? allRestaurants.filter((row) => row.id === filters.restaurantId)
    : allRestaurants;

  const [allCalls, allOrders, allReservations, alerts, userCount] = await Promise.all([
    readCalls(db, range.previousFrom, range.to, filters.restaurantId, warnings),
    readOrders(db, range.previousFrom, range.to, filters.restaurantId, warnings),
    readReservations(db, range.previousFrom, range.to, filters.restaurantId, warnings),
    readAlerts(db, allRestaurants, includeFinanceAlerts, now, warnings),
    db.from("profiles").select("id", { count: "exact", head: true }),
  ]);
  const calls = allCalls.filter((row) => matchesMode(isTestCall(row), filters.mode));
  const orders = allOrders.filter((row) => matchesMode(isTestRecord(row), filters.mode));
  const reservations = allReservations.filter((row) => matchesMode(isTestRecord(row), filters.mode));
  const linkedCalls = await readLinkedCalls(db, allCalls, [...orders, ...reservations], warnings);
  const names = new Map(allRestaurants.map((row) => [row.id, row.name]));
  const nameOf = (id: string) => names.get(id) ?? "Restaurant";
  const inWindow = <T>(rows: readonly T[], time: (row: T) => string) =>
    rows.filter((row) => inRange(time(row), range.from, range.to)).slice(0, 8);

  return {
    generatedAt: now.toISOString(),
    range: rangeOutput(range),
    filters: { mode: filters.mode, timeZone: filters.timeZone, restaurantId: filters.restaurantId ?? null },
    ...buildOperations({ calls, orders, reservations, linkedCalls, restaurants, range, timeZone: filters.timeZone, now }),
    users: userCount.count ?? null,
    alerts,
    recent: {
      calls: inWindow(calls, (row) => row.started_at).map((row) => ({
        id: row.id,
        restaurantName: nameOf(row.restaurant_id),
        channel: callChannel(row),
        isTest: isTestCall(row),
        outcome: row.outcome,
        startedAt: row.started_at,
      })),
      orders: inWindow(orders, (row) => row.created_at).map((row) => ({
        id: row.id,
        restaurantName: nameOf(row.restaurant_id),
        orderType: row.order_type,
        isTest: isTestRecord(row),
        status: row.status,
        paymentStatus: row.payment_status,
        createdAt: row.created_at,
      })),
      reservations: inWindow(reservations, (row) => row.created_at).map((row) => ({
        id: row.id,
        restaurantName: nameOf(row.restaurant_id),
        isTest: isTestRecord(row),
        status: row.status,
        createdAt: row.created_at,
      })),
    },
    warnings,
  };
}

/** Business tab. Call only after a full-admin ("finance") check: it holds money figures. */
export async function readBusinessReport(db: AdminDb, filters: ReportFilters) {
  const now = new Date();
  const warnings: string[] = [];
  const range = resolveReportRange(filters, now);
  const allRestaurants = await readRestaurantFacts(db, warnings);
  const restaurants = filters.restaurantId
    ? allRestaurants.filter((row) => row.id === filters.restaurantId)
    : allRestaurants;

  const [allCalls, allOrders, texts, subscriptions, plans] = await Promise.all([
    readCalls(db, range.previousFrom, range.to, filters.restaurantId, warnings),
    readOrders(db, range.from, range.to, filters.restaurantId, warnings),
    readAll<{ restaurant_id: string }>(
      "Customer texts",
      (first, last) => {
        let query = db
          .from("sms_messages")
          .select("restaurant_id")
          .eq("status", "sent")
          .gte("created_at", range.from.toISOString())
          .lt("created_at", range.to.toISOString());
        if (filters.restaurantId) query = query.eq("restaurant_id", filters.restaurantId);
        return query.order("created_at", { ascending: false }).order("id").range(first, last);
      },
      warnings,
    ),
    readAll<{ restaurant_id: string; environment: string; plan_key: string; status: string; created_at: string; canceled_at: string | null }>(
      "Stored subscription records",
      (first, last) =>
        db
          .from("restaurant_subscriptions")
          .select("restaurant_id, environment, plan_key, status, created_at, canceled_at")
          .order("created_at", { ascending: false })
          .order("id")
          .range(first, last),
      warnings,
    ),
    readPlans("live").catch(() => {
      warnings.push("Package list prices could not be loaded, so price-based columns are empty.");
      return [];
    }),
  ]);
  const calls = allCalls.filter((row) => matchesMode(isTestCall(row), filters.mode));
  const orders = allOrders.filter((row) => matchesMode(isTestRecord(row), filters.mode));
  const listPrices: Record<string, number> = Object.fromEntries(plans.map((plan) => [plan.id, plan.monthlyCents]));
  const scopedSubscriptions = filters.restaurantId
    ? subscriptions.filter((row) => row.restaurant_id === filters.restaurantId)
    : subscriptions;

  const rows: BusinessRestaurantRow[] = restaurants.map((restaurant) => {
    const own = <T extends { restaurant_id: string }>(list: readonly T[]) =>
      list.filter((row) => row.restaurant_id === restaurant.id);
    const ownCalls = own(calls);
    const money = orderMoneySummary(own(orders));
    return {
      id: restaurant.id,
      name: restaurant.name,
      package: restaurant.package,
      hasNumber: Boolean(restaurant.phone_number),
      listPriceIncGstCents: restaurant.package ? (listPrices[restaurant.package] ?? null) : null,
      aiSeconds: summariseCalls(
        ownCalls.filter((row) => inRange(row.started_at, range.from, range.to)),
        now,
      ).usageSeconds,
      previousAiSeconds: summariseCalls(
        ownCalls.filter((row) => inRange(row.started_at, range.previousFrom, range.previousTo)),
        now,
      ).usageSeconds,
      textsSent: own(texts).length,
      orders: money.placed.count,
      paidOnlineCents: money.paidOnline.cents,
    };
  });

  const packages: Record<string, number> = {};
  for (const row of restaurants) {
    const key = row.package ?? "none";
    packages[key] = (packages[key] ?? 0) + 1;
  }
  const created = (from: Date, to: Date) =>
    restaurants.filter((row) => inRange(row.created_at, from, to)).length;

  return {
    generatedAt: now.toISOString(),
    range: rangeOutput(range),
    filters: { mode: filters.mode, timeZone: filters.timeZone, restaurantId: filters.restaurantId ?? null },
    /** Order money belongs to restaurants. Orders store no currency; payment links charge AUD. */
    orderMoney: orderMoneySummary(orders),
    plans: plans.map((plan) => ({ id: plan.id, name: plan.name, monthlyCents: plan.monthlyCents })),
    packages,
    subscriptions: (["live", "sandbox"] as const).map((environment) => ({
      environment,
      ...summariseSubscriptions(
        scopedSubscriptions.filter((row) => row.environment === environment),
        listPrices,
        range.from,
        range.to,
      ),
    })),
    growth: {
      restaurants: restaurants.length,
      live: restaurants.filter((row) => row.is_live).length,
      added: created(range.from, range.to),
      addedPrevious: created(range.previousFrom, range.previousTo),
    },
    restaurants: rows,
    warnings,
  };
}

type Latest = { data: { at: string | null }[] | null; error: { message: string } | null };
const first = (result: Latest) => result.data?.[0]?.at ?? null;

/** AI & System Health tab: what is configured and what recorded activity proves, real records only. */
export async function readHealthReport(db: AdminDb, restaurantId: string | undefined) {
  const now = new Date();
  const warnings: string[] = [];
  const scope = <Q extends { eq: (column: string, value: string) => Q }>(query: Q, column = "restaurant_id") =>
    restaurantId ? query.eq(column, restaurantId) : query;
  const lastCall = (filter: "phone" | "website_widget" | "website_chat", failed: boolean): PromiseLike<Latest> => {
    let query = scope(db.from("calls").select("at:started_at").neq("direction", "test"));
    query = filter === "phone" ? query.eq("access_source", "phone") : query.eq("purpose", filter);
    query = failed
      ? query.or("outcome.eq.failed,error_message.not.is.null")
      : query.in("outcome", ["completed", "transferred"]).is("error_message", null);
    return query.order("started_at", { ascending: false }).limit(1);
  };
  const lastText = (status: string): PromiseLike<Latest> =>
    scope(db.from("sms_messages").select("at:created_at").eq("status", status))
      .order("created_at", { ascending: false })
      .limit(1);
  const paymentsEnv = buildPaymentsEnv();
  const provider = phoneProviderReady();
  const aiKey = Boolean(process.env["OPENAI_API_KEY"]?.trim());

  const [
    phoneOk, phoneBad, talkOk, talkBad, chatOk, chatBad, textOk, textBad, paid, booking, accepted, waiting, weekCalls,
  ] = await Promise.all([
    lastCall("phone", false),
    lastCall("phone", true),
    lastCall("website_widget", false),
    lastCall("website_widget", true),
    lastCall("website_chat", false),
    lastCall("website_chat", true),
    lastText("sent"),
    lastText("failed"),
    paymentsEnv
      ? (scope(db.from("order_payments").select("at:paid_at").eq("status", "paid").eq("environment", paymentsEnv))
          .order("paid_at", { ascending: false })
          .limit(1) as PromiseLike<Latest>)
      : Promise.resolve<Latest>({ data: [], error: null }),
    scope(db.from("reservations").select("at:created_at").neq("source", "test"))
      .order("created_at", { ascending: false })
      .limit(1) as PromiseLike<Latest>,
    scope(
      db
        .from("order_events")
        .select("at:created_at, orders!inner(source, restaurant_id)")
        .eq("status", "accepted")
        .neq("orders.source", "test"),
      "orders.restaurant_id",
    )
      .order("created_at", { ascending: false })
      .limit(1) as PromiseLike<Latest>,
    scope(
      db
        .from("orders")
        .select("id, restaurant_id, payment_status, paid_at, status, source")
        .eq("payment_status", "paid")
        .eq("status", "new")
        .neq("source", "test"),
    ).limit(500),
    readCalls(db, new Date(now.getTime() - 7 * DAY_MS), now, restaurantId, warnings),
  ]);
  const checks = [phoneOk, phoneBad, talkOk, talkBad, chatOk, chatBad, textOk, textBad, paid, booking, accepted];
  if (checks.some((check) => check.error) || waiting.error) {
    warnings.push("Some activity checks failed, so a service may show less evidence than exists.");
  }
  const stuck = unacknowledgedPaidOrders(waiting.data ?? [], now).length;
  const configuredNote = (ok: boolean, yes: string, no: string) => (ok ? yes : no);

  const services: ServiceEvidence[] = [
    {
      key: "voice",
      label: "Phone calls",
      configured: provider.connected && provider.signing,
      configuredNote: provider.connected
        ? configuredNote(provider.signing, "Phone provider keys and signing token are in place", "Signing token is missing")
        : "Phone provider keys are missing",
      lastSuccessAt: first(phoneOk),
      lastFailureAt: first(phoneBad),
      basis: "Success: a real phone call saved as completed or transferred without an error. Failure: a phone call saved as failed or with an error.",
    },
    {
      key: "talk",
      label: "Website talk",
      configured: aiKey,
      configuredNote: configuredNote(aiKey, "AI service key is in place", "AI service key is missing"),
      lastSuccessAt: first(talkOk),
      lastFailureAt: first(talkBad),
      basis: "Success: a website voice conversation saved as completed without an error. Practice calls from the owner portal are left out.",
    },
    {
      key: "chat",
      label: "Website chat",
      configured: aiKey,
      configuredNote: configuredNote(aiKey, "AI service key is in place", "AI service key is missing"),
      lastSuccessAt: first(chatOk),
      lastFailureAt: first(chatBad),
      basis: "Success: a website chat saved as completed without an error.",
    },
    {
      key: "sms",
      label: "Customer texts",
      configured: provider.connected,
      configuredNote: configuredNote(provider.connected, "Phone provider keys are in place", "Phone provider keys are missing"),
      lastSuccessAt: first(textOk),
      lastFailureAt: first(textBad),
      basis: "Success: a text the phone provider accepted for sending. Failure: a text it refused. Delivery to the handset is not recorded.",
    },
    {
      key: "payments",
      label: "Order payments",
      configured: paymentsEnv !== null,
      configuredNote: paymentsEnv
        ? `Payment key is in place (${paymentsEnv === "live" ? "live" : "test"} mode in this build)`
        : "Payment key is missing in this build",
      lastSuccessAt: first(paid),
      lastFailureAt: null,
      basis: "Success: a payment link Stripe confirmed as paid in this build's mode. Declined or abandoned payments are not recorded.",
    },
    {
      key: "bookings",
      label: "Table bookings",
      configured: null,
      configuredNote: "No separate keys; uses each restaurant's settings",
      lastSuccessAt: first(booking),
      lastFailureAt: null,
      basis: "Success: a real reservation was saved. Refused or abandoned booking attempts are not recorded.",
    },
    {
      key: "kitchen",
      label: "Kitchen acceptance",
      configured: null,
      configuredNote: "No separate keys; staff accept orders in the restaurant portal",
      lastSuccessAt: first(accepted),
      lastFailureAt: stuck > 0 ? now.toISOString() : null,
      basis:
        stuck > 0
          ? `Right now ${stuck} paid order${stuck === 1 ? " is" : "s are"} still New after ${KITCHEN_GRACE_MINUTES} minutes. That shows nobody has accepted ${stuck === 1 ? "it" : "them"}; printing is not recorded, so it is not proof of a print failure.`
          : "Success: staff accepted a real order. Printing and kitchen screens are not recorded.",
    },
    {
      key: "places",
      label: "Google business search",
      configured: Boolean(process.env["GOOGLE_PLACES_API_KEY"]?.trim()),
      configuredNote: configuredNote(
        Boolean(process.env["GOOGLE_PLACES_API_KEY"]?.trim()),
        "Key is in place",
        "Key is missing",
      ),
      lastSuccessAt: null,
      lastFailureAt: null,
      basis: "Searches are not recorded, so this can only ever show as configured. Use the test in Settings to check it.",
    },
  ];

  const real = weekCalls.filter((row) => !isTestCall(row));
  const names = new Map<string, string>();
  const errors = real.filter((row) => row.error_message || row.outcome === "failed").slice(0, 10);
  if (errors.length) {
    const { data } = await db.from("restaurants").select("id, name").in("id", [...new Set(errors.map((row) => row.restaurant_id))]);
    for (const row of data ?? []) names.set(row.id, row.name);
  }
  return {
    generatedAt: now.toISOString(),
    restaurantId: restaurantId ?? null,
    services: buildServiceHealth(services, now),
    ai: {
      last24h: summariseCalls(real.filter((row) => inRange(row.started_at, new Date(now.getTime() - DAY_MS), now)), now),
      last7d: summariseCalls(real, now),
      recentErrors: errors.map((row) => ({
        id: row.id,
        restaurantName: names.get(row.restaurant_id) ?? "Restaurant",
        channel: callChannel(row),
        outcome: row.outcome,
        startedAt: row.started_at,
        message: (row.error_message ?? "No error message was saved").slice(0, 200),
      })),
    },
    warnings,
  };
}
