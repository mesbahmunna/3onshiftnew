import { WIDGET_BRAND_NAME, type WidgetIconId } from "@/lib/widget-theme";

const ICON_SVGS: Record<WidgetIconId, string> = {
  bot: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>',
  chat: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  phone:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  sparkles:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>',
  utensils:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
};

export function buildEmbedScript(opts: {
  origin: string;
  slug: string;
  color: string;
  textColor: string;
  icon: WidgetIconId;
  label: string;
}) {
  const safeOrigin = JSON.stringify(opts.origin);
  const safeSlug = JSON.stringify(opts.slug);
  const safeColor = JSON.stringify(opts.color);
  const safeTextColor = JSON.stringify(opts.textColor);
  const safeIcon = JSON.stringify(opts.icon);
  const safeLabel = JSON.stringify(opts.label);
  const safeBrand = JSON.stringify(WIDGET_BRAND_NAME);
  const safeIcons = JSON.stringify(ICON_SVGS);

  return `(function () {
  if (window.__dinelineWidgetMounted) return;
  window.__dinelineWidgetMounted = true;

  var script = document.currentScript;
  var origin = ${safeOrigin};
  var slug = ${safeSlug};
  var color = ${safeColor};
  var textColor = ${safeTextColor};
  var iconKey = ${safeIcon};
  var label = ${safeLabel};
  var brand = ${safeBrand};
  var icons = ${safeIcons};

  if (script && script.src) {
    try {
      var u = new URL(script.src);
      origin = u.origin;
      slug = u.searchParams.get("restaurant") || script.getAttribute("data-restaurant") || slug;
      iconKey = u.searchParams.get("icon") || script.getAttribute("data-icon") || iconKey;
      var qLabel = u.searchParams.get("label");
      if (qLabel !== null) label = qLabel;
      else if (script.getAttribute("data-label") !== null) label = script.getAttribute("data-label");
    } catch (_) {}
  }
  if (!slug) return;
  var fabSvg = icons[iconKey] || icons.bot;

  var host = document.createElement("div");
  host.id = "dineline-ai-widget";
  host.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:2147483000;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

  var style = document.createElement("style");
  style.textContent = [
    "*{box-sizing:border-box;margin:0;padding:0;font-family:inherit;}",
    ".wrap{display:flex;flex-direction:column;align-items:flex-end;gap:10px;}",
    ".panel{width:380px;max-width:calc(100vw - 28px);height:580px;max-height:calc(100vh - 104px);border-radius:20px;overflow:hidden;border:1px solid rgba(15,23,42,0.12);box-shadow:0 20px 50px rgba(15,23,42,0.22);background:#fff;display:none;}",
    ".panel.open{display:block;}",
    ".panel iframe{width:100%;height:100%;border:0;display:block;background:#fff;}",
    ".menu{width:248px;background:#fff;border:1px solid rgba(15,23,42,0.1);border-radius:16px;padding:8px;box-shadow:0 16px 36px rgba(15,23,42,0.18);display:none;flex-direction:column;gap:6px;}",
    ".menu.open{display:flex;}",
    ".opt{display:flex;align-items:center;gap:12px;width:100%;border:0;background:transparent;padding:10px 12px;border-radius:12px;cursor:pointer;text-align:left;color:#0f172a;transition:background .15s;}",
    ".opt:hover{background:#f1f5f9;}",
    ".ico{width:36px;height:36px;border-radius:10px;background:" + color + ";color:" + textColor + ";display:flex;align-items:center;justify-content:center;flex-shrink:0;}",
    ".opt-title{font-size:14px;font-weight:600;line-height:1.2;}",
    ".opt-sub{font-size:12px;color:#64748b;margin-top:2px;}",
    ".powered{border-top:1px solid rgba(15,23,42,0.08);margin-top:2px;padding:6px 10px 2px;font-size:11px;color:#64748b;text-align:center;}",
    ".powered strong{color:#0f172a;font-weight:600;}",
    ".fab{height:56px;min-width:56px;padding:" + (label ? "0 18px" : "0 16px") + ";border-radius:999px;border:0;background:" + color + ";color:" + textColor + ";display:inline-flex;align-items:center;justify-content:center;gap:10px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 12px 30px rgba(15,23,42,0.28);transition:transform .15s,filter .15s;}",
    ".fab:hover{transform:translateY(-1px);filter:brightness(1.06);}"
  ].join("");

  var wrap = document.createElement("div");
  wrap.className = "wrap";

  var panel = document.createElement("div");
  panel.className = "panel";
  var iframe = document.createElement("iframe");
  iframe.setAttribute("allow", "microphone");
  iframe.setAttribute("title", "AI Assistant");
  panel.appendChild(iframe);

  var menu = document.createElement("div");
  menu.className = "menu";
  menu.innerHTML = [
    '<button type="button" class="opt" data-mode="chat">',
      '<span class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>',
      '<span><span class="opt-title">Chat</span><span class="opt-sub">Message &amp; order live</span></span>',
    '</button>',
    '<button type="button" class="opt" data-mode="talk">',
      '<span class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg></span>',
      '<span><span class="opt-title">Talk</span><span class="opt-sub">Start a live web call</span></span>',
    '</button>',
    '<div class="powered">Powered by <strong></strong></div>'
  ].join("");
  var poweredStrong = menu.querySelector(".powered strong");
  if (poweredStrong) poweredStrong.textContent = brand;

  var fab = document.createElement("button");
  fab.type = "button";
  fab.className = "fab";
  fab.setAttribute("aria-label", "Open AI assistant");

  function setClosedFab() {
    fab.innerHTML = fabSvg + (label ? "<span></span>" : "");
    var span = fab.querySelector("span");
    if (span) span.textContent = label;
  }
  setClosedFab();

  function openMode(mode) {
    menu.classList.remove("open");
    panel.classList.add("open");
    var target = origin + "/widget/" + encodeURIComponent(slug) + "?mode=" + encodeURIComponent(mode) + "&color=" + encodeURIComponent(color);
    if (iframe.src !== target) {
      iframe.src = target;
    }
    fab.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg><span>Close</span>';
  }

  function closeAll() {
    menu.classList.remove("open");
    panel.classList.remove("open");
    setClosedFab();
  }

  fab.addEventListener("click", function () {
    if (panel.classList.contains("open")) {
      closeAll();
      return;
    }
    menu.classList.toggle("open");
  });

  menu.querySelectorAll("[data-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      openMode(btn.getAttribute("data-mode") || "chat");
    });
  });

  window.addEventListener("message", function (ev) {
    if (ev.origin !== origin) return;
    if (ev.data && ev.data.type === "dineline:close") {
      closeAll();
    }
  });

  wrap.appendChild(panel);
  wrap.appendChild(menu);
  wrap.appendChild(fab);
  root.appendChild(style);
  root.appendChild(wrap);

  function mount() {
    if (document.body && !document.getElementById("dineline-ai-widget")) {
      document.body.appendChild(host);
    }
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();`;
}

export function buildReservationEmbedScript(opts: { origin: string; slug: string; color: string }) {
  const safeOrigin = JSON.stringify(opts.origin);
  const safeSlug = JSON.stringify(opts.slug);
  const safeColor = JSON.stringify(opts.color);

  return `(function () {
  var script = document.currentScript;
  var origin = ${safeOrigin};
  var slug = ${safeSlug};
  var color = ${safeColor};

  if (script && script.src) {
    try {
      var u = new URL(script.src);
      origin = u.origin;
      slug = u.searchParams.get("restaurant") || script.getAttribute("data-restaurant") || slug;
      color = u.searchParams.get("color") || script.getAttribute("data-color") || color;
    } catch (_) {}
  }
  if (!slug) return;

  var host = document.createElement("div");
  host.id = "dineline-reservations-widget";
  host.style.cssText = "width:100%;max-width:460px;margin:0 auto;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

  var style = document.createElement("style");
  style.textContent = [
    "*{box-sizing:border-box;margin:0;padding:0;}",
    ".box{width:100%;border-radius:20px;overflow:hidden;border:1px solid rgba(15,23,42,0.12);box-shadow:0 16px 40px rgba(15,23,42,0.12);background:#fff;}",
    ".box iframe{width:100%;height:500px;border:0;display:block;background:#fff;transition:height .15s ease;}"
  ].join("");

  var box = document.createElement("div");
  box.className = "box";
  var iframe = document.createElement("iframe");
  iframe.setAttribute("title", "Table reservations");
  iframe.setAttribute("loading", "lazy");
  iframe.src = origin + "/reserve/" + encodeURIComponent(slug) + "?color=" + encodeURIComponent(color);
  box.appendChild(iframe);

  root.appendChild(style);
  root.appendChild(box);

  window.addEventListener("message", function (ev) {
    if (ev.origin !== origin) return;
    if (ev.data && ev.data.type === "dineline:reserve-resize" && typeof ev.data.height === "number") {
      var h = Math.max(260, Math.min(900, Math.ceil(ev.data.height)));
      iframe.style.height = h + "px";
    }
  });

  function mount() {
    if (document.getElementById("dineline-reservations-widget")) return;
    var target = document.getElementById("dineline-reservations") || document.querySelector("[data-dineline-reservations]");
    if (target) {
      target.appendChild(host);
      return;
    }
    if (script && script.parentNode && script.parentNode !== document.head) {
      script.parentNode.insertBefore(host, script);
      return;
    }
    if (document.body) {
      document.body.appendChild(host);
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();`;
}
