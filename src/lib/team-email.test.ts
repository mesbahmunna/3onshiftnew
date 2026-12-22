import { describe, expect, it } from "vitest";
import {
  orderEmailDetails,
  reservationEmailDetails,
  teamEmailLink,
  teamEmailRecipients,
  type TeamEmailMember,
} from "@/lib/team-email";

const owner: TeamEmailMember = {
  userId: "o1",
  role: "owner",
  email: "owner@venue.test",
  saved: [],
};
const staff: TeamEmailMember = {
  userId: "s1",
  role: "staff",
  email: "staff@venue.test",
  saved: [],
};
const off = (key: string) => [{ event_key: key, in_app: true, email: false, sound: true }];

describe("who is emailed for an alert", () => {
  it("emails the restaurant inbox, the team and the admin for a new order", () => {
    const list = teamEmailRecipients({
      eventKey: "order.new",
      ownersOnly: false,
      members: [owner, staff],
      inboxEmail: "orders@venue.test",
      adminEmail: "info@3onshift.com",
    });
    expect(list.map((item) => item.to)).toEqual([
      "orders@venue.test",
      "owner@venue.test",
      "staff@venue.test",
      "info@3onshift.com",
    ]);
    expect(list.at(-1)).toEqual({ to: "info@3onshift.com", audience: "admin", key: "admin" });
  });

  it("emails the admin for every booking even when the restaurant switched email off", () => {
    const list = teamEmailRecipients({
      eventKey: "reservation.new",
      ownersOnly: false,
      members: [
        { ...owner, saved: off("reservation.new") },
        { ...staff, saved: off("reservation.new") },
      ],
      inboxEmail: "orders@venue.test",
      adminEmail: "info@3onshift.com",
    });
    expect(list).toEqual([{ to: "info@3onshift.com", audience: "admin", key: "admin" }]);
  });

  it("keeps money and account alerts to owners and the admin", () => {
    const list = teamEmailRecipients({
      eventKey: "payout.needs_action",
      ownersOnly: true,
      members: [owner, staff],
      inboxEmail: "orders@venue.test",
      adminEmail: "info@3onshift.com",
    });
    expect(list.map((item) => item.to)).toEqual(["owner@venue.test", "info@3onshift.com"]);
  });

  it("sends one email to an address that appears twice and skips broken addresses", () => {
    const list = teamEmailRecipients({
      eventKey: "order.new",
      ownersOnly: false,
      members: [
        { ...owner, email: "Orders@Venue.test" },
        { ...staff, email: "not-an-email" },
      ],
      inboxEmail: "orders@venue.test",
      adminEmail: "orders@venue.test",
    });
    expect(list).toEqual([{ to: "orders@venue.test", audience: "restaurant", key: "inbox" }]);
  });

  it("sends nothing to the admin when no admin address is saved", () => {
    const list = teamEmailRecipients({
      eventKey: "order.new",
      ownersOnly: false,
      members: [],
      inboxEmail: "orders@venue.test",
      adminEmail: null,
    });
    expect(list.map((item) => item.audience)).toEqual(["restaurant"]);
  });
});

describe("what the email shows", () => {
  const order = {
    order_number: "DL-D9FE52",
    order_type: "delivery",
    status: "confirmed",
    customer_name: "Jay",
    customer_phone: "0483 944 147",
    requested_at: null,
    delivery_address: "1 High St",
    delivery_suburb: "Truganina",
    delivery_postcode: "3029",
    notes: "",
    subtotal_cents: 2700,
    delivery_fee_cents: 500,
    total_cents: 3200,
    payment_status: "link_sent",
    source: "ai",
  };

  it("lists the order lines, options and totals from the saved order", () => {
    const details = orderEmailDetails(
      order,
      [
        {
          name: "Margherita",
          quantity: 2,
          options: [{ id: "x", name: "Large", price_delta_cents: 300 }],
          notes: "no basil",
          line_total_cents: 2700,
        },
      ],
      "Australia/Melbourne",
    );
    expect(details.items).toEqual([
      { quantity: 2, name: "Margherita", detail: "Large · Note: no basil", total: "$27.00" },
    ]);
    expect(details.totals.map((row) => row.value)).toEqual(["$27.00", "$5.00", "$32.00"]);
    expect(details.rows).toContainEqual({ label: "Address", value: "1 High St, Truganina, 3029" });
    expect(details.rows).toContainEqual({
      label: "Payment",
      value: "Payment link sent, not paid yet",
    });
    expect(details.isTest).toBe(false);
  });

  it("marks test orders and bookings", () => {
    expect(orderEmailDetails({ ...order, source: "test" }, [], "Australia/Melbourne").isTest).toBe(
      true,
    );
    const booking = reservationEmailDetails(
      {
        reservation_number: "R-1",
        customer_name: "Ana",
        customer_phone: "",
        customer_email: null,
        reservation_start: "2026-12-20T08:00:00Z",
        party_size: 4,
        notes: "Window",
        custom_answer: null,
        status: "pending",
        source: "test",
      },
      "Australia/Melbourne",
    );
    expect(booking.isTest).toBe(true);
    expect(booking.rows).toContainEqual({ label: "Guests", value: "4" });
    expect(booking.rows).toContainEqual({ label: "Status", value: "Waiting for your answer" });
    const rejectedBooking = reservationEmailDetails(
      {
        reservation_number: "R-2",
        customer_name: "Ana",
        customer_phone: "",
        customer_email: null,
        reservation_start: "2026-12-20T08:00:00Z",
        party_size: 4,
        notes: "",
        custom_answer: null,
        status: "rejected",
        source: "web",
      },
      "Australia/Melbourne",
    );
    expect(rejectedBooking.rows).toContainEqual({ label: "Status", value: "Rejected" });
  });

  it("opens the admin area for the admin and the restaurant page for the team", () => {
    expect(teamEmailLink("admin", "/orders").url).toBe("https://3onshiftnew.vercel.app/platform");
    expect(teamEmailLink("restaurant", "/orders").url).toBe(
      "https://3onshiftnew.vercel.app/orders",
    );
  });
});
