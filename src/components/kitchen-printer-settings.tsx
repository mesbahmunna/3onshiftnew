import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { KitchenTicket, type TicketOrder } from "@/components/kitchen-ticket";
import { useRestaurant } from "@/components/restaurant-provider";

const connections = [
  { value: "usb", label: "USB cable", instruction: "Plug the printer into your kitchen computer with a USB cable. Install the manufacturer’s driver and add it in the computer’s printer settings." },
  { value: "wifi", label: "Wi-Fi", instruction: "Connect the printer and kitchen device to the same Wi-Fi network. Use the manufacturer’s setup instructions to add the printer to this device." },
  { value: "ethernet", label: "Ethernet / LAN", instruction: "Connect the printer to your router or network switch with an Ethernet cable. Add it to your kitchen computer using the manufacturer’s instructions and the printer’s network address." },
  { value: "bluetooth", label: "Bluetooth", instruction: "Pair the printer with your kitchen device using the manufacturer’s instructions. Pairing alone may not make it available in the browser’s print window; check that your model supports printing from this device." },
  { value: "installed", label: "Already installed / not sure", instruction: "Check this device’s printer settings or ask the person who installed the printer. If it is already listed, use Print test ticket and select it in the print window." },
];

export function KitchenPrinterSettings() {
  const { restaurant } = useRestaurant();
  const [showSetup, setShowSetup] = useState(false);
  const [sampleTime, setSampleTime] = useState<string | null>(null);
  const [connection, setConnection] = useState("installed");
  const selectedConnection = connections.find((option) => option.value === connection);

  function printSample() {
    document.body.classList.add("printing-ticket");
    const cleanup = () => document.body.classList.remove("printing-ticket");
    window.addEventListener("afterprint", cleanup, { once: true });
    try { window.print(); }
    finally { cleanup(); }
  }

  const sample: TicketOrder | null = sampleTime ? {
    order_number: "PRINTER TEST", order_type: "pickup", requested_at: sampleTime,
    customer_name: "Printer test — not a customer order", customer_phone: "—",
    delivery_address: null, delivery_suburb: null, delivery_postcode: null,
    notes: "Test ticket only. Do not prepare food.", created_at: sampleTime, source: "test",
    items: [{ id: "printer-test-item", quantity: 1, name: "Sample kitchen item — do not prepare", options: [], notes: "Check that all text prints clearly." }],
  } : null;

  return <div className="space-y-6">
    <div className="flex items-start gap-3">
      <Printer className="mt-1 size-6 shrink-0 text-primary" aria-hidden="true" />
      <div className="space-y-2"><h3 className="font-semibold">Print kitchen tickets from this device</h3>
        <Badge variant="outline">Browser printing · manual</Badge>
        <p className="text-sm text-muted-foreground">Choose your kitchen printer in this device’s print window. This does not link a printer to every device or enable automatic printing.</p>
      </div>
    </div>
    <div className="max-w-md space-y-2">
      <Label htmlFor="printer-connection">Printer connection type</Label>
      <Select value={connection} onValueChange={setConnection}>
        <SelectTrigger id="printer-connection"><SelectValue /></SelectTrigger>
        <SelectContent>{connections.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">Choose the connection your restaurant uses. Compatibility depends on the printer model and kitchen device.</p>
    </div>
    <Button type="button" onClick={() => { setShowSetup(true); setSampleTime(new Date().toISOString()); }}><Printer className="size-4" /> Connect printer</Button>
    {showSetup && <section aria-label="Printer connection steps" className="space-y-4 rounded-xl border p-4 sm:p-5">
      <h3 className="font-semibold">Connect using this device’s print settings</h3>
      <div role="status" className="rounded-lg bg-muted p-4 text-sm"><p className="font-semibold">{selectedConnection?.label}</p><p className="mt-2">{selectedConnection?.instruction}</p></div>
      <ol className="list-decimal space-y-3 pl-5 text-sm">
        <li>Install your printer on the computer or tablet you use in the kitchen, following the printer manufacturer’s instructions.</li>
        <li>Use the test button below. In the print window, choose your kitchen printer rather than Save as PDF.</li>
        <li>Choose the paper size that matches your printer, turn off page headers and footers if available, and print the test ticket.</li>
        <li>Check the paper ticket. If it is missing or cut off, check the printer’s paper, connection and print settings.</li>
      </ol>
      <p className="text-sm text-muted-foreground">3onShift cannot confirm that paper came out from this print window. No “connected” status is saved.</p>
      <Button type="button" onClick={printSample}><Printer className="size-4" /> Print test ticket</Button>
      <p className="text-xs text-muted-foreground">This sample does not create an order, send a text or notify your team.</p>
    </section>}
    <div className="border-t pt-5 text-sm"><p>For customer orders, open <Link to="/orders" className="font-medium underline underline-offset-4">Live orders</Link>, choose <strong>View ticket</strong>, then <strong>Print ticket</strong>.</p>
      <p className="mt-3 text-muted-foreground">All connection choices above use manual browser printing once the printer is installed on this device. They do not enable direct USB, Bluetooth, network or automatic printing from 3onShift. Printers that only work through a manufacturer’s app may need a separate integration.</p>
    </div>
    {sample && <div className="space-y-3"><h3 className="text-sm font-semibold">Test ticket preview</h3><KitchenTicket order={sample} restaurantName={restaurant!.name} timezone={restaurant!.timezone} readOnly /></div>}
  </div>;
}