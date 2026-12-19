import { Body, Button, Column, Container, Head, Heading, Hr, Html, Preview, Row, Section, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";

interface Line { label: string; value: string }
interface Item { quantity: number; name: string; detail: string; total: string }
interface Props {
  restaurantName?: string;
  title?: string;
  summary?: string;
  rows?: Line[];
  items?: Item[];
  totals?: Line[];
  isTest?: boolean;
  audience?: "restaurant" | "admin";
  buttonUrl?: string;
  buttonLabel?: string;
}

const heading = (data: Props) => `${data.isTest ? "[Test] " : ""}${data.title ?? "Notification"}`;

const TeamAlert = (props: Props) => {
  const rows = props.rows ?? [];
  const items = props.items ?? [];
  const totals = props.totals ?? [];
  const restaurant = props.restaurantName ?? "Your restaurant";
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>{`${restaurant}: ${props.summary || heading(props)}`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>3onShift</Text>
          <Text style={eyebrow}>{props.audience === "admin" ? `Admin copy · ${restaurant}` : restaurant}</Text>
          <Heading style={h1}>{heading(props)}</Heading>
          {props.summary ? <Text style={summary}>{props.summary}</Text> : null}
          {props.isTest ? <Text style={note}>This came from a test, not a real customer.</Text> : null}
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
          {items.length > 0 ? (
            <Section style={card}>
              <Text style={sectionTitle}>Items</Text>
              {items.map((item, index) => (
                <Row key={index} style={line}>
                  <Column style={qtyCell}>{item.quantity} ×</Column>
                  <Column style={valueCell}>
                    {item.name}
                    {item.detail ? <span style={detail}><br />{item.detail}</span> : null}
                  </Column>
                  <Column style={moneyCell}>{item.total}</Column>
                </Row>
              ))}
              <Hr style={rule} />
              {totals.map((row, index) => (
                <Row key={index} style={line}>
                  <Column style={index === totals.length - 1 ? totalLabel : labelCell}>{row.label}</Column>
                  <Column style={index === totals.length - 1 ? totalValue : moneyCell}>{row.value}</Column>
                </Row>
              ))}
            </Section>
          ) : null}
          {props.buttonUrl ? <Button href={props.buttonUrl} style={button}>{props.buttonLabel ?? "Open in 3onShift"}</Button> : null}
          <Text style={footer}>
            {props.audience === "admin"
              ? "You receive this because this address is the 3onShift admin notification email."
              : "You receive this because email is switched on for this alert in 3onShift under Settings, Notifications."}
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: TeamAlert,
  subject: (data: Record<string, any>) => `${heading(data)} · ${data["restaurantName"] ?? "3onShift"}`,
  displayName: "Team alert (orders, bookings, callbacks and account changes)",
  previewData: {
    restaurantName: "Bella Roma",
    title: "New pickup order",
    summary: "Order DL-1A2B3C · Sam · $32.00",
    audience: "restaurant",
    rows: [
      { label: "Order", value: "DL-1A2B3C" },
      { label: "Type", value: "Pickup" },
      { label: "Customer", value: "Sam" },
      { label: "Phone", value: "0400 000 000" },
      { label: "Ready for", value: "As soon as possible" },
      { label: "Payment", value: "Payment link sent, not paid yet" },
    ],
    items: [
      { quantity: 1, name: "Margherita pizza", detail: "Large · Extra basil", total: "$23.00" },
      { quantity: 1, name: "Chips", detail: "", total: "$9.00" },
    ],
    totals: [{ label: "Total", value: "$32.00" }],
    buttonUrl: "https://3onshift.com/orders",
    buttonLabel: "Open in 3onShift",
  },
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Arial, Helvetica, sans-serif", color: "#102D19" };
const container = { padding: "24px 24px 32px", maxWidth: "560px" };
const brand = { fontSize: "18px", fontWeight: 700, color: "#F35C02", margin: "0 0 16px" };
const eyebrow = { fontSize: "12px", letterSpacing: "0.06em", textTransform: "uppercase" as const, color: "#4d6353", margin: "0" };
const h1 = { fontSize: "24px", lineHeight: "30px", margin: "4px 0 8px", color: "#102D19" };
const summary = { fontSize: "15px", lineHeight: "22px", margin: "0 0 16px", color: "#102D19" };
const note = { fontSize: "13px", margin: "0 0 16px", padding: "8px 12px", backgroundColor: "#FFF1E6", borderRadius: "8px", color: "#7a2e00" };
const card = { border: "1px solid #dfe6dc", borderRadius: "12px", padding: "8px 16px", margin: "0 0 16px" };
const sectionTitle = { fontSize: "13px", fontWeight: 700, margin: "8px 0 4px", color: "#4d6353" };
const line = { padding: "6px 0" };
const labelCell = { width: "34%", fontSize: "13px", color: "#4d6353", verticalAlign: "top" as const };
const valueCell = { fontSize: "14px", lineHeight: "20px", color: "#102D19", verticalAlign: "top" as const };
const qtyCell = { width: "44px", fontSize: "14px", fontWeight: 700, color: "#102D19", verticalAlign: "top" as const };
const moneyCell = { width: "84px", fontSize: "14px", textAlign: "right" as const, color: "#102D19", verticalAlign: "top" as const };
const detail = { fontSize: "12px", color: "#4d6353" };
const rule = { borderColor: "#dfe6dc", margin: "8px 0" };
const totalLabel = { ...labelCell, fontWeight: 700, color: "#102D19", fontSize: "15px" };
const totalValue = { ...moneyCell, fontWeight: 700, fontSize: "15px" };
const button = { backgroundColor: "#F35C02", color: "#ffffff", fontSize: "15px", fontWeight: 700, borderRadius: "10px", padding: "12px 22px", textDecoration: "none" };
const footer = { fontSize: "12px", lineHeight: "18px", color: "#6b7d70", margin: "24px 0 0" };
