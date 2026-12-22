import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { TemplateEntry } from "./registry";

interface Line {
  label: string;
  value: string;
}

interface Props {
  restaurantName?: string;
  restaurantPhone?: string;
  restaurantAddress?: string;
  customerName?: string;
  reservationNumber?: string;
  status?: string;
  whenText?: string;
  partySize?: number;
  seatingArea?: string;
  notes?: string;
  manageUrl?: string;
}

type BookingEmailKind = "confirmed" | "pending" | "rejected" | "cancelled" | "rescheduled";

function resolveKind(props: Props): BookingEmailKind {
  if (props.status === "pending") return "pending";
  if (props.status === "rejected") return "rejected";
  if (props.status === "cancelled") return "cancelled";
  if (props.status === "rescheduled") return "rescheduled";
  return "confirmed";
}

function heading(data: Props): string {
  switch (resolveKind(data)) {
    case "pending":
      return "Booking request received";
    case "rejected":
      return "Booking request declined";
    case "cancelled":
      return "Booking cancelled";
    case "rescheduled":
      return "Booking updated";
    default:
      return "Booking confirmed";
  }
}

function summaryCopy(props: Props, restaurant: string): string {
  const greeting = props.customerName ? `Hi ${props.customerName}, ` : "";
  switch (resolveKind(props)) {
    case "pending":
      return `${greeting}we have received your table request at ${restaurant}. The restaurant team will confirm it shortly.`;
    case "rejected":
      return `${greeting}unfortunately ${restaurant} could not accommodate your booking request for the requested time.`;
    case "cancelled":
      return `${greeting}your reservation at ${restaurant} has been cancelled.`;
    case "rescheduled":
      return `${greeting}your reservation details at ${restaurant} have been updated.`;
    default:
      return `${greeting}your table at ${restaurant} is confirmed. We look forward to seeing you!`;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
const GuestBookingEmail = (props: Props) => {
  const restaurant = props.restaurantName || "Your restaurant";
  const kind = resolveKind(props);
  const canManage = Boolean(props.manageUrl) && kind !== "rejected" && kind !== "cancelled";
  const rows: Line[] = [
    ...(props.reservationNumber ? [{ label: "Booking ref", value: props.reservationNumber }] : []),
    ...(props.whenText ? [{ label: "When", value: props.whenText }] : []),
    ...(props.partySize
      ? [
          {
            label: "Guests",
            value: `${props.partySize} ${props.partySize === 1 ? "Guest" : "Guests"}`,
          },
        ]
      : []),
    ...(props.seatingArea ? [{ label: "Seating area", value: props.seatingArea }] : []),
    ...(props.notes ? [{ label: "Notes", value: props.notes }] : []),
    ...(props.restaurantAddress ? [{ label: "Location", value: props.restaurantAddress }] : []),
    ...(props.restaurantPhone ? [{ label: "Phone", value: props.restaurantPhone }] : []),
  ];

  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{`${restaurant}: ${heading(props)} (${props.reservationNumber ?? ""})`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={eyebrow}>{restaurant}</Text>
          <Heading style={h1}>{heading(props)}</Heading>
          <Text style={summary}>{summaryCopy(props, restaurant)}</Text>

          {rows.length > 0 ? (
            <Section style={card}>
              {rows.map((row, index) => (
                <Row key={index} style={line}>
                  <Column style={labelCell}>{row.label}</Column>
                  <Column style={valueCell}>{row.value}</Column>
                </Row>
              ))}
            </Section>
          ) : null}

          {canManage && props.manageUrl ? (
            <Button href={props.manageUrl} style={button}>
              Manage or cancel booking
            </Button>
          ) : null}

          <Text style={footer}>
            Sent on behalf of {restaurant}
            {props.restaurantPhone
              ? ` · Need to change details? Call ${props.restaurantPhone}`
              : ""}
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: GuestBookingEmail,
  subject: (data: Record<string, unknown>) =>
    `${heading(data as Props)} (${String(data["reservationNumber"] ?? "")}) · ${String(data["restaurantName"] ?? "3onShift")}`,
  displayName: "Guest booking confirmation",
  previewData: {
    restaurantName: "ABC Pizza",
    restaurantPhone: "0400 123 456",
    restaurantAddress: "2-6 Deloraine Dr, Hoppers Crossing VIC",
    customerName: "Munna",
    reservationNumber: "DL-R928539",
    status: "confirmed",
    whenText: "Wed 23 Dec 2026, 11:30 am",
    partySize: 2,
    notes: "Window seat if available",
    manageUrl: "https://3onshiftnew.vercel.app/booking-manage?token=sample",
  },
} satisfies TemplateEntry;

const main = {
  backgroundColor: "#ffffff",
  fontFamily: "Arial, Helvetica, sans-serif",
  color: "#0d1424",
};
const container = { padding: "24px 24px 32px", maxWidth: "560px" };
const eyebrow = {
  fontSize: "12px",
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase" as const,
  color: "#4d6353",
  margin: "0",
};
const h1 = { fontSize: "24px", lineHeight: "30px", margin: "6px 0 10px", color: "#0d1424" };
const summary = { fontSize: "15px", lineHeight: "22px", margin: "0 0 16px", color: "#1e293b" };
const card = {
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "8px 16px",
  margin: "0 0 18px",
  backgroundColor: "#f8fafc",
};
const line = { padding: "6px 0" };
const labelCell = {
  width: "34%",
  fontSize: "13px",
  color: "#64748b",
  verticalAlign: "top" as const,
};
const valueCell = {
  fontSize: "14px",
  lineHeight: "20px",
  fontWeight: 600,
  color: "#0d1424",
  verticalAlign: "top" as const,
};
const button = {
  backgroundColor: "#0d1424",
  color: "#ffffff",
  fontSize: "14px",
  fontWeight: 600,
  borderRadius: "10px",
  padding: "12px 20px",
  textDecoration: "none",
  display: "inline-block",
};
const footer = { fontSize: "12px", color: "#64748b", margin: "20px 0 0" };
