## Phone calls
- Twilio webhooks live in `src/routes/api/public/phone/*` and must call `readVerifiedWebhook` before anything else; the voice relay WebSocket is routed in `src/server.ts` (and `live-vite-plugin.ts` for dev) and must pass `validatePhoneUpgrade`. Why: these URLs are public and only signed provider requests may create calls.
- The dialled AI number (`restaurants.phone_number`) alone selects the restaurant; never use caller or forwarded-from numbers. Why: those are spoofable.
- `phone_setups`, `phone_provider_records`, `phone_number_requests`, `phone_number_pool` and `platform_admins` are written only by server functions in `src/lib/phone.functions.ts` with the service role, after an owner or reviewer check. Why: owners must not approve their own business check or assign numbers.
- Menu facts and receptionist tools shared by browser test calls and phone calls live in `src/lib/receptionist-data.server.ts`; pure phone rules in `src/lib/phone-rules.ts`. Why: both call paths must apply identical order and booking rules.
- Twilio API calls go directly through `src/lib/twilio.server.ts`. Business checks are approved manually at `/platform`.
- Voice requests use `TWILIO_API_KEY` (AU1); SMS uses `TWILIO_API_KEY_1` (US1) without falling back to voice credentials. Why: AU1 does not support SMS, and changing voice credentials would disrupt calls.
- Phone, Website Talk, and Website chat use direct OpenAI requests with server-only `OPENAI_API_KEY`. Call quality remains admin-only.
- Model input for a call is append-only: instructions built once, menu text from `formatMenu`, captions merged per speaker turn. Why: rewritten text loses the cached price.
- Both owner call choices and `/platform` list live active Australian Twilio voice numbers, excluding assigned and reserved ones. Activation keeps the call choice, rechecks ownership, atomically claims `phone_number_pool`, then configures voice; listing never changes provider settings, and purchase functions keep their approval safeguards. Why: choosing a number must not trigger a purchase or reset an assignment.
- Phone setup has three owner steps (`phone-setup.tsx`): call choice, existing AI number, forwarding/test. A confirmed forwarded call marks the number tested. Why: owners reuse existing inventory.
- The owner's connection test (`testPhoneConnection`, `connectionChecks`) is read-only and reports what it cannot see as "unknown". Why: it must not claim calls work before one is received.
- Phone and chat replies stream at the lowest reasoning effort the model accepts; keep full order/booking confirmation and allergy safeguards. Log per-turn timings through `phone-latency.ts` without speech or customer data. Why: lower and measure reply delay without changing the model.
- Both call paths run tools through `runReceptionistToolForModel`, which returns a refusal as `{ error }`; every `function_call` needs an output. Why: an unanswered tool request breaks every later reply in the call.

- Payment wording and the tool time format for every channel come from `receptionistOrderRules` (`receptionist-data.server.ts`); tool times accept a UTC offset, and `isWithinOpeningHours` treats a close at or after midnight as running into the next day. Why: the AI told callers to pay in store and refused evening orders.

## Reservation settings
- Show booking hours from the existing opening-hours query and link to the shared editor; never store a separate schedule in reservation settings. Why: website, staff and AI bookings must use the restaurant's existing schedule.
- Store special-date overrides and seating areas separately from weekly hours; validate new reservation rules in the save paths and a capacity-locking database trigger. Why: holiday exceptions and concurrent guest, staff and phone bookings must respect the same limits.
- Guest management links use random tokens whose hashes are stored on reservations; verify expiry, status and restaurant change cutoff before writes. Why: a booking number alone must never permit access or cancellation.
- The reservation trigger skips booking rules for status-only updates of an active booking, and staff status changes go through `staffStatusSources` in `src/lib/reservation-rules.ts`. Why: bookings must stay manageable after settings change, and a stale button must never revive a cancelled booking.
- `restaurants.reservation_seating_enabled` switches seating areas off as a whole: public info, receptionist data and every save path drop the area, and the trigger clears it on new bookings. Why: an owner who stops using areas must not have guests, staff or the AI still offered them.

## Order payments
- Build dynamic checkout amounts from persisted confirmed order snapshots, never guest-supplied amounts or current menu prices. Why: menu edits must not change an existing order's agreed payment amount.

## Restaurant payouts
- Open payout links in a new tab after success and retain a fallback link; focus inline failures. Why: keep settings open, avoid blank tabs on failure and handle popup blocking.
- Stripe calls go through `createStripeClient` in `src/lib/stripe.server.ts`, with the environment taken from the payments token prefix and never defaulted to live. Why: a missing token must not reach live.
- `restaurant_payout_accounts` is written only by `src/lib/payouts.server.ts` with the service role after the owner check in `src/lib/payouts.functions.ts`; status is always re-read from Stripe, with state rules in `src/lib/payout-rules.ts`. Why: owners must not mark their own account verified.
- Stripe idempotency keys include a time bucket. Why: Stripe replays a stored refusal for 24 hours.
- A verified payout account does not enable guest checkout; keep the two separate until account-scoped charges are confirmed. Why: the owner asked for guest payments to stay unchanged until Connect is confirmed.

## Finance
- Finance pages show only what Stripe reports via `finance.server.ts`; rules in `finance-rules.ts`; never sum across currencies or test/live. Why: no estimated money figures.

## Admin area
- Pricing storage is service-role-only; public pages receive only price amounts through existing server functions. Why: visitors must not read internal pricing records or editor identifiers directly.
- Admin server functions check access with `requireAdminAccess(userId, capability)` and call `recordAdminAction` after each saved change (`admin-audit.server.ts`; level rules in `admin.ts`). Why: support admins have limits and every change must appear in History.
- `admin_audit_log` and `admin_notes` are service-role only with no restaurant foreign key. Why: history outlives a deleted restaurant.
- Dashboard reports (`/platform`) are read-only: rules and builders in `admin-reporting.ts`, reads in `admin-reporting.server.ts`; money figures only via `getBusinessReport`, which checks `"finance"` before reading. Why: support admins must never receive financial data, and reports must not change records.
- Report day bounds come from `zonedMidnight` in `admin-overview.ts`, never 24-hour arithmetic. Why: daylight-saving days are 23 or 25 hours long.
- `DashboardPage` takes its data through a `DashboardSource`; visual checks use made-up data, not customer records.

## Public website
- Marketing demo embeds build their addresses with `demoWidgetSrc`/`demoReserveSrc` (`src/lib/marketing-demo.ts`) and show the demo restaurant unaltered; `marketingDemoDisplay` returns no alias. Why: the owner wants their own restaurant shown directly, and real widgets must never be relabelled.
- Usage wording near prices comes from `PRICING_USAGE_NOTE` (`pricing-section.tsx`); no call-minute or SMS allowances in copy. Why: allowances are discussed at the demo, not promised on the site.
