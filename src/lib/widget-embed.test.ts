import { afterEach, describe, expect, it } from "vitest";
import { buildReservationEmbedScript } from "./widget-embed";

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

  it("omits ?color= when no explicit override colour is supplied so the saved setting applies", () => {
    const slot = document.createElement("div");
    slot.id = "dineline-reservations";
    document.body.appendChild(slot);

    const code = buildReservationEmbedScript({
      origin: "https://dineline.example",
      slug: "mesbah",
    });

    new Function(code)();
    const iframe = document
      .getElementById("dineline-reservations-widget")!
      .shadowRoot!.querySelector<HTMLIFrameElement>("iframe")!;
    expect(iframe.src).toBe("https://dineline.example/reserve/mesbah");
  });
});
