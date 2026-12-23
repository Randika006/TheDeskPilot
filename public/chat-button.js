// The "Chat with us" button for a company's own website. The company pastes:
//   <script src="https://thedeskpilot.net/chat-button.js" data-company="dialog" async></script>
//
// It only adds a link that opens the company's chat in a new tab. It reads
// nothing from the website and stores nothing.
(function () {
  var script = document.currentScript;
  // The same rule as company addresses in src/lib/company-address.ts
  var company = script && script.getAttribute("data-company");
  if (!company || !/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(company)) {
    console.error("DeskPilot: add data-company with the name from your DeskPilot address.");
    return;
  }

  // https://thedeskpilot.net/chat-button.js -> https://dialog.thedeskpilot.net/chat
  var home = new URL(script.src);
  var link = document.createElement("a");
  link.href = home.protocol + "//" + company + "." + home.host.replace(/^www\./, "") + "/chat";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = script.getAttribute("data-label") || "Chat with us"; // text only, never HTML
  link.style.cssText =
    "position:fixed;right:20px;bottom:20px;z-index:2147483000;padding:14px 22px;border-radius:999px;" +
    "background:#115e59;color:#fff;font:600 16px/1.2 system-ui,sans-serif;text-decoration:none;" +
    "box-shadow:0 4px 14px rgba(15,23,42,.3)";

  function show() { document.body.appendChild(link); }
  if (document.body) show();
  else document.addEventListener("DOMContentLoaded", show);
})();
