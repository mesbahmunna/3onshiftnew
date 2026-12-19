import { afterEach, describe, expect, it } from "vitest";
import { buildEmbedScript, buildReservationEmbedScript } from "./widget-embed";

describe("buildEmbedScript", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    delete (window as unknown as { __dinelineWidgetMounted?: boolean }).__dinelineWidgetMounted;
  });

  it("mounts floating button, shows Chat/Talk + 3onShift branding, and opens iframe", () => {
    const code = buildEmbedScript({
      origin: "https://dineline.example",
      slug: "mesbah",
      color: "#ea580c",
      textColor: "#ffffff",
      icon: "utensils",
      label: "Order AI",
    });

    // Execute the generated script as a real external webpage would.
    new Function(code)();

    const host = document.getElementById("dineline-ai-widget");
    expect(host).not.toBeNull();
    expect(host!.style.bottom).toBe("20px");
    expect(host!.style.right).toBe("20px");

    const root = host!.shadowRoot!;
    const fab = root.querySelector<HTMLButtonElement>("button.fab")!;
    expect(fab.textContent).toContain("Order AI");

    const menu = root.querySelector<HTMLDivElement>(".menu")!;
    expect(menu.classList.contains("open")).toBe(false);
    expect(menu.textContent).toContain("Powered by 3onShift");

    // Click floating AI button -> reveals Chat and Talk options.
    fab.click();
    expect(menu.classList.contains("open")).toBe(true);

    // Click Chat -> opens iframe pointing to /widget/mesbah?mode=chat&color=%23ea580c.
    const chatBtn = root.querySelector<HTMLButtonElement>('[data-mode="chat"]')!;
    chatBtn.click();

    const panel = root.querySelector<HTMLDivElement>(".panel")!;
    const iframe = root.querySelector<HTMLIFrameElement>("iframe")!;
    expect(panel.classList.contains("open")).toBe(true);
    expect(menu.classList.contains("open")).toBe(false);
    expect(iframe.getAttribute("allow")).toBe("microphone");
    expect(iframe.src).toBe("https://dineline.example/widget/mesbah?mode=chat&color=%23ea580c");

    // Click Close on FAB -> closes panel cleanly.
    fab.click();
    expect(panel.classList.contains("open")).toBe(false);
    expect(fab.textContent).toContain("Order AI");
  });
});

describe("buildReservationEmbedScript", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("mounts inline reservation iframe into #dineline-reservations and resizes via postMessage", () => {
    const slot = document.createElement("div");
    slot.id = "dineline-reservations";
    document.body.appendChild(slot);

    const code = buildReservationEmbedScript({
      origin: "https://dineline.example",
      slug: "mesbah",
      color: "#059669",
    });

    new Function(code)();

    const host = document.getElementById("dineline-reservations-widget");
    expect(host).not.toBeNull();
    expect(slot.contains(host)).toBe(true);

    const root = host!.shadowRoot!;
    const iframe = root.querySelector<HTMLIFrameElement>("iframe")!;
    expect(iframe.src).toBe("https://dineline.example/reserve/mesbah?color=%23059669");

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://dineline.example",
        data: { type: "dineline:reserve-resize", height: 640 },
      }),
    );
    expect(iframe.style.height).toBe("640px");
  });
});
