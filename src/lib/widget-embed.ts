export function buildReservationEmbedScript(opts: {
  origin: string;
  slug: string;
  color?: string | undefined;
}) {
  const safeOrigin = JSON.stringify(opts.origin);
  const safeSlug = JSON.stringify(opts.slug);
  const safeColor = JSON.stringify(opts.color ?? "");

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
  iframe.src = origin + "/reserve/" + encodeURIComponent(slug) + (color ? "?color=" + encodeURIComponent(color) : "");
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
